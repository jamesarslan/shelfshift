import Papa from 'papaparse'
import { blank, clean, unique, validate, type Game, type PhysicalBox } from './library'
import { cases } from './boxes'

type Row = Record<string, string>

function table(text: string) {
  const csv = Papa.parse<Row>(text, {
    header: true,
    skipEmptyLines: 'greedy',
    transformHeader: clean,
  })
  if (!csv.data.length || csv.errors.length || Object.keys(csv.meta.renamedHeaders || {}).length)
    throw Error('Check both CSV headers and column counts.')
  return csv.data
}

function key(row: Row) {
  const value = row.id?.trim()
  if (!value || value.length > 150 || value.includes('|'))
    throw Error('Each row needs a unique ID without pipes.')
  return value
}

function platform(value: string) {
  const name = value?.trim()
  if (!name) throw Error('A platform is missing.')
  if (/^PC \(Steam\)$/i.test(name)) return 'PC'
  if (/^Xbox \(.*(unconfirmed|unspecified)/i.test(name)) return 'Xbox (unspecified)'
  return name
}

/** Parse two related tables entirely on the client. Never import payment,
 * account or retailer references into public-facing review fields. */
export function fromCatalog(first: string, second: string) {
  const tables = [table(first), table(second)]
  const inventory = tables.find((rows) => 'box title' in rows[0])
  const entries = tables.find((rows) => 'game / content' in rows[0] && 'source ids' in rows[0])
  if (!entries || !inventory || entries === inventory)
    throw Error('Choose a game catalog and a separate physical box inventory together.')
  const lookup = new Map<string, PhysicalBox[]>()
  const ids = new Set<string>()
  let copies = 0
  for (const row of inventory) {
    const id = key(row)
    const title = row['box title'].trim()
    const quantity = Number(row.quantity?.trim() || 1)
    if (!title || !Number.isInteger(quantity) || quantity < 1 || quantity > 100 || lookup.has(id))
      throw Error('Check the box title, unique ID and quantity (1–100) for ' + id + '.')
    const marked = row['photographed platform']?.trim()
    const system = platform(
      clean(row['review needed'] || '') === 'yes' && marked ? marked : row.platform,
    )
    const boxes: PhysicalBox[] = []
    for (let i = 0; i < quantity; i++) {
      const copy = quantity === 1 ? id : id + '-' + (i + 1)
      if (ids.has(copy)) throw Error('Two copies have the same ID. Check ' + copy + '.')
      ids.add(copy)
      boxes.push({
        id: copy,
        title,
        platform: system,
        edition: row['edition / packaging']?.trim() || '',
        language: row['visible spine language']?.trim() || '',
      })
    }
    copies += quantity
    lookup.set(id, boxes)
  }
  const unused = new Set(lookup.keys())
  const games: Game[] = entries.map((row) => {
    const id = key(row)
    const links = unique(row['source ids'].split('|').map((v) => v.trim()))
    const boxes = links.flatMap((link) => {
      unused.delete(link)
      return lookup.get(link) || []
    })
    const rawTitle = row['game / content'].trim()
    if (!rawTitle) throw Error('A game title is missing for ' + id + '.')
    const format = clean(row.format || '')
    if (format.includes('physical') && !boxes.length)
      throw Error('No matching physical case for ' + id + '. Check Source IDs.')
    const system = boxes[0]?.platform || platform(row.platform)
    const origin = row['original platform']?.trim()
    const title = origin ? rawTitle + ' (' + origin + ')' : rawTitle
    const accountOnly = format === 'account listed' && !boxes.length
    const store = boxes.length
      ? 'Physical'
      : /steam/i.test(row.platform) || clean(row['store / account'] || '') === 'steam'
        ? 'Steam'
        : row['platform family']?.trim() || 'Other'
    const review = clean(row['review needed'] || '') === 'yes'
    const notes = [
      row['edition / version'],
      row['included in'] && 'Included in ' + row['included in'],
      row['acquisition dates'] && 'Acquired ' + row['acquisition dates'],
      review && 'Check edition and platform · ' + row.platform,
      accountOnly && 'Account listing only. Ownership unverified.',
      ...boxes.map((b) => [b.id, b.title, b.language, b.edition].filter(Boolean).join(' · ')),
    ]
      .filter(Boolean)
      .join('\n')
    return {
      ...blank(),
      id,
      title,
      platform: system,
      store,
      status: 'Unsorted',
      genre: row.genre || 'Other',
      mood: row.mood || '',
      owned: !accountOnly,
      inventory: notes,
      boxes,
      lists: [...(review ? ['Check edition'] : []), ...(accountOnly ? ['Account only'] : [])],
    }
  })
  if (unused.size)
    throw Error(unused.size + ' box records have no matching game. Check Source IDs before importing.')
  const lists = unique(games.flatMap((g) => g.lists))
  validate({ name: 'Collection', games, lists, feed: [], autoSync: false })
  return { games, copies }
}

// Catalog IDs are stable across edits and distinct for different editions.
// Skip existing rows so a reimport cannot overwrite a journal or local changes.
export function previewCatalog(existing: Game[], incoming: Game[]) {
  const byId = new Set(existing.map((game) => game.id))
  const additions = incoming.filter((g) => !byId.has(g.id))
  const games = [...additions, ...existing]
  return { games, added: additions.length, boxes: cases(games).length - cases(existing).length }
}
