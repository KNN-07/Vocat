import { attachment } from './attachments.ts'
import type { Pack, Word } from './types'

const columns = ['term', 'meaning', 'reading', 'example']
const headerAliases = new Map([
  ['word', 'term'], ['pronunciation', 'reading'],
  ['từ', 'term'], ['nghĩa', 'meaning'], ['cách đọc', 'reading'], ['ví dụ', 'example'],
])
const covers = ['japan', 'france', 'spain', 'study']

function record(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('pack')
  return value as Record<string, unknown>
}

function text(value: unknown, limit: number, optional = false): string {
  if (optional && value === undefined) return ''
  if (typeof value !== 'string' || /[\x00-\x08\x0b\x0c\x0e-\x1f]/.test(value)) throw new Error('text')
  const trimmed = value.trim()
  if (trimmed.length > limit || (!optional && !trimmed)) throw new Error('text')
  return trimmed
}

function locale(value: unknown) {
  return Intl.getCanonicalLocales(text(value, 255))[0]
}

function bannerCrop(position: unknown, image?: string) {
  if (position === undefined) return {}
  if (!image || typeof position !== 'number' || !Number.isInteger(position) || position < 0 || position > 100)
    throw new Error('bannerPosition')
  return { bannerPosition: position }
}

function parseCard(item: unknown): Word {
  const card = record(item)
  const reading = text(card.reading, 200, true)
  const example = text(card.example, 1000, true)
  const audio = card.audio === undefined ? undefined : attachment(card.audio, 'audio')
  const image = card.image === undefined ? undefined : attachment(card.image, 'image')
  return {
    id: crypto.randomUUID(),
    term: text(card.term, 200),
    meaning: text(card.meaning, 500),
    ...(reading && { reading }), ...(example && { example }),
    ...(audio && { audio }), ...(image && { image }),
    ...bannerCrop(card.bannerPosition, image),
  }
}

// Splitting by line first would lose line breaks inside quoted examples.
function parseRows(input: string, separator: string): string[][] {
  const rows: string[][] = []
  let fields: string[] = []
  let value = ''
  let state: 'plain' | 'quoted' | 'closed' = 'plain'
  for (let i = 0; i <= input.length; i++) {
    if (value.length > 1000) throw new Error('text')
    const char = input[i]
    if (state === 'quoted') {
      if (char === undefined) throw new Error('quote')
      if (char !== '"') value += char
      else if (input[i + 1] === '"') { value += '"'; i++ }
      else state = 'closed'
    } else if (char === separator || char === '\n' || char === '\r' || char === undefined) {
      fields.push(value.trim())
      state = 'plain'
      value = ''
      if (fields.length > columns.length) throw new Error('columns')
      if (char !== separator) {
        if (fields.length > 1 || fields[0]) rows.push(fields)
        fields = []
        if (char === '\r' && input[i + 1] === '\n') i++
      }
    } else if (state === 'closed') {
      if (char !== ' ') throw new Error('quote')
    } else if (char === '"') {
      if (value.trim()) throw new Error('quote')
      state = 'quoted'
    } else value += char
  }
  return rows
}

function parseTable(input: string, filename: string): Pack {
  const rows = parseRows(input, /\.tsv$/i.test(filename) ? '\t' : ',')
  const first = rows[0]?.map(field => {
    const name = field.toLowerCase()
    return headerAliases.get(name) ?? name
  }) ?? []
  let keys = columns
  if (first.includes('term') && first.includes('meaning')) {
    if (first.some(key => !columns.includes(key)) || new Set(first).size !== first.length)
      throw new Error('columns')
    keys = first
    rows.shift()
  }
  if (!rows.length) throw new Error('cards')
  return {
    id: crypto.randomUUID(),
    name: text(filename.replace(/\.(csv|tsv)$/i, ''), 80),
    cover: 'study', language: 'en', translation: 'vi',
    cards: rows.map(row => {
      if (row.length > keys.length) throw new Error('columns')
      return parseCard(Object.fromEntries(row.map((value, i) => [keys[i], value])))
    }),
  }
}

export function parsePack(input: string, filename: string): Pack {
  const content = input.replace(/^\uFEFF/, '')
  if (/\.(csv|tsv)$/i.test(filename)) return parseTable(content, filename)
  const pack = record(JSON.parse(content))
  if (!Array.isArray(pack.cards)) throw new Error('cards')
  const cover = pack.cover === undefined ? 'study' : text(pack.cover, 20)
  if (!covers.includes(cover)) throw new Error('cover')
  const banner = pack.banner === undefined ? undefined : attachment(pack.banner, 'image')
  return {
    id: crypto.randomUUID(),
    name: text(pack.name, 80),
    language: locale(pack.language),
    ...(pack.translation !== undefined && { translation: locale(pack.translation) }),
    cover,
    ...(banner && { banner }),
    ...bannerCrop(pack.bannerPosition, banner),
    cards: pack.cards.map(parseCard),
  }
}

export function downloadPack(pack: Pack): void {
  // Only share portable vocabulary fields. Leave IDs and study history local.
  const keys = ['name', 'language', 'translation', 'cover', 'banner', 'bannerPosition', 'cards', ...columns, 'image', 'audio']
  const file = new Blob([JSON.stringify(pack, keys, 2)], { type: 'application/json' })
  const link = document.createElement('a')
  link.download = pack.name.replace(/[\\/:*?"<>|]/g, '_') + '.json'
  link.href = URL.createObjectURL(file)
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 1000)
}
