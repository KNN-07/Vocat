import assert from 'node:assert/strict'
import { test } from 'node:test'
import { chat, completionsURL, defaultConnection, parseReply, validateConnection, type Connection } from '../src/assistant.ts'

const config: Connection = {
  ...defaultConnection, provider: 'openai',
  openai: { base: 'http://localhost:1234/v1', model: 'org/tutor:latest', key: '' },
}

test('compatible URLs preserve API prefixes and avoid doubling chat/completions', () => {
  const url = 'https://example.org/api/v1/chat/completions'
  assert.equal(completionsURL('https://example.org/api/v1/'), url)
  assert.equal(completionsURL(url + '/'), url)
  assert.equal(completionsURL('https://example.org'), 'https://example.org/v1/chat/completions')
  for (const host of ['localhost', '127.0.0.1', '[::1]']) {
    const local = 'http://' + host + ':1234/v1'
    assert.equal(completionsURL(local), local + '/chat/completions')
  }
  for (const invalid of ['file:///a', 'relative', 'http://example.org', 'http://localhost.example.org',
    'https://user:key@example.org', 'https://example.org/?key=secret', 'https://example.org/#secret']) {
    assert.throws(() => completionsURL(invalid), /endpoint/)
  }
})

test('keys are required for Gemini and OpenAI, optional for compatible servers, and cannot contain header separators', () => {
  validateConnection(config)
  assert.throws(() => validateConnection(defaultConnection), /key/)
  const openai = config.openai
  assert.throws(() => validateConnection({ ...config, openai: { ...openai, base: 'https://api.openai.com/v1' } }), /key/)
  assert.throws(() => validateConnection({ ...config, openai: { ...openai, key: 'test\nkey' } }), /key/)
  assert.throws(() => validateConnection({ ...config, openai: { ...openai, model: '  ' } }), /modelError/)
})

test('chat accepts plain text and fenced JSON and only imports vocabulary fields', () => {
  assert.equal(parseReply('Hello!\nHow are you?').reply, 'Hello!\nHow are you?')
  const card = { id: 'unsafe', term: '  猫 ', meaning: 'cat', reading: 'neko', audio: 'remote', image: 'remote', schedule: {} }
  const reply = parseReply('```json\n' + JSON.stringify({ reply: 'First word', cards: [card] }) + '\n```')
  const [{ id, ...parsed }] = reply.cards
  assert.notEqual(id, card.id)
  assert.deepEqual(parsed, { term: '猫', meaning: 'cat', reading: 'neko' })
})

test('malformed quizzes and oversized, duplicate or invalid card drafts cannot be applied', () => {
  const card = { term: 'café', meaning: 'coffee' }
  const quiz = { question:'Which?', choices:['one','two'], answer:0, explanation:'First.' }
  for (const data of [
    { cards: [card, { ...card, term: ' Cafe\u0301' }] }, { cards: [{ ...card, meaning: '' }] },
    { cards: [{ ...card, example: false }] }, { cards: [{ ...card, reading:'a'.repeat(201) }] },
    { cards: Array.from({ length: 51 }, (_, i) => ({ ...card, term:String(i) })) },
    { quiz:{ ...quiz, answer:2 } }, { quiz:{ ...quiz, choices:['one','one'] } }, { quiz:{ ...quiz, choices:['one'] } },
  ]) assert.throws(() => parseReply(JSON.stringify({ reply:'Test', ...data })), /response/)
  assert.throws(() => parseReply('{"reply":'))
  assert.throws(() => parseReply('  '))
})

test('local chat limits context and omits authorization, private fields and unrelated data', async t => {
  const turns = Array.from({ length: 14 }, (_, index) => ({
    prompt: 'request ' + index, reply: 'reply ' + index, cards: [],
  }))
  const pack = {
    id: 'private-id', name:'Private pack', language:'fr', translation:'vi', cover:'study',
    cards: Array.from({ length: 52 }, (_, i) => ({ id:'private-' + i, term:'term' + i, meaning:'meaning', audio:'private' })),
  }
  const signal = new AbortController().signal
  const fetchMock = t.mock.method(globalThis, 'fetch', async () =>
    Response.json({ choices:[{ message:{ content:'Good job!' } }] }))
  const reply = await chat(config, pack, 'vi', turns, 'Quiz', true, signal)
  assert.equal(reply.reply, 'Good job!')
  const [url, init] = fetchMock.mock.calls[0].arguments
  assert.equal(url, 'http://localhost:1234/v1/chat/completions')
  assert.deepEqual(init.headers, { 'Content-Type': 'application/json' })
  assert.equal(init.signal, signal)
  assert.equal(init.redirect, 'error')
  assert.doesNotMatch(init.body, /private/i)
  const { messages } = JSON.parse(init.body)
  assert.equal(messages.length, 26)
  assert.equal(messages[1].content, 'request 2')
  const { vocabulary } = JSON.parse(messages.at(-1).content)
  assert.equal(vocabulary.length, 50)
  assert.deepEqual(vocabulary[49], { term:'term49', meaning:'meaning' })
})
