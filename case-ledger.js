import { createHash } from 'node:crypto'
import { BlobPreconditionFailedError, get, put } from '@vercel/blob'

export const digest = value => createHash('sha256').update(value).digest('hex')

export class CaseConflict extends Error {
  constructor(caseIds) {
    super('Already billed or reserved in another run: ' + caseIds.slice(0, 5).join(', ') +
      (caseIds.length > 5 ? ` and ${caseIds.length - 5} more` : '') + '. Remove these cases before issuing a new invoice.')
    this.status = 409
    this.caseIds = caseIds
  }
}

export function caseLedger({ read, write }) {
  async function change(scope, update) {
    const path = 'proofline/ledger/v1/' + digest(scope) + '.json'
    for (let attempt = 0; attempt < 6; attempt++) {
      const { entries, version } = await read(path)
      const { result, changed } = update(entries)
      if (!changed || await write(path, entries, version)) return result
    }
    throw Object.assign(Error('The billing record changed while issuing. Retry this batch.'), { status: 409 })
  }

  return {
    reserve(scope, caseIds, run) {
      return change(scope, entries => {
        const keys = caseIds.map(digest)
        const conflicts = caseIds.filter((id, i) => entries[keys[i]] && entries[keys[i]].run !== run)
        if (conflicts.length) throw new CaseConflict(conflicts)
        const prior = keys.map(key => entries[key]?.invoice).find(Boolean)
        const missing = keys.filter(key => !entries[key])
        for (const key of missing) entries[key] = { run }
        return { result: prior, changed: missing.length > 0 }
      })
    },
    complete(scope, caseIds, run, invoice) {
      return change(scope, entries => {
        const keys = caseIds.map(digest)
        if (keys.some(key => entries[key]?.run !== run || (entries[key].invoice && entries[key].invoice !== invoice))) {
          throw Error('Invoice does not match reserved cases')
        }
        const changed = keys.some(key => !entries[key].invoice)
        for (const key of keys) entries[key].invoice = invoice
        return { changed }
      })
    },
    conflicts(scope, caseIds, run) {
      return change(scope, entries => ({
        result: caseIds.filter(id => {
          const existing = entries[digest(id)]
          return existing && existing.run !== run
        }),
      }))
    },
  }
}

export function blobCaseLedger(token) {
  return caseLedger({
    async read(path) {
      const result = await get(path, { access: 'private', token, useCache: false })
      if (!result) return { entries: {}, version: null }
      if (result.statusCode !== 200 || !result.blob.etag) throw Error('Could not read the current case ledger')
      return { entries: await new Response(result.stream).json(), version: result.blob.etag }
    },
    async write(path, entries, version) {
      try {
        await put(path, JSON.stringify(entries), {
          access: 'private', token, contentType: 'application/json', addRandomSuffix: false,
          allowOverwrite: Boolean(version), ...(version ? { ifMatch: version } : {}),
        })
        return true
      } catch (error) {
        if (error instanceof BlobPreconditionFailedError ||
          (!version && /already exists/i.test(error.message))) return false
        throw error
      }
    },
  })
}
