import assert from 'node:assert/strict'
import test from 'node:test'
import { containingFolder, folderNameTaken, movePack, saveFolder } from '../src/folders.ts'

const folders = [
  { id:'a', name:'Động vật', packIds:['cat','dog'] },
  { id:'b', name:'Travel', packIds:['bus'] },
]

test('moving a pack keeps it in one folder and can return it to Unfiled', () => {
  const moved = movePack(folders, 'cat', 'b')
  assert.deepEqual(moved.map(f => f.packIds), [['dog'],['bus','cat']])
  assert.equal(containingFolder(folders,'cat')?.id, 'a')
  assert.equal(movePack(moved, 'cat', 'b'), moved)
  assert.equal(containingFolder(movePack(moved,'cat'),'cat'), undefined)
  assert.throws(() => movePack(folders, 'dog', 'missing'))
})

test('bulk editing reassigns checked packs and releases unchecked ones', () => {
  const edited = saveFolder(folders, {id:'a', name:'Pets', packIds:['cat','bus']})
  assert.deepEqual(edited.map(f => f.packIds), [['cat','bus'],[]])
  assert.equal(containingFolder(edited, 'dog'), undefined)
  assert.equal(containingFolder(edited, 'cat')?.name, 'Pets')
  const next = saveFolder(edited, {id:'c', name:'Other', packIds:['bus']})
  assert.deepEqual(next.map(f => f.packIds), [['cat'],[],['bus']])
})

test('folder names reject case and Unicode duplicates but allow a rename in place', () => {
  assert(folderNameTaken(folders, ' travel '))
  assert(folderNameTaken(folders, 'ĐỘNG VẬT'.normalize('NFD')))
  assert(!folderNameTaken(folders, 'Travel', 'b'))
})
