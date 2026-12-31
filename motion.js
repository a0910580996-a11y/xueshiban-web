// Lightweight motion helpers: number flow, progress fill, reduced-motion.
// Pure functions stay Node-testable; DOM mounting is a no-op without a document.

const sessions = new Map()
let lastProgress = null

export function prefersReducedMotion(query = globalThis.matchMedia) {
  try { return Boolean(query?.('(prefers-reduced-motion: reduce)')?.matches) } catch { return false }
}

export function clamp01(value) {
  const n = Number(value)
  if (!Number.isFinite(n)) return 0
  return Math.min(1, Math.max(0, n))
}

export function easeOutCubic(t) {
  const x = clamp01(t)
  return 1 - (1 - x) ** 3
}

export function lerp(from, to, t) {
  return from + (to - from) * clamp01(t)
}

export function roundTo(value, decimals = 0) {
  const factor = 10 ** Math.max(0, decimals)
  return Math.round((Number(value) || 0) * factor) / factor
}

export function formatFlowValue(value, { decimals = 0, suffix = '', prefix = '' } = {}) {
  const n = roundTo(value, decimals)
  const text = decimals > 0 ? n.toFixed(decimals) : String(Math.round(n))
  return `${prefix}${text}${suffix}`
}

export function progressRatio(value, max) {
  const top = Number(max)
  if (!Number.isFinite(top) || top <= 0) return 0
  return clamp01((Number(value) || 0) / top)
}

export function digitPlaces(value, minDigits = 1) {
  const n = Math.max(0, Math.floor(Math.abs(Number(value) || 0)))
  const width = Math.max(minDigits, String(n).length)
  const places = []
  for (let i = width - 1; i >= 0; i--) places.push(10 ** i)
  return places
}

// Continuous odometer offset for one place (1 = ones, 10 = tens, …).
export function digitOffset(value, place) {
  const v = Math.max(0, Number(value) || 0)
  const unit = Math.max(1, Number(place) || 1)
  if (unit === 1) return v % 10
  const digit = Math.floor(v / unit) % 10
  const lower = v % unit
  const roll = lower > unit - 1 ? lower - (unit - 1) : 0
  return digit + roll
}

export function cancelFlow(key) {
  const session = sessions.get(key)
  if (!session) return
  session.cancel()
  sessions.delete(key)
}

export function cancelAllFlows() {
  for (const key of [...sessions.keys()]) cancelFlow(key)
}

export function animateValue({
  from,
  to,
  duration = 520,
  reduced = false,
  ease = easeOutCubic,
  onUpdate,
  onDone,
  now = defaultNow,
  raf = defaultRaf,
  caf = defaultCaf
} = {}) {
  const startValue = Number(from) || 0
  const endValue = Number(to) || 0
  let frame = 0
  let stopped = false
  const finish = value => {
    if (stopped) return
    stopped = true
    onUpdate?.(value)
    onDone?.(value)
  }
  if (reduced || duration <= 0 || startValue === endValue) {
    finish(endValue)
    return { cancel() { stopped = true }, get stopped() { return stopped } }
  }
  const started = now()
  const tick = time => {
    if (stopped) return
    const t = clamp01((time - started) / duration)
    const value = lerp(startValue, endValue, ease(t))
    onUpdate?.(value)
    if (t < 1) frame = raf(tick)
    else finish(endValue)
  }
  frame = raf(tick)
  return {
    cancel() {
      if (stopped) return
      stopped = true
      if (frame) caf(frame)
    },
    get stopped() { return stopped }
  }
}

function defaultNow() {
  return typeof performance !== 'undefined' ? performance.now() : Date.now()
}
function defaultRaf(cb) {
  if (typeof requestAnimationFrame === 'function') return requestAnimationFrame(cb)
  return setTimeout(() => cb(defaultNow()), 16)
}
function defaultCaf(id) {
  if (typeof cancelAnimationFrame === 'function') cancelAnimationFrame(id)
  else clearTimeout(id)
}

function flowKey(el) {
  return el.dataset.flowKey || ''
}

function readFlow(el) {
  return {
    to: Number(el.dataset.flow),
    fromAttr: el.dataset.flowFrom,
    suffix: el.dataset.flowSuffix || '',
    decimals: Number(el.dataset.flowDecimals || 0) || 0,
    duration: Number(el.dataset.flowDuration || 520) || 520,
    digits: Number(el.dataset.flowDigits || 0) || 0,
    key: flowKey(el)
  }
}

function ensureFlowView(el, suffix) {
  el.classList.add('flow')
  let sr = el.querySelector(':scope > .flow-sr')
  let view = el.querySelector(':scope > .flow-view')
  if (!sr || !view) {
    const keep = [...el.childNodes].filter(node => node.nodeType === 1 && node.matches?.('small'))
    sr = el.ownerDocument.createElement('span')
    sr.className = 'visually-hidden flow-sr'
    view = el.ownerDocument.createElement('span')
    view.className = 'flow-view'
    view.setAttribute('aria-hidden', 'true')
    el.replaceChildren(sr, view, ...keep)
  }
  if (suffix && !el.querySelector(':scope > small') && !view.querySelector('.flow-suffix')) {
    const mark = el.ownerDocument.createElement('span')
    mark.className = 'flow-suffix'
    mark.textContent = suffix
    view.after(mark)
  }
  return view
}

function paintDigits(el, value, spec, reduced) {
  const label = formatFlowValue(value, spec)
  if (reduced || !el.ownerDocument?.createElement) {
    el.classList?.add('flow')
    const small = el.querySelector?.(':scope > small')
    if (small && el.ownerDocument) {
      el.replaceChildren(el.ownerDocument.createTextNode(formatFlowValue(value, { ...spec, suffix: '' })), small)
    } else el.textContent = label
    return
  }
  const view = ensureFlowView(el, spec.suffix)
  const sr = el.querySelector(':scope > .flow-sr')
  if (sr) sr.textContent = label
  const shown = roundTo(value, spec.decimals)
  const places = digitPlaces(shown, spec.digits || 1)
  const current = [...view.querySelectorAll(':scope > .flow-digit')]
  if (current.length !== places.length) {
    view.replaceChildren(...places.map(() => makeDigit(el.ownerDocument)))
  }
  ;[...view.querySelectorAll(':scope > .flow-digit')].forEach((digit, index) => {
    const offset = digitOffset(shown, places[index])
    digit.dataset.digit = String(Math.floor(offset) % 10)
    digit.dataset.roll = offset.toFixed(3)
  })
}

function makeDigit(doc) {
  const digit = doc.createElement('span')
  digit.className = 'flow-digit'
  const strip = doc.createElement('span')
  strip.className = 'flow-digit-strip'
  for (let n = 0; n <= 9; n++) {
    const cell = doc.createElement('span')
    cell.textContent = String(n)
    strip.append(cell)
  }
  digit.append(strip)
  return digit
}

export function mountNumberFlows(root, options = {}) {
  if (!root?.querySelectorAll) return
  const reduced = options.reduced ?? prefersReducedMotion(options.matchMedia)
  const clock = options.clock || {}
  for (const el of root.querySelectorAll('[data-flow]')) {
    const spec = readFlow(el)
    if (!Number.isFinite(spec.to)) continue
    const key = spec.key
    const previous = key ? sessions.get(key) : null
    previous?.cancel()
    const from = previous ? previous.value : (spec.fromAttr !== undefined && spec.fromAttr !== '' ? Number(spec.fromAttr) : spec.to)
    const start = Number.isFinite(from) ? from : spec.to
    let handle = { cancel() {} }
    const paint = value => {
      if (key) sessions.set(key, { value, cancel: () => handle.cancel() })
      paintDigits(el, value, spec, reduced)
      applyDigitRoll(el, reduced)
    }
    handle = animateValue({
      from: start,
      to: spec.to,
      duration: spec.duration,
      reduced: reduced || start === spec.to,
      onUpdate: paint,
      onDone: () => paint(spec.to),
      ...clock
    })
    if (key) sessions.set(key, { value: start, cancel: () => handle.cancel() })
    paint(reduced || start === spec.to ? spec.to : start)
  }
}

function applyDigitRoll() {}

export function mountProgress(root, options = {}) {
  if (!root?.querySelectorAll) return
  const reduced = options.reduced ?? prefersReducedMotion(options.matchMedia)
  const raf = options.raf || defaultRaf
  for (const fill of root.querySelectorAll('.quiz-progress-fill')) {
    const next = progressRatio(fill.dataset.progress, fill.dataset.progressMax)
    const from = lastProgress == null ? next : lastProgress
    fill.style.setProperty('--progress', String(reduced ? next : from))
    lastProgress = next
    if (reduced || from === next) {
      fill.style.setProperty('--progress', String(next))
      continue
    }
    raf(() => fill.style.setProperty('--progress', String(next)))
  }
}

export function resetProgressMemory() {
  lastProgress = null
}

export function mountMotion(root, options = {}) {
  mountNumberFlows(root, options)
  mountProgress(root, options)
}
