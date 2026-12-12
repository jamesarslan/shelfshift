import { lazy, Suspense, useState, type CSSProperties } from 'react'
import { ArtworkButton } from './ArtControls'
import { ChevronRight, Package, Pencil, Plus, Trash2 } from 'lucide-react'
import { clean, id, unique, type Game, type PhysicalBox } from './library'
import { Badge, Cover, Empty, Modal, Platform, Select, tint } from './ui'
import { changeCase, gameCount, type CaseGroup } from './boxes'
const Showroom = lazy(() => import('./Showroom'))

function CaseForm({
  games,
  old,
  save,
  close,
}: {
  games: Game[]
  old: CaseGroup | null
  save: (updated: Game[]) => void
  close: () => void
}) {
  const [box, set] = useState<PhysicalBox>(() => ({
    title: old?.box.title || '',
    platform: old?.box.platform || '',
    edition: old?.box.edition || '',
    language: old?.box.language || '',
    id: old?.box.id || id(),
  }))
  const [query, search] = useState('')
  const [chosen, select] = useState(() => new Set(old?.games.map((g) => g.id)))
  const [danger, confirm] = useState(false)
  const matching = games.filter((g) =>
    clean(g.title + ' ' + g.platform + ' ' + (g.inventory || '')).includes(clean(query)),
  )
  return (
    <Modal title={old ? 'Edit case' : 'New physical case'} close={close} wide>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          if (!box.title.trim() || !chosen.size) return
          save(
            changeCase(
              games,
              old,
              { ...box, title: box.title.trim(), platform: box.platform.trim() },
              chosen,
            ),
          )
        }}
      >
        <div className="twoCol">
          <label>
            Case title
            <input
              required
              maxLength={300}
              value={box.title}
              autoFocus
              onChange={(e) => set({ ...box, title: e.target.value })}
            />
          </label>
          <label>
            Case platform
            <input
              list="casePlatforms"
              required
              maxLength={100}
              value={box.platform}
              onChange={(e) => set({ ...box, platform: e.target.value })}
            />
          </label>
          <datalist id="casePlatforms">
            {unique(games.map((g) => g.platform)).map((p) => (
              <option key={p}>{p}</option>
            ))}
          </datalist>
          <label>
            Edition
            <input
              maxLength={150}
              value={box.edition}
              onChange={(e) => set({ ...box, edition: e.target.value })}
            />
          </label>
          <label>
            Language
            <input
              maxLength={150}
              value={box.language}
              onChange={(e) => set({ ...box, language: e.target.value })}
            />
          </label>
        </div>
        <p>Choose contents · {gameCount(chosen.size)} selected</p>
        <input
          type="search"
          aria-label="Find games for case"
          placeholder="Search title, platform or collection notes"
          value={query}
          onChange={(e) => search(e.target.value)}
        />
        <div className="checkList">
          {matching.map((g) => (
            <label key={g.id} className="check">
              <input
                type="checkbox"
                checked={chosen.has(g.id)}
                onChange={(e) => {
                  const next = new Set(chosen)
                  if (e.target.checked) next.add(g.id)
                  else next.delete(g.id)
                  select(next)
                }}
              />
              {g.title}
              <small>{g.platform}</small>
            </label>
          ))}
          {!matching.length && <p>No matching games. Add games to your library first.</p>}
        </div>
        {danger && <p>Removing this case keeps all its games and session history.</p>}
        <div className="actions">
          {old && (
            <button
              type="button"
              className="danger"
              onClick={() => (danger ? save(changeCase(games, old, box, new Set())) : confirm(true))}
            >
              <Trash2 />
              {danger ? 'Confirm removal' : 'Remove case'}
            </button>
          )}
          <button
            className="primary"
            disabled={!chosen.size || !box.title.trim() || !box.platform.trim()}
          >
            Save case
          </button>
        </div>
      </form>
    </Modal>
  )
}

export function CaseBrowser({
  data,
  groups,
  mode,
  query,
  platform,
  filter,
  open,
  update,
  paused,
}: {
  data: Game[]
  groups: CaseGroup[]
  mode: string
  query: string
  platform: string
  filter: (value: string) => void
  open: (game: Game) => void
  update: (games: Game[]) => void
  paused: boolean
}) {
  const [selected, pick] = useState('')
  const [editing, edit] = useState(false)
  const [sort, order] = useState('Shelf order')
  const [limit, more] = useState(60)
  const active = groups.find((g) => g.key === selected)
  const terms = clean(query).split(/\s+/)
  const filtered = groups.filter(({ box, games }) => {
    if (platform && platform !== box.platform) return false
    const text = clean(
      [
        box.title,
        box.platform,
        box.edition,
        box.language,
        ...games.flatMap((g) => [g.title, g.inventory || '']),
      ].join(' '),
    )
    return terms.every((t) => text.includes(t))
  })
  if (sort === 'Title A–Z') filtered.sort((a, b) => a.box.title.localeCompare(b.box.title))
  if (sort === 'Most games') filtered.sort((a, b) => b.games.length - a.games.length)
  const visibleGames = new Set(filtered.flatMap((x) => x.games.map((g) => g.id))).size
  function save(next: Game[]) {
    update(next)
    pick('')
    edit(false)
    if (!casesForPlatform(next, platform)) filter('')
  }
  return (
    <>
      <div className="flex wrap spread">
        <div className="flex wrap">
          <Select
            label="Case platform"
            value={platform}
            onChange={filter}
            options={unique(groups.map((c) => c.box.platform)).sort()}
            placeholder="All platforms"
          />
          <Select
            label="Case order"
            value={sort}
            onChange={order}
            options={['Shelf order', 'Title A–Z', 'Most games']}
          />
        </div>
        <button
          onClick={() => {
            pick('')
            edit(true)
          }}
        >
          <Plus />
          New case
        </button>
      </div>
      <p>
        {filtered.length} {filtered.length === 1 ? 'case' : 'cases'} · {gameCount(visibleGames)}{' '}
        included
      </p>
      {!filtered.length ? (
        <Empty
          title="No cases here"
          hint="Add a game with Physical as its store or create a case from games in your library."
        />
      ) : mode === 'Showroom' ? (
        <Suspense fallback={<p>Loading showroom…</p>}>
          <Showroom games={filtered.map((c) => c.display)} open={(g) => pick(g.id)} physical />
        </Suspense>
      ) : (
        <>
          <div className={'games boxes ' + mode.toLowerCase()}>
            {filtered.slice(0, limit).map(({ display: g, box, games, key }) => (
              <article key={key} className="game" style={{ '--tone': tint(g) } as CSSProperties}>
                <button
                  className="gameOpen"
                  aria-label={'Open case ' + box.title}
                  onClick={() => pick(key)}
                  title={box.title}
                >
                  <div className="case">
                    <Cover g={g} />
                    {mode === 'Grid' && (
                      <div className="overlay">
                        <span>
                          <Platform platform={box.platform} />
                        </span>
                        <small>
                          <Package />
                          {games.length}
                        </small>
                      </div>
                    )}
                  </div>
                  <div className="caption">
                    <strong>{box.title}</strong>
                    <small>{box.platform}</small>
                  </div>
                  {mode === 'List' && (
                    <>
                      <span className="genre">{box.edition}</span>
                      <span>{gameCount(games.length)}</span>
                      <ChevronRight />
                    </>
                  )}
                </button>
              </article>
            ))}
          </div>
          {filtered.length > limit && (
            <button className="load" onClick={() => more(limit + 60)}>
              Show more · {filtered.length - limit} remaining
            </button>
          )}
        </>
      )}
      {!paused && editing && (
        <CaseForm games={data} old={active || null} close={() => edit(false)} save={save} />
      )}
      {!paused && !editing && active && (
        <Modal wide title={active.box.title} close={() => pick('')}>
          <div className="suggestion">
            <Cover g={active.display} />
            <div>
              <div className="flex">
                <Platform platform={active.box.platform} />
                {active.box.platform}
              </div>
              <p>{[active.box.edition, active.box.language].filter(Boolean).join(' · ')}</p>
              <div className="flex wrap">
                <ArtworkButton game={active.display} />
                <button onClick={() => edit(true)}>
                  <Pencil />
                  Edit case
                </button>
              </div>
            </div>
          </div>
          <div className="sectionHead">
            <h3>
              Included games <small>{active.games.length}</small>
            </h3>
          </div>
          {active.games.map((g) => (
            <button key={g.id} className="caseGame" onClick={() => open(g)}>
              <Cover g={g} />
              <div>
                <strong>{g.title}</strong>
                <small>{g.platform}</small>
              </div>
              <Badge status={g.status} />
              <ChevronRight />
            </button>
          ))}
        </Modal>
      )}
    </>
  )
}
function casesForPlatform(games: Game[], platform: string) {
  return games.some((g) => g.platform === platform || g.boxes?.some((b) => b.platform === platform))
}
