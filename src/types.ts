import type { Schedule } from './scheduling'

export type Word = {
  id: string
  term: string
  meaning: string
  reading?: string
  example?: string
  image?: string
  bannerPosition?: number
  audio?: string
}

export type Folder = {
  id: string
  name: string
  packIds: string[]
}

export type Pack = {
  id: string
  name: string
  language: string
  translation?: string
  cover: string
  banner?: string
  bannerPosition?: number
  cards: Word[]
}

export type Progress = {
  schedules: Record<string, Schedule>
  days: Record<string, number>
}
export type StudyItem = { pack: Pack; card: Word }
