import { createHash } from 'node:crypto'
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import { setTimeout as wait } from 'node:timers/promises'
import { pathToFileURL } from 'node:url'
import { parseArgs } from 'node:util'

const host = 'geojson-viewer.github.io'
const origin = 'https://' + host + '/'
const endpoint = 'https://api.indexnow.org/IndexNow'
const repo = new URL('../', import.meta.url)
const stateFile = new URL('.cache/indexnow.json', repo)
const read = path => readFile(new URL(path, repo), 'utf8')

function parseSnapshot(text) {
  const pages = JSON.parse(text)
  if (!pages || typeof pages !== 'object' || Array.isArray(pages)) throw Error('Invalid IndexNow snapshot')
  for (const [url, digest] of Object.entries(pages)) {
    if (!url.startsWith(origin) || !/^(?:[a-z]{2}\/)?$/.test(url.slice(origin.length)) ||
        typeof digest !== 'string' || !/^[a-f0-9]{64}$/.test(digest)) {
      throw Error('Invalid canonical URL or page digest in the IndexNow snapshot')
    }
  }
  return pages
}

async function published(request, key, expected) {
  // Pages may have completed deployment while an edge still serves the old build.
  // Only retry these read-only checks. Never automatically replay a POST.
  const get = async path => {
    const response = await request(origin + path, {
      cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(10000),
    })
    if (response.status !== 200) throw Error('Pages returned HTTP ' + response.status + ' for ' + path)
    return response.text()
  }
  for (let attempt = 1; ; attempt++) {
    try {
      const text = await get('indexnow.json' + (expected ? '?v=' + expected : ''))
      if (expected && createHash('sha256').update(text).digest('hex') !== expected) {
        throw Error('The published snapshot does not match the tested build')
      }
      if (await get(key + '.txt') !== key) throw Error('Published IndexNow key mismatch')
      return text
    } catch (error) {
      if (!expected || attempt >= 5) throw error
      console.warn(error.message + '. Checking Pages again in 10 seconds.')
      await wait(10000)
    }
  }
}

async function save(pages, stateFile) {
  await mkdir(new URL('.', stateFile), { recursive: true })
  const temporary = new URL(stateFile.href + '.' + process.pid + '.tmp')
  await writeFile(temporary, JSON.stringify(pages, null, 2) + '\n')
  await rename(temporary, stateFile)
}

export async function notify(args, {
  request = fetch, state = stateFile, expected = process.env.INDEXNOW_EXPECTED_SHA256,
} = {}) {
  const { values } = parseArgs({ args, options: {
    send: { type: 'boolean' }, live: { type: 'boolean' }, all: { type: 'boolean' },
    'dry-run': { type: 'boolean' }, url: { type: 'string', multiple: true }, help: { type: 'boolean' },
  } })
  if (values.help) {
    console.log('node indexnow.mjs [--live] [--dry-run | --send] [--all | --url /tr/ --url /de/]')
    console.log('Default: preview dist locally. --live checks Pages. Only --send submits published URLs.')
    return
  }
  if (values.send && values['dry-run']) throw Error('Choose either --send or --dry-run')
  if (values.all && values.url) throw Error('Choose either --all or --url')
  if (expected !== undefined && !/^[a-f0-9]{64}$/.test(expected)) throw Error('Invalid expected snapshot digest')
  const key = (await read('src/indexnow.txt')).trim()
  if (!/^[a-f0-9]{32}$/.test(key)) throw Error('Invalid IndexNow key')
  const live = values.send || values.live
  const text = live ? await published(request, key, expected) : await read('dist/indexnow.json')
  const current = parseSnapshot(text)
  if (!current[origin]) throw Error('Missing homepage in the IndexNow snapshot')
  let previous = {}
  try {
    previous = parseSnapshot(await readFile(state, 'utf8'))
  } catch (error) {
    if (error.code !== 'ENOENT') throw error
  }

  // Keep removed URLs for one notification, then drop them from the accepted set.
  const known = new Set([...Object.keys(current), ...Object.keys(previous)])
  const selected = values.url?.map(value => {
    const url = value.startsWith('/') ? origin + value.slice(1) : value
    if (!known.has(url)) throw Error('Expected a known canonical URL on ' + host)
    return url
  })
  const urlList = selected ? [...new Set(selected)] :
    [...known].filter(url => values.all || current[url] !== previous[url])
  if (urlList.length > 10000) throw Error('IndexNow accepts at most 10,000 URLs per request')
  console.log(host, live ? '(published)' : '(local build)', urlList.length, 'URL(s)')
  for (const url of urlList) console.log(url)
  if (!values.send || !urlList.length) return

  const response = await request(endpoint, {
    method: 'POST', redirect: 'error', signal: AbortSignal.timeout(20000),
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
    body: JSON.stringify({ host, key, keyLocation: origin + key + '.txt', urlList }),
  })
  if (![200, 202].includes(response.status)) throw Error('IndexNow returned HTTP ' + response.status)
  console.log(response.status === 202 ? 'Accepted, key verification pending.' : 'Submission received.')
  for (const url of urlList) {
    if (current[url]) previous[url] = current[url]
    else delete previous[url]
  }
  await save(previous, state)
}

export function main() {
  notify(process.argv.slice(2)).catch(error => {
    console.error('IndexNow:', error.message)
    process.exitCode = 1
  })
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main()
