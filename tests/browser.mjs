import { chromium, expect } from '@playwright/test'
import { artworkTests, hostedArtwork } from './artwork.mjs'
import { preview } from 'vite'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { cp, mkdir, mkdtemp, readFile } from 'node:fs/promises'
import path from 'node:path'

const browser = await chromium.launch({
  channel: process.env.CHROME_CHANNEL || undefined,
  args: ['--enable-unsafe-swiftshader'],
})
let server, child
const errors = []
async function setup(url) {
  const page = await browser.newPage({ viewport: { width: 1440, height: 940 } })
  page.setDefaultTimeout(7500)
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto(url)
  const click = (name) => page.getByRole('button', { name, exact: true }).click()
  const modal = page.getByRole('dialog')
  await expect(page.locator('.game')).toHaveCount(12)
  return { page, click, modal }
}

async function staticDemo() {
  server = await preview({ preview: { host: '127.0.0.1', port: 28371 } })
  const { page, click, modal } = await setup(server.resolvedUrls.local[0])
  await click('Showroom')
  await expect(page.locator('.stage canvas')).toBeVisible()
  await click('Next game')
  await expect(page.locator('.controls')).toContainText('Redline')
  await click('Bookcase')
  await expect(page.locator('.stage.rack canvas')).toBeVisible()
  await click('Spines')
  await expect(page.locator('.stage.spines canvas')).toBeVisible()
  await click('Next game')
  await expect(page.locator('.controls')).toContainText('Runekeep')
  await click('Carousel')
  await expect(page.locator('.controls')).toContainText('Runekeep')
  await click('Grid')
  const first = page.getByRole('button', { name: 'Open Afterglow' })
  await first.dragTo(page.getByRole('button', { name: 'Open Redline' }))
  await expect(page.locator('.game').first()).toContainText('Redline')
  await first.press('Alt+ArrowLeft')
  await expect(page.locator('.game').first()).toContainText('Afterglow')
  await click('Playing')
  await expect(page.locator('.game')).toHaveCount(3)
  await click('All games')
  await click('Add game')
  await modal.getByLabel('Title').fill('Orbit')
  await modal.getByRole('button', { name: 'Add game' }).click()
  await click('Log session')
  await modal.getByLabel('Session note').fill('Hidden ending')
  await modal.getByLabel('Hide as spoiler').check()
  await click('Save session')
  await expect(page.getByText('Hidden ending')).toHaveCount(0)
  await click('Reveal spoiler')
  await expect(page.getByText('Hidden ending')).toBeVisible()
  await click('Add review')
  await modal.getByLabel('Your review').fill('Worth the trip')
  await click('Save review')
  await click('4 stars')
  await click('Close dialog')
  await page.reload()
  await click('Open Orbit')
  await expect(modal).toContainText('Worth the trip')
  await expect(modal.getByRole('button', { name: '4 stars' })).toHaveAttribute('aria-pressed', 'true')
  await click('Edit game')
  await modal.getByLabel('Title').fill('Orbit II')
  await click('Save changes')
  await click('Close dialog')
  await click('New shelf')
  await modal.getByLabel('Shelf name').fill('Outer worlds')
  await modal.getByRole('checkbox', { name: /Orbit II/ }).check()
  await click('Save shelf')
  await expect(page.locator('.game')).toHaveCount(1)
  await click('Import games')
  await click('Remove sample games (12)')
  await click('Confirm')
  await expect(page.locator('.game')).toHaveCount(1)
  await click('Import games')
  await modal.locator('input[accept=".csv,.json"]').setInputFiles({
    name: 'titles.csv',
    mimeType: 'text/csv',
    buffer: Buffer.from('title\nA New Title\nOrbit II\n'),
  })
  await click('Confirm')
  await expect(page.locator('.game')).toHaveCount(3)
  await click('Import games')
  const download = page.waitForEvent('download')
  await click('Export backup')
  const backup = await (await download).path()
  await click('Close dialog')
  await click('Open A New Title')
  await click('Edit game')
  await click('Remove')
  await click('Confirm removal')
  await expect(page.locator('.game')).toHaveCount(2)
  await click('Import games')
  await modal.locator('input[accept=".csv,.json"]').setInputFiles({
    name: 'backup.json',
    mimeType: 'application/json',
    buffer: await readFile(backup),
  })
  await click('Confirm')
  await expect(page.locator('.game')).toHaveCount(3)
  await click('Pick for me')
  await click('View game')
  await click('Close dialog')
  await click('Year in review')
  await expect(page.locator('.metrics')).toContainText('1h')
  await page.setViewportSize({ width: 375, height: 812 })
  await click('Open navigation')
  await click('My library')
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(375)
  await click('Import games')
  await page.getByText('Paste game titles').click()
  await page.getByLabel('One title per line').fill('Alpha\nBeta\nGamma')
  await click('Preview import')
  await click('Confirm')
  await expect(page.locator('.game')).toHaveCount(6)
  await page.setViewportSize({ width: 1440, height: 940 })
  const sample = JSON.parse(await readFile(backup, 'utf8'))
  const base = sample.games[0]
  sample.games = Array.from({ length: 500 }, (_, i) => ({
    ...base,
    id: 'g' + i,
    title: 'Title ' + i,
    status: 'Unsorted',
    platform: 'Xbox 360',
    inventory: 'Locker ' + i,
    boxes: [
      {
        id: 'b' + Math.floor(i / 5),
        title: 'Pack ' + Math.floor(i / 5),
        platform: i < 250 ? 'Xbox 360' : 'Retro',
        edition: 'Test series',
        language: 'EN',
      },
    ],
  }))
  await click('Import games')
  await modal.locator('input[accept=".csv,.json"]').setInputFiles({
    name: 'large.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(sample)),
  })
  await click('Confirm')
  await expect(page.locator('.count')).toHaveText('500')
  await expect(page.locator('.game')).toHaveCount(60)
  await page.getByLabel('Search library').fill('Locker 499')
  await click('Open Title 499')
  await expect(modal).toContainText('Locker 499')
  await click('Edit game')
  await modal.getByLabel('Collection notes').fill('Replacement note')
  await click('Save changes')
  await expect(modal).toContainText('Replacement note')
  await click('Close dialog')
  await page.getByLabel('Search library').fill('')
  await click('Showroom')
  await page.getByLabel('Jump to game').selectOption('499')
  await expect(page.locator('.controls')).toContainText('Title 499')
  await click('Physical cases')
  await click('Bookcase')
  await page.getByLabel('Jump to case').selectOption('99')
  await expect(page.locator('.controls')).toContainText('Pack 99')
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await click('Spines')
  await click('Next case')
  await expect(page.locator('.controls')).toContainText('Pack 0')
  await page.getByLabel('Jump to case').selectOption('87')
  await expect(page.locator('.controls')).toContainText('Pack 87')
  await page.setViewportSize({ width: 375, height: 812 })
  const stage = page.locator('.stage.spines canvas')
  await expect(stage).toBeVisible()
  await stage.click()
  await expect(modal).toContainText('Pack 87')
  await click('Close dialog')
  await page.setViewportSize({ width: 1440, height: 940 })
  await click('Grid')
  await page.getByLabel('Case platform').selectOption('Retro')
  await expect(page.locator('.game')).toHaveCount(50)
  await click('Open case Pack 99')
  await expect(page.locator('.caseGame')).toHaveCount(5)
  await page.locator('.caseGame').last().click()
  await expect(modal).toContainText('Replacement note')
  await click('Close dialog')
  await click('Edit case')
  await modal.getByLabel('Case title').fill('New package')
  await click('Save case')
  await click('Open case New package')
  await click('Edit case')
  await click('Remove case')
  await click('Confirm removal')
  await expect(page.locator('.game')).toHaveCount(49)
  await click('My library')
  await expect(page.locator('.count')).toHaveText('500')
  await page.close()
  console.log('Static demo interactions passed.')
}

async function privateInstance() {
  // Always use a new disposable SQLite workspace. Never touch the owner's database.
  await mkdir('test-results', { recursive: true })
  const cwd = await mkdtemp(path.resolve('test-results/shelfshift-'))
  await cp('dist', path.join(cwd, 'dist'), { recursive: true })
  const executable = path.resolve(
    'target/debug/shelfshift' + (process.platform === 'win32' ? '.exe' : ''),
  )
  const bind = '127.0.0.1:28379'
  child = spawn(executable, [], {
    cwd,
    windowsHide: true,
    env: {
      ...process.env,
      BIND: bind,
      STEAM_API_KEY: '',
      STEAM_ID: '',
      APP_HOST: '',
      APP_PASSWORD: '',
    },
  })
  const line = await Promise.race([once(child.stdout, 'data'), once(child, 'exit')])
  if (!String(line[0]).includes('listening')) throw Error('Local Rust smoke test failed to start')
  const { page, click, modal } = await setup('http://' + bind)
  await click('Library settings')
  await expect(modal).toContainText('Rust server')
  await click('Sync now')
  await expect(modal).toContainText('Configure STEAM_ID')
  // Only the external-service success path is simulated.
  await page.route('**/api/steam', (route) =>
    route.fulfill({
      json: { response: { games: [{ name: 'Solstice', appid: 12, playtime_forever: 60 }] } },
    }),
  )
  const waitWrite = () =>
    page.waitForResponse((r) => r.request().method() === 'PUT' && r.status() === 204)
  await Promise.all([waitWrite(), click('Sync now')])
  await Promise.all([waitWrite(), modal.getByLabel('Sync on startup').check()])
  await click('Close dialog')
  await page.reload()
  await click('Open Solstice')
  await expect(modal).toContainText('1h played')
  await expect(page.getByRole('status')).toContainText('Checked 1 Steam games')
  await click('Close dialog')
  await hostedArtwork({ page, click })
  await page.close()
  console.log('Rust persistence and Steam controls passed.')
}

try {
  await staticDemo()
  await artworkTests(setup, server.resolvedUrls.local[0])
  if (process.argv.includes('--rust')) await privateInstance()
  expect(errors).toEqual([])
} finally {
  child?.kill()
  await server?.close()
  await browser.close()
}
