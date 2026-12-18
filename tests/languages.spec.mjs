import { readdirSync, readFileSync } from 'node:fs'
import { test, expect } from './runners/test.mjs'

// Partition the built locales, including English at the root, across existing jobs.
// Each generation still exercises all three engines for its share of languages.
const [part, total] = (process.env.GEOJSON_LOCALE_SHARD || '0/1').split('/').map(Number)
const locales = ['en', ...readdirSync('dist').filter(dir => /^[a-z]{2}$/.test(dir))].sort()
const sample = readFileSync('dist/assets/istanbul.geojson')
for (const lang of locales.filter((_, i) => i % total === part)) {
  test('localized file and editor · ' + lang, async ({ page }) => {
    const path = lang === 'en' ? '/' : '/' + lang + '/'
    await page.setViewportSize({ width: 360, height: 760 })
    await page.addInitScript(() => {
      delete Navigator.prototype.serviceWorker
      localStorage.setItem('analytics', 'deny')
    })
    await page.goto(path)
    const messages = JSON.parse(await page.locator('#messages').textContent())
    expect(messages.lang).toBe(lang)
    await expect(page.locator('html')).toHaveAttribute('lang', lang)
    await expect(page.locator('html')).toHaveAttribute('dir', ['ar', 'fa', 'he', 'ur'].includes(lang) ? 'rtl' : 'ltr')
    const active = page.locator('#language-list [aria-current]')
    await expect(active).toHaveAttribute('href', path)
    await expect(active).toHaveAttribute('lang', lang)
    await expect(page.locator('#languages span')).toHaveText(lang)
    const flag = page.locator('#languages img')
    await expect(flag).toHaveAttribute('src', await active.locator('img').getAttribute('src'))
    await flag.evaluate(image => image.decode())
    await expect(page.locator('#browse')).toContainText(messages.open)
    await page.locator('#drop .privacy').click()
    await page.locator('#preference').selectOption('none')
    await page.locator('#privacy-apply').click()
    await page.locator('#picker').setInputFiles({
      name: 'sample.geojson', mimeType: 'application/geo+json', buffer: sample,
    })
    await expect(page.locator('#count')).toContainText('6', { timeout: 15000 })
    await expect(page.locator('#layers span')).toHaveText(messages.none)
    await page.locator('#edit').click()
    await expect(page.locator('#editor-title')).toHaveText(messages.edit)
    await expect(page.locator('#edit-rows tr')).toHaveCount(6)
    await expect(page.locator('#apply')).toHaveText(messages.save)
    await expect(page.locator('#mini-map canvas').first()).toBeVisible()
    const overflow = await page.evaluate(async () => {
      await document.fonts.ready
      const dialog = document.querySelector('#editor')
      return Math.max(dialog.scrollWidth - dialog.clientWidth, document.body.scrollWidth - innerWidth)
    })
    expect(overflow).toBeLessThanOrEqual(1)
  })
}
