import test from 'node:test'
import assert from 'node:assert/strict'
import { createSidebarController, sidebarTitle } from '../sidebar.js'

function fixture(saved = false) {
  let value = saved
  let panel, button
  const kind = { dataset: { kind: 'code' } }
  const classes = new Set()
  const writes = []
  const make = () => {
    panel = { hidden: false, scrollTop: 0, scrollLeft: 0, contains: () => false,
      parentElement: { classList: { toggle: (name, on) => on ? classes.add(name) : classes.delete(name) } } }
    button = { attrs: {}, title: '', setAttribute(key, val) { this.attrs[key] = val } }
  }
  make()
  const root = { querySelector: selector => ({
    '#study-sidebar': panel, '[data-action="toggle-sidebar"]': button, '[data-kind]': kind
  }[selector]) }
  const storage = { read: (key, fallback) => key === 'sidebar-hidden' ? value : fallback, write: (key, val) => { writes.push([key, val]); value = val } }
  return { root, storage, classes, writes, make, get panel() {return panel}, get button() {return button},
    clear() { panel = button = null } }
}

test('侧栏开关可逆，记录本地偏好、恢复目录滚动、不改其他状态', () => {
  const f = fixture()
  const c = createSidebarController(f.root, f.storage)
  c.sync()
  assert.equal(f.button.attrs['aria-expanded'], 'true')
  f.panel.scrollTop = 137
  c.toggle()
  assert.equal(f.panel.hidden, true)
  assert.equal(f.button.attrs['aria-label'], '显示侧边栏')
  assert.ok(f.classes.has('sidebar-is-hidden'))
  f.make() // simulate question navigation while collapsed
  c.sync()
  assert.equal(f.panel.hidden, true)
  c.toggle()
  assert.equal(f.panel.hidden, false)
  assert.equal(f.panel.scrollTop, 137)
  assert.equal(f.button.attrs['aria-expanded'], 'true')
  assert.equal(f.classes.has('sidebar-is-hidden'), false)
  assert.deepEqual(f.writes, [['sidebar-hidden', true], ['sidebar-hidden', false]])
})

test('恢复隐藏偏好；没有侧栏的考试与错误界面不触发开关', () => {
  const f = fixture(true)
  const c = createSidebarController(f.root, f.storage)
  c.sync()
  assert.equal(f.panel.hidden, true)
  f.clear()
  c.sync()
  c.toggle()
  assert.deepEqual(f.writes, [])
  assert.doesNotMatch(sidebarTitle('模拟考试', false), /toggle-sidebar/)
  assert.match(sidebarTitle('<题目>'), /&lt;题目&gt;/)
  assert.match(sidebarTitle('刷题'), /aria-controls="study-sidebar"/)
})
