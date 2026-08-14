import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { deleteExpense, getExpense, getTrip } from '../api'
import './pages.css'

const money = (value) => value.toFixed(2)

const SPLIT_LABEL = {
  equal: 'Split equally',
  exact: 'Split by exact amounts',
  percent: 'Split by percentages',
}

function ExpensePage() {
  const { tripId, expenseId } = useParams()
  const navigate = useNavigate()
  const [expense, setExpense] = useState(null)
  const [trip, setTrip] = useState(null)
  const [error, setError] = useState(null)
  const [confirming, setConfirming] = useState(false)
  const [deleting, setDeleting] = useState(false)

  useEffect(() => {
    let cancelled = false
    Promise.all([getExpense(expenseId), getTrip(tripId)])
      .then(([expenseData, tripData]) => {
        if (cancelled) return
        setExpense(expenseData)
        setTrip(tripData)
      })
      .catch((err) => !cancelled && setError(err.message))
    return () => {
      cancelled = true
    }
  }, [expenseId, tripId])

  const handleDelete = async () => {
    setDeleting(true)
    try {
      await deleteExpense(expenseId)
      navigate(`/trips/${tripId}`)
    } catch (err) {
      setError(err.message)
      setDeleting(false)
    }
  }

  if (!expense) {
    return (
      <div className="page">
        <Link className="back-link" to={`/trips/${tripId}`}>
          ← Trip
        </Link>
        <p className={error ? 'status error' : 'muted'}>{error ?? 'Loading…'}</p>
      </div>
    )
  }

  const bonusIds = new Set(expense.bonuses.map((bonus) => bonus.user_id))
  const shareTotal = expense.shares.reduce(
    (sum, share) => sum + share.share_amount,
    0,
  )

  return (
    <div className="page">
      <Link className="back-link" to={`/trips/${tripId}`}>
        ← Trip
      </Link>

      <section className="profile">
        <div className="profile-text">
          <h1>{expense.description ?? `Expense #${expense.expense_id}`}</h1>
          <p className="muted">
            {money(expense.amount)} · paid by{' '}
            {expense.payer?.name ?? `user ${expense.user_id}`}
          </p>
          <p className="muted">
            {SPLIT_LABEL[expense.split_type] ?? 'Split'} between{' '}
            {expense.shares.length} people
          </p>
        </div>
      </section>

      <section className="section">
        <h2>Who owes what</h2>
        <ul className="share-list bonus-list">
          {expense.shares.map((share) => (
            <li key={share.expense_share_id}>
              <span>
                {share.user?.name ?? `user ${share.user_id}`}
                {bonusIds.has(share.user_id) ? ' · took the extra 0.01' : ''}
              </span>
              <span>{money(share.share_amount)}</span>
            </li>
          ))}
          <li className="share-total">
            <span>Total</span>
            <span>{money(shareTotal)}</span>
          </li>
        </ul>
        {expense.bonuses.length > 0 && (
          <p className="muted">
            {expense.bonuses.length} bonus point
            {expense.bonuses.length === 1 ? ' was' : 's were'} recorded for this
            expense. Editing or deleting it hands them back.
          </p>
        )}
      </section>

      {trip?.is_finished ? (
        <section className="section">
          <p className="muted">
            This trip is finished, so its expenses are locked. Reopen the trip to
            edit or delete this one.
          </p>
        </section>
      ) : (
      <section className="section">
        <div className="section-head">
          <Link
            className="button"
            to={`/trips/${tripId}/expenses/${expenseId}/edit`}
          >
            Edit
          </Link>
          {confirming ? (
            <span className="confirm-row">
              <button
                type="button"
                className="button danger"
                onClick={handleDelete}
                disabled={deleting}
              >
                {deleting ? 'Deleting…' : 'Confirm delete'}
              </button>
              <button
                type="button"
                className="button"
                onClick={() => setConfirming(false)}
                disabled={deleting}
              >
                Cancel
              </button>
            </span>
          ) : (
            <button
              type="button"
              className="button danger"
              onClick={() => setConfirming(true)}
            >
              Delete
            </button>
          )}
        </div>
        {confirming && !deleting && (
          <p className="muted">
            Deletes this expense and its shares, and returns every bonus point it
            handed out. Cannot be undone.
          </p>
        )}
        {error && <p className="status error">{error}</p>}
      </section>
      )}
    </div>
  )
}

export default ExpensePage
