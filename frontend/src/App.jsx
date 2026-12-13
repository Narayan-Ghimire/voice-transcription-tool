import { NavLink, Route, Routes } from 'react-router-dom'
import Dashboard from './pages/Dashboard.jsx'
import NewTranscription from './pages/NewTranscription.jsx'
import History from './pages/History.jsx'
import TranscriptionDetail from './pages/TranscriptionDetail.jsx'
import ModelComparison from './pages/ModelComparison.jsx'
import TextToSpeech from './pages/TextToSpeech.jsx'

const NAV = [
  { to: '/', label: 'Dashboard', end: true },
  { to: '/new', label: 'New Transcription' },
  { to: '/history', label: 'History' },
  { to: '/compare', label: 'Model Comparison' },
  { to: '/tts', label: 'Text to Speech' },
]

export default function App() {
  return (
    <div className="flex min-h-screen flex-col md:flex-row">
      {/* Top bar on small screens, fixed-width sticky sidebar from md up. */}
      <aside className="sticky top-0 z-10 shrink-0 border-b border-gray-200 bg-white md:h-screen md:w-56 md:border-r md:border-b-0">
        <div className="px-4 pt-4 pb-2 text-sm font-semibold text-gray-900 md:px-6 md:py-5">Transcription Review</div>
        <nav className="flex flex-wrap gap-1 px-2 pb-2 md:flex-col md:flex-nowrap md:px-3 md:pb-0">
          {NAV.map((n) => (
            <NavLink
              key={n.to}
              to={n.to}
              end={n.end}
              className={({ isActive }) =>
                `shrink-0 whitespace-nowrap rounded-md px-3 py-2 text-sm ${isActive ? 'bg-gray-900 text-white' : 'text-gray-700 hover:bg-gray-100'}`
              }
            >
              {n.label}
            </NavLink>
          ))}
        </nav>
      </aside>
      <main className="min-w-0 flex-1 p-4 sm:p-6 lg:p-8">
        <Routes>
          <Route path="/" element={<Dashboard />} />
          <Route path="/new" element={<NewTranscription />} />
          <Route path="/history" element={<History />} />
          <Route path="/history/:id" element={<TranscriptionDetail />} />
          <Route path="/compare" element={<ModelComparison />} />
          <Route path="/tts" element={<TextToSpeech />} />
          <Route path="*" element={<p>Page not found.</p>} />
        </Routes>
      </main>
    </div>
  )
}
