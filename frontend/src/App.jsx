import { NavLink, Route, Routes } from 'react-router-dom'
import Dashboard from './pages/Dashboard.jsx'
import NewTranscription from './pages/NewTranscription.jsx'
import History from './pages/History.jsx'
import TranscriptionDetail from './pages/TranscriptionDetail.jsx'
import ModelComparison from './pages/ModelComparison.jsx'

const NAV = [
  { to: '/', label: 'Dashboard', end: true },
  { to: '/new', label: 'New Transcription' },
  { to: '/history', label: 'History' },
  { to: '/compare', label: 'Model Comparison' },
]

export default function App() {
  return (
    <div className="flex min-h-screen">
      <aside className="w-56 shrink-0 border-r border-gray-200 bg-white">
        <div className="px-5 py-5 text-sm font-semibold text-gray-900">Transcription Review</div>
        <nav className="flex flex-col gap-1 px-3">
          {NAV.map((n) => (
            <NavLink
              key={n.to}
              to={n.to}
              end={n.end}
              className={({ isActive }) =>
                `rounded-md px-3 py-2 text-sm ${isActive ? 'bg-gray-900 text-white' : 'text-gray-700 hover:bg-gray-100'}`
              }
            >
              {n.label}
            </NavLink>
          ))}
        </nav>
      </aside>
      <main className="min-w-0 flex-1 p-8">
        <Routes>
          <Route path="/" element={<Dashboard />} />
          <Route path="/new" element={<NewTranscription />} />
          <Route path="/history" element={<History />} />
          <Route path="/history/:id" element={<TranscriptionDetail />} />
          <Route path="/compare" element={<ModelComparison />} />
          <Route path="*" element={<p>Page not found.</p>} />
        </Routes>
      </main>
    </div>
  )
}
