import { icon } from './icons.js?v=20270101-12'
import { escapeHtml as e } from './domain.js?v=20270101-12'

export function sidebarTitle(title, available = true) {
  const heading = `<h1 class="page-title">${e(title)}</h1>`
  if (!available) return heading
  return `<div class="sidebar-title-row">${heading}<button class="icon-button sidebar-toggle" type="button" data-action="toggle-sidebar" aria-controls="study-sidebar" aria-expanded="true" aria-label="隐藏侧边栏" title="隐藏侧边栏" aria-keyshortcuts="Control+Shift+S Meta+Shift+S">${icon('sidebar')}</button></div>`
}

const SIDEBAR_MS = 280

function canAnimateSidebar() {
  return typeof requestAnimationFrame === 'function'
    && typeof matchMedia === 'function'
    && !matchMedia('(prefers-reduced-motion: reduce)').matches
}

// The toggle changes only the layout, never the current question, answer, or draft.
// Remember the current browser preference and the last visible scroll for each panel.
export function createSidebarController(root, storage) {
  let hidden = storage.read('sidebar-hidden', false) === true
  let motionTimer = 0
  const offsets = new Map()
  const elements = () => ({
    panel: root.querySelector('#study-sidebar'),
    button: root.querySelector('[data-action="toggle-sidebar"]'),
    kind: root.querySelector('[data-kind]')?.dataset.kind
  })
  function applyButton(button, nextHidden) {
    const label = nextHidden ? '显示侧边栏' : '隐藏侧边栏'
    button.setAttribute('aria-expanded', String(!nextHidden))
    button.setAttribute('aria-label', label)
    button.title = label
  }
  function sync(restore = false) {
    const { panel, button, kind } = elements()
    if (!panel || !button) return
    clearTimeout(motionTimer)
    panel.parentElement?.classList.remove?.('sidebar-is-leaving', 'sidebar-is-entering')
    panel.hidden = hidden
    panel.parentElement.classList.toggle('sidebar-is-hidden', hidden)
    applyButton(button, hidden)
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
    const collapsing = !hidden
    hidden = !hidden
    storage.write('sidebar-hidden', hidden)
    if (!canAnimateSidebar()) {
      sync(true)
      return
    }
    const layout = panel.parentElement
    clearTimeout(motionTimer)
    applyButton(button, hidden)
    if (collapsing) {
      layout.classList.add('sidebar-is-leaving')
      layout.classList.remove('sidebar-is-entering')
      motionTimer = setTimeout(() => {
        layout.classList.remove('sidebar-is-leaving')
        sync(false)
      }, SIDEBAR_MS)
      return
    }
    panel.hidden = false
    layout.classList.remove('sidebar-is-hidden', 'sidebar-is-leaving')
    layout.classList.add('sidebar-is-entering')
    const offset = offsets.get(kind)
    if (offset) { panel.scrollTop = offset.top; panel.scrollLeft = offset.left }
    motionTimer = setTimeout(() => layout.classList.remove('sidebar-is-entering'), SIDEBAR_MS)
  }
  return { sync, toggle }
}
