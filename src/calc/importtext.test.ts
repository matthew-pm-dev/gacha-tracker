import 'fake-indexeddb/auto'
import { expect, it } from 'vitest'
import { addData, parseBackup } from '../db/backup'
import { addedText, fileText } from './importtext'

const banner = (id: string, pulls: number) => ({ id, gameId: 'zzz', type: 'character', name: id, startDate: '2031-01-01', featured: [id], featuredMinor: [], startPity: 0, startGuaranteed: false, pulls, createdAt: '2031-01-01', updatedAt: '' })
const result = (id: string, bannerId: string, n: number) => ({ id, gameId: 'zzz', bannerId, n, name: 'Made up', rarity: 4, kind: 'character', createdAt: '' })
const file = (over: object) => JSON.stringify({ app: 'gacha-tracker', format: 12, kind: 'add', exportedAt: '', purchases: [], customItems: [], settings: [], ...over })

it('says what was added, also for banners without logged results', async () => {
  const plain = file({ banners: [banner('a', 10), banner('b', 21)] })
  expect(fileText(parseBackup(plain))).toBe('31 pulls on 2 banners')
  expect(addedText(await addData(plain))).toBe('Added 31 pulls on 2 banners.')
  expect(addedText(await addData(plain))).toBe('Nothing new to add. Already in the app, so skipped: 2 banners.')
  const more = file({ banners: [banner('a', 10), banner('c', 1)], pulls: [result('p1', 'a', 5), result('p2', 'c', 1)] })
  expect(addedText(await addData(more))).toBe('Added 1 pull on 1 banner and 1 pull result on banners you already had. Already in the app, so skipped: 1 banner.')
})

it('an empty file', () => {
  expect(fileText(parseBackup(file({})))).toBe('0 purchases')
})
