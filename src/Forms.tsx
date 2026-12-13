import { BannerPreview } from './Banner'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Check, Copy, ImagePlus, Music2, Volume2, X } from 'lucide-react'
import { useLanguage, mediaError, mediaLimits } from './i18n'
import { audioData, compress, pronounce, silence } from './media'
import type { Folder, Pack, Word } from './types'

export function Modal({ title, close, children, busy }: { title: string, close: () => void, children: ReactNode, busy?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null)
  const { t } = useLanguage()
  useEffect(() => {
    const el = ref.current!
    el.showModal()
    return () => el.close()
  }, [])
  return <dialog ref={ref} onCancel={e => busy ? e.preventDefault() : close()} aria-labelledby="title">
    <div className="modalTitle"><h2 id="title">{title}</h2><button className="icon" disabled={busy} onClick={close} aria-label={t.close}><X/></button></div>
    {children}
  </dialog>
}

const languages = ['en','vi','ja-JP','fr-FR','es-ES','ko','zh-Hans','zh-Hant','de','it','pt','ru','ar','hi','th','id','nl','tr','pl','sv','el','he','fa','uk','fil','ms','bn','km','lo','da','no','fi','cs']
function ChooseLanguage({ title, initial, name }: { title: string, initial: string, name: string }) {
  const { t, locale } = useLanguage()
  const display = new Intl.DisplayNames(locale, { type: 'language' })
  const [code, setCode] = useState(languages.includes(initial) ? initial : '')
  return <div>
    <label>{title}<select name={code ? name : undefined} value={code} onChange={e => setCode(e.target.value)}>
      {languages.map(lang => <option key={lang} value={lang}>{display.of(lang.split('-')[0] === 'zh' ? lang : lang.split('-')[0])}</option>)}
      <option value="">{t.other}</option>
    </select></label>
    {!code && <label>{t.code}<input name={name} required defaultValue={languages.includes(initial) ? '' : initial}/></label>}
  </div>
}

export function PromptGuide() {
  const { t } = useLanguage()
  const [prompt, setPrompt] = useState(t.packPrompt)
  const [status, setStatus] = useState<'ready' | 'copied' | 'manual'>('ready')
  const editor = useRef<HTMLTextAreaElement>(null)

  async function copy() {
    try {
      await navigator.clipboard.writeText(prompt)
      setStatus('copied')
    } catch {
      editor.current?.focus()
      editor.current?.select()
      setStatus('manual')
    }
  }

  return <div className="stack promptGuide">
    <p>{t.promptHelp}</p>
    <textarea ref={editor} aria-label={t.promptGuide} value={prompt} spellCheck={false} onChange={e => {
      setPrompt(e.target.value)
      setStatus('ready')
    }}/>
    <button className="primary" disabled={!prompt.trim()} onClick={copy}>
      {status === 'copied' ? <Check/> : <Copy/>}
      <span aria-live="polite">{status === 'copied' ? t.copied : t.copyPrompt}</span>
    </button>
    {status === 'manual' && <p role="alert" className="error">{t.manualCopy}</p>}
    <p className="hint">{t.promptImport}</p>
  </div>
}

export function PackForm({ pack, save, folders, folderId }: {
  pack?: Pack, save: (p: Pack, folderId: string) => void, folders: Folder[], folderId?: string
}) {
  const { t, locale } = useLanguage()
  const [cover, setCover] = useState(pack?.cover || 'study')
  const [banner, setBanner] = useState(pack?.banner)
  const [position, setPosition] = useState(pack?.bannerPosition ?? 50)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  async function uploadBanner(file: File) {
    setLoading(true)
    setError('')
    try {
      setBanner(await compress(file))
      setPosition(50)
    } catch (err) { setError(mediaError(t, err, t.bannerError)) }
    finally { setLoading(false) }
  }
  return <form className="stack" onSubmit={e => {
    e.preventDefault()
    if (loading) return
    const data = new FormData(e.currentTarget)
    const name = String(data.get('name')).trim()
    if (!name) return setError(t.localeError)
    try {
      const language = Intl.getCanonicalLocales(String(data.get('language')).trim())[0]
      const translation = Intl.getCanonicalLocales(String(data.get('translation')).trim())[0]
      save({
        name, cover, language, translation, id: pack?.id ?? crypto.randomUUID(), cards: pack?.cards || [],
        ...(banner && { banner, bannerPosition: position }),
      }, String(data.get('folder') ?? ''))
    } catch { setError(t.invalid) }
  }}>
    <label>{t.packName}<input name="name" required maxLength={80} defaultValue={pack?.name} dir="auto"/></label>
    <div className="fields">
      <ChooseLanguage title={t.front} name="language" initial={pack?.language || (locale === 'vi' ? 'en' : 'ja-JP')}/>
      <ChooseLanguage title={t.back} name="translation" initial={pack ? pack.translation || 'en' : locale}/>
    </div>
    {!!folders.length && <label>{t.folder}
      <select name="folder" defaultValue={folderId || ''}>
        <option value="">{t.unfiled}</option>
        {folders.map(folder => <option key={folder.id} value={folder.id}>{folder.name}</option>)}
      </select>
    </label>}
    <fieldset disabled={loading}>
      <legend>{t.cover}</legend>
      {banner ? <BannerPreview src={banner} position={position} change={setPosition}/> :
        <div className="covers">
          {['study','japan','france','spain'].map((art,i) => <button type="button" key={art} aria-label={t.cover + ' ' + (i+1)}
            aria-pressed={art === cover} onClick={() => setCover(art)}><img src={'./'+art+'.svg'} alt=""/>{art === cover && <Check/>}</button>)}
        </div>}
      <div className="row bannerActions">
        <label className="file secondary"><ImagePlus/>{banner ? t.replaceBanner : t.uploadBanner}
          <input type="file" accept="image/*" onChange={e => {
            const file = e.target.files?.[0]
            if (file) uploadBanner(file)
            e.target.value = ''
          }}/>
        </label>
        {banner && <button type="button" className="textBtn" onClick={() => { setBanner(undefined); setError('') }}>{t.remove}</button>}
      </div>
      <p className="hint">{mediaLimits(t.bannerHelp)}</p>
    </fieldset>
    {error && <p role="alert" className="error">{error}</p>}
    <button className="primary" disabled={loading}>{pack ? t.save : t.create}</button>
  </form>
}

export function WordForm({ language, word, save }: { language: string, word?: Word, save: (w: Word) => void }) {
  const { t } = useLanguage()
  const term = useRef<HTMLInputElement>(null)
  useEffect(() => silence, [])
  const [position, setPosition] = useState(word?.bannerPosition)
  const [media, setMedia] = useState({ image: word?.image, audio: word?.audio })
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  async function attach(file: File, key: 'image' | 'audio') {
    setLoading(true)
    setError('')
    try {
      const value = await (key === 'image' ? compress(file) : audioData(file))
      setMedia(m => ({ ...m, [key]: value }))
      if (key === 'image' && position !== undefined) setPosition(50)
    } catch (err) { setError(mediaError(t, err)) }
    finally { setLoading(false) }
  }
  return <form className="stack" onSubmit={e => {
    e.preventDefault()
    if (loading) return
    const form = new FormData(e.currentTarget)
    const field = (key: string) => String(form.get(key)).trim()
    if (!field('term') || !field('meaning')) return setError(t.localeError)
    save({
      id: word?.id ?? crypto.randomUUID(), term: field('term'), meaning: field('meaning'),
      reading: field('reading'), example: field('example'), ...media,
      bannerPosition: media.image ? position : undefined,
    })
  }}>
    <div className="termField">
      <label>{t.term}<input ref={term} name="term" dir="auto" required maxLength={200} defaultValue={word?.term}/></label>
      <button type="button" className="icon" aria-label={t.previewVoice} title={t.previewVoice} onClick={() => {
        const text = term.current?.value.trim()
        if (!text) return term.current?.focus()
        setError('')
        pronounce({ term: text }, language, () => setError(t.voiceError))
      }}><Volume2/></button>
    </div>
    <label>{t.meaning}<input name="meaning" dir="auto" required maxLength={500} defaultValue={word?.meaning}/></label>
    <label>{t.reading}<input name="reading" dir="auto" maxLength={200} placeholder={t.optional} defaultValue={word?.reading}/></label>
    <label>{t.example}<textarea name="example" dir="auto" rows={2} maxLength={1000} placeholder={t.optional} defaultValue={word?.example}/></label>
    <div className="fields">
      {(['image','audio'] as const).map(key => <div key={key}>
        <label className="file secondary">{key === 'image' ? <ImagePlus/> : <Music2/>}{t[key]}
          <input type="file" accept={key+'/*'} disabled={loading} onChange={e => {
            const file = e.target.files?.[0]
            if (file) attach(file, key)
            e.target.value = ''
          }}/>
        </label>
      </div>)}
    </div>
    <p className="hint">{mediaLimits(t.mediaHelp)} {t.speechHelp}</p>
    {media.image && <div className="attached">
      <div className="between">
        <label className="choice"><input type="checkbox" checked={position !== undefined}
          onChange={e => setPosition(e.target.checked ? 50 : undefined)}/>{t.useBanner}</label>
        <button type="button" className="textBtn" onClick={() => {
          setMedia({ ...media, image: undefined })
          setPosition(undefined)
        }}>{t.remove}</button>
      </div>
      {position === undefined ? <img src={media.image} alt=""/> :
        <BannerPreview src={media.image} position={position} change={setPosition}/>}
    </div>}
    {media.audio && <div className="audioPreview">
      <audio controls src={media.audio}/>
      <button type="button" className="textBtn" onClick={() => setMedia({ ...media, audio: undefined })}>{t.remove}</button>
    </div>}
    {error && <p role="alert" className="error">{error}</p>}
    <button className="primary" disabled={loading}>{word ? t.save : t.add}</button>
  </form>
}
