import { expect } from '@playwright/test'
import { readFile } from 'node:fs/promises'

// Synthetic image fixtures keep artwork tests offline and independent of real titles.
async function image(page, side) {
  return Buffer.from(
    await page.evaluate((side) => {
      const canvas = document.createElement('canvas')
      canvas.width = side === 'spine' ? 64 : 200
      canvas.height = 300
      const c = canvas.getContext('2d')
      c.fillStyle = { front: '#197756', spine: '#912633', box: '#1b3198' }[side]
      c.fillRect(0, 0, canvas.width, canvas.height)
      c.fillStyle = 'white'
      c.fillText(side, 12, 100)
      return canvas.toDataURL('image/png').split(',')[1]
    }, side),
    'base64',
  )
}

export async function artworkTests(setup, url) {
  const { page, click } = await setup(url)
  const controls = page.getByRole('dialog', { name: 'Artwork', exact: true })
  const close = () => controls.getByRole('button', { name: 'Close dialog' }).click()
  const toggle = page.getByRole('switch', { name: 'Real artwork' })
  const front = await image(page, 'front'),
    spine = await image(page, 'spine'),
    box = await image(page, 'box')
  const calls = []
  page.on('request', (req) => {
    if (req.url().includes('/api/art/')) calls.push(req.url())
  })
  await expect(toggle).not.toBeChecked()
  await click('Open Redline')
  await click('Artwork')
  for (const [side, buffer] of Object.entries({ front, spine, box })) {
    await click(side[0].toUpperCase() + side.slice(1))
    await controls
      .getByLabel('Upload ' + side)
      .setInputFiles({ name: side + '.png', mimeType: 'image/png', buffer })
    await expect(controls.locator('.artPreview img[data-ready=true]')).toBeVisible()
    await expect(controls.getByRole('status')).toContainText('Saved in this browser')
  }
  await click('View larger image')
  await expect(page.locator('.expandedArt img[data-ready=true]')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(controls).toBeVisible()
  await close()
  await click('Close dialog')
  await page.reload()
  const redline = page.getByRole('button', { name: 'Open Redline' })
  await expect(redline.locator('.realFront[data-ready=true]')).toBeVisible()
  await click('Physical cases')
  await expect(
    page.getByRole('button', { name: 'Open case Redline' }).locator('.realFront[data-ready=true]'),
  ).toBeVisible()
  await click('Showroom')
  await click('Spines')
  await expect(page.locator('.stage.spines canvas')).toBeVisible()
  await click('My library')
  await click('List')
  await toggle.click()
  await expect(redline.locator('.realFront')).toHaveCount(0)
  await click('Artwork settings')
  await page.getByLabel('Prefer box images in 2D views').check()
  await click('Enable uploaded art')
  await expect(redline.locator('.realBox[data-ready=true]')).toBeVisible()
  await click('Import games')
  const download = page.waitForEvent('download')
  await click('Export backup')
  const payload = await readFile(await (await download).path(), 'utf8')
  expect(payload).not.toContain('data:image')
  expect(payload).not.toContain('blob:')
  expect(payload).not.toContain('artwork')
  await click('Close dialog')
  await click('Artwork settings')
  await page.getByText('Manage saved artwork').click()
  await click('Remove saved artwork')
  await click('Confirm removal')
  await expect(toggle).not.toBeChecked()
  expect(calls).toHaveLength(0)
  await page.close()
  console.log('Offline front, spine and box uploads, local persistence and backup isolation passed.')
}

export async function hostedArtwork({ page, click }) {
  const front = await image(page, 'front'),
    spine = await image(page, 'spine'),
    box = await image(page, 'box')
  const controls = page.getByRole('dialog', { name: 'Artwork', exact: true })
  const toggle = page.getByRole('switch', { name: 'Real artwork' })
  const calls = []
  const requested = []
  await page.route('**/api/art/providers', (route) =>
    route.fulfill({
      json: {
        providers: [
          { id: 'launchbox', name: 'LaunchBox', available: true, detail: 'Test index ready' },
        ],
        credit: 'Test credits',
      },
    }),
  )
  await page.route('**/api/art/search', (route) => {
    const q = route.request().postDataJSON()
    calls.push(q)
    const result = {
      id: 'sample1',
      title: q.title,
      platform: q.platform,
      provider: 'launchbox',
      region: q.region,
      exact: q.title === 'Afterglow',
      source: 'https://gamesdb.launchbox-app.com/games/details/123',
      front: './art/launchbox/front.png',
      spine: './art/launchbox/spine.png',
      box: './art/launchbox/box.png',
    }
    return route.fulfill({ json: { matches: [result] } })
  })
  await page.route('**/art/launchbox/**', (route) => {
    const path = route.request().url()
    requested.push(path)
    return route.fulfill({
      contentType: 'image/png',
      body: path.endsWith('front.png') ? front : path.endsWith('spine.png') ? spine : box,
    })
  })
  await toggle.click()
  await page.getByLabel('Preferred region').selectOption('Europe')
  expect(calls).toHaveLength(0)
  await click('Enable database art')
  const game = page.getByRole('button', { name: 'Open Afterglow' })
  const redline = page.getByRole('button', { name: 'Open Redline' })
  await expect(game.locator('.realFront[data-ready=true]')).toBeVisible()
  await expect(redline.locator('.realFront')).toHaveCount(0)
  expect(calls[0]).toMatchObject({ provider: 'auto', region: 'Europe' })
  expect(calls[0]).not.toHaveProperty('inventory')
  await click('Open Redline')
  await click('Artwork')
  await click('Search')
  await click('Use all (3)')
  await expect(controls.getByText('Selected match')).toBeVisible()
  await expect(controls.locator('.artFacts .artLink')).toHaveAttribute(
    'href',
    'https://gamesdb.launchbox-app.com/games/details/123',
  )
  await controls.getByRole('button', { name: 'Close dialog' }).click()
  await click('Close dialog')
  await expect(redline.locator('.realFront[data-ready=true]')).toBeVisible()
  await click('Showroom')
  await click('Spines')
  await expect.poll(() => requested.some((url) => url.endsWith('spine.png'))).toBe(true)
  await click('Grid')
  await toggle.click()
  await expect(game.locator('.realFront')).toHaveCount(0)
  console.log('Mocked hosted artwork opt-in, match review and showroom requests passed.')
}
