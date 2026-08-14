import { useEffect, useMemo, useState } from 'react'
import './CreateTripForm.css'
import './LogExpenseForm.css'

const round2 = (value) => Math.round(value * 100) / 100

const SPLIT_TYPES = [
  { key: 'equal', label: 'Equally' },
  { key: 'exact', label: 'Exact amounts' },
  { key: 'percent', label: 'Percentages' },
]

// Preview only. The backend decides the real leftover cents from bonus points,
// so this shows the floor everyone is guaranteed plus how many cents are loose.
function equalPreview(amount, count) {
  const totalCents = Math.round(amount * 100)
  const base = Math.floor(totalCents / count)
  return { base: base / 100, leftover: totalCents - base * count }
}

// An existing expense only stores final amounts, so editing prefills the typed
// fields from its shares. Percentages are derived back out of the amounts.
function prefill(expense) {
  if (!expense) return null
  const exact = {}
  const percent = {}
  for (const share of expense.shares) {
    exact[share.user_id] = String(share.share_amount)
    percent[share.user_id] = String(
      round2((share.share_amount / expense.amount) * 100),
    )
  }
  return {
    payerId: String(expense.user_id),
    amount: String(expense.amount),
    description: expense.description ?? '',
    splitType: expense.split_type ?? 'exact',
    participantIds: expense.shares.map((share) => share.user_id),
    exact,
    percent,
  }
}

function LogExpenseForm({
  trip,
  onLog,
  busy = false,
  expense = null,
  title = 'New expense',
  submitLabel = 'Log expense',
}) {
  const members = trip.users
  const start = prefill(expense)

  const [payerId, setPayerId] = useState(
    start?.payerId ?? String(members[0]?.user_id ?? ''),
  )
  const [amount, setAmount] = useState(start?.amount ?? '')
  const [description, setDescription] = useState(start?.description ?? '')
  const [splitType, setSplitType] = useState(start?.splitType ?? 'equal')
  const [participantIds, setParticipantIds] = useState(
    start?.participantIds ?? members.map((user) => user.user_id),
  )
  const [exact, setExact] = useState(start?.exact ?? {})
  const [percent, setPercent] = useState(start?.percent ?? {})

  useEffect(() => {
    if (expense) return // an edit keeps whatever was prefilled
    setPayerId(String(members[0]?.user_id ?? ''))
    setParticipantIds(members.map((user) => user.user_id))
  }, [trip.trip_id]) // eslint-disable-line react-hooks/exhaustive-deps

  // Deselecting someone drops their typed amount too, so a stale number can never
  // be sent for a person who is out of the split.
  const toggleParticipant = (id) => {
    const dropValue = (table) => {
      const { [id]: _removed, ...rest } = table
      return rest
    }
    setParticipantIds((ids) => {
      if (!ids.includes(id)) return [...ids, id]
      setExact(dropValue)
      setPercent(dropValue)
      return ids.filter((i) => i !== id)
    })
  }

  const participants = members.filter((user) =>
    participantIds.includes(user.user_id),
  )

  const numericAmount = Number(amount)
  const hasAmount =
    amount !== '' && Number.isFinite(numericAmount) && numericAmount > 0

  // The last participant is never typed in. Their field holds whatever is left
  // of the expense, so an exact split always lands on the amount and a percentage
  // split always lands on 100 without the user doing the subtraction.
  const lastId = participants.at(-1)?.user_id ?? null

  const sumOfOthers = (table) =>
    round2(
      participants
        .slice(0, -1)
        .reduce((sum, user) => sum + (Number(table[user.user_id]) || 0), 0),
    )

  const exactOthers = useMemo(() => sumOfOthers(exact), [exact, participantIds]) // eslint-disable-line react-hooks/exhaustive-deps
  const percentOthers = useMemo(
    () => sumOfOthers(percent),
    [percent, participantIds], // eslint-disable-line react-hooks/exhaustive-deps
  )

  const exactRemainder = hasAmount ? round2(round2(numericAmount) - exactOthers) : null
  const percentRemainder = round2(100 - percentOthers)

  // Only way these go negative is the typed fields overshooting the total.
  const exactBalanced = exactRemainder !== null && exactRemainder >= -0.0001
  const percentBalanced = percentRemainder >= -0.0001

  const valueFor = (user, table, remainder) =>
    user.user_id === lastId
      ? remainder === null || remainder < 0
        ? ''
        : remainder.toFixed(2)
      : (table[user.user_id] ?? '')

  const canSubmit =
    !busy &&
    payerId !== '' &&
    hasAmount &&
    participants.length > 0 &&
    (splitType === 'equal'
      ? true
      : splitType === 'exact'
        ? exactBalanced
        : percentBalanced)

  const handleSubmit = (event) => {
    event.preventDefault()
    if (!canSubmit) return

    // Everyone selected gets a row, including a zero one - being in the split
    // with nothing owed is different from being left out of it.
    const rows = (table, key, remainder) =>
      participants.map((user) => ({
        user_id: user.user_id,
        [key]:
          user.user_id === lastId ? remainder : round2(Number(table[user.user_id]) || 0),
      }))

    onLog({
      trip_id: trip.trip_id,
      user_id: Number(payerId),
      amount: round2(numericAmount),
      description: description.trim() || null,
      split_type: splitType,
      participant_ids: splitType === 'equal' ? participantIds : [],
      shares:
        splitType === 'exact'
          ? rows(exact, 'share_amount', exactRemainder)
          : [],
      percents:
        splitType === 'percent'
          ? rows(percent, 'percent', percentRemainder)
          : [],
    })
  }

  const preview =
    splitType === 'equal' && hasAmount && participants.length > 0
      ? equalPreview(round2(numericAmount), participants.length)
      : null

  const amountRows = (table, setTable, suffix, remainder) => (
    <div className="exact-rows">
      {participants.map((user) => {
        const isLast = user.user_id === lastId
        return (
          <label key={user.user_id} className="exact-row">
            <span>
              {user.name}
              {isLast && <span className="row-note">gets the rest</span>}
            </span>
            <span className="amount-input">
              <input
                type="number"
                min="0"
                step="0.01"
                value={valueFor(user, table, remainder)}
                onChange={(event) =>
                  setTable((current) => ({
                    ...current,
                    [user.user_id]: event.target.value,
                  }))
                }
                placeholder="0"
                readOnly={isLast}
                tabIndex={isLast ? -1 : undefined}
                className={isLast ? 'derived' : undefined}
              />
              {suffix}
            </span>
          </label>
        )
      })}
    </div>
  )

  return (
    <form className="trip-form expense-form" onSubmit={handleSubmit}>
      <h1>{title}</h1>

      <label className="field">
        <span>Amount</span>
        <input
          type="number"
          min="0"
          step="0.01"
          value={amount}
          onChange={(event) => setAmount(event.target.value)}
          placeholder="0.00"
        />
      </label>

      <label className="field">
        <span>What for</span>
        <input
          type="text"
          value={description}
          onChange={(event) => setDescription(event.target.value)}
          placeholder="Dinner at Cafe Chill"
          autoComplete="off"
        />
      </label>

      <label className="field">
        <span>Paid by</span>
        <select value={payerId} onChange={(event) => setPayerId(event.target.value)}>
          {members.map((user) => (
            <option key={user.user_id} value={user.user_id}>
              {user.name}
            </option>
          ))}
        </select>
      </label>

      <fieldset className="field">
        <legend>Split between (tap to remove someone)</legend>
        <div className="members">
          {members.map((user) => (
            <label
              key={user.user_id}
              className={
                participantIds.includes(user.user_id) ? 'member selected' : 'member'
              }
            >
              <input
                type="checkbox"
                checked={participantIds.includes(user.user_id)}
                onChange={() => toggleParticipant(user.user_id)}
              />
              {user.name}
            </label>
          ))}
        </div>
        {participants.length === 0 && (
          <p className="split-total off">Pick at least one person.</p>
        )}
      </fieldset>

      <fieldset className="field">
        <legend>Split</legend>
        <div className="members">
          {SPLIT_TYPES.map((type) => (
            <label
              key={type.key}
              className={splitType === type.key ? 'member selected' : 'member'}
            >
              <input
                type="radio"
                name="split-type"
                checked={splitType === type.key}
                onChange={() => setSplitType(type.key)}
              />
              {type.label}
            </label>
          ))}
        </div>
      </fieldset>

      {splitType === 'equal' && preview && (
        <p className="split-total ok">
          {preview.base.toFixed(2)} each
          {preview.leftover > 0
            ? ` · ${(preview.leftover / 100).toFixed(2)} left over, goes to whoever holds the fewest bonus points`
            : ''}
        </p>
      )}

      {splitType === 'exact' && (
        <fieldset className="field">
          <legend>Exact amounts</legend>
          {amountRows(exact, setExact, '', exactRemainder)}
          {!hasAmount ? (
            <p className="split-total off">Enter the amount first.</p>
          ) : exactBalanced ? (
            <p className="split-total ok">
              {exactOthers.toFixed(2)} typed ·{' '}
              {participants.at(-1)?.name} covers the remaining{' '}
              {exactRemainder.toFixed(2)}
            </p>
          ) : (
            <p className="split-total bad">
              Typed amounts exceed the expense by{' '}
              {Math.abs(exactRemainder).toFixed(2)}
            </p>
          )}
        </fieldset>
      )}

      {splitType === 'percent' && (
        <fieldset className="field">
          <legend>Percentages</legend>
          {amountRows(percent, setPercent, '%', percentRemainder)}
          {percentBalanced ? (
            <p className="split-total ok">
              {percentOthers.toFixed(2)}% typed · {participants.at(-1)?.name}{' '}
              covers the remaining {percentRemainder.toFixed(2)}%
            </p>
          ) : (
            <p className="split-total bad">
              Typed percentages exceed 100% by{' '}
              {Math.abs(percentRemainder).toFixed(2)}
            </p>
          )}
        </fieldset>
      )}

      <button type="submit" disabled={!canSubmit}>
        {busy ? 'Saving…' : submitLabel}
      </button>
    </form>
  )
}

export default LogExpenseForm
