from typing import Literal

from pydantic import BaseModel, ConfigDict, Field


class UserOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    user_id: int
    name: str | None = None
    email: str | None = None
    username: str | None = None


class TripCreate(BaseModel):
    trip_name: str = Field(min_length=1)
    member_ids: list[int] = Field(default_factory=list)


class TripOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    trip_id: int
    trip_name: str
    owner_id: int | None = None
    is_finished: bool = False
    users: list[UserOut] = []


class TripMemberOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    user_id: int
    name: str | None = None
    bonus_points: int = 0


class ExactShareIn(BaseModel):
    user_id: int
    share_amount: float = Field(ge=0)


class PercentShareIn(BaseModel):
    user_id: int
    percent: float = Field(ge=0, le=100)


class ExpenseCreate(BaseModel):
    trip_id: int
    user_id: int  # who paid
    amount: float = Field(gt=0)
    description: str | None = None
    split_type: Literal["equal", "exact", "percent"]

    # split_type == "equal": everyone in this list owes amount / len(participants)
    participant_ids: list[int] = Field(default_factory=list)

    # split_type == "exact": explicit per-person amounts that must sum to `amount`
    shares: list[ExactShareIn] = Field(default_factory=list)

    # split_type == "percent": per-person percentages that must sum to 100
    percents: list[PercentShareIn] = Field(default_factory=list)


class ExpenseShareOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    expense_share_id: int
    user_id: int
    share_amount: float
    user: UserOut | None = None


class BalanceOut(BaseModel):
    user_id: int
    name: str | None = None
    paid: float  # what this person put on the table
    owed: float  # what their shares add up to
    net: float  # positive means the trip owes them


class TransferOut(BaseModel):
    from_user_id: int
    from_name: str | None = None
    to_user_id: int
    to_name: str | None = None
    amount: float


class SettlementOut(BaseModel):
    balances: list[BalanceOut] = []
    transfers: list[TransferOut] = []
    transfer_count: int = 0
    method: Literal["exact", "greedy"] = "exact"


class PendingTripOut(BaseModel):
    trip_id: int
    trip_name: str
    is_finished: bool = False
    net: float  # this user's balance on the trip
    you_pay: list[TransferOut] = []
    you_receive: list[TransferOut] = []


class PendingOut(BaseModel):
    """Everything one user still has to hand over or collect, across all trips."""

    user_id: int
    total_you_pay: float = 0
    total_you_receive: float = 0
    payment_count: int = 0
    trips: list[PendingTripOut] = []


class BonusOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    user_id: int
    user: UserOut | None = None


class ExpenseOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    expense_id: int
    trip_id: int
    user_id: int
    amount: float
    description: str | None = None
    split_type: str | None = None
    is_active: bool
    payer: UserOut | None = None
    shares: list[ExpenseShareOut] = []
    bonuses: list[BonusOut] = []  # who absorbed a leftover 0.01 on this expense
