import { spawnSync } from 'node:child_process'
import { createRequire } from 'node:module'
import { dirname, resolve } from 'node:path'

const require = createRequire(import.meta.url)
const targets = {
  current: 'noble',
  dialog: 'focal',
  win7: 'jammy',
  esr115: 'jammy',
  esr128: 'noble',
  shell: 'noble',
  esr140: 'noble',
  esr153: 'noble',
}

function runner(id) {
  if (!Object.hasOwn(targets, id)) throw Error('Unknown browser target: ' + id)
  const name = id === 'current' ? '@playwright/test' : 'pw-' + id
  const manifest = require.resolve(name + '/package.json')
  const { version } = require(manifest)
  return { version, directory: dirname(manifest) }
}

const [id, ...args] = process.argv.slice(2)
if (id === '--matrix') {
  // Derive image tags and engine versions from the exact installed packages.
  const include = Object.keys(targets).map(id => {
    const { directory, version } = runner(id)
    const fromTest = createRequire(resolve(directory, 'package.json'))
    const fromPlaywright = fromTest('./package.json').dependencies.playwright
      ? createRequire(fromTest.resolve('playwright/package.json')) : fromTest
    const core = dirname(fromPlaywright.resolve('playwright-core/package.json'))
    const { browsers } = require(resolve(core, 'browsers.json'))
    const label = ['chromium', 'firefox', 'webkit'].map(name => {
      const browser = browsers.find(browser => browser.name === name)
      return name + ' ' + browser.browserVersion.split('.').slice(0, name === 'webkit' ? 2 : 1).join('.')
    }).join(', ')
    return { id, label, image: 'v' + version + '-' + targets[id] }
  })
  console.log(JSON.stringify({ include }))
} else {
  const { directory } = runner(id)
  const groups = Object.keys(targets)
  const shard = process.env.ALL_LOCALES === 'true' ? '0/1' : groups.indexOf(id) + '/' + groups.length
  // Before 1.30 playwright-core looked up the runner relative to itself.
  // Retain pnpm's sibling link and avoid a second process for TS transforms.
  const legacy = id === 'dialog' || id === 'win7'
  const result = spawnSync(process.execPath, [
    ...(legacy ? ['--preserve-symlinks'] : []),
    resolve(directory, 'cli.js'), 'test', '--config', resolve('playwright.config.mjs'), ...args,
  ], {
    env: { ...process.env, GEOJSON_LOCALE_SHARD: shard, GEOJSON_RUNNER: directory, PW_DISABLE_TS_ESM: '1' },
    stdio: 'inherit',
  })
  if (result.error) throw result.error
  process.exitCode = result.status ?? 1
}
