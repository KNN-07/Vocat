import { useEffect, useRef, useState } from 'react'
import { ArrowUp, BookOpen, Check, CircleHelp, Layers, MessagesSquare, Plus, SlidersHorizontal, Square, Trash2 } from 'lucide-react'
import { chat, completionsURL, contextLimit, defaultConnection, termKey, type Turn } from './assistant'
import { ConnectionForm } from './ConnectionForm'
import { Modal } from './Forms'
import { format, useLanguage } from './i18n'
import type { Pack, Word } from './types'

// Keep conversations in tab memory, separate from the persisted library and from other endpoints.
export function useChat() {
  const [config, configure] = useState(defaultConnection)
  const [packId, selectPack] = useState('')
  const [threads, setThreads] = useState<Record<string, { packId: string, turns: Turn[] }>>({})
  function forgetPack(id: string) {
    setThreads(all => Object.fromEntries(Object.entries(all).filter(([, thread]) => thread.packId !== id)))
  }
  return { config, configure, packId, selectPack, threads, setThreads, forgetPack }
}

type Props = ReturnType<typeof useChat> & {
  packs: Pack[], create: () => void, view: (pack: Pack) => void,
  add: (pack: Pack, cards: Word[]) => Promise<string | undefined>
}

export function Chat(props: Props) {
  const { t } = useLanguage()
  const { packs, config, packId, threads, setThreads } = props
  const [input, setInput] = useState('')
  const pack = packs.find(p => p.id === packId) ?? packs[0]
  if (!pack) return <section className="empty stack">
    <p>{t.empty}</p><button className="primary" onClick={props.create}><Plus/>{t.newPack}</button>
  </section>
  const endpoint = config.provider === 'gemini' ? 'gemini' : completionsURL(config.openai.base)
  const id = JSON.stringify([pack.id, pack.language, pack.translation, endpoint])
  return <Conversation {...props} key={id} pack={pack} input={input} setInput={setInput} turns={threads[id]?.turns ?? []}
    update={turns => setThreads(all => ({ ...all, [id]: { packId: pack.id, turns } }))}/>
}

function Conversation({ packs, pack, config, configure, selectPack, add, view, turns, update, input, setInput }: Props & {
  input: string, setInput: (value: string) => void
  pack: Pack, turns: Turn[], update: (turns: Turn[]) => void
}) {
  const { t, locale } = useLanguage()
  const [settings, setSettings] = useState(false)
  const [clearing, setClearing] = useState(false)
  const [pending, setPending] = useState('')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const [share, setShare] = useState(false)
  const request = useRef<AbortController | null>(null)
  const editor = useRef<HTMLTextAreaElement>(null)
  const log = useRef<HTMLDivElement>(null)
  const languages = new Intl.DisplayNames(locale, { type: 'language' })
  const ready = config.provider === 'openai' || !!config.gemini.key.trim()
  const busy = !!pending || saving
  const provider = config.provider === 'gemini' ? 'Gemini' : new URL(config.openai.base).host
  const terms = new Set(pack.cards.map(card => termKey(card.term)))
  const last = turns.at(-1)
  useEffect(() => () => request.current?.abort(), [])
  useEffect(() => {
    const el = log.current!
    // Keep the beginning of long drafts visible.
    const reply = el.querySelector('.exchange:last-child .chatReply')
    el.scrollTop = reply
      ? reply.getBoundingClientRect().top - el.getBoundingClientRect().top + el.scrollTop - 12
      : el.scrollHeight
  }, [turns.length, pending, last?.choice])

  function fill(text: string) {
    setInput(text)
    setError('')
    editor.current?.focus()
  }

  async function send() {
    const prompt = input.trim()
    if (!prompt || request.current || saving) return
    if (!ready) return setSettings(true)
    const controller = new AbortController()
    request.current = controller
    setError('')
    setPending(prompt)
    setInput('')
    editor.current?.focus()
    try {
      const result = await chat(config, pack, locale, turns, prompt, share, controller.signal)
      if (!controller.signal.aborted) update([...turns, { prompt, ...result }])
    } catch (reason) {
      if (controller.signal.aborted) return
      const code = reason instanceof Error ? reason.message : ''
      setError(code === 'key' || code === 'quota' || code === 'network' || code === 'modelError' ? t[code] : t.response)
      setInput(prompt)
    } finally {
      if (request.current === controller) {
        request.current = null
        setPending('')
      }
    }
  }

  function change(turn: Turn, patch: Partial<Turn>) {
    update(turns.map(item => item === turn ? { ...item, ...patch } : item))
  }

  async function save(turn: Turn, cards: Word[]) {
    if (busy || !cards.length) return
    setSaving(true)
    setError('')
    const failure = await add(pack, cards)
    setSaving(false)
    if (failure) setError(failure)
    else change(turn, { saved: cards.map(card => card.id) })
  }

  return <section className="chatPage">
    <div className="between chatHeading">
      <h1>{t.chat}</h1>
      <button className="secondary connection" disabled={busy} onClick={() => setSettings(true)}>
        <SlidersHorizontal/><span>{ready ? provider : t.connect}</span>
      </button>
    </div>
    <div className="panel chatPanel">
      <div className="chatBar">
        <select aria-label={t.chatPack} value={pack.id} disabled={busy} onChange={e => {
          setInput('')
          selectPack(e.target.value)
        }}>
          {packs.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select>
        <span className="hint">{languages.of(pack.language)} → {languages.of(pack.translation || 'en')}</span>
        <button className="icon" disabled={saving} title={t.viewPack} aria-label={t.viewPack} onClick={() => view(pack)}><BookOpen/></button>
        {!!turns.length && <button className="icon" title={t.clearChat} aria-label={t.clearChat} disabled={busy}
          onClick={() => setClearing(true)}><Trash2/></button>}
      </div>
      <div className="chatLog" ref={log} role="log" aria-label={t.chat} tabIndex={0}>
        {!turns.length && !pending && <div className="chatIntro">
          <img src="./cat.svg" alt=""/>
          <h2>{t.chatTitle.replace('{name}', () => languages.of(pack.language)!)}</h2>
          <p className="hint">{t.chatIntro}</p>
          <div className="starters">
            {([[Layers, t.makeCards, t.cardPrompt], [CircleHelp, t.quiz, share ? t.packQuiz : t.quizPrompt],
              [MessagesSquare, t.rolePlay, t.rolePrompt]] as const).map(([Icon, title, prompt]) =>
              <button className="secondary" key={title} onClick={() => fill(prompt)}><Icon/>{title}</button>)}
          </div>
        </div>}
        {turns.map((turn, index) => {
          const { quiz, choice, saved, excluded = [] } = turn
          const selected = turn.cards.filter(card => !excluded.includes(card.id) && !terms.has(termKey(card.term)))
          return <div key={index} className="exchange">
            <p className="chatPrompt" dir="auto">{turn.prompt}</p>
            <div className="chatReply">
              <img src="./cat.svg" alt="Vocat"/>
              <div>
                <p dir="auto">{turn.reply}</p>
                {!!turn.cards.length && <div className="draft">
                  <p className="hint">{t.aiHint}</p>
                  <div className="draftList">
                    {turn.cards.map(card => {
                      const duplicate = terms.has(termKey(card.term))
                      return <label className="choice" key={card.id}>
                        <input type="checkbox" disabled={busy || !!saved || duplicate}
                          checked={saved ? saved.includes(card.id) : !duplicate && !excluded.includes(card.id)}
                          onChange={e => change(turn, { excluded: e.target.checked
                            ? excluded.filter(id => id !== card.id) : [...excluded, card.id] })}/>
                        <span><b lang={pack.language} dir="auto">{card.term}</b>
                          {card.reading && <small> ({card.reading})</small>} — <span lang={pack.translation || 'en'}>{card.meaning}</span>
                          {duplicate && !saved && <small> · {t.alreadyAdded}</small>}
                          {card.example && <small dir="auto">{card.example}</small>}
                        </span>
                      </label>
                    })}
                  </div>
                  {saved ? <button className="textBtn" onClick={() => view(pack)}><Check/>{format(t.addedCards, saved.length)} · {t.viewPack}</button> :
                    <button className="primary" disabled={busy || !selected.length} onClick={() => save(turn, selected)}>
                      <Plus/>{format(t.addCards, selected.length)}
                    </button>}
                </div>}
                {quiz && <div className="chatQuiz">
                  <b dir="auto">{quiz.question}</b>
                  {quiz.choices.map((option, i) => <button key={i} disabled={busy || choice !== undefined}
                    className={choice === undefined ? '' : i === quiz.answer ? 'correct' : i === choice ? 'incorrect' : ''}
                    onClick={() => change(turn, { choice: i })}><span dir="auto">{option}</span>
                    {choice !== undefined && i === quiz.answer && <Check/>}
                  </button>)}
                  {choice !== undefined && <p role="status"><b>{choice === quiz.answer ? t.correct : t.incorrect}</b> {quiz.explanation}</p>}
                </div>}
                {last === turn && !busy && <div className="followUp">
                  {(quiz ? [t.nextQuiz, t.explain] : turn.cards.length ? [t.quizCards, t.simplify] : [t.turnIntoCards, t.explain])
                    .map(text => <button key={text} onClick={() => fill(text)}>{text}</button>)}
                </div>}
              </div>
            </div>
          </div>
        })}
        {pending && <div className="exchange">
          <p className="chatPrompt" dir="auto">{pending}</p>
          <p className="hint thinking" role="status">{t.thinking}</p>
        </div>}
      </div>
      <form className="composer" onSubmit={event => { event.preventDefault(); send() }}>
        {error && <p role="alert" className="error">{error}</p>}
        {!!pack.cards.length && <label className="choice">
          <input type="checkbox" checked={share} disabled={busy} onChange={event => setShare(event.target.checked)}/>
          {format(t.shareWords, Math.min(pack.cards.length, contextLimit))}
        </label>}
        <div className="composeBox">
          <textarea ref={editor} rows={2} maxLength={3000} aria-label={t.message} placeholder={t.message}
            dir="auto" value={input} readOnly={!!pending} onChange={event => setInput(event.target.value)}
            onKeyDown={event => {
              if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
                event.preventDefault()
                send()
              }
            }}/>
          {pending ? <button key="stop" type="button" className="icon" aria-label={t.stop} title={t.stop} onClick={() => {
            request.current?.abort()
            request.current = null
            setInput(pending)
            setPending('')
          }}><Square/></button> :
            <button key="send" className="icon" aria-label={t.send} title={t.send} disabled={!input.trim() || saving}><ArrowUp/></button>}
        </div>
        <p className="hint">{t.chatPrivacy}</p>
      </form>
    </div>
    {settings && <ConnectionForm value={config} close={() => setSettings(false)} save={value => {
      if (ready && (config.provider !== value.provider || config.openai.base !== value.openai.base)) setInput('')
      configure(value)
      setSettings(false)
      setError('')
    }}/>}
    {clearing && <Modal title={t.clearChat} close={() => setClearing(false)}>
      <div className="stack">
        <p>{t.clearConfirm}</p>
        <div className="row">
          <button className="secondary" onClick={() => setClearing(false)}>{t.cancel}</button>
          <button className="primary danger" onClick={() => {
            update([])
            setClearing(false)
            setInput('')
            setShare(false)
            setError('')
          }}>{t.clearChat}</button>
        </div>
      </div>
    </Modal>}
  </section>
}
