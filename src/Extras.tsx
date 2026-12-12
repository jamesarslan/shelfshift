import { useState } from 'react'
import { ArrowDownToLine, ArrowUpFromLine, Dice5, RefreshCw, Trash2 } from 'lucide-react'
import {
  fromCSV,
  fromSteam,
  fromTitles,
  hours,
  merge,
  moods,
  platforms,
  pretty,
  readCard,
  recommend,
  stats,
  stores,
  today,
  unique,
  validate,
  type Game,
  type Library,
} from './library'
import { Badge, Cover, download, Empty, Modal, Select, Spoiler, Stars } from './ui'
import { hosted } from './vault'
import { fromCatalog, previewCatalog } from './catalog'

type Inspect = { data: Library; open: (g: Game) => void }
type Close = { close: () => void }
export function Discover({ data, open, close }: Inspect & Close) {
  const [mood, feel] = useState(''),
    [platform, set] = useState(''),
    [time, limit] = useState('')
  const [index, pick] = useState(0)
  const choices = recommend(data.games, mood, platform, Number.parseInt(time) || 0)
  const choice = choices[index % choices.length]
  return (
    <Modal title="Pick for me" close={close}>
      <p>
        Find an owned game to start, replay or finish. Your play queue comes first, then the shortest
        adventures.
      </p>
      <div className="twoCol">
        <label>
          Mood
          <Select
            label="Mood"
            options={unique([...moods, ...data.games.map((g) => g.mood)])}
            value={mood}
            onChange={(v) => {
              feel(v)
              pick(0)
            }}
            placeholder="Any mood"
          />
        </label>
        <label>
          Platform
          <Select
            label="Platform"
            options={unique(data.games.map((g) => g.platform))}
            value={platform}
            onChange={(v) => {
              set(v)
              pick(0)
            }}
            placeholder="All platforms"
          />
        </label>
        <label className="full">
          Time to finish
          <Select
            label="Time to finish"
            options={['1 hour', '3 hours', '6 hours', '12 hours', '24 hours', '50 hours']}
            value={time}
            onChange={(v) => {
              limit(v)
              pick(0)
            }}
            placeholder="Any length"
          />
        </label>
      </div>
      {choice ? (
        <>
          <div className="suggestion panel">
            <Cover g={choice.g} />
            <div>
              <Badge status={choice.g.status} />
              <h3>{choice.g.title}</h3>
              <p>
                {choice.g.platform} · {choice.g.genre}
              </p>
              <p>
                {choice.left ? '~' + hours(choice.left) + ' left' : 'Length unknown'}
                {choice.g.next ? ' · In queue' : ''}
              </p>
            </div>
          </div>
          <div className="actions">
            {choices.length > 1 && (
              <button onClick={() => pick((index + 1) % choices.length)}>
                <Dice5 />
                Next pick
              </button>
            )}
            <button className="primary" onClick={() => open(choice.g)}>
              View game
            </button>
          </div>
        </>
      ) : (
        <p className="panel">
          No match. Try a wider time window or add a story length to games in your backlog.
        </p>
      )}
    </Modal>
  )
}
export function Journal({ data, open }: Inspect) {
  const events = data.games
    .flatMap((g) => g.sessions.map((s) => ({ g, s })))
    .sort((a, b) => b.s.date.localeCompare(a.s.date))
  const [limit, more] = useState(30)
  return events.length ? (
    <section className="journal">
      {events.slice(0, limit).map(({ g, s }) => (
        <article key={g.id + s.id}>
          <button className="poster" onClick={() => open(g)} aria-label={'Open ' + g.title}>
            <Cover g={g} />
          </button>
          <div>
            <button className="subtle" onClick={() => open(g)}>
              {g.title}
            </button>
            <p>
              {pretty(s.date)} · {s.minutes} min · {g.platform}
            </p>
            {s.note && <Spoiler text={s.note} hidden={s.spoiler} />}
          </div>
        </article>
      ))}
      {events.length > limit && <button onClick={() => more(limit + 30)}>More sessions</button>}
    </section>
  ) : (
    <Empty title="Your journal is empty" hint="Open a game and log your first session." />
  )
}
export function Report({ data }: { data: Library }) {
  const current = today().slice(0, 4)
  const [year, set] = useState(current)
  const years = unique([
    current,
    ...data.games.flatMap((g) => [
      g.finished.slice(0, 4),
      ...g.sessions.map((s) => s.date.slice(0, 4)),
    ]),
  ])
    .sort()
    .reverse()
  const s = stats(data.games, year)
  return (
    <section className="report">
      <div className="flex spread wrap">
        <p>
          {year
            ? 'Based on dated sessions and latest completion dates.'
            : 'Includes prior hours and Steam playtime. Wishlisted titles are excluded from the completion rate.'}
        </p>
        <Select label="Year" value={year} onChange={set} options={years} placeholder="All time" />
      </div>
      <div className="metrics">
        {[
          ['Time played', hours(s.minutes)],
          ['Logged sessions', s.sessions],
          ['Games finished', s.finished],
          ['Completion rate', s.count ? Math.round((s.finished / s.count) * 100) + '%' : '—'],
        ].map(([label, n]) => (
          <article key={label}>
            {label}
            <strong>{n}</strong>
          </article>
        ))}
      </div>
      <small>
        {year
          ? 'Completion rate covers titles with sessions or a recorded finish this year. Undated prior hours appear in All time.'
          : 'Completion rate covers the collection excluding Wishlist.'}
      </small>
      <div className="twoCol">
        {(['genre', 'platform'] as const).map((key) => (
          <section key={key} className="panel">
            <h3>Time by {key}</h3>
            {s[key].length ? (
              s[key].map(([name, n]) => (
                <div key={name} className="meter">
                  <div className="flex spread">
                    <strong>{name}</strong>
                    <span>{hours(n)}</span>
                  </div>
                  <progress aria-label={name} max={s.minutes} value={n} />
                </div>
              ))
            ) : (
              <p>No hours to show yet.</p>
            )}
          </section>
        ))}
      </div>
    </section>
  )
}

async function readFile(file: File) {
  if (file.size > 15 * 1024 * 1024) throw Error('Choose a file smaller than 15 MB.')
  return file.text()
}
export function Friends({ data, update }: { data: Library; update: (d: Library) => void }) {
  const [message, set] = useState('')
  return (
    <>
      <p>
        Exchange milestones with friends. Open a game and choose Share to download yours. This feed is
        private and updates when you import a file.
      </p>
      <label className="button file">
        <ArrowUpFromLine />
        Import milestone
        <input
          type="file"
          accept=".json"
          onChange={async (e) => {
            const file = e.target.files?.[0]
            e.target.value = ''
            if (!file) return
            try {
              const card = readCard(JSON.parse(await readFile(file)))
              if (data.feed.some((x) => JSON.stringify(x) === JSON.stringify(card)))
                throw Error('This milestone is already here.')
              update({ ...data, feed: [card, ...data.feed] })
              set('')
            } catch (err) {
              set(err instanceof Error ? err.message : 'Could not import milestone.')
            }
          }}
        />
      </label>
      {message && <p role="alert">{message}</p>}
      {data.feed.length === 0 && (
        <Empty title="No milestones yet" hint="Import a friend’s milestone to add it here." />
      )}
      {data.feed.map((m, i) => (
        <div className="panel" key={JSON.stringify(m)}>
          <div className="flex spread">
            <span>
              {m.player} · {pretty(m.date)}
            </span>
            <button
              aria-label="Remove milestone"
              className="icon"
              onClick={() => update({ ...data, feed: data.feed.filter((_, idx) => idx !== i) })}
            >
              <Trash2 />
            </button>
          </div>
          <h3>{m.title}</h3>
          <div className="flex wrap">
            <Badge status={m.status} />
            {m.platform}
            {!!m.rating && <Stars value={m.rating} />}
          </div>
          {m.review && <Spoiler text={m.review} hidden={m.spoiler} />}
        </div>
      ))}
    </>
  )
}

export async function fetchSteam() {
  const r = await fetch('./api/steam', {
    headers: { 'X-Vault-App': 'shelfshift' },
    cache: 'no-store',
    signal: AbortSignal.timeout(25000),
  })
  if (!r.ok)
    throw Error(
      r.status === 503
        ? 'Configure STEAM_ID and STEAM_API_KEY on your server first.'
        : 'Steam sync failed. Check your server settings and Steam game visibility.',
    )
  return fromSteam(await r.json())
}
type Proposal =
  | { kind: 'merge'; games: Game[] }
  | { kind: 'restore'; data: Library }
  | { kind: 'clear' }
  | { kind: 'catalog'; games: Game[]; copies: number }
export function DataTools({
  data,
  update,
  close,
  sync,
  syncing,
}: {
  data: Library
  update: (d: Library) => void
  sync: () => Promise<string>
  syncing: boolean
} & Close) {
  const [name, setName] = useState(data.name)
  const [lines, setLines] = useState('')
  const [platform, setPlatform] = useState('PC')
  const [store, setStore] = useState('Other')
  const [proposal, propose] = useState<Proposal | null>(null)
  const [message, set] = useState('')
  const [waiting, busy] = useState(false)
  const [error, warn] = useState('')
  const preview = proposal?.kind === 'merge' ? merge(data.games, proposal.games) : null
  const catalog = proposal?.kind === 'catalog' ? previewCatalog(data.games, proposal.games) : null
  const demo = data.games.filter((g) => g.demo).length
  async function inspect(files: File[]) {
    busy(true)
    propose(null)
    set('')
    warn('')
    try {
      if (files.length === 2 && files.every((file) => /\.csv$/i.test(file.name))) {
        const [left, right] = await Promise.all(files.map(readFile))
        propose({ kind: 'catalog', ...fromCatalog(left, right) })
        return
      }
      if (files.length !== 1) throw Error('Choose a single file or a pair of linked CSV files.')
      const file = files[0]
      const text = await readFile(file)
      if (/\.csv$/i.test(file.name)) propose({ kind: 'merge', games: fromCSV(text) })
      else {
        const contents = JSON.parse(text)
        if (contents?.response) propose({ kind: 'merge', games: fromSteam(contents) })
        else propose({ kind: 'restore', data: validate(contents) })
      }
    } catch (err) {
      warn(err instanceof Error ? err.message : 'Unable to import.')
    } finally {
      busy(false)
    }
  }
  return (
    <Modal title="Library settings" close={close}>
      <p>
        {hosted
          ? 'This collection lives on your Rust server.'
          : 'This demo saves only in this browser. Export a backup before clearing site data.'}
      </p>
      {proposal ? (
        <section className="panel">
          <h3>
            {proposal.kind === 'catalog'
              ? 'Import catalog and cases'
              : proposal.kind === 'merge'
                ? 'Import games'
                : proposal.kind === 'clear'
                  ? 'Remove sample games?'
                  : 'Replace library?'}
          </h3>
          <p>
            {proposal.kind === 'catalog'
              ? `Found ${proposal.games.length} games and ${proposal.copies} physical copies. This adds ${catalog!.added} games and ${catalog!.boxes} cases. Existing game IDs keep their current details and play history.`
              : proposal.kind === 'merge'
                ? preview!.added +
                  ' new games, ' +
                  preview!.updated +
                  ' Steam updates. Matching CSV rows are skipped.'
                : proposal.kind === 'clear'
                  ? 'Remove ' +
                    demo +
                    ' sample games, including edits and session logs on these games. Your own games stay.'
                  : 'This backup has ' +
                    proposal.data.games.length +
                    ' games. Restoring replaces your entire collection, profile and feed.'}
          </p>
          <div className="actions">
            <button onClick={() => propose(null)}>Cancel</button>
            <button
              className="primary"
              onClick={() => {
                update(
                  proposal.kind === 'catalog'
                    ? {
                        ...data,
                        games: catalog!.games,
                        lists: unique([...data.lists, ...catalog!.games.flatMap((g) => g.lists)]),
                      }
                    : proposal.kind === 'merge'
                      ? {
                          ...data,
                          games: [
                            ...preview!.games.slice(data.games.length),
                            ...preview!.games.slice(0, data.games.length),
                          ],
                        }
                      : proposal.kind === 'restore'
                        ? { ...proposal.data, autoSync: false }
                        : { ...data, games: data.games.filter((g) => !g.demo) },
                )
                close()
              }}
            >
              Confirm
            </button>
          </div>
        </section>
      ) : (
        <>
          <section>
            <h3>Transfer data</h3>
            <p>Import a CSV, Steam GetOwnedGames JSON with game names, or a full Shelfshift backup.</p>
            <div className="flex wrap">
              <label className="button primary file">
                <ArrowUpFromLine />
                {waiting ? 'Reading…' : 'Import file'}
                <input
                  type="file"
                  accept=".csv,.json"
                  multiple
                  disabled={waiting || syncing}
                  onChange={(e) => {
                    const files = Array.from(e.target.files || [])
                    e.target.value = ''
                    if (files.length) void inspect(files)
                  }}
                />
              </label>
              <button onClick={() => download('shelfshift-' + today(), data)}>
                <ArrowDownToLine />
                Export backup
              </button>
            </div>
            <details>
              <summary>Paste game titles</summary>
              <form
                onSubmit={(e) => {
                  e.preventDefault()
                  try {
                    propose({ kind: 'merge', games: fromTitles(lines, platform, store) })
                    warn('')
                  } catch (err) {
                    warn(err instanceof Error ? err.message : 'Check your game list.')
                  }
                }}
              >
                <label>
                  One title per line
                  <textarea
                    required
                    rows={5}
                    value={lines}
                    onChange={(e) => setLines(e.target.value)}
                  />
                </label>
                <div className="twoCol">
                  <label>
                    Platform
                    <Select
                      label="Platform"
                      value={platform}
                      options={unique([...platforms, ...data.games.map((g) => g.platform)])}
                      onChange={setPlatform}
                    />
                  </label>
                  <label>
                    Store or format
                    <Select
                      label="Store"
                      value={store}
                      options={unique([...stores, ...data.games.map((g) => g.store)])}
                      onChange={setStore}
                    />
                  </label>
                </div>
                <button disabled={waiting || syncing}>Preview import</button>
              </form>
            </details>
            <details>
              <summary>CSV format</summary>
              <p>
                For a linked catalog, select both CSVs together. Games need ID, Game / content, Platform
                and Source IDs. Cases need ID, Box title, Platform and Quantity. Separate multiple
                source IDs with a pipe (|).
              </p>
              <p>Only title is required. Hours and estimate are in hours. Ratings run from 0 to 5.</p>
              <code>
                title,platform,store,status,owned,genre,mood,hours,estimate,rating
                <br />
                Orbit,PC,GOG,Playing,yes,Puzzle,Chill,2,6,4
              </code>
            </details>
            {error && <p role="alert">{error}</p>}
          </section>
          {hosted && (
            <section>
              <h3>Steam sync</h3>
              <p>
                Import owned games and playtime from the server’s configured Steam account. Local edits
                and sessions stay intact.
              </p>
              <div className="flex wrap">
                <button
                  disabled={syncing}
                  onClick={async () => {
                    set(await sync())
                  }}
                >
                  <RefreshCw />
                  {syncing ? 'Syncing…' : 'Sync now'}
                </button>
                <label className="check">
                  <input
                    type="checkbox"
                    checked={data.autoSync}
                    onChange={(e) => update({ ...data, autoSync: e.target.checked })}
                  />
                  Sync on startup
                </label>
              </div>
              {message && <p role="status">{message}</p>}
            </section>
          )}
          <section>
            <form
              className="flex alignEnd"
              onSubmit={(e) => {
                e.preventDefault()
                if (name.trim()) {
                  update({ ...data, name: name.trim() })
                  setName(name.trim())
                }
              }}
            >
              <label>
                Display name
                <input value={name} required maxLength={60} onChange={(e) => setName(e.target.value)} />
              </label>
              <button disabled={!name.trim() || name.trim() === data.name}>Save name</button>
            </form>
          </section>
          {!!demo && (
            <button className="danger" disabled={syncing} onClick={() => propose({ kind: 'clear' })}>
              <Trash2 />
              Remove sample games ({demo})
            </button>
          )}
        </>
      )}
    </Modal>
  )
}
