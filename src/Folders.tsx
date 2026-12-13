import { useState } from 'react'
import { Check, Folder as FolderIcon, FolderPlus, Inbox, LayoutGrid, Pencil, Trash2 } from 'lucide-react'
import { useLanguage } from './i18n'
import { containingFolder, folderNameTaken } from './folders'
import type { Folder, Pack } from './types'

export type FolderControls = {
  folders: Folder[]
  selected: string
  select: (id: string) => void
  edit: (folder?: Folder) => void
}

export function FolderBar({ folders, selected, select, edit, packs }: FolderControls & { packs: Pack[] }) {
  const { t } = useLanguage()
  const unfiled = packs.length - folders.reduce((sum, f) => sum + f.packIds.length, 0)
  return <div className="folderBar" role="group" aria-label={t.folders}>
    <button aria-pressed={selected === 'all'} onClick={() => select('all')}>
      <LayoutGrid/>{t.all}<small>{packs.length}</small>
    </button>
    <button aria-pressed={selected === 'unfiled'} onClick={() => select('unfiled')}>
      <Inbox/>{t.unfiled}<small>{unfiled}</small>
    </button>
    {folders.map(folder => <div key={folder.id} className="folderChip">
      <button aria-pressed={selected === folder.id} onClick={() => select(folder.id)}>
        <FolderIcon/><span dir="auto">{folder.name}</span><small>{folder.packIds.length}</small>
      </button>
      <button aria-label={t.editFolder + ' · ' + folder.name} title={t.editFolder} onClick={() => edit(folder)}><Pencil/></button>
    </div>)}
  </div>
}

type FolderFormProps = {
  folders: Folder[], packs: Pack[], folder?: Folder, initialPack?: Pack,
  save: (value: Folder) => void, remove: (folder: Folder) => void
}

export function FolderForm({ folders, packs, folder, initialPack, save, remove }: FolderFormProps) {
  const { t } = useLanguage()
  const [error, setError] = useState('')
  return <form className="stack" onSubmit={event => {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    const name = String(data.get('name')).trim()
    if (!name) return setError(t.localeError)
    if (folderNameTaken(folders, name, folder?.id)) return setError(t.folderTaken)
    save({ id: folder?.id ?? crypto.randomUUID(), name, packIds: data.getAll('pack').map(String) })
  }}>
    <label>{t.folderName}<input name="name" required maxLength={60} dir="auto" defaultValue={folder?.name}/></label>
    {error && <p role="alert" className="error">{error}</p>}
    {!!packs.length && <fieldset>
      <legend>{t.packs}</legend>
      <div className="folderPacks">
        {packs.map(pack => {
          const current = containingFolder(folders, pack.id)
          return <label className="choice" key={pack.id}>
            <input type="checkbox" name="pack" value={pack.id}
              defaultChecked={folder ? current?.id === folder.id : pack.id === initialPack?.id}/>
            <span dir="auto">{pack.name}</span>
            {current && current.id !== folder?.id && <small dir="auto">{current.name}</small>}
          </label>
        })}
      </div>
      <p className="hint">{t.folderHint}</p>
    </fieldset>}
    <button className="primary">{folder ? t.save : t.createFolder}</button>
    {folder && <button className="danger textBtn" type="button" onClick={() => remove(folder)}><Trash2/>{t.deleteFolder}</button>}
  </form>
}

export function MovePack({ folders, pack, move, create }: {
  folders: Folder[], pack: Pack, move: (id?: string) => void, create: () => void
}) {
  const { t } = useLanguage()
  const current = containingFolder(folders, pack.id)
  return <div className="menu movePack">
    <p dir="auto">{pack.name}</p>
    <button onClick={() => move()}><Inbox/>{t.unfiled}{!current && <Check/>}</button>
    {folders.map(folder => <button key={folder.id} onClick={() => move(folder.id)}>
      <FolderIcon/><span dir="auto">{folder.name}</span>{current === folder && <Check/>}
    </button>)}
    <button className="textBtn" onClick={create}><FolderPlus/>{t.newFolder}</button>
  </div>
}
