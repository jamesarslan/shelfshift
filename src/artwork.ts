// Only references to matched images and local file IDs belong in these preferences.
// They are deliberately outside the library snapshot and all shared milestones.
import type { Game } from './library'
export const prefKey = 'shelfshift:art:v1'
export const choiceKey = 'shelfshift:art:choices:v1'
export const sides = ['front', 'spine', 'box'] as const
export type Side = (typeof sides)[number]
export const sideTitle = { front: 'Front', spine: 'Spine', box: 'Box' }
export type Preferences = {
  enabled: boolean
  auto: boolean
  provider: string
  region: string
  preferBox: boolean
}
export const defaults: Preferences = {
  enabled: false,
  auto: false,
  provider: 'auto',
  region: '',
  preferBox: false,
}
export type Match = {
  id: string
  title: string
  platform: string
  provider: string
  region: string
  exact: boolean
  front?: string
  spine?: string
  box?: string
  source?: string
}
export type Choice = { file: string } | { match: Match } | 'original'
export type Choices = Partial<Record<Side, Choice>>
export type Provider = { id: string; name: string; available: boolean; detail: string }
export type Providers = { providers: Provider[]; credit: string }
export type Query = {
  title: string
  platform: string
  region: string
  provider: string
  steamId?: string
}
export type ImageRef = { url: string; match?: Match; local?: boolean }
export type Artwork = {
  images: Partial<Record<Side, ImageRef>>
  choices: Choices
  loading?: boolean
  error?: string
  automatic?: Match
  preferBox?: boolean
}
export const original: Artwork = { images: {}, choices: {} }

// Keep searches and image requests together under the same network limit.
export class RequestPool {
  private active = 0
  private waiting: Array<() => void> = []
  run<T>(request: () => Promise<T>, priority = false): Promise<T> {
    return new Promise<T>((resolve, reject) => {
      const task = () => {
        this.active++
        Promise.resolve()
          .then(request)
          .then(resolve, reject)
          .finally(() => {
            this.active--
            this.waiting.shift()?.()
          })
      }
      if (this.active < 3) task()
      else if (priority) this.waiting.unshift(task)
      else this.waiting.push(task)
    })
  }
}
export function normalizePrefs(value: Partial<Preferences> | null): Preferences {
  const { provider, region } = value || defaults
  return {
    enabled: value?.enabled === true,
    auto: value?.auto === true,
    provider: typeof provider === 'string' && /^[a-z0-9_-]{1,60}$/i.test(provider) ? provider : 'auto',
    region: typeof region === 'string' && region.length <= 100 ? region : '',
    preferBox: value?.preferBox === true,
  }
}

// Route only to same-origin provider images. Reject encoded path escaping and
// embedded data, including when a browser's saved preferences have been edited.
function imageURL(raw: unknown) {
  return typeof raw === 'string' &&
    raw.length < 1024 &&
    /^\.\/art\/[a-z0-9_-]+\/[a-z0-9_./-]+$/i.test(raw) &&
    !raw.includes('..')
    ? raw
    : undefined
}
export function parseMatch(value: unknown): Match | undefined {
  const m = value as Match
  if (
    !m ||
    typeof m !== 'object' ||
    ![m.title, m.provider, m.id].every((s) => typeof s === 'string' && s.length && s.length <= 500)
  )
    return
  const front = imageURL(m.front),
    spine = imageURL(m.spine),
    box = imageURL(m.box)
  if (!front && !spine && !box) return
  let source: string | undefined
  if (typeof m.source === 'string' && m.source.length < 2000) {
    try {
      const url = new URL(m.source)
      if (url.protocol === 'https:' && !url.username && !url.password) source = url.href
    } catch {
      /* Ignore malformed credit links. */
    }
  }
  return {
    id: m.id,
    title: m.title,
    provider: m.provider,
    region: typeof m.region === 'string' ? m.region : '',
    platform: typeof m.platform === 'string' ? m.platform : '',
    exact: m.exact === true,
    front,
    spine,
    box,
    source,
  }
}
export function parseChoices(value: unknown) {
  const valid: Choices = {}
  if (!value || typeof value !== 'object') return valid
  for (const side of sides) {
    const c = (value as Choices)[side]
    if (c === 'original') valid[side] = c
    else if (c && typeof c === 'object') {
      if ('file' in c && typeof c.file === 'string' && /^[a-z0-9-]{1,90}$/.test(c.file))
        valid[side] = { file: c.file }
      if ('match' in c) {
        const match = parseMatch(c.match)
        if (match?.[side]) valid[side] = { match }
      }
    }
  }
  return valid
}

export function autoPick(matches: Match[]) {
  // Trust only the server's normalized title + platform comparison. A fuzzy
  // result is offered for review and never attached on its own.
  return matches.find((m) => m.exact && m.front) || matches.find((m) => m.exact)
}

// Keep the base of each case on the shelf. The default 1.675 × 2.53 sleeve
// is tall, while a DS or jewel case is nearly square. Bound unusual uploads.
export function caseHeightScale(platform: string, ratio?: number) {
  if (ratio && Number.isFinite(ratio) && ratio > 0) {
    return Math.max(0.58, Math.min(1.02, 1.675 / (2.53 * ratio)))
  }
  return /^(?:(?:new )?nintendo )?(?:3?ds|dsi)$/i.test(platform.trim()) ? 0.73 : 1
}

export function artKey(g: Game) {
  const key = (g as Game & { caseArtKey?: string }).caseArtKey
  if (key) return key
  // Demo IDs are generated on first load, before any library write.
  return g.demo && g.cover.startsWith('art:') ? 'demo:' + g.cover : 'game:' + g.id
}

export function searchBody(
  g: Game,
  p: Preferences,
  title = g.title,
  platform = g.platform,
  provider = p.provider,
  region = p.region,
): Query {
  const request: Query = { title: title.trim(), platform: platform.trim(), provider, region }
  if (g.steamId && title === g.title && platform === g.platform) request.steamId = g.steamId
  return request
}

export function resolveArtwork(
  choices: Choices,
  automatic: Match | undefined,
  local: Partial<Record<Side, string>>,
) {
  const images: Artwork['images'] = {}
  for (const side of sides) {
    const choice = choices[side]
    if (choice === 'original') continue
    if (choice && 'file' in choice) {
      if (local[side]) images[side] = { url: local[side]!, local: true }
    } else {
      const match = choice?.match || automatic
      const url = match?.[side]
      if (url) images[side] = { url, match }
    }
  }
  return images
}

// User lookups preempt queued shelf jobs. Skip scrolled-away covers before
// making a request. One search serves duplicate copies on screen.
export class SearchQueue {
  private waiting: { key: string; run: () => void }[] = []
  private pending = new Map<string, { promise: Promise<Match[]>; wanted: Array<() => boolean> }>()
  private active = 0
  private cache = new Map<string, { matches: Match[]; until: number }>()
  constructor(private load: (q: Query) => Promise<Match[]>) {}
  private pump() {
    while (this.active < 3 && this.waiting.length) this.waiting.shift()!.run()
  }
  get(q: Query, wanted: () => boolean, manual = false) {
    const key = JSON.stringify(q)
    const result = this.cache.get(key)
    if (result && result.until > Date.now() && !manual) return Promise.resolve(result.matches)
    const prior = this.pending.get(key)
    if (prior) {
      prior.wanted.push(wanted)
      return prior.promise
    }
    const checks = [wanted]
    const promise = new Promise<Match[]>((resolve, reject) => {
      const job = {
        key,
        run: () => {
          if (!checks.some((check) => check())) {
            this.pending.delete(key)
            resolve([])
            return
          }
          this.active++
          this.load(q)
            .then((matches) => {
              if (this.cache.size >= 900) this.cache.delete(this.cache.keys().next().value!)
              this.cache.set(key, { matches, until: Date.now() + 1000 * (matches.length ? 1800 : 90) })
              resolve(matches)
            }, reject)
            .finally(() => {
              this.pending.delete(key)
              this.active--
              this.pump()
            })
        },
      }
      if (manual) this.waiting.unshift(job)
      else this.waiting.push(job)
    })
    this.pending.set(key, { promise, wanted: checks })
    this.pump()
    return promise
  }
}
