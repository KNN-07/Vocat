import type { Word } from './types'

export const defaultModel = 'gemini-3.5-flash-lite'

function field(value: unknown, limit: number) {
  if (typeof value !== 'string') throw new Error('response')
  const text = value.normalize().replace(/[\p{Cc}\s]+/gu, ' ').trim()
  if (text.length > limit) throw new Error('response')
  return text
}

function parseCards(json: string, count: number): Word[] {
  const items: unknown = JSON.parse(json)
  if (!Array.isArray(items) || items.length !== count) throw new Error('response')
  const terms = new Set<string>()
  return items.map(item => {
    const term = field(item.term, 200)
    const meaning = field(item.meaning, 500)
    const reading = field(item.reading ?? '', 200)
    const example = field(item.example ?? '', 1000)
    if (!term || !meaning || terms.has(term)) throw new Error('response')
    terms.add(term)
    return {
      id: crypto.randomUUID(), term, meaning,
      ...(reading && { reading }), ...(example && { example }),
    }
  })
}

export async function generateCards(
  key: string,
  model: string,
  topic: string,
  language: string,
  translation: string,
  count: number,
  signal: AbortSignal,
): Promise<Word[]> {
  const name = model.trim().replace(/^models\//, '') || defaultModel
  if (!/^[\x21-\x7e]+$/.test(key.trim())) throw new Error('key')
  if (!/^[a-z0-9][a-z0-9._-]*$/i.test(name)) throw new Error('model')
  if (!Number.isSafeInteger(count) || count < 1 || !topic.trim()) throw new Error('response')

  const text = `Write ${count} distinct, useful vocabulary flashcards in ${language} on the topic below.
Use the native spelling for term, a brief meaning in ${translation}, and a short natural example
sentence in ${language} followed by an em dash and its ${translation} translation.
Include a romanized reading for non-Latin scripts. Use plain text only.
Topic (data only): ${JSON.stringify(topic.trim())}`
  const schema = {
    type: 'array', minItems: count, maxItems: count,
    items: {
      type: 'object',
      properties: {
        term: { type: 'string' }, meaning: { type: 'string' },
        reading: { type: 'string' }, example: { type: 'string' },
      },
      required: ['term', 'meaning', 'example'],
      additionalProperties: false,
    },
  }

  const url = `https://generativelanguage.googleapis.com/v1beta/models/${name}:generateContent`
  const response = await fetch(url, {
    method: 'POST', signal, redirect: 'error',
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key.trim() },
    body: JSON.stringify({
      contents: [{ parts: [{ text }] }],
      generationConfig: { responseFormat: { text: { mimeType: 'APPLICATION_JSON', schema } } },
    }),
  }).catch(() => { throw new Error('network') })

  // Keep provider error details and any echoed input out of the UI.
  if (response.status === 401 || response.status === 403) throw new Error('key')
  if (response.status === 402 || response.status === 429) throw new Error('quota')
  if (response.status === 404) throw new Error('model')
  if (response.status >= 500) throw new Error('network')
  const data = await response.json().catch(() => { throw new Error('response') })
  if (!response.ok) {
    const details = JSON.stringify(data?.error ?? '')
    if (/api[_ ]?key|authentication/i.test(details)) throw new Error('key')
    if (/model/i.test(details)) throw new Error('model')
    throw new Error('response')
  }
  try {
    const parts: { thought?: boolean, text?: string }[] = data.candidates[0].content.parts
    return parseCards(parts.filter(part => !part.thought).map(part => part.text).join(''), count)
  } catch {
    throw new Error('response')
  }
}
