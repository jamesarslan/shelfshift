import { describe, expect, it } from 'vitest'
import {
  artKey,
  autoPick,
  caseHeightScale,
  defaults,
  normalizePrefs,
  parseChoices,
  parseMatch,
  RequestPool,
  resolveArtwork,
  searchBody,
  SearchQueue,
  type Match,
} from './artwork'
import { blank, demo } from './library'
import { cases } from './boxes'

const entry: Match = {
  id: 'lb-1',
  title: 'Moonbeam',
  provider: 'launchbox',
  region: 'Europe',
  platform: 'PC',
  exact: true,
  front: './art/launchbox/74b14826-6b59-40dc-9871-cb318b52ac61.jpg',
  spine: './art/launchbox/eb8097ba-b64a-434e-b7f2-4c66ba2d176a.png',
  box: './art/launchbox/fca4c52a-e42d-431c-b898-09d34422a608.png',
  source: 'https://gamesdb.launchbox-app.com/games/details/1',
}
const sample = {
  ...blank(),
  title: 'Moonbeam',
  steamId: '31',
  inventory: 'Private',
  review: 'Do not publish',
  lists: ['Private shelf'],
}
const request = searchBody(sample, defaults)

it('fits real handheld packaging on a shelf without enlarging tall cases', () => {
  expect(caseHeightScale('Nintendo DS')).toBeCloseTo(0.73)
  expect(caseHeightScale('New Nintendo 3DS')).toBeCloseTo(0.73)
  expect(caseHeightScale('PC')).toBe(1)
  expect(caseHeightScale('DS', 1) * 2.53).toBeCloseTo(1.675)
  expect(caseHeightScale('Nintendo Switch', 0.58)).toBeLessThanOrEqual(1.02)
  expect(caseHeightScale('PC', 100)).toBeGreaterThan(0.5)
})

describe('browser artwork preferences', () => {
  it('requires explicit boolean settings before using a database', () => {
    expect(normalizePrefs(null)).toEqual(defaults)
    expect(normalizePrefs(JSON.parse('{"enabled":1,"auto":"true"}'))).toEqual(defaults)
    expect(normalizePrefs({ enabled: true, auto: true })).toMatchObject({ enabled: true, auto: true })
  })
  it('sends only match fields and omits the app ID after a title correction', () => {
    expect(request).toEqual({
      title: 'Moonbeam',
      platform: 'PC',
      steamId: '31',
      region: '',
      provider: 'auto',
    })
    expect(searchBody(sample, defaults, 'Another title')).not.toHaveProperty('steamId')
  })
  it('matches exact results only and preserves the provider region ranking', () => {
    const fuzzy = { ...entry, exact: false }
    expect(autoPick([fuzzy])).toBeUndefined()
    expect(autoPick([fuzzy, entry, { ...entry, region: 'World' }])).toEqual(entry)
  })
  it('retains the selected sides and uses an original spine by request', () => {
    const choices = parseChoices({
      front: { file: 'upload-1' },
      spine: 'original',
      box: { match: entry },
    })
    const result = resolveArtwork(choices, entry, { front: 'blob:example' })
    expect(result.front).toEqual({ url: 'blob:example', local: true })
    expect(result.box?.url).toBe(entry.box)
    expect(result.spine).toBeUndefined()
    expect(resolveArtwork({}, undefined, {})).toEqual({})
  })
  it('rejects external, embedded and escaping image paths and unsafe credits', () => {
    for (const url of [
      'https://outside.invalid/a.png',
      './art/launchbox/../a.jpg',
      './art/steam/%2e%2e/a.png',
      'data:image/png;base64,abc',
    ]) {
      expect(parseMatch({ ...entry, front: url, spine: undefined, box: undefined })).toBeUndefined()
    }
    expect(parseMatch({ ...entry, source: 'javascript:alert()' })?.source).toBeUndefined()
    expect(parseMatch(entry)).toEqual(entry)
    expect(parseMatch({ ...entry, front: './art/steam/620.jpg' })?.front).toBe('./art/steam/620.jpg')
  })
  it('shares art between implicit single cases and games, keeps separate editions independent', () => {
    const games = demo().games
    const single = cases(games).find((c) => c.implicit)!
    expect(artKey(single.display)).toBe(artKey(single.games[0]))
    const combined = cases(games).find((c) => c.games.length > 1)!
    expect(artKey(combined.display)).not.toBe(artKey(combined.games[0]))
    expect(artKey(demo().games[0])).toBe(artKey(games[0]))
  })
})
describe('artwork request scheduling', () => {
  it('deduplicates visible lookups, allows manual refresh and skips stale covers', async () => {
    let calls = 0
    const q = new SearchQueue(async () => {
      calls++
      return [entry]
    })
    await Promise.all([q.get(request, () => true), q.get(request, () => true)])
    expect(calls).toBe(1)
    await q.get(request, () => true)
    expect(calls).toBe(1)
    await q.get({ ...request, title: 'Offscreen' }, () => false)
    expect(calls).toBe(1)
    await q.get(request, () => true, true)
    expect(calls).toBe(2)
  })
  it('caps concurrent requests and releases slots on failure', async () => {
    const pool = new RequestPool()
    let active = 0,
      peak = 0
    const jobs = Array.from({ length: 15 }, (_, index) =>
      pool.run(async () => {
        peak = Math.max(peak, ++active)
        await new Promise((resolve) => setTimeout(resolve, 2))
        active--
        if (index === 1) throw Error('Unavailable')
        return index
      }),
    )
    const results = await Promise.allSettled(jobs)
    expect(peak).toBe(3)
    expect(results.filter((x) => x.status === 'rejected')).toHaveLength(1)
    expect(active).toBe(0)
  })
})
