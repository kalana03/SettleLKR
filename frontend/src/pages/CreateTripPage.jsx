import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import CreateTripForm from '../components/CreateTripForm'
import { createTrip } from '../api'
import './pages.css'

function CreateTripPage() {
  const navigate = useNavigate()
  const [error, setError] = useState(null)
  const [saving, setSaving] = useState(false)

  const handleCreate = async (trip) => {
    setSaving(true)
    setError(null)
    try {
      await createTrip({ trip_name: trip.name, member_ids: trip.memberIds })
      navigate('/') // back to the home screen, which reloads the trip list
    } catch (err) {
      setError(err.message)
      setSaving(false)
    }
  }

  return (
    <div className="page">
      <Link className="back-link" to="/">
        ← Trips
      </Link>
      <CreateTripForm onCreate={handleCreate} busy={saving} />
      {error && <p className="status error">{error}</p>}
    </div>
  )
}

export default CreateTripPage
