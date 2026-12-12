import { createHmac, timingSafeEqual } from 'node:crypto'
import { classify, normalize } from './public/audit.js'

const workspacePattern = /^[a-z0-9][a-z0-9-]{0,61}$/
const ticketPattern = /^[1-9]\d{0,15}$/
const solved = new Set(['solved', 'closed'])
const ticked = value => value === true || value === 'true' || value === '1' || value === 1
const problem = (message, status = 400) => Object.assign(Error(message), { status })
const matchesField = (field, id) =>
  [id, 'custom_fields_' + id, 'custom_field_' + id].includes(String(field))
const timestamp = value => new Date(value).toISOString()

function fingerprint(row, key) {
  const { source, ...record } = normalize([row])[0]
  const { proof, ...evidence } = source
  return createHmac('sha256', key).update('proofline-zendesk-v1:').update(JSON.stringify({ ...record, source: evidence })).digest('hex')
}

export function validZendeskProof(row, key) {
  return Boolean(row.source && timingSafeEqual(Buffer.from(row.source.proof), Buffer.from(fingerprint(row, key))))
}

export function zendeskRecord(ticket, audits, fields, workspace, mode, key) {
  const ticketId = String(ticket.id)
  const values = new Map((ticket.custom_fields ?? []).map(field => [String(field.id), field.value]))
  if (!ticketPattern.test(ticketId) || !values.has(fields.action) || !values.has(fields.handoff)) {
    throw problem('The ticket does not contain both configured Zendesk checkbox fields.')
  }
  const timeline = audits.flatMap(audit => (audit.events ?? []).map(event => ({
    ...event, time: timestamp(event.created_at ?? audit.created_at),
  }))).sort((a, b) => a.time.localeCompare(b.time) || Number(a.id) - Number(b.id))
  const changes = timeline.filter(event => event.type === 'Change' || event.type === 'Create')
  const action = changes.findLast(event => matchesField(event.field_name, fields.action) && ticked(event.value))
  const handoff = ticked(values.get(fields.handoff)) || changes.some(event =>
    matchesField(event.field_name, fields.handoff) && ticked(event.value))
  const reply = action && timeline.findLast(event =>
    event.type === 'Comment' && event.public === true && String(event.author_id) === String(ticket.requester_id) &&
    event.time >= action.time)
  const confirmed = reply && classify(String(reply.plain_body ?? reply.body ?? '')).positive
  const reopened = changes.findLast(event => event.field_name === 'status' &&
    solved.has(event.previous_value) && !solved.has(event.value))
  const id = 'ZD-' + ticketId
  const record = {
    id, caseId: id, subject: 'Zendesk ticket #' + ticketId, name: 'Zendesk requester',
    time: timestamp(ticket.updated_at), reply: confirmed ? 'Thanks that worked' : 'No confirmation recorded',
    action: action ? 'Zendesk audit recorded a successful action' : 'No successful action recorded',
    success: Boolean(action && ticked(values.get(fields.action))), handoff,
    source: {
      provider: 'zendesk', mode, workspace, ticket: ticketId, status: ticket.status,
      actionAt: action?.time ?? null, confirmedAt: confirmed ? reply.time : null, reopenedAt: reopened?.time ?? null,
      proof: '0'.repeat(64),
    },
  }
  record.source.proof = fingerprint(record, key)
  return record
}

export async function importZendesk(input, session, key, fetcher = fetch) {
  const { workspace, token } = session
  const ids = [...new Set(String(input.ticketIds ?? '').trim().split(/[\s,]+/))]
  const fields = { action: String(input.actionField ?? '').trim(), handoff: String(input.handoffField ?? '').trim() }
  if (!workspacePattern.test(workspace) || !token ||
    ids.length > 5 || !ids.every(id => ticketPattern.test(id)) || !Object.values(fields).every(id => ticketPattern.test(id)) ||
    fields.action === fields.handoff) {
    throw problem('Enter two different Zendesk checkbox field IDs and up to five ticket IDs.')
  }
  const origin = 'https://' + workspace + '.zendesk.com'
  const authorization = 'Bearer ' + token
  async function read(url) {
    let response
    try {
      response = await fetcher(url, {
        headers: { Authorization: authorization, Accept: 'application/json' }, redirect: 'error',
        signal: AbortSignal.timeout(8500),
      })
    } catch {
      throw problem('Zendesk could not be reached. Check the sandbox subdomain and retry.', 502)
    }
    if (!response.ok) throw problem(response.status === 401 || response.status === 403
      ? 'Zendesk rejected access. Reconnect and check your ticket audit permissions.'
      : 'Zendesk could not read one of the requested tickets or its audit history.', 502)
    return response.json()
  }
  async function readTicket(id) {
    const root = origin + '/api/v2/tickets/' + id
    const auditPath = root + '/audits.json'
    const [{ ticket }, firstPage] = await Promise.all([read(root + '.json'), read(auditPath + '?page%5Bsize%5D=100')])
    const audits = [...(firstPage.audits ?? [])]
    let next = firstPage.links?.next ?? firstPage.next_page
    for (let page = 1; next; page++) {
      const url = new URL(next, origin)
      if (page >= 4 || url.origin !== origin || ![auditPath, root + '/audits'].includes(url.origin + url.pathname)) {
        throw problem('This ticket’s audit history could not be verified in one import.')
      }
      const more = await read(url.href)
      audits.push(...(more.audits ?? []))
      next = more.links?.next ?? more.next_page
    }
    if (String(ticket?.id) !== id) throw problem('Zendesk returned a different ticket than requested.', 502)
    return zendeskRecord(ticket, audits, fields, workspace, 'live', key)
  }
  return Promise.all(ids.map(readTicket))
}

export function zendeskExample(key, reopened = false) {
  const fields = { action: '9001', handoff: '9002' }
  const ticket = (id, status) => ({
    id, requester_id: 9100, status, updated_at: '2026-12-10T14:20:00Z',
    custom_fields: [{ id: 9001, value: true }, { id: 9002, value: false }],
  })
  const sawFix = [
    { created_at: '2026-12-10T14:00:00Z', events: [{ id: 1, type: 'Change', field_name: 'custom_fields_9001', value: 'true' }] },
    { created_at: '2026-12-10T14:10:00Z', events: [{ id: 2, type: 'Comment', public: true, author_id: 9100, body: 'I can log in again thanks' }] },
    { created_at: '2026-12-10T14:15:00Z', events: [{ id: 3, type: 'Change', field_name: 'status', previous_value: 'open', value: 'solved' }] },
  ]
  const cameBack = { created_at: '2026-12-10T14:20:00Z', events: [{ id: 4, type: 'Change', field_name: 'status', previous_value: 'solved', value: 'open' }] }
  return [
    zendeskRecord(ticket(2701, reopened ? 'open' : 'solved'), reopened ? [...sawFix, cameBack] : sawFix, fields, 'proofline-example', 'example', key),
    zendeskRecord(ticket(2702, 'open'), [...sawFix, cameBack], fields, 'proofline-example', 'example', key),
    zendeskRecord(ticket(2703, 'solved'), [sawFix[0], sawFix[2]], fields, 'proofline-example', 'example', key),
  ]
}
