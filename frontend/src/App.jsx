import './App.css'
import CreateTripForm from './components/CreateTripForm'

function App() {
  const handleCreate = (trip) => {
    // TODO: POST to the backend once the trips endpoint exists.
    console.log('create trip', trip)
  }

  return (
    <main id="center">
      <CreateTripForm onCreate={handleCreate} />
    </main>
  )
}

export default App
