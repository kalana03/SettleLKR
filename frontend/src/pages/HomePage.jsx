import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { getMe, getPending, getTrips } from '../api'
import './pages.css'

const money = (value) => value.toFixed(2)

function initials(name) {
  return (name ?? '?')
    .split(' ')
    .map((part) => part[0])
    .join('')
    .slice(0, 2)
    .toUpperCase()
}

function HomePage() {
  const [me, setMe] = useState(null)
  const [trips, setTrips] = useState([])
  const [pending, setPending] = useState(null)
  const [error, setError] = useState(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let cancelled = false
    async function load() {
      try {
        const profile = await getMe()
        const [myTrips, myPending] = await Promise.all([
          getTrips(profile.user_id),
          getPending(profile.user_id),
        ])
        if (cancelled) return
        setMe(profile)
        setTrips(myTrips)
        setPending(myPending)
      } catch (err) {
        if (!cancelled) setError(err.message)
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    load()
    return () => {
      cancelled = true
    }
  }, [])

  return (
    <div className="page">
      <section className="profile">
        <div className="avatar">{initials(me?.name)}</div>
        <div className="profile-text">
          <h1>{me?.name ?? 'Loading…'}</h1>
          <p className="muted">{me?.email ?? ''}</p>
        </div>
      </section>

      {pending && (
        <section className="section">
          <h2>Pending payments</h2>
          {pending.payment_count === 0 ? (
            <p className="muted">Nothing outstanding. Every trip is square.</p>
          ) : (
            <>
              <div className="totals">
                <span className="total-box">
                  <span className="muted">You owe</span>
                  <span className="owes">{money(pending.total_you_pay)}</span>
                </span>
                <span className="total-box">
                  <span className="muted">You are owed</span>
                  <span className="owed-to">
                    {money(pending.total_you_receive)}
                  </span>
                </span>
              </div>
              <ul className="card-list">
                {pending.trips.map((trip) => (
                  <li key={trip.trip_id}>
                    <Link className="card" to={`/trips/${trip.trip_id}/settle`}>
                      <span className="card-title">
                        {trip.trip_name}
                        {trip.is_finished ? ' · finished' : ''}
                      </span>
                      {trip.you_pay.map((transfer) => (
                        <span key={`p${transfer.to_user_id}`} className="owes">
                          Pay {transfer.to_name} {money(transfer.amount)}
                        </span>
                      ))}
                      {trip.you_receive.map((transfer) => (
                        <span
                          key={`r${transfer.from_user_id}`}
                          className="owed-to"
                        >
                          {transfer.from_name} owes you {money(transfer.amount)}
                        </span>
                      ))}
                    </Link>
                  </li>
                ))}
              </ul>
            </>
          )}
        </section>
      )}

      <section className="section">
        <div className="section-head">
          <h2>Your trips</h2>
          <Link className="button" to="/trips/new">
            New trip
          </Link>
        </div>

        {error && <p className="status error">{error}</p>}
        {loading && <p className="muted">Loading trips…</p>}
        {!loading && !error && trips.length === 0 && (
          <p className="muted">No trips yet. Create one to get started.</p>
        )}

        <ul className="card-list">
          {trips.map((trip) => (
            <li key={trip.trip_id}>
              <Link className="card" to={`/trips/${trip.trip_id}`}>
                <span className="card-title">
                  {trip.trip_name}
                  {trip.is_finished && <span className="badge">Finished</span>}
                </span>
                <span className="muted">
                  {trip.users.length} member{trip.users.length === 1 ? '' : 's'}
                  {trip.owner_id === me?.user_id ? ' · you created this' : ''}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </div>
  )
}

export default HomePage
