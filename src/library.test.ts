import { describe, expect, it } from 'vitest'
import { cases, changeCase } from './boxes'
import {
  blank,
  clean,
  demo,
  fromCSV,
  fromSteam,
  fromTitles,
  hours,
  merge,
  readCard,
  recommend,
  reorder,
  setStatus,
  stats,
  today,
  total,
  validate,
  type Game,
} from './library'

describe('collection', () => {
  it('distinguishes a loose cartridge from a physical game with no box metadata', () => {
    const games = fromTitles('Alpha\nBeta', 'Nintendo DS', 'Physical')
    games[1].boxes = []
    expect(cases(games).map((c) => c.box.title)).toEqual(['Alpha'])
  })
  it('combines duplicate case IDs and keeps independent cases when editing contents', () => {
    const games = fromTitles('Alpha\nBeta', 'Xbox 360', 'Physical')
    const pack = {
      id: 'pack',
      title: 'Twin pack',
      platform: 'Xbox 360',
      edition: 'Classic',
      language: 'EN',
    }
    const other = { ...pack, id: 'two', title: 'Second edition' }
    games[0].boxes = [pack, pack, other]
    games[1].boxes = [pack]
    const groups = cases(games)
    expect(groups).toHaveLength(2)
    expect(groups[0].games).toHaveLength(2)
    const kept = changeCase(games, groups[0], pack, new Set())
    expect(kept).toHaveLength(2)
    expect(cases(kept).map((c) => c.box)).toEqual([other])
  })
  it('validates private notes and package metadata before importing', () => {
    const games = fromCSV('title,status,inventory\nAlpha,Unsorted,"Case 4, Shelf 2"')
    const data = { ...demo(), games }
    expect(validate(data).games[0].inventory).toBe('Case 4, Shelf 2')
    games[0].inventory = 'X'.repeat(3001)
    expect(() => validate(data)).toThrow()
    games[0].inventory = ''
    games[0].boxes = [{ id: '', title: 'Bad ID', platform: 'Console', edition: '', language: '' }]
    expect(() => validate(data)).toThrow()
  })
  it('round-trips the illustrated sample collection with consistent references', () => {
    const data = demo()
    expect(validate(JSON.parse(JSON.stringify(data)))).toEqual(data)
    expect(data.games).toHaveLength(12)
    expect(data.games.every((g) => g.demo)).toBe(true)
  })
  it('rejects invalid backups before replacement', () => {
    const data = demo()
    data.games.push(data.games[0])
    expect(() => validate(data)).toThrow()
    data.games.pop()
    data.games[0].sessions[0].date = '2026-02-29'
    expect(() => validate(data)).toThrow()
    expect(() => validate({ ...demo(), lists: [] })).toThrow()
    const bad = demo()
    bad.games[0].cover = 'https://invalid.example/tracker'
    expect(() => validate(bad)).toThrow()
  })
  it('keeps prior finishes when restarting, and adjusts wishlist ownership', () => {
    const wish = setStatus(blank(), 'Wishlist')
    expect(wish.owned).toBe(false)
    const start = setStatus({ ...wish, next: true }, 'Playing')
    expect(start.owned).toBe(true)
    expect(start.next).toBe(false)
    const done = setStatus(start, 'Completed')
    expect(setStatus(done, 'Replay').finished).toBe(today())
  })
  it('normalizes searches and displays short sessions in minutes', () => {
    expect(clean('   Pokémon  ')).toBe('pokemon')
    expect(hours(13)).toBe('13m')
    expect(hours(150)).toBe('2.5h')
  })
  it('moves a game without changing other titles or dropping entries', () => {
    const data = fromTitles('First\nSecond\nThird', 'PC', 'GOG')
    const sorted = reorder(data, data[0].id, data[2].id)
    expect(sorted.map((g) => g.title)).toEqual(['Second', 'Third', 'First'])
    expect(data[0].title).toBe('First')
    expect(reorder(data, 'missing', data[1].id)).toBe(data)
  })
})

describe('imports', () => {
  it('accepts pasted titles with punctuation, extra lines and Windows line endings', () => {
    const rows = fromTitles('  Orbit\r\n\r\nHello, world\r\n', 'Retro', 'Physical')
    expect(rows.map((g) => g.title)).toEqual(['Orbit', 'Hello, world'])
    expect(rows[1].platform).toBe('Retro')
    expect(() => fromTitles('  ', 'PC', 'Other')).toThrow()
  })
  it('supports single-column and quoted CSV with platform duplicates', () => {
    expect(fromCSV('title\nOrbit')[0].title).toEqual('Orbit')
    const rows = fromCSV(
      'Title,platform,hours,status,owned\n"Hello, world",PC,1.5,Playing,yes\n"Hello, world",Retro,0,Wishlist,no',
    )
    expect(rows[0].offset).toBe(90)
    expect(rows[1].owned).toBe(false)
    expect(merge([], rows).games).toHaveLength(2)
    expect(merge(rows, rows).added).toBe(0)
  })
  it('rejects malformed or nonsensical data', () => {
    for (const input of [
      'title,hours\nOrbit,-2',
      'name,rating\nOrbit,99',
      'name,owned\nOrbit,perhaps',
      'title,status\nOrbit,bad',
      'genre\nUnknown',
      'title,genre\nTest',
    ]) {
      expect(() => fromCSV(input)).toThrow()
    }
    expect(() => fromSteam({ response: { games: [] } })).toThrow()
    expect(() => fromSteam({ response: { games: [{ appid: 15 }] } })).toThrow()
  })
  it('preserves local edits and considers existing sessions when syncing Steam', () => {
    const steam = (name: string, play: number) =>
      fromSteam({ response: { games: [{ name, appid: 23, playtime_forever: play }] } })
    const game: Game = {
      ...blank(),
      title: 'Orbit',
      review: 'Excellent',
      sessions: [{ id: 'a', minutes: 100, date: today(), note: 'Finished chapter one', spoiler: true }],
    }
    const first = merge([game], steam('Orbit', 120))
    expect(first.updated).toBe(1)
    expect(first.games[0].offset).toBe(20)
    const renamed = merge(first.games, steam('Different title', 180))
    expect(renamed.games).toHaveLength(1)
    expect(renamed.games[0].title).toBe('Orbit')
    expect(renamed.games[0].review).toBe('Excellent')
    expect(renamed.games[0].sessions).toEqual(game.sessions)
    expect(total(renamed.games[0])).toBe(180)
    expect(merge(renamed.games, steam('Orbit', 120)).updated).toBe(0)
  })
  it('strips extra fields from shared milestones', () => {
    const milestone = { ...demo().games[0], player: 'Nova', date: today() }
    expect(readCard(milestone)).not.toHaveProperty('sessions')
    expect(() => readCard({ ...milestone, player: '' })).toThrow()
  })
})

describe('discovery and statistics', () => {
  it('considers only owned games and estimated time remaining, prioritizing the queue', () => {
    const short = { ...blank(), title: 'Short', estimate: 2 }
    const unknown = { ...blank(), title: 'Unscored' }
    const playing = {
      ...blank(),
      title: 'Now',
      status: 'Playing' as const,
      estimate: 10,
      offset: 540,
      next: true,
    }
    const pool = [
      short,
      playing,
      unknown,
      { ...short, owned: false },
      { ...short, status: 'Wishlist' as const },
    ]
    expect(recommend(pool, 'Adventure', 'PC', 3).map((x) => x.g.title)).toEqual(['Now', 'Short'])
    expect(recommend(pool, '', '', 0)).toHaveLength(3)
    expect(recommend(pool, 'Chill', 'PC', 3)).toEqual([])
  })
  it('uses the entire estimate for replays', () => {
    const game = setStatus({ ...blank(), estimate: 15, offset: 930 }, 'Replay')
    expect(recommend([game], '', '', 3)).toHaveLength(0)
    expect(recommend([game], '', '', 24)[0].left).toBe(900)
  })
  it('separates dated sessions from historical playtime', () => {
    const game = {
      ...blank(),
      offset: 300,
      finished: '2024-12-30',
      sessions: [{ id: '1', minutes: 60, date: '2024-12-20', note: '', spoiler: false }],
    }
    expect(stats([game], '2025').count).toBe(0)
    expect(stats([game], '2024')).toMatchObject({
      count: 1,
      finished: 1,
      minutes: 60,
      genre: [['Adventure', 60]],
      platform: [['PC', 60]],
    })
    expect(stats([game], '').minutes).toBe(360)
  })
})
