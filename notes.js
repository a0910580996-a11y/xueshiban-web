import { escapeHtml as e } from './domain.js?v=20270101-17'

export const NOTE_KEY = 'xueshiban:question-notes-v1'
export function readNotes(store = globalThis.localStorage) {
  try {
    const data = JSON.parse(store.getItem(NOTE_KEY) || '{}')
    if (data && typeof data === 'object' && !Array.isArray(data)) return Object.fromEntries(Object.entries(data).filter(([key, note]) => note && typeof note.text === 'string' && typeof note.title === 'string' && typeof note.subject === 'string'))
  } catch {}
  return {}
}
export function writeNote(store, context, text, now = Date.now()) {
  if (!context?.key) return false
  try {
    const notes = readNotes(store)
    if (text.trim()) notes[context.key] = { ...context, text: text.trim(), updated: now }
    else delete notes[context.key]
    store.setItem(NOTE_KEY, JSON.stringify(notes))
    return true
  } catch { return false }
}
// Only merge historical duplicate-note keys; keep all written text and original metadata.
export function migrateHistoryNotes(course, store = globalThis.localStorage) {
  if (course?.id !== 'gangyao') return false
  try {
    const raw = store.getItem(NOTE_KEY)
    const notes = JSON.parse(raw || '{}')
    if (!notes || typeof notes !== 'object' || Array.isArray(notes)) return false
    const valid = note => note && typeof note.text === 'string' && typeof note.title === 'string' && typeof note.subject === 'string'
    let changed = false
    for (const [id, q] of Object.entries(course.questions)) {
      const canonical = q.duplicateOf
      if (!canonical) continue
      const alias = 'quiz:gangyao:' + id
      const target = 'quiz:gangyao:' + canonical
      const prior = notes[alias]
      if (!valid(prior)) continue
      const existing = notes[target]
      if (existing && !valid(existing)) continue
      const text = existing?.text
        ? (existing.text === prior.text ? existing.text : existing.text + '\n\n【原重复题笔记】\n' + prior.text)
        : prior.text
      notes[target] = {
        ...(existing || prior), key: target, subject: course.subject,
        title: course.questions[canonical].stem, text,
        updated: Math.max(existing?.updated || 0, prior.updated || 0),
        mergedNotes: [...(existing?.mergedNotes || []), {...prior, key: alias}]
      }
      delete notes[alias]
      changed = true
    }
    // localStorage.setItem is atomic; if the write fails, old notes remain untouched.
    if (changed) store.setItem(NOTE_KEY, JSON.stringify(notes))
    return changed
  } catch { return false }
}

export function noteEntries(notes) {
  return Object.entries(notes).map(([key,note]) => ({...note,key})).sort((a,b) => (b.updated || 0) - (a.updated || 0))
}
export function noteContextPython(question) {
  return question ? { key: 'code:' + question.id, subject: 'Python · 编程题', title: question.id + ' ' + question.title, href: '#code/' + question.id } : null
}
export function noteContextQuiz(scope) {
  if (!scope?.id || !scope.canonicalId || !scope.course) return null
  const question = scope.course.questions[scope.canonicalId]
  if (!question) return null
  return { key: 'quiz:' + scope.course.id + ':' + scope.canonicalId, subject: scope.course.subject || scope.course.id, title: question.stem, href: '' }
}

let panel, editing, before, origin
const pencil = '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m4 16 12-12 4 4L8 20H4zM14 6l4 4"/></svg>'
function refreshButtons() {
  const notes = readNotes()
  for (const btn of document.querySelectorAll('[data-note-key]')) {
    const saved = Boolean(notes[btn.dataset.noteKey]?.text)
    btn.classList.toggle('has-note', saved)
    btn.innerHTML = pencil + (saved ? '题目笔记 · 已记' : '记笔记')
  }
  for (const btn of document.querySelectorAll('[data-note-list]')) btn.textContent = '我的笔记' + (Object.keys(notes).length ? ' · ' + Object.keys(notes).length : '')
}
function ensurePanel() {
  if (panel) return panel
  panel = document.createElement('dialog')
  panel.className = 'note-dialog'
  panel.setAttribute('aria-labelledby', 'note-heading')
  document.body.append(panel)
  panel.addEventListener('cancel', event => {
    event.preventDefault()
    if (saveCurrent()) panel.close()
  })
  panel.addEventListener('close', () => {
    editing = null
    refreshButtons()
    if (origin?.isConnected) origin.focus({preventScroll:true})
  })
  panel.addEventListener('click', event => {
    const btn = event.target.closest('[data-note-command]')
    if (!btn) return
    const command = btn.dataset.noteCommand
    if (command === 'close' && saveCurrent()) panel.close()
    if (command === 'list' && saveCurrent()) showList()
    if (command === 'edit') {
      const saved = readNotes()[btn.dataset.key]
      if (saved) showEditor({...saved,key:btn.dataset.key})
    }
    if (command === 'delete' && confirm('删除这条笔记？')) {
      const saved = readNotes()[btn.dataset.key]
      if (saved && writeNote(localStorage,{...saved,key:btn.dataset.key},'')) { refreshButtons(); showList() }
      else panel.querySelector('[role=status]').textContent = '保存失败，请检查浏览器存储空间。'
    }
  })
  panel.addEventListener('input', event => {
    if (event.target.id === 'note-text') {
      // Save immediately, including mobile IME composition updates. Keep the input if storage fails.
      saveCurrent()
    }
  })
  return panel
}
function openPanel(btn) {
  origin = btn
  ensurePanel()
  if (!panel.open) panel.showModal()
}
function saveCurrent() {
  if (!editing) return true
  const area = panel.querySelector('#note-text')
  if (!area) return true
  const value = area.value
  if (value === before) return true
  const ok = writeNote(localStorage, editing, value)
  panel.querySelector('[role=status]').textContent = ok ? '已保存到当前浏览器' : '保存失败，请检查浏览器存储空间后重试。'
  if (ok) { before = value; refreshButtons() }
  return ok
}
function header(title) {
  return `<header class="note-head"><h2 id="note-heading">${e(title)}</h2><button type="button" class="note-close" data-note-command="close" aria-label="关闭笔记">×</button></header>`
}
function showEditor(context) {
  editing = {key:context.key,subject:context.subject,title:context.title,href:context.href || ''}
  before = readNotes()[context.key]?.text || ''
  panel.innerHTML = header('题目笔记') + `<p class="note-subject">${e(context.subject)}</p><p class="note-title">${e(context.title)}</p><label class="visually-hidden" for="note-text">我的易错点</label><textarea id="note-text" rows="6" placeholder="记下易错点、解题思路或提醒自己的话…">${e(before)}</textarea><p class="note-status" role="status">输入时自动保存到当前浏览器</p><div class="note-footer"><button type="button" class="note-link" data-note-command="list">查看我的笔记</button><button type="button" class="button button--primary" data-note-command="close">完成</button></div>`
  panel.querySelector('#note-text').focus()
}
function showList() {
  editing = null
  const entries = noteEntries(readNotes())
  panel.innerHTML = header('我的笔记') + `<p class="note-status">共 ${entries.length} 条 · 仅保存在当前浏览器；清除网站数据或更换设备不会同步。</p><p role="status" class="note-status"></p><div class="note-entries">${entries.length ? entries.map(note => `<article class="note-entry"><p class="note-subject">${e(note.subject)}</p><h3>${e(note.title)}</h3><p class="note-content">${e(note.text)}</p><div class="note-entry-actions">${/^#code\/\d+-\d+$/.test(note.href || '') ? `<a class="note-link" href="${e(note.href)}">回到题目</a>` : ''}<button class="note-link" type="button" data-note-command="edit" data-key="${e(note.key)}">编辑</button><button class="note-link note-delete" type="button" data-note-command="delete" data-key="${e(note.key)}">删除</button></div></article>`).join('') : '<p class="note-empty">还没有笔记。在做题时点击「记笔记」，就能把易错点留在这里。</p>'}</div>`
  panel.querySelectorAll('a[href^="#code/"]').forEach(link => link.addEventListener('click', () => panel.close()))
  panel.querySelector('.note-close').focus()
}
export function mountNotes(container, context, {question = false} = {}) {
  if (!container) return
  const tools = document.createElement('div')
  tools.className = 'note-tools' + (question ? ' note-tools-question' : '')
  if (context) {
    const btn = document.createElement('button')
    btn.type = 'button'
    btn.dataset.noteKey = context.key
    btn.addEventListener('click', () => { openPanel(btn); showEditor(context) })
    tools.append(btn)
  }
  const list = document.createElement('button')
  list.type = 'button'
  list.dataset.noteList = ''
  list.addEventListener('click', () => { openPanel(list); showList() })
  tools.append(list)
  container.prepend(tools)
  refreshButtons()
}
