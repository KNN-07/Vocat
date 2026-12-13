import { PackCover } from './Banner'
import { useState, useEffect } from 'react'
import { ArrowLeft, ArrowRight, Ellipsis, Pencil, Plus, Search, Sparkles, Trash2, Volume2 } from 'lucide-react'
import { format, useLanguage } from './i18n'
import { pronounce, silence } from './media'
import type { Pack, Progress, Word } from './types'

type Props = {
  pack: Pack, progress: Progress, now: number, back: () => void, menu: () => void, start: (practice: boolean) => void,
  edit: (card?: Word) => void, remove: (card: Word) => void, generate: () => void
}

export function PackView({ pack, progress, now, back, menu, start, edit, remove, generate }: Props) {
  const { t, locale } = useLanguage()
  const [search, setSearch] = useState('')
  const [error, setError] = useState('')
  const query = search.toLowerCase().trim()
  const cards = pack.cards.filter(c => [c.term,c.meaning,c.reading].some(s => s?.toLowerCase().includes(query)))
  const due = pack.cards.filter(c => !progress.schedules[c.id] || progress.schedules[c.id].due <= now)
  const languages = new Intl.DisplayNames(locale, { type: 'language' })
  useEffect(() => silence, [])
  return <>
    <button className="textBtn" onClick={back}><ArrowLeft/>{t.backPacks}</button>
    <section className="packTop panel">
      <PackCover pack={pack}/>
      <div>
        <div className="row"><h2 dir="auto">{pack.name}</h2><button className="icon" onClick={menu} aria-label={t.more}><Ellipsis/></button></div>
        <p>{languages.of(pack.language)} → {languages.of(pack.translation || 'en')} · {pack.cards.length === 1 ? t.word : format(t.words, pack.cards.length)}</p>
      </div>
      {!!pack.cards.length && <button className="primary" onClick={() => start(!due.length)}>{due.length ? t.study : t.practice}<ArrowRight/></button>}
    </section>
    <div className="toolbar">
      <div className="search"><Search/><input type="search" value={search} placeholder={t.searchWords} onChange={e => setSearch(e.target.value)}/></div>
      <div className="row">
        <button className="secondary ai" onClick={generate}><Sparkles/>{t.ai}</button>
        <button className="primary" onClick={() => edit()}><Plus/>{t.add}</button>
      </div>
    </div>
    {error && <p role="alert" className="error">{error}</p>}
    {!cards.length ? <div className="empty">{query ? t.noMatch : t.emptyPack}</div> :
      <section className="panel list">{cards.map(c => {
        const state = progress.schedules[c.id]
        return <article className="word" key={c.id}>
          <button className="icon sound" aria-label={t.listen + ' · ' + c.term} onClick={() => {
            setError('')
            pronounce(c, pack.language, () => setError(t.voiceError))
          }}><Volume2/></button>
          {c.image && <img src={c.image} alt=""/>}
          <div><b dir="auto" lang={pack.language}>{c.term}</b> <small>{c.reading}</small><p dir="auto" lang={pack.translation || 'en'}>{c.meaning}</p></div>
          <small title={t.scheduled}>{state ? state.due <= now ? t.now : new Date(state.due).toLocaleString(locale, {dateStyle:'short',timeStyle:'short'}) : t.new}</small>
          <button className="icon" aria-label={t.editWord+' · '+c.term} onClick={() => edit(c)}><Pencil/></button>
          <button className="icon danger" aria-label={t.deleteWord+' · '+c.term} onClick={() => remove(c)}><Trash2/></button>
        </article>
      })}</section>}
  </>
}
