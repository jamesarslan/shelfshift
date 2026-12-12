// Deterministic vector posters keep offline imports colorful without external image requests.
export function paintPoster(c: CanvasRenderingContext2D, title: string) {
  c.save()
  title = title.normalize('NFC').trim() || 'Untitled'
  let seed = 2166136261
  for (const letter of title) seed = Math.imul(seed ^ letter.codePointAt(0)!, 16777619) >>> 0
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
    ['#17152a', '#7b3359', '#ec9b4c', '#fff1db'],
    ['#091e2b', '#08546e', '#53d69a', '#e6feaa'],
    ['#221834', '#334888', '#ed4267', '#ffe6ad'],
    ['#101f32', '#49908e', '#ff7153', '#fff1bb'],
    ['#140a2d', '#503799', '#26cdeb', '#fbf7c7'],
    ['#1a1025', '#951d3f', '#ff893c', '#fff195'],
    ['#181b21', '#254573', '#ec9756', '#ffecce'],
    ['#07152b', '#2c3b64', '#dc5da4', '#98fff1'],
  ]
  const [ink, mid, bright, cream] = colors[Math.floor(rand() * colors.length)]
  const circle = (x: number, y: number, r: number, color: string) => {
    c.beginPath()
    c.arc(x, y, r, 0, Math.PI * 2)
    c.fillStyle = color
    c.fill()
  }
  const shape = (path: string, color: string | CanvasGradient) => {
    c.fillStyle = color
    c.fill(new Path2D(path))
  }
  const stroke = (path: string, color: string, width: number) => {
    c.strokeStyle = color
    c.lineWidth = width
    c.stroke(new Path2D(path))
  }
  const box = (x: number, y: number, w: number, h: number, color: string | CanvasGradient) => {
    c.fillStyle = color
    c.fillRect(x, y, w, h)
  }
  const fade = (top: number, bottom: number, ...colors: string[]) => {
    const fill = c.createLinearGradient(0, top, 0, bottom)
    colors.forEach((v, i) => fill.addColorStop(i / (colors.length - 1), v))
    return fill
  }
  const glint = (x: number, y: number, r: number, color = cream) => {
    c.save()
    c.translate(x, y)
    c.scale(r, r)
    shape('M0 -1 Q.06 -.06 .68 0 Q.06 .06 0 1 Q-.06 .06 -.68 0 Q-.06 -.06 0 -1', color)
    c.restore()
  }
  const ridge = (top: number, amp: number, color: string) => {
    c.beginPath()
    c.moveTo(-20, 576)
    for (let i = 0; i < 19; i++)
      c.lineTo(i * 24 - 20, top - amp * (rand() * 0.65 + Math.cos(i * 0.59) * 0.4))
    c.lineTo(420, 576)
    c.closePath()
    c.fillStyle = color
    c.fill()
  }
  const sky = c.createLinearGradient(0, 0, 0, 576)
  sky.addColorStop(0, ink)
  sky.addColorStop(0.55, mid)
  sky.addColorStop(1, bright)
  c.fillStyle = sky
  c.fillRect(0, 0, 384, 576)
  for (let i = 0; i < 90; i++) circle(rand() * 384, rand() * 430, rand() * 1.7, '#fffa')
  const theme = Math.floor(rand() * 16)
  const x = 85 + rand() * 200
  c.save()
  if (rand() > 0.5) {
    c.translate(384, 0)
    c.scale(-1, 1)
  }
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
    c.translate(185, 374)
    c.rotate(-0.43 - rand() * 0.22)
    c.strokeStyle = cream
    c.lineWidth = 2
    for (let i = 0; i < 4; i++) {
      c.beginPath()
      c.ellipse(0, 0, 213 + 13 * i, 41 + i * 5, 0, Math.PI, 2 * Math.PI)
      c.stroke()
    }
    c.beginPath()
    c.arc(0, 0, 130, 0, Math.PI * 2)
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
  } else if (theme === 3) {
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
  } else if (theme === 4) {
    // Cascades. Mirror the lake in broken ribbons beneath the pine trees.
    circle(x, 297, 91, cream)
    ridge(346, 91, bright)
    ridge(389, 68, mid)
    box(0, 395, 384, 181, fade(395, 575, bright, mid, ink))
    for (let i = 0; i < 34; i++) {
      const y = 396 + i * 4
      box(x - 54 + rand() * 65, y, 14 + rand() * 67, 2 + rand() * 3, i < 19 ? cream : bright)
    }
    for (const [left, scale] of [
      [0, 1],
      [384, -1],
    ]) {
      c.save()
      c.translate(left, 0)
      c.scale(scale, 1)
      shape('M0 416 L83 445 129 493 263 576 H0Z', ink)
      for (let i = 0; i < 9; i++) {
        c.save()
        const h = (10 - i) * (17 + rand() * 12)
        c.translate(i * 17, 444 + i * 9)
        c.scale(h / 100, h / 100)
        shape(
          'M0 -100 L-14 -59 -6 -63 -20 -35 -10 -40 -24 -10 -3 -12 -3 0 3 0 3 -12 24 -10 10 -40 20 -35 6 -63 14 -59Z',
          ink,
        )
        c.restore()
      }
      c.restore()
    }
    stroke('M171 251 q12 -4 19 6 q7 -12 22 -13 M139 267 q9 -4 13 3 q8 -9 15 -7', ink, 3)
  } else if (theme === 5) {
    // Moonlit citadel with tiny windows, distant cliffs and a glowing arch.
    circle(202, 317, 126, cream)
    ridge(396, 69, bright)
    ridge(461, 94, mid)
    for (const [left, y, w] of [
      [49, 350, 28],
      [280, 322, 35],
      [109, 297, 39],
      [224, 286, 31],
      [155, 245, 58],
      [215, 349, 50],
      [78, 380, 42],
    ]) {
      box(left, y, w, 449 - y, ink)
      shape(`M${left - 6} ${y} l${w / 2 + 6} ${-w * 1.65} l${w / 2 + 6} ${w * 1.65}Z`, ink)
      box(left + w - 6, y + 2, 5, 423 - y, mid)
      for (let j = 0; j < 3; j++)
        box(left + 8 + j * 4, y + 11 + j * 22, 4, 10, rand() > 0.5 ? bright : cream)
    }
    shape('M-10 591 V515 L47 448 73 428 111 426 137 383 258 370 293 427 395 517 V591Z', ink)
    shape('M173 443 V412 Q193 371 213 412 V443 L268 576 H97Z', fade(400, 575, cream, bright, mid))
    for (let i = 0; i < 13; i++) box(166 - i * 5, 445 + i * 10, 54 + i * 10, 3 + i * 0.35, ink)
    glint(190, 415, 22)
  } else if (theme === 6) {
    // Neon city. Varied towers, television mast, hazy windows and a train viaduct.
    circle(254, 297, 77, bright)
    for (let layer = 0; layer < 2; layer++) {
      let left = -20
      while (left < 384) {
        const w = 17 + rand() * 43
        const top = 238 + rand() * 128 + layer * 74
        box(left, top, w, 550 - top, layer ? ink : mid)
        box(left, top, w, 4, layer ? bright : cream)
        if (rand() < 0.38) box(left + w * 0.55, top - 34, 2, 34, cream)
        for (let k = 0; k < 8; k++)
          if (rand() > 0.26)
            box(left + 4, top + 14 + k * 11, w * (rand() * 0.63 + 0.15), 3, k % 3 ? bright : cream)
        left += w + 2
      }
    }
    shape('M78 464 L133 185 144 185 181 464Z', ink)
    box(136, 140, 4, 58, ink)
    circle(138, 140, 6, cream)
    box(108, 242, 60, 23, ink)
    box(108, 246, 60, 5, bright)
    stroke('M0 425 L384 482', cream, 8)
    shape('M0 432 L384 490 V576 H0Z', ink)
    for (let i = 0; i < 17; i++) box(i * 25, 451 + i * 3.7, 17, 11, i % 4 ? bright : cream)
    stroke('M0 492 L384 550', mid, 8)
  } else if (theme === 7) {
    // Rally hairpin, striped curbs, speed lines and roadside marker posts.
    circle(126, 275, 78, cream)
    ridge(312, 69, bright)
    ridge(339, 61, mid)
    box(0, 356, 384, 220, bright)
    shape(
      'M126 356 C372 376 292 399 183 422 Q15 452 -55 576 H408 Q181 492 244 449 C354 389 388 362 126 356Z',
      ink,
    )
    stroke('M157 358 C375 380 295 402 223 431 Q123 474 173 589', cream, 5)
    stroke('M144 356 C352 375 289 398 174 420 Q27 448 -53 572', cream, 10)
    for (let i = 0; i < 7; i++) {
      const px = 372 - i * 13,
        y = 552 - i * 23
      box(px, y - 37 + i * 4, 7 - i * 0.6, 39 - i * 4, ink)
      box(px, y - 33 + i * 4, 7 - i * 0.6, 5, cream)
    }
    shape(
      'M0 419 L137 397 0 407Z M0 460 L80 430 0 440Z M384 252 L275 266 384 259Z M384 221 L233 245 384 231Z',
      cream,
    )
    stroke('M0 302 L56 335 67 334 M37 265 L82 302', ink, 11)
  } else if (theme === 8) {
    // Three curling breakers below a waning moon.
    circle(255, 259, 92, cream)
    circle(293, 234, 80, mid)
    for (let j = 0; j < 3; j++) {
      c.save()
      c.translate(-40 + j * 64, 90 + j * 74)
      c.scale(1 - j * 0.07, 1 - j * 0.07)
      shape(
        'M-200 395 C60 389 98 72 268 135 Q321 154 342 208 Q303 185 281 209 Q330 195 326 236 Q292 204 257 238 C200 314 444 357 584 235 V600 H-200Z',
        j === 0 ? bright : j === 1 ? mid : ink,
      )
      shape(
        'M96 241 Q255 34 342 208 Q298 184 281 209 Q332 195 326 236 Q295 203 261 238 Q279 199 308 218 Q286 189 252 226 Q245 198 263 173 Q178 181 96 241Z',
        cream,
      )
      stroke(
        'M-30 393 Q100 345 148 243 Q173 202 220 202 M281 319 Q356 359 461 307',
        j === 1 ? ink : cream,
        5,
      )
      for (let k = 0; k < 15; k++) circle(116 + rand() * 230, 85 + rand() * 75, rand() * 4, cream)
      c.restore()
    }
  } else if (theme === 9) {
    // Mirrored facets of an original chrome robot helmet.
    circle(192, 339, 151, bright)
    for (const sign of [-1, 1]) {
      c.save()
      c.translate(192, 0)
      c.scale(sign, 1)
      shape('M0 185 L72 203 109 268 111 336 145 298 136 425 64 505 0 536Z', ink)
      shape('M0 193 L61 211 93 258 81 274 28 268 0 302Z', fade(193, 298, cream, mid))
      shape('M92 272 L101 316 64 301 29 301 0 328 0 309 25 280Z', cream)
      shape('M0 353 L107 330 88 365 27 381Z', bright)
      shape('M19 356 L95 339 76 351 36 360Z', cream)
      shape('M0 374 L51 424 35 461 0 474Z M137 328 L121 402 65 452 58 423 103 377Z', mid)
      shape('M0 419 L19 447 0 439Z M0 482 L49 462 0 507Z', cream)
      stroke('M0 222 L35 226 52 246 M0 239 L25 242 34 253', ink, 6)
      c.restore()
    }
    glint(273, 348, 24)
  } else if (theme === 10) {
    // Aurora curtains around a lantern-lit tent.
    for (let i = 0; i < 17; i++) {
      c.save()
      c.translate(0, -i * 8)
      c.globalAlpha = 0.16 + i * 0.022
      stroke('M-50 448 Q76 213 150 351 C231 512 291 281 413 225', i % 5 ? bright : cream, 6)
      c.restore()
    }
    glint(x, 210, 21)
    ridge(405, 75, mid)
    ridge(455, 50, ink)
    shape('M75 515 L173 346 310 482 197 535Z', bright)
    shape('M75 515 L173 346 197 535Z', cream)
    shape('M116 518 L169 392 174 529Z', mid)
    shape('M173 346 L310 482 249 496Z', mid)
    stroke('M37 535 L178 331 M250 534 L167 329', cream, 2)
    for (let i = 0; i < 15; i++) circle(202 + rand() * 139, 320 + rand() * 177, rand() * 3, cream)
  } else if (theme === 11) {
    // A spaceplane climbs through a bank of illuminated cloud.
    circle(254, 278, 98, bright)
    for (let i = 0; i < 25; i++) {
      const px = rand() * 501,
        y = 259 + rand() * 299
      stroke(`M${px} ${y} l-59 70`, i % 3 ? mid : cream, 1 + rand() * 2)
    }
    shape('M0 532 L166 327 216 370 80 576 H0Z', bright)
    shape('M0 560 L175 340 207 361 54 576 H0Z', cream)
    shape(
      'M164 308 Q233 206 345 177 Q300 306 229 345 L225 427 193 464 186 365 132 318 39 322 71 287Z',
      ink,
    )
    shape('M152 306 L253 231 307 206 194 337Z', cream)
    shape('M194 337 L307 206 208 354Z M80 300 L147 300 139 307Z M209 377 L205 411 194 360Z', mid)
    circle(238, 277, 19, ink)
    circle(238, 277, 12, bright)
    glint(243, 271, 14)
    for (let j = 0; j < 12; j++)
      circle(11 + j * 36, 595 - rand() * 27, 20 + rand() * 41, j % 3 ? mid : ink)
  } else if (theme === 12) {
    // Floating bonsai island with roots, drifting stones and falls.
    circle(192, 322, 134, cream)
    for (let i = 0; i < 18; i++) {
      const px = rand() * 384,
        y = 375 + rand() * 180
      shape(`M${px} ${y} l17 -4 -6 21Z`, i % 2 ? mid : ink)
    }
    shape('M65 394 L108 356 229 352 319 386 279 434 234 443 171 524 143 457 97 439Z', ink)
    shape('M80 392 L108 356 229 352 309 384 161 410Z', bright)
    shape(
      'M131 392 H174 L158 576 H123Z M234 389 H253 L268 576 H228Z',
      fade(405, 575, cream, bright, mid),
    )
    shape(
      'M124 384 Q195 354 151 309 L103 267 154 289 191 331 222 303 236 248 237 307 202 348 Q204 371 235 380 L190 376 158 389Z',
      ink,
    )
    for (const [a, b, r] of [
      [106, 260, 32],
      [130, 244, 36],
      [163, 263, 27],
      [243, 251, 43],
      [270, 274, 31],
      [203, 247, 26],
      [181, 224, 31],
    ]) {
      circle(a, b, r, mid)
      circle(a - 4, b + 11, r * 0.86, ink)
    }
    for (let i = 0; i < 23; i++) circle(65 + rand() * 248, 195 + rand() * 122, rand() * 5, bright)
  } else if (theme === 13) {
    // Analog record label with a swinging tonearm.
    box(0, 314, 384, 262, bright)
    for (let i = 0; i < 8; i++) box(0, 340 + i * 30, 384, 6 + i * 2, mid)
    circle(164, 350, 158, ink)
    for (let j = 0; j < 17; j++) {
      c.beginPath()
      c.arc(164, 350, 65 + j * 5.2, 0, Math.PI * 2)
      c.lineWidth = 1.6
      c.strokeStyle = mid
      c.stroke()
    }
    shape('M164 350 L43 264 Q77 216 131 203Z M164 350 L250 474 Q206 498 169 499Z', '#ffffff21')
    circle(164, 350, 60, cream)
    circle(164, 350, 50, bright)
    circle(164, 350, 12, ink)
    circle(164, 350, 5, cream)
    stroke('M333 207 L316 333 245 397', ink, 23)
    stroke('M333 207 L316 333 245 397', cream, 10)
    circle(333, 207, 36, ink)
    circle(333, 207, 25, cream)
    circle(333, 207, 11, mid)
    shape('M212 409 L255 367 274 389 232 431Z', cream)
    glint(85, 256, 22)
  } else if (theme === 14) {
    // Balloon festival with alternating fabric gores.
    const balloon = (px: number, y: number, s: number) => {
      c.save()
      c.translate(px, y)
      c.scale(s, s)
      shape('M-29 86 C-49 57 -102 24 -102 -37 C-102 -172 102 -172 102 -37 C102 24 49 57 29 86Z', cream)
      for (const sign of [-1, 1]) {
        c.save()
        c.scale(sign, 1)
        shape('M0 -138 Q109 -113 31 84 L19 84 Q61 -82 0 -138Z', bright)
        shape('M0 -138 Q96 -97 24 84 H10 Q42 -83 0 -138Z', mid)
        stroke('M21 83 L15 114', ink, 4)
        c.restore()
      }
      box(-29, 82, 58, 10, ink)
      box(-19, 110, 38, 27, ink)
      c.restore()
    }
    balloon(50, 356, 0.36)
    balloon(331, 236, 0.31)
    balloon(195, 321, 1.08)
    ridge(520, 60, bright)
    ridge(554, 58, ink)
  } else {
    // Desert gateway and a long, ascending staircase.
    circle(192, 301, 109, cream)
    ridge(408, 67, bright)
    shape(
      'M0 455 H24 V426 H55 V396 H85 V367 H115 V337 H143 V299 H241 V337 H269 V367 H299 V396 H329 V426 H360 V455 H384 V576 H0Z',
      ink,
    )
    box(157, 311, 70, 89, bright)
    box(168, 322, 48, 53, cream)
    shape('M192 186 L215 230 192 274 169 230Z', ink)
    shape('M192 192 L209 229 192 240Z M192 264 L175 231 192 243Z', bright)
    glint(209, 222, 21)
    shape('M168 374 H216 L363 576 H21Z', fade(374, 576, cream, bright, mid))
    for (let i = 0; i < 12; i++) {
      const d = i * i * 1.61
      box(167 - 0.73 * d, 375 + d, 50 + 1.46 * d, 1 + i * 0.58, ink)
    }
    for (const px of [22, 362]) {
      box(px - 14, 380, 28, 180, ink)
      shape(`M${px} 394 q-26 -21 0 -63 q2 15 9 23 q17 25 -9 40Z`, bright)
      glint(px, 377, 20)
    }
  }
  c.restore()
  // Keep the text field dark even when an illustration reaches into it.
  box(0, 0, 384, 215, fade(0, 215, ink, ink + 'cb', ink + '00'))
  c.fillStyle = '#ffffff73'
  for (let i = 0; i < 320; i++) c.fillRect(rand() * 384, rand() * 576, 0.9, 0.9)
  c.textAlign = 'center'
  c.textBaseline = 'alphabetic'
  c.lineJoin = 'round'
  const words = title.toUpperCase().split(/\s+/u)
  const font = (size: number) => `900 ${size}px Arial, sans-serif`
  // Measure once at a reference size, then choose the largest whole-word fit.
  c.font = font(48)
  const widths = words.map((word) => c.measureText(word).width)
  const space = c.measureText(' ').width
  let lines: string[] = []
  let size = 68
  for (const candidate of [68, 59, 50, 45, 40, 36, 32, 28]) {
    size = candidate
    const maxWidth = (337 * 48) / size
    let used = 0
    lines = []
    for (let i = 0; i < words.length; i++) {
      if (used === 0 || used + space + widths[i] > maxWidth) {
        lines.push(words[i])
        used = widths[i]
      } else {
        lines[lines.length - 1] += ' ' + words[i]
        used += space + widths[i]
      }
    }
    if (lines.length <= 4 && lines.length * size <= 145 && widths.every((w) => w <= maxWidth * 1.12))
      break
  }
  if (lines.length > 4) lines = [...lines.slice(0, 3), lines[3] + '…']
  c.font = font(size)
  const start = 33 + Math.min(16, (148 - lines.length * size) * 0.22) + size * 0.82
  lines.forEach((s, i) => {
    const text = Array.from(s).length > 24 ? Array.from(s).slice(0, 23).join('') + '…' : s
    const y = start + i * size
    c.fillStyle = bright
    c.fillText(text, 193, y + 3, 342)
    c.fillStyle = '#fffbec'
    c.fillText(text, 192, y, 342)
  })
  c.restore()
}
