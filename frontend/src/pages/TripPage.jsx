import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { finishTrip, getTrip, getTripExpenses, getTripMembers, reopenTrip } from '../api'
import './pages.css'

const money = (value) => value.toFixed(2)
const round2 = (value) => Math.round(value * 100) / 100

function TripPage() {
  const { tripId } = useParams()
  const [trip, setTrip] = useState(null)
  const [members, setMembers] = useState([])
  const [expenses, setExpenses] = useState([])
  const [error, setError] = useState(null)
  const [loading, setLoading] = useState(true)
  const [closing, setClosing] = useState(false)

  const toggleFinished = async () => {
    setClosing(true)
    try {
      const updated = trip.is_finished
        ? await reopenTrip(tripId)
        : await finishTrip(tripId)
      setTrip(updated)
      setError(null)
    } catch (err) {
      setError(err.message)
    } finally {
      setClosing(false)
    }
  }

  useEffect(() => {
    let cancelled = false
    async function load() {
      setLoading(true)
      try {
        const [tripData, memberData, expenseData] = await Promise.all([
          getTrip(tripId),
          getTripMembers(tripId),
          getTripExpenses(tripId),
        ])
        if (cancelled) return
        setTrip(tripData)
        setMembers(memberData)
        setExpenses(expenseData)
        setError(null)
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
  }, [tripId])

  const total = expenses.reduce((sum, expense) => sum + expense.amount, 0)
  // Every expense is split in whole cents, so this always lands back on `total`.
  const shareTotal = expenses.reduce(
    (sum, expense) =>
      sum + expense.shares.reduce((inner, share) => inner + share.share_amount, 0),
    0,
  )
  const reconciles = Math.abs(round2(total) - round2(shareTotal)) < 0.005

  return (
    <div className="page">
      <Link className="back-link" to="/">
        ← Trips
      </Link>

      <section className="profile">
        <div className="profile-text">
          <h1>
            {trip?.trip_name ?? 'Loading…'}
            {trip?.is_finished && <span className="badge">Finished</span>}
          </h1>
          <p className="muted">
            {trip ? trip.users.map((user) => user.name).join(', ') : ''}
          </p>
          <p className="muted">
            {expenses.length} expense{expenses.length === 1 ? '' : 's'} · total{' '}
            {money(total)}
          </p>
          <p className={reconciles ? 'status ok' : 'status error'}>
            Shares add up to {money(shareTotal)} of {money(total)}
            {reconciles ? ' · balanced' : ' · MISMATCH'}
          </p>
        </div>
      </section>

      {members.length > 0 && (
        <section className="section">
          <h2>Rounding ledger</h2>
          <p className="muted">
            Extra cents go to whoever holds the fewest bonus points, ties broken at
            random. Each cent received adds a point.
          </p>
          <ul className="share-list bonus-list">
            {members.map((member) => (
              <li key={member.user_id}>
                <span>{member.name ?? `user ${member.user_id}`}</span>
                <span>
                  {member.bonus_points} point
                  {member.bonus_points === 1 ? '' : 's'}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="section">
        <div className="section-head">
          <h2>Expenses</h2>
          <span className="confirm-row">
            <Link className="button" to={`/trips/${tripId}/settle`}>
              Settle up
            </Link>
            {/* A finished trip is closed for changes, so the button goes away. */}
            {!trip?.is_finished && (
              <Link className="button" to={`/trips/${tripId}/expenses/new`}>
                New expense
              </Link>
            )}
            {trip && (
              <button
                type="button"
                className="button"
                onClick={toggleFinished}
                disabled={closing}
              >
                {closing
                  ? 'Saving…'
                  : trip.is_finished
                    ? 'Reopen trip'
                    : 'Finish trip'}
              </button>
            )}
          </span>
        </div>

        {error && <p className="status error">{error}</p>}
        {loading && <p className="muted">Loading expenses…</p>}
        {!loading && !error && expenses.length === 0 && (
          <p className="muted">Nothing logged yet.</p>
        )}

        <ul className="card-list">
          {expenses.map((expense) => (
            <li key={expense.expense_id}>
              <Link
                className="card"
                to={`/trips/${tripId}/expenses/${expense.expense_id}`}
              >
                <div className="expense-head">
                  <span className="card-title">
                    {expense.description ?? `Expense #${expense.expense_id}`}
                  </span>
                  <span className="card-title">{money(expense.amount)}</span>
                </div>
                <span className="muted">
                  Paid by {expense.payer?.name ?? `user ${expense.user_id}`} ·{' '}
                  {expense.shares.length} way split
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </div>
  )
}

export default TripPage
