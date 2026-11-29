declare const __API_BASE_URL__: string

const API_BASE_URL = __API_BASE_URL__.replace(/\/+$/, '')

export type Role = 'admin' | 'auditor' | 'technician'
export type Account = {id: number; username: string; role: Role; is_active: boolean; is_demo: boolean}
export type Pallet = {id: number; location: string; number: string; barcode: string; product: string; quantity: number; loaded_at: string}
export type Location = {code: string; transfer: boolean; pallet: Pallet | null}
export type Floor = {locations: Location[]; capacity: number}
export type Shuttle = {identifier: string; status: string; battery: number}
export type HistoryPoint = {date: string; occupied: number | null; free: number | null; source: 'sample' | 'recorded' | 'live' | 'unavailable'}
export type Dashboard = {occupied: number; free: number; capacity: number; history: HistoryPoint[]; pallets: Pallet[]}

export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message)
  }
}

export type Requester = <T>(path: string, options?: RequestInit) => Promise<T>

export async function request<T>(path: string, options: RequestInit = {}, token?: string): Promise<T> {
  const headers = new Headers(options.headers)
  headers.set('Accept', 'application/json')
  if (options.body) headers.set('Content-Type', 'application/json')
  if (token) headers.set('Authorization', `Bearer ${token}`)

  const timeout = AbortSignal.timeout(12_000)
  const signal = options.signal ? AbortSignal.any([options.signal, timeout]) : timeout
  let response: Response
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {...options, headers, signal, cache: 'no-store'})
  } catch (error) {
    if (options.signal?.aborted) throw error
    throw new ApiError(0, 'The warehouse API is unavailable. Please try again.')
  }

  if (response.status === 204) return undefined as T
  const data = await response.json().catch(() => null)
  if (!response.ok) {
    const labels: Record<string, string> = {number: 'Pallet number', product: 'Item / product', pallet_id: 'Pallet'}
    const details = data && typeof data === 'object' ? Object.entries(data)
      .filter(([, value]) => typeof value === 'string' || (Array.isArray(value) && value.every(item => typeof item === 'string')))
      .map(([name, value]) => {
        const message = Array.isArray(value) ? value.join(' ') : String(value)
        return name === 'detail' || name === 'non_field_errors' ? message : `${labels[name] || name.charAt(0).toUpperCase() + name.slice(1)}: ${message}`
      }).join(' ') : ''
    throw new ApiError(response.status, details || 'The request could not be completed. Please try again.')
  }
  if (data === null) throw new ApiError(0, 'The warehouse API returned an unexpected response.')
  return data as T
}
