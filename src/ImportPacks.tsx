import { useEffect, useState } from 'react'
import { Upload } from 'lucide-react'
import { Modal } from './Forms'
import { format, mediaError, mediaLimits, useLanguage } from './i18n'
import { StaleLibrary } from './storage'
import { parsePack } from './transfer'
import type { Pack } from './types'

type ImportProps = {
  visible: boolean, setVisible: (value: boolean) => void,
  save: (packs: Pack[]) => Promise<void>, open: (pack: Pack) => void
}

type Failure = { name: string, message: string }

export function ImportPacks({ visible, setVisible, save, open }: ImportProps) {
  const { t } = useLanguage()
  const [dragging, setDragging] = useState(false)
  const [busy, setBusy] = useState(false)
  const [failures, setFailures] = useState<Failure[]>([])
  const [summary, setSummary] = useState('')

  function close() {
    setVisible(false)
    setFailures([])
    setSummary('')
  }

  async function addFiles(files: File[]) {
    if (busy || !files.length) return
    setVisible(true)
    setBusy(true)
    setFailures([])
    setSummary('')
    const imported: Pack[] = []
    const failed: Failure[] = []
    // Read in order so large media files don't all need decoding at once.
    for (const file of files) {
      try {
        if (!/\.(json|csv|tsv)$/i.test(file.name)) throw new Error('format')
        imported.push(parsePack(await file.text(), file.name))
      } catch (err) {
        failed.push({ name: file.name, message: mediaError(t, err, t.importError) })
      }
    }
    setFailures(failed)
    try {
      if (!imported.length) return
      await save(imported)
      if (failed.length) {
        setSummary(imported.length === 1 ? t.packImported : format(t.packsImported, imported.length))
      } else {
        close()
        if (imported.length === 1) open(imported[0])
      }
    } catch (err) {
      setSummary(err instanceof StaleLibrary ? t.stale : t.storageError)
    } finally { setBusy(false) }
  }

  useEffect(() => {
    function over(e: DragEvent) {
      if (!e.dataTransfer?.types.includes('Files')) return
      e.preventDefault()
      e.dataTransfer.dropEffect = busy ? 'none' : 'copy'
      setDragging(!busy)
    }
    function leave(e: DragEvent) {
      if (!e.relatedTarget) setDragging(false)
    }
    function drop(e: DragEvent) {
      setDragging(false)
      if (!e.dataTransfer?.files.length) return
      e.preventDefault()
      addFiles(Array.from(e.dataTransfer.files))
    }
    window.addEventListener('dragenter', over)
    window.addEventListener('dragover', over)
    window.addEventListener('dragleave', leave)
    window.addEventListener('drop', drop)
    return () => {
      window.removeEventListener('dragenter', over)
      window.removeEventListener('dragover', over)
      window.removeEventListener('dragleave', leave)
      window.removeEventListener('drop', drop)
    }
  })

  if (!visible) return dragging && <div className="dropOverlay"><h2><Upload/>{t.dropFiles}</h2></div>
  return <Modal title={t.fromFile} close={close} busy={busy}>
    <div className="stack">
      <label className={'file dropZone' + (dragging ? ' dragging' : '')} aria-busy={busy}>
        <Upload/>
        <span role="status">{busy ? t.importing : t.dropFiles}</span>
        <span className="primary">{t.choose}</span>
        <input type="file" multiple accept=".json,.csv,.tsv" aria-label={t.choose} disabled={busy} onChange={e => {
          addFiles(Array.from(e.target.files ?? []))
          e.target.value = ''
        }}/>
      </label>
      {(summary || failures.length > 0) && <div role="alert">
        {summary && <p>{summary}</p>}
        {failures.map(({ name, message }, i) => <p className="error" key={i}><bdi>{name}</bdi> · <span>{message}</span></p>)}
      </div>}
      <p>{t.importInfo}</p>
      <p className="hint">{mediaLimits(t.importLimits)}</p>
    </div>
  </Modal>
}
