import { useEffect, useRef, useState } from 'react'
import {
  ArrowUpFromLine,
  Box,
  Check,
  ChevronDown,
  ExternalLink,
  GalleryHorizontal,
  Image,
  Images,
  Search,
  RotateCcw,
  Trash2,
  Expand,
  Settings2,
} from 'lucide-react'
import { clearSavedArtwork, hasSavedArtwork } from './art-store'
import { type Game } from './library'
import { hosted } from './vault'
import { ArtImage, Cover, Modal, Select } from './ui'
import {
  assignArt,
  enableSavedArt,
  hasArtPreference,
  providers,
  savePreferences,
  searches,
  uploadArtwork,
  useArtwork,
  usePreferences,
} from './art-store'
import {
  searchBody,
  sides,
  sideTitle,
  type Choices,
  type Match,
  type Preferences,
  type Providers,
  type Side,
} from './artwork'
import { paintSpine } from './spine'
import './art.css'

const regions = ['Europe', 'North America', 'Japan', 'Australia', 'World']
const labels = { launchbox: 'LaunchBox', steam: 'Steam', auto: 'Automatic' }
const providerName = (id: string) =>
  Object.hasOwn(labels, id) ? labels[id as keyof typeof labels] : id
const failText = (e: unknown) => (e instanceof Error ? e.message : 'Could not update artwork.')

function useProviders() {
  const [data, set] = useState<Providers>()
  const [error, warn] = useState('')
  useEffect(() => {
    if (!hosted) return
    const controller = new AbortController()
    let timer: number | undefined
    const refresh = async () => {
      try {
        const result = await providers(controller.signal)
        if (controller.signal.aborted) return
        set(result)
        if (result.providers.some((p) => !p.available && /indexing/i.test(p.detail)))
          timer = window.setTimeout(refresh, 10000)
      } catch (e) {
        if (!controller.signal.aborted) warn(failText(e))
      }
    }
    void refresh()
    return () => {
      controller.abort()
      window.clearTimeout(timer)
    }
  }, [])
  return { data, error }
}
function ProviderSelect({
  data,
  value,
  onChange,
}: {
  data?: Providers
  value: string
  onChange: (v: string) => void
}) {
  const options = data?.providers || []
  return (
    <label>
      Database
      <span className="select">
        <select aria-label="Database" value={value} onChange={(e) => onChange(e.target.value)}>
          <option value="auto">Automatic</option>
          {!options.some((p) => p.id === value) && value !== 'auto' && (
            <option value={value}>{providerName(value)}</option>
          )}
          {options.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
        <ChevronDown />
      </span>
    </label>
  )
}
function Settings({ close }: { close: () => void }) {
  const prefs = usePreferences()
  const [confirm, ask] = useState(false)
  const [config, configure] = useState(prefs)
  const { data, error } = useProviders()
  const [warning, warn] = useState('')
  const enable = (auto: boolean) => {
    try {
      savePreferences({ ...config, auto, enabled: true })
      close()
    } catch (e) {
      warn(failText(e))
    }
  }
  const available = data?.providers.some(
    (p) => p.available && (config.provider === 'auto' || config.provider === p.id),
  )
  return (
    <Modal title="Artwork settings" close={close}>
      <p>
        Switch between the original designs and real covers. Open any game or physical case and choose{' '}
        <strong>Artwork</strong> to add a front, spine or full box.
      </p>
      {hosted && (
        <>
          <section className="sourceSettings">
            <h3>Database artwork</h3>
            <p>
              Your server matches visible games locally by title and platform, then fetches images from
              the selected providers. Only exact matches appear automatically. Missing images keep their
              original designs.
            </p>
            <div className="twoCol">
              <ProviderSelect
                data={data}
                value={config.provider}
                onChange={(provider) => configure({ ...config, provider })}
              />
              <label>
                Preferred region
                <Select
                  value={config.region}
                  onChange={(region) => configure({ ...config, region })}
                  label="Preferred region"
                  options={regions}
                  placeholder="Any region"
                />
              </label>
            </div>
            {data?.providers.map((p) => (
              <div key={p.id} className="provider">
                <strong>
                  <i className={p.available ? 'ready' : ''} />
                  {p.name}
                </strong>
                <small>{p.detail}</small>
              </div>
            ))}
            {!data && !error && <p role="status">Checking databases…</p>}
            {error && <p role="alert">{error}</p>}
            {data?.credit && <p className="credit">{data.credit}</p>}
          </section>
        </>
      )}
      <label className="check">
        <input
          type="checkbox"
          checked={config.preferBox}
          onChange={(e) => configure({ ...config, preferBox: e.target.checked })}
        />
        Prefer box images in 2D views
      </label>
      <p className="hint">
        Real artwork preferences and uploads stay in this browser. Library backups exclude them.{' '}
        {hosted
          ? 'Saved art uses your uploads and selected matches without automatic searches.'
          : 'This demo supports your own files. Database search is available on a private server.'}
      </p>
      {warning && <p role="alert">{warning}</p>}
      <div className="actions">
        <button className={hosted && available ? '' : 'primary'} onClick={() => enable(false)}>
          {hosted ? 'Use saved art only' : 'Enable uploaded art'}
        </button>
        {hosted && (
          <button className="primary" disabled={!available} onClick={() => enable(true)}>
            Enable database art
          </button>
        )}
      </div>
      {hasSavedArtwork() && (
        <details className="removeLocal">
          <summary>Manage saved artwork</summary>
          <p>
            Remove uploads and manual choices for every game and case in this browser. Original covers,
            games and logs stay intact.
          </p>
          <button
            className="danger"
            onClick={async () => {
              if (!confirm) return ask(true)
              try {
                await clearSavedArtwork()
                close()
              } catch (e) {
                warn(failText(e))
              }
            }}
          >
            <Trash2 />
            {confirm ? 'Confirm removal' : 'Remove saved artwork'}
          </button>
        </details>
      )}
    </Modal>
  )
}

export function ArtworkToggle() {
  const prefs = usePreferences()
  const [open, show] = useState(false)
  const [error, warn] = useState('')
  return (
    <>
      <div className="artToggle">
        <button
          role="switch"
          aria-label="Real artwork"
          aria-checked={prefs.enabled}
          title={prefs.enabled ? 'Switch to original designs' : 'Show real artwork'}
          onClick={() => {
            try {
              if (!hasArtPreference()) show(true)
              else savePreferences({ ...prefs, enabled: !prefs.enabled })
            } catch (e) {
              warn(failText(e))
            }
          }}
        >
          <Images />
          <span>Real art</span>
          <i />
        </button>
        <button aria-label="Artwork settings" title="Artwork settings" onClick={() => show(true)}>
          <Settings2 />
        </button>
      </div>
      {error && <small role="alert">{error}</small>}
      {open && <Settings close={() => show(false)} />}
    </>
  )
}

function Credit({ match }: { match: Match }) {
  const label = providerName(match.provider)
  return match.source ? (
    <a
      className="artLink"
      href={match.source}
      target="_blank"
      rel="noopener noreferrer"
      referrerPolicy="no-referrer"
    >
      {label}
      <ExternalLink />
    </a>
  ) : (
    <span className="artLink">{label}</span>
  )
}
function OriginalSpine({ game }: { game: Game }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const c = canvas.current?.getContext('2d')
    if (c) paintSpine(c, game, 0)
  }, [game])
  return (
    <canvas aria-label={'Original spine for ' + game.title} width={112} height={768} ref={canvas} />
  )
}

type Controls = { game: Game; side: Side; apply: (patch: Choices) => void }
function FindArt({
  game,
  side,
  apply,
  prefs,
  records,
}: { prefs: Preferences; records?: Providers } & Controls) {
  const [title, rename] = useState(game.title)
  const [platform, setPlatform] = useState(game.platform)
  const [region, setRegion] = useState(prefs.region)
  const [steamId, identify] = useState(game.steamId || '')
  const [provider, select] = useState(
    prefs.provider !== 'auto'
      ? prefs.provider
      : records?.providers.find((p) => p.available && p.id === 'launchbox')?.id || 'auto',
  )
  const [results, set] = useState<Match[]>()
  const [waiting, busy] = useState(false)
  const [error, warn] = useState('')
  const mounted = useRef(true)
  useEffect(
    () => () => {
      mounted.current = false
    },
    [],
  )
  return (
    <section className="artSearch">
      <h3>Find a match</h3>
      <p>
        Search a different edition without changing your library entry. Check the game, region and
        platform before applying a result.
      </p>
      <form
        onSubmit={async (e) => {
          e.preventDefault()
          if (!title.trim()) return
          busy(true)
          warn('')
          set(undefined)
          try {
            const query = searchBody(game, prefs, title, platform, provider, region)
            if (provider === 'steam' && steamId) query.steamId = steamId
            set(await searches.get(query, () => mounted.current, true))
          } catch (e) {
            warn(failText(e))
          } finally {
            busy(false)
          }
        }}
      >
        <div className="flex alignEnd">
          <label>
            Search title
            <input maxLength={300} value={title} onChange={(e) => rename(e.target.value)} required />
          </label>
          <button className="primary" disabled={waiting || !title.trim()}>
            <Search />
            {waiting ? 'Searching…' : 'Search'}
          </button>
        </div>
        <div className="searchSettings">
          <ProviderSelect data={records} value={provider} onChange={select} />
          {provider === 'steam' ? (
            <label>
              Steam app ID
              <input
                inputMode="numeric"
                pattern="[0-9]+"
                maxLength={12}
                value={steamId}
                placeholder="Optional"
                onChange={(e) => identify(e.target.value)}
              />
            </label>
          ) : (
            <label>
              Platform
              <input value={platform} maxLength={100} onChange={(e) => setPlatform(e.target.value)} />
            </label>
          )}
          <label>
            Region
            <Select
              options={regions}
              placeholder="Any region"
              value={region}
              label="Search region"
              onChange={setRegion}
            />
          </label>
        </div>
      </form>
      {error && <p role="alert">{error}</p>}
      {results?.length === 0 && (
        <p role="status">
          No matches found. Try a shorter title with LaunchBox or upload your own image.
        </p>
      )}
      {!!results?.length && (
        <div className="artMatches">
          {results.map((m, i) => {
            const thumb = m[side] || m.front || m.box || m.spine!
            const batch = Object.fromEntries(sides.filter((s) => m[s]).map((s) => [s, { match: m }]))
            return (
              <article key={m.id + '-' + i}>
                <div className="thumb">
                  <ArtImage url={thumb} label={m.title} />
                </div>
                <div>
                  <strong>{m.title}</strong>
                  <small>
                    {[m.platform, m.region, m.exact ? 'Exact' : 'Review match']
                      .filter(Boolean)
                      .join(' · ')}
                  </small>
                  <small>
                    {sides
                      .filter((s) => m[s])
                      .map((s) => sideTitle[s])
                      .join(' · ')}
                  </small>
                  <Credit match={m} />
                  <div className="flex wrap">
                    {m[side] ? (
                      <button onClick={() => apply({ [side]: { match: m } })}>Use {side}</button>
                    ) : (
                      <small>No {side} available</small>
                    )}
                    {Object.keys(batch).length > 1 && (
                      <button title={Object.keys(batch).join(', ')} onClick={() => apply(batch)}>
                        Use all ({Object.keys(batch).length})
                      </button>
                    )}
                  </div>
                </div>
              </article>
            )
          })}
        </div>
      )}
    </section>
  )
}
function ManageArt({ game, close }: { game: Game; close: () => void }) {
  const prefs = usePreferences()
  const [side, select] = useState<Side>('front')
  const art = useArtwork(game)
  const item = art.images[side],
    choice = art.choices[side]
  const [waiting, busy] = useState(false)
  const [message, tell] = useState('')
  const [error, warn] = useState('')
  const [failed, mark] = useState('')
  const [expanded, expand] = useState(false)
  const [confirm, ask] = useState<Choices>()
  const { data, error: serviceError } = useProviders()
  function apply(patch: Choices, approved = false) {
    try {
      if (
        !approved &&
        sides.some(
          (s) =>
            Object.hasOwn(patch, s) &&
            art.choices[s] &&
            art.choices[s] !== 'original' &&
            'file' in art.choices[s]!,
        )
      ) {
        ask(patch)
        return
      }
      assignArt(game, patch)
      enableSavedArt()
      warn('')
      tell('Artwork updated.')
      ask(undefined)
      mark('')
    } catch (e) {
      warn(failText(e))
    }
  }
  const unavailable = !!item && item.url === failed
  const upload = !!choice && choice !== 'original' && 'file' in choice
  return (
    <Modal title="Artwork" wide close={close}>
      <div className="artHead">
        <strong>{game.title}</strong>
        <small>{game.platform}</small>
      </div>
      <div className="artSides">
        {sides.map((s) => {
          const Icon = s === 'front' ? Image : s === 'spine' ? GalleryHorizontal : Box
          return (
            <button
              key={s}
              onClick={() => {
                select(s)
                tell('')
                warn('')
                ask(undefined)
              }}
              disabled={waiting}
              aria-pressed={side === s}
            >
              <Icon />
              {sideTitle[s]}
              {art.images[s] && <Check />}
            </button>
          )
        })}
      </div>
      <div className="artWorkspace">
        <div className={'artPreview ' + side}>
          {item && !unavailable ? (
            <ArtImage
              key={item.url}
              priority
              url={item.url}
              label={game.title + ' ' + side}
              onFail={() => mark(item.url)}
            />
          ) : side === 'spine' ? (
            <OriginalSpine game={game} />
          ) : side === 'front' ? (
            <Cover g={game} originalOnly />
          ) : (
            <div>
              <Box size={38} />
              <small>No box image</small>
            </div>
          )}
          {item && !unavailable && (
            <button aria-label="View larger image" onClick={() => expand(true)}>
              <Expand />
            </button>
          )}
        </div>
        <div className="artFacts">
          <h3>
            {upload
              ? 'Your upload'
              : item?.match
                ? choice
                  ? 'Selected match'
                  : 'Automatic match'
                : side === 'box'
                  ? 'Full box'
                  : 'Original design'}
          </h3>
          {item?.match && (
            <>
              <strong>{item.match.title}</strong>
              <small>{[item.match.platform, item.match.region].filter(Boolean).join(' · ')}</small>
              <Credit match={item.match} />
            </>
          )}
          {!item && art.loading && <p role="status">Checking exact matches…</p>}
          <p>
            {side === 'box'
              ? 'View the complete package. Enable “Prefer box images” in artwork settings to use this image in 2D.'
              : side === 'spine'
                ? 'Use a narrow image of the spine. It appears along the edge of each 3D case.'
                : 'The front appears on the 3D case and in 2D views. Portrait images fit best.'}
          </p>
          {unavailable && (
            <p role="alert">Image unavailable. Check your connection or choose a replacement.</p>
          )}
          {!prefs.enabled && (
            <p className="hint">Real art is off. Adding artwork turns it on in this browser.</p>
          )}
          <div className="flex wrap">
            <label className="button primary file">
              <ArrowUpFromLine />
              {waiting ? 'Saving…' : upload ? 'Replace ' + side : 'Upload ' + side}
              <input
                aria-label={'Upload ' + side}
                disabled={waiting}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={async (e) => {
                  const file = e.target.files?.[0]
                  e.target.value = ''
                  if (!file) return
                  busy(true)
                  tell('')
                  warn('')
                  ask(undefined)
                  try {
                    await uploadArtwork(game, side, file)
                    enableSavedArt()
                    tell('Saved in this browser.')
                  } catch (e) {
                    warn(failText(e))
                  } finally {
                    busy(false)
                  }
                }}
              />
            </label>
            {choice && (
              <button disabled={waiting} onClick={() => apply({ [side]: undefined })}>
                {upload ? <Trash2 /> : <RotateCcw />}
                {upload ? 'Remove upload' : 'Reset ' + side}
              </button>
            )}
            {item?.match && (
              <button onClick={() => apply({ [side]: 'original' })}>
                {side === 'box' ? 'Hide box' : 'Use original'}
              </button>
            )}
          </div>
          <small>
            JPG, PNG or WebP up to 10 MB. Uploads stay in this browser and are excluded from backups.
          </small>
        </div>
      </div>
      {confirm && (
        <div className="panel">
          <p>This will remove the current upload for each affected image.</p>
          <div className="flex">
            <button onClick={() => ask(undefined)}>Cancel</button>
            <button className="danger" onClick={() => apply(confirm, true)}>
              Confirm replacement
            </button>
          </div>
        </div>
      )}
      {message && (
        <p role="status" className="artMessage">
          {message}
        </p>
      )}
      {(error || art.error || serviceError) && <p role="alert">{error || art.error || serviceError}</p>}
      {hosted && data && <FindArt game={game} side={side} apply={apply} prefs={prefs} records={data} />}
      {data?.credit && <p className="credit">{data.credit}</p>}
      {expanded && item && (
        <Modal wide title={game.title + ' · ' + sideTitle[side]} close={() => expand(false)}>
          <div className="expandedArt">
            <ArtImage priority url={item.url} label={game.title + ' ' + side} />
          </div>
          {item.match && <Credit match={item.match} />}
        </Modal>
      )}
    </Modal>
  )
}

export function ArtworkButton({ game }: { game: Game }) {
  const [open, show] = useState(false)
  return (
    <>
      <button type="button" onClick={() => show(true)}>
        <Images />
        Artwork
      </button>
      {open && <ManageArt game={game} close={() => show(false)} />}
    </>
  )
}
