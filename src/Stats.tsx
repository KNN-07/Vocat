import { useState } from 'react'
import { CalendarDays, ChartNoAxesCombined, ChevronRight, Layers, LibraryBig } from 'lucide-react'
import { PackCover } from './Banner'
import { Goal } from './Dashboard'
import { format, useLanguage } from './i18n'
import { activity, overview, type Period } from './insights'
import { dateKey } from './study'
import type { Pack, Progress } from './types'
import './stats.css'

type StatsProps = {
  packs: Pack[], progress: Progress, today: Date, goal: number,
  settings: () => void, openPack: (pack: Pack) => void
}

type Snapshot = ReturnType<typeof overview>
const periods: Period[] = [7,30,90]

function ActivityChart({ progress, today, goal }: Pick<StatsProps, 'progress'|'today'|'goal'>) {
  const { locale, t } = useLanguage()
  const [period, setPeriod] = useState<Period>(7)
  const [index, setIndex] = useState(6)
  const { points, total, activeDays } = activity(progress.days, today, period)
  const max = Math.max(goal, ...points.map(d => d.count))
  const ceiling = Math.ceil(max / 4) * 4
  const x = (i: number) => i * 100 / (period - 1)
  const y = (value: number) => 100 - value * 100 / ceiling
  const line = points.map(({count},i) => x(i) + ',' + y(count)).join(' ')
  const current = points[index]
  const detail = current.date.toLocaleDateString(locale, { weekday:'short', month:'short', day:'numeric' }) + ' · ' + (current.count === 1 ? t.oneReview : format(t.reviewCount, current.count))
  const labelIndices = period === 7 ? [0,1,2,3,4,5,6] : [0,1,2,3,4].map(i => Math.round(i * (period-1) / 4))
  return <section className="panel activityPanel">
    <div className="between">
      <h3><ChartNoAxesCombined/>{t.activity}</h3>
      <div className="periods" role="group" aria-label={t.rangeLabel}>
        {periods.map(days => <button key={days} aria-pressed={period === days} aria-label={format(t.days, days)}
          onClick={() => { setPeriod(days); setIndex(days-1) }}>{days}{locale === 'vi' && ' '}{t.daysShort}</button>)}
      </div>
    </div>
    <div className="activitySummary">
      <span>{t.reviewed} · {total}</span>
      <span>{t.activeDays} · {activeDays}/{period}</span>
    </div>
    <div className="plot">
      {[0,1,2,3,4].map(i => <div className="gridLine" key={i} style={{ top: i * 25 + '%' }}>
        <span>{ceiling * (4-i) / 4}</span>
      </div>)}
      <div className="targetLine" style={{ top: y(goal) + '%' }}/>
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
        <defs>
          <linearGradient id="activityFill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#ff995b" stopOpacity=".42"/>
            <stop offset="1" stopColor="#ff995b" stopOpacity=".05"/>
          </linearGradient>
        </defs>
        <polygon points={'0,100 ' + line + ' 100,100'} fill="url(#activityFill)"/>
        <polyline points={line} fill="none" stroke="#f67239" strokeWidth="3" strokeLinejoin="round" vectorEffect="non-scaling-stroke"/>
      </svg>
      {period === 7 && points.map(({count}, i) =>
        <i key={i} className="dayDot" style={{ left: x(i) + '%', top: y(count) + '%' }}/>)}
      <div className="cursorLine" style={{ left: x(index) + '%', top: y(current.count) + '%' }}>
        <i className="dayDot"/>
      </div>
      {labelIndices.map(i => <span className="axisDate" key={i} style={{ left: x(i) + '%' }}>
        {points[i].date.toLocaleDateString(locale, period === 7 ? { weekday:'short' } : { month:'numeric', day:'numeric' })}
      </span>)}
      {!total && <p className="noActivity">{t.noActivity}</p>}
      <input type="range" min="0" max={period-1} value={index} aria-label={t.inspectDay} aria-valuetext={detail}
        onPointerMove={e => {
          if (e.pointerType !== 'mouse' || e.buttons) return
          const plot = e.currentTarget.parentElement!.getBoundingClientRect()
          const ratio = Math.max(0, Math.min(1, (e.clientX - plot.left) / plot.width))
          setIndex(Math.round(ratio * (period - 1)))
        }}
        onChange={e => setIndex(Number(e.target.value))}/>
    </div>
    <div className="plotCaption">
      <output>{detail}</output><span>{t.goalLine} · {goal}</span>
    </div>
  </section>
}

function Vocabulary({ data }: { data: Snapshot }) {
  const { t } = useLanguage()
  const [scope,setScope] = useState('')
  const { total, studied, due } = data.breakdown.find(row => row.pack.id === scope) ?? data
  const later = studied - due
  const percent = (count: number) => total ? 100 * count / total : 0
  const percentage = percent(studied)
  const label = percentage > 0 && percentage < 1 ? '<1' : percentage < 100 && percentage > 99 ? '>99' : Math.round(percentage)
  const ring = total ? 'conic-gradient(var(--mint) ' + percent(later) + '%, var(--orange) 0 ' + percent(studied) + '%, var(--lilac) 0)' : 'var(--line)'
  return <section className="panel vocabularyPanel">
    <h3><LibraryBig/>{t.vocabulary}</h3>
    <select value={scope} aria-label={t.packScope} onChange={e => setScope(e.target.value)}>
      <option value="">{t.all}</option>
      {data.breakdown.map(({pack}) => <option value={pack.id} key={pack.id}>{pack.name}</option>)}
    </select>
    <div className="vocabBody">
      <div className="ring" style={{ background: ring }}>
        <div><b>{label}%</b><span>{t.studied}</span></div>
      </div>
      <div className="ringKey">
        <div><i/>{t.scheduledLater}<b>{later}</b></div>
        <div><i/>{t.now}<b>{due}</b></div>
        <div><i/>{t.unseen}<b>{total-studied}</b></div>
      </div>
    </div>
    <p className="hint">{t.learned} · {studied} / {total}</p>
  </section>
}

function Forecast({ week }: { week: Snapshot['week'] }) {
  const { locale, t } = useLanguage()
  const [index,setIndex] = useState(0)
  const max = Math.max(...week.map(d => d.count))
  const dateLabel = (date: Date) => date.toLocaleDateString(locale, { weekday:'short', month:'short', day:'numeric' })
  return <section className="panel forecast">
    <h3><CalendarDays/>{t.nextWeek}</h3>
    <div className="dueBars" role="group" aria-label={t.dueDate}>
      {week.map(({date,count}, i) => <button key={dateKey(date)} onClick={() => setIndex(i)} aria-pressed={i === index}
        aria-label={dateLabel(date) + ' · ' + format(t.badge,count)}>
        <b>{count}</b>
        <span className="column"><span style={{ height: max ? 100 * count / max + '%' : 0 }}/></span>
        <span>{i === 0 ? t.today : date.toLocaleDateString(locale, {weekday:'short'})}</span>
      </button>)}
    </div>
    <output>{dateLabel(week[index].date)} · {format(t.badge,week[index].count)}</output>
    <p className="hint">{max ? t.forecastHelp : t.noScheduled}</p>
  </section>
}

function ByPack({ rows, open }: { rows: Snapshot['breakdown'], open: StatsProps['openPack'] }) {
  const { t } = useLanguage()
  return <section className="panel packStats">
    <h3><Layers/>{t.perPack}</h3>
    {!rows.length && <p className="hint">{t.noLibrary}</p>}
    {rows.map(({pack,studied,total}) => <button key={pack.id} onClick={() => open(pack)}>
      <PackCover pack={pack}/>
      <span className="packGauge">
        <span><b dir="auto">{pack.name}</b><small>{studied} / {total}</small></span>
        <progress aria-label={t.learned + ' · ' + pack.name} max={total || 1} value={studied}/>
      </span>
      <ChevronRight/>
    </button>)}
  </section>
}

export function Stats({ packs, openPack, ...props }: StatsProps) {
  const { t } = useLanguage()
  const data = overview(packs, props.progress.schedules, props.today)
  return <>
    <h1 className="pageTitle">{t.progress}</h1>
    <Goal {...props}/>
    <div className="stats">
      <ActivityChart {...props}/>
      <Vocabulary data={data}/>
      <Forecast week={data.week}/>
      <ByPack rows={data.breakdown} open={openPack}/>
    </div>
  </>
}
