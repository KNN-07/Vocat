export const limitsMiB = { sourceImage: 15, image: 5, audio: 10 } as const
type Attachment = 'image' | 'audio'
const MiB = 1024 * 1024
const headers = {
  image: /^data:image\/(?:png|jpe?g|webp|gif|avif);base64,$/i,
  audio: /^data:audio\/[a-z0-9.+-]+(?:;codecs=[a-z0-9.+-]+)?;base64,$/i,
}

export class AttachmentTooLarge extends Error {
  kind: keyof typeof limitsMiB
  constructor(kind: keyof typeof limitsMiB) {
    super(kind)
    this.kind = kind
  }
}

export function checkSource(file: File, kind: Attachment) {
  const key = kind === 'image' ? 'sourceImage' : 'audio'
  if (file.size > limitsMiB[key] * MiB) throw new AttachmentTooLarge(key)
  if (!file.size || !file.type.startsWith(kind + '/')) throw new Error('media')
}

// Both imported data URLs and freshly processed files go through this check.
export function attachment(value: unknown, kind: Attachment): string {
  if (typeof value !== 'string') throw new Error('media')
  const offset = value.indexOf(',') + 1
  if (offset > 128 || !headers[kind].test(value.slice(0, offset))) throw new Error('media')
  // Base64 uses four characters for three bytes. Exclude padding before
  // counting, so the exact byte limit is enforced without decoding a copy.
  const payload = value.slice(offset)
  const padding = payload.endsWith('==') ? 2 : payload.endsWith('=') ? 1 : 0
  const length = payload.length - padding
  if (Math.floor(length * 3 / 4) > limitsMiB[kind] * MiB) throw new AttachmentTooLarge(kind)
  if (!length || length % 4 === 1 || (padding && payload.length % 4 !== 0) ||
      /[^A-Za-z0-9+/]/.test(payload.slice(0, length))) throw new Error('media')
  return value
}
