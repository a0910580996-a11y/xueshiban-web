import { CLASSES, escapeHtml as e, validateContent } from './domain.js?v=20270101-17'
import { SECTIONS, studentView, regions, detailView, navCounts, errorView, quizView } from './student-view.js?v=20270101-17'
import { archiveMode, pageHref, resolveQuizCourse } from './archive.js?v=20270101-17'
import { examIcs, remainingExamItems } from './exam-calendar.js?v=20270101-17'
import { initialQuiz, quizScope, migrateHistoryQuiz, migrateHistoryChapters, migrateHistoryReviewOrder, migrateMathMerged, summarize, beginRun, answerQuestion, answerPaperQuestion, revealOpen, hideOpen, rateFill, fillRating, finishRun, timeLeft, moveTo, resetPractice, selectQuizFile, studyCards, blockDone, blockIsPart, blockKey, reviewAfterPracticeAnswer, beginBlockRetry, resetFilePractice, markMistake, unmarkMistake, parentChapterId, setPaperScore, paperPoints } from './quiz.js?v=20270101-17'
import { icon } from './icons.js?v=20270101-17'
import { renderAdmin } from './admin.js?v=20270101-17'
import { initialPython, loadPythonBank, questionById, starterCode, loadDrafts, markMemorized, renderPython, renderPythonInto, bindPythonEditor, insertCode, outdentCode, runInteractive, sendInteractiveInput, gradeCurrent, resetQuestion } from './python-page.js?v=20270101-17'

import { mountNotes, noteContextPython, noteContextQuiz, migrateHistoryNotes } from './notes.js?v=20270101-17'
import { translationStudyView, validTranslationStudy, studyQuestion, studyMove, validTranslation, startTranslation, expireTranslation, wordCount } from './translation.js?v=20270101-17'
import { historyState, historyView, historyQuestion, historySelect, historyMove, historyRate, historyAnswerVisible, historySetFilter, historyRestart, historyStartExam, historyExpire } from './history-recite.js?v=20270101-17'
import { createSidebarController } from './sidebar.js?v=20270101-17'
import { mountMotion, prefersReducedMotion, captureNavSlide, mountNavSlide, captureModeSlide, mountModeSlide } from './motion.js?v=20270101-17'
import { checkFreshness } from './freshness.js?v=20270101-17'
import { quizNavBlocked, quizNavSelector, quizTypingTarget } from './quiz-keys.js?v=20270101-17'

const app = document.querySelector('#app')
const dialog = document.querySelector('#detail')
const gate = document.querySelector('#gate')
const sheet = document.querySelector('#detail-content')
const toastEl = document.querySelector('#toast')
const statusEl = document.querySelector('#results-status')
const classSelect = document.querySelector('#class-switch')
const themeButton = document.querySelector('#theme-toggle')
const paletteButton = document.querySelector('#palette-toggle')
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)')
const motionOff = () => prefersReducedMotion() || reducedMotion.matches
const coarsePointer = matchMedia('(pointer: coarse)')
const PAGE = 24
const FILTERS = { filter: 'all', subject: 'all', format: 'all', period: 'all', query: '', limit: PAGE }
const THEMES = { auto: ['跟随系统', 'auto'], light: ['浅色', 'sun'], dark: ['深色', 'moon'] }
const PALETTES = { current: ['活力配色', 'palette'], classic: ['经典配色', 'ink'] }

const storage = {
  read(key, fallback) { try { return JSON.parse(localStorage.getItem('xueshiban:' + key)) ?? fallback } catch { return fallback } },
  write(key, value) { try { localStorage.setItem('xueshiban:' + key, JSON.stringify(value)); return true } catch { toast('浏览器未允许保存，本次操作在关闭页面后可能丢失。'); return false } }
}
const sidebar = createSidebarController(app, storage)
const state = { data: null, error: '', classId: storage.read('class', 'all'), done: storage.read('done', []), read: storage.read('read', []), sort: 'deadline-asc', archive: archiveMode(location.search), ...FILTERS }
if (!CLASSES.some(([id]) => id === state.classId)) state.classId = 'all'
if (!Array.isArray(state.done)) state.done = []
if (!Array.isArray(state.read)) state.read = []

let section = null
let gateDismissed = false
let openId = ''
let pushedDetail = false
let closingFromHistory = false
let returnFocusKey = null
let refreshTimer
let toastTimer

const keyOf = el => el?.dataset?.action ? `${el.dataset.action}|${el.dataset.value ?? ''}|${el.dataset.id ?? ''}` : null
const focusByKey = (root, key) => { if (key) [...root.querySelectorAll('[data-action]')].find(el => keyOf(el) === key)?.focus({ preventScroll: true }) }
const findItem = id => state.data?.[section]?.find(item => item.id === id && item.status === 'published' && (state.archive || !item.archived))
const searchInput = () => app.querySelector('#search')

function parseHash() {
  const [name, raw, file] = location.hash.slice(1).split('/')
  let id = ''
  try { id = raw ? decodeURIComponent(raw) : '' } catch { id = '' }
  return { name: name || 'homeworks', id, file }
}

function writeHash(hash, push = false) {
  const href = pageHref(hash, location)
  if (push) history.pushState(null, '', href)
  else history.replaceState(null, '', href)
}

function syncLock() {
  document.documentElement.classList.toggle('is-locked', Boolean(dialog.open || gate.open))
}

function dismissGate() {
  gateDismissed = true
  if (gate.open) gate.close()
}

function maybeShowGate() {
  if (gateDismissed || gate.open || !state.data || !SECTIONS[section]) return
  gate.showModal()
  gate.focus({ preventScroll: true })
  syncLock()
}

function route() {
  const { name, id, file } = parseHash()
  clearInterval(examTimer)
  if (name === 'quiz') {
    if (dialog.open) closeDetail(true)
    dismissGate()
    section = name
    setChrome()
    loadQuiz()
    window.scrollTo(0, 0)
    return
  }
  if (name === 'history-recite') {
    if (dialog.open) closeDetail(true)
    dismissGate()
    section = name
    setChrome()
    if (id && historyStudy.mode !== 'exam') {
      historyStudy.chapter = 0; historyStudy.filter = 'all'
      historySelect(historyStudy,id); saveHistory()
    }
    renderHistory()
    window.scrollTo(0,0)
    return
  }
  if (name === 'translation') {
    if (dialog.open) closeDetail(true)
    dismissGate()
    section = name
    setChrome()
    renderTranslation()
    window.scrollTo(0, 0)
    return
  }
  if (name === 'code') {
    if (dialog.open) closeDetail(true)
    dismissGate()
    section = name
    setChrome()
    loadPython(id, file === 'memorize')
    window.scrollTo(0, 0)
    return
  }
  if (name === 'admin') {
    if (dialog.open) closeDetail(true)
    if (gate.open) dismissGate()
    section = 'admin'; setChrome()
    renderAdmin({ root: app, state, toast, reload: load })
    return
  }
  if (!SECTIONS[name]) { writeHash('#homeworks'); route(); return }
  if (name !== section) { Object.assign(state, FILTERS); section = name; renderPage(); window.scrollTo(0, 0) }
  if (id && state.data) { if (!dialog.open || openId !== id) openDetail(id, false) } else if (!id && dialog.open) closeDetail(true)
  maybeShowGate()
}

let mistSection = null
function pulseCanvasMist() {
  const mist = document.querySelector('.canvas-mist')
  if (!mist) return
  if (motionOff()) {
    mist.classList.remove('is-breathing')
    mistSection = section
    return
  }
  if (mistSection === section) return
  const replay = mistSection !== null
  mistSection = section
  if (!replay) {
    mist.classList.add('is-breathing')
    return
  }
  mist.classList.remove('is-breathing')
  void mist.offsetWidth
  mist.classList.add('is-breathing')
}

function setChrome() {
  document.body.dataset.section = section
  pulseCanvasMist()
  captureNavSlide()
  document.querySelectorAll('[data-nav]').forEach(link => {
    const active = link.dataset.nav === section
    const on = active || (['code', 'translation', 'history-recite'].includes(section) && link.dataset.nav === 'quiz')
    link.classList.toggle('is-active', on)
    if (on) link.setAttribute('aria-current', 'page'); else link.removeAttribute('aria-current')
  })
  const label = section === 'admin' ? '管理' : section === 'quiz' ? '刷题' : section === 'code' ? '编程实操' : section === 'translation' ? '翻译模拟考试' : section === 'history-recite' ? '纲要大题背诵' : SECTIONS[section].label
  document.title = `${label} · 学事板`
  updateBadges()
  mountNavSlide(document.querySelector('.tabs'), { reduced: motionOff() })
}

function updateBadges() {
  const counts = state.data ? navCounts(state.data, state) : {}
  document.querySelectorAll('[data-badge]').forEach(el => {
    const count = counts[el.dataset.badge] || 0
    el.hidden = !count
    el.innerHTML = `<span class="visually-hidden">${e(el.dataset.badgeLabel || '')}</span>${count > 99 ? '99+' : `<span data-flow="${count}" data-flow-key="badge-${el.dataset.badge}">${count}</span>`}`
  })
  mountMotion(document.querySelector('.tabs') || document)
}

function renderPage() {
  setChrome()
  if (state.error) { app.innerHTML = errorView(state.error); app.setAttribute('aria-busy', 'false'); return }
  if (!state.data) return
  app.innerHTML = studentView(state.data, state, section)
  sidebar.sync()
  mountMotion(app)
  app.setAttribute('aria-busy', 'false')
  bindSearch()
}

function refresh() {
  clearTimeout(refreshTimer)
  if (!state.data || !SECTIONS[section]) return
  const focusKey = app.contains(document.activeElement) ? keyOf(document.activeElement) : null
  const scroll = new Map([...app.querySelectorAll('[data-keep-scroll]')].map(el => [el.dataset.keepScroll, el.scrollLeft]))
  const parts = regions(state.data, state, section)
  for (const [name, html] of Object.entries(parts)) { if (typeof html !== 'string') continue; const el = app.querySelector(`[data-region="${name}"]`); if (el) el.innerHTML = html }
  sidebar.sync()
  app.querySelectorAll('[data-keep-scroll]').forEach(el => { if (scroll.has(el.dataset.keepScroll)) el.scrollLeft = scroll.get(el.dataset.keepScroll) })
  focusByKey(app, focusKey)
  updateBadges()
  const heading = app.querySelector('[data-count]')
  if (heading) statusEl.textContent = `${heading.dataset.count} ${heading.dataset.unit}结果`
  mountMotion(app)
}

function update(patch) { Object.assign(state, patch); refresh() }

function bindSearch() {
  const input = searchInput()
  if (!input) return
  const apply = () => { if (state.query !== input.value) update({ query: input.value, limit: PAGE }) }
  input.addEventListener('input', event => { if (!event.isComposing) apply() })
  input.addEventListener('compositionend', apply)
  input.addEventListener('keydown', event => {
    if (event.key !== 'Escape') return
    if (input.value) { event.preventDefault(); input.value = ''; apply() } else input.blur()
  })
}

function resetFilters() {
  const input = searchInput()
  if (input) input.value = ''
  update({ ...FILTERS })
}

function revealSelectedFacet() {
  const chip = app.querySelector('.facet[aria-pressed="true"]')
  const rail = chip?.parentElement
  if (!rail || rail.scrollWidth <= rail.clientWidth) return
  rail.scrollTo({ left: chip.offsetLeft - (rail.clientWidth - chip.offsetWidth) / 2, behavior: reducedMotion.matches ? 'auto' : 'smooth' })
}

function showMore() {
  const before = app.querySelectorAll('.row').length
  update({ limit: state.limit + PAGE })
  app.querySelectorAll('.row')[before]?.querySelector('.row-main')?.focus({ preventScroll: true })
}

function setClass(id) {
  state.classId = id
  renderClassMenu()
  storage.write('class', id)
  if (SECTIONS[section]) update({ limit: PAGE }); else updateBadges()
}

function renderClassMenu() {
  const list = classSelect.querySelector('.menu-select-list')
  const label = classSelect.querySelector('[data-class-label]')
  const current = CLASSES.find(([id]) => id === state.classId) || CLASSES[0]
  if (label) label.textContent = current[0] === 'all' ? '全部班级' : current[1]
  if (list) list.innerHTML = CLASSES.map(([id, text]) => `<button type="button" class="menu-select-option" role="option" data-action="class-pick" data-value="${e(id)}" aria-selected="${id === state.classId}">${e(id === 'all' ? '全部班级' : text)}</button>`).join('')
}

function closeMenus(except) {
  document.querySelectorAll('[data-menu]').forEach(menu => {
    if (menu === except) return
    const trigger = menu.querySelector('.menu-select-trigger')
    const list = menu.querySelector('.menu-select-list')
    if (!list || list.hidden) return
    list.hidden = true
    trigger?.setAttribute('aria-expanded', 'false')
    menu.classList.remove('is-open')
  })
}

function openMenu(menu) {
  const trigger = menu.querySelector('.menu-select-trigger')
  const list = menu.querySelector('.menu-select-list')
  if (!trigger || !list) return
  closeMenus(menu)
  list.hidden = false
  trigger.setAttribute('aria-expanded', 'true')
  menu.classList.add('is-open')
  const selected = list.querySelector('[aria-selected="true"]') || list.querySelector('[role="option"]')
  selected?.focus({ preventScroll: true })
}

function toggleMenu(trigger) {
  const menu = trigger.closest('[data-menu]')
  const list = menu?.querySelector('.menu-select-list')
  if (!menu || !list) return
  if (list.hidden) openMenu(menu)
  else {
    closeMenus()
    trigger.focus({ preventScroll: true })
  }
}

function moveMenuFocus(menu, key) {
  const options = [...menu.querySelectorAll('[role="option"]')]
  if (!options.length) return
  const index = options.indexOf(document.activeElement)
  if (key === 'Home') options[0].focus({ preventScroll: true })
  else if (key === 'End') options.at(-1).focus({ preventScroll: true })
  else if (key === 'ArrowDown') options[Math.min(options.length - 1, Math.max(index, -1) + 1)].focus({ preventScroll: true })
  else if (key === 'ArrowUp') options[Math.max(0, (index < 0 ? 0 : index) - 1)].focus({ preventScroll: true })
}

function toggleDone(id, { undo = false } = {}) {
  const wasDone = state.done.includes(id)
  state.done = wasDone ? state.done.filter(value => value !== id) : [...state.done, id]
  storage.write('done', state.done)
  app.querySelectorAll('.hw-row').forEach(row => {
    if (row.dataset.id !== id) return
    row.classList.toggle('is-done', !wasDone)
    row.querySelector('.check')?.setAttribute('aria-pressed', String(!wasDone))
  })
  if (dialog.open && openId === id) renderDetail(true)
  updateBadges()
  clearTimeout(refreshTimer)
  refreshTimer = setTimeout(refresh, reducedMotion.matches ? 0 : 520)
  if (undo) return
  const title = findItem(id)?.title || ''
  toast(wasDone ? `已移回待完成：${title}` : `已完成：${title}`, { label: '撤销', run: () => toggleDone(id, { undo: true }) })
}

function markAllRead() {
  const previous = state.read
  const ids = (state.data.notices || []).filter(item => item.status === 'published').map(item => item.id)
  state.read = [...new Set([...previous, ...ids])]
  storage.write('read', state.read)
  refresh()
  toast('已全部标为已读', { label: '撤销', run: () => { state.read = previous; storage.write('read', previous); refresh() } })
}

function renderDetail(keepFocus = false) {
  const item = findItem(openId)
  if (!item) return
  const focusKey = keepFocus && sheet.contains(document.activeElement) ? keyOf(document.activeElement) : null
  sheet.innerHTML = detailView(item, section, state)
  focusByKey(sheet, focusKey)
}

function openDetail(id, push) {
  const item = findItem(id)
  if (!item) {
    toast('该内容不存在或已撤回。')
    if (!push) writeHash('#' + section)
    return
  }
  openId = id
  if (section === 'notices' && !state.read.includes(id)) { state.read = [...state.read, id]; storage.write('read', state.read) }
  if (!dialog.open) returnFocusKey = keyOf(document.activeElement)
  renderDetail()
  if (push) { writeHash(`#${section}/${encodeURIComponent(id)}`, true); pushedDetail = true }
  if (!dialog.open) { dialog.showModal(); syncLock() }
  sheet.querySelector('.sheet-body')?.scrollTo(0, 0)
  sheet.querySelector('[data-action="close"]')?.focus({ preventScroll: true })
  if (section === 'notices') refresh()
}

function closeDetail(fromHistory) { closingFromHistory = fromHistory; dialog.close() }

dialog.addEventListener('close', () => {
  syncLock()
  document.body.append(toastEl)
  openId = ''
  if (closingFromHistory) closingFromHistory = false
  else if (pushedDetail) history.back()
  else writeHash('#' + section)
  pushedDetail = false
  focusByKey(app, returnFocusKey)
})
dialog.addEventListener('click', event => {
  if (event.target !== dialog) return
  const rect = dialog.getBoundingClientRect()
  if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) dialog.close()
})
sheet.addEventListener('click', event => {
  const target = event.target.closest('[data-action]')
  if (!target) return
  if (target.dataset.action === 'close') dialog.close()
  else if (target.dataset.action === 'toggle-done') toggleDone(target.dataset.id)
  else if (target.dataset.action === 'share') share(target.dataset.id)
})

async function share(id) {
  const item = findItem(id)
  const url = new URL(`#${section}/${encodeURIComponent(id)}`, location.href).href
  if (navigator.share && coarsePointer.matches) {
    try { await navigator.share({ title: item?.title, text: `${item?.title || ''} · 学事板`, url }); return } catch (error) { if (error?.name === 'AbortError') return }
  }
  try { await navigator.clipboard.writeText(url); toast('链接已复制，可以发给同学了。') } catch { toast('请从浏览器地址栏复制当前链接。') }
}

function toast(message, action) {
  clearTimeout(toastTimer)
  ;(dialog.open ? dialog : document.body).append(toastEl)
  toastEl.innerHTML = `<span class="toast-text">${e(message)}</span>${action ? `<button class="toast-action" type="button">${e(action.label)}</button>` : ''}`
  if (action) toastEl.querySelector('.toast-action').onclick = () => { hideToast(); action.run() }
  toastEl.hidden = true
  toastEl.classList.remove('is-leaving')
  void toastEl.offsetWidth
  toastEl.hidden = false
  toastTimer = setTimeout(() => hideToast(), action ? 5200 : 3200)
}

function hideToast() {
  if (toastEl.hidden) return
  if (motionOff()) { toastEl.hidden = true; toastEl.classList.remove('is-leaving'); return }
  toastEl.classList.add('is-leaving')
  toastTimer = setTimeout(() => { toastEl.hidden = true; toastEl.classList.remove('is-leaving') }, 140)
}

function applyTheme(mode) {
  const theme = Object.hasOwn(THEMES, mode) ? mode : 'auto'
  if (theme === 'auto') delete document.documentElement.dataset.theme; else document.documentElement.dataset.theme = theme
  const [label, symbol] = THEMES[theme]
  themeButton.dataset.mode = theme
  themeButton.innerHTML = icon(symbol)
  themeButton.setAttribute('aria-label', `外观：${label}（点击切换）`)
  themeButton.title = `外观：${label}`
  syncThemeColor(theme)
}

function applyPalette(mode) {
  const palette = Object.hasOwn(PALETTES, mode) ? mode : 'current'
  if (palette === 'classic') document.documentElement.dataset.palette = 'classic'
  else delete document.documentElement.dataset.palette
  const [label, symbol] = PALETTES[palette]
  paletteButton.dataset.mode = palette
  paletteButton.innerHTML = icon(symbol)
  paletteButton.setAttribute('aria-label', `配色：${label}（点击切换）`)
  paletteButton.title = `配色：${label}`
  syncThemeColor(themeButton.dataset.mode || 'auto')
}

function syncThemeColor(theme) {
  const paper = getComputedStyle(document.documentElement).getPropertyValue('--paper').trim()
  document.querySelectorAll('meta[name="theme-color"]').forEach(meta => {
    meta.dataset.base ??= meta.content
    meta.content = paper || (theme === 'auto' ? meta.dataset.base : meta.dataset.base)
  })
}

let quizCatalog
let quiz = storage.read('quiz-v1', initialQuiz())
let pythonBank
let python = initialPython()
// Review of a finished block lasts only while staying on it; reopening a finished block shows its result page.
let blockReview = ''
let examSetup = false
let flipped = false
let examTimer

let historyStudy = historyState(storage.read('history-recite-v1', null))
let historyReveal = {}
let historyRevealId = ''
function saveHistory(){ storage.write('history-recite-v1',historyStudy) }
function renderHistory(){
  clearInterval(examTimer)
  if(historyExpire(historyStudy)) saveHistory()
  const q=historyQuestion(historyStudy)
  const id=historyStudy.mode+':'+(q?.id||'')
  if(id!==historyRevealId){historyReveal={};historyRevealId=id}
  captureModeSlide(app)
  app.innerHTML=historyView(historyStudy,historyReveal)
  delete historyReveal.ratingAnimation
  const card=app.querySelector('.history-question')
  if(card && q && historyStudy.mode!=='exam'){
    mountNotes(card,{key:'history-recite:'+q.id,subject:'中国近现代史纲要 · 大题',title:q.question,href:'#history-recite/'+q.id},{question:true})
  }
  app.setAttribute('aria-busy','false'); mountMotion(app); mountModeSlide(app,{reduced:motionOff()})
  const clock=app.querySelector('#history-timer')
  if(clock) examTimer=setInterval(()=>{
    if(historyExpire(historyStudy)){saveHistory();renderHistory();toast('时间到，已自动交卷。');return}
    clock.textContent=timeLeft(historyStudy.exam.deadline)
  },500)
}
function historyAction(action,value){
  const s=historyStudy, q=historyQuestion(s)
  if(action==='history-mode' && ['memorize','practice','exam'].includes(value)){
    if(s.mode===value)return
    s.mode=value;historyReveal={}
  }else if(action==='history-clear-filters'){
    if(s.mode==='exam'&&s.exam&&!s.exam.finished)return
    s.chapter=0;historySetFilter(s,'all');historyReveal={}
  }else if(action==='history-chapter'){
    if(s.mode==='exam'&&s.exam&&!s.exam.finished) return
    s.chapter=Number(value);historySetFilter(s,s.filter);historyReveal={}
  }else if(action==='history-filter'){
    if(s.mode==='exam')return
    historySetFilter(s,value);
    historyReveal={}
  }else if(action==='history-restart'){
    if(!confirm('清空当前练习范围的掌握情况并从头开始？笔记和其他章节不受影响。'))return
    historyRestart(s);historyReveal={}
  }else if(action==='history-toggle' && s.mode!=='exam') historyReveal.expanded=!historyAnswerVisible(s,historyReveal)
  else if(action==='history-prev'||action==='history-next'||action==='history-jump'){
    if(action==='history-jump')historySelect(s,value)
    else historyMove(s,action==='history-prev'?-1:1)
  }else if(action==='history-rate' && historyAnswerVisible(s,historyReveal) && q){
    const from=s.ratings[q.id]||'unrated'
    if(!historyRate(s,value))return
    if(from!==value&&!motionOff())historyReveal.ratingAnimation={id:q.id,from}
  }else if(action==='history-finish'&&s.exam&&!s.exam.finished){
    if(!confirm('确定交卷？交卷后可以逐点对照参考答案自评。'))return
    s.exam.finished=true
  }else if(action==='history-new-exam'&&s.exam?.finished)s.exam=null
  else return
  const scrollTop=window.scrollY
  saveHistory();renderHistory()
  if(['history-prev','history-next','history-jump','history-mode','history-chapter','history-clear-filters','history-filter','history-restart','history-new-exam'].includes(action)){
    const card=app.querySelector('.history-question')
    if(card && ['history-prev','history-next','history-jump'].includes(action))card.scrollIntoView({block:'start'})
    else window.scrollTo(0,0)
  }else if(action==='history-rate'&&q?.id!==historyQuestion(s)?.id){
    const card=app.querySelector('.history-question');if(card)card.scrollIntoView({block:'start'});else window.scrollTo(0,0)
  }else window.scrollTo(0,scrollTop)
}
let translation = validTranslation(storage.read('translation-v1', null))
let translationStudy = validTranslationStudy(storage.read('translation-study-v1', null), translation)
function saveTranslation() { storage.write('translation-v1', translation) }
function saveTranslationStudy() { storage.write('translation-study-v1', translationStudy) }
function currentTranslationRecord() {
  return translationStudy.mode === 'exam' ? translation : translationStudy.mode === 'practice' ? translationStudy.drafts[studyQuestion(translationStudy).id] : null
}
function renderTranslation() {
  clearInterval(examTimer)
  if (expireTranslation(translation)) saveTranslation()
  captureModeSlide(app)
  app.innerHTML = translationStudyView(translationStudy, translation)
  mountMotion(app)
  mountModeSlide(app, { reduced: motionOff() })
  app.setAttribute('aria-busy', 'false')
  const clock = app.querySelector('#translation-timer')
  if (clock) examTimer = setInterval(() => {
    if (expireTranslation(translation)) { saveTranslation(); renderTranslation(); toast('时间到，已自动交卷。'); return }
    clock.textContent = timeLeft(translation.deadline)
  }, 500)
}
function translationAction(action, value) {
  const mode = translationStudy.mode
  const record = currentTranslationRecord()
  if (action === 'translation-mode' && ['practice','memorize','exam'].includes(value)) {
    translationStudy.mode = value
  } else if (['translation-prev','translation-next','translation-jump'].includes(action) && mode !== 'exam') {
    const index = mode === 'memorize' ? translationStudy.memorizeIndex : translationStudy.practiceIndex
    studyMove(translationStudy, action === 'translation-jump' ? Number(value)-index : action === 'translation-prev' ? -1 : 1)
  } else if (action === 'translation-submit' && record && !record.finished) {
    if (mode === 'exam' && !confirm(record.answer.trim() ? '确定交卷？交卷后将显示参考译文。' : '尚未作答，确定交卷？')) return
    if (mode === 'practice' && !record.answer.trim() && !confirm('尚未作答，确定查看参考译文？')) return
    record.finished = true
  } else if (action === 'translation-retry' && mode === 'exam' && translation?.finished) translation = null
  else if (action === 'translation-reset' && mode === 'practice' && record?.finished) {
    if (!confirm('重新练习本题？本题原作答将清空。')) return
    translationStudy.drafts[studyQuestion(translationStudy).id] = {answer:'', finished:false}
  } else return
  saveTranslation()
  saveTranslationStudy()
  renderTranslation()
  window.scrollTo(0, 0)
}

async function loadQuiz() {
  if (!quizCatalog) {
    app.setAttribute('aria-busy', 'true')
    app.innerHTML = '<p class="container">正在加载题库…</p>'
    try {
      // Revalidate the quiz bank on each new page session so older cached explanations cannot linger.
      const response = await fetch('./quiz-data.json?v=20270101-17', { cache: 'no-cache' })
      if (!response.ok) throw new Error()
      quizCatalog = await response.json()
    } catch {
      if (section === 'quiz') {
        app.innerHTML = '<div class="container">题库加载失败，请检查网络。 <button class="button button--secondary" data-action="quiz-load">重试</button></div>'
        app.setAttribute('aria-busy', 'false')
      }
      return
    }
    if (!quiz.practice || !quiz.mistakes) quiz = initialQuiz()
    quiz.hiddenOpen ??= {}
    const historyMigrated = migrateHistoryQuiz(quizCatalog, quiz)
    const chapterMigrated = migrateHistoryChapters(quizCatalog, quiz)
    const orderMigrated = migrateHistoryReviewOrder(quizCatalog, quiz)
    const mathMerged = migrateMathMerged(quizCatalog, quiz)
    if (historyMigrated || chapterMigrated || orderMigrated || mathMerged) storage.write('quiz-v1', quiz)
    migrateHistoryNotes(quizCatalog.find(course => course.id === 'gangyao'))
  }
  if (section !== 'quiz') return
  flipped = false
  const activeCourse = quizCatalog.find(course => course.id === quiz.course)
  if (quiz.run && (!activeCourse || quiz.run.ids.some(id => !activeCourse.questions[id]))) quiz.run = null
  if (!quiz.run) applyDefaultQuizCourse()
  openQuizFile()
  if (!expireExam()) renderQuiz()
}

function applyDefaultQuizCourse() {
  const { id, file } = parseHash()
  const catalogIds = quizCatalog.map(course => course.id)
  const hashCourse = catalogIds.includes(id) ? id : ''
  const next = resolveQuizCourse({ archive: state.archive, hashCourse, savedCourse: quiz.course, catalogIds })
  if (quiz.course === next) return
  if (hashCourse && file) {
    quiz.course = next
    storage.write('quiz-v1', quiz)
    return
  }
  Object.assign(quiz, { course: next, file: '', chapter: '', qtype:'', variants:'' })
  storage.write('quiz-v1', quiz)
}

function openQuizFile() {
  const { id, file } = parseHash()
  if (!id) return
  if (quiz.run) {
    toast('已保留本轮记录，点“返回练习”后打开所选资料。')
    return
  }
  if (!file && quizCatalog.some(course => course.id === id)) {
    Object.assign(quiz, { course: id, file: '', chapter: '', qtype:'', variants:'' })
    examSetup = false
    storage.write('quiz-v1', quiz)
  } else if (selectQuizFile(quizCatalog, quiz, id, file)) {
    examSetup = false
    storage.write('quiz-v1', quiz)
  } else toast('未找到对应练习，请在题目文件中选择。')
  writeHash('#quiz')
}

function expireExam() {
  if (quiz.run?.mode !== 'exam' || quiz.run.finished || Date.now() < quiz.run.deadline) return false
  finishRun(quiz, quizScope(quizCatalog, quiz))
  saveQuiz('quiz-finish')
  toast('时间到，已自动交卷。')
  return true
}

let fillAnimation=null
function renderQuiz() {
  clearInterval(examTimer)
  const current = quizCatalog.find(course => course.id === quiz.course)
  if (current?.openPractice && current.files.length && !current.files.some(file => file.id === quiz.file)) quiz.file = current.files[0].id
  const scope = quizScope(quizCatalog, quiz)
  captureModeSlide(app)
  app.innerHTML = quizView(quizCatalog, {...scope,fillAnimation}, examSetup, flipped, blockReview, { archive: state.archive })
  fillAnimation=null
  sidebar.sync()
  if (scope.session?.mode !== 'exam' && !examSetup) {
    const card = app.querySelector('.quiz-question')
    mountNotes(card || app.querySelector('.quiz-main'), card ? noteContextQuiz(scope) : null, {question: Boolean(card)})
  }
  app.setAttribute('aria-busy', 'false')
  const code = app.querySelector('.quiz-question pre')
  if (code && code.scrollWidth > code.clientWidth) {
    code.tabIndex = 0
    code.insertAdjacentHTML('afterend', '<p class="quiz-scroll-tip">左右滑动查看完整代码</p>')
  }
  const clock = app.querySelector('#quiz-timer')
  if (clock) examTimer = setInterval(() => {
    if (!expireExam()) clock.textContent = timeLeft(quiz.run.deadline)
  }, 500)
  mountMotion(app)
  mountModeSlide(app, { reduced: motionOff() })
}

function markQuizMotion(action) {
  if (motionOff()) return
  if (['quiz-jump', 'quiz-prev', 'quiz-next', 'quiz-start', 'quiz-retry', 'quiz-review'].includes(action)) {
    app.querySelector('.quiz-question')?.classList.add('is-entering')
  }
  if (action === 'quiz-answer' || action === 'quiz-reveal') app.querySelector('.quiz-reason')?.classList.add('is-entering')
  if (action === 'quiz-answer' && app.querySelector('.quiz-block-result')) app.querySelector('.quiz-block-result')?.classList.add('is-entering')
  if (action === 'quiz-add' || action === 'quiz-remove') {
    app.querySelector('.quiz-mark, .quiz-mistake button')?.classList.add('is-success')
  }
}

function saveQuiz(action) {
  if (action === 'quiz-answer' || action === 'quiz-reveal' || action === 'quiz-fill-rate') blockReview = reviewAfterPracticeAnswer(quizScope(quizCatalog, quiz), action, blockReview)
  const focus = keyOf(document.activeElement)
  storage.write('quiz-v1', quiz)
  renderQuiz()
  markQuizMotion(action)
  if (action === 'quiz-remove' || action === 'quiz-add') {
    app.querySelector('.quiz-mark, .quiz-mistake button')?.focus({ preventScroll: true })
    return
  }
  if (action.startsWith('card-')) {
    const card = app.querySelector('.quiz-card')
    card.querySelector('.flash-face, h2').focus({ preventScroll: true })
    const rect = card.getBoundingClientRect()
    if (rect.top < 0 || rect.bottom > innerHeight - 80) card.scrollIntoView()
  } else if (action === 'quiz-answer' && app.querySelector('.quiz-block-result')) {
    window.scrollTo(0, 0)
    app.querySelector('.quiz-block-title')?.focus({ preventScroll: true })
  } else if (action === 'quiz-answer' || action === 'quiz-reveal') {
    const reason = app.querySelector('.quiz-reason')
    if (!reason) return focusByKey(app, focus)
    reason.focus({ preventScroll: true })
    if (reason.getBoundingClientRect().bottom > innerHeight - 110) {
      reason.scrollIntoView({ block: reason.offsetHeight > innerHeight - 150 ? 'start' : 'center' })
    }
  } else if (action === 'quiz-fill-rate') {
    app.querySelector('.fill-rating [aria-pressed=true]')?.focus({preventScroll:true})
  } else if (action === 'quiz-hide') {
    const reveal = app.querySelector('[data-action="quiz-reveal"]')
    if (reveal) reveal.focus({ preventScroll: true })
    else focusByKey(app, focus)
  } else if (['quiz-jump', 'quiz-prev', 'quiz-next', 'quiz-start', 'quiz-retry', 'quiz-block-retry', 'quiz-reset', 'quiz-reset-file', 'quiz-memorize-restart', 'quiz-review'].includes(action)) {
    const bar = app.querySelector('.quiz-block-bar')
    if (bar) {
      // Start the review at the top so the result bar and the question are both in view.
      window.scrollTo(0, 0)
      bar.querySelector('.quiz-block-bar-score').scrollIntoView({ block: 'nearest' })
      window.scrollTo(0, 0)
      return
    }
    const result = app.querySelector('.quiz-block-result')
    if (result) {
      window.scrollTo(0, 0)
      result.querySelector('.quiz-block-title').focus({ preventScroll: true })
      return
    }
    const question = app.querySelector('.quiz-question')
    if (!question) {
      window.scrollTo(0, 0)
      return
    }
    question.querySelector('h2').focus({ preventScroll: true })
    const actions = question.querySelector('.quiz-actions')
    if (question.getBoundingClientRect().top < 0 || action === 'quiz-jump' || actions.getBoundingClientRect().bottom > innerHeight - 80) question.scrollIntoView()
  } else if (['quiz-course','quiz-file','quiz-chapter','quiz-qtype','quiz-clear-filters'].includes(action)) {
    window.scrollTo(0,0)
    app.querySelector('.study-filter-trigger')?.focus({preventScroll:true})
  } else if (action === 'quiz-finish' || action === 'quiz-back' || action === 'quiz-show-result') {
    window.scrollTo(0, 0)
    app.querySelector('.quiz-results h2, .quiz-question h2')?.focus({ preventScroll: true })
  } else {
    focusByKey(app, focus)
    const panel = app.querySelector('.quiz-card')
    if (panel.getBoundingClientRect().top < 0) panel.scrollIntoView()
  }
}

async function loadPython(id, memorize = false) {
  if (!pythonBank) {
    app.setAttribute('aria-busy', 'true')
    app.innerHTML = '<p class="container">正在加载编程题…</p>'
    try { pythonBank = await loadPythonBank() }
    catch {
      if (section === 'code') {
        app.innerHTML = renderPython(null, python).replace('题目还没有加载完成。', '题目加载失败，请检查网络。')
        app.setAttribute('aria-busy', 'false')
      }
      return
    }
  }
  if (section !== 'code') return
  const current = parseHash()
  if (current.id !== id || (current.file === 'memorize') !== memorize) return
  const question = id ? questionById(pythonBank, id) : null
  python = { ...initialPython(), memorize, id: question ? question.id : '', code: question && !memorize ? starterCode(question, loadDrafts()) : '' }
  if (memorize && question) markMemorized(question.id)
  renderPythonPage()
}

function renderPythonPage() {
  renderPythonInto(app, pythonBank, python)
  sidebar.sync()
  app.setAttribute('aria-busy', 'false')
  bindPythonEditor(python)
  mountMotion(app)
  const stem = app.querySelector('[aria-labelledby="py-stem-title"]')
  mountNotes(stem || app.querySelector('.py-main'), stem ? noteContextPython(questionById(pythonBank, python.id)) : null, {question: Boolean(stem)})
  const area = document.querySelector('#py-code')
  if (area && python.code) area.value = python.code
}

async function pythonAction(action, value = '') {
  if (action === 'py-reload') { pythonBank = null; const { id, file } = parseHash(); return loadPython(id, file === 'memorize') }
  if (python.memorize) return
  const question = python.id ? questionById(pythonBank, python.id) : null
  if (action === 'py-insert') return insertCode(value)
  if (action === 'py-outdent') return outdentCode()
  if (!question) return
  if (action === 'py-run') {
    python.pendingInputs = []
    python.needInput = false
    try { await runInteractive(python, question) } catch (error) { python.output = ''; python.diagnosis = error.message || '运行环境加载失败'; renderPythonPage(); const box = document.querySelector('#py-out'); if (box) box.textContent = python.diagnosis }
    return
  }
  if (action === 'py-send') return sendInteractiveInput(python, question)
  if (action === 'py-grade') {
    try { await gradeCurrent(python, question) } catch (error) { python.output = ''; python.diagnosis = error.message || '判题失败'; renderPythonPage(); const box = document.querySelector('#py-out'); if (box) box.textContent = python.diagnosis }
    return
  }
  if (action === 'py-reset') {
    resetQuestion(python, question)
    renderPythonPage()
    return
  }
  if (action === 'py-ref-toggle') {
    const area = document.querySelector('#py-code')
    if (area) python.code = area.value
    const closing = python.refOpen
    if (closing && !motionOff()) {
      const body = document.querySelector('.py-ref-body')
      if (body) {
        body.classList.add('is-leaving')
        await new Promise(resolve => setTimeout(resolve, 180))
      }
    }
    python.refOpen = !python.refOpen
    renderPythonPage()
    if (python.refOpen && !motionOff()) document.querySelector('.py-ref-body')?.classList.add('is-entering')
  }
}

function quizAction(action, value) {
  if (action === 'quiz-load') return loadQuiz()
  if (expireExam()) return
  const scope = quizScope(quizCatalog, quiz)
  const { session, course, order, cards } = scope
  if (action === 'quiz-course' || action === 'quiz-file' || action==='quiz-clear-filters') {
    if (action === 'quiz-course' && value === course.id) return
    flipped = false
    if (cards || value === 'cards') examSetup = false
  }
  if (cards && action.startsWith('card-')) {
    if (action === 'card-grade' && !flipped) return
    if (action === 'card-restart' && !cards.done && (cards.count || cards.deck.index || cards.deck.order.some((id, i) => id !== cards.ids[i]) || cards.deck.order.length !== cards.ids.length)
      && !confirm('从第一张重新练习？当前这组闪卡的自评进度将清空，其他主题与笔记不受影响。')) return
    if (action !== 'card-flip') studyCards(quiz, cards, action, value)
    flipped = action === 'card-flip' && !flipped
  } else if (action === 'quiz-course') {
    Object.assign(quiz, { course: value, file: '', chapter: '', qtype: '', variants: '', expanded: null })
    blockReview = ''
  } else if (action === 'quiz-clear-filters') {
    Object.assign(quiz,{file:'',chapter:'',qtype:'',variants:'',expanded:null});blockReview='';examSetup=false
  } else if (action === 'quiz-file') { Object.assign(quiz, { file: value, chapter: '', qtype: '', variants: '', expanded: null }); blockReview = '' }
  else if (action === 'quiz-chapter') {
    quiz.chapter = value
    quiz.variants = ''
    const parent = parentChapterId(course, scope.file, value)
    quiz.expanded = parent ? [parent] : []
    blockReview = ''
  } else if (action === 'quiz-fold') {
    const open = new Set(Array.isArray(quiz.expanded) ? quiz.expanded : scope.expanded || [])
    if (open.has(value)) open.delete(value)
    else open.add(value)
    quiz.expanded = [...open]
  } else if (action === 'quiz-qtype') {
    quiz.qtype = value
    quiz.variants = ''
    blockReview = ''
  }
  else if (['quiz-practice', 'quiz-memorize', 'quiz-setup'].includes(action)) {
    if (quiz.run || cards) return
    quiz.memorize = action === 'quiz-memorize'
    quiz.variants = ''
    examSetup = action === 'quiz-setup'
  }
  else if (action === 'quiz-back') {
    quiz.run = null
    openQuizFile()
  } else if (action === 'quiz-add' && scope.id && !scope.mistake && !(session.mode === 'exam' && !session.finished)) {
    const { canonicalId: id } = scope
    markMistake(quiz, course, scope.id)
    const mistakes = quiz.mistakes[course.id]
    saveQuiz(action)
    toast('已加入错题本。', { label: '撤销', run: () => {
      if (mistakes[id] !== true) return
      unmarkMistake(quiz, course, id)
      storage.write('quiz-v1', quiz)
      if (section === 'quiz') renderQuiz()
    } })
    return
  } else if (action === 'quiz-remove' && scope.mistake) {
    const { canonicalId: id, mistake } = scope
    const mistakes = quiz.mistakes[course.id]
    unmarkMistake(quiz, course, scope.id)
    saveQuiz(action)
    toast('已移出错题本，原答题记录保留。', { label: '撤销', run: () => {
      if (mistakes[id]) return
      mistakes[id] = mistake
      storage.write('quiz-v1', quiz)
      if (section === 'quiz') renderQuiz()
    } })
    return
  } else if (action === 'quiz-memorize-restart') {
    if (!scope.memorize || !order.length) return
    moveTo(quiz, scope, 0)
  } else if (action === 'quiz-reset') {
    if (scope.memorize || session.mode || examSetup || !order.length) return
    const unit = scope.chapter ? (course.id === 'xigai' ? '讲' : '章') : '组'
    if (!confirm(`整组重练当前${unit}？这一${unit}的作答将清空，从第一题重新开始。错题本会保留。`)) return
    quiz.run = null
    examSetup = false
    // Recompute so the reset clears the saved practice record, not the finished run.
    resetPractice(quiz, quizScope(quizCatalog, quiz))
    blockReview = ''
  } else if (action === 'quiz-reset-file') {
    if (scope.memorize || session.mode || examSetup || !blockIsPart(scope)) return
    const fileName = scope.file ? scope.file.label : '全部文件'
    if (!confirm(`整卷重练「${fileName}」？这份题目文件的全部作答将清空，回到全部章节从第一题重新开始。错题本会保留。`)) return
    quiz.run = null
    examSetup = false
    resetFilePractice(quiz, scope)
    blockReview = ''
  } else if (action === 'quiz-block-retry') {
    if (!blockDone(scope)) return
    const run = beginBlockRetry(scope)
    if (!run.ids.length) return
    quiz.run = run
    blockReview = ''
  } else if (action === 'quiz-review') {
    if (!blockDone(scope)) return
    blockReview = blockKey(scope)
    moveTo(quiz, scope, value !== '' ? Number(value) : 0)
  } else if (action === 'quiz-show-result') {
    blockReview = ''
  } else if (action === 'quiz-retry' || action === 'quiz-start') {
    quiz.memorize = false
    quiz.run = action === 'quiz-retry' ? beginRun(scope, 'retry') : beginRun(scope, 'exam', Number(value))
    examSetup = false
  } else if (action === 'quiz-reveal') revealOpen(quiz, scope)
  else if (action === 'quiz-fill-rate') {
    const from=fillRating(scope.memorize?scope.memorizeFill?.[scope.id]:scope.session.answers[scope.id])||'unrated'
    if(!rateFill(quiz,scope,value))return
    if(from!==value&&!motionOff())fillAnimation={id:scope.id,from}
  }
  else if (action === 'quiz-hide') hideOpen(quiz, scope)
  else if (action === 'quiz-answer') answerQuestion(quiz, scope, value)
  else if (action === 'quiz-paper-answer') {
    const [id, letter] = String(value).split(':')
    answerPaperQuestion(quiz, course, id, letter)
  } else if (action === 'quiz-score' || action === 'quiz-score-step') {
    const [id, raw] = String(value).split(':')
    const current = quiz.run?.scores?.[id]
    const next = action === 'quiz-score' ? Number(raw) : (current == null ? 0 : current) + Number(raw)
    if (!setPaperScore(quiz.run, id, next)) return
  } else if (action === 'quiz-paper-add' && value) {
    markMistake(quiz, course, value)
    saveQuiz(action)
    toast('已加入错题本。')
    return
  } else if (action === 'quiz-finish') {
    if (session.paper) {
      if (!confirm('确定交卷？交卷后可以对照解析自评。')) return
    } else {
      const { blank } = summarize(scope)
      if ((blank || session.mode === 'exam') && !confirm(blank ? `还有 ${blank} 题未答，确定结束并查看结果？` : '确定交卷并查看成绩？')) return
    }
    finishRun(quiz, scope)
  } else if (['quiz-jump', 'quiz-prev', 'quiz-next'].includes(action)) {
    if (blockDone(scope)) blockReview = blockKey(scope)
    let index = action === 'quiz-jump' ? Number(value) : session.index + (action === 'quiz-prev' ? -1 : 1)
    if (!scope.memorize && index === order.length) index = order.findIndex(id => !session.answers[id])
    moveTo(quiz, scope, index)
  } else return
  saveQuiz(action)
}

app.addEventListener('submit', event => {
  if(section==='history-recite'&&event.target.id==='history-exam-setup'){
    event.preventDefault();const fd=new FormData(event.target)
    historyStartExam(historyStudy,fd.get('count'),fd.get('minutes'));saveHistory();renderHistory()
    app.querySelector('#history-answer')?.focus({preventScroll:true});return
  }
  if (section === 'translation' && event.target.id === 'translation-setup') {
    event.preventDefault()
    const choice = new FormData(event.target).get('translation-choice')
    translation = startTranslation(choice, app.querySelector('#translation-minutes').value)
    translationStudy.mode = 'exam'
    saveTranslationStudy()
    saveTranslation()
    renderTranslation()
    app.querySelector('#translation-answer')?.focus({ preventScroll: true })
    return
  }
  if (event.target.id !== 'exam-setup') return
  event.preventDefault()
  quizAction('quiz-start', app.querySelector('#quiz-minutes').value)
})
app.addEventListener('input', event => {
  if(section==='history-recite'){
    if(event.target.id==='history-answer'&&historyStudy.mode==='exam'&&historyStudy.exam&&!historyStudy.exam.finished){
      if(historyExpire(historyStudy)){saveHistory();renderHistory();return}
      historyStudy.exam.answers[historyQuestion(historyStudy).id]=event.target.value
      const count=app.querySelector('#history-answered')
      if(count)count.textContent='已作答 '+historyStudy.exam.ids.filter(id=>historyStudy.exam.answers[id]?.trim()).length+' / '+historyStudy.exam.ids.length+' 道'
      saveHistory()
    }else if(event.target.matches('[data-history-check]')&&historyStudy.exam?.finished){
      historyStudy.exam.checks[historyQuestion(historyStudy).id][Number(event.target.dataset.historyCheck)]=event.target.checked
      const count=app.querySelector('#history-check-count')
      if(count)count.textContent='已自评覆盖 '+Object.values(historyStudy.exam.checks).flat().filter(Boolean).length+' / '+Object.values(historyStudy.exam.checks).flat().length+' 个参考要点（非考试分数）'
      saveHistory()
    }
    return
  }
  if (section !== 'translation' || event.target.id !== 'translation-answer') return
  const record = currentTranslationRecord()
  if (!record || record.finished) return
  if (translationStudy.mode === 'exam' && expireTranslation(translation)) { saveTranslation(); renderTranslation(); return }
  record.answer = event.target.value
  if (translationStudy.mode === 'exam') saveTranslation()
  else saveTranslationStudy()
  app.querySelector('#translation-words').textContent = wordCount(record.answer) + ' 词' 
})
app.addEventListener('keydown', event => {
  if (section !== 'code' || event.key !== 'Enter' || event.target.id !== 'py-stdin') return
  event.preventDefault()
  pythonAction('py-send')
})

app.addEventListener('click', event => {
  const target = event.target.closest('[data-action]')
  if (!target || !app.contains(target)) return
  const { action, value = '', id = '' } = target.dataset
  if (action === 'menu-toggle') return
  if (action === 'toggle-sidebar') { sidebar.toggle(); return }
  if (section === 'history-recite') {
    if (target.tagName === 'BUTTON') historyAction(action,value)
    return
  }
  if (section === 'translation') {
    if (target.tagName === 'BUTTON') translationAction(action, value)
    return
  }
  if (section === 'quiz') {
    if (target.tagName === 'BUTTON') quizAction(action, value)
    return
  }
  if (section === 'code') {
    if (target.tagName === 'BUTTON') pythonAction(action, value)
    return
  }
  if (action === 'filter') update({ filter: value, limit: PAGE })
  else if (action === 'sort') update({ sort: value, limit: PAGE })
  else if (action === 'format') update({ format: value, limit: PAGE })
  else if (action === 'period') update({ period: value, limit: PAGE })
  else if (action === 'subject') { update({ subject: value, limit: PAGE }); revealSelectedFacet() }
  else if (action === 'reset') resetFilters()
  else if (action === 'more') showMore()
  else if (action === 'open') openDetail(id, true)
  else if (action === 'toggle-done') toggleDone(id)
  else if (action === 'clear-search') { resetSearch(); searchInput()?.focus() }
  else if (action === 'all-classes') setClass('all')
  else if (action === 'mark-all-read') markAllRead()
  else if (action === 'retry') load()
  else if (action === 'exam-ics') downloadExamIcs()
  else if (action === 'exam-day') focusExamDay(value)
})

function downloadExamIcs() {
  const items = remainingExamItems(state.data?.examSchedule, new Date())
  if (!items.length) return
  const blob = new Blob([examIcs(items)], { type: 'text/calendar;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = '期末考试安排.ics'
  link.click()
  URL.revokeObjectURL(url)
}

function focusExamDay(iso) {
  app.querySelectorAll('.exam-day.is-target, .exam-item.is-target').forEach(el => el.classList.remove('is-target'))
  app.querySelector(`[data-action="exam-day"][data-value="${iso}"]`)?.classList.add('is-target')
  const rows = [...app.querySelectorAll(`.exam-item[data-exam-date="${iso}"]`)]
  rows.forEach(row => row.classList.add('is-target'))
  rows[0]?.scrollIntoView({ behavior: motionOff() ? 'auto' : 'smooth', block: 'center' })
}
app.addEventListener('change', event => {
  const { action } = event.target.dataset
  if (section === 'quiz' && action) return quizAction(action, event.target.value)
  if (section === 'code') return
  if (action === 'sort') update({ sort: event.target.value, limit: PAGE })
  else if (action === 'format') update({ format: event.target.value, limit: PAGE })
})
function resetSearch() { const input = searchInput(); if (input) input.value = ''; update({ query: '', limit: PAGE }) }

addEventListener('click', event => {
  for(const detail of document.querySelectorAll('[data-study-filter][open]')){
    if(!detail.contains(event.target)||event.target.closest('.study-filter-option,.study-filter-reset')) detail.open=false
  }
  const toggle = event.target.closest('[data-action="menu-toggle"]')
  if (toggle) {
    event.preventDefault()
    toggleMenu(toggle)
    return
  }
  const classPick = event.target.closest('#class-switch [data-action="class-pick"]')
  if (classPick) {
    setClass(classPick.dataset.value)
    closeMenus()
    return
  }
  if (event.target.closest('[data-menu] .menu-select-option')) {
    closeMenus()
    return
  }
  if (!event.target.closest('[data-menu]')) closeMenus()
})

addEventListener('keydown', event => {
  if (event.isComposing || document.querySelector('dialog[open]')) return
  const openStudyFilter = document.querySelector('[data-study-filter][open]')
  if(event.key==='Escape'&&openStudyFilter){
    event.preventDefault();openStudyFilter.open=false
    openStudyFilter.querySelector('summary')?.focus({preventScroll:true});return
  }
  const openMenuEl = document.querySelector('[data-menu].is-open')
  if (event.key === 'Escape' && openMenuEl) {
    event.preventDefault()
    const trigger = openMenuEl.querySelector('.menu-select-trigger')
    closeMenus()
    trigger?.focus({ preventScroll: true })
    return
  }
  const menu = event.target.closest?.('[data-menu]')
  if (menu) {
    const trigger = menu.querySelector('.menu-select-trigger')
    const list = menu.querySelector('.menu-select-list')
    if (event.target === trigger && ['ArrowDown', 'ArrowUp', 'Enter', ' '].includes(event.key)) {
      event.preventDefault()
      if (list.hidden) openMenu(menu)
      else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') moveMenuFocus(menu, event.key)
      return
    }
    if (!list.hidden && ['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) {
      event.preventDefault()
      moveMenuFocus(menu, event.key)
      return
    }
    if (event.key === 'Tab') closeMenus()
  }
  const active = document.activeElement
  const typing = quizTypingTarget(active) || quizTypingTarget(event.target)
  const navSelector = quizNavSelector(event)
  if (navSelector && !quizNavBlocked(event, {
    section,
    dialogOpen: Boolean(document.querySelector('dialog[open]')),
    menuOpen: Boolean(document.querySelector('.menu-select.is-open, [data-study-filter][open]')),
    typing
  })) {
    const button = app.querySelector(navSelector)
    if (button) {
      event.preventDefault()
      if (!event.repeat) button.click()
      return
    }
    if(section==='quiz'){
      const items=[...app.querySelectorAll('.quiz-paper-item')]
      if(items.length){
        event.preventDefault()
        if(event.repeat)return
        const current=active?.closest?.('.quiz-paper-item')
        const top=Number.parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--header-h'))||72
        const i=current?items.indexOf(current):Math.max(0,items.findLastIndex(item=>item.getBoundingClientRect().top<=top+20))
        const index=Math.max(0,Math.min(items.length-1,i+(event.key==='ArrowRight'||event.code==='Numpad6'?1:-1)))
        if(index!==i){items[index].scrollIntoView({block:'start'});items[index].querySelector('h3')?.focus({preventScroll:true})}
        return
      }
    }
  }
  if (!typing && (event.ctrlKey || event.metaKey) && event.shiftKey && !event.altKey && event.key.toLowerCase() === 's' && app.querySelector('[data-action="toggle-sidebar"]')) {
    event.preventDefault()
    if (!event.repeat) sidebar.toggle()
    return
  }
  // Shift+R is intentionally separate from the browser's Ctrl+R refresh.
  if (section === 'quiz' && !typing && event.shiftKey && !event.ctrlKey && !event.metaKey && !event.altKey && event.key.toLowerCase() === 'r') {
    const restart = app.querySelector('[aria-keyshortcuts="Shift+R"][data-action]:not(:disabled)')
    if (restart) {
      event.preventDefault()
      if (!event.repeat) restart.click()
      return
    }
  }
  if (!SECTIONS[section]) return
  const shortcut = ((event.ctrlKey || event.metaKey) && !event.altKey && event.key.toLowerCase() === 'k') || (event.key === '/' && !typing && !event.ctrlKey && !event.metaKey && !event.altKey)
  if (!shortcut) return
  event.preventDefault()
  searchInput()?.focus()
  searchInput()?.select()
})
addEventListener('hashchange', route)
gate.addEventListener('close', () => { gateDismissed = true; syncLock() })
gate.addEventListener('click', event => {
  if (event.target.closest('[data-action="close-gate"]')) { dismissGate(); return }
  const choice = event.target.closest('[data-gate]')
  if (!choice || !gate.contains(choice)) return
  event.preventDefault()
  const next = choice.dataset.gate
  dismissGate()
  const [current] = location.hash.slice(1).split('/')
  if (current !== next) location.hash = next
})

async function load() {
  state.error = ''
  try {
    const response = await fetch('./content.json', { cache: 'no-store' })
    if (!response.ok) throw new Error('内容暂时无法加载，请稍后重试。')
    state.data = validateContent(await response.json())
  } catch (error) {
    state.error = error instanceof TypeError ? '网络连接不稳定，内容暂时无法加载。' : error.message
  }
  if (['quiz', 'translation', 'history-recite'].includes(section)) updateBadges()
  else if (section !== 'admin') { section = null; route() }
}

document.querySelectorAll('[data-icon]').forEach(el => { el.innerHTML = icon(el.dataset.icon) })
renderClassMenu()
applyTheme(storage.read('theme', 'auto'))
applyPalette(storage.read('palette', 'current'))
themeButton.addEventListener('click', () => {
  const order = Object.keys(THEMES)
  const next = order[(order.indexOf(themeButton.dataset.mode) + 1) % order.length]
  storage.write('theme', next)
  applyTheme(next)
  toast(`外观：${THEMES[next][0]}`)
})
paletteButton.addEventListener('click', () => {
  const next = paletteButton.dataset.mode === 'classic' ? 'current' : 'classic'
  storage.write('palette', next)
  applyPalette(next)
  toast(`配色：${PALETTES[next][0]}`)
})
route()
load()
checkFreshness()
addEventListener('resize', () => {
  mountNavSlide(document.querySelector('.tabs'), { reduced: true })
  mountModeSlide(app, { reduced: true })
})
