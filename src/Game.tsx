import { useState } from 'react'
import { Bookmark, BookmarkCheck, Check, Clock3, Pencil, Plus, Share2, Trash2 } from 'lucide-react'
import {
  blank,
  completed,
  hours,
  id,
  moods,
  orderSessions,
  platforms,
  pretty,
  setStatus,
  statuses,
  stores,
  today,
  total,
  unique,
  type Game,
  type Library,
  type Session,
  type Status,
} from './library'
import { Cover, download, Modal, Platform, Select, Spoiler, Stars } from './ui'
import { ArtworkButton } from './ArtControls'

async function reduceCover(file: File) {
  if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type) || file.size > 10 * 1024 * 1024)
    throw Error('Use a JPG, WebP or PNG up to 10 MB.')
  const bitmap = await createImageBitmap(file)
  const canvas = document.createElement('canvas')
  canvas.width = 300
  canvas.height = 450
  const factor = Math.max(300 / bitmap.width, 450 / bitmap.height)
  const w = bitmap.width * factor,
    h = bitmap.height * factor
  canvas.getContext('2d')!.drawImage(bitmap, (300 - w) / 2, (450 - h) / 2, w, h)
  bitmap.close()
  return canvas.toDataURL('image/jpeg', 0.78)
}
export function GameForm({
  game,
  data,
  save,
  remove,
  close,
}: {
  game?: Game
  data: Library
  save: (g: Game) => void
  remove: () => void
  close: () => void
}) {
  const [g, set] = useState<Game>(game || blank)
  const [waiting, busy] = useState(false)
  const [warning, warn] = useState('')
  const [confirm, ask] = useState(false)
  const [offset, setOffset] = useState(String(Math.round(g.offset / 0.6) / 100))
  const [estimate, setEstimate] = useState(g.estimate ? String(g.estimate) : '')
  const change = (patch: Partial<Game>) => set((prev) => ({ ...prev, ...patch }))
  return (
    <Modal title={game ? 'Edit game' : 'Add game'} close={close} wide>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          if (!g.title.trim() || !g.platform.trim()) return warn('Add a title and platform.')
          save({
            ...g,
            title: g.title.trim(),
            platform: g.platform.trim(),
            genre: g.genre.trim() || 'Other',
            store: g.store.trim() || 'Other',
            estimate: Number(estimate),
            offset: Math.round(Number(offset) * 60),
          })
        }}
      >
        <div className="gameSplit">
          <div className="artTools">
            <Cover g={g} originalOnly />
            <label className="button file">
              {waiting ? 'Loading…' : 'Choose original'}
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                disabled={waiting}
                onChange={async (e) => {
                  const file = e.target.files?.[0]
                  if (!file) return
                  busy(true)
                  warn('')
                  try {
                    change({ cover: await reduceCover(file) })
                  } catch (err) {
                    warn(err instanceof Error ? err.message : 'Could not read the file.')
                  } finally {
                    busy(false)
                  }
                }}
              />
            </label>
            {g.cover && (
              <button type="button" className="subtle" onClick={() => change({ cover: '' })}>
                Clear artwork
              </button>
            )}
            <small className="originalHint">
              Original thumbnails are included in backups. Use Artwork on a saved game for browser-only
              images.
            </small>
          </div>
          <div className="twoCol">
            <label className="full">
              Title
              <input
                required
                autoFocus
                value={g.title}
                maxLength={300}
                placeholder="Game title"
                onChange={(e) => change({ title: e.target.value })}
              />
            </label>
            <label>
              Platform
              <input
                required
                list="platforms"
                maxLength={100}
                value={g.platform}
                onChange={(e) => change({ platform: e.target.value })}
              />
              <datalist id="platforms">
                {unique([...platforms, ...data.games.map((g) => g.platform)]).map((p) => (
                  <option key={p}>{p}</option>
                ))}
              </datalist>
            </label>
            <label>
              Store or format
              <input
                list="stores"
                maxLength={100}
                value={g.store}
                onChange={(e) => change({ store: e.target.value })}
              />
              <datalist id="stores">
                {stores.map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </datalist>
            </label>
            <label>
              Genre
              <input
                list="genres"
                maxLength={100}
                value={g.genre}
                onChange={(e) => change({ genre: e.target.value })}
              />
              <datalist id="genres">
                {unique(data.games.map((g) => g.genre)).map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </datalist>
            </label>
            <label>
              Mood
              <Select
                label="Mood"
                value={g.mood}
                onChange={(mood) => change({ mood })}
                options={unique([...moods, g.mood])}
                placeholder="Unspecified"
              />
            </label>
            <label>
              Status
              <Select
                label="Status"
                value={g.status}
                onChange={(s) => set(setStatus(g, s as Status))}
                options={statuses}
              />
            </label>
            <label>
              Last completion
              <input
                type="date"
                max={today()}
                value={g.finished}
                required={completed(g.status)}
                onChange={(e) => change({ finished: e.target.value })}
              />
            </label>
            <label>
              Story length (h)
              <input
                type="number"
                min={0}
                step="any"
                max={999999}
                value={estimate}
                placeholder="Unknown"
                onChange={(e) => setEstimate(e.target.value)}
              />
            </label>
            <label>
              Prior hours
              <input
                type="number"
                min={0}
                max={999999}
                step="any"
                value={offset}
                onChange={(e) => setOffset(e.target.value)}
              />
            </label>
            <label className="check">
              <input
                type="checkbox"
                checked={g.owned}
                onChange={(e) => change({ owned: e.target.checked })}
              />
              Owned
            </label>
            <label className="check">
              <input
                type="checkbox"
                checked={g.next}
                onChange={(e) => change({ next: e.target.checked })}
              />
              Play next
            </label>
          </div>
        </div>
        <p className="hint">
          Prior hours exclude sessions logged here. A completion date counts in your yearly stats, even
          on a replay.
        </p>
        <label>
          Collection notes
          <textarea
            rows={3}
            maxLength={3000}
            value={g.inventory ?? ''}
            placeholder="Edition, condition, region or location"
            onChange={(e) => change({ inventory: e.target.value })}
          />
        </label>
        {data.lists.length > 0 && (
          <fieldset>
            <legend>Shelves</legend>
            <div className="flex wrap">
              {data.lists.map((l) => (
                <label key={l} className="check">
                  <input
                    type="checkbox"
                    checked={g.lists.includes(l)}
                    onChange={(e) =>
                      change({
                        lists: e.target.checked ? [...g.lists, l] : g.lists.filter((x) => x !== l),
                      })
                    }
                  />
                  {l}
                </label>
              ))}
            </div>
          </fieldset>
        )}
        {warning && <p role="alert">{warning}</p>}
        <div className="actions">
          {game && (
            <button type="button" className="danger" onClick={() => (confirm ? remove() : ask(true))}>
              <Trash2 />
              {confirm ? 'Confirm removal' : 'Remove'}
            </button>
          )}
          <button type="button" onClick={close}>
            Cancel
          </button>
          <button type="submit" className="primary" disabled={waiting}>
            {game ? 'Save changes' : 'Add game'}
          </button>
        </div>
      </form>
    </Modal>
  )
}
function SessionForm({
  session,
  save,
  cancel,
  remove,
}: {
  session?: Session
  save: (s: Session) => void
  cancel: () => void
  remove: () => void
}) {
  const [s, set] = useState<Session>(
    () => session || { id: id(), date: today(), note: '', minutes: 60, spoiler: false },
  )
  const [confirm, ask] = useState(false)
  return (
    <form
      className="panel"
      onSubmit={(e) => {
        e.preventDefault()
        save(s)
      }}
    >
      <div className="twoCol">
        <label>
          Session date
          <input
            type="date"
            max={today()}
            value={s.date}
            required
            onChange={(e) => set({ ...s, date: e.target.value })}
          />
        </label>
        <label>
          Minutes
          <input
            type="number"
            value={s.minutes || ''}
            min={1}
            max={1440}
            required
            onChange={(e) => set({ ...s, minutes: Number(e.target.value) })}
          />
        </label>
        <label className="full">
          Session note
          <textarea
            rows={2}
            placeholder="What happened?"
            maxLength={5000}
            value={s.note}
            onChange={(e) => set({ ...s, note: e.target.value })}
          />
        </label>
        <label className="full check">
          <input
            type="checkbox"
            checked={s.spoiler}
            onChange={(e) => set({ ...s, spoiler: e.target.checked })}
          />
          Hide as spoiler
        </label>
      </div>
      <div className="actions">
        {session && (
          <button type="button" className="danger" onClick={() => (confirm ? remove() : ask(true))}>
            {confirm ? 'Confirm' : 'Delete'}
          </button>
        )}
        <button type="button" onClick={cancel}>
          Cancel
        </button>
        <button className="primary">Save session</button>
      </div>
    </form>
  )
}
export function Details({
  game: g,
  name,
  edit,
  save,
  close,
}: {
  game: Game
  name: string
  edit: () => void
  save: (g: Game) => void
  close: () => void
}) {
  const [entry, log] = useState<Session | null | undefined>(null)
  const [review, change] = useState(g.review)
  const [spoiler, hide] = useState(g.spoiler)
  const [reviewing, reviewMode] = useState(false)
  const [confirm, ask] = useState(false)
  const minutes = total(g)
  const progress = completed(g.status)
    ? 100
    : Math.min(100, Math.round((100 * minutes) / (60 * g.estimate)))
  const share = () =>
    download('shelfshift-milestone', {
      title: g.title,
      player: name,
      date: today(),
      platform: g.platform,
      status: g.status,
      rating: g.rating,
      review: g.review,
      spoiler: g.spoiler,
    })
  return (
    <Modal title={g.title} close={close} wide>
      <div className="gameSplit">
        <div className="artTools withArtwork">
          <Cover g={g} />
          <ArtworkButton game={g} />
          <button onClick={edit}>
            <Pencil /> Edit game
          </button>
          <button onClick={() => ask(!confirm)}>
            <Share2 /> Share
          </button>
        </div>
        <div className="details">
          <div className="flex wrap metadata">
            <Platform platform={g.platform} />
            {[g.platform, g.store, g.genre, g.owned ? 'Owned' : 'Not owned'].join(' · ')}
          </div>
          <div className="flex wrap">
            <Select
              label="Status"
              options={statuses}
              value={g.status}
              onChange={(s) => save(setStatus(g, s as Status))}
            />
            <button aria-pressed={g.next} onClick={() => save({ ...g, next: !g.next })}>
              {g.next ? <BookmarkCheck /> : <Bookmark />}Play next
            </button>
          </div>
          <div className="meter">
            <div className="flex spread">
              <span className="flex">
                <Clock3 />
                {hours(minutes)} played
              </span>
              {g.estimate > 0 && <span>~{g.estimate}h story</span>}
            </div>
            {g.estimate > 0 && <progress value={progress} max="100" aria-label="Estimated progress" />}
          </div>
          <div className="flex wrap spread">
            <Stars value={g.rating} onChange={(rating) => save({ ...g, rating })} />
            <button className="subtle" onClick={() => reviewMode(!reviewing)}>
              <Pencil />
              {g.review ? 'Edit review' : 'Add review'}
            </button>
          </div>
          {reviewing ? (
            <form
              onSubmit={(e) => {
                e.preventDefault()
                save({ ...g, review: review.trim(), spoiler })
                reviewMode(false)
              }}
            >
              <textarea
                maxLength={5000}
                rows={3}
                value={review}
                aria-label="Your review"
                placeholder="How was it?"
                onChange={(e) => change(e.target.value)}
              />
              <div className="flex spread wrap">
                <label className="check">
                  <input type="checkbox" checked={spoiler} onChange={(e) => hide(e.target.checked)} />
                  Spoiler
                </label>
                <button>
                  <Check />
                  Save review
                </button>
              </div>
            </form>
          ) : (
            g.review && <Spoiler text={g.review} hidden={g.spoiler} />
          )}
          {g.lists.length > 0 && <small>{g.lists.join(' · ')}</small>}
        </div>
      </div>
      {confirm && (
        <div className="panel">
          <p>
            The milestone file includes your display name, game, platform, date, status, rating and
            saved review. Spoiler text is included. Only share it with people you choose.
          </p>
          <button onClick={share}>Download milestone</button>
        </div>
      )}
      {g.inventory && (
        <section className="panel">
          <h3>Collection notes</h3>
          <p className="note">{g.inventory}</p>
        </section>
      )}
      {!!g.boxes?.length && (
        <section className="panel">
          <h3>Physical cases</h3>
          {g.boxes.map((box, i) => (
            <p key={box.id + i}>
              {[box.title, box.platform, box.edition, box.language].filter(Boolean).join(' · ')}
            </p>
          ))}
        </section>
      )}
      <div className="sectionHead">
        <h3>
          Sessions <small>{g.sessions.length}</small>
        </h3>
        {entry === null && (
          <button onClick={() => log(undefined)} className="primary">
            <Plus />
            Log session
          </button>
        )}
      </div>
      {entry !== null && (
        <SessionForm
          key={entry?.id || 'new'}
          session={entry}
          cancel={() => log(null)}
          remove={() => {
            save({ ...g, sessions: g.sessions.filter((s) => s.id !== entry?.id) })
            log(null)
          }}
          save={(s) => {
            const game =
              !entry && ['Backlog', 'Replay', 'Unsorted'].includes(g.status)
                ? setStatus(g, 'Playing')
                : g
            save({ ...game, sessions: [s, ...g.sessions.filter((old) => s.id !== old.id)] })
            log(null)
          }}
        />
      )}
      {g.sessions.length === 0 && entry === null && <p>Log a session to start your journal.</p>}
      {orderSessions(g).map((s) => (
        <article key={s.id} className="session">
          <div className="flex spread">
            <strong>
              {pretty(s.date)} · {s.minutes} min
            </strong>
            <button className="icon" aria-label="Edit session" onClick={() => log(s)}>
              <Pencil />
            </button>
          </div>
          {s.note && <Spoiler key={s.note} text={s.note} hidden={s.spoiler} />}
        </article>
      ))}
    </Modal>
  )
}
