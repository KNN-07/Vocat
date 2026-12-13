import { useEffect, useRef, useState, type FormEvent } from 'react'
import { ArrowLeft, ExternalLink, LoaderCircle, Plus, Sparkles } from 'lucide-react'
import { defaultModel, generateCards } from './gemini'
import { format, useLanguage } from './i18n'
import type { Pack, Word } from './types'

type GenerateProps = {
  pack: Pack
  apiKey: string
  setApiKey: (key: string) => void
  add: (cards: Word[]) => void
}

export function Generate({ pack, apiKey, setApiKey, add }: GenerateProps) {
  const { t } = useLanguage()
  const [model, setModel] = useState('')
  const [topic, setTopic] = useState('')
  const [count, setCount] = useState('10')
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<'key' | 'modelError' | 'quota' | 'response' | 'network'>()
  const [cards, setCards] = useState<Word[]>([])
  const [excluded, setExcluded] = useState<string[]>([])
  const selected = cards.filter(card => !excluded.includes(card.id))
  const request = useRef<AbortController | null>(null)
  const translation = pack.translation || 'en-US'

  useEffect(() => () => request.current?.abort(), [])

  async function generate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (request.current) return
    const controller = new AbortController()
    request.current = controller
    setError(undefined)
    setPending(true)
    try {
      const words = await generateCards(apiKey, model, topic, pack.language, translation, Number(count), controller.signal)
      if (controller.signal.aborted) return
      setCards(words)
      setExcluded([])
    } catch (reason) {
      if (controller.signal.aborted) return
      const code = reason instanceof Error ? reason.message : ''
      if (code === 'key' || code === 'quota' || code === 'network') setError(code)
      else setError(code === 'model' ? 'modelError' : 'response')
    } finally {
      request.current = null
      if (!controller.signal.aborted) setPending(false)
    }
  }

  if (cards.length) return (
    <div className="stack">
      <p className="hint" role="status">{t.aiHint}</p>
      {cards.map(card => (
        <label className="choice" key={card.id}>
          <input type="checkbox" checked={!excluded.includes(card.id)} onChange={event => {
            setExcluded(event.target.checked ? excluded.filter(id => id !== card.id) : [...excluded, card.id])
          }} />
          <span>
            <strong lang={pack.language}>{card.term}</strong>
            {card.reading && <span className="hint"> ({card.reading})</span>}
            {' — '}<span lang={translation}>{card.meaning}</span>
            {card.example && <><br /><span className="hint">{card.example}</span></>}
          </span>
        </label>
      ))}
      <div className="row">
        <button type="button" className="secondary" onClick={() => setCards([])}>
          <ArrowLeft size={17} />{t.retry}
        </button>
        <button type="button" className="primary" disabled={!selected.length} onClick={() => add(selected)}>
          <Plus size={17} />{format(t.addCards, selected.length)}
        </button>
      </div>
    </div>
  )

  return (
    <form className="stack" onSubmit={generate} aria-busy={pending}>
      <label>{t.keyLabel}
        <input type="password" autoComplete="off" required disabled={pending}
          value={apiKey} onChange={event => setApiKey(event.target.value)} />
      </label>
      <p className="hint">
        {t.keyHelp}{' '}
        <a href="https://aistudio.google.com/apikey" target="_blank" rel="noopener noreferrer">
          {t.getKey} <ExternalLink size={13} />
        </a>
      </p>
      <label>{t.topic}
        <input required maxLength={500} value={topic} disabled={pending} onChange={event => setTopic(event.target.value)} />
      </label>
      <div className="fields">
        <label>{t.count}
          <input type="number" required min={1} max={50} value={count} disabled={pending}
            onChange={event => setCount(event.target.value)} />
        </label>
        <label>{t.model}
          <input placeholder={defaultModel} spellCheck={false} value={model} disabled={pending}
            onChange={event => setModel(event.target.value)} />
        </label>
      </div>
      {error && <p role="alert" className="error">{t[error]}</p>}
      <button className="primary" type="submit" disabled={pending || !topic.trim() || !apiKey.trim()}>
        {pending ? <><LoaderCircle size={18} />{t.generating}</> : <><Sparkles size={18} />{t.generate}</>}
      </button>
    </form>
  )
}
