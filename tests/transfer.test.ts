import assert from 'node:assert/strict'
import { test } from 'node:test'
import { downloadPack, parsePack } from '../src/transfer.ts'
import en from '../src/locales/en.ts'
import vi from '../src/locales/vi.ts'

const card = {
  id: 'original-card', term: '猫', meaning: 'cat', reading: 'neko', example: '猫です。',
  image: 'data:image/webp;base64,QUJD', audio: 'data:audio/mpeg;base64,QQ==',
}
const pack = {
  id: 'original-pack', name: 'Animals', language: 'ja-JP', translation: 'en', cover: 'japan',
  cards: [card],
}
const asPack = (value: unknown) => parsePack(JSON.stringify(value), 'Animals.json')

test('the prompt guide examples import with the displayed language pair and card fields', () => {
  for (const [locale, { packPrompt }] of Object.entries({ en, vi })) {
    const example = packPrompt.slice(packPrompt.indexOf('{'))
    const imported = parsePack(example, 'pack.json')
    assert.equal(imported.language, 'ja-JP')
    assert.equal(imported.translation, locale)
    assert.equal(imported.cards.length, 1)
    const [{ id, ...card }] = imported.cards
    assert.deepEqual(card, JSON.parse(example).cards[0])
  }
})

test('JSON imports regenerate IDs, allow only vocabulary fields and canonicalize locales', () => {
  const original = { ...card, due: 0, reviews: 3 }
  const imported = asPack({ ...pack, language: 'JA-jp', cards: [original, original], schedules: {} })
  assert.notEqual(imported.id, pack.id)
  assert.notEqual(imported.cards[0].id, card.id)
  assert.notEqual(imported.cards[0].id, imported.cards[1].id)
  assert.deepEqual(imported, {
    ...pack, id: imported.id,
    cards: imported.cards.map(({ id }) => ({ ...card, id })),
  })
})

test('JSON download keeps embedded media and omits progress, IDs and other private fields', async () => {
  let clicked = false
  const link = { href: '', download: '', click() { clicked = true } }
  Object.defineProperty(globalThis, 'document', { configurable: true, value: { createElement: () => link } })
  try {
    const local = { ...pack, key: 'private', schedules: {}, cards: [{ ...card, due: 0 }] }
    downloadPack(local)
    assert.equal(clicked, true)
    assert.equal(link.download, 'Animals.json')
    const json = await (await fetch(link.href)).text()
    assert.doesNotMatch(json, /"id"|"due"|"key"|"schedules"/)
    const restored = parsePack(json, link.download)
    assert.deepEqual({ ...restored.cards[0], id: card.id }, card)
  } finally {
    Reflect.deleteProperty(globalThis, 'document')
  }
})

test('invalid pack metadata and card fields throw instead of silently dropping rows', () => {
  for (const patch of [
    { name: '' }, { name: 'a'.repeat(81) }, { language: 'en_US' }, { translation: ['vi'] },
    { cover: '../file' }, { cards: {} }, { cards: [card, null] },
  ]) assert.throws(() => asPack({ ...pack, ...patch }))
  for (const patch of [
    { term: ' ' }, { meaning: 1 }, { example: false }, { reading: [] }, { term: 'a'.repeat(201) },
    { meaning: 'a'.repeat(501) }, { reading: 'a'.repeat(201) }, { example: 'a'.repeat(1001) },
  ]) assert.throws(() => asPack({ ...pack, cards: [card, { ...card, ...patch }] }))
})

test('media must be valid base64 data URLs for the requested media type', () => {
  for (const patch of [
    { image: 'https://example.org/remote.jpg' }, { audio: card.image }, { image: card.audio },
    { image: 'data:image/svg+xml;base64,QUJD' }, { audio: 'data:audio/mpeg;base64,!!' },
    { audio: 'data:audio/mpeg;base64,A' }, { image: 'data:image/png;base64,' },
  ]) assert.throws(() => asPack({ ...pack, cards: [{ ...card, ...patch }] }))
})

test('embedded media limits apply to decoded byte counts', () => {
  for (const [field, prefix, mb] of [
    ['image', 'data:image/png;base64,', 5],
    ['audio', 'data:audio/webm;codecs=opus;base64,', 10],
  ] as const) {
    const bytes = mb * 1024 * 1024
    const make = (size: number) => asPack({
      ...pack, cards: [{ ...card, [field]: prefix + Buffer.alloc(size).toString('base64') }],
    })
    assert.equal(make(bytes).cards.length, 1)
    assert.throws(() => make(bytes + 1))
  }
})

test('CSV reads BOM, reordered headers, doubled quotes, embedded separators and line breaks', () => {
  const csv = '\uFEFFMeaning,Word,Example,Pronunciation\r\n"mèo, mèo con",cat,"This ""cat""\r\nis here.",kat\r\n'
  const imported = parsePack(csv, 'Pets.CSV')
  assert.equal(imported.name, 'Pets')
  assert.equal(imported.language, 'en')
  assert.equal(imported.translation, 'vi')
  assert.deepEqual(imported.cards, [{
    id: imported.cards[0].id, term: 'cat', meaning: 'mèo, mèo con', reading: 'kat', example: 'This "cat"\r\nis here.',
  }])
})

test('TSV accepts headerless rows with optional fields and skips blank lines', () => {
  const { cards } = parsePack('cat\tmèo\n\ndog\tchó\t\t"a\tdog"', 'Animals.tsv')
  assert.equal(cards.length, 2)
  assert.equal(cards[0].meaning, 'mèo')
  assert.equal(cards[1].example, 'a\tdog')
})

test('localized headers and optional columns map correctly', () => {
  const { cards } = parsePack('Từ,Nghĩa,Ví dụ\ncat,mèo,a cat\n', 'Animals.csv')
  assert.equal(cards.length, 1)
  assert.equal(cards[0].example, 'a cat')
  assert.equal(cards[0].reading, undefined)
})

test('reject empty tables, malformed quotes, missing meanings, repeated headers and extra columns', () => {
  for (const csv of [
    '', 'term,meaning\n', 'cat,"open', 'cat,"closed"junk', 'c"at,mèo', 'cat,', 'cat,mèo\ndog',
    'term,meaning,term\ncat,mèo,x', 'term,meaning\ncat,mèo,x', 'cat,mèo,x,y,z',
  ]) assert.throws(() => parsePack(csv, 'Animals.csv'))
})

test('custom banners and crop positions are validated independently for packs and cards', () => {
  const custom = { ...pack, banner: card.image, bannerPosition: 0, cards: [{ ...card, bannerPosition: 100 }] }
  const result = asPack(custom)
  assert.equal(result.banner, card.image)
  assert.equal(result.bannerPosition, 0)
  assert.equal(result.cards[0].bannerPosition, 100)
  for (const banner of [card.audio, 'https://example.org/cover.png', 'data:image/svg+xml;base64,QQ==', null]) {
    assert.throws(() => asPack({ ...custom, banner }))
  }
  for (const bannerPosition of [-1, 101, '0', 25.5, null]) {
    assert.throws(() => asPack({ ...custom, bannerPosition }))
    assert.throws(() => asPack({ ...custom, cards:[{ ...card, bannerPosition }] }))
  }
  assert.throws(() => asPack({ ...custom, banner: undefined }))
  assert.throws(() => asPack({ ...custom, cards:[{ ...card, image: undefined, bannerPosition: 25 }] }))
  const banner = 'data:image/png;base64,' + Buffer.alloc(5 * 1024 * 1024 + 1).toString('base64')
  assert.throws(() => asPack({ ...custom, banner }), /image/)
})
