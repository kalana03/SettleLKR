import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { getSettlement, getTrip } from '../api'
import './pages.css'

const money = (value) => Math.abs(value).toFixed(2)

function SettlePage() {
  const { tripId } = useParams()
  const [trip, setTrip] = useState(null)
  const [settlement, setSettlement] = useState(null)
  const [error, setError] = useState(null)

  useEffect(() => {
    let cancelled = false
    Promise.all([getTrip(tripId), getSettlement(tripId)])
      .then(([tripData, settlementData]) => {
        if (cancelled) return
        setTrip(tripData)
        setSettlement(settlementData)
      })
      .catch((err) => !cancelled && setError(err.message))
    return () => {
      cancelled = true
    }
  }, [tripId])

  if (!settlement) {
    return (
      <div className="page">
        <Link className="back-link" to={`/trips/${tripId}`}>
          ← Trip
        </Link>
        <p className={error ? 'status error' : 'muted'}>{error ?? 'Loading…'}</p>
      </div>
    )
  }

  const unsettled = settlement.balances.filter(
    (balance) => Math.abs(balance.net) >= 0.005,
  )

  return (
    <div className="page">
      <Link className="back-link" to={`/trips/${tripId}`}>
        ← {trip?.trip_name ?? 'Trip'}
      </Link>

      <section className="profile">
        <div className="profile-text">
          <h1>Settle up</h1>
          <p className="muted">
            {settlement.transfer_count === 0
              ? 'Everyone is square.'
              : `${settlement.transfer_count} payment${
                  settlement.transfer_count === 1 ? '' : 's'
                } clears ${unsettled.length} people.`}
            {settlement.method === 'greedy' && settlement.transfer_count > 0
              ? ' Close to the minimum — this trip is too big to prove it.'
              : ''}
          </p>
        </div>
      </section>

      {settlement.transfer_count > 0 && (
        <section className="section">
          <h2>Payments</h2>
          <ul className="card-list">
            {settlement.transfers.map((transfer, index) => (
              <li key={index} className="card">
                <div className="expense-head">
                  <span className="card-title">
                    {transfer.from_name} → {transfer.to_name}
                  </span>
                  <span className="card-title">{money(transfer.amount)}</span>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="section">
        <h2>Balances</h2>
        <ul className="share-list bonus-list">
          {settlement.balances.map((balance) => (
            <li key={balance.user_id}>
              <span>{balance.name ?? `user ${balance.user_id}`}</span>
              <span className={balance.net > 0.004 ? 'owed-to' : balance.net < -0.004 ? 'owes' : ''}>
                {balance.net > 0.004
                  ? `is owed ${money(balance.net)}`
                  : balance.net < -0.004
                    ? `owes ${money(balance.net)}`
                    : 'settled'}
              </span>
            </li>
          ))}
        </ul>
        <p className="muted">
          Paid minus their share of every expense. The two sides always cancel
          out, so the payments above bring everyone to exactly zero.
        </p>
      </section>
    </div>
  )
}

export default SettlePage
