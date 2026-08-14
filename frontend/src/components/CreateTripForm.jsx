import { useState } from 'react'
import './CreateTripForm.css'

// Placeholder until the backend exposes a users endpoint.
const USERS = [
  { id: 1, name: 'Kalana' },
  { id: 2, name: 'Nimal' },
  { id: 3, name: 'Sanduni' },
  { id: 4, name: 'Tharindu' },
  { id: 5, name: 'Amaya' },
]

function CreateTripForm({ onCreate }) {
  const [name, setName] = useState('')
  const [memberIds, setMemberIds] = useState([])

  const toggleMember = (id) => {
    setMemberIds((ids) =>
      ids.includes(id) ? ids.filter((i) => i !== id) : [...ids, id],
    )
  }

  const canSubmit = name.trim() !== '' && memberIds.length > 0

  const handleSubmit = (event) => {
    event.preventDefault()
    if (!canSubmit) return
    onCreate({ name: name.trim(), memberIds })
    setName('')
    setMemberIds([])
  }

  return (
    <form className="trip-form" onSubmit={handleSubmit}>
      <h1>New trip</h1>

      <label className="field">
        <span>Trip name</span>
        <input
          type="text"
          value={name}
          onChange={(event) => setName(event.target.value)}
          placeholder="Ella weekend"
          autoComplete="off"
        />
      </label>

      <fieldset className="field">
        <legend>Members</legend>
        <div className="members">
          {USERS.map((user) => (
            <label
              key={user.id}
              className={
                memberIds.includes(user.id) ? 'member selected' : 'member'
              }
            >
              <input
                type="checkbox"
                checked={memberIds.includes(user.id)}
                onChange={() => toggleMember(user.id)}
              />
              {user.name}
            </label>
          ))}
        </div>
      </fieldset>

      <button type="submit" disabled={!canSubmit}>
        Create trip
      </button>
    </form>
  )
}

export default CreateTripForm
