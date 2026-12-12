import { useEffect, useState, useSyncExternalStore, type RefObject } from 'react'
import { id, type Game } from './library'
import { hosted } from './vault'
import { RequestPool } from './artwork'
import {
  artKey,
  autoPick,
  choiceKey,
  normalizePrefs,
  original,
  parseChoices,
  parseMatch,
  prefKey,
  resolveArtwork,
  searchBody,
  SearchQueue,
  sides,
  type Artwork,
  type Choices,
  type Match,
  type Preferences,
  type Providers,
  type Side,
} from './artwork'

function readLocal(key: string) {
  try {
    return JSON.parse(localStorage.getItem(key) || 'null')
  } catch {
    return null
  }
}
function writeLocal(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value))
  } catch {
    throw Error('Browser storage is full or disabled. Artwork preferences could not be saved.')
  }
}
function readChoices() {
  const raw = readLocal(choiceKey)
  const items = new Map<string, Choices>()
  if (raw && typeof raw === 'object')
    for (const [id, value] of Object.entries(raw)) items.set(id, parseChoices(value))
  return items
}
let preferences = normalizePrefs(readLocal(prefKey))
let choices = readChoices()
const listeners = new Set<() => void>()
const perGame = new Map<string, Set<() => void>>()
function subscribe(fn: () => void) {
  listeners.add(fn)
  return () => {
    listeners.delete(fn)
  }
}
function refresh() {
  for (const fn of [...listeners]) fn()
}
export function usePreferences() {
  return useSyncExternalStore(subscribe, () => preferences)
}
export function savePreferences(value: Preferences) {
  const next = normalizePrefs(value)
  if (!hosted) next.auto = false
  writeLocal(prefKey, next)
  preferences = next
  refresh()
}
window.addEventListener('storage', (e) => {
  if (e.key === prefKey || e.key === choiceKey || !e.key) {
    preferences = normalizePrefs(readLocal(prefKey))
    choices = readChoices()
    refresh()
  }
})

const transport = new RequestPool()
const headers = { 'X-Vault-App': 'shelfshift' }
export function loadArtworkImage(
  img: HTMLImageElement,
  url: string,
  ready: () => void,
  failed: () => void,
  priority = false,
) {
  let active = true
  let abort: (() => void) | undefined
  const load = () =>
    new Promise<void>((resolve) => {
      if (!active) return resolve()
      const timer = setTimeout(() => {
        if (active) {
          img.removeAttribute('src')
          end(false)
        }
      }, 30000)
      const end = (ok: boolean) => {
        clearTimeout(timer)
        img.onload = img.onerror = null
        resolve()
        if (active) (ok ? ready : failed)()
      }
      abort = () => {
        img.removeAttribute('src')
        end(false)
      }
      img.onload = () => end(true)
      img.onerror = () => end(false)
      img.referrerPolicy = 'no-referrer'
      img.src = url
    })
  if (url.startsWith('blob:')) void load()
  else void transport.run(load, priority)
  return () => {
    active = false
    abort?.()
  }
}
export async function providers(signal: AbortSignal): Promise<Providers> {
  if (!hosted) return { providers: [], credit: '' }
  const response = await transport.run(
    () => fetch('./api/art/providers', { headers, signal, cache: 'no-store' }),
    true,
  )
  if (!response.ok) throw Error('The artwork service is not available on this server.')
  const list = await response.json()
  if (!Array.isArray(list?.providers)) throw Error('Unable to read artwork providers.')
  return list
}
class Indexing extends Error {}
export const searches = new SearchQueue(async (request) => {
  if (!hosted) throw Error('Connect a provider on a private Shelfshift server to search.')
  const response = await transport.run(() =>
    fetch('./api/art/search', {
      method: 'POST',
      headers: { ...headers, 'Content-Type': 'application/json' },
      body: JSON.stringify(request),
      cache: 'no-store',
      signal: AbortSignal.timeout(25000),
    }),
  )
  const data = await response.json().catch(() => ({}))
  if (!response.ok) {
    if (response.status === 503 && /indexing/i.test(data?.error))
      throw new Indexing('Indexing artwork. Try again shortly.')
    throw Error(
      response.status === 503
        ? 'No matching provider is configured. Check Artwork settings.'
        : 'The provider could not complete this search. Try again later.',
    )
  }
  if (!Array.isArray(data?.matches)) throw Error('Unexpected artwork response.')
  return data.matches.map(parseMatch).filter((m: Match | undefined): m is Match => !!m)
})

// New uploads stay in this browser, separate from both SQLite and the library backup.
let db: Promise<IDBDatabase> | undefined
function localFiles() {
  if (!db)
    db = new Promise((resolve, reject) => {
      const request = indexedDB.open('shelfshift-art-v1', 1)
      request.onupgradeneeded = () => request.result.createObjectStore('files')
      request.onsuccess = () => resolve(request.result)
      request.onerror = () => reject(Error('Browser artwork storage is unavailable.'))
    })
  return db
}
async function fileAction(
  key: string,
  operation: 'read' | 'delete' | 'write',
  file?: Blob,
): Promise<Blob | undefined> {
  const database = await localFiles()
  return new Promise((resolve, reject) => {
    const tx = database.transaction('files', operation === 'read' ? 'readonly' : 'readwrite')
    const store = tx.objectStore('files')
    const req =
      operation === 'read'
        ? store.get(key)
        : operation === 'delete'
          ? store.delete(key)
          : store.put(file, key)
    tx.oncomplete = () => resolve(operation === 'read' ? req.result : undefined)
    tx.onabort = () =>
      reject(Error('Could not access artwork storage. Check browser permissions and space.'))
  })
}

export function assignArt(game: Game, patch: Choices) {
  const key = artKey(game)
  const current = choices.get(key) || {}
  const updated = parseChoices({ ...current, ...patch })
  const next = new Map(choices)
  if (Object.keys(updated).length) next.set(key, updated)
  else next.delete(key)
  writeLocal(choiceKey, Object.fromEntries(next))
  choices = next
  for (const side of sides) {
    const old = current[side],
      newChoice = updated[side]
    if (
      old &&
      old !== 'original' &&
      'file' in old &&
      !(newChoice && newChoice !== 'original' && 'file' in newChoice && newChoice.file === old.file)
    ) {
      void fileAction(old.file, 'delete').catch(() => {})
    }
  }
  for (const fn of perGame.get(key) || []) fn()
}
export async function uploadArtwork(game: Game, side: Side, file: File) {
  if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type) || file.size > 10 * 1024 * 1024)
    throw Error('Choose a JPG, WebP or PNG up to 10 MB.')
  const bitmap = await createImageBitmap(file).catch(() => {
    throw Error('This image could not be opened.')
  })
  const pixels = bitmap.width * bitmap.height
  bitmap.close()
  if (pixels > 25000000) throw Error('Choose a smaller image, up to 25 megapixels.')
  const fileID = id()
  await fileAction(fileID, 'write', file)
  try {
    assignArt(game, { [side]: { file: fileID } })
  } catch (e) {
    await fileAction(fileID, 'delete')
    throw e
  }
}

// The WebGL renderer and DOM covers share one set of subscriptions. A change
// replaces only the affected textures, without rebuilding the showroom.
export function observeArt(g: Game, update: (value: Artwork) => void, includeSaved = false) {
  const key = artKey(g)
  let cancel = () => {}
  function resolve() {
    cancel()
    const prefs = preferences
    const saved = choices.get(key) || {}
    if (!prefs.enabled && !includeSaved) {
      update(original)
      return
    }
    const local: Partial<Record<Side, string>> = {}
    let automatic: Match | undefined,
      loading = false,
      error = ''
    let active = true
    let retry: number | undefined
    const emit = () => {
      if (active)
        update({
          images: resolveArtwork(saved, automatic, local),
          choices: saved,
          automatic,
          loading,
          error,
          preferBox: prefs.preferBox,
        })
    }
    cancel = () => {
      active = false
      window.clearTimeout(retry)
      for (const path of Object.values(local)) URL.revokeObjectURL(path)
    }
    for (const side of sides) {
      const c = saved[side]
      if (c && c !== 'original' && 'file' in c) {
        fileAction(c.file, 'read')
          .then((blob) => {
            if (!active) return
            if (blob) local[side] = URL.createObjectURL(blob)
            else error = 'A local image is missing. Choose it again.'
            emit()
          })
          .catch(() => {
            error = 'Could not open browser artwork storage.'
            emit()
          })
      }
    }
    if (hosted && prefs.auto && prefs.enabled && g.title.trim() && sides.some((side) => !saved[side])) {
      loading = true
      searches
        .get(searchBody(g, prefs), () => active)
        .then((results) => {
          automatic = autoPick(results)
          loading = false
          emit()
        })
        .catch((e) => {
          if (!active) return
          loading = false
          error = e instanceof Error ? e.message : 'Artwork search failed.'
          if (e instanceof Indexing) retry = window.setTimeout(resolve, 20000)
          emit()
        })
    }
    emit()
  }
  const group = perGame.get(key) || new Set<() => void>()
  perGame.set(key, group)
  group.add(resolve)
  const unsub = subscribe(resolve)
  resolve()
  return () => {
    cancel()
    unsub()
    group.delete(resolve)
    if (!group.size) perGame.delete(key)
  }
}

export function useArtwork(g: Game, viewport?: RefObject<HTMLElement | null>) {
  const [value, set] = useState<Artwork>(original)
  const key = artKey(g)
  useEffect(() => {
    const element = viewport?.current
    if (!element) return observeArt(g, set, true)
    let stop: (() => void) | undefined
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          if (!stop) stop = observeArt(g, set)
        } else {
          stop?.()
          stop = undefined
          set(original)
        }
      },
      { rootMargin: '96px' },
    )
    observer.observe(element)
    return () => {
      observer.disconnect()
      stop?.()
    }
  }, [key, g.title, g.platform, g.steamId, viewport])
  return value
}
export function enableSavedArt() {
  if (!preferences.enabled) savePreferences({ ...preferences, enabled: true, auto: false })
}
export function hasArtPreference() {
  return readLocal(prefKey) !== null
}
export function hasSavedArtwork() {
  return choices.size > 0
}
export async function clearSavedArtwork() {
  const database = await localFiles()
  await new Promise<void>((resolve, reject) => {
    const tx = database.transaction('files', 'readwrite')
    tx.objectStore('files').clear()
    tx.oncomplete = () => resolve()
    tx.onabort = () => reject(Error('Could not clear local artwork.'))
  })
  writeLocal(choiceKey, {})
  choices.clear()
  savePreferences({ ...preferences, enabled: false, auto: false })
}
