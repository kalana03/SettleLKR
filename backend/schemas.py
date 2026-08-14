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
    users: list[UserOut] = []
