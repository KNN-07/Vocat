import { FolderBar, type FolderControls } from './Folders'
import { containingFolder } from './folders'
import { PackCover } from './Banner'
import { ArrowRight, Check, Ellipsis, FolderPlus, Pencil, Plus, Search, Sparkles, Upload, Layers, Clock3, Target } from 'lucide-react'
import { useState } from 'react'
import { format, useLanguage } from './i18n'
import type { Pack, Progress, StudyItem } from './types'
import { dateKey } from './study'
import { ImportPacks } from './ImportPacks'

type DashboardProps = {
  organization: FolderControls, home: boolean, packs: Pack[], queue: StudyItem[], progress: Progress, goal: number, today: Date,
  start: () => void, create: () => void, guide: () => void, importPacks?: (packs: Pack[]) => Promise<void>, settings: () => void,
  open: (p: Pack) => void, menu: (p: Pack) => void
}

export function Dashboard({ organization, home, packs, queue, progress, goal, today, start, create, guide, importPacks, settings, open, menu }: DashboardProps) {
  const { t } = useLanguage()
  const [importing, setImporting] = useState(false)
  const [search, setSearch] = useState('')
  const query = search.trim().toLowerCase()
  const { folders, selected } = organization
  const visible = packs.filter(p => {
    const folder = containingFolder(folders, p.id)
    if (selected !== 'all' && (folder?.id ?? 'unfiled') !== selected) return false
    return p.name.toLowerCase().includes(query) || folder?.name.toLowerCase().includes(query) ||
      p.cards.some(c => [c.term, c.meaning, c.reading].some(s => s?.toLowerCase().includes(query)))
  })
  const empty = query ? t.noMatch : !packs.length ? t.empty : selected === 'unfiled' ? t.emptyUnfiled : t.emptyFolder
  const count = queue.length
  return <>
    {home && <section className="hero">
      <img className="studyArt" src="./study.svg" alt=""/>
      <div className="heroCopy">
        <h1>{count ? t.ready : t.againToday}<svg className="rays" width="39" height="40" viewBox="0 0 39 40" fill="none" aria-hidden="true">
          <path d="M6 19L9 5M16 25L29 13M20 35L34 33" stroke="currentColor" strokeWidth="5" strokeLinecap="round"/>
        </svg></h1>
        <p>{count ? (count === 1 ? t.dueOne : format(t.due, count)) : t.doneToday}</p>
        <button className="primary start" onClick={start}>{count ? t.start : t.browse}<ArrowRight/></button>
      </div>
    </section>}
    <div className="sectionHead">
      <h2>{home ? t.myPacks : t.packs}</h2>
      <div className="row">
        <button className="secondary" onClick={() => setImporting(true)}><Upload/>{t.import}</button>
        <button className="secondary" onClick={guide} aria-haspopup="dialog"><Sparkles/>{t.promptGuide}</button>
        <button className="primary" onClick={create}><Plus/>{t.newPack}</button>
      </div>
    </div>
    {!home && <div className="libraryTools">
      <div className="search"><Search/><input type="search" placeholder={t.search} aria-label={t.search} value={search} onChange={e => setSearch(e.target.value)}/></div>
      <button className="secondary" onClick={() => organization.edit()}><FolderPlus/>{t.newFolder}</button>
    </div>}
    {!!folders.length && <FolderBar {...organization} packs={packs}/>}
    <div className="grid">
      {visible.map(pack => {
        const due = queue.filter(item => item.pack.id === pack.id).length
        const size = pack.cards.length
        const fresh = pack.cards.some(c => !progress.schedules[c.id])
        return <article key={pack.id} className="pack">
          <button className="packButton" onClick={() => open(pack)}>
            <PackCover pack={pack}/>
            <span className="packName" dir="auto">{pack.name}</span>
            <span className="packMeta">
              <span><Layers/> {size === 1 ? t.word : format(t.words, size)}</span>
              {due ? <span className="due"><Clock3/>{format(t.badge,due)}</span> : size > 0 && !fresh && <span className="caught"><Check/>{t.caught}</span>}
            </span>
          </button>
          <button className="icon dots" aria-label={t.more + ' · ' + pack.name} onClick={() => menu(pack)}><Ellipsis/></button>
        </article>
      })}
    </div>
    {!visible.length && <div className="empty">{empty}</div>}
    {home && <Goal progress={progress} today={today} goal={goal} settings={settings}/>}
    {importPacks && <ImportPacks visible={importing} setVisible={setImporting} open={open} save={async imported => {
      await importPacks(imported)
      setSearch('')
    }}/>}
  </>
}

type GoalProps = Pick<DashboardProps, 'progress'|'today'|'goal'|'settings'>
export function Goal({ progress, today, goal, settings }: GoalProps) {
  const { locale, t } = useLanguage()
  const done = progress.days[dateKey(today)] || 0
  return <section className="panel goal">
    <div className="goalIcon"><Target/></div>
    <div className="goalBody">
      <div className="goalTitle"><h3>{t.daily}</h3>
        <button className="icon" onClick={settings} aria-label={t.goalEdit}><Pencil/></button>
        <span><b>{done}</b> / {goal} {t.cards}</span>
      </div>
      <progress max={goal} value={Math.min(done, goal)} aria-label={t.daily}/>
    </div>
    <div className="week">
      {Array.from({ length: 7 }, (_, i) => {
        const date = new Date(today)
        date.setDate(date.getDate() - (today.getDay() + 6) % 7 + i)
        const n = progress.days[dateKey(date)] || 0
        return <div key={i} className={(dateKey(date) === dateKey(today) ? 'today ' : '') + (n ? 'activeDay' : '')}
          title={date.toLocaleDateString(locale) + ' · ' + n}>
          <span>{date.toLocaleDateString(locale, { weekday: 'short' })}</span>
          <span className="circle">{n > 0 && <Check/>}</span>
        </div>
      })}
    </div>
  </section>
}
