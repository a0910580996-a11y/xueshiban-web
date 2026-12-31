// Silent cache-busting check. GitHub Pages keeps index.html for 10 minutes, so a new
// deploy can leave phones on stale assets until this compares version.json and reloads once.
export const APP_VERSION = '20261231-16'
export const FRESHNESS_KEY = 'xueshiban:freshness'
export const VERSION_URL = './version.json'

export function readLatestVersion(payload) {
  const version = typeof payload?.version === 'string' ? payload.version.trim() : ''
  return /^[\w-]+$/.test(version) ? version : ''
}

export function nextFreshUrl(href, latest) {
  const url = new URL(href)
  url.searchParams.set('v', latest)
  return url.href
}

export function shouldReload({ current, latest, attempted }) {
  return Boolean(latest && current && latest !== current && attempted !== latest)
}

export async function checkFreshness({
  fetchImpl = globalThis.fetch,
  location = globalThis.location,
  sessionStorage = globalThis.sessionStorage,
  currentVersion = APP_VERSION,
  timeoutMs = 2500
} = {}) {
  if (typeof fetchImpl !== 'function' || !location?.href) return { action: 'skip' }
  const controller = typeof AbortController === 'function' ? new AbortController() : null
  const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null
  try {
    const response = await fetchImpl(VERSION_URL, { cache: 'no-store', signal: controller?.signal })
    if (!response?.ok) return { action: 'skip' }
    const latest = readLatestVersion(await response.json())
    if (!latest || latest === currentVersion) return { action: 'stay', latest: latest || currentVersion }
    let attempted = null
    try { attempted = sessionStorage?.getItem(FRESHNESS_KEY) ?? null } catch { attempted = null }
    if (!shouldReload({ current: currentVersion, latest, attempted })) return { action: 'skip-loop', latest }
    try { sessionStorage?.setItem(FRESHNESS_KEY, latest) } catch {}
    const next = nextFreshUrl(location.href, latest)
    location.replace(next)
    return { action: 'reload', latest, next }
  } catch {
    return { action: 'skip' }
  } finally {
    if (timer) clearTimeout(timer)
  }
}
