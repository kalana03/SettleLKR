import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import LogExpenseForm from '../components/LogExpenseForm'
import { createExpense, getTrip } from '../api'
import './pages.css'

function NewExpensePage() {
  const { tripId } = useParams()
  const navigate = useNavigate()
  const [trip, setTrip] = useState(null)
  const [error, setError] = useState(null)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    let cancelled = false
    getTrip(tripId)
      .then((data) => !cancelled && setTrip(data))
      .catch((err) => !cancelled && setError(err.message))
    return () => {
      cancelled = true
    }
  }, [tripId])

  const handleLog = async (expense) => {
    setSaving(true)
    setError(null)
    try {
      await createExpense(expense)
      navigate(`/trips/${tripId}`) // back to the trip, which reloads its expenses
    } catch (err) {
      setError(err.message)
      setSaving(false)
    }
  }

  return (
    <div className="page">
      <Link className="back-link" to={`/trips/${tripId}`}>
        ← {trip?.trip_name ?? 'Trip'}
      </Link>
      {trip && <LogExpenseForm trip={trip} onLog={handleLog} busy={saving} />}
      {error && <p className="status error">{error}</p>}
    </div>
  )
}

export default NewExpensePage
