// Deterministic vector posters keep offline imports colorful without external image requests.
export function paintPoster(c: CanvasRenderingContext2D, title: string) {
  let seed = 2166136261
  for (const letter of title) seed = Math.imul(seed ^ letter.charCodeAt(0), 16777619) >>> 0
  const rand = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
  const colors = [
    ['#150f2d', '#3461a8', '#fc629d', '#ffcd64'],
    ['#151721', '#28284e', '#aa64e6', '#8bf9f1'],
    ['#102729', '#187a7a', '#f7a460', '#ffe1a1'],
    ['#291624', '#7e2e45', '#ef643e', '#fee595'],
    ['#141d34', '#274f78', '#61d9cb', '#fdf295'],
    ['#311334', '#6d2190', '#f45578', '#ffeeac'],
    ['#0c182d', '#495baf', '#adcfeb', '#fbfcfc'],
    ['#191c24', '#4c3988', '#f56d99', '#e9d8c6'],
  ]
  const [ink, mid, bright, cream] = colors[Math.floor(rand() * colors.length)]
  const circle = (x: number, y: number, r: number, color: string) => {
    c.beginPath()
    c.arc(x, y, r, 0, Math.PI * 2)
    c.fillStyle = color
    c.fill()
  }
  const sky = c.createLinearGradient(0, 0, 0, 576)
  sky.addColorStop(0, ink)
  sky.addColorStop(0.55, mid)
  sky.addColorStop(1, bright)
  c.fillStyle = sky
  c.fillRect(0, 0, 384, 576)
  for (let i = 0; i < 190; i++) circle(rand() * 384, rand() * 430, rand() * 1.7, '#fffa')
  const theme = Math.floor(rand() * 4)
  const x = 85 + rand() * 200
  if (theme === 0) {
    // Paper-cut peaks with a disc of sun and mist between the ridges.
    circle(x, 304, 108, cream)
    for (let i = 0; i < 5; i++) {
      const y = 320 + i * 52
      c.beginPath()
      c.moveTo(-20, 576)
      for (let j = 0; j <= 24; j++)
        c.lineTo(j * 18 - 15, y - rand() * 45 - Math.cos(j / 4 + i * 3) * 50)
      c.lineTo(420, 576)
      c.closePath()
      c.fillStyle = [bright, mid, ink, mid, ink][i]
      c.fill()
    }
  } else if (theme === 1) {
    // Planets and sloping orbital paths.
    const planet = c.createLinearGradient(80, 198, 301, 510)
    planet.addColorStop(0, cream)
    planet.addColorStop(0.3, bright)
    planet.addColorStop(0.76, ink)
    c.translate(185, 374)
    c.rotate(-0.43 - rand() * 0.22)
    c.strokeStyle = cream
    c.lineWidth = 2
    for (let i = 0; i < 4; i++) {
      c.beginPath()
      c.ellipse(0, 0, 213 + 13 * i, 41 + i * 5, 0, Math.PI, 2 * Math.PI)
      c.stroke()
    }
    c.fillStyle = planet
    c.beginPath()
    c.arc(0, 0, 130, 0, Math.PI * 2)
    c.fill()
    const shade = c.createLinearGradient(0, -130, 0, 110)
    shade.addColorStop(0, cream)
    shade.addColorStop(0.3, bright)
    shade.addColorStop(0.95, ink)
    c.fillStyle = shade
    c.fill()
    for (let i = 0; i < 4; i++) {
      c.beginPath()
      c.ellipse(0, 0, 213 + 13 * i, 41 + i * 5, 0, 0, Math.PI)
      c.stroke()
    }
    circle(153, -93, 15, cream)
    c.resetTransform()
  } else if (theme === 2) {
    // Geometric prism with an ascending trail.
    for (let i = 0; i < 13; i++) {
      const j = 12 - i
      c.beginPath()
      c.moveTo(20, 410 + j * 14)
      c.lineTo(192, 190 + j * 14)
      c.lineTo(364, 410 + j * 14)
      c.strokeStyle = [ink, mid, cream, bright][Math.floor(i / 3) % 4]
      c.lineWidth = 8
      c.stroke()
    }
    circle(192, 368, 39, cream)
  } else {
    // Retro horizon and vanishing-point grid.
    circle(192, 340, 132, cream)
    for (let i = 0; i < 8; i++) {
      c.fillStyle = bright
      c.fillRect(56, 300 + i * 14, 275, i + 1)
    }
    c.fillStyle = ink
    c.fillRect(0, 390, 384, 186)
    c.lineWidth = 1.5
    c.strokeStyle = bright
    for (let i = -9; i <= 9; i++) {
      c.beginPath()
      c.moveTo(192 + i * 9, 390)
      c.lineTo(192 + i * 75, 576)
      c.stroke()
    }
    for (let i = 0; i < 9; i++) {
      c.beginPath()
      c.moveTo(0, 390 + i * i * 3)
      c.lineTo(384, 390 + i * i * 3)
      c.stroke()
    }
  }
  c.fillStyle = '#fffa'
  for (let i = 0; i < 1600; i++) c.fillRect(rand() * 384, rand() * 576, 0.55, 0.55)
  const words =
    title
      .toUpperCase()
      .match(/.{1,14}(?:\s|$)|.{1,14}/g)
      ?.map((s) => s.trim())
      .filter(Boolean) ?? []
  const lines = words.slice(0, 3)
  if (words.length > 3) lines[2] = lines[2].slice(0, 12) + '…'
  c.textAlign = 'center'
  const size = lines.length >= 3 ? 48 : 64
  c.font = '900 ' + size + 'px Arial, sans-serif'
  c.fillStyle = '#fff9ee'
  c.shadowBlur = 10
  c.shadowColor = ink
  lines.forEach((s, i) => c.fillText(s, 192, 32 + size * (i + 0.83), 342))
}
