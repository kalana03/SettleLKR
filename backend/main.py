import random

from fastapi import Depends, FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy.orm import Session

import models  # ⚠️ CRITICAL: Import your models so SQLAlchemy knows what tables to build
import schemas
import settle
from database import Base, SessionLocal, engine, get_db

# ==========================================
# 1. INITIATE THE DATABASE 🏗️
# ==========================================
# This line checks if the tables exist in trip_expenses.db.
# If they don't, it creates them based on the schemas in models.py.
Base.metadata.create_all(bind=engine)

# ==========================================
# 2. DUMMY DATA (no auth yet) 👤
# ==========================================
# Until logins exist, every trip is created by this hardcoded user.
DUMMY_OWNER_ID = 1

# Mirrors the placeholder list in the frontend so the member FKs resolve.
SEED_USERS = [
    (1, "Kalana"),
    (2, "Nimal"),
    (3, "Sanduni"),
    (4, "Tharindu"),
    (5, "Amaya"),
]


def seed_users():
    db = SessionLocal()
    try:
        for user_id, name in SEED_USERS:
            if db.get(models.User, user_id) is None:
                db.add(
                    models.User(
                        user_id=user_id,
                        name=name,
                        email=f"{name.lower()}@example.com",
                        username=name.lower(),
                    )
                )
        db.commit()
    finally:
        db.close()


seed_users()

# ==========================================
# 3. FASTAPI APP 🌐
# ==========================================
app = FastAPI()

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://127.0.0.1:5173"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/")
def read_root():
    return {"message": "API is running and Database is initialized! 🚀"}


@app.get("/users", response_model=list[schemas.UserOut])
def list_users(db: Session = Depends(get_db)):
    return db.query(models.User).order_by(models.User.user_id).all()


@app.get("/me", response_model=schemas.UserOut)
def read_me(db: Session = Depends(get_db)):
    """The signed-in user. Hardcoded until auth exists."""
    user = db.get(models.User, DUMMY_OWNER_ID)
    if user is None:
        raise HTTPException(status_code=404, detail="Dummy user is missing")
    return user


@app.get("/users/{user_id}", response_model=schemas.UserOut)
def read_user(user_id: int, db: Session = Depends(get_db)):
    user = db.get(models.User, user_id)
    if user is None:
        raise HTTPException(status_code=404, detail=f"Unknown user_id: {user_id}")
    return user


@app.get("/trips", response_model=list[schemas.TripOut])
def list_trips(user_id: int | None = None, db: Session = Depends(get_db)):
    """All trips, or only the ones `user_id` is a member of."""
    query = db.query(models.Trip)
    if user_id is not None:
        query = query.join(models.TripUser).filter(models.TripUser.user_id == user_id)
    return query.order_by(models.Trip.trip_id.desc()).all()


@app.get("/trips/{trip_id}", response_model=schemas.TripOut)
def read_trip(trip_id: int, db: Session = Depends(get_db)):
    trip = db.get(models.Trip, trip_id)
    if trip is None:
        raise HTTPException(status_code=404, detail=f"Unknown trip_id: {trip_id}")
    return trip


@app.post("/trips", response_model=schemas.TripOut, status_code=201)
def create_trip(payload: schemas.TripCreate, db: Session = Depends(get_db)):
    trip_name = payload.trip_name.strip()
    if not trip_name:
        raise HTTPException(status_code=422, detail="trip_name cannot be empty")

    # Owner is always a member of their own trip.
    member_ids = list(dict.fromkeys([DUMMY_OWNER_ID, *payload.member_ids]))

    members = db.query(models.User).filter(models.User.user_id.in_(member_ids)).all()
    missing = set(member_ids) - {user.user_id for user in members}
    if missing:
        raise HTTPException(
            status_code=404, detail=f"Unknown user_id(s): {sorted(missing)}"
        )

    trip = models.Trip(trip_name=trip_name, owner_id=DUMMY_OWNER_ID)
    db.add(trip)
    db.flush()  # populate trip.trip_id before writing the junction rows

    for user_id in member_ids:
        db.add(models.TripUser(trip_id=trip.trip_id, user_id=user_id))

    db.commit()
    db.refresh(trip)
    return trip


# ==========================================
# 4. EXPENSES 💸
# ==========================================
# Amounts are rupees. All the split arithmetic runs on whole 0.01 units so a
# division can never leave a fraction of a unit lying around unaccounted for.
def to_units(amount: float) -> int:
    return round(amount * 100)


def to_rupees(units: int) -> float:
    return units / 100


def award_leftovers(
    db: Session, trip_id: int, user_ids: list[int], leftover: int
) -> set[int]:
    """
    Pick who absorbs the `leftover` 0.01s a split could not divide cleanly.

    The participants with the fewest bonus points on this trip go first, ties are
    broken randomly, and every 0.01 handed out costs the receiver one bonus point.
    That way the same person does not eat the extra 0.01 on every single expense.

    `leftover` is always smaller than the number of participants, so nobody is
    picked twice. Only the participants of this expense are considered or charged
    a point - the other trip members are left alone.
    """
    if leftover <= 0:
        return set()

    rows = (
        db.query(models.TripUser)
        .filter(
            models.TripUser.trip_id == trip_id,
            models.TripUser.user_id.in_(user_ids),
        )
        .all()
    )
    random.shuffle(rows)  # random tie-break between equal bonus_points
    rows.sort(key=lambda row: row.bonus_points)

    receivers = rows[:leftover]
    for row in receivers:
        row.bonus_points += 1
    return {row.user_id for row in receivers}


def release_bonuses(db: Session, expense: models.Expense) -> None:
    """
    Undo the rounding bookkeeping for an expense: give back every bonus point it
    handed out and drop its `bonus` rows. Called before an edit recomputes the
    split and before a delete removes the expense, so the ledger never drifts.
    """
    for bonus in expense.bonuses:
        row = db.get(models.TripUser, (expense.trip_id, bonus.user_id))
        if row is not None and row.bonus_points > 0:
            row.bonus_points -= 1
    expense.bonuses.clear()  # delete-orphan cascade removes the rows
    db.flush()


def split_equally(
    db: Session, trip_id: int, amount: float, user_ids: list[int]
) -> tuple[list[tuple[int, float]], set[int]]:
    """
    Split `amount` evenly. The remainder 0.01s go to the participants with the
    lowest bonus points, so the shares add back up to exactly `amount`.
    """
    base, remainder = divmod(to_units(amount), len(user_ids))
    receivers = award_leftovers(db, trip_id, user_ids, remainder)
    return [
        (user_id, to_rupees(base + (1 if user_id in receivers else 0)))
        for user_id in user_ids
    ], receivers


def split_by_percent(
    db: Session, trip_id: int, amount: float, percents: list[schemas.PercentShareIn]
) -> tuple[list[tuple[int, float]], set[int]]:
    """
    Turn percentages into amounts. Each share is floored to 0.01, then the
    leftovers are handed out by the same bonus-point rule as an equal split.
    Flooring loses under 0.01 per person, so the leftover is always smaller than
    the number of participants.
    """
    total_units = to_units(amount)
    floored = [(share, int(total_units * share.percent / 100)) for share in percents]
    leftover = total_units - sum(units for _, units in floored)

    # Somebody on 0% is in the split but owes nothing, so they are not eligible
    # for a leftover - it belongs to the people who actually carry a percentage.
    receivers = award_leftovers(
        db,
        trip_id,
        [share.user_id for share in percents if share.percent > 0],
        leftover,
    )
    return [
        (share.user_id, to_rupees(units + (1 if share.user_id in receivers else 0)))
        for share, units in floored
    ], receivers


def build_split(
    db: Session, trip: models.Trip, payload: schemas.ExpenseCreate
) -> tuple[list[tuple[int, float]], set[int]]:
    """
    Validate a payload against its trip and turn it into concrete shares plus the
    set of people who absorbed a leftover 0.01. Everything that can be rejected is
    rejected before `award_leftovers` mutates any bonus points.
    """
    if trip.is_finished:
        raise HTTPException(
            status_code=409, detail="This trip is finished. Reopen it to make changes."
        )

    member_ids = {user.user_id for user in trip.users}
    if payload.user_id not in member_ids:
        raise HTTPException(
            status_code=422,
            detail=f"Payer {payload.user_id} is not a member of this trip",
        )

    # Whoever is left in the split after the form's deselections.
    if payload.split_type == "equal":
        participant_ids = list(payload.participant_ids)
    elif payload.split_type == "exact":
        participant_ids = [share.user_id for share in payload.shares]
    else:  # "percent"
        participant_ids = [share.user_id for share in payload.percents]

    if not participant_ids:
        raise HTTPException(
            status_code=422, detail="An expense needs at least one participant"
        )
    if len(set(participant_ids)) != len(participant_ids):
        raise HTTPException(status_code=422, detail="Duplicate participant")

    outsiders = set(participant_ids) - member_ids
    if outsiders:
        raise HTTPException(
            status_code=422,
            detail=f"Not members of this trip: {sorted(outsiders)}",
        )

    if payload.split_type == "equal":
        shares, receivers = split_equally(
            db, trip.trip_id, payload.amount, participant_ids
        )
    elif payload.split_type == "exact":
        total = round(sum(share.share_amount for share in payload.shares), 2)
        if abs(total - round(payload.amount, 2)) > 0.005:
            raise HTTPException(
                status_code=422,
                detail=f"Shares total {total} but the expense is {payload.amount}",
            )
        shares = [
            (share.user_id, round(share.share_amount, 2)) for share in payload.shares
        ]
        receivers = set()  # nothing to round, the amounts were typed in
    else:  # "percent"
        total_percent = round(sum(share.percent for share in payload.percents), 4)
        if abs(total_percent - 100) > 0.01:
            raise HTTPException(
                status_code=422,
                detail=f"Percentages total {total_percent}, they must add up to 100",
            )
        shares, receivers = split_by_percent(
            db, trip.trip_id, payload.amount, payload.percents
        )

    # Guardrail: the shares must reconcile to the expense exactly, never 0.01 over
    # or under. Every split path above works in whole units to guarantee it.
    if sum(to_units(share) for _, share in shares) != to_units(payload.amount):
        raise HTTPException(
            status_code=500, detail="Split did not reconcile to the expense amount"
        )

    return shares, receivers


def write_split(
    db: Session,
    expense: models.Expense,
    shares: list[tuple[int, float]],
    receivers: set[int],
) -> None:
    """Persist the share rows and the `bonus` audit rows for an expense."""
    for user_id, share_amount in shares:
        db.add(
            models.ExpenseShare(
                expense_id=expense.expense_id,
                user_id=user_id,
                share_amount=share_amount,
            )
        )
    for user_id in sorted(receivers):
        db.add(models.Bonus(expense_id=expense.expense_id, user_id=user_id))


@app.get("/trips/{trip_id}/members", response_model=list[schemas.TripMemberOut])
def list_trip_members(trip_id: int, db: Session = Depends(get_db)):
    """Trip members with the rounding bonus points they have picked up here."""
    trip = db.get(models.Trip, trip_id)
    if trip is None:
        raise HTTPException(status_code=404, detail=f"Unknown trip_id: {trip_id}")

    rows = (
        db.query(models.TripUser)
        .filter(models.TripUser.trip_id == trip_id)
        .order_by(models.TripUser.user_id)
        .all()
    )
    names = {user.user_id: user.name for user in trip.users}
    return [
        schemas.TripMemberOut(
            user_id=row.user_id,
            name=names.get(row.user_id),
            bonus_points=row.bonus_points,
        )
        for row in rows
    ]


def compute_balances(db: Session, trip: models.Trip) -> dict[int, dict[str, int]]:
    """
    What each member paid and what they owe, in whole 0.01 units. Only active
    expenses count. The two sides are equal in total, because every expense's
    shares are built to add up to its amount exactly.
    """
    books = {
        user.user_id: {"paid": 0, "owed": 0, "name": user.name} for user in trip.users
    }

    expenses = (
        db.query(models.Expense)
        .filter(
            models.Expense.trip_id == trip.trip_id,
            models.Expense.is_active.is_(True),
        )
        .all()
    )
    for expense in expenses:
        if expense.user_id in books:
            books[expense.user_id]["paid"] += to_units(expense.amount)
        for share in expense.shares:
            if share.user_id in books:
                books[share.user_id]["owed"] += to_units(share.share_amount)

    return books


def settle_trip(db: Session, trip: models.Trip) -> schemas.SettlementOut:
    """Who should pay whom to clear one trip, in as few payments as possible."""
    books = compute_balances(db, trip)
    nets = {user_id: entry["paid"] - entry["owed"] for user_id, entry in books.items()}

    if sum(nets.values()) != 0:
        raise HTTPException(
            status_code=500, detail="Trip balances do not add up to zero"
        )

    transfers, method = settle.settle(nets)
    names = {user_id: entry["name"] for user_id, entry in books.items()}

    return schemas.SettlementOut(
        balances=[
            schemas.BalanceOut(
                user_id=user_id,
                name=entry["name"],
                paid=to_rupees(entry["paid"]),
                owed=to_rupees(entry["owed"]),
                net=to_rupees(nets[user_id]),
            )
            for user_id, entry in sorted(books.items())
        ],
        transfers=[
            schemas.TransferOut(
                from_user_id=transfer.from_user_id,
                from_name=names.get(transfer.from_user_id),
                to_user_id=transfer.to_user_id,
                to_name=names.get(transfer.to_user_id),
                amount=to_rupees(transfer.units),
            )
            for transfer in transfers
        ],
        transfer_count=len(transfers),
        method=method,
    )


@app.get("/trips/{trip_id}/settlement", response_model=schemas.SettlementOut)
def read_settlement(trip_id: int, db: Session = Depends(get_db)):
    trip = db.get(models.Trip, trip_id)
    if trip is None:
        raise HTTPException(status_code=404, detail=f"Unknown trip_id: {trip_id}")
    return settle_trip(db, trip)


@app.get("/users/{user_id}/pending", response_model=schemas.PendingOut)
def read_pending(user_id: int, db: Session = Depends(get_db)):
    """
    Every payment this user still has to make or collect, across all their trips.
    Each trip is settled on its own - debts do not net off between trips, because
    the people involved are different.
    """
    if db.get(models.User, user_id) is None:
        raise HTTPException(status_code=404, detail=f"Unknown user_id: {user_id}")

    trips = (
        db.query(models.Trip)
        .join(models.TripUser)
        .filter(models.TripUser.user_id == user_id)
        .order_by(models.Trip.trip_id.desc())
        .all()
    )

    pending: list[schemas.PendingTripOut] = []
    total_pay = 0
    total_receive = 0

    for trip in trips:
        settlement = settle_trip(db, trip)
        you_pay = [t for t in settlement.transfers if t.from_user_id == user_id]
        you_receive = [t for t in settlement.transfers if t.to_user_id == user_id]
        if not you_pay and not you_receive:
            continue  # nothing outstanding for this user on this trip

        net = next(
            (b.net for b in settlement.balances if b.user_id == user_id), 0.0
        )
        total_pay += sum(to_units(t.amount) for t in you_pay)
        total_receive += sum(to_units(t.amount) for t in you_receive)
        pending.append(
            schemas.PendingTripOut(
                trip_id=trip.trip_id,
                trip_name=trip.trip_name,
                is_finished=trip.is_finished,
                net=net,
                you_pay=you_pay,
                you_receive=you_receive,
            )
        )

    return schemas.PendingOut(
        user_id=user_id,
        total_you_pay=to_rupees(total_pay),
        total_you_receive=to_rupees(total_receive),
        payment_count=sum(len(t.you_pay) + len(t.you_receive) for t in pending),
        trips=pending,
    )


@app.post("/trips/{trip_id}/finish", response_model=schemas.TripOut)
def finish_trip(trip_id: int, db: Session = Depends(get_db)):
    """Close a trip. No expenses can be added or changed until it is reopened."""
    trip = db.get(models.Trip, trip_id)
    if trip is None:
        raise HTTPException(status_code=404, detail=f"Unknown trip_id: {trip_id}")
    trip.is_finished = True
    db.commit()
    db.refresh(trip)
    return trip


@app.post("/trips/{trip_id}/reopen", response_model=schemas.TripOut)
def reopen_trip(trip_id: int, db: Session = Depends(get_db)):
    trip = db.get(models.Trip, trip_id)
    if trip is None:
        raise HTTPException(status_code=404, detail=f"Unknown trip_id: {trip_id}")
    trip.is_finished = False
    db.commit()
    db.refresh(trip)
    return trip


@app.get("/trips/{trip_id}/expenses", response_model=list[schemas.ExpenseOut])
def list_trip_expenses(trip_id: int, db: Session = Depends(get_db)):
    if db.get(models.Trip, trip_id) is None:
        raise HTTPException(status_code=404, detail=f"Unknown trip_id: {trip_id}")
    return (
        db.query(models.Expense)
        .filter(models.Expense.trip_id == trip_id)
        .order_by(models.Expense.expense_id)
        .all()
    )


@app.post("/expenses", response_model=schemas.ExpenseOut, status_code=201)
def create_expense(payload: schemas.ExpenseCreate, db: Session = Depends(get_db)):
    trip = db.get(models.Trip, payload.trip_id)
    if trip is None:
        raise HTTPException(
            status_code=404, detail=f"Unknown trip_id: {payload.trip_id}"
        )

    shares, receivers = build_split(db, trip, payload)

    expense = models.Expense(
        trip_id=payload.trip_id,
        user_id=payload.user_id,
        amount=round(payload.amount, 2),
        description=(payload.description or "").strip() or None,
        split_type=payload.split_type,
        is_active=True,
    )
    db.add(expense)
    db.flush()  # populate expense.expense_id before writing the child rows

    write_split(db, expense, shares, receivers)
    db.commit()
    db.refresh(expense)
    return expense


@app.get("/expenses/{expense_id}", response_model=schemas.ExpenseOut)
def read_expense(expense_id: int, db: Session = Depends(get_db)):
    expense = db.get(models.Expense, expense_id)
    if expense is None:
        raise HTTPException(status_code=404, detail=f"Unknown expense_id: {expense_id}")
    return expense


@app.put("/expenses/{expense_id}", response_model=schemas.ExpenseOut)
def update_expense(
    expense_id: int, payload: schemas.ExpenseCreate, db: Session = Depends(get_db)
):
    """
    Rewrite an expense. The old bonus points are handed back first, then the split
    is recomputed from scratch - so an edit is scored on the ledger as it stands
    now, not on top of what the previous version of this expense did.
    """
    expense = db.get(models.Expense, expense_id)
    if expense is None:
        raise HTTPException(status_code=404, detail=f"Unknown expense_id: {expense_id}")
    if payload.trip_id != expense.trip_id:
        raise HTTPException(
            status_code=422, detail="An expense cannot be moved to another trip"
        )

    trip = db.get(models.Trip, expense.trip_id)
    release_bonuses(db, expense)

    try:
        shares, receivers = build_split(db, trip, payload)
    except HTTPException:
        db.rollback()  # put the released bonus points back
        raise

    expense.shares.clear()  # delete-orphan cascade removes the old share rows
    db.flush()

    expense.user_id = payload.user_id
    expense.amount = round(payload.amount, 2)
    expense.description = (payload.description or "").strip() or None
    expense.split_type = payload.split_type

    write_split(db, expense, shares, receivers)
    db.commit()
    db.refresh(expense)
    return expense


@app.delete("/expenses/{expense_id}", status_code=204)
def delete_expense(expense_id: int, db: Session = Depends(get_db)):
    """Remove an expense and give back the bonus points it handed out."""
    expense = db.get(models.Expense, expense_id)
    if expense is None:
        raise HTTPException(status_code=404, detail=f"Unknown expense_id: {expense_id}")

    trip = db.get(models.Trip, expense.trip_id)
    if trip is not None and trip.is_finished:
        raise HTTPException(
            status_code=409, detail="This trip is finished. Reopen it to make changes."
        )

    release_bonuses(db, expense)
    db.delete(expense)  # cascade takes the share rows with it
    db.commit()
