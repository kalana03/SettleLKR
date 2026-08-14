from fastapi import Depends, FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy.orm import Session

import models  # ⚠️ CRITICAL: Import your models so SQLAlchemy knows what tables to build
import schemas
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


@app.get("/trips", response_model=list[schemas.TripOut])
def list_trips(db: Session = Depends(get_db)):
    return db.query(models.Trip).order_by(models.Trip.trip_id).all()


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
