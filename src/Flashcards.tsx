import { Banner } from './Banner'
import { useEffect, useState } from 'react'
import { ArrowRight, Volume2, X } from 'lucide-react'
import { format, useLanguage } from './i18n'
import type { StudyItem, Progress } from './types'
import { review, type Scheduler, type Grade, type Algorithm } from './scheduling'
import { pronounce, silence } from './media'

type SessionProps = {
  items: StudyItem[], practice: boolean, progress: Progress, scheduler: Scheduler, algorithm: Algorithm, exit: () => void,
  home: () => void, grade: (item: StudyItem, value: Grade) => Promise<string | undefined>
}

export function Flashcards({ items, progress, practice, scheduler, algorithm, exit, grade, home }: SessionProps) {
  const { t, duration } = useLanguage()
  const [index, setIndex] = useState(0)
  const [shown, setShown] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const item = items[index]

  async function advance(value?: Grade) {
    if (saving) return
    setSaving(true)
    silence()
    const failure = value ? await grade(item, value) : undefined
    setSaving(false)
    if (failure) return setError(failure)
    setShown(false)
    setError('')
    setIndex(i => i+1)
  }
  useEffect(() => silence, [])
  useEffect(() => {
    function keyboard(e: KeyboardEvent) {
      if (document.querySelector('dialog[open]') || !item || e.repeat || e.altKey || e.ctrlKey || e.metaKey) return
      if (e.code === 'Escape') exit()
      if (e.code === 'Space' && !(e.target instanceof HTMLButtonElement)) {
        e.preventDefault()
        if (!shown) setShown(true)
        else if (practice) advance()
      }
      if (shown && !practice && /^[1-4]$/.test(e.key)) advance(Number(e.key) as Grade)
    }
    window.addEventListener('keydown', keyboard)
    return () => window.removeEventListener('keydown', keyboard)
  })

  if (!item) return <section className="panel finish stack">
    <img src="./cat.svg" alt=""/><h1>{t.complete}</h1>
    <p>{index === 1 ? t.sessionOne : format(t.session, index)}</p>
    <button className="primary" onClick={home}>{t.return}<ArrowRight/></button>
  </section>

  const { card, pack } = item
  const now = Date.now()
  return <section className="study stack">
    <div className="between"><h3>{pack.name}</h3><span>{index + 1} / {items.length}</span><button className="icon" onClick={exit} aria-label={t.close}><X/></button></div>
    <progress max={items.length} value={index} aria-label={t.progress}/>
    <div className="panel flash" key={card.id} onClick={() => setShown(true)}>
      {card.image && (card.bannerPosition === undefined
        ? <img src={card.image} alt=""/>
        : <Banner src={card.image} position={card.bannerPosition}/>)}
      <h1 dir="auto" lang={pack.language}>{card.term}</h1>
      {card.reading && <p dir="auto">{card.reading}</p>}
      <button className="sound" aria-label={t.listen} onClick={e => {
        e.stopPropagation()
        setError('')
        pronounce(card, pack.language, () => setError(t.voiceError))
      }}><Volume2/></button>
      {shown && <div className="answer" aria-live="polite">
        <div className="meaning">
          <h2 dir="auto" lang={pack.translation || 'en'}>{card.meaning}</h2>
          <button className="icon sound" aria-label={t.listenMeaning} title={t.listenMeaning} onClick={() => {
            setError('')
            pronounce({ term: card.meaning }, pack.translation || 'en', () => setError(t.voiceError))
          }}><Volume2/></button>
        </div>
        {card.example && <p dir="auto">{card.example}</p>}
      </div>}
    </div>
    {error && <p role="alert" className="error">{error}</p>}
    {!shown ? <>
      <p className="hint">{practice ? t.practiceMode : t.hint}</p>
      <button className="primary" onClick={() => setShown(true)}>{t.reveal}</button>
    </> : practice ? <button className="primary" onClick={() => advance()}>{index+1 === items.length ? t.finish : t.next}<ArrowRight/></button> : <>
      <p className="hint">{t.rate}</p>
      <div className="grades">
        {([1,2,3,4] as const).map(value => {
          const interval = review(progress.schedules[card.id], value, algorithm, now, scheduler).due - now
          return <button key={value} disabled={saving} onClick={() => advance(value)}>
            {[t.again,t.hard,t.good,t.easy][value-1]}<small>{duration(interval)}</small>
          </button>
        })}
      </div>
    </>}
  </section>
}
