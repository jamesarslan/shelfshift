import { clean, type PhysicalBox, type Game } from './library'
import { artKey } from './artwork'
export type CaseGroup = {
  key: string
  box: PhysicalBox
  games: Game[]
  implicit: boolean
  display: Game & { caseArtKey?: string }
}
export const gameCount = (count: number) => count + ' ' + (count === 1 ? 'game' : 'games')

// A missing boxes field permits automatic single cases. An explicit [] marks
// an unboxed game, even when it is on physical media.
export function cases(games: Game[]): CaseGroup[] {
  const groups = new Map<string, CaseGroup>()
  for (const game of games) {
    const implicit = game.boxes === undefined && clean(game.store) === 'physical'
    const records = implicit
      ? [{ id: '', title: game.title, platform: game.platform, edition: '', language: '' }]
      : game.boxes || []
    const seen = new Set<string>()
    for (const box of records) {
      const key = implicit ? 'game:' + game.id : 'case:' + box.id
      if (seen.has(key)) continue
      seen.add(key)
      const group = groups.get(key)
      if (group) group.games.push(game)
      else
        groups.set(key, {
          key,
          box,
          games: [game],
          implicit,
          display: {
            ...game,
            id: key,
            title: box.title,
            platform: box.platform,
            caseArtKey: implicit ? artKey(game) : key,
            steamId: undefined,
          },
        })
    }
  }
  for (const group of groups.values()) {
    const exact = group.games.find((g) => clean(g.title) === clean(group.box.title))
    group.display.cover = exact?.cover || (group.games.length === 1 ? group.games[0].cover : '')
    group.display.genre = gameCount(group.games.length)
  }
  return [...groups.values()]
}

// Replace only the selected case membership. Other packages for the same
// game stay intact, and no play data changes when a case is removed.
export function changeCase(
  games: Game[],
  old: CaseGroup | null,
  box: PhysicalBox,
  selected: Set<string>,
): Game[] {
  return games.map((g) => {
    const hadBox =
      old && (old.implicit ? g.id === old.games[0].id : g.boxes?.some((b) => b.id === old.box.id))
    if (!hadBox && !selected.has(g.id)) return g
    const boxes = hadBox ? g.boxes?.filter((b) => b.id !== old!.box.id) || [] : [...(g.boxes || [])]
    if (selected.has(g.id)) boxes.push(box)
    return { ...g, boxes }
  })
}
