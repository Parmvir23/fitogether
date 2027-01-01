import { useEffect, useState } from 'react'
import { ArrowRight, Bookmark, BookmarkCheck } from 'lucide-react'
import { savedVocabulary, vocabularyForDate, type VocabularyWord } from './vocabularyWords'
import './vocabulary.css'

export function useDailyVocabulary() {
  const [daily, setDaily] = useState(() => vocabularyForDate(new Date()))
  useEffect(() => {
    const refresh = () => setDaily(vocabularyForDate(new Date()))
    const timer = window.setInterval(refresh, 30_000)
    window.addEventListener('focus', refresh)
    return () => { window.clearInterval(timer); window.removeEventListener('focus', refresh) }
  }, [])
  return daily
}

export function VocabularyShortcut({ daily, onOpen, current }: {
  daily: ReturnType<typeof vocabularyForDate>; onOpen: () => void; current: boolean
}) {
  return <section className="sidebar-vocabulary" aria-labelledby="sidebar-vocabulary-heading">
    <h2 id="sidebar-vocabulary-heading">Daily vocabulary</h2>
    <p><span lang="pa-Guru">{daily.punjabi.term}</span> <span className="sidebar-pronunciation">{daily.punjabi.pronunciation}</span></p>
    <p>{daily.english.term}</p>
    <button className="text-link" onClick={onOpen} aria-current={current ? 'page' : undefined}>Explore words <ArrowRight size={16} aria-hidden="true"/></button>
  </section>
}

export function VocabularyPage({ daily, profileKey }: {
  daily: ReturnType<typeof vocabularyForDate>; profileKey: string
}) {
  const storageKey = `fitogether-vocabulary-v1:${profileKey}`
  const [saved, setSaved] = useState(() => {
    try { return savedVocabulary(localStorage.getItem(storageKey)) }
    catch { return [] }
  })
  const [error, setError] = useState('')
  useEffect(() => {
    const onStorage = (event: StorageEvent) => {
      if (event.storageArea === localStorage && (event.key === storageKey || event.key === null)) setSaved(savedVocabulary(event.newValue))
    }
    window.addEventListener('storage', onStorage)
    return () => window.removeEventListener('storage', onStorage)
  }, [storageKey])

  function toggle(word: VocabularyWord, shouldSave: boolean) {
    try {
      const current = savedVocabulary(localStorage.getItem(storageKey)).filter(item => item.id !== word.id)
      const next = shouldSave ? [word, ...current] : current
      localStorage.setItem(storageKey, JSON.stringify(next.map(item => item.id)))
      setSaved(next)
      setError('')
    } catch { setError('Saved words are unavailable because this browser blocked storage.') }
  }

  return <div className="vocabulary-page">
    <header className="welcome-row"><div><h1>Daily vocabulary<span>.</span></h1><p className="lead">Learn one Punjabi word and one English word each day.</p></div></header>
    {error && <p role="alert">{error}</p>}
    <section aria-labelledby="vocabulary-today"><h2 id="vocabulary-today">Today’s words</h2>
      <div className="vocabulary-grid">{[daily.punjabi, daily.english].map(word => <WordCard key={word.id} word={word}
        saved={saved.some(item => item.id === word.id)} onToggle={toggle}/>)}</div>
    </section>
    <section aria-labelledby="vocabulary-saved"><h2 id="vocabulary-saved">Saved words</h2>
      <p className="lead">Saved words stay in this browser for your profile.</p>
      {saved.length > 0
        ? <div className="vocabulary-grid">{saved.map(word => <WordCard key={word.id} word={word} saved onToggle={toggle}/>)}</div>
        : <p>Save a word to find it here later.</p>}
    </section>
  </div>
}

function WordCard({ word, saved, onToggle }: {
  word: VocabularyWord; saved: boolean; onToggle: (word: VocabularyWord, shouldSave: boolean) => void
}) {
  const punjabi = 'pronunciation' in word
  return <article className="settings-section vocabulary-card">
    <p className="vocabulary-language">{punjabi ? 'Punjabi · Gurmukhi' : 'English'}</p>
    <h3 lang={punjabi ? 'pa-Guru' : 'en'}>{word.term}</h3>
    {punjabi && <p className="vocabulary-pronunciation">Pronunciation <span lang="pa-Latn">{word.pronunciation}</span></p>}
    <p>{word.meaning}</p>
    <p className="vocabulary-example"><span lang={punjabi ? 'pa-Guru' : 'en'}>{word.example}</span>
      {punjabi && <span>{word.exampleTranslation}</span>}
    </p>
    <button type="button" className={saved ? "secondary-button vocabulary-saved-button" : "secondary-button"} aria-label={saved ? `Remove saved word: ${word.term}` : `Save word: ${word.term}`} onClick={() => onToggle(word, !saved)}>
      {saved ? <><BookmarkCheck size={16} aria-hidden="true"/> Remove saved word</> : <><Bookmark size={16} aria-hidden="true"/> Save word</>}
    </button>
  </article>
}
