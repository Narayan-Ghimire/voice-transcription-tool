import { NavLink, Route, Routes, useLocation } from 'react-router-dom'
import Dashboard from './pages/Dashboard.jsx'
import History from './pages/History.jsx'
import TranscriptionDetail from './pages/TranscriptionDetail.jsx'
import ModelComparison from './pages/ModelComparison.jsx'
import SpeechStudio, { TABS as STUDIO_TABS } from './pages/SpeechStudio.jsx'

const NAV = [
  { to: '/', label: 'Dashboard', end: true },
  { to: '/new', label: 'Speech Studio', also: STUDIO_TABS.map((t) => t.path) },
  { to: '/history', label: 'History' },
  { to: '/compare', label: 'Model Comparison' },
]

export default function App() {
  const { pathname } = useLocation()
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
                `shrink-0 whitespace-nowrap rounded-md px-3 py-2 text-sm ${isActive || n.also?.includes(pathname) ? 'bg-gray-900 text-white' : 'text-gray-700 hover:bg-gray-100'}`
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
          {/* Layout route: the studio stays mounted while switching between its two tabs. */}
          <Route element={<SpeechStudio />}>
            <Route path="/new" />
            <Route path="/tts" />
          </Route>
          <Route path="/history" element={<History />} />
          <Route path="/history/:id" element={<TranscriptionDetail />} />
          <Route path="/compare" element={<ModelComparison />} />
          <Route path="*" element={<p>Page not found.</p>} />
        </Routes>
      </main>
    </div>
  )
}
