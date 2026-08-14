import { useEffect, useState } from 'react'
import { getMe, getUsers } from '../api'
import './CreateTripForm.css'

function CreateTripForm({ onCreate, busy = false }) {
  const [name, setName] = useState('')
  const [memberIds, setMemberIds] = useState([])
  const [users, setUsers] = useState([])
  const [me, setMe] = useState(null)
  const [error, setError] = useState(null)

  useEffect(() => {
    let cancelled = false
    Promise.all([getMe(), getUsers()])
      .then(([profile, allUsers]) => {
        if (cancelled) return
        setMe(profile)
        // The creator joins their own trip automatically, so keep them off the list.
        setUsers(allUsers.filter((user) => user.user_id !== profile.user_id))
      })
      .catch((err) => {
        if (!cancelled) setError(err.message)
      })
    return () => {
      cancelled = true
    }
  }, [])

  const toggleMember = (id) => {
    setMemberIds((ids) =>
      ids.includes(id) ? ids.filter((i) => i !== id) : [...ids, id],
    )
  }

  const canSubmit = name.trim() !== '' && !busy

  const handleSubmit = (event) => {
    event.preventDefault()
    if (!canSubmit) return
    onCreate({ name: name.trim(), memberIds })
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
        <legend>Members{me ? ` (${me.name} is added automatically)` : ''}</legend>
        {error && <p className="status error">{error}</p>}
        <div className="members">
          {users.map((user) => (
            <label
              key={user.user_id}
              className={
                memberIds.includes(user.user_id) ? 'member selected' : 'member'
              }
            >
              <input
                type="checkbox"
                checked={memberIds.includes(user.user_id)}
                onChange={() => toggleMember(user.user_id)}
              />
              {user.name}
            </label>
          ))}
        </div>
      </fieldset>

      <button type="submit" disabled={!canSubmit}>
        {busy ? 'Creating…' : 'Create trip'}
      </button>
    </form>
  )
}

export default CreateTripForm
