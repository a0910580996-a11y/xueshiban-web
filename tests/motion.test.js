import test from 'node:test'
import assert from 'node:assert/strict'
import {
  animateValue, cancelAllFlows, cancelFlow, clamp01, digitOffset, digitPlaces,
  easeOutCubic, formatFlowValue, lerp, mountMotion, mountNumberFlows, progressRatio,
  prefersReducedMotion, resetProgressMemory, roundTo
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
