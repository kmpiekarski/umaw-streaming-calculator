import { test, expect, type Page } from '@playwright/test'

// The three dollar amounts on the page, in order:
// existing DSP payment, Living Wage for Musicians Act payment, new total.
const amounts = (page: Page) => page.locator('main .text-2xl')
const streamsInput = (page: Page) =>
  page.getByRole('spinbutton', { name: 'Enter your monthly US streams' })

const errors: string[] = []

test.beforeEach(async ({ page }) => {
  errors.length = 0

  // Analytics and tag manager scripts are third-party: stub them so the test
  // checks only this app and never depends on (or reports to) outside services.
  await page.route(
    (url) => url.hostname !== 'localhost',
    (route) => route.fulfill({ status: 200, body: '' })
  )

  page.on('pageerror', (err) => errors.push(`pageerror: ${err.message}`))
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(`console: ${msg.text()}`)
  })

  await page.goto('/')
})

test.afterEach(() => {
  expect(errors, 'no JavaScript errors on the page').toEqual([])
})

test('page renders its content', async ({ page }) => {
  await expect(page).toHaveTitle('Living Wage for Musicians Act Calculator')
  await expect(page.getByText('#MakeStreamingPay')).toBeVisible()
  await expect(page.getByText('Streaming Royalty Calculator')).toBeVisible()
  await expect(streamsInput(page)).toBeVisible()
  await expect(page.getByText('Existing DSP Payment')).toBeVisible()
  await expect(page.getByText('Living Wage for Musicians Act')).toBeVisible()
  await expect(page.getByText('Your New Total:')).toBeVisible()
  await expect(page.getByText(/calculated by the Trichordist/)).toBeVisible()
  await expect(amounts(page)).toHaveText(['$0.00', '$0.00', '$0.00'])
})

test('images load', async ({ page }) => {
  for (const name of ['Spotify Logo', 'Make Streaming Pay logo']) {
    const img = page.getByRole('img', { name })
    await expect(img).toBeVisible()
    await expect
      .poll(() => img.evaluate((el: HTMLImageElement) => el.naturalWidth))
      .toBeGreaterThan(0)
  }
})

test('styles are applied', async ({ page }) => {
  // If Tailwind/PostCSS output is missing, the page falls back to black text
  // on a plain background; the heading should be white.
  await expect(page.locator('main')).toHaveCSS('color', 'rgb(255, 255, 255)')
})

// [streams typed, existing DSP, Living Wage Act, new total]
const cases: [string, string, string, string][] = [
  ['1', '$0.00', '$0.01', '$0.01'],
  ['1000', '$1.73', '$10.00', '$11.73'],
  ['10000', '$17.30', '$100.00', '$117.30'],
  ['123456789', '$213580.24', '$1234567.89', '$1448148.13'],
]

for (const [streams, dsp, act, total] of cases) {
  test(`calculates payouts for ${streams} streams`, async ({ page }) => {
    await streamsInput(page).pressSequentially(streams)
    await expect(amounts(page)).toHaveText([dsp, act, total])
  })
}

test('clearing the input resets the totals', async ({ page }) => {
  await streamsInput(page).pressSequentially('10000')
  await expect(amounts(page)).toHaveText(['$17.30', '$100.00', '$117.30'])
  await streamsInput(page).fill('')
  await expect(amounts(page)).toHaveText(['$0.00', '$0.00', '$0.00'])
})

test('only digits can be typed', async ({ page }) => {
  await streamsInput(page).pressSequentially('ab-5e.2')
  await expect(streamsInput(page)).toHaveValue('52')
  await expect(amounts(page)).toHaveText(['$0.09', '$0.52', '$0.61'])
})

test('layout fits the screen width', async ({ page }) => {
  await streamsInput(page).pressSequentially('123456789')
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth
  )
  expect(overflow, 'no horizontal scrolling').toBeLessThanOrEqual(0)
})
