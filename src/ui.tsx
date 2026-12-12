import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { ChevronDown, Star, X, EyeOff, Eye, Monitor, Gamepad2 } from 'lucide-react'
import { paintPoster } from './poster'
import { clean, type Game, type Status } from './library'
import { loadArtworkImage, useArtwork } from './art-store'
export const tones: Record<Status, string> = {
  Playing: '#bafd70',
  Backlog: '#89acff',
  Completed: '#72dace',
  '100%': '#ffc95d',
  Dropped: '#fd917a',
  Wishlist: '#fa91cc',
  Replay: '#c6a4ff',
  Unsorted: '#adb2bf',
}
export const hues = [
  '#da8753',
  '#e25385',
  '#9da8af',
  '#59c4dd',
  '#d88653',
  '#d64183',
  '#6388dc',
  '#d96a42',
  '#62ab80',
  '#799bd3',
  '#ec9165',
  '#c6a95c',
]
export function tint(g: Game) {
  return hues[
    g.cover.startsWith('art:')
      ? Number(g.cover.slice(4))
      : Array.from(clean(g.title)).reduce((n, c) => n + c.charCodeAt(0), 0) % hues.length
  ]
}
export const artURL = './covers.png'
export function ArtImage({
  url,
  label = '',
  className = '',
  priority = false,
  onFail,
}: {
  url: string
  label?: string
  className?: string
  priority?: boolean
  onFail?: () => void
}) {
  const ref = useRef<HTMLImageElement>(null)
  const error = useRef(onFail)
  error.current = onFail
  useEffect(() => {
    const img = ref.current!
    img.dataset.ready = 'false'
    return loadArtworkImage(
      img,
      url,
      () => {
        img.dataset.ready = 'true'
        img.dataset.shape = img.naturalWidth / img.naturalHeight > 0.87 ? 'wide' : 'tall'
      },
      () => {
        img.dataset.ready = 'false'
        error.current?.()
      },
      priority,
    )
  }, [url, priority])
  return <img ref={ref} alt={label} className={'artImage ' + className} />
}
function ArtworkOverlay({ g }: { g: Game }) {
  const viewport = useRef<HTMLSpanElement>(null)
  const art = useArtwork(g, viewport)
  return (
    <span className="artOverlay" ref={viewport}>
      {art.images.front && <ArtImage url={art.images.front.url} className="realFront" />}
      {art.preferBox && art.images.box && <ArtImage url={art.images.box.url} className="realBox" />}
    </span>
  )
}
export function Cover({ g, originalOnly = false }: { g: Game; originalOnly?: boolean }) {
  const poster = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const canvas = poster.current
    if (!canvas) return
    // Release off-screen poster buffers for large collections.
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) {
          canvas.width = 1
          canvas.height = 1
          return
        }
        canvas.width = 384
        canvas.height = 576
        const c = canvas.getContext('2d')
        if (c) paintPoster(c, g.title || 'Untitled')
      },
      { rootMargin: '500px' },
    )
    observer.observe(canvas)
    return () => observer.disconnect()
  }, [g.cover, g.title])
  const idx = g.cover.startsWith('art:') ? Number(g.cover.slice(4)) : -1
  const style: CSSProperties =
    idx >= 0
      ? {
          backgroundImage: 'url(' + artURL + ')',
          backgroundSize: '401% 301%',
          backgroundPosition: ((idx % 4) * 100) / 3 + '% ' + Math.floor(idx / 4) * 50 + '%',
        }
      : { backgroundColor: tint(g) }
  return (
    <div className="cover" style={style} aria-hidden="true">
      {idx < 0 &&
        (g.cover ? <img alt="" src={g.cover} /> : <canvas ref={poster} width={384} height={576} />)}
      {!originalOnly && <ArtworkOverlay g={g} />}
    </div>
  )
}
export function Platform({ platform }: { platform: string }) {
  if (platform === 'PC') return <Monitor />
  if (platform.startsWith('PlayStation'))
    return (
      <svg viewBox="0 0 24 24" fill="currentColor">
        <path d="M9 2c5 1 11 2.4 11 7 0 3-2.1 4.4-5.7 2.8V6.6c0-1.6-.8-2.3-1.5-2v17L9 20.3zm-1 10-6 2c-3 1-2.7 3.2 1 4.2l5 1.4V18l-3.1-1c-.6-.3-.5-.6.2-.9L8 15zm6 2.3 2-.7c2.8-.9 6.7.2 7.5 1.3 1 1.3 0 2.4-2.5 3.2l-7 2.4v-2.6l5.5-1.8c1-.4 1-.7.1-1-1-.3-2-.2-3.2.2l-2.4.8z" />
      </svg>
    )
  if (platform.includes('Nintendo') && platform.endsWith('DS'))
    return (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
        <rect x="3" y="2" width="18" height="9" rx="2" />
        <rect x="2" y="12" width="20" height="10" rx="2" />
        <path d="M7 6.5h10M4 17h4m-2-2v4M17 17h2" />
      </svg>
    )
  if (platform.includes('Nintendo'))
    return (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <path d="M10 2H7a5 5 0 0 0-5 5v10a5 5 0 0 0 5 5h3z" />
        <circle cx="6" cy="8" r="1" />
        <path
          fill="currentColor"
          stroke="none"
          fillRule="evenodd"
          d="M13 1h4a6 6 0 0 1 6 6v10a6 6 0 0 1-6 6h-4zm3 13a2 2 0 1 1 4 0 2 2 0 1 1-4 0"
        />
      </svg>
    )
  if (platform.startsWith('Xbox'))
    return (
      <svg viewBox="0 0 24 24" fill="currentColor">
        <path d="M5 4c3-2.7 10-3.5 14 0-1.8-.7-5 .3-7 1.5C10 4 6 3.3 5 4M4 5c1-.2 3.6 1.5 5.4 3.3C5 13 3.6 17 4 19 1 16 0 10 4 5M20 5c-1-.2-3.6 1.5-5.4 3.3C19 13 20.4 17 20 19c3-3 4-9 0-14M5 20c0-2 2-4.8 7-9 5 4.2 7 7 7 9-4 3-10 3-14 0" />
      </svg>
    )
  return <Gamepad2 />
}
export function Badge({ status }: { status: Status }) {
  return (
    <span className="badge">
      <i style={{ background: tones[status] }} />
      {status}
    </span>
  )
}
export function Stars({ value, onChange }: { value: number; onChange?: (n: number) => void }) {
  return (
    <span className="stars">
      {[1, 2, 3, 4, 5].map((i) => {
        const icon = (
          <Star
            size={16}
            color={i <= value ? '#ffd373' : '#797a83'}
            fill={i <= value ? '#ffd373' : 'none'}
          />
        )
        return onChange ? (
          <button
            className="icon"
            type="button"
            key={i}
            aria-label={i + ' stars'}
            aria-pressed={i <= value}
            onClick={() => onChange(value === i ? 0 : i)}
          >
            {icon}
          </button>
        ) : (
          <span key={i}>{icon}</span>
        )
      })}
    </span>
  )
}
export function Spoiler({ text, hidden }: { text: string; hidden: boolean }) {
  const [show, set] = useState(false)
  return (
    <>
      {hidden && (
        <button type="button" className="subtle" onClick={() => set(!show)}>
          {show ? <EyeOff /> : <Eye />}
          {show ? 'Hide spoiler' : 'Reveal spoiler'}
        </button>
      )}
      {(!hidden || show) && <p className="note">{text}</p>}
    </>
  )
}
export function Select({
  value,
  onChange,
  label,
  options,
  placeholder,
}: {
  value: string
  onChange: (v: string) => void
  label: string
  options: readonly string[]
  placeholder?: string
}) {
  return (
    <span className="select">
      <select aria-label={label} value={value} onChange={(e) => onChange(e.target.value)}>
        {placeholder && <option value="">{placeholder}</option>}
        {options.map((o) => (
          <option key={o}>{o}</option>
        ))}
      </select>
      <ChevronDown />
    </span>
  )
}
export function Modal({
  title,
  children,
  close,
  wide = false,
}: {
  title: string
  children: ReactNode
  close: () => void
  wide?: boolean
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const d = dialog.current!
    d.showModal()
    return () => d.close()
  }, [])
  return (
    <dialog
      ref={dialog}
      className={wide ? 'wide' : ''}
      onCancel={(e) => {
        e.preventDefault()
        e.stopPropagation()
        close()
      }}
      onClick={(e) => {
        if (e.target === dialog.current) close()
      }}
      aria-label={title}
    >
      <div className="dialogBody">
        <div className="dialogHeader">
          <h2>{title}</h2>
          <button className="icon" aria-label="Close dialog" onClick={close}>
            <X />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  )
}
export function Empty({
  title,
  hint,
  children,
}: {
  title: string
  hint: string
  children?: ReactNode
}) {
  return (
    <div className="empty">
      <Gamepad2 size={40} />
      <h3>{title}</h3>
      <p>{hint}</p>
      {children}
    </div>
  )
}
export function download(name: string, data: unknown) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }))
  a.download = name + '.json'
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 10000)
}
