import { useState, useEffect } from 'react'
import { createRoot } from 'react-dom/client'
import { commit, loadLibrary, StaleLibrary } from './storage'
import { ChartNoAxesColumn, Check, Download, Flame, FolderInput, House, Languages, LibraryBig, MessagesSquare, Pencil, Settings as Gear, Trash2, WifiOff } from 'lucide-react'
import { format, Language, locales, dictionaries, type Locale } from './i18n'
import type { Folder, Pack, Progress, StudyItem, Word } from './types'
import { FolderForm, MovePack } from './Folders'
import { containingFolder, movePack, saveFolder } from './folders'
import { starters } from './starters'
import { createScheduler, defaultScheduler, review, type Grade, type Scheduler } from './scheduling'
import { dailyQueue, dateKey, streak } from './study'
import { downloadPack } from './transfer'
import { Dashboard } from './Dashboard'
import { Stats } from './Stats'
import { Modal, PackForm, PromptGuide, WordForm } from './Forms'
import { Settings, readPreferences, type Preferences } from './Settings'
import { PackView } from './PackView'
import { Flashcards } from './Flashcards'
import { Chat, useChat } from './Chat'
import '@fontsource-variable/nunito'
import '@fontsource-variable/fredoka'
import '@fontsource/noto-sans-jp/japanese-500.css'
import './style.css'
import './chat.css'

type Page = 'home' | 'packs' | 'progress' | 'chat'
type Popup =
  | { type: 'settings' | 'language' | 'guide' }
  | { type: 'pack', pack?: Pack }
  | { type: 'folder', folder?: Folder, initialPack?: Pack }
  | { type: 'deleteFolder', folder: Folder }
  | { type: 'menu' | 'move', pack: Pack }
  | { type: 'word' | 'delete', pack: Pack, word?: Word }
type Session = { items: StudyItem[], practice: boolean }
type Initial = { scheduler: Scheduler, folders: Folder[], revision: number, packs: Pack[], progress: Progress, preferences: Preferences }
const settingsKey = 'vocat.preferences'
const systemLanguage = navigator.language.split('-')[0]
const defaultLocale = Object.hasOwn(locales, systemLanguage) ? systemLanguage as Locale : 'en'

type InstallPrompt = Event & { prompt: () => Promise<unknown> }

function App({ initial }: { initial: Initial }) {
  const [revision, setRevision] = useState(initial.revision)
  const [packs, setPacks] = useState(initial.packs)
  const [folders, setFolders] = useState(initial.folders)
  const [selected, select] = useState('all')
  const destination = folders.find(folder => folder.id === selected)?.id
  const [progress, setProgress] = useState(initial.progress)
  const [prefs, setPrefs] = useState(initial.preferences)
  const [scheduler, setScheduler] = useState(initial.scheduler)
  const [page, setPage] = useState<Page>('home')
  const [current, setCurrent] = useState('')
  const [popup, setPopup] = useState<Popup>()
  const [session, setSession] = useState<Session>()
  const [error, setError] = useState('')
  const [install, setInstall] = useState<InstallPrompt>()
  const assistant = useChat()
  const [now, setNow] = useState(Date.now)
  const [online, setOnline] = useState(navigator.onLine)
  const t = dictionaries[prefs.locale]
  const today = new Date(now)
  const queue = dailyQueue(packs, progress, prefs.goal, now)
  const days = streak(progress.days, today)
  const active = packs.find(p => p.id === current)
  const common = { packs, progress, today, goal: prefs.goal, settings: () => open({type:'settings'}) }

  useEffect(() => { document.documentElement.lang = prefs.locale }, [prefs.locale])
  useEffect(() => {
    const offer = (event: Event) => setInstall(event as InstallPrompt)
    const installed = () => setInstall(undefined)
    window.addEventListener('beforeinstallprompt', offer)
    window.addEventListener('appinstalled', installed)
    const refresh = () => { setNow(Date.now()); setOnline(navigator.onLine) }
    const timer = window.setInterval(refresh, 15000)
    const events = ['online','offline','focus','pageshow']
    events.forEach(event => window.addEventListener(event, refresh))
    return () => {
      window.removeEventListener('beforeinstallprompt', offer)
      window.removeEventListener('appinstalled', installed)
      clearInterval(timer)
      events.forEach(event => window.removeEventListener(event, refresh))
    }
  }, [])

  function open(value?: Popup) {
    setPopup(value)
    setError('')
  }
  function navigate(destination: Page, pack?: Pack) {
    open()
    if (destination !== 'packs') select('all')
    setPage(destination)
    if (destination === 'chat' && active) assistant.selectPack(active.id)
    setCurrent(destination === 'chat' ? '' : pack?.id || '')
    setSession(undefined)
    setNow(Date.now())
    window.scrollTo(0, 0)
  }
  function begin(items: StudyItem[], practice = false) {
    setSession({ items, practice })
    window.scrollTo(0, 0)
  }
  function saveSettings(value: Preferences, next = scheduler) {
    try {
      localStorage.setItem(settingsKey, JSON.stringify(value))
      setPrefs(value)
      setScheduler(next)
      open()
    } catch { setError(t.storageError) }
  }

  async function organize(next: Folder[], selectedId = selected) {
    if (next === folders) return open()
    try {
      setRevision(await commit(revision, progress, undefined, next))
      setFolders(next)
      select(selectedId)
      open()
    } catch (err) { setError(err instanceof StaleLibrary ? t.stale : t.storageError) }
  }

  async function savePack(pack: Pack, remove = false, folderId?: string) {
    const found = packs.some(p => p.id === pack.id)
    const next = remove ? packs.filter(p => p.id !== pack.id)
      : found ? packs.map(p => p.id === pack.id ? pack : p) : [pack,...packs]
    const ids = new Set(next.flatMap(p => p.cards.map(c => c.id)))
    const schedules = Object.fromEntries(Object.entries(progress.schedules).filter(([id]) => ids.has(id)))
    const cleaned = { ...progress, schedules }
    const nextFolders = remove ? movePack(folders, pack.id)
      : folderId !== undefined ? movePack(folders, pack.id, folderId || undefined)
      : found ? folders : movePack(folders, pack.id, destination)
    try {
      setRevision(await commit(revision, cleaned, next, nextFolders === folders ? undefined : nextFolders))
      setFolders(nextFolders)
      setPacks(next)
      if (remove) assistant.forgetPack(pack.id)
      setProgress(cleaned)
      open()
      if (!found) {
        if (selected !== 'all') select(containingFolder(nextFolders, pack.id)?.id ?? 'unfiled')
        navigate('packs', pack)
      }
      else if (remove && current === pack.id) navigate('packs')
    } catch (err) { setError(err instanceof StaleLibrary ? t.stale : t.storageError) }
  }

  async function importPacks(imported: Pack[]) {
    const next = [...imported, ...packs]
    const nextFolders = destination ? folders.map(folder => folder.id === destination
      ? { ...folder, packIds: [...folder.packIds, ...imported.map(pack => pack.id)] }
      : folder) : undefined
    setRevision(await commit(revision, progress, next, nextFolders))
    setPacks(next)
    if (nextFolders) setFolders(nextFolders)
  }

  async function grade(item: StudyItem, value: Grade) {
    const time = Date.now()
    const date = dateKey(new Date(time))
    const id = item.card.id
    const updated = {
      schedules: { ...progress.schedules, [id]: review(progress.schedules[id], value, prefs.algorithm, time, scheduler) },
      days: { ...progress.days, [date]: (progress.days[date] || 0)+1 },
    }
    try {
      setRevision(await commit(revision, updated))
      setProgress(updated)
      setNow(time)
    } catch (err) { return err instanceof StaleLibrary ? t.stale : t.storageError }
  }

  function dialog(p: Popup) {
    switch (p.type) {
      case 'guide': return { title: t.promptGuide, body: <PromptGuide/> }
      case 'language': return { title: t.language, body: <div className="stack">
        {Object.entries(locales).map(([locale,name]) => <button key={locale} className="secondary" lang={locale}
          onClick={() => saveSettings({ ...prefs, locale: locale as Locale })}>{name}{locale === prefs.locale && <Check/>}</button>)}
      </div> }
      case 'settings': return { title: t.settings, body: <Settings value={prefs} save={saveSettings} close={() => open()} install={install && (() => {
        install.prompt().finally(() => setInstall(undefined))
      })}/> }
      case 'folder': return { title: p.folder ? t.editFolder : t.newFolder, body:
        <FolderForm folders={folders} packs={packs} folder={p.folder} initialPack={p.initialPack}
          save={folder => organize(saveFolder(folders, folder), p.folder ? selected : folder.id)}
          remove={folder => open({type:'deleteFolder',folder})}/> }
      case 'deleteFolder': return { title: t.deleteFolder, body: <div className="stack">
        <p>{t.folderConfirm.replace('{name}', () => p.folder.name)}</p>
        <div className="row">
          <button className="secondary" onClick={() => open()}>{t.cancel}</button>
          <button className="primary danger" onClick={() => organize(
            folders.filter(f => f.id !== p.folder.id), selected === p.folder.id ? 'all' : selected
          )}>{t.delete}</button>
        </div>
      </div> }
      case 'move': return { title: t.movePack, body: <MovePack folders={folders} pack={p.pack}
        move={id => organize(movePack(folders, p.pack.id, id))}
        create={() => open({type:'folder',initialPack:p.pack})}/> }
      case 'pack': return { title: p.pack ? t.editPack : t.newPack, body:
        <PackForm pack={p.pack} folders={folders} folderId={p.pack ? containingFolder(folders, p.pack.id)?.id : destination}
          save={(pack, id) => savePack(pack, false, id)}/> }
      case 'menu': return { title: p.pack.name, body: <div className="menu">
        <button onClick={() => open({type:'pack',pack:p.pack})}><Pencil/>{t.editPack}</button>
        <button onClick={() => open({type:'move',pack:p.pack})}><FolderInput/>{t.movePack}</button>
        <button onClick={() => { downloadPack(p.pack); open() }}><Download/>{t.export}</button>
        <button className="danger" onClick={() => open({type:'delete',pack:p.pack})}><Trash2/>{t.deletePack}</button>
      </div> }
      case 'word': return { title: p.word ? t.editWord : t.add, body: <WordForm language={p.pack.language} word={p.word} save={word => savePack({
        ...p.pack, cards: p.word ? p.pack.cards.map(c => c.id === word.id ? word : c) : [word, ...p.pack.cards],
      })}/> }
      case 'delete': return { title: p.word ? t.deleteWord : t.deletePack, body: <div className="stack">
        <p>{t.confirm.replace('{name}', () => p.word?.term ?? p.pack.name)}</p>
        <div className="row"><button className="secondary" onClick={() => open()}>{t.cancel}</button>
          <button className="primary danger" onClick={() => p.word ?
            savePack({...p.pack, cards: p.pack.cards.filter(c => c.id !== p.word?.id)}) :
            savePack(p.pack, true)}>{t.delete}</button></div>
      </div> }
    }
  }

  const modal = popup && dialog(popup)
  const tabs = [['home', House], ['packs', LibraryBig], ['progress', ChartNoAxesColumn], ['chat', MessagesSquare]] as const
  return <Language.Provider value={prefs.locale}>
    <header><div className="wrap headInner">
      <button aria-label="Vocat" className="logo" onClick={() => navigate('home')}><img src="./cat.svg" alt=""/>Vocat</button>
      {!session && <nav>{tabs.map(([name,Icon]) => <button key={name} aria-current={name === page ? 'page' : undefined}
        onClick={() => navigate(name)}><Icon/>{t[name]}</button>)}</nav>}
      <div className="tools">
        {!online && <span className="offline" title={t.offline}><WifiOff/></span>}
        <button className="streak" title={t.streak} onClick={() => navigate('progress')}><Flame/>{days === 1 ? t.day : format(t.days,days)}</button>
        <span className="sep"/>
        <button className="icon" aria-label={t.language} onClick={() => open({type:'language'})}><Languages/></button>
        <button className="icon" aria-label={t.settings} onClick={common.settings}><Gear/></button>
      </div>
    </div></header>
    <main className="wrap">
      {session ? <Flashcards {...session} scheduler={scheduler} progress={progress} algorithm={prefs.algorithm} grade={grade} exit={() => navigate(page,active)} home={() => navigate('home')}/> :
        page === 'chat' ? <Chat {...assistant} packs={packs} create={() => open({type:'pack'})}
          view={pack => navigate('packs', pack)} add={async (pack, cards) => {
            const next = packs.map(p => p.id === pack.id ? { ...p, cards: [...cards, ...p.cards] } : p)
            try {
              setRevision(await commit(revision, progress, next))
              setPacks(next)
            } catch (err) { return err instanceof StaleLibrary ? t.stale : t.storageError }
          }}/> :
        active ? <PackView pack={active} progress={progress} now={now} back={() => navigate('packs')}
          menu={() => open({type:'menu',pack:active})} chat={() => navigate('chat')}
          start={practice => {
            const planned = queue.filter(item => item.pack.id === active.id)
            const items = planned.length ? planned : dailyQueue([active], progress, prefs.goal + (progress.days[dateKey(today)] ?? 0), now)
            begin(practice ? active.cards.map(card => ({pack:active, card})) : items, practice)
          }}
          edit={word => open({type:'word',pack:active,word})} remove={word => open({type:'delete',pack:active,word})}/> :
          page === 'progress' ? <Stats {...common} openPack={pack => navigate('packs', pack)}/> :
          <Dashboard key={page} {...common} organization={{folders, selected, select, edit: folder => open({type:'folder',folder})}} queue={queue} home={page === 'home'} start={() => queue.length ? begin(queue) : navigate('packs')}
            create={() => open({type:'pack'})} guide={() => open({type:'guide'})} importPacks={popup ? undefined : importPacks} open={p => navigate('packs',p)}
            menu={pack => open({type:'menu',pack})}/>}
    </main>
    {modal && <Modal key={popup!.type} title={modal.title} close={() => open()}>
      {modal.body}{error && <p className="error" role="alert">{error}</p>}
    </Modal>}
  </Language.Provider>
}

const root = createRoot(document.getElementById('root')!)
async function boot() {
  try {
    const { packs, progress, revision, folders } = await loadLibrary()
    const preferences = readPreferences(localStorage.getItem(settingsKey), defaultLocale)
    const scheduler = preferences.nerdMode ? await createScheduler(preferences.tuning) : defaultScheduler
    root.render(<App initial={{ scheduler, revision, folders, packs: packs ?? starters, progress: progress ?? { schedules:{}, days:{} }, preferences }}/>)
  } catch {
    const t = dictionaries[defaultLocale]
    root.render(<main className="wrap stack"><p>{t.storageError}</p><button className="primary" onClick={boot}>{t.retry}</button></main>)
  }
}
boot()
