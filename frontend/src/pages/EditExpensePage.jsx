import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import LogExpenseForm from '../components/LogExpenseForm'
import { getExpense, getTrip, updateExpense } from '../api'
import './pages.css'

function EditExpensePage() {
  const { tripId, expenseId } = useParams()
  const navigate = useNavigate()
  const [trip, setTrip] = useState(null)
  const [expense, setExpense] = useState(null)
  const [error, setError] = useState(null)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    let cancelled = false
    Promise.all([getTrip(tripId), getExpense(expenseId)])
      .then(([tripData, expenseData]) => {
        if (cancelled) return
        setTrip(tripData)
        setExpense(expenseData)
      })
      .catch((err) => !cancelled && setError(err.message))
    return () => {
      cancelled = true
    }
  }, [tripId, expenseId])

  const handleSave = async (payload) => {
    setSaving(true)
    setError(null)
    try {
      await updateExpense(expenseId, payload)
      navigate(`/trips/${tripId}/expenses/${expenseId}`)
    } catch (err) {
      setError(err.message)
      setSaving(false)
    }
  }

  return (
    <div className="page">
      <Link className="back-link" to={`/trips/${tripId}/expenses/${expenseId}`}>
        ← Expense
      </Link>
      {trip && expense && (
        <LogExpenseForm
          trip={trip}
          expense={expense}
          onLog={handleSave}
          busy={saving}
          title="Edit expense"
          submitLabel="Save changes"
        />
      )}
      {error && <p className="status error">{error}</p>}
    </div>
  )
}

export default EditExpensePage
