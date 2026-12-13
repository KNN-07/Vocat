import { createStore, promisifyRequest } from 'idb-keyval'
import type { Folder, Pack, Progress } from './types'

const library = createStore('vocat', 'library')

export function loadLibrary() {
  return library('readonly', async store => {
    const [packs, progress, revision, folders] = await Promise.all([
      promisifyRequest<Pack[] | undefined>(store.get('packs')),
      promisifyRequest<Progress | undefined>(store.get('progress')),
      promisifyRequest<number | undefined>(store.get('revision')),
      promisifyRequest<Folder[] | undefined>(store.get('folders')),
    ])
    return { packs, progress, revision: revision ?? 0, folders: folders ?? [] }
  })
}

export class StaleLibrary extends Error {}

// Check and increment the revision in the same transaction as the data.
// A second tab cannot silently replace edits or reviews from the first.
export function commit(revision: number, progress: Progress, packs?: Pack[], folders?: Folder[]) {
  return library('readwrite', async store => {
    const current = await promisifyRequest<number | undefined>(store.get('revision'))
    if ((current ?? 0) !== revision) throw new StaleLibrary()
    try {
      if (packs) store.put(packs, 'packs')
      if (folders) store.put(folders, 'folders')
      store.put(progress, 'progress')
      store.put(revision + 1, 'revision')
    } catch (error) {
      store.transaction.abort()
      throw error
    }
    await promisifyRequest(store.transaction)
    return revision + 1
  })
}
