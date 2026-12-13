import type { Word } from './types'
import { attachment, checkSource } from './attachments.ts'

export async function compress(file: File) {
  checkSource(file, 'image')
  const source = await createImageBitmap(file)
  const ratio = Math.min(1, 1024 / Math.max(source.width, source.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(source.width * ratio))
  canvas.height = Math.max(1, Math.round(source.height * ratio))
  try {
    canvas.getContext('2d')!.drawImage(source, 0, 0, canvas.width, canvas.height)
    return attachment(canvas.toDataURL('image/webp', 0.8), 'image')
  } finally {
    source.close()
  }
}

export async function audioData(file: File) {
  checkSource(file, 'audio')
  const data = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result))
    reader.onerror = reject
    reader.readAsDataURL(file)
  })
  return attachment(data, 'audio')
}

type Voice = Pick<SpeechSynthesisVoice, 'lang' | 'localService' | 'default'>

export function selectVoice<T extends Voice>(voices: T[], language: string, online: boolean): T | undefined {
  const target = new Intl.Locale(language)
  const script = target.maximize().script
  let best: T | undefined
  let bestScore = -1
  for (const voice of voices) {
    if (!online && !voice.localService) continue
    let locale: Intl.Locale
    try { locale = new Intl.Locale(voice.lang.replaceAll('_', '-')) }
    catch { continue } // Device voice lists can contain nonstandard tags.
    if (locale.language !== target.language) continue
    const sameScript = locale.maximize().script === script
    if (target.script && !sameScript) continue
    const score = (locale.baseName === target.baseName ? 8 : 0) + (sameScript ? 4 : 0)
      + (voice.localService ? 2 : 0) + (voice.default ? 1 : 0)
    if (score > bestScore) {
      best = voice
      bestScore = score
    }
  }
  return best
}

let playing: HTMLAudioElement | undefined
let utterance: SpeechSynthesisUtterance | undefined

export function silence() {
  const audio = playing
  playing = undefined
  audio?.pause()
  if (utterance) {
    utterance = undefined
    window.speechSynthesis?.cancel()
  }
}

function speak(text: string, language: string, failed: () => void) {
  const synth = window.speechSynthesis
  if (!synth || !window.SpeechSynthesisUtterance) return failed()
  try {
    const voices = synth.getVoices()
    const voice = selectVoice(voices, language, navigator.onLine)
    // Until the browser has enumerated voices, let it resolve the language
    // directly while the user's tap is still active.
    if (voices.length && !voice) return failed()
    const message = new SpeechSynthesisUtterance(text)
    message.lang = language
    if (voice) message.voice = voice
    message.onerror = event => {
      if (utterance !== message) return
      utterance = undefined
      if (!['interrupted', 'canceled'].includes(event.error)) failed()
    }
    message.onend = () => { if (utterance === message) utterance = undefined }
    utterance = message
    synth.speak(message)
  } catch {
    utterance = undefined
    failed()
  }
}

export function pronounce(word: Pick<Word, 'term' | 'audio'>, lang: string, failed: () => void) {
  silence()
  if (!word.audio) return speak(word.term, lang, failed)
  const audio = new Audio(word.audio)
  playing = audio
  const fallback = () => {
    // A decode error and a rejected play() can both fire for the same file.
    if (playing !== audio) return
    playing = undefined
    speak(word.term, lang, failed)
  }
  audio.onended = () => { if (playing === audio) playing = undefined }
  audio.onerror = fallback
  audio.play().catch(fallback)
}
