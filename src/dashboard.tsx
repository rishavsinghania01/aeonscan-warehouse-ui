import type {Dashboard as DashboardData, HistoryPoint, Requester, Shuttle} from './api'
import {formatDate, Metric, Notice, ResourceMessage, useResource} from './controls'

const shortDay = new Intl.DateTimeFormat(undefined, {month: 'short', day: 'numeric', timeZone: 'UTC'})

function DayBar({point, capacity}: {point: HistoryPoint; capacity: number}) {
  const day = shortDay.format(new Date(point.date))
  const occupied = point.occupied
  return <div className="chart-day">
    <div className="chart-track" aria-hidden="true">
      {occupied === null ? <div className="chart-missing">—</div> : <>
        <div className="chart-free" style={{height: `${(capacity - occupied) / capacity * 100}%`}}>
          {capacity - occupied > 2 && capacity - occupied}
        </div>
        <div className="chart-occupied" style={{height: `${occupied / capacity * 100}%`}}>
          {occupied > 2 && occupied}
        </div>
      </>}
    </div>
    <time dateTime={point.date}>{day}</time>
    <span className="sr-only">{occupied === null ? 'No data' : `${occupied} occupied, ${point.free} free`}</span>
    <span className="chart-source">{point.source === 'unavailable' ? 'No data' : point.source}</span>
  </div>
}

export function Dashboard({request}: {request: Requester}) {
  const {data, error, refresh} = useResource<DashboardData>(request, '/api/dashboard/', 4_000)
  return <>
    <header className="page-heading">
      <div><h1>Occupancy dashboard</h1><p>Review capacity, seven-day history, and current stock.</p></div>
    </header>
    {!data ? <ResourceMessage error={error} refresh={refresh} /> : <>
      {error && <Notice>{error}</Notice>}
      <section className="metrics" aria-label="Current occupancy">
        <Metric label="Occupied" value={data.occupied} detail="Storage locations" tone="coral" />
        <Metric label="Free" value={data.free} detail="Available locations" tone="green" />
        <Metric label="Occupancy" value={`${Math.round(data.occupied / data.capacity * 100)}%`} detail={`Of ${data.capacity} storage locations`} />
      </section>
      <section className="panel">
        <div className="panel-heading">
          <h2>Last 7 days</h2>
          <ul className="legend" aria-label="Chart legend"><li className="occupied">Occupied</li><li className="free">Free</li></ul>
        </div>
        <div className="chart" aria-label="Daily occupied and free storage locations">
          {data.history.map(point => <DayBar key={point.date} point={point} capacity={data.capacity} />)}
        </div>
        <p className="muted chart-note">Today's bar is live. Earlier bars show end-of-day counts in UTC and are labelled when drawn from sample history.</p>
      </section>
      <section className="panel">
        <div className="panel-heading"><h2>Pallets in stock</h2><span className="muted">{data.occupied} total</span></div>
        {data.pallets.length ? <div className="table-scroll"><table>
          <thead><tr><th>Location</th><th>Pallet</th><th>Barcode</th><th>Item / product</th><th>Quantity</th><th>Loaded</th></tr></thead>
          <tbody>{data.pallets.map(pallet => <tr key={pallet.id}>
            <td><strong>{pallet.location}</strong></td><td>{pallet.number}</td><td>{pallet.barcode}</td>
            <td>{pallet.product}</td><td>{pallet.quantity}</td><td>{formatDate(pallet.loaded_at)}</td>
          </tr>)}</tbody>
        </table></div> : <p className="muted">There are no pallets in storage.</p>}
      </section>
    </>}
  </>
}

export function ShuttleStatus({request}: {request: Requester}) {
  const {data, error, refresh} = useResource<Shuttle>(request, '/api/shuttle/')
  return <>
    <header className="page-heading"><div><h1>Shuttle status</h1><p>View the warehouse shuttle's last stored status.</p></div></header>
    {data ? <section className="panel shuttle-panel">
      <div className="panel-heading"><h2>{data.identifier}</h2><span className="tag free">{data.status}</span></div>
      <label className="battery">Battery <strong>{data.battery}%</strong>
        <meter value={data.battery} min={0} max={100}>{data.battery}%</meter>
      </label>
    </section> : <ResourceMessage error={error} refresh={refresh} />}
  </>
}
