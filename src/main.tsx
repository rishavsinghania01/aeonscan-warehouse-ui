import {useCallback, useEffect, useState, type FormEvent} from 'react'
import {createRoot} from 'react-dom/client'
import {ApiError, request, type Account, type Requester} from './api'
import {Accounts} from './accounts'
import {errorMessage, Notice} from './controls'
import {Dashboard, ShuttleStatus} from './dashboard'
import {Warehouse} from './warehouse'
import './styles.css'

const SESSION_KEY = 'warehouse-session'

function Brand() {
  return <div className="brand">
    <span className="brand-mark" aria-hidden="true"><i /><i /><i /><i /></span>
    <span><strong>Shuttle</strong><small>Warehouse operations</small></span>
  </div>
}

function Login({onLogin, message}: {onLogin: (token: string, account: Account) => void; message: string}) {
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    setBusy(true)
    setError('')
    const fields = new FormData(event.currentTarget)
    try {
      const result = await request<{token: string; account: Account}>('/api/auth/login/', {
        method: 'POST', body: JSON.stringify(Object.fromEntries(fields)),
      })
      onLogin(result.token, result.account)
    } catch (failure) {
      setError(errorMessage(failure))
    } finally {
      setBusy(false)
    }
  }

  return <main className="login-layout">
    <section className="login-brand"><Brand /><div className="login-grid" aria-hidden="true">
      {Array.from({length: 25}, (_, index) => <span key={index} className={index === 0 ? 'transfer' : [1, 4, 5, 8, 11, 17, 19, 23].includes(index) ? 'stock' : ''} />)}
    </div></section>
    <section className="login-body">
      <form onSubmit={submit} className="login-form">
        <h1>Sign in</h1>
        <p className="muted">Enter your warehouse account credentials.</p>
        <div className="form-stack">
          <label>Username<input name="username" autoComplete="username" required maxLength={150} /></label>
          <label>Password<input name="password" type="password" autoComplete="current-password" required maxLength={128} /></label>
          {(error || message) && <Notice>{error || message}</Notice>}
          <button className="button primary" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
        </div>
      </form>
    </section>
  </main>
}

const nav = [
  {path: '/warehouse', label: 'Warehouse floor', symbol: '▦', roles: ['admin', 'technician', 'auditor']},
  {path: '/shuttle', label: 'Shuttle status', symbol: '▱', roles: ['admin', 'technician', 'auditor']},
  {path: '/dashboard', label: 'Occupancy dashboard', symbol: '◫', roles: ['admin', 'auditor']},
  {path: '/accounts', label: 'User access', symbol: '◎', roles: ['admin']},
]

function currentRoute() {
  return window.location.hash.slice(1) || '/warehouse'
}

function App() {
  const [account, setAccount] = useState<Account | null>(null)
  const [token, setToken] = useState(() => sessionStorage.getItem(SESSION_KEY))
  const [route, setRoute] = useState(currentRoute)
  const [message, setMessage] = useState('')
  const [sessionError, setSessionError] = useState('')
  const [sessionRetry, setSessionRetry] = useState(0)
  const [signingOut, setSigningOut] = useState(false)

  const clearSession = useCallback((nextMessage = '') => {
    sessionStorage.removeItem(SESSION_KEY)
    setToken(null)
    setAccount(null)
    setSessionError('')
    setMessage(nextMessage)
    window.location.hash = '/login'
  }, [])

  const incoming = useCallback<Requester>(async (path, options) => {
    try {
      return await request(path, options, token ?? undefined)
    } catch (failure) {
      if (failure instanceof ApiError && failure.status === 401 && !options?.signal?.aborted) {
        clearSession('Your session has ended. Sign in again.')
      }
      throw failure
    }
  }, [token, clearSession])

  useEffect(() => {
    const updateRoute = () => setRoute(currentRoute())
    window.addEventListener('hashchange', updateRoute)
    return () => window.removeEventListener('hashchange', updateRoute)
  }, [])

  useEffect(() => {
    if (!token || account) return
    const controller = new AbortController()
    void incoming<Account>('/api/auth/session/', {signal: controller.signal}).then(setAccount).catch(error => {
      if (!controller.signal.aborted && !(error instanceof ApiError && error.status === 401)) setSessionError(errorMessage(error))
    })
    return () => controller.abort()
  }, [token, account, incoming, sessionRetry])

  async function signOut() {
    setSigningOut(true)
    try {
      await incoming('/api/auth/session/', {method: 'DELETE'})
      clearSession()
    } catch (failure) {
      clearSession(failure instanceof ApiError && failure.status === 401 ? '' : 'Signed out on this device. The server could not confirm sign-out.')
    } finally {
      setSigningOut(false)
    }
  }

  if (!token) return <Login message={message} onLogin={(sessionToken, sessionAccount) => {
    sessionStorage.setItem(SESSION_KEY, sessionToken)
    setToken(sessionToken)
    setAccount(sessionAccount)
    setMessage('')
    window.location.hash = '/warehouse'
  }} />
  if (!account) return <main className="session-screen">{sessionError ? <Notice>
    {sessionError} <button className="text-button" onClick={() => {setSessionError(''); setSessionRetry(value => value + 1)}}>Try again</button>
    <button className="text-button" onClick={() => clearSession()}>Sign out</button>
  </Notice> : <p role="status">Connecting to the warehouse…</p>}</main>

  const items = nav.filter(item => item.roles.includes(account.role))
  const page = items.find(item => item.path === route)?.path || '/warehouse'
  const canMove = account.role === 'admin' || account.role === 'technician'
  return <div className="layout">
    <aside className="sidebar">
      <Brand />
      <nav aria-label="Warehouse navigation">
        {items.map(item => <a key={item.path} href={`#${item.path}`} aria-current={page === item.path ? 'page' : undefined}>
          <span aria-hidden="true">{item.symbol}</span>{item.label}
        </a>)}
      </nav>
      <div className="account">
        <span className="avatar" aria-hidden="true">{account.username.slice(0, 1).toUpperCase()}</span>
        <div><strong>{account.username}</strong><small>{account.role}</small></div>
        <button className="sign-out" onClick={signOut} disabled={signingOut}>Sign out</button>
      </div>
    </aside>
    <main className="workspace">
      {page === '/warehouse' && <Warehouse request={incoming} canMove={canMove} />}
      {page === '/shuttle' && <ShuttleStatus request={incoming} />}
      {page === '/dashboard' && <Dashboard request={incoming} />}
      {page === '/accounts' && <Accounts request={incoming} />}
    </main>
  </div>
}

createRoot(document.getElementById('root')!).render(<App />)
