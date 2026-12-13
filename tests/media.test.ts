import assert from 'node:assert/strict'
import test from 'node:test'
import { AttachmentTooLarge, attachment, checkSource } from '../src/attachments.ts'
import { selectVoice } from '../src/media.ts'

const MiB = 1024 * 1024

test('source limits reject oversize files before reading their contents', () => {
  for (const [kind, limit] of [['audio', 10], ['image', 15]] as const) {
    const source = (size: number) => ({size, type: kind + '/test'}) as File
    checkSource(source(limit * MiB), kind)
    assert.throws(() => checkSource(source(limit * MiB + 1), kind), AttachmentTooLarge)
    assert.throws(() => checkSource(source(0), kind))
    assert.throws(() => checkSource(source(10), kind === 'image' ? 'audio' : 'image'))
  }
})

test('embedded file checks reject excessive headers and broken base64 padding', () => {
  const encode = (payload: string) => attachment('data:audio/mpeg;base64,' + payload, 'audio')
  for (const value of ['==', 'A==', 'AAAA=', 'A=A=', 'QQ===', '====', 'a\n==']) {
    assert.throws(() => encode(value))
  }
  for (const value of ['QQ', 'QQ==', 'QUJD', 'QUI=']) encode(value)
  assert.throws(() => attachment('data:audio/' + 'a'.repeat(200) + ';base64,AA==', 'audio'))
})

function voice(lang: string, localService = true) {
  return { lang, localService, default: false }
}

test('speech prefers the exact locale, then a related language variant and skips malformed tags', () => {
  const exact = voice('fr_FR')
  const alternate = voice('fr-CA')
  const voices = [voice('en'), voice('??'), alternate, exact]
  assert.equal(selectVoice(voices, 'fr-FR', true), exact)
  assert.equal(selectVoice(voices, 'fr-BE', true), alternate)
  assert.equal(selectVoice(voices, 'vi', true), undefined)
  const taiwan = voice('zh-TW')
  assert.equal(selectVoice([voice('zh-CN'),taiwan], 'zh-Hant', true), taiwan)
})

test('speech prefers a local voice when possible and excludes network voices offline', () => {
  const local = voice('en-US')
  const online = voice('en-GB', false)
  assert.equal(selectVoice([online, local], 'en-GB', false), local)
  assert.equal(selectVoice([online, local], 'en-GB', true), online)
  assert.equal(selectVoice([online], 'en-GB', false), undefined)
  assert.equal(selectVoice([voice('en-US', false), local], 'en-US', true), local)
})
