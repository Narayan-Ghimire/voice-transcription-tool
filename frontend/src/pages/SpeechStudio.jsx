import { useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import NewTranscription from './NewTranscription.jsx'
import TextToSpeech from './TextToSpeech.jsx'

// One page, two tabs. The URL (/new or /tts) picks the tab so existing links keep working.
export const TABS = [
  { path: '/new', label: 'Speech to Text', Component: NewTranscription },
  { path: '/tts', label: 'Text to Speech', Component: TextToSpeech },
]

export default function SpeechStudio() {
  const { pathname } = useLocation()
  const navigate = useNavigate()
  const active = TABS.find((t) => t.path === pathname) ?? TABS[0]
  // Mount a tab on first visit, then keep it mounted so its state survives tab switches.
  const [visited, setVisited] = useState(() => new Set([active.path]))
  if (!visited.has(active.path)) setVisited(new Set(visited).add(active.path))

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div role="tablist" className="inline-flex rounded-lg border border-gray-200 bg-white p-1">
        {TABS.map((t) => {
          const selected = t.path === active.path
          return (
            <button
              key={t.path}
              type="button"
              role="tab"
              aria-selected={selected}
              onClick={() => !selected && navigate(t.path)}
              className={`rounded-md px-4 py-2 text-sm font-medium ${selected ? 'bg-gray-900 text-white' : 'text-gray-700 hover:bg-gray-100'}`}
            >
              {t.label}
            </button>
          )
        })}
      </div>
      {TABS.map(({ path, Component }) =>
        visited.has(path) ? (
          <div key={path} role="tabpanel" hidden={path !== active.path}>
            <Component />
          </div>
        ) : null,
      )}
    </div>
  )
}
