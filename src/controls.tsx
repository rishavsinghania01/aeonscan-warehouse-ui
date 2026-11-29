import {useCallback, useEffect, useRef, useState, type ReactNode} from 'react'
import type {Requester} from './api'

export function errorMessage(error: unknown) {
  return error instanceof Error ? error.message : 'Something went wrong. Please try again.'
}

export function useResource<T>(request: Requester, path: string, pollMs?: number) {
  const [data, setData] = useState<T>()
  const [error, setError] = useState('')
  const activeRequest = useRef<AbortController | null>(null)

  const refresh = useCallback(async () => {
    activeRequest.current?.abort()
    const controller = new AbortController()
    activeRequest.current = controller
    try {
      const result = await request<T>(path, {signal: controller.signal})
      if (!controller.signal.aborted) {
        setData(result)
        setError('')
      }
    } catch (failure) {
      if (!controller.signal.aborted) setError(errorMessage(failure))
    } finally {
      if (activeRequest.current === controller) activeRequest.current = null
    }
  }, [request, path])

  useEffect(() => {
    void refresh()
    const poll = () => {
      if (!document.hidden && !activeRequest.current) void refresh()
    }
    const interval = pollMs ? window.setInterval(poll, pollMs) : undefined
    if (pollMs) document.addEventListener('visibilitychange', poll)
    return () => {
      if (interval !== undefined) clearInterval(interval)
      document.removeEventListener('visibilitychange', poll)
      activeRequest.current?.abort()
      activeRequest.current = null
    }
  }, [refresh, pollMs])

  return {data, error, refresh}
}

export function Notice({children, kind = 'error'}: {children: ReactNode; kind?: 'error' | 'success'}) {
  return <div className={`notice ${kind}`} role={kind === 'error' ? 'alert' : 'status'}>{children}</div>
}

export function ResourceMessage({error, refresh}: {error: string; refresh: () => void}) {
  return error ? <Notice>{error} <button className="text-button" onClick={refresh}>Try again</button></Notice>
    : <p className="muted" role="status">Loading warehouse data…</p>
}

export function Dialog({title, children, onClose, busy}: {title: string; children: ReactNode; onClose: () => void; busy: boolean}) {
  const ref = useRef<HTMLDialogElement>(null)
  const headingId = 'dialog-heading'

  useEffect(() => {
    const dialog = ref.current
    dialog?.showModal()
    return () => dialog?.close()
  }, [])

  return <dialog ref={ref} aria-labelledby={headingId} onCancel={event => {
    event.preventDefault()
    if (!busy) onClose()
  }}>
    <div className="dialog-head">
      <h2 id={headingId}>{title}</h2>
      <button className="icon-button" type="button" aria-label="Close dialog" onClick={onClose} disabled={busy}>×</button>
    </div>
    {children}
  </dialog>
}

export function Metric({label, value, detail, tone}: {label: string; value: ReactNode; detail: string; tone?: string}) {
  return <div className={`metric ${tone ?? ''}`}>
    <span className="metric-label">{label}</span>
    <strong>{value}</strong>
    <span className="muted">{detail}</span>
  </div>
}

export function formatDate(iso: string) {
  return new Intl.DateTimeFormat(undefined, {dateStyle: 'medium', timeStyle: 'short'}).format(new Date(iso))
}
