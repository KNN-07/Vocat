import { useEffect, useState } from 'react'
import { Check, Download, Glasses, RotateCcw } from 'lucide-react'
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

export function readPreferences(raw: string | null, locale: Locale): Preferences {
  let saved: Partial<Preferences> = {}
  try { saved = JSON.parse(raw || '{}') ?? {} }
  catch { /* Reset malformed preferences without disturbing the library. */ }
  return {
    locale: saved.locale && Object.hasOwn(locales, saved.locale) ? saved.locale : locale,
    goal: saved.goal && Number.isInteger(saved.goal) && saved.goal > 0 && saved.goal <= 500 ? saved.goal : 20,
    algorithm: saved.algorithm && algorithms.includes(saved.algorithm) ? saved.algorithm : 'FSRS',
    nerdMode: saved.nerdMode === true,
    tuning: restoreTuning(saved.tuning),
  }
}

type SettingsProps = {
  value: Preferences
  install?: () => void
  save: (prefs: Preferences, scheduler: Scheduler) => void
}

export function Settings({ value, save, install }: SettingsProps) {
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
  return <form className="stack settings" onSubmit={e => {
    e.preventDefault()
    if (scheduler) save(prefs, scheduler)
  }}>
    <label>{t.language}<select value={prefs.locale} onChange={e => setPrefs({ ...prefs, locale: e.target.value as Locale })}>
      {Object.entries(locales).map(([code, name]) => <option key={code} value={code}>{name}</option>)}
    </select></label>
    <label>{t.goalHint}<input type="number" required min={1} max={500} value={prefs.goal || ''} onChange={e => setPrefs({ ...prefs, goal: Number(e.target.value) })}/></label>
    <p className="hint">{t.goalInfo}</p>
    <label>{t.algorithm}<select value={algorithm} onChange={e => setPrefs({ ...prefs, algorithm: e.target.value as Algorithm })}>
      {algorithms.map(a => <option key={a}>{a}</option>)}
    </select></label>
    <p className="hint">{t.algorithmHint}</p>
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
        {warning && <p className="error" role="alert">{invalid} · {warning}</p>}
        {failed && <p className="error" role="alert">{t.schedulerError}</p>}
        {scheduler && <div className="intervalPreview" aria-live="polite">
          <strong>{t.previewGood}</strong>
          <div>{goodIntervals(algorithm, scheduler, Date.now()).map((ms,i) =>
            <span key={i}>{duration(ms)}</span>)}</div>
        </div>}
      </div>}
    </section>
    <div className="notice">
      {navigator.serviceWorker?.controller && <strong className="row"><Check/>{t.readyOffline}</strong>}
      {t.offlineInfo}
    </div>
    {install && <button type="button" onClick={install} className="secondary"><Download/>{t.install}</button>}
    <div className="saveSettings"><button className="primary" disabled={!scheduler}>{t.save}</button></div>
  </form>
}
