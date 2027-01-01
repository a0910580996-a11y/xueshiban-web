import test from 'node:test'
import assert from 'node:assert/strict'
import {
  animateValue, cancelAllFlows, cancelFlow, clamp01, digitOffset, digitPlaces,
  easeOutCubic, formatFlowValue, lerp, mountMotion, mountNumberFlows, progressRatio,
  prefersReducedMotion, resetProgressMemory, roundTo,
  SLIDE_EASE, SLIDE_MS, clearSlideRects, flipDelta, playSlidePill, rectsClose,
  rememberSlideRect, slideFrames, snapshotRect
} from '../motion.js'

test('缓动与数值格式保持单调、夹紧，并锁定位数后缀', () => {
  assert.equal(clamp01(-2), 0)
  assert.equal(clamp01(1.8), 1)
  assert.equal(easeOutCubic(0), 0)
  assert.equal(easeOutCubic(1), 1)
  assert.ok(easeOutCubic(0.5) > 0.5)
  assert.equal(lerp(0, 80, 0.25), 20)
  assert.equal(roundTo(12.345, 1), 12.3)
  assert.equal(formatFlowValue(7, { suffix: '%' }), '7%')
  assert.equal(formatFlowValue(87.2, { decimals: 1, suffix: '%' }), '87.2%')
  assert.equal(progressRatio(3, 12), 0.25)
  assert.equal(progressRatio(4, 0), 0)
  assert.deepEqual(digitPlaces(7, 2), [10, 1])
  assert.equal(digitOffset(87, 1), 7)
  assert.equal(digitOffset(87, 10), 8)
  assert.ok(digitOffset(9.4, 1) > 9)
  assert.equal(prefersReducedMotion(() => ({ matches: true })), true)
  assert.equal(prefersReducedMotion(() => { throw new Error('no media') }), false)
})

test('减弱动态效果时数字直接落位，不启动中间帧', () => {
  const frames = []
  const seen = []
  const handle = animateValue({
    from: 0,
    to: 64,
    duration: 400,
    reduced: true,
    raf: cb => { frames.push(cb); return 1 },
    onUpdate: value => seen.push(value)
  })
  assert.deepEqual(frames, [])
  assert.deepEqual(seen, [64])
  handle.cancel()
})

test('数字滚动可取消，后一次动画不会被前一次回写', async () => {
  const queue = []
  let now = 0
  const clock = {
    now: () => now,
    raf: cb => { queue.push(cb); return queue.length },
    caf: () => {}
  }
  const seen = []
  const first = animateValue({
    from: 0, to: 10, duration: 100, onUpdate: value => seen.push(['a', value]), ...clock
  })
  now = 40
  queue.shift()(now)
  first.cancel()
  const secondSeen = []
  animateValue({
    from: 4, to: 8, duration: 100, onUpdate: value => secondSeen.push(value), ...clock
  })
  now = 140
  while (queue.length) queue.shift()(now)
  assert.ok(seen.some(([, value]) => value > 0 && value < 10))
  assert.equal(secondSeen.at(-1), 8)
  assert.equal(seen.filter(([id]) => id === 'a').at(-1)[1] < 10, true)
})

function fakeRoot(nodes) {
  return { querySelectorAll: selector => nodes.filter(node => node.match?.(selector) || selector === '[data-flow]' && node.dataset?.flow != null || selector === '.quiz-progress-fill' && node.className === 'quiz-progress-fill') }
}

test('同一 flow key 快速重绘会取消上一次滚动，最终落到新值', () => {
  cancelAllFlows()
  const paints = []
  const make = (value, key) => ({
    dataset: { flow: String(value), flowKey: key, flowFrom: '0' },
    classList: { add() {} },
    querySelector: () => null,
    querySelectorAll: () => [],
    ownerDocument: undefined,
    set textContent(text) { paints.push(text) },
    get textContent() { return paints.at(-1) }
  })
  const first = make(12, 'quiz-index')
  mountNumberFlows(fakeRoot([first]), {
    reduced: false,
    clock: {
      now: () => 0,
      raf: () => 1,
      caf: () => {}
    }
  })
  const second = make(13, 'quiz-index')
  mountNumberFlows(fakeRoot([second]), { reduced: true })
  assert.equal(paints.at(-1), '13')
  cancelFlow('quiz-index')
})

test('进度条按比例写入，减弱动态时直接落到目标', () => {
  resetProgressMemory()
  const writes = []
  const fill = {
    className: 'quiz-progress-fill',
    dataset: { progress: '3', progressMax: '10' },
    style: { setProperty: (name, value) => writes.push([name, value]) }
  }
  mountMotion({
    querySelectorAll: selector => selector === '[data-flow]' ? [] : selector === '.quiz-progress-fill' ? [fill] : []
  }, { reduced: true })
  assert.deepEqual(writes.at(-1), ['--progress', '0.3'])
})

test('FLIP 计算跨项与 2×2 网格的位移缩放，滑动时长与缓动固定', () => {
  clearSlideRects()
  assert.equal(SLIDE_MS, 280)
  assert.equal(SLIDE_EASE, 'cubic-bezier(0.22, 1, 0.36, 1)')
  const row = flipDelta(
    { left: 12, top: 20, width: 80, height: 36 },
    { left: 112, top: 20, width: 100, height: 36 }
  )
  assert.deepEqual(row, { dx: -100, dy: 0, sx: 0.8, sy: 1 })
  const grid = flipDelta(
    { left: 16, top: 40, width: 160, height: 42 },
    { left: 184, top: 86, width: 160, height: 42 }
  )
  assert.equal(grid.dx, -168)
  assert.equal(grid.dy, -46)
  const frames = slideFrames(row)
  assert.equal(frames[0].transform, 'translate3d(-100px, 0px, 0) scale(0.8, 1)')
  assert.equal(frames[1].transform, 'translate3d(0, 0, 0) scale(1, 1)')
  assert.equal(slideFrames(row, { scale: false })[0].transform, 'translate3d(-100px, 0px, 0)')
  assert.equal(snapshotRect({ left: 1, top: 2, width: 0, height: 10 }), null)
  rememberSlideRect('modes', { left: 16, top: 40, width: 160, height: 42 })
  assert.equal(rectsClose({ left: 16.2, top: 40, width: 160, height: 42 }, { left: 16, top: 40, width: 160, height: 42 }), true)
})

test('减弱动态效果或位置未变时跳过胶囊滑动，正常切换调用 WAAPI', () => {
  const calls = []
  const pill = {
    getAnimations: () => [],
    animate: (...args) => { calls.push(args); return { cancel() {} } }
  }
  const from = { left: 10, top: 8, width: 72, height: 36 }
  const to = { left: 90, top: 8, width: 72, height: 36 }
  assert.equal(playSlidePill(pill, from, to, { reduced: true }), null)
  assert.equal(playSlidePill(pill, from, from, { reduced: false }), null)
  assert.equal(calls.length, 0)
  playSlidePill(pill, from, to, { reduced: false })
  assert.equal(calls.length, 1)
  assert.equal(calls[0][1].duration, 280)
  assert.equal(calls[0][1].easing, 'cubic-bezier(0.22, 1, 0.36, 1)')
  assert.match(calls[0][0][0].transform, /translate3d\(-80px, 0px, 0\)/)
})

// Model the actual sibling layout used by the DOM renderer, not a text-only
// placeholder: flow-suffix sits next to flow-view, while digits sit inside it.
function flowDom(value, { small = false } = {}) {
  const doc = { createElement: () => node(), createTextNode: text => ({ nodeType: 3, textContent: String(text) }) }
  function node(tag = 'span') {
    return {
      tag, nodeType: 1, childNodes: [], parentNode: null, dataset: {}, attributes: {},
      className: '', ownerDocument: doc,
      classList: { add() {} },
      matches(selector) { return selector === 'small' ? this.tag === 'small' : this.className.split(' ').includes(selector.slice(1)) },
      setAttribute(key, val) { this.attributes[key] = val },
      removeAttribute(key) { delete this.attributes[key] },
      append(child) { child.parentNode = this; this.childNodes.push(child) },
      replaceChildren(...children) { this.childNodes.forEach(x => x.parentNode = null); this.childNodes = []; children.forEach(c => this.append(c)) },
      after(child) { const siblings = this.parentNode.childNodes; child.parentNode = this.parentNode; siblings.splice(siblings.indexOf(this) + 1, 0, child) },
      remove() { const siblings = this.parentNode.childNodes; siblings.splice(siblings.indexOf(this), 1); this.parentNode = null },
      querySelectorAll(selector) {
        const direct = selector.startsWith(':scope > ')
        const match = selector.replace(':scope > ', '')
        const children = this.childNodes.filter(c => c.nodeType === 1)
        return children.filter(c => c.matches(match)).concat(direct ? [] : children.flatMap(c => c.querySelectorAll(match)))
      },
      querySelector(selector) { return this.querySelectorAll(selector)[0] || null }
    }
  }
  const root = node('strong')
  root.dataset = { flow: String(value), flowFrom: '0', flowSuffix: '%' }
  if (small) {
    const mark = node('small')
    mark.textContent = '%'
    root.append(mark)
  }
  return root
}

test('正确率滚动连续绘制 0–100%，单位始终只出现一次，保留已有 small', () => {
  for (const rate of [0, 75, 100]) for (const small of [false, true]) {
    const el = flowDom(rate, { small })
    const queue = []
    const check = () => {
      const marks = el.querySelectorAll(':scope > .flow-suffix')
      const existing = el.querySelectorAll(':scope > small')
      assert.equal(marks.length + existing.length, 1)
      assert.equal((marks[0] || existing[0]).textContent, '%')
    }
    mountNumberFlows(fakeRoot([el]), {
      clock: { now: () => 0, raf: cb => { queue.push(cb); return queue.length }, caf() {} },
      reduced: false
    })
    check()
    for (let now = 16; queue.length; now += 16) {
      queue.shift()(now)
      check()
    }
    assert.equal(el.querySelector(':scope > .flow-sr').textContent, rate + '%')
  }
})
