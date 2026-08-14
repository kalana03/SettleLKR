from sqlalchemy import Column, Integer, String, Float, Boolean, ForeignKey
from sqlalchemy.orm import relationship

# Import the declarative base from our database.py file
from database import Base

class User(Base):
    __tablename__ = "users"
    
    user_id = Column(Integer, primary_key=True, index=True)
    name = Column(String)
    email = Column(String, unique=True, index=True)
    contact_number = Column(String)
    username = Column(String, unique=True, index=True)
    
    # Relationships
    expenses_paid = relationship("Expense", back_populates="payer")
    expense_shares = relationship("ExpenseShare", back_populates="user")
    
    # Relationship to trips (Many-to-Many via TripUser)
    trips = relationship("Trip", secondary="trip_users", back_populates="users")

    # Trips this user created
    owned_trips = relationship("Trip", back_populates="owner")

class Trip(Base):
    __tablename__ = "trips"

    trip_id = Column(Integer, primary_key=True, index=True)
    trip_name = Column(String)
    owner_id = Column(Integer, ForeignKey("users.user_id"), index=True) # The person who created the trip

    # A finished trip is closed for new expenses until someone reopens it.
    is_finished = Column(
        Boolean, nullable=False, default=False, server_default="0"
    )

    # Relationships
    expenses = relationship("Expense", back_populates="trip")
    owner = relationship("User", back_populates="owned_trips")

    # Relationship to users (Many-to-Many via TripUser)
    users = relationship("User", secondary="trip_users", back_populates="trips")

class TripUser(Base):
    """
    Junction table mapping Many-to-Many relationship between Users and Trips.
    Uses a composite primary key (trip_id + user_id).
    """
    __tablename__ = "trip_users"
    
    trip_id = Column(Integer, ForeignKey("trips.trip_id"), primary_key=True)
    user_id = Column(Integer, ForeignKey("users.user_id"), primary_key=True)

    # Running total of the leftover 0.01s this member has absorbed on this trip.
    # The member with the fewest takes the next one, so rounding rotates instead
    # of always landing on the same person.
    bonus_points = Column(
        Integer, nullable=False, default=0, server_default="0"
    )

class Expense(Base):
    __tablename__ = "expenses"

    expense_id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.user_id")) # The person who paid
    trip_id = Column(Integer, ForeignKey("trips.trip_id")) # The trip it belongs to
    amount = Column(Float)
    description = Column(String) # What the money was spent on
    split_type = Column(String) # "equal", "exact" or "percent"
    is_active = Column(Boolean, default=True)

    # Relationships
    payer = relationship("User", back_populates="expenses_paid")
    trip = relationship("Trip", back_populates="expenses")
    shares = relationship(
        "ExpenseShare", back_populates="expense", cascade="all, delete-orphan"
    )
    bonuses = relationship(
        "Bonus", back_populates="expense", cascade="all, delete-orphan"
    )

class Bonus(Base):
    """
    Audit trail for the rounding leftovers: one row per person who absorbed an
    extra 0.01 on a given expense. Editing or deleting the expense reads these
    rows back to undo the matching TripUser.bonus_points, so the ledger stays
    correct instead of drifting.
    """
    __tablename__ = "bonus"

    expense_id = Column(Integer, ForeignKey("expenses.expense_id"), primary_key=True)
    user_id = Column(Integer, ForeignKey("users.user_id"), primary_key=True)

    # Relationships
    expense = relationship("Expense", back_populates="bonuses")
    user = relationship("User")

class ExpenseShare(Base):
    __tablename__ = "expense_shares"
    
    expense_share_id = Column(Integer, primary_key=True, index=True)
    expense_id = Column(Integer, ForeignKey("expenses.expense_id"))
    user_id = Column(Integer, ForeignKey("users.user_id")) # The person who owes this share
    share_amount = Column(Float)
    
    # Relationships
    expense = relationship("Expense", back_populates="shares")
    user = relationship("User", back_populates="expense_shares")