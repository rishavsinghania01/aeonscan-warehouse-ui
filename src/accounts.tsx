import {useState, type FormEvent} from 'react'
import type {Account, Requester} from './api'
import {Dialog, errorMessage, Notice, ResourceMessage, useResource} from './controls'

type Action = {kind: 'create'} | {kind: 'edit' | 'reset' | 'access'; account: Account}
const titles = {create: 'Create user', edit: 'Change role', reset: 'Reset password', access: 'Change access'}

export function Accounts({request}: {request: Requester}) {
  const {data, error, refresh} = useResource<Account[]>(request, '/api/accounts/')
  const [action, setAction] = useState<Action | null>(null)
  const [busy, setBusy] = useState(false)
  const [submitError, setSubmitError] = useState('')
  const [success, setSuccess] = useState('')

  function open(next: Action) {
    setSubmitError('')
    setSuccess('')
    setAction(next)
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!action || busy) return
    setBusy(true)
    setSubmitError('')
    const fields = new FormData(event.currentTarget)
    const body = Object.fromEntries(fields)
    const isCreate = action.kind === 'create'
    const path = isCreate ? '/api/accounts/' : `/api/accounts/${action.account.id}/`
    try {
      const updated = await request<Account>(path, {
        method: isCreate ? 'POST' : 'PATCH',
        body: JSON.stringify(action.kind === 'access' ? {is_active: !action.account.is_active} : body),
      })
      setSuccess(isCreate ? `${updated.username} was created.` : `${updated.username} was updated.`)
      setAction(null)
      await refresh()
    } catch (failure) {
      setSubmitError(errorMessage(failure))
    } finally {
      setBusy(false)
    }
  }

  return <>
    <header className="page-heading">
      <div><h1>User access</h1><p>Manage technicians and auditors.</p></div>
      <button className="button primary" onClick={() => open({kind: 'create'})}>+ Create user</button>
    </header>
    {success && <Notice kind="success">{success}</Notice>}
    {!data ? <ResourceMessage error={error} refresh={refresh} /> : <section className="panel">
      <div className="panel-heading"><h2>Accounts</h2><span className="muted">{data.length} total</span></div>
      {error && <Notice>{error} <button className="text-button" onClick={refresh}>Retry</button></Notice>}
      <div className="table-scroll"><table className="accounts-table">
        <thead><tr><th>Username</th><th>Role</th><th>Access</th><th>Actions</th></tr></thead>
        <tbody>{data.map(account => <tr key={account.id}>
          <td><strong>{account.username}</strong></td>
          <td className="capitalize">{account.role}</td>
          <td><span className={`tag ${account.is_active ? 'free' : 'occupied'}`}>{account.is_active ? 'Active' : 'Revoked'}</span></td>
          <td>{account.is_demo || account.role === 'admin' ? <span className="muted">Protected</span> :
            <div className="table-actions">
              <button className="text-button" onClick={() => open({kind: 'edit', account})}>Change role</button>
              <button className="text-button" onClick={() => open({kind: 'reset', account})}>Reset password</button>
              <button className="text-button" onClick={() => open({kind: 'access', account})}>{account.is_active ? 'Revoke' : 'Restore'}</button>
            </div>}
          </td>
        </tr>)}</tbody>
      </table></div>
    </section>}
    {action && <Dialog title={titles[action.kind]} onClose={() => setAction(null)} busy={busy}>
      <form onSubmit={submit}>
        <div className="form-stack">
          {action.kind !== 'create' && <p className="muted">Account <strong>{action.account.username}</strong></p>}
          {action.kind === 'create' && <label>Username
            <input name="username" required pattern="[a-z0-9_.\-]{3,40}" minLength={3} maxLength={40} autoComplete="off" />
          </label>}
          {(action.kind === 'create' || action.kind === 'edit') && <label>Role
            <select name="role" defaultValue={action.kind === 'edit' ? action.account.role : 'technician'}>
              <option value="technician">Technician</option><option value="auditor">Auditor</option>
            </select>
          </label>}
          {(action.kind === 'create' || action.kind === 'reset') && <label>Password
            <input type="password" required minLength={12} maxLength={128} name="password" autoComplete="new-password" />
            <small>12–128 characters without spaces.</small>
          </label>}
          {action.kind === 'access' && <p>{action.account.is_active
            ? 'Revoke access? This user will be signed out and cannot log in.'
            : 'Restore access with the existing password?'}</p>}
        </div>
        {submitError && <Notice>{submitError}</Notice>}
        <div className="dialog-actions">
          <button type="button" className="button secondary" disabled={busy} onClick={() => setAction(null)}>Cancel</button>
          <button className="button primary" disabled={busy}>{busy ? 'Saving…' : action.kind === 'create' ? 'Create account' : 'Save change'}</button>
        </div>
      </form>
    </Dialog>}
  </>
}
