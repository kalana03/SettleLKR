const API_URL = 'http://127.0.0.1:8000'

async function request(path, options) {
  const response = await fetch(`${API_URL}${path}`, options)
  const data = await response.json().catch(() => ({}))
  if (!response.ok) {
    throw new Error(
      typeof data.detail === 'string'
        ? data.detail
        : `Request failed (${response.status})`,
    )
  }
  return data
}

const postJson = (path, body) =>
  request(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })

export const getMe = () => request('/me')
export const getUsers = () => request('/users')
export const getTrips = (userId) =>
  request(userId ? `/trips?user_id=${userId}` : '/trips')
export const getTrip = (tripId) => request(`/trips/${tripId}`)
export const getTripExpenses = (tripId) => request(`/trips/${tripId}/expenses`)
export const getTripMembers = (tripId) => request(`/trips/${tripId}/members`)
export const getSettlement = (tripId) => request(`/trips/${tripId}/settlement`)
export const getPending = (userId) => request(`/users/${userId}/pending`)
export const finishTrip = (tripId) => postJson(`/trips/${tripId}/finish`, {})
export const reopenTrip = (tripId) => postJson(`/trips/${tripId}/reopen`, {})
export const getExpense = (expenseId) => request(`/expenses/${expenseId}`)
export const createTrip = (body) => postJson('/trips', body)
export const createExpense = (body) => postJson('/expenses', body)

export const updateExpense = (expenseId, body) =>
  request(`/expenses/${expenseId}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })

export const deleteExpense = async (expenseId) => {
  const response = await fetch(`${API_URL}/expenses/${expenseId}`, {
    method: 'DELETE',
  })
  if (!response.ok) {
    const data = await response.json().catch(() => ({}))
    throw new Error(
      typeof data.detail === 'string'
        ? data.detail
        : `Request failed (${response.status})`,
    )
  }
}
