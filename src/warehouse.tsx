import {useState, type FormEvent} from 'react'
import type {Floor, Location, Pallet, Requester} from './api'
import {Dialog, errorMessage, formatDate, Metric, Notice, ResourceMessage, useResource} from './controls'

const locationState = ({transfer, pallet}: Location) => transfer ? 'Transfer' : pallet ? 'Occupied' : 'Free'

function PalletDetails({pallet}: {pallet: Pallet}) {
  return <>
    <h3 className="pallet-product">{pallet.product}</h3>
    <dl className="details">
      <div><dt>Pallet number</dt><dd>{pallet.number}</dd></div>
      <div><dt>Barcode</dt><dd>{pallet.barcode}</dd></div>
      <div><dt>Quantity</dt><dd>{pallet.quantity} units</dd></div>
      <div><dt>Loaded</dt><dd>{formatDate(pallet.loaded_at)}</dd></div>
    </dl>
  </>
}

type Operation = {kind: 'load'; destination?: string} | {kind: 'unload'; pallet: Pallet}

export function Warehouse({request, canMove}: {request: Requester; canMove: boolean}) {
  const {data, error, refresh} = useResource<Floor>(request, '/api/warehouse/', 2_000)
  const [selected, setSelected] = useState('A1')
  const [operation, setOperation] = useState<Operation | null>(null)
  const [saving, setSaving] = useState(false)
  const [destination, setDestination] = useState('')
  const [submitError, setSubmitError] = useState('')
  const [success, setSuccess] = useState('')
  const storage = data?.locations.filter(location => !location.transfer) ?? []
  const free = storage.filter(location => !location.pallet)
  const occupied = storage.length - free.length
  const destinationAvailable = free.some(location => location.code === destination)
  const current = data?.locations.find(location => location.code === selected)

  function open(next: Operation) {
    setSubmitError('')
    setSuccess('')
    setDestination(next.kind === 'load' ? next.destination ?? '' : '')
    setOperation(next)
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!operation || saving || (operation.kind === 'load' && !destinationAvailable)) return
    setSaving(true)
    setSubmitError('')
    const fields = new FormData(event.currentTarget)

    try {
      if (operation.kind === 'load') {
        const location = String(fields.get('location'))
        const pallet = await request<Pallet>('/api/warehouse/load/', {
          method: 'POST',
          body: JSON.stringify({
            location, number: fields.get('number'), barcode: fields.get('barcode'),
            product: fields.get('product'), quantity: Number(fields.get('quantity')),
          }),
        })
        setSelected(location)
        setSuccess(`${pallet.number} moved from A1 to ${location}.`)
      } else {
        const {pallet} = operation
        await request(`/api/warehouse/${pallet.location}/unload/`, {
          method: 'POST', body: JSON.stringify({pallet_id: pallet.id}),
        })
        setSuccess(`${pallet.number} returned to A1 and left warehouse stock.`)
      }
      setOperation(null)
      await refresh()
    } catch (failure) {
      setSubmitError(errorMessage(failure))
      void refresh()
    } finally {
      setSaving(false)
    }
  }

  return <>
    <header className="page-heading">
      <div><h1>Warehouse floor</h1><p>View pallet locations and available storage.</p></div>
      {canMove && <button className="button primary" disabled={!free.length || !!error} onClick={() => open({kind: 'load'})}>
        <span aria-hidden="true">+</span> Load pallet
      </button>}
    </header>
    {!data ? <ResourceMessage error={error} refresh={refresh} /> : <>
      <section className="metrics" aria-label="Warehouse capacity">
        <Metric label="Occupied" value={occupied} detail="Storage locations" tone="coral" />
        <Metric label="Free" value={free.length} detail="Available locations" tone="green" />
        <Metric label="Capacity" value={data.capacity} detail="A1 transfer point excluded" />
      </section>
      {error && <Notice>Map updates paused. {error} <button className="text-button" onClick={refresh}>Retry</button></Notice>}
      {success && <Notice kind="success">{success}</Notice>}
      <div className="warehouse-grid">
        <section className="panel map-panel" aria-labelledby="map-heading">
          <div className="panel-heading">
            <h2 id="map-heading">Location map</h2>
            <ul className="legend" aria-label="Map legend">
              <li className="free">Free</li><li className="occupied">Occupied</li><li className="transfer">Transfer point</li>
            </ul>
          </div>
          <div className="floor">
            <div aria-hidden="true" />
            {'ABCDE'.split('').map(column => <span className="axis" key={column} aria-hidden="true">{column}</span>)}
            {[1, 2, 3, 4, 5].map(row => <div className="floor-row" key={row}>
              <span className="axis" aria-hidden="true">{row}</span>
              {data.locations.filter(location => location.code.endsWith(String(row))).map(location =>
                <button key={location.code} className={`location ${locationState(location).toLowerCase()}`}
                  aria-label={`${location.code} ${locationState(location)}`} aria-pressed={selected === location.code}
                  onClick={() => {setSelected(location.code); setSuccess('')}}>
                  <strong>{location.code}</strong><span>{locationState(location)}</span>
                </button>)}
            </div>)}
          </div>
        </section>
        {current && <section className="panel location-panel" aria-labelledby="location-heading">
          <div className="panel-heading">
            <h2 id="location-heading">Location {current.code}</h2>
            <span className={`tag ${locationState(current).toLowerCase()}`}>{locationState(current)}</span>
          </div>
          {current.pallet ? <>
            <PalletDetails pallet={current.pallet} />
            {canMove && <button className="button danger" disabled={!!error || saving} onClick={() => {
              if (current.pallet) open({kind: 'unload', pallet: current.pallet})
            }}>Unload pallet</button>}
          </> : current.transfer
            ? <p className="muted">Pallets enter and leave through A1. This location never holds warehouse stock.</p>
            : <>
              <p className="muted">This storage location is available.</p>
              {canMove && <button className="button secondary" disabled={!!error || saving} onClick={() => open({kind: 'load', destination: current.code})}>Load here</button>}
            </>}
        </section>}
      </div>
    </>}
    {operation && <Dialog title={operation.kind === 'load' ? 'Load pallet' : 'Unload pallet'} onClose={() => setOperation(null)} busy={saving}>
      <form onSubmit={submit}>
        {operation.kind === 'load' ? <div className="field-grid">
          <label>Pallet number<input name="number" required maxLength={40} autoComplete="off" /></label>
          <label>Barcode<input name="barcode" required maxLength={64} autoComplete="off" /></label>
          <label className="full">Item / product<input name="product" required maxLength={120} autoComplete="off" /></label>
          <label>Quantity<input name="quantity" type="number" min="1" max="1000000" step="1" required /></label>
          <label>Destination<select name="location" required value={destination} onChange={event => setDestination(event.target.value)}>
            <option value="" disabled>Select a location</option>
            {destination && !destinationAvailable && <option disabled>{destination}</option>}
            {free.map(location => <option key={location.code}>{location.code}</option>)}
          </select></label>
        </div> : <p>Return <strong>{operation.pallet.number}</strong> from {operation.pallet.location} to A1 and remove it from stock?</p>}
        {operation.kind === 'load' && destination && !destinationAvailable && <Notice>That location is now occupied. Choose another location.</Notice>}
        {submitError && <Notice>{submitError}</Notice>}
        <div className="dialog-actions">
          <button type="button" className="button secondary" disabled={saving} onClick={() => setOperation(null)}>Cancel</button>
          <button className={`button ${operation.kind === 'load' ? 'primary' : 'danger'}`} disabled={saving || (operation.kind === 'load' && !destinationAvailable)}>
            {saving ? 'Saving…' : operation.kind === 'load' ? 'Confirm load' : 'Confirm unload'}
          </button>
        </div>
      </form>
    </Dialog>}
  </>
}
