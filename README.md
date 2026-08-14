# 🌍 SettleLKR
---

## 📂 Project Structure

```text
trip-expense-tracker/
├── backend/                  # Python FastAPI Backend
│   ├── main.py               # Application entry point & DB initialization
│   ├── database.py           # DB connection & session management
│   ├── models.py             # SQLAlchemy database models (tables)
│   ├── schemas.py            # (Planned) Pydantic validation models
│   ├── crud.py               # (Planned) Database interaction logic
│   ├── routers/              # (Planned) API endpoints
│   └── venv/                 # Python virtual environment
│
└── frontend/                 # React Frontend
    ├── public/               
    ├── src/                  
    │   ├── App.jsx           # Main React component
    │   ├── main.jsx          
    │   └── ...               
    ├── package.json          
    └── vite.config.js        

```
---

## 🚀 Getting Started

### Prerequisites

Before you begin, ensure you have the following installed on your machine:

* [Node.js](https://nodejs.org/) — `^20.19.0` or `>=22.12.0` (required by Vite 8)
* [Python](https://www.python.org/) 3.10 or higher (the code uses `X | None` type syntax)

### 1. Backend Setup

The backend serves the REST API and manages the SQLite database.

```bash
# Navigate to the backend directory
cd backend

# Create a virtual environment
# Windows: python -m venv venv
# macOS/Linux: python3 -m venv venv
python -m venv venv

# Activate the virtual environment
# Windows: venv\Scripts\activate
# macOS/Linux: source venv/bin/activate
source venv/bin/activate

# Install the required dependencies
pip install fastapi uvicorn sqlalchemy pydantic

# Start the backend server (must be run from the backend/ directory)
uvicorn main:app --reload

```

> **Note:** The first time you run the server, SQLAlchemy will automatically create a `trip_expenses.db` file in the `backend` directory containing your full relational schema.

> **Run it from `backend/`.** The database URL is relative (`sqlite:///./trip_expenses.db`), so starting `uvicorn` from the repository root silently creates a second, empty database there instead of using the real one.

> **Keep it on port 8000.** The frontend calls `http://127.0.0.1:8000` (hardcoded in `src/api.js`) and the backend only allows CORS from port `5173`. Changing either port means editing both sides.

* **API Base URL:** `http://localhost:8000`
* **Interactive API Documentation (Swagger):** `http://localhost:8000/docs`

### 2. Frontend Setup

The frontend is built with Vite for a rapid development experience.

```bash
# Open a new terminal and navigate to the frontend directory
cd frontend

# Install Node dependencies (react, react-dom, react-router-dom, vite)
npm install

# Start the development server
npm run dev

```

* **Frontend Application:** `http://localhost:5173`

> Start the backend first. The home screen loads the profile, trips, and pending
> payments on mount, so with the API down it renders its error state instead.

> If port 5173 is already taken, Vite falls back to 5174 and the API will reject
> the requests — free the port, or add the new origin to `allow_origins` in
> `backend/main.py`.

---

## 🗺️ Database Schema Reference

The backend utilizes the following relational structure:

* **`users`**: Stores user profiles (`user_id`, `username`, `email`, etc.).
* **`trips`**: Stores trip details (`trip_id`, `trip_name`, `owner_id`, `is_finished`).
* **`trip_users`**: A many-to-many junction table linking users to the trips they are attending, plus `bonus_points` — the rounding ledger for that person on that trip.
* **`expenses`**: Records a payment made by a single user for a trip (`expense_id`, `amount`, `description`, `split_type`, `user_id` = payer).
* **`expense_shares`**: Breaks down a single expense into the exact amounts owed by other users (`share_amount`, `user_id`, `expense_id`).
* **`bonus`**: Audit trail of who absorbed a leftover 0.01 on which expense (`expense_id`, `user_id`), so an edit or delete can hand those points back.

---

## 🧠 Assumptions

Decisions made where the requirements left room. Worth reading before extending anything.

### Money and rounding

* **Amounts are rupees; all split arithmetic runs on whole 0.01 units.** Floats are only used at the storage and API boundary. A split can never leave a fraction of a unit unaccounted for, so an expense's shares always sum to exactly its amount.
* **No prioritisation in who receives a bonus point.** When several participants are tied on the lowest `bonus_points`, the leftover 0.01 goes to one of them picked at random — not by name, seniority, user ID, or who paid. Ties are common on a fresh trip, so a deterministic rule would systematically favour the same person.
* **Bonus points are per trip, not global.** Absorbing extra 0.01s on one trip has no effect on any other trip.
* **Only participants of an expense are eligible.** Trip members left out of a split are neither considered for its leftover nor charged a point. Someone on 0% of a percentage split is in the split but owes nothing, so they are excluded from leftovers too.
* **Editing an expense rescores it against the ledger as it stands now.** The old points are released first, then the split is recomputed — an edit is not layered on top of what the previous version did. A rejected edit rolls back, so a failed save never silently loses points.
* **Exact-amount splits never generate leftovers.** The amounts are typed in and validated to sum to the total, so there is nothing to round.

### Splitting

* **Equal splits divide by participant count, not by any weighting.** No per-person multipliers (e.g. a couple counting as two).
* **The last participant's field is derived, not typed.** In exact and percentage modes the final person's amount is whatever remains, and their input is read-only. This makes an unbalanced split impossible to submit rather than merely invalid.
* **A participant with a 0.00 share is still a participant.** Being in the split owing nothing is recorded differently from being left out of it.

### Settling up

* **Each trip settles independently.** Balances do not net across trips, because the people involved differ. If you owe someone on one trip and they owe you on another, that surfaces as two separate payments.
* **"Minimum" is only claimed when it is proven.** Up to 12 people with a non-zero balance, an exact solver finds the provably smallest set of payments. Above that it falls back to a greedy heuristic and the API reports `method: "greedy"`, which the UI surfaces rather than overclaiming.
* **Settlement is a live recommendation, not a record.** There is no `settlements` table — nothing tracks that a suggested payment actually happened. The same debts keep showing until offsetting expenses are logged.

### Scope

* **No authentication.** The signed-in user is hardcoded as `DUMMY_OWNER_ID = 1` and served from `GET /me`. Every trip is created by, and every "pending payments" view belongs to, that user.
* **Users are seeded, not registered.** Five fixed users are created on startup if missing. There is no sign-up flow.
* **The trip creator is always a member.** They are added to `trip_users` automatically and cannot be deselected in the form.
* **A finished trip is locked, not archived.** `POST /trips/{id}/finish` closes it: the New Expense button disappears and the API rejects create, edit, and delete with `409`. All reads, including settlement, stay available. It is reversible via `/reopen`.
* **`is_active` on expenses is honoured but never set to false.** Balances filter on it, but no endpoint writes it — soft-delete is wired up and unused; deleting an expense removes the row.
* **Schema changes are applied by hand.** No migration tool. New columns were added with one-off `ALTER TABLE` statements and `Base.metadata.create_all` handles new tables.