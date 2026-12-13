import type { Folder } from './types'

export function containingFolder(folders: Folder[], packId: string) {
  return folders.find(folder => folder.packIds.includes(packId))
}

// Each pack belongs to at most one folder. Removing a reference leaves the
// pack, its media and its review history untouched.
export function movePack(folders: Folder[], packId: string, destination?: string): Folder[] {
  if (destination && !folders.some(folder => folder.id === destination)) throw new Error('Unknown folder')
  if (containingFolder(folders, packId)?.id === destination) return folders
  return folders.map(folder => {
    if (folder.id === destination) return { ...folder, packIds: [...folder.packIds, packId] }
    if (!folder.packIds.includes(packId)) return folder
    return { ...folder, packIds: folder.packIds.filter(id => id !== packId) }
  })
}

export function saveFolder(folders: Folder[], edited: Folder): Folder[] {
  const selected = new Set(edited.packIds)
  const next = folders.map(folder => {
    if (folder.id === edited.id) return edited
    return { ...folder, packIds: folder.packIds.filter(id => !selected.has(id)) }
  })
  return next.includes(edited) ? next : [...next, edited]
}

export function folderNameTaken(folders: Folder[], name: string, exceptId?: string) {
  const key = (value: string) => value.trim().normalize().toLowerCase()
  return folders.some(f => f.id !== exceptId && key(f.name) === key(name))
}
