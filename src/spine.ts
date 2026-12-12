import type { Game } from './library'
import { tint } from './ui'
function platformBand(platform: string) {
  if (platform.startsWith('Xbox')) return ['#177140', platform === 'Xbox 360' ? '360' : 'XBOX']
  if (platform.startsWith('PlayStation'))
    return ['#1a52a4', platform.replace('PlayStation ', 'PS').toUpperCase()]
  if (platform.includes('Nintendo'))
    return ['#c72f35', platform.replace(/^(New )?Nintendo /, '').toUpperCase()]
  if (platform === 'PC' || platform === 'Steam Deck')
    return ['#22526b', platform === 'PC' ? 'PC' : 'DECK']
  return ['#6c4673', platform.toUpperCase().slice(0, 7)]
}

export function paintSpine(c: CanvasRenderingContext2D, g: Game, index: number) {
  const [band, tag] = platformBand(g.platform)
  const hue = tint(g)
  const light = index % 4 === 2 || index % 5 === 1
  const ink = light ? '#18191d' : '#fff9ec'
  c.fillStyle = hue
  c.fillRect(0, 0, 112, 768)
  c.fillStyle = light ? '#fffae5c4' : '#050612af'
  c.fillRect(0, 0, 112, 768)
  c.fillStyle = band
  c.fillRect(0, 0, 112, 85)
  c.fillStyle = '#fff'
  c.font = '900 33px Arial'
  c.textAlign = 'center'
  c.fillText(tag, 56, 55, 89)
  c.fillRect(9, 83, 94, 2)
  c.fillStyle = ink
  c.save()
  c.translate(56, 389)
  c.rotate(Math.PI / 2)
  const title = g.title.toUpperCase()
  const long = title.length > 24
  c.font = long ? 'bold 36px Arial' : 'bold 52px Arial'
  c.textBaseline = 'middle'
  if (long) {
    const gap = title.lastIndexOf(' ', Math.ceil(title.length * 0.57))
    const split = gap > title.length * 0.32 ? gap : Math.ceil(title.length / 2)
    c.fillText(title.slice(0, split), 0, -20, 547)
    c.fillText(title.slice(split).trim(), 0, 20, 547)
  } else c.fillText(title, 0, 0, 547)
  c.restore()
  c.font = 'bold 28px monospace'
  c.fillText(String(index + 1).padStart(3, '0'), 56, 738, 78)
  c.fillStyle = hue
  c.fillRect(25, 688, 62, 7)
  const sheen = c.createLinearGradient(0, 0, 112, 0)
  sheen.addColorStop(0, '#0009')
  sheen.addColorStop(0.05, '#fff5')
  sheen.addColorStop(0.19, '#fff0')
  sheen.addColorStop(0.85, '#0000')
  sheen.addColorStop(0.99, '#0007')
  c.fillStyle = sheen
  c.fillRect(0, 0, 112, 768)
}
