"""
Working out who pays whom at the end of a trip.

Everything in here is plain data in and plain data out - no FastAPI, no request
objects - so the arithmetic can be exercised on its own. Amounts are whole 0.01
units, never floats, so a settlement can never be a hundredth of a rupee off.
"""

from dataclasses import dataclass

# Above this many people with a non-zero balance the exact solver is too slow
# (it walks every subset), so we fall back to the greedy one.
EXACT_LIMIT = 12


@dataclass
class Transfer:
    from_user_id: int  # pays
    to_user_id: int  # gets paid
    units: int


def greedy_transfers(nets: dict[int, int]) -> list[Transfer]:
    """
    Repeatedly settle the biggest debtor against the biggest creditor. Every
    transfer zeroes at least one person out, so this needs at most n-1 of them.
    """
    debtors = sorted(
        ((user_id, -units) for user_id, units in nets.items() if units < 0),
        key=lambda pair: -pair[1],
    )
    creditors = sorted(
        ((user_id, units) for user_id, units in nets.items() if units > 0),
        key=lambda pair: -pair[1],
    )

    transfers: list[Transfer] = []
    i = j = 0
    while i < len(debtors) and j < len(creditors):
        debtor_id, owed = debtors[i]
        creditor_id, due = creditors[j]
        paid = min(owed, due)
        transfers.append(Transfer(debtor_id, creditor_id, paid))

        debtors[i] = (debtor_id, owed - paid)
        creditors[j] = (creditor_id, due - paid)
        if debtors[i][1] == 0:
            i += 1
        if creditors[j][1] == 0:
            j += 1

    return transfers


def exact_transfers(nets: dict[int, int]) -> list[Transfer]:
    """
    The provably smallest set of transfers.

    Splitting the group into as many self-contained zero-sum pockets as possible
    is what minimises the count: a pocket of k people always needs exactly k-1
    transfers, so more pockets means fewer transfers overall. Finding the most
    pockets is the partition problem, hence the exponential search and the
    EXACT_LIMIT guard.
    """
    user_ids = list(nets)
    values = [nets[user_id] for user_id in user_ids]
    count = len(user_ids)
    full = (1 << count) - 1

    sums = [0] * (1 << count)
    for mask in range(1, 1 << count):
        low = mask & -mask
        sums[mask] = sums[mask ^ low] + values[low.bit_length() - 1]

    # best[mask] = most zero-sum pockets `mask` can be carved into, or -1 if the
    # people in `mask` do not sum to zero and so cannot be carved up at all.
    best = [-1] * (1 << count)
    chosen = [0] * (1 << count)
    best[0] = 0

    for mask in range(1, 1 << count):
        if sums[mask] != 0:
            continue
        low = mask & -mask  # anchor on one person so each pocket is counted once
        submask = mask
        while submask:
            if submask & low and sums[submask] == 0 and best[mask ^ submask] >= 0:
                if best[mask ^ submask] + 1 > best[mask]:
                    best[mask] = best[mask ^ submask] + 1
                    chosen[mask] = submask
            submask = (submask - 1) & mask

    # Walk the chosen pockets back out and settle each one on its own. Greedy is
    # optimal inside a pocket that cannot be split further.
    transfers: list[Transfer] = []
    mask = full
    while mask:
        pocket = chosen[mask]
        transfers.extend(
            greedy_transfers(
                {
                    user_ids[index]: values[index]
                    for index in range(count)
                    if pocket >> index & 1
                }
            )
        )
        mask ^= pocket
    return transfers


def settle(nets: dict[int, int]) -> tuple[list[Transfer], str]:
    """
    Turn net balances into the payments that clear them. Returns the transfers
    and which method produced them, so the UI only claims "minimum" when it is.
    """
    if sum(nets.values()) != 0:
        raise ValueError("Balances do not sum to zero")

    live = {user_id: units for user_id, units in nets.items() if units != 0}
    if not live:
        return [], "exact"

    if len(live) <= EXACT_LIMIT:
        return exact_transfers(live), "exact"
    return greedy_transfers(live), "greedy"
