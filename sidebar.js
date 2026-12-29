import { icon } from './icons.js?v=20261229-5'
import { escapeHtml as e } from './domain.js?v=20261229-5'

export function sidebarTitle(title, available = true) {
  const heading = `<h1 class="page-title">${e(title)}</h1>`
  if (!available) return heading
  return `<div class="sidebar-title-row">${heading}<button class="icon-button sidebar-toggle" type="button" data-action="toggle-sidebar" aria-controls="study-sidebar" aria-expanded="true" aria-label="隐藏侧边栏" title="隐藏侧边栏" aria-keyshortcuts="Control+Shift+S Meta+Shift+S">${icon('sidebar')}</button></div>`
}

// The toggle changes only the layout, never the current question, answer, or draft.
// Remember the current browser preference and the last visible scroll for each panel.
export function createSidebarController(root, storage) {
  let hidden = storage.read('sidebar-hidden', false) === true
  const offsets = new Map()
  const elements = () => ({
    panel: root.querySelector('#study-sidebar'),
    button: root.querySelector('[data-action="toggle-sidebar"]'),
    kind: root.querySelector('[data-kind]')?.dataset.kind
  })
  function sync(restore = false) {
    const { panel, button, kind } = elements()
    if (!panel || !button) return
    panel.hidden = hidden
    panel.parentElement.classList.toggle('sidebar-is-hidden', hidden)
    const label = hidden ? '显示侧边栏' : '隐藏侧边栏'
    button.setAttribute('aria-expanded', String(!hidden))
    button.setAttribute('aria-label', label)
    button.title = label
    if (restore && !hidden) {
      const offset = offsets.get(kind)
      if (offset) { panel.scrollTop = offset.top; panel.scrollLeft = offset.left }
    }
  }
  function toggle() {
    const { panel, button, kind } = elements()
    if (!panel || !button) return
    if (!hidden) {
      offsets.set(kind, { top: panel.scrollTop, left: panel.scrollLeft })
      // A keyboard shortcut must not leave focus inside a newly hidden panel.
      if (panel.contains(root.ownerDocument?.activeElement)) button.focus({ preventScroll: true })
    }
    hidden = !hidden
    storage.write('sidebar-hidden', hidden)
    sync(true)
  }
  return { sync, toggle }
}
