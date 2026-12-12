import { lazy, Suspense, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { createRoot } from 'react-dom/client'
import {
  ArrowDownUp,
  ArrowUpFromLine,
  BookOpen,
  Bookmark,
  BookmarkCheck,
  Box,
  ChartNoAxesColumn,
  ChevronDown,
  Clock3,
  Dice5,
  Folder,
  LayoutGrid,
  LibraryBig,
  List,
  Menu,
  Package,
  Pencil,
  Plus,
  Search,
  Settings2,
  SlidersHorizontal,
  Trash2,
  Users,
  X,
} from 'lucide-react'
import {
  clean,
  demo,
  hours,
  merge,
  reorder,
  statuses,
  total,
  unique,
  validate,
  type Game,
  type Library,
} from './library'
import { Badge, Cover, download, Empty, Modal, Platform, Select, tint } from './ui'
import { Details, GameForm } from './Game'
import { DataTools, Discover, fetchSteam, Friends, Journal, Report } from './Extras'
import { cases } from './boxes'
import { CaseBrowser } from './Cases'
import { ArtworkToggle } from './ArtControls'
import { hosted, loadState, saveState } from './vault'
import '@fontsource-variable/manrope'
import '@fontsource-variable/space-grotesk'
import './style.css'

const Showroom = lazy(() => import('./Showroom'))
const navigation = [
  ['My library', LibraryBig],
  ['Physical cases', Package],
  ['Play next', Bookmark],
  ['Journal', BookOpen],
  ['Year in review', ChartNoAxesColumn],
  ['Friends', Users],
] as const
const viewModes = [
  ['Grid', LayoutGrid],
  ['List', List],
  ['Showroom', Box],
] as const
const sortOrders = [
  'Shelf order',
  'Title A–Z',
  'Most played',
  'Highest rated',
  'Last session',
  'Newest first',
  'Shortest story',
]
const defaultFilters = {
  status: '',
  platform: '',
  genre: '',
  store: '',
  owned: '',
  query: '',
  sort: sortOrders[0],
}
type Page = (typeof navigation)[number][0]
type Mode = (typeof viewModes)[number][0]
type Dialog = 'details' | 'game' | 'shelf' | 'settings' | 'discover' | null

function ShelfForm({
  data,
  save,
  old,
  close,
}: {
  data: Library
  save: (next: Library, name: string) => void
  old: string
  close: () => void
}) {
  const [name, set] = useState(old)
  const [selected, select] = useState(data.games.filter((g) => g.lists.includes(old)).map((g) => g.id))
  const [query, search] = useState('')
  const [confirm, ask] = useState(false)
  const conflict = data.lists.some((l) => l !== old && clean(l) === clean(name))
  const matching = data.games.filter((g) => clean(g.title).includes(clean(query)))
  function submit(n: string) {
    const games = data.games.map((g) => {
      const lists = g.lists.filter((l) => l !== old)
      return { ...g, lists: n && selected.includes(g.id) ? [...lists, n] : lists }
    })
    const lists = old ? data.lists.map((l) => (l === old ? n : l)).filter(Boolean) : [...data.lists, n]
    save({ ...data, lists, games }, n)
  }
  return (
    <Modal title={old ? 'Manage shelf' : 'New shelf'} close={close}>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          if (!conflict && name.trim()) submit(name.trim())
        }}
      >
        <label>
          Shelf name
          <input required autoFocus maxLength={70} value={name} onChange={(e) => set(e.target.value)} />
        </label>
        {conflict && <p role="alert">That shelf already exists.</p>}
        <p>Choose games · {selected.length} selected</p>
        <input
          type="search"
          aria-label="Filter shelf games"
          placeholder="Find a game"
          value={query}
          onChange={(e) => search(e.target.value)}
        />
        <div className="checkList">
          {matching.map((g) => (
            <label key={g.id} className="check">
              <input
                type="checkbox"
                checked={selected.includes(g.id)}
                onChange={(e) =>
                  select(e.target.checked ? [...selected, g.id] : selected.filter((id) => id !== g.id))
                }
              />
              {g.title}
              <small>{g.platform}</small>
            </label>
          ))}
          {!matching.length && <p>No matching games.</p>}
        </div>
        <div className="actions">
          {old && (
            <button type="button" className="danger" onClick={() => (confirm ? submit('') : ask(true))}>
              <Trash2 />
              {confirm ? 'Confirm removal' : 'Remove shelf'}
            </button>
          )}
          <button disabled={conflict || !name.trim()} className="primary">
            Save shelf
          </button>
        </div>
      </form>
    </Modal>
  )
}

function App({ initial }: { initial: Library }) {
  const [data, setData] = useState(initial)
  const [page, setPage] = useState<Page>(
    location.hash === '#cases-spines' ? 'Physical cases' : 'My library',
  )
  const [mode, setMode] = useState<Mode>(
    ['#spines', '#cases-spines'].includes(location.hash) ? 'Showroom' : 'Grid',
  )
  const [shelf, setShelf] = useState('')
  const [editing, setEditing] = useState('')
  const [selected, pick] = useState('')
  const [dialog, show] = useState<Dialog>(null)
  const [filters, setFilters] = useState(defaultFilters)
  const [advanced, expand] = useState(false)
  const [drawer, menu] = useState(false)
  const [message, tell] = useState('')
  const [syncing, busy] = useState(false)
  const [limit, more] = useState(60)
  const [over, setOver] = useState('')
  const dragging = useRef('')
  const search = useRef<HTMLInputElement>(null)
  const active = data.games.find((g) => g.id === selected)
  const physical = page === 'Physical cases'
  const groups = useMemo(() => cases(data.games), [data.games])
  const platformOptions = useMemo(
    () =>
      unique(physical ? groups.map((c) => c.box.platform) : data.games.map((g) => g.platform)).sort(),
    [data.games, groups, physical],
  )
  const browse = page === 'My library' || page === 'Play next'
  const title = physical ? page : shelf || filters.platform || page
  const filter = (patch: Partial<typeof filters>) => {
    setFilters((f) => ({ ...f, ...patch }))
    more(60)
  }
  const extra = !!(filters.genre || filters.store || filters.owned)
  const filtered = useMemo(() => {
    const { status, platform, query, owned, store, genre, sort } = filters
    const terms = clean(query).split(/\s+/)
    const result = data.games.filter(
      (g) =>
        (page !== 'Play next' || g.next) &&
        (!shelf || g.lists.includes(shelf)) &&
        (!status || g.status === status) &&
        (!platform || g.platform === platform) &&
        (!owned || (owned === 'Owned') === g.owned) &&
        (!store || g.store === store) &&
        (!genre || g.genre === genre) &&
        (!query ||
          terms.every((t) =>
            clean(
              [g.title, g.platform, g.store, g.genre, g.mood, g.inventory, ...g.lists].join(' '),
            ).includes(t),
          )),
    )
    const last = (g: Game) => g.sessions.reduce((d, s) => (s.date > d ? s.date : d), '')
    switch (sort) {
      case 'Title A–Z':
        result.sort((a, b) => a.title.localeCompare(b.title))
        break
      case 'Most played':
        result.sort((a, b) => total(b) - total(a))
        break
      case 'Highest rated':
        result.sort((a, b) => b.rating - a.rating)
        break
      case 'Last session':
        result.sort((a, b) => last(b).localeCompare(last(a)))
        break
      case 'Newest first':
        result.sort((a, b) => b.added.localeCompare(a.added))
        break
      case 'Shortest story':
        result.sort((a, b) => (a.estimate || Infinity) - (b.estimate || Infinity))
        break
    }
    return result
  }, [filters, data.games, page, shelf])
  const update = (d: Library) => setData(d)
  const move = (source: string, target: string) => {
    const games = reorder(data.games, source, target)
    if (games === data.games) return
    update({ ...data, games })
    tell('Shelf order updated')
  }
  const save = (game: Game) => {
    const exists = data.games.some((g) => g.id === game.id)
    update({
      ...data,
      games: exists ? data.games.map((g) => (g.id === game.id ? game : g)) : [game, ...data.games],
    })
  }
  const go = (next: Page = 'My library', list = '', platform = '') => {
    setPage(next)
    setShelf(list)
    setFilters({ ...defaultFilters, platform })
    more(60)
    expand(false)
    menu(false)
    window.scrollTo({ top: 0 })
  }
  const inspect = (g: Game) => {
    pick(g.id)
    show('details')
  }
  const close = () => show(null)
  const sync = async () => {
    busy(true)
    try {
      const games = await fetchSteam()
      setData((d) => ({ ...d, games: merge(d.games, games).games }))
      return 'Checked ' + games.length + ' Steam games.'
    } catch (err) {
      return err instanceof Error ? err.message : 'Could not sync.'
    } finally {
      busy(false)
    }
  }
  useEffect(() => {
    saveState(data)
  }, [data])
  useEffect(() => {
    if (hosted && initial.autoSync) void sync().then(tell)
  }, [])
  useEffect(() => {
    if (!message) return
    const t = setTimeout(() => tell(''), 5500)
    return () => clearTimeout(t)
  }, [message])
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (dialog) return
      if (e.key === 'Escape') menu(false)
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        search.current?.focus()
      }
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [dialog])
  useEffect(() => {
    document.title = title + ' · Shelfshift'
  }, [title])
  function openSettings() {
    menu(false)
    show('settings')
  }
  const shelfNav = (name: string) => {
    setEditing(name)
    menu(false)
    show('shelf')
  }
  const isLibrary = page === 'My library' && !shelf && !filters.platform
  return (
    <>
      {drawer && <button className="scrim" onClick={() => menu(false)} aria-label="Close navigation" />}
      <aside className={'rail' + (drawer ? ' shown' : '')}>
        <div className="wordmark">
          <img src="./logo.svg" alt="" />
          Shelfshift
          <button className="icon mobile" aria-label="Close" onClick={() => menu(false)}>
            <X />
          </button>
        </div>
        <nav>
          {navigation.map(([n, Icon]) => (
            <button
              key={n}
              aria-label={n}
              className={(n === 'My library' ? isLibrary : page === n) ? 'active' : ''}
              onClick={() => go(n)}
            >
              <Icon />
              {n}
              {n === 'Play next' && <small>{data.games.filter((g) => g.next).length}</small>}
              {n === 'Physical cases' && <small>{groups.length}</small>}
            </button>
          ))}
          <h3>Platforms</h3>
          {platformOptions.map((platform) => (
            <button
              key={platform}
              className={filters.platform === platform ? 'active' : ''}
              onClick={() => go(physical ? 'Physical cases' : 'My library', '', platform)}
            >
              <Platform platform={platform} />
              <span>{platform}</span>
              <small>
                {physical
                  ? groups.filter((c) => c.box.platform === platform).length
                  : data.games.filter((g) => g.platform === platform).length}
              </small>
            </button>
          ))}
          {!platformOptions.length && <small>Add a game to see platforms</small>}
          <h3>
            Shelves
            <button aria-label="New shelf" className="icon" onClick={() => shelfNav('')}>
              <Plus />
            </button>
          </h3>
          {data.lists.map((l) => (
            <button key={l} className={shelf === l ? 'active' : ''} onClick={() => go('My library', l)}>
              <Folder />
              <span>{l}</span>
              <small>{data.games.filter((g) => g.lists.includes(l)).length}</small>
            </button>
          ))}
        </nav>
        <button className="profile" onClick={openSettings} aria-label="Library settings">
          <span className="avatar">{data.name.substring(0, 1).toUpperCase()}</span>
          <div>
            <strong>{data.name}</strong>
            <small>{hosted ? 'Self-hosted' : 'Local demo'}</small>
          </div>
          <Settings2 />
        </button>
      </aside>
      <div className="workspace">
        <header>
          <button className="icon mobile" aria-label="Open navigation" onClick={() => menu(true)}>
            <Menu />
          </button>
          <div className="search">
            <Search />
            <input
              ref={search}
              value={filters.query}
              type="search"
              placeholder={physical ? 'Search cases' : 'Search library'}
              aria-label="Search library"
              onChange={(e) => {
                if (!browse && !physical) go()
                filter({ query: e.target.value })
              }}
            />
            {!filters.query && <kbd>Ctrl K</kbd>}
          </div>
          <div className="flex tools">
            <button onClick={() => show('discover')} aria-label="Pick for me">
              <Dice5 />
              <span>Pick for me</span>
            </button>
            <button onClick={openSettings} aria-label="Import games" title="Import and export">
              <ArrowUpFromLine />
              <span>Import</span>
            </button>
            <button
              className="primary"
              onClick={() => {
                pick('')
                show('game')
              }}
              aria-label="Add game"
            >
              <Plus />
              <span>Add game</span>
            </button>
          </div>
        </header>
        <main>
          <div className="headline">
            <div className="flex">
              <h1>{title}</h1>
              {browse && <span className="count">{filtered.length}</span>}
              {shelf && (
                <button className="icon" aria-label="Manage shelf" onClick={() => shelfNav(shelf)}>
                  <Pencil />
                </button>
              )}
            </div>
            {(browse || physical) && (
              <div className="libraryTools">
                <ArtworkToggle />
                <div className="switch">
                  {viewModes.map(([v, Icon]) => (
                    <button
                      key={v}
                      title={v}
                      aria-label={v}
                      aria-pressed={mode === v}
                      onClick={() => setMode(v)}
                    >
                      <Icon />
                      {v === 'Showroom' && <span>3D showroom</span>}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
          {browse && (
            <>
              <div className="toolbar">
                <div className="tabs">
                  {['', ...statuses].map((s) => (
                    <button
                      key={s}
                      aria-pressed={s === filters.status}
                      onClick={() => filter({ status: s })}
                    >
                      {s || 'All games'}
                    </button>
                  ))}
                </div>
                <div className="flex toolbarRight">
                  <button
                    aria-pressed={advanced || extra}
                    onClick={() => expand(!advanced)}
                    aria-label="Filters"
                  >
                    <SlidersHorizontal />
                    <span>Filters</span>
                  </button>
                  <label className="sort" title={'Sort by ' + filters.sort}>
                    <ArrowDownUp />
                    <span>{filters.sort}</span>
                    <ChevronDown />
                    <select
                      aria-label="Sort order"
                      value={filters.sort}
                      onChange={(e) => filter({ sort: e.target.value })}
                    >
                      {sortOrders.map((s) => (
                        <option key={s}>{s}</option>
                      ))}
                    </select>
                  </label>
                </div>
              </div>
              {advanced && (
                <div className="flex wrap filterRow">
                  <Select
                    value={filters.platform}
                    options={platformOptions}
                    label="Platform"
                    placeholder="All platforms"
                    onChange={(platform) => filter({ platform })}
                  />
                  <Select
                    value={filters.genre}
                    options={unique(data.games.map((g) => g.genre)).sort()}
                    label="Genre"
                    placeholder="All genres"
                    onChange={(genre) => filter({ genre })}
                  />
                  <Select
                    value={filters.store}
                    options={unique(data.games.map((g) => g.store)).sort()}
                    label="Store"
                    placeholder="All stores"
                    onChange={(store) => filter({ store })}
                  />
                  <Select
                    value={filters.owned}
                    options={['Owned', 'Not owned']}
                    label="Ownership"
                    placeholder="Any ownership"
                    onChange={(owned) => filter({ owned })}
                  />
                  <button className="subtle" onClick={() => filter(defaultFilters)}>
                    Reset
                  </button>
                </div>
              )}
              {!filtered.length ? (
                <Empty
                  title="No games here"
                  hint={
                    shelf
                      ? 'Manage this shelf to choose games, or change the filters.'
                      : page === 'Play next'
                        ? 'Use the bookmark on any game to put it in your queue.'
                        : 'Try another search, reset filters or add a new game.'
                  }
                >
                  <button onClick={() => go()}>View library</button>
                </Empty>
              ) : mode === 'Showroom' ? (
                <Suspense fallback={<p>Loading showroom…</p>}>
                  <Showroom games={filtered} open={inspect} />
                </Suspense>
              ) : (
                <>
                  <div className={'games ' + mode.toLowerCase()}>
                    {filtered.slice(0, limit).map((g, i) => (
                      <article
                        key={g.id}
                        className={'game' + (over === g.id ? ' drop' : '')}
                        style={{ '--tone': tint(g) } as CSSProperties}
                        onDragOver={(e) => {
                          if (dragging.current) {
                            e.preventDefault()
                            setOver(g.id)
                          }
                        }}
                        onDrop={(e) => {
                          if (dragging.current) {
                            e.preventDefault()
                            move(dragging.current, g.id)
                            setOver('')
                            dragging.current = ''
                          }
                        }}
                      >
                        <button
                          className="gameOpen"
                          aria-label={'Open ' + g.title}
                          onClick={() => inspect(g)}
                          draggable={filters.sort === sortOrders[0]}
                          aria-keyshortcuts="Alt+ArrowLeft Alt+ArrowRight"
                          title={
                            filters.sort === sortOrders[0]
                              ? 'Drag or press Alt + ← / → to reorder'
                              : g.title
                          }
                          onKeyDown={(e) => {
                            if (
                              e.altKey &&
                              filters.sort === sortOrders[0] &&
                              ['ArrowLeft', 'ArrowRight'].includes(e.key)
                            ) {
                              e.preventDefault()
                              const neighbor = filtered[i + (e.key === 'ArrowLeft' ? -1 : 1)]
                              if (neighbor) move(g.id, neighbor.id)
                            }
                          }}
                          onDragStart={(e) => {
                            if (filters.sort !== sortOrders[0]) {
                              e.preventDefault()
                              return
                            }
                            dragging.current = g.id
                            e.dataTransfer.setData('text/plain', g.title)
                            e.dataTransfer.effectAllowed = 'move'
                          }}
                          onDragEnd={() => {
                            dragging.current = ''
                            setOver('')
                          }}
                        >
                          <div className="case">
                            <Cover g={g} />
                            {mode === 'Grid' && (
                              <div className="overlay">
                                <span title={g.platform}>
                                  <Platform platform={g.platform} />
                                </span>
                                {total(g) > 0 && (
                                  <small>
                                    <Clock3 />
                                    {hours(total(g))}
                                  </small>
                                )}
                              </div>
                            )}
                          </div>
                          <div className="caption">
                            <strong>{g.title}</strong>
                            <div className="flex">
                              <Badge status={g.status} />
                              <span className="platform">{g.platform}</span>
                            </div>
                          </div>
                          {mode === 'List' && (
                            <>
                              <span className="genre">{g.genre}</span>
                              <span>{hours(total(g))}</span>
                              <span>{g.rating ? g.rating + ' / 5' : '—'}</span>
                            </>
                          )}
                        </button>
                        <button
                          className="icon pin"
                          title={g.next ? 'Remove from Play next' : 'Play next'}
                          aria-label={'Queue ' + g.title}
                          aria-pressed={g.next}
                          onClick={() => save({ ...g, next: !g.next })}
                        >
                          {g.next ? <BookmarkCheck /> : <Bookmark />}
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
            </>
          )}
          {physical && (
            <CaseBrowser
              data={data.games}
              groups={groups}
              query={filters.query}
              platform={filters.platform}
              filter={(platform) => filter({ platform })}
              mode={mode}
              paused={!!dialog}
              open={inspect}
              update={(games) => update({ ...data, games })}
            />
          )}
          {page === 'Journal' && <Journal data={data} open={inspect} />}
          {page === 'Year in review' && <Report data={data} />}
          {page === 'Friends' && <Friends data={data} update={update} />}
        </main>
      </div>
      {message && (
        <div className="toast" role="status">
          {message}
        </div>
      )}
      {dialog === 'discover' && <Discover data={data} open={inspect} close={close} />}
      {dialog === 'settings' && (
        <DataTools
          data={data}
          sync={sync}
          syncing={syncing}
          update={(d) => {
            update(d)
            if (d.games !== data.games) go()
          }}
          close={close}
        />
      )}
      {dialog === 'details' && active && (
        <Details game={active} name={data.name} edit={() => show('game')} save={save} close={close} />
      )}
      {dialog === 'game' && (
        <GameForm
          game={active}
          data={data}
          remove={() => {
            update({ ...data, games: data.games.filter((g) => g.id !== selected) })
            close()
            tell('Game removed')
          }}
          close={() => show(active ? 'details' : null)}
          save={(game) => {
            save(game)
            if (!active) go()
            inspect(game)
          }}
        />
      )}
      {dialog === 'shelf' && (
        <ShelfForm
          data={data}
          old={editing}
          close={close}
          save={(d, n) => {
            update(d)
            go('My library', n)
            close()
          }}
        />
      )}
    </>
  )
}

async function start() {
  const initial = await loadState(demo())
  const root = createRoot(document.getElementById('root')!)
  try {
    root.render(<App initial={validate(initial)} />)
  } catch {
    root.render(
      <section className="empty">
        <h1>Library format not recognized</h1>
        <p>Your data is unchanged.</p>
        <button onClick={() => download('shelfshift-recovery', initial)}>Download backup</button>
      </section>,
    )
  }
}
void start()
