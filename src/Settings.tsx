import { useEffect, useState } from 'react'
import {
  CalendarClock, Check, CircleCheck, CloudDownload, Download, Glasses, HardDrive, Languages,
  Minus, Plus, RotateCcw, SlidersHorizontal, Target,
} from 'lucide-react'
import { locales, useLanguage, type Locale } from './i18n'
import { createScheduler, defaultScheduler, goodIntervals, type Algorithm, type Scheduler } from './scheduling'
import { algorithms, bounds, defaults, parameters, restoreTuning, tuningIssue, type Tuning } from './tuning'

export type Preferences = {
  locale: Locale
  goal: number
  algorithm: Algorithm
  nerdMode: boolean
  tuning: Tuning
}

function validGoal(goal: number) {
  return Number.isInteger(goal) && goal >= 1 && goal <= 500
}

export function readPreferences(raw: string | null, locale: Locale): Preferences {
  let saved: Partial<Preferences> = {}
  try { saved = JSON.parse(raw || '{}') ?? {} }
  catch { /* Reset malformed preferences without disturbing the library. */ }
  return {
    locale: saved.locale && Object.hasOwn(locales, saved.locale) ? saved.locale : locale,
    goal: saved.goal && validGoal(saved.goal) ? saved.goal : 20,
    algorithm: saved.algorithm && algorithms.includes(saved.algorithm) ? saved.algorithm : 'FSRS',
    nerdMode: saved.nerdMode === true,
    tuning: restoreTuning(saved.tuning),
  }
}

type SettingsProps = {
  value: Preferences
  close: () => void
  install?: () => void
  save: (prefs: Preferences, scheduler: Scheduler) => void
}

const tabs = [
  ['general', SlidersHorizontal],
  ['reviews', CalendarClock],
  ['offline', CloudDownload],
] as const
type Tab = typeof tabs[number][0]

function SettingsTabs({ tab, select }: { tab: Tab, select: (tab: Tab) => void }) {
  const { t } = useLanguage()
  const [media] = useState(() => matchMedia('(max-width: 720px)'))
  const [horizontal, setHorizontal] = useState(media.matches)
  useEffect(() => {
    const update = () => setHorizontal(media.matches)
    media.addEventListener('change', update)
    return () => media.removeEventListener('change', update)
  }, [media])

  return <div className="settingsTabs" role="tablist" aria-label={t.settings}
    aria-orientation={horizontal ? 'horizontal' : 'vertical'} onKeyDown={e => {
      const index = tabs.findIndex(([name]) => name === tab)
      let next
      switch (e.key) {
        case 'Home': next = 0; break
        case 'End': next = tabs.length - 1; break
        case horizontal ? 'ArrowLeft' : 'ArrowUp': next = (index + tabs.length - 1) % tabs.length; break
        case horizontal ? 'ArrowRight' : 'ArrowDown': next = (index + 1) % tabs.length; break
        default: return
      }
      e.preventDefault()
      select(tabs[next][0])
      e.currentTarget.querySelectorAll('button')[next].focus()
    }}>
    {tabs.map(([name, Icon]) => <button key={name} type="button" role="tab" id={`tab-${name}`}
      aria-selected={name === tab} aria-controls={`panel-${name}`} tabIndex={name === tab ? 0 : -1}
      onClick={() => select(name)}><Icon/>{t[name]}</button>)}
  </div>
}

export function Settings({ value, save, close, install }: SettingsProps) {
  const [tab, setTab] = useState<Tab>('general')
  const { t, duration } = useLanguage()
  const [prefs, setPrefs] = useState(value)
  const { algorithm, nerdMode, tuning } = prefs
  const invalid = algorithms.find(key => tuningIssue(tuning, key))
  const [preview, setPreview] = useState<Scheduler>()
  const [failed, setFailed] = useState(false)
  const scheduler = !nerdMode ? defaultScheduler : preview?.tuning === tuning ? preview : undefined

  // Never show or save results from a previous draft if the inputs changed
  // while the FSRS scheduler was being prepared.
  useEffect(() => {
    setFailed(false)
    if (!nerdMode || invalid) return
    let active = true
    createScheduler(tuning).then(
      result => { if (active) setPreview(result) },
      () => { if (active) setFailed(true) },
    )
    return () => { active = false }
  }, [tuning, nerdMode, invalid])

  function changeTuning(config: Tuning[Algorithm]) {
    setPrefs({ ...prefs, tuning: { ...tuning, [algorithm]: config } })
  }
  const config: Record<string, number> = tuning[algorithm]
  const issue = invalid && tuningIssue(tuning, invalid)
  const warning = typeof issue === 'object'
    ? t.invalidNumber.replace('{field}', t[issue.field]).replace('{range}', issue.min + '–' + issue.max)
    : issue && t[issue]
  const goalError = !validGoal(prefs.goal) && t.invalidNumber.replace('{field}', t.goalHint).replace('{range}', '1–500')
  const reviewError = warning ? `${invalid} · ${warning}` : failed && t.schedulerError
  const error = tab === 'reviews' ? reviewError || goalError : goalError || reviewError

  // A new message in the footer can shrink the scrollable panel under the focused field.
  useEffect(() => {
    if (error) document.querySelector('.settings input:focus')?.scrollIntoView({ block: 'nearest' })
  }, [error])

  function changeGoal(goal: number) {
    setPrefs({ ...prefs, goal })
  }

  return <form className="settings" onSubmit={e => {
    e.preventDefault()
    if (scheduler && !goalError) save(prefs, scheduler)
  }}>
    <SettingsTabs tab={tab} select={setTab}/>
    <div className="settingsBody">
      <h3 className="settingsHeading">{t[tab]}</h3>
      <div role="tabpanel" id="panel-general" aria-labelledby="tab-general" hidden={tab !== 'general'}>
        <div className="settingRow">
          <div>
            <label htmlFor="appLanguage"><Languages/>{t.language}</label>
            <p className="hint" id="languageInfo">{t.languageHint}</p>
          </div>
          <select id="appLanguage" aria-describedby="languageInfo" value={prefs.locale}
            onChange={e => setPrefs({ ...prefs, locale: e.target.value as Locale })}>
            {Object.entries(locales).map(([code, name]) => <option key={code} value={code}>{name}</option>)}
          </select>
        </div>
        <div className="settingRow">
          <div>
            <label htmlFor="dailyGoal"><Target/>{t.goalHint}</label>
            <p className="hint" id="goalInfo">{t.goalInfo}</p>
          </div>
          <div className="goalStepper">
            <button type="button" aria-label={t.decreaseGoal} disabled={prefs.goal <= 1}
              onClick={() => changeGoal(Math.min(500, Math.ceil(prefs.goal) - 1))}><Minus/></button>
            <input id="dailyGoal" type="number" required min={1} max={500} value={prefs.goal || ''}
              aria-describedby="goalInfo" onChange={e => changeGoal(Number(e.target.value))}/>
            <button type="button" aria-label={t.increaseGoal} disabled={prefs.goal >= 500}
              onClick={() => changeGoal(Math.max(1, Math.floor(prefs.goal) + 1))}><Plus/></button>
          </div>
        </div>
      </div>
      <div role="tabpanel" id="panel-reviews" aria-labelledby="tab-reviews" hidden={tab !== 'reviews'}>
        <div className="settingRow">
          <div>
            <label htmlFor="algorithm">{t.algorithm}</label>
            <p className="hint" id="algorithmHint">{t.algorithmHint}</p>
          </div>
          <select id="algorithm" aria-describedby="algorithmHint" value={algorithm}
            onChange={e => setPrefs({ ...prefs, algorithm: e.target.value as Algorithm })}>
            {algorithms.map(a => <option key={a}>{a}</option>)}
          </select>
        </div>
        <section className="nerd">
          <label className="nerdToggle">
            <Glasses/>{t.nerdMode}
            <input type="checkbox" role="switch" checked={nerdMode} aria-describedby="nerdHint"
              onChange={e => setPrefs({ ...prefs, nerdMode: e.target.checked, tuning: restoreTuning(tuning, value.tuning) })}/>
          </label>
          <p id="nerdHint" className="hint">{nerdMode ? t.nerdEnabled : t.nerdHint}</p>
          {nerdMode && <div className="tuning">
            <div className="between">
              <h3>{algorithm}</h3>
              <button className="textBtn" type="button" onClick={() => changeTuning(defaults[algorithm])}>
                <RotateCcw/>{t.resetAlgorithm}
              </button>
            </div>
            <p className="hint">{algorithm === 'FSRS' ? t.fsrsHelp : algorithm === 'SM-2' ? t.smHelp : t.leitnerHelp}</p>
            <div className="fields">
              {parameters(algorithm).map(field => {
                const [min,max] = bounds[field]
                return <label key={field}>{t[field]}
                  <input type="number" min={min} max={max} step={1} required value={config[field] || ''}
                    placeholder={min + '–' + max}
                    onChange={e => changeTuning({ ...tuning[algorithm], [field]: Number(e.target.value) })}/>
                </label>
              })}
            </div>
            {scheduler && <div className="intervalPreview" aria-live="polite">
              <strong>{t.previewGood}</strong>
              <div>{goodIntervals(algorithm, scheduler, Date.now()).map((ms,i) =>
                <span key={i}>{duration(ms)}</span>)}</div>
            </div>}
          </div>}
        </section>
      </div>
      <div role="tabpanel" id="panel-offline" aria-labelledby="tab-offline" hidden={tab !== 'offline'} tabIndex={0}>
        {navigator.serviceWorker?.controller && <strong className="offlineReady row"><CircleCheck/>{t.readyOffline}</strong>}
        <div className="settingRow">
          <div>
            <strong><HardDrive/>{t.localData}</strong>
            <p className="hint">{t.offlineInfo}</p>
          </div>
        </div>
        {install && <button type="button" onClick={install} className="secondary"><Download/>{t.install}</button>}
      </div>
      <div className="saveSettings">
        {error && <p className="error" role="alert">{error}</p>}
        <div className="row">
          <button className="secondary" type="button" onClick={close}>{t.cancel}</button>
          <button className="primary" disabled={!scheduler || !!goalError}><Check/>{t.save}</button>
        </div>
      </div>
    </div>
  </form>
}
