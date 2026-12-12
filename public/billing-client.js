export async function api(body) {
  const response = await fetch('/api/billing', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Proofline': '1' },
    body: JSON.stringify(body),
  })
  const data = await response.json()
  if (!response.ok) throw Object.assign(Error(data.error || 'Request failed. Please retry.'), { cases: data.cases })
  return data
}
