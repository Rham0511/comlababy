function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

export async function requestJson<T>(url: string, options: RequestInit = {}): Promise<T> {
  const isFormData = typeof FormData !== 'undefined' && options.body instanceof FormData
  const response = await fetch(url, {
    credentials: 'same-origin',
    headers: { Accept: 'application/json', ...(options.body && !isFormData ? { 'Content-Type': 'application/json' } : {}), ...options.headers },
    ...options,
  })
  const payload: unknown = await response.json().catch(() => ({}))
  if (!response.ok) {
    const message = isRecord(payload) ? payload.message || payload.error : null
    throw new Error(String(message || `Request failed (HTTP ${response.status}).`))
  }
  return payload as T
}

export function getErrorMessage(error: unknown) {
  return error instanceof Error ? error.message : 'Something went wrong. Please try again.'
}
