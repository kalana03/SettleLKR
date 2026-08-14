import { Route, Routes } from 'react-router-dom'
import './App.css'
import HomePage from './pages/HomePage'
import CreateTripPage from './pages/CreateTripPage'
import TripPage from './pages/TripPage'
import NewExpensePage from './pages/NewExpensePage'
import ExpensePage from './pages/ExpensePage'
import EditExpensePage from './pages/EditExpensePage'
import SettlePage from './pages/SettlePage'

function App() {
  return (
    <main id="center">
      <Routes>
        <Route path="/" element={<HomePage />} />
        <Route path="/trips/new" element={<CreateTripPage />} />
        <Route path="/trips/:tripId" element={<TripPage />} />
        <Route path="/trips/:tripId/settle" element={<SettlePage />} />
        <Route path="/trips/:tripId/expenses/new" element={<NewExpensePage />} />
        <Route
          path="/trips/:tripId/expenses/:expenseId"
          element={<ExpensePage />}
        />
        <Route
          path="/trips/:tripId/expenses/:expenseId/edit"
          element={<EditExpensePage />}
        />
        <Route path="*" element={<HomePage />} />
      </Routes>
    </main>
  )
}

export default App
