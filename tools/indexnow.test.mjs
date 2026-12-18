import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { pathToFileURL } from 'node:url'
import { notify } from './indexnow.mjs'

const host = 'geojson-viewer.github.io'
const home = 'https://' + host + '/'
const tr = home + 'tr/'
const de = home + 'de/'
const key = (await readFile('src/indexnow.txt', 'utf8')).trim()
const keyLocation = home + key + '.txt'
const hash = value => createHash('sha256').update(value).digest('hex')
const pages = { [home]: hash('Home'), [tr]: hash('Türkçe') }

async function fixture(t) {
  const dir = await mkdtemp(join(tmpdir(), 'viewer-indexnow-'))
  t.after(() => rm(dir, { recursive: true, force: true }))
  const state = pathToFileURL(join(dir, 'last.json'))
  const posts = []
  const live = { key, pages, status: 200 }
  const request = async (url, options) => {
    assert.equal(options.redirect, 'error')
    if (url === keyLocation) return new Response(live.key)
    if (url.split('?')[0] === home + 'indexnow.json') return Response.json(live.pages)
    assert.equal(url, 'https://api.indexnow.org/IndexNow')
    assert.equal(options.method, 'POST')
    posts.push(JSON.parse(options.body))
    return new Response('', { status: live.status })
  }
  return { state, live, posts, run: (args, expected) => notify(args, { request, state, expected }) }
}

test('preview never submits or advances state, then notify only new, modified and removed URLs', async t => {
  const { state, live, posts, run } = await fixture(t)
  await run(['--live', '--dry-run'])
  assert.equal(posts.length, 0)
  await assert.rejects(readFile(state), { code: 'ENOENT' })
  live.status = 202
  await run(['--send'], hash(JSON.stringify(pages)))
  assert.deepEqual(posts, [{ host, key, keyLocation, urlList: [home, tr] }])
  await run(['--send'])
  assert.equal(posts.length, 1)
  live.status = 200
  live.pages = { ...pages, [tr]: hash('Updated'), [de]: hash('Deutsch') }
  await run(['--send'])
  assert.deepEqual(posts[1].urlList, [tr, de])
  live.pages = { ...pages, [tr]: hash('Updated') }
  await run(['--send'])
  assert.deepEqual(posts[2].urlList, [de])
  await run(['--send'])
  assert.equal(posts.length, 3)
  await run(['--all', '--send'])
  assert.deepEqual(posts[3].urlList, [home, tr])
})

test('a manual selection deduplicates URLs and keeps other changes pending', async t => {
  const { posts, run } = await fixture(t)
  await run(['--send', '--url', '/tr/', '--url', tr])
  assert.deepEqual(posts[0].urlList, [tr])
  await run(['--send'])
  assert.deepEqual(posts[1].urlList, [home])
})

test('reject unsafe input, wrong verification files and foreign URLs before posting', async t => {
  const { posts, live, state, run } = await fixture(t)
  await assert.rejects(run(['--dry-run', '--send']))
  await assert.rejects(run(['--send', '--url', 'https://example.org/']))
  await assert.rejects(run(['--send'], ''))
  live.key = 'unrelated'
  await assert.rejects(run(['--send']), /key mismatch/)
  live.key = key
  live.pages = { ...pages, ['https://example.org/']: hash('other site') }
  await assert.rejects(run(['--send']), /Invalid canonical/)
  live.pages = {}
  await assert.rejects(run(['--send']), /Missing homepage/)
  live.pages = pages
  await writeFile(state, JSON.stringify({ [home + '?private']: hash('invalid') }))
  await assert.rejects(run(['--send']), /Invalid canonical/)
  assert.equal(posts.length, 0)
})

test('an unsuccessful POST is never replayed or recorded as a success', async t => {
  const { live, state, posts, run } = await fixture(t)
  await writeFile(state, JSON.stringify({ [home]: pages[home] }))
  live.status = 429
  await assert.rejects(run(['--send']), /429/)
  assert.equal(posts.length, 1)
  assert.deepEqual(JSON.parse(await readFile(state)), { [home]: pages[home] })
})
