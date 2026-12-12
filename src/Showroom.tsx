import { useEffect, useRef, useState } from 'react'
import {
  ChevronLeft,
  ChevronRight,
  Rotate3D,
  LibraryBig,
  GalleryHorizontalEnd,
  AlignHorizontalDistributeCenter,
} from 'lucide-react'
import * as T from 'three'
import { hours, total, type Game } from './library'
import { artURL, Badge, Cover, tint } from './ui'
import { paintPoster } from './poster'
import { paintSpine } from './spine'
import { loadArtworkImage, observeArt } from './art-store'
import { caseHeightScale } from './artwork'

const layouts = [
  ['Carousel', GalleryHorizontalEnd],
  ['Bookcase', LibraryBig],
  ['Spines', AlignHorizontalDistributeCenter],
] as const
type Layout = (typeof layouts)[number][0]

function makeSpine(g: Game, index: number) {
  return canvasTexture(112, 768, (c) => paintSpine(c, g, index))
}

function canvasTexture(w: number, h: number, paint: (c: CanvasRenderingContext2D) => void) {
  const el = document.createElement('canvas')
  el.width = w
  el.height = h
  paint(el.getContext('2d')!)
  const tex = new T.CanvasTexture(el)
  tex.colorSpace = T.SRGBColorSpace
  tex.anisotropy = 4
  return tex
}
function makeCover(g: Game, art: HTMLImageElement) {
  return canvasTexture(384, 576, (c) => {
    c.fillStyle = tint(g)
    c.fillRect(0, 0, 384, 576)
    if (g.cover.startsWith('art:')) {
      const i = Number(g.cover.slice(4)),
        w = art.width / 4,
        h = art.height / 3
      if (art.naturalWidth)
        c.drawImage(art, (i % 4) * w + 1, Math.floor(i / 4) * h + 1, w - 2, h - 2, 0, 0, 384, 576)
    } else if (g.cover && art.naturalWidth) c.drawImage(art, 0, 0, 384, 576)
    else paintPoster(c, g.title)
    const shine = c.createLinearGradient(0, 0, 384, 0)
    shine.addColorStop(0, '#0009')
    shine.addColorStop(0.015, '#fff7')
    shine.addColorStop(0.03, '#0003')
    shine.addColorStop(0.05, '#fff3')
    shine.addColorStop(0.08, '#fff0')
    shine.addColorStop(0.98, '#fff0')
    shine.addColorStop(1, '#0006')
    c.fillStyle = shine
    c.fillRect(0, 0, 384, 576)
  })
}
function artTexture(img: HTMLImageElement, edge: boolean) {
  const width = edge ? 112 : 512,
    height = 768
  const texture = canvasTexture(width, height, (c) => {
    c.fillStyle = '#191b20'
    c.fillRect(0, 0, width, height)
    if (edge && img.naturalWidth > img.naturalHeight) {
      c.translate(width, 0)
      c.rotate(Math.PI / 2)
      c.drawImage(img, 0, 0, height, width)
    } else if (!edge && img.naturalWidth / img.naturalHeight > 1.15) {
      const h = (width * img.naturalHeight) / (img.naturalWidth * 0.58)
      c.drawImage(img, 0, (height - h) / 2, width, h)
    } else c.drawImage(img, 0, 0, width, height)
  })
  if (edge) {
    texture.minFilter = T.LinearFilter
    texture.generateMipmaps = false
  }
  return texture
}

function setup(
  el: HTMLDivElement,
  games: Game[],
  index: { current: number },
  select: (i: number) => void,
  open: (g: Game) => void,
  layout: Layout,
) {
  const bookcase = layout === 'Bookcase',
    spines = layout === 'Spines'
  const renderer = new T.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'low-power' })
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2))
  const canvas = renderer.domElement
  el.append(canvas)
  const scene = new T.Scene()
  const camera = new T.PerspectiveCamera(36, 1, 0.1, 60)
  let columns = 6
  const resize = () => {
    if (!el.clientWidth || !el.clientHeight) return
    renderer.setSize(el.clientWidth, el.clientHeight)
    camera.aspect = el.clientWidth / el.clientHeight
    if (bookcase) {
      columns = Math.min(6, Math.max(2, Math.floor(camera.aspect * 3.1)))
      const width = columns * 1.95 + 0.42
      camera.position.set(0, 3.55, Math.max(6.6, width / camera.aspect) / 0.649 + 1.15)
      camera.lookAt(0, 2.94, 0)
      rack.scale.x = width
    } else if (spines) {
      camera.position.set(0, 2.1, Math.max(6.32, 4.7 / camera.aspect))
      camera.lookAt(0, 1.26, 0)
    } else {
      camera.position.set(0, 2.1, Math.max(5.8, 3.8 / camera.aspect))
      camera.lookAt(0, 1.23, 0)
    }
    camera.updateProjectionMatrix()
    render()
  }
  scene.add(new T.HemisphereLight('#fff', '#b7c8e8', 1.68))
  const key = new T.DirectionalLight('#fff8ee', 1.42)
  key.position.set(3, 5, 4)
  scene.add(key)
  const rim = new T.DirectionalLight('#b5e3ff', 1.8)
  rim.position.set(-5, 2, -1)
  scene.add(rim)
  const box = new T.BoxGeometry()
  const plane = new T.PlaneGeometry()
  const surface = canvasTexture(1024, 256, (c) => {
    const grad = c.createLinearGradient(0, 0, 0, 256)
    grad.addColorStop(0, '#141519')
    grad.addColorStop(0.58, '#18191d')
    grad.addColorStop(0.88, '#393c44')
    grad.addColorStop(1, '#141619')
    c.fillStyle = grad
    c.fillRect(0, 0, 1024, 256)
    const light = c.createRadialGradient(512, 218, 5, 512, 218, 130)
    light.addColorStop(0, '#ffffff2a')
    light.addColorStop(1, '#ffffff00')
    c.fillStyle = light
    c.fillRect(0, 0, 1024, 256)
    for (let i = 0; i < 3800; i++) {
      c.fillStyle = i % 2 ? '#ffffff0d' : '#0000001c'
      c.fillRect((i * 97) % 1024, (i * 43.2) % 256, 48 + (i % 70), 0.42)
    }
  })
  const floor = new T.Mesh(
    box,
    new T.MeshStandardMaterial({ map: surface, metalness: 0.24, roughness: 0.6 }),
  )
  floor.scale.set(40, 0.2, 9)
  floor.position.set(0, -0.1, -3.3)
  const lip = new T.Mesh(box, new T.MeshBasicMaterial({ color: '#adf95c' }))
  lip.scale.set(40, 0.012, 0.02)
  lip.position.set(0, -0.055, 1.2)
  // Backlit panels and satin-finished rails sit behind the cases.
  const panelTexture = canvasTexture(512, 256, (c) => {
    const grad = c.createLinearGradient(0, 0, 0, 256)
    grad.addColorStop(0, '#f8e6bf')
    grad.addColorStop(0.025, '#a9977d')
    grad.addColorStop(0.1, '#655749')
    grad.addColorStop(0.22, '#352f2b')
    grad.addColorStop(0.7, '#171718')
    grad.addColorStop(1, '#08090a')
    c.fillStyle = grad
    c.fillRect(0, 0, 512, 256)
    for (let x = 0; x < 512; x += 8) {
      c.fillStyle = '#0002'
      c.fillRect(x, 0, 2, 256)
      c.fillStyle = '#fff1'
      c.fillRect(x + 2, 0, 1, 256)
    }
  })
  const rack = new T.Group()
  const back = new T.MeshBasicMaterial({ map: panelTexture })
  const metal = new T.MeshStandardMaterial({ color: '#62636b', metalness: 0.5, roughness: 0.24 })
  const led = new T.MeshBasicMaterial({ color: '#fff1d2' })
  function plank(
    material: T.Material,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
  ) {
    const mesh = new T.Mesh(box, material)
    mesh.scale.set(w, h, d)
    mesh.position.set(x, y, z)
    rack.add(mesh)
  }
  scene.add(rack)
  if (bookcase) {
    for (const y of [0, 3.1, 6.2]) {
      plank(floor.material, 0, y - 0.095, -0.32, 1, 0.19, 2.25)
      plank(metal, 0, y - 0.016, 0.81, 1, 0.024, 0.016)
      plank(led, 0, y - 0.167, 0.68, 0.982, 0.025, 0.11)
      if (y < 6.2) plank(back, 0, y + 1.55, -1.43, 1, 3.1, 0.01)
    }
    for (const x of [-0.492, 0.492]) plank(floor.material, x, 3, -0.24, 0.016, 6.4, 2.2)
  } else if (spines) {
    scene.add(floor)
    plank(back, 0, 1.74, -2.14, 16, 3.54, 0.02)
    plank(metal, 0, -0.013, 1.2, 40, 0.024, 0.02)
    plank(led, 0, -0.175, 1.19, 40, 0.015, 0.04)
    plank(floor.material, 0, 3.37, -1.02, 40, 0.21, 2.42)
    plank(led, 0, 3.252, -1.71, 40, 0.034, 0.35)
  } else {
    scene.add(floor, lip)
    plank(metal, 0, -0.01, 1.2, 40, 0.016, 0.02)
  }
  const shadow = canvasTexture(128, 128, (c) => {
    const f = c.createRadialGradient(64, 64, 5, 64, 64, 64)
    f.addColorStop(0, '#000')
    f.addColorStop(0.58, '#000b')
    f.addColorStop(1, '#0000')
    c.fillStyle = f
    c.fillRect(0, 0, 128, 128)
  })
  const atlas = new Image()
  atlas.src = artURL
  const objects = new Map<
    number,
    {
      root: T.Group
      cover: T.MeshBasicMaterial
      spine: T.MeshBasicMaterial
      body: T.MeshStandardMaterial
      shade: T.MeshBasicMaterial
      disposeArt: () => void
      showFront: () => void
    }
  >()
  let destroyed = false
  const clear = (i: number) => {
    const o = objects.get(i)!
    scene.remove(o.root)
    o.disposeArt()
    o.cover.map?.dispose()
    o.spine.map?.dispose()
    o.cover.dispose()
    o.spine.dispose()
    o.body.dispose()
    o.shade.dispose()
    objects.delete(i)
  }
  const add = (i: number) => {
    const g = games[i]
    const root = new T.Group()
    const body = new T.MeshStandardMaterial({ color: '#292a2b', metalness: 0.28, roughness: 0.32 })
    const shell = new T.Mesh(box, body)
    const depth = spines ? 0.367 : 0.23
    shell.scale.set(1.71, 2.57, depth)
    shell.position.y = 1.285
    root.add(shell)
    scene.add(root)
    const spine = new T.MeshBasicMaterial({
      map: spines
        ? makeSpine(g, i)
        : canvasTexture(64, 576, (c) => {
            c.fillStyle = '#16171a'
            c.fillRect(0, 0, 64, 576)
            c.fillStyle = tint(g)
            c.fillRect(0, 0, 64, 56)
            c.translate(21, 80)
            c.rotate(Math.PI / 2)
            c.fillStyle = '#fff'
            c.font = 'bold 34px sans-serif'
            c.fillText(g.title.toUpperCase(), 0, 0, 438)
          }),
    })
    if (spines && spine.map) {
      spine.map.minFilter = T.LinearFilter
      spine.map.generateMipmaps = false
    }
    for (const dir of [-1, 1]) {
      const edge = new T.Mesh(plane, spine)
      edge.scale.set(depth - 0.008, 2.53, 1)
      edge.rotation.y = (dir * Math.PI) / 2
      edge.position.set(dir * 0.856, 1.285, 0)
      root.add(edge)
    }
    const shade = new T.MeshBasicMaterial({ map: shadow, transparent: true, depthWrite: false })
    const contact = new T.Mesh(plane, shade)
    contact.scale.set(2.85, 1.14, 1)
    contact.rotation.x = -Math.PI / 2
    contact.position.y = 0.006
    root.add(contact)
    const cover = new T.MeshBasicMaterial({ color: tint(g) })
    const sleeve = new T.Mesh(plane, cover)
    sleeve.scale.set(1.675, 2.53, 1)
    sleeve.position.set(0, 1.285, depth / 2 + 0.001)
    root.add(sleeve)
    root.traverse((n) => (n.userData.index = i))
    const originalSpine = spine.map
    let originalFront: T.Texture | null = null
    // Keep originals available if the network fails or the user switches
    // artwork off. A spine-out case only downloads its front as it approaches.
    let frontUrl = '',
      spineUrl = '',
      wantFront = '',
      frontVisible = !spines
    let cancelFront = () => {},
      cancelSpine = () => {}
    let scannedRatio: number | undefined
    function resizeCase() {
      root.scale.y = frontUrl || spineUrl ? caseHeightScale(g.platform, scannedRatio) : 1
    }
    function replace(edge: boolean, url: string) {
      if (url === (edge ? spineUrl : frontUrl)) return
      const material = edge ? spine : cover
      const base = edge ? originalSpine : originalFront
      if (edge) {
        cancelSpine()
        spineUrl = url
      } else {
        cancelFront()
        frontUrl = url
        scannedRatio = undefined
      }
      resizeCase()
      if (material.map !== base) material.map?.dispose()
      material.map = base
      material.needsUpdate = true
      render()
      if (!url) return
      const medium = new Image()
      const cancel = loadArtworkImage(
        medium,
        url,
        () => {
          if (destroyed || objects.get(i)?.root !== root) return
          if (!edge) {
            scannedRatio = medium.naturalWidth / medium.naturalHeight
            resizeCase()
          }
          material.map = artTexture(medium, edge)
          material.needsUpdate = true
          render()
        },
        () => {},
        i === index.current,
      )
      if (edge) cancelSpine = cancel
      else cancelFront = cancel
    }
    const showFront = () => {
      if (frontVisible) return
      frontVisible = true
      replace(false, wantFront)
    }
    const stop = observeArt(g, (art) => {
      wantFront = art.images.front?.url || ''
      if (frontVisible) replace(false, wantFront)
      replace(true, art.images.spine?.url || '')
    })
    const disposeArt = () => {
      stop()
      cancelFront()
      cancelSpine()
      if (cover.map !== originalFront) originalFront?.dispose()
      if (spine.map !== originalSpine) originalSpine?.dispose()
    }
    objects.set(i, { root, cover, body, shade, spine, disposeArt, showFront })
    const img = g.cover.startsWith('art:') ? atlas : new Image()
    const paint = () => {
      if (destroyed || objects.get(i)?.root !== root) return
      cover.color.set('#fff')
      originalFront = makeCover(g, img)
      originalFront.minFilter = T.LinearFilter
      originalFront.generateMipmaps = false
      if (!cover.map) cover.map = originalFront
      cover.needsUpdate = true
      render()
    }
    if (!g.cover || (img.complete && img.naturalWidth)) paint()
    else {
      img.addEventListener('load', paint, { once: true })
      img.addEventListener('error', paint, { once: true })
      if (img !== atlas) img.src = g.cover
    }
  }
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
  let focus = spines && !reduced ? 0 : 1
  let pos = index.current,
    frame = 0,
    last = 0,
    targetTilt = 0,
    tilt = 0
  function render() {
    if (!frame && !destroyed) frame = requestAnimationFrame(draw)
  }
  function draw(t: number) {
    frame = 0
    const dt = Math.min(0.06, (t - last) / 1000)
    last = t
    const f = reduced ? 1 : 1 - Math.exp(-11 * dt)
    const len = games.length
    const delta = index.current - pos
    const distance = delta - Math.round(delta / len) * len
    // Jump directly to distant games without loading hundreds of intermediate covers.
    if (spines && !reduced) {
      // Return the previous case, slide the row, then pull the new case clear before turning it.
      if (Math.abs(distance) > 0.001) {
        focus = Math.max(0, focus - dt * 4.2)
        if (!focus) pos = Math.abs(distance) > 5 ? index.current : pos + distance * Math.min(1, dt * 22)
        if (Math.abs(index.current - pos - Math.round((index.current - pos) / len) * len) < 0.015)
          pos = index.current
      } else focus = Math.min(1, focus + dt * 2.95)
    } else pos = reduced || Math.abs(distance) > 5 ? index.current : pos + distance * f
    tilt += (targetTilt - tilt) * f
    if (Math.abs(distance) < 0.001) pos = index.current
    if (Math.abs(targetTilt - tilt) < 0.001) tilt = targetTilt
    const center = Math.round(pos)
    const radius = spines
      ? Math.min(20, Math.ceil(camera.aspect * 5.7) + 1)
      : Math.min(8, Math.ceil(camera.aspect * 2) + 1)
    const visible = new Map<number, number>()
    if (bookcase) {
      const first = Math.floor(index.current / (columns * 2)) * columns * 2
      for (let i = first; i < Math.min(len, first + columns * 2); i++) visible.set(i, i - first)
    } else {
      for (
        let n = -Math.min(radius, Math.floor((len - 1) / 2));
        n <= Math.min(radius, Math.floor(len / 2));
        n++
      ) {
        visible.set((((n + center) % len) + len) % len, center + n - pos)
      }
    }
    for (const i of objects.keys()) if (!visible.has(i)) clear(i)
    for (const [i, d] of visible) {
      if (!objects.has(i)) add(i)
      const o = objects.get(i)!
      if (bookcase) {
        const weight = Math.max(0, 1 - Math.abs(i - pos))
        const col = (d % columns) - (columns - 1) / 2
        o.root.position.set(col * 1.95, d >= columns ? 0 : 3.1, weight * 0.6 - 0.13)
        o.root.rotation.y = -col * 0.075 + weight * (tilt + 0.17)
        o.cover.color.setScalar(0.71 + 0.29 * weight)
      } else if (spines) {
        if (Math.abs(d) < 1.15) o.showFront()
        const slide = T.MathUtils.smoothstep(focus, 0, 0.58)
        const turn = T.MathUtils.smoothstep(focus, 0.32, 1)
        const focused = Math.abs(d) < 0.001
        const gap = 0.83 * T.MathUtils.smoothstep(focus, 0.15, 0.65)
        o.root.position.set(
          d * 0.405 + (focused ? 0 : Math.sign(d) * gap),
          0,
          -1.11 + (focused ? slide * 1.82 : 0),
        )
        o.root.rotation.y = Math.PI / 2 + (focused ? turn * (0.13 + tilt * 0.55 - Math.PI / 2) : 0)
        o.cover.color.setScalar(1)
      } else {
        const dist = Math.abs(d)
        const weight = Math.max(0, 1 - dist)
        o.root.position.set(d * 1.98, 0, -0.85 * Math.min(1, dist) - 0.34 * dist)
        o.root.rotation.y = -0.9 * Math.max(-1, Math.min(1, d)) + weight * (tilt + 0.14)
        o.cover.color.setScalar(0.46 + 0.54 * weight)
      }
    }
    renderer.render(scene, camera)
    if (pos !== index.current || tilt !== targetTilt || focus !== 1) render()
  }
  let start: number | null = null
  canvas.onpointerdown = (e) => {
    start = e.clientX
    canvas.setPointerCapture(e.pointerId)
  }
  canvas.onpointermove = (e) => {
    if (!reduced) {
      targetTilt = (e.offsetX / canvas.clientWidth - 0.5) * 0.49
      render()
    }
  }
  canvas.onpointerleave = () => {
    targetTilt = 0
    render()
  }
  canvas.onpointercancel = () => {
    start = null
  }
  canvas.onpointerup = (e) => {
    if (start === null) return
    const dx = e.clientX - start
    start = null
    if (Math.abs(dx) > 25) {
      select(index.current - Math.sign(dx))
      return
    }
    const ray = new T.Raycaster()
    ray.setFromCamera(
      new T.Vector2((2 * e.offsetX) / el.clientWidth - 1, 1 - (2 * e.offsetY) / el.clientHeight),
      camera,
    )
    const hit = ray
      .intersectObjects(
        [...objects.values()].map((o) => o.root),
        true,
      )
      .find((h) => (h.object as T.Mesh).material !== objects.get(h.object.userData.index)?.shade)
    const i = hit?.object.userData.index
    if (i === index.current) open(games[i])
    else if (i != null) select(i)
  }
  const observer = new ResizeObserver(resize)
  observer.observe(el)
  resize()
  return {
    render,
    dispose() {
      destroyed = true
      observer.disconnect()
      cancelAnimationFrame(frame)
      for (const i of objects.keys()) clear(i)
      box.dispose()
      plane.dispose()
      floor.material.dispose()
      surface.dispose()
      lip.material.dispose()
      shadow.dispose()
      back.dispose()
      panelTexture.dispose()
      metal.dispose()
      led.dispose()
      renderer.dispose()
      renderer.forceContextLoss()
      canvas.remove()
    },
  }
}

export default function Showroom({
  games,
  open,
  physical = false,
}: {
  games: Game[]
  open: (g: Game) => void
  physical?: boolean
}) {
  const [current, choose] = useState(0)
  const [fallback, setFallback] = useState(false)
  const [layout, setLayout] = useState<Layout>(() =>
    ['#spines', '#cases-spines'].includes(window.location.hash) ? 'Spines' : 'Carousel',
  )
  const i = Math.min(games.length - 1, current)
  const index = useRef(i)
  const host = useRef<HTMLDivElement>(null)
  const instance = useRef<ReturnType<typeof setup> | null>(null)
  const game = games[i]
  function select(n: number) {
    choose((n + games.length) % games.length)
  }
  useEffect(() => {
    index.current = i
    instance.current?.render()
  }, [i])
  useEffect(() => {
    if (!host.current || fallback) return
    try {
      instance.current = setup(host.current, games, index, select, open, layout)
    } catch {
      setFallback(true)
    }
    return () => {
      instance.current?.dispose()
      instance.current = null
    }
  }, [games, fallback, layout])
  return (
    <section
      className="showroom"
      aria-label="Game showroom"
      tabIndex={0}
      style={{
        background: 'radial-gradient(ellipse at 50% 64%,' + tint(game) + '52,transparent 64%),#15161a',
      }}
      onKeyDown={(e) => {
        if (e.target instanceof HTMLSelectElement) return
        if (e.key === 'ArrowRight') select(i + 1)
        if (e.key === 'ArrowLeft') select(i - 1)
      }}
    >
      <div
        className={'stage' + (layout === 'Bookcase' ? ' rack' : layout === 'Spines' ? ' spines' : '')}
        ref={host}
      >
        {fallback && (
          <button className="poster" onClick={() => open(game)}>
            <Cover g={game} />
          </button>
        )}
      </div>
      {games.length > 12 ? (
        <label className="jump">
          {physical ? 'Jump to case' : 'Jump to game'}
          <select
            aria-label={physical ? 'Jump to case' : 'Jump to game'}
            value={i}
            onChange={(e) => select(Number(e.target.value))}
          >
            {games.map((entry, j) => (
              <option key={entry.id} value={j}>
                {entry.title} · {entry.platform}
              </option>
            ))}
          </select>
        </label>
      ) : (
        <div className="direction">
          <Rotate3D />
          {fallback ? (
            'WebGL unavailable • 2D preview'
          ) : (
            <>
              Swipe<span> or select a case</span>
            </>
          )}
        </div>
      )}
      {!fallback && (
        <div className="view3d" role="group" aria-label="Showroom layout">
          {layouts.map(([label, Icon]) => (
            <button
              key={label}
              aria-label={label}
              title={label}
              aria-pressed={layout === label}
              onClick={() => setLayout(label)}
            >
              <Icon />
              <span>{label}</span>
            </button>
          ))}
        </div>
      )}
      <div className="controls">
        <button aria-label={physical ? 'Previous case' : 'Previous game'} onClick={() => select(i - 1)}>
          <ChevronLeft />
        </button>
        <div aria-live="polite">
          <small>
            {i + 1} / {games.length}
          </small>
          <button className="subtle" onClick={() => open(game)}>
            {game.title}
          </button>
          <div className="flex wrap">
            {physical ? <span>{game.genre}</span> : <Badge status={game.status} />}
            <span>{game.platform}</span>
            {!physical && hours(total(game))}
          </div>
        </div>
        <button aria-label={physical ? 'Next case' : 'Next game'} onClick={() => select(i + 1)}>
          <ChevronRight />
        </button>
      </div>
    </section>
  )
}
