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

* [Node.js](https://nodejs.org/) (v16 or higher)
* [Python](https://www.python.org/) (3.9 or higher)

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

# Start the backend server
uvicorn main:app --reload

```

> **Note:** The first time you run the server, SQLAlchemy will automatically create a `trip_expenses.db` file in the `backend` directory containing your full relational schema.

* **API Base URL:** `http://localhost:8000`
* **Interactive API Documentation (Swagger):** `http://localhost:8000/docs`

### 2. Frontend Setup

The frontend is built with Vite for a rapid development experience.

```bash
# Open a new terminal and navigate to the frontend directory
cd frontend

# Install Node dependencies
npm install

# Install Axios for API requests
npm install axios

# Start the development server
npm run dev

```

* **Frontend Application:** `http://localhost:5173`

---

## 🗺️ Database Schema Reference

The backend utilizes the following relational structure:

* **`users`**: Stores user profiles (`user_id`, `username`, `email`, etc.).
* **`trips`**: Stores trip details (`trip_id`, `trip_name`).
* **`trip_users`**: A many-to-many junction table linking users to the trips they are attending.
* **`expenses`**: Records a payment made by a single user for a trip (`expense_id`, `amount`, `payer_id`).
* **`expense_shares`**: Breaks down a single expense into the exact amounts owed by other users (`share_amount`, `user_id`, `expense_id`).