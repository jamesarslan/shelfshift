import Papa from 'papaparse'

export const statuses = [
  'Playing',
  'Backlog',
  'Completed',
  '100%',
  'Dropped',
  'Wishlist',
  'Replay',
  'Unsorted',
] as const
export type Status = (typeof statuses)[number]
export const platforms = [
  'PC',
  'PlayStation 5',
  'PlayStation 4',
  'Xbox Series X|S',
  'Xbox One',
  'Nintendo Switch',
  'Nintendo Switch 2',
  'Steam Deck',
  'Retro',
  'Nintendo DS',
  'Nintendo 3DS',
  'New Nintendo 3DS',
  'PlayStation Vita',
  'Xbox 360',
  'Xbox Series X',
  'Xbox (unspecified)',
]
export const stores = [
  'Steam',
  'PlayStation',
  'Xbox',
  'Nintendo',
  'Epic Games',
  'GOG',
  'Physical',
  'Other',
]
export const moods = ['Adventure', 'Chill', 'Intense', 'Story', 'Quick play', 'Brain teaser']
export type Session = { id: string; date: string; minutes: number; note: string; spoiler: boolean }
export type PhysicalBox = {
  id: string
  title: string
  platform: string
  edition: string
  language: string
}
export type Game = {
  id: string
  title: string
  platform: string
  store: string
  genre: string
  mood: string
  status: Status
  owned: boolean
  next: boolean
  estimate: number
  offset: number
  rating: number
  review: string
  spoiler: boolean
  lists: string[]
  cover: string
  added: string
  finished: string
  sessions: Session[]
  steamId?: string
  demo?: boolean
  inventory?: string
  boxes?: PhysicalBox[]
}
export type Milestone = Pick<
  Game,
  'title' | 'platform' | 'status' | 'rating' | 'review' | 'spoiler'
> & { player: string; date: string }
export type Library = {
  name: string
  games: Game[]
  lists: string[]
  feed: Milestone[]
  autoSync: boolean
}
export const today = (since = 0) => {
  const d = new Date()
  d.setDate(d.getDate() - since)
  return [
    d.getFullYear(),
    String(d.getMonth() + 1).padStart(2, '0'),
    String(d.getDate()).padStart(2, '0'),
  ].join('-')
}
// Works on plain HTTP LAN hosts where randomUUID may not be exposed.
export const id = () =>
  Array.from(crypto.getRandomValues(new Uint32Array(4)), (x) => x.toString(36)).join('-')
export const pretty = (date: string) =>
  new Date(date + 'T12:00:00').toLocaleDateString('en', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  })
export const total = (g: Game) => g.offset + g.sessions.reduce((n, s) => n + s.minutes, 0)
export const completed = (s: Status) => s === 'Completed' || s === '100%'
export const hours = (minutes: number) =>
  minutes > 0 && minutes < 60
    ? minutes + 'm'
    : (Math.round(minutes / 6) / 10).toLocaleString('en') + 'h'
export const clean = (s: string) =>
  s
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .trim()
    .toLowerCase()
export const unique = (values: string[]) => [...new Set(values.filter(Boolean))]
export function reorder(games: Game[], source: string, destination: string) {
  const first = games.findIndex((g) => g.id === source)
  const last = games.findIndex((g) => g.id === destination)
  if (first < 0 || last < 0 || first === last) return games
  const sorted = [...games]
  sorted.splice(last, 0, sorted.splice(first, 1)[0])
  return sorted
}
export const orderSessions = (g: Game) => [...g.sessions].sort((a, b) => b.date.localeCompare(a.date))
export function blank(): Game {
  return {
    id: id(),
    title: '',
    platform: 'PC',
    store: 'Steam',
    genre: 'Adventure',
    mood: 'Adventure',
    status: 'Backlog',
    owned: true,
    next: false,
    estimate: 0,
    offset: 0,
    rating: 0,
    review: '',
    spoiler: false,
    lists: [],
    cover: '',
    added: today(),
    finished: '',
    sessions: [],
  }
}
export const setStatus = (game: Game, status: Status): Game => ({
  ...game,
  status,
  next: ['Wishlist', 'Playing', 'Completed', '100%', 'Dropped'].includes(status) ? false : game.next,
  owned: status === 'Wishlist' ? false : game.status === 'Wishlist' ? true : game.owned,
  finished: completed(status) ? game.finished || today() : game.finished,
})
export function demo(): Library {
  const lists = ['Weekend picks', 'Couch co-op', 'All-time favorites']
  const rows: [
    string,
    number,
    number,
    string,
    number,
    Status,
    number,
    number,
    number,
    number[],
    string,
  ][] = [
    [
      'Afterglow',
      0,
      0,
      'Open world',
      0,
      'Playing',
      34,
      742,
      5,
      [2],
      'Reached the twin suns. I want to explore the valley before climbing higher.',
    ],
    [
      'Redline',
      1,
      6,
      'Racing',
      4,
      'Playing',
      12,
      260,
      4,
      [0, 1],
      'Finally made the podium on the waterfront circuit.',
    ],
    ['Runekeep', 0, 5, 'Action RPG', 2, 'Backlog', 52, 0, 0, [], ''],
    [
      'Low Tide',
      5,
      6,
      'Simulation',
      1,
      'Completed',
      9,
      585,
      5,
      [0, 2],
      'The quietest little fishing town. Worth revisiting just for the soundtrack.',
    ],
    ['Void Signal', 3, 6, 'Sci-fi', 3, 'Backlog', 18, 0, 0, [0], ''],
    [
      'Velvet',
      1,
      6,
      'Action',
      2,
      'Replay',
      15,
      1080,
      4,
      [2],
      'This time I’m taking the rooftop route.',
    ],
    ['Starfall', 5, 6, 'Adventure', 1, '100%', 6, 500, 5, [0, 2], 'Every constellation found!'],
    ['Dustbound', 0, 4, 'Open world', 3, 'Playing', 28, 431, 4, [], 'Rode west across the salt flats.'],
    ['Glasshouse', 0, 0, 'Puzzle', 5, 'Wishlist', 5, 0, 0, [0], ''],
    ['Icebound', 3, 6, 'Survival', 2, 'Dropped', 17, 119, 2, [], 'Will try again with friends.'],
    ['Moto 86', 8, 6, 'Racing', 4, 'Completed', 4, 272, 4, [1], 'A great split-screen weekend.'],
    ['Nocturne', 1, 1, 'Mystery', 5, 'Backlog', 8, 0, 0, [], ''],
  ]
  const games = rows.map(([title, p, s, genre, m, status, estimate, minutes, rating, ls, note], i) => {
    const g = setStatus(blank(), status)
    const sessions: Session[] = []
    for (let n = 0; minutes > 0; n++) {
      const length = Math.min(minutes, 54 + ((n * 38 + i * 17) % 90))
      sessions.push({
        id: id(),
        date: today(i + n * 4),
        minutes: length,
        note: n === 0 ? note : '',
        spoiler: false,
      })
      minutes -= length
    }
    return {
      ...g,
      title,
      genre,
      estimate,
      rating,
      platform: platforms[p],
      store: stores[s],
      boxes: [3, 6].includes(i)
        ? [
            {
              id: 'demo:island',
              title: 'Island Stories',
              platform: platforms[p],
              edition: 'Double pack',
              language: 'English',
            },
          ]
        : undefined,
      inventory: i === 9 ? 'Steelbook edition\nShelf B · Row 3' : undefined,
      mood: moods[m],
      sessions,
      cover: 'art:' + i,
      added: today(70 + i),
      finished: completed(status) || status === 'Replay' ? today(i) : '',
      review: completed(status) ? note : '',
      lists: ls.map((l) => lists[l]),
      next: [2, 4, 5].includes(i),
      demo: true,
    }
  })
  return { name: 'Player One', games, lists, feed: [], autoSync: false }
}
export function recommend(games: Game[], mood: string, platform: string, time: number) {
  return games
    .filter(
      (g) =>
        g.owned &&
        ['Backlog', 'Replay', 'Playing', 'Unsorted'].includes(g.status) &&
        (!mood || g.mood === mood) &&
        (!platform || g.platform === platform),
    )
    .map((g) => ({
      g,
      left: g.estimate ? Math.max(1, g.estimate * 60 - (g.status === 'Replay' ? 0 : total(g))) : null,
    }))
    .filter((x) => !time || (x.left !== null && x.left <= time * 60))
    .sort(
      (a, b) =>
        Number(b.g.next) - Number(a.g.next) ||
        (a.left ?? Infinity) - (b.left ?? Infinity) ||
        a.g.title.localeCompare(b.g.title),
    )
}
export function stats(games: Game[], year: string) {
  const breakdown = (key: 'genre' | 'platform') => {
    const groups = new Map<string, number>()
    for (const g of games) {
      const minutes = year
        ? g.sessions.filter((s) => s.date.startsWith(year)).reduce((n, s) => n + s.minutes, 0)
        : total(g)
      if (minutes) groups.set(g[key] || 'Unknown', (groups.get(g[key] || 'Unknown') || 0) + minutes)
    }
    return [...groups].sort((a, b) => b[1] - a[1])
  }
  const genre = breakdown('genre')
  const considered = games.filter((g) =>
    year
      ? g.sessions.some((s) => s.date.startsWith(year)) || g.finished.startsWith(year)
      : g.status !== 'Wishlist',
  )
  return {
    genre,
    platform: breakdown('platform'),
    minutes: genre.reduce((n, [, v]) => n + v, 0),
    finished: considered.filter((g) =>
      year ? g.finished.startsWith(year) : !!g.finished || completed(g.status),
    ).length,
    count: considered.length,
    sessions: games.flatMap((g) => g.sessions).filter((s) => !year || s.date.startsWith(year)).length,
  }
}
function assert(
  condition: unknown,
  message = 'Invalid file. Check the fields and try again.',
): asserts condition {
  if (!condition) throw Error(message)
}
const str = (v: unknown, limit = 500) => typeof v === 'string' && v.length <= limit
const num = (v: unknown, max = 1e9) => typeof v === 'number' && v >= 0 && v <= max && Number.isFinite(v)
function dateOK(d: unknown) {
  if (typeof d !== 'string' || !/^\d{4}-\d\d-\d\d$/.test(d)) return false
  const parsed = new Date(d)
  return Number.isFinite(parsed.valueOf()) && parsed.toISOString().slice(0, 10) === d
}
const baseOK = (g: Game | Milestone) =>
  str(g.title) &&
  g.title.trim() &&
  str(g.platform) &&
  statuses.includes(g.status) &&
  num(g.rating, 5) &&
  Number.isInteger(g.rating) &&
  str(g.review, 10000) &&
  typeof g.spoiler === 'boolean'
const strings = (l: unknown): l is string[] =>
  Array.isArray(l) && l.every((s) => str(s, 300) && s.trim()) && new Set(l).size === l.length
export function validate(data: Library): Library {
  assert(
    data &&
      str(data.name) &&
      data.name.trim() &&
      Array.isArray(data.games) &&
      strings(data.lists) &&
      typeof data.autoSync === 'boolean' &&
      Array.isArray(data.feed),
    'Expected a Shelfshift backup.',
  )
  for (const g of data.games) {
    assert(
      g &&
        baseOK(g) &&
        str(g.id) &&
        g.id &&
        str(g.platform) &&
        str(g.store) &&
        str(g.genre) &&
        str(g.mood) &&
        num(g.offset) &&
        num(g.estimate) &&
        dateOK(g.added) &&
        (!g.finished || dateOK(g.finished)) &&
        str(g.finished) &&
        strings(g.lists) &&
        g.lists.every((l) => data.lists.includes(l)),
    )
    assert(
      [g.next, g.owned].every((b) => typeof b === 'boolean') &&
        (g.demo === undefined || typeof g.demo === 'boolean') &&
        (g.inventory === undefined || str(g.inventory, 3000)) &&
        (g.steamId === undefined || (/^\d+$/.test(g.steamId) && str(g.steamId))),
    )
    assert(
      g.boxes === undefined ||
        (Array.isArray(g.boxes) &&
          g.boxes.every(
            (b) =>
              b &&
              str(b.id) &&
              b.id.trim() &&
              str(b.title) &&
              b.title.trim() &&
              str(b.platform) &&
              str(b.edition) &&
              str(b.language),
          )),
      'A physical case needs an ID, title, platform, edition and language as text.',
    )
    assert(
      str(g.cover, 800000) &&
        (!g.cover ||
          /^art:([0-9]|1[01])$/.test(g.cover) ||
          /^data:image\/jpeg;base64,[a-z0-9+/=]+$/i.test(g.cover)),
    )
    assert(
      Array.isArray(g.sessions) &&
        g.sessions.every(
          (s) =>
            s &&
            str(s.id) &&
            s.id &&
            dateOK(s.date) &&
            num(s.minutes, 1440) &&
            str(s.note, 10000) &&
            typeof s.spoiler === 'boolean',
        ) &&
        new Set(g.sessions.map((s) => s.id)).size === g.sessions.length,
    )
  }
  assert(new Set(data.games.map((g) => g.id)).size === data.games.length)
  for (const m of data.feed) readCard(m)
  return data
}
export function readCard(m: Milestone): Milestone {
  assert(
    m && baseOK(m) && str(m.player) && m.player.trim() && dateOK(m.date),
    'Choose a Shelfshift milestone file.',
  )
  const { player, title, date, rating, review, spoiler, platform, status } = m
  return { player, title, date, rating, review, spoiler, platform, status }
}
export function fromCSV(text: string) {
  const { data, errors } = Papa.parse<Record<string, string>>(text, {
    header: true,
    skipEmptyLines: 'greedy',
    transformHeader: (s) => clean(s),
  })
  assert(
    errors.every((e) => e.code === 'UndetectableDelimiter') && data.length,
    'Check the CSV header and column count.',
  )
  return data.map((r, i) => {
    const title = (r.title || r.name || '').trim()
    const platform = r.platform?.trim() || 'PC',
      store = r.store?.trim() || 'Other'
    const status = statuses.find((s) => clean(s) === clean(r.status || 'Backlog'))
    const offset = Math.round(Number(r.hours || 0) * 60),
      estimate = Number(r.estimate || 0),
      rating = Number(r.rating || 0)
    const genre = r.genre?.trim() || 'Other',
      mood = r.mood?.trim() || ''
    const owned = clean(r.owned || '')
    const inventory = r.inventory?.trim() || ''
    assert(
      title &&
        [title, platform, store, genre, mood].every((x) => str(x, 160)) &&
        str(inventory, 3000) &&
        status &&
        num(offset) &&
        num(estimate) &&
        num(rating, 5) &&
        Number.isInteger(rating) &&
        ['', 'true', 'false', 'yes', 'no', '0', '1'].includes(owned),
      'Invalid CSV entry ' + (i + 1) + '. Check title, status, owned, hours, estimate and rating.',
    )
    return {
      ...blank(),
      status,
      title,
      platform,
      store,
      genre,
      mood,
      inventory,
      offset,
      estimate,
      rating,
      owned: owned ? !['false', 'no', '0'].includes(owned) : status !== 'Wishlist',
      finished: completed(status) ? today() : '',
    }
  })
}
export function fromTitles(text: string, platform: string, store: string): Game[] {
  const titles = text
    .split(/\r?\n/)
    .map((s) => s.trim())
    .filter(Boolean)
  assert(
    titles.length && titles.every((t) => str(t, 300)),
    'Use one game title per line, up to 300 characters per title.',
  )
  return titles.map((title) => ({ ...blank(), title, platform, store, genre: 'Other', mood: '' }))
}
export function fromSteam(response: unknown): Game[] {
  const rows = (response as { response?: { games?: unknown[] } })?.response?.games
  assert(Array.isArray(rows) && rows.length, 'Expected Steam GetOwnedGames JSON with game details.')
  return rows.map((r) => {
    const game = r as { appid: number; name: string; playtime_forever?: number }
    assert(
      game &&
        str(game.name, 300) &&
        game.name.trim() &&
        num(game.appid) &&
        Number.isInteger(game.appid) &&
        num(game.playtime_forever ?? 0),
      'Steam data must include game names and IDs.',
    )
    return {
      ...blank(),
      title: game.name.trim(),
      store: 'Steam',
      steamId: String(game.appid),
      genre: 'Other',
      mood: '',
      offset: game.playtime_forever || 0,
    }
  })
}
// Repeat syncs preserve local edits and avoid counting the same playtime twice.
export function merge(games: Game[], incoming: Game[]) {
  const key = (g: Game) => JSON.stringify([g.title, g.platform, g.store].map(clean))
  const byKey = new Map(games.map((g) => [key(g), g]))
  const bySteam = new Map(games.filter((g) => g.steamId).map((g) => [g.steamId!, g]))
  const result = new Map(games.map((g) => [g.id, g]))
  let added = 0,
    updated = 0
  for (const g of incoming) {
    const old = (g.steamId ? bySteam.get(g.steamId) : undefined) || byKey.get(key(g))
    let entry = g
    if (old) {
      if (!g.steamId || (old.steamId && g.steamId !== old.steamId)) continue
      entry = {
        ...old,
        steamId: g.steamId,
        offset: old.offset + Math.max(0, g.offset - total(old)),
        demo: false,
      }
      if (old.offset !== entry.offset || old.steamId !== entry.steamId) updated++
    } else added++
    result.set(entry.id, entry)
    byKey.set(key(entry), entry)
    if (entry.steamId) bySteam.set(entry.steamId, entry)
  }
  return { games: [...result.values()], added, updated }
}
