import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { APP_VERSION, FRESHNESS_KEY, checkFreshness, nextFreshUrl, readLatestVersion, shouldReload } from '../freshness.js'

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8')
const versionFile = JSON.parse(readFileSync(new URL('../version.json', import.meta.url), 'utf8'))

function memoryStorage(seed = {}) {
  const data = { ...seed }
  return {
    getItem: key => (Object.hasOwn(data, key) ? data[key] : null),
    setItem: (key, value) => { data[key] = String(value) },
    data
  }
}

test('version.json 与 index.html、APP_VERSION 使用同一个发版号', () => {
  const tokens = [...html.matchAll(/\?v=([\w-]+)/g)].map(match => match[1])
  assert.ok(tokens.length > 0)
  assert.equal(new Set(tokens).size, 1)
  assert.equal(versionFile.version, tokens[0])
  assert.equal(APP_VERSION, tokens[0])
  assert.equal(APP_VERSION, '20270101-17')
})

test('线上版本与当前运行版本一致时不跳转', async () => {
  const calls = []
  const result = await checkFreshness({
    currentVersion: '20261231-17',
    fetchImpl: async (url, options) => {
      calls.push([url, options])
      return { ok: true, json: async () => ({ version: '20261231-17' }) }
    },
    location: { href: 'https://example.test/?archive=1#notices', replace: url => calls.push(['replace', url]) },
    sessionStorage: memoryStorage()
  })
  assert.equal(result.action, 'stay')
  assert.equal(calls[0][0], './version.json')
  assert.equal(calls[0][1].cache, 'no-store')
  assert.equal(calls.some(item => item[0] === 'replace'), false)
})

test('发现新版时生成保留 archive 与 hash 的 ?v=latest 地址', async () => {
  let replaced = ''
  const storage = memoryStorage()
  const href = 'https://example.test/xueshiban-web/?archive=1&foo=bar#notices/exam-1'
  assert.equal(
    nextFreshUrl(href, '20261231-18'),
    'https://example.test/xueshiban-web/?archive=1&foo=bar&v=20261231-18#notices/exam-1'
  )
  const result = await checkFreshness({
    currentVersion: '20261231-17',
    fetchImpl: async () => ({ ok: true, json: async () => ({ version: '20261231-18' }) }),
    location: { href, replace: url => { replaced = url } },
    sessionStorage: storage
  })
  assert.equal(result.action, 'reload')
  assert.equal(replaced, 'https://example.test/xueshiban-web/?archive=1&foo=bar&v=20261231-18#notices/exam-1')
  assert.equal(storage.getItem(FRESHNESS_KEY), '20261231-18')
})

test('同一目标版本只尝试刷新一次，避免 sessionStorage 死循环', async () => {
  let replaced = 0
  const storage = memoryStorage({ [FRESHNESS_KEY]: '20261231-18' })
  const result = await checkFreshness({
    currentVersion: '20261231-17',
    fetchImpl: async () => ({ ok: true, json: async () => ({ version: '20261231-18' }) }),
    location: { href: 'https://example.test/?archive=1#quiz', replace: () => { replaced += 1 } },
    sessionStorage: storage
  })
  assert.equal(result.action, 'skip-loop')
  assert.equal(replaced, 0)
  assert.equal(shouldReload({ current: '20261231-17', latest: '20261231-18', attempted: '20261231-18' }), false)
})

test('离线、超时或非 200 响应时静默跳过', async () => {
  const location = { href: 'https://example.test/#homeworks', replace: () => { throw new Error('should not replace') } }
  const offline = await checkFreshness({
    fetchImpl: async () => { throw new TypeError('Failed to fetch') },
    location,
    sessionStorage: memoryStorage()
  })
  const missing = await checkFreshness({
    fetchImpl: async () => ({ ok: false, status: 404, json: async () => ({}) }),
    location,
    sessionStorage: memoryStorage()
  })
  const invalid = await checkFreshness({
    fetchImpl: async () => ({ ok: true, json: async () => ({ version: '' }) }),
    location,
    sessionStorage: memoryStorage()
  })
  assert.equal(offline.action, 'skip')
  assert.equal(missing.action, 'skip')
  assert.equal(invalid.action, 'stay')
  assert.equal(readLatestVersion({ version: '20261231-17' }), '20261231-17')
  assert.equal(readLatestVersion({ version: 'bad version' }), '')
})
