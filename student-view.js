import { mathStudyFor, renderMathStudy } from './math-study.js?v=20270101-17'
import { CURRENT_COURSES, OTHER_COURSES, normalizeCourse, shortCourse, courseTone, formatSize } from './courses.js?v=20270101-17'
import { CLASSES, CATEGORIES, MATERIAL_PERIODS, SUBMISSION_PLATFORMS, escapeHtml as e, safeUrl, visibleItems, deadlineState, groupHomeworks, groupBy, formatDate, shanghaiDate, fileExtension } from './domain.js?v=20270101-17'
import { icon } from './icons.js?v=20270101-17'
import { HISTORY_LINK } from './history-recite.js?v=20270101-17'
import { translationLink } from './translation.js?v=20270101-17'
import { filterOption, filterGroup, filterSubgroup, studyFilter } from './study-filter.js?v=20270101-17'
import { sidebarTitle } from './sidebar.js?v=20270101-17'
import { summarize, timeLeft, retryIds, quizItem, allQuestions, practiceFileCount, historyChapterOf, isMulti, isJudge, isOpen, isFill, fillRating, practiceRight, sameAnswer, normalizeAnswer, OPTION_LETTERS, blockDone, blockIsPart, blockKey, wrongInBlock, blockRetryIds, outlineIds, courseOutline, orderedTypes, assemblePaper, paperScore, paperPoints, mainlineOnly } from './quiz.js?v=20270101-17'
import { quizCoursesForView, practicePathArchived } from './archive.js?v=20270101-17'
import { formatRich } from './math.js?v=20270101-17'
import { examCountdownLabel, examFinished, examIsoDate, examItemsForView, examPhase, examShortName, examTone, examWeeks, nextExamItem, remainingExamItems, weekdayLabel, daysUntilExam } from './exam-calendar.js?v=20270101-17'

function wrapLabel(text) {
  return e(text).replace(/([、，])/g, '$1<wbr>').replace(/(章)(\s)/g, '$1<wbr>$2')
}

function choiceList(label, action, value, options, kind = '') {
  return `<div class="quiz-chapters${kind ? ' ' + kind : ''}" role="group" aria-label="${e(label)}">
    <p>${e(label)}<span>题数</span></p>
    ${options.map(([id, text]) => `<button type="button" data-action="${e(action)}" data-value="${e(id)}" aria-pressed="${String(id) === String(value)}">
      ${icon('library')}<span class="quiz-chapter-name">${wrapLabel(text)}</span>
    </button>`).join('')}
  </div>`
}

function menuSelect({ action, label, value, options, kind = '' }) {
  const current = options.find(([id]) => String(id) === String(value)) || options[0] || ['', '']
  const listId = `menu-${action}${kind ? '-' + kind : ''}`
  return `<div class="menu-select${kind ? ' ' + kind : ''}" data-menu>
    <button type="button" class="menu-select-trigger" data-action="menu-toggle" aria-haspopup="listbox" aria-expanded="false" aria-controls="${e(listId)}" aria-label="${e(label)}">
      <span>${e(current[1])}</span>${icon('chevron-down')}
    </button>
    <div class="menu-select-list" id="${e(listId)}" role="listbox" aria-label="${e(label)}" hidden>
      ${options.map(([id, text]) => `<button type="button" class="menu-select-option" role="option" data-action="${e(action)}" data-value="${e(id)}" aria-selected="${String(id) === String(value)}">${e(text)}</button>`).join('')}
    </div>
  </div>`
}

export const SECTIONS = {
  homeworks: { label: '作业', noun: '作业', unit: '项', all: '全部作业', search: '搜索作业、课程或说明' },
  notices: { label: '通知', noun: '通知', unit: '条', all: '全部通知', search: '搜索通知' },
  materials: { label: '资料库', noun: '资料', unit: '份', all: '全部资料', search: '搜索资料、课程或文件名' }
}
const STATUS = [['all', '全部'], ['pending', '待完成'], ['done', '已完成'], ['expired', '已截止']]
const SORTS = [['deadline-asc', '截止时间 · 由近到远'], ['deadline-desc', '截止时间 · 由远到近'], ['subject', '按课程分组']]
const FILE_KINDS = { pdf: 'pdf', doc: 'word', docx: 'word', ppt: 'slides', pptx: 'slides', md: 'text', png: 'image', jpg: 'image', jpeg: 'image', webp: 'image' }
const VIEWABLE = ['pdf', 'md', 'png', 'jpg', 'jpeg', 'webp']
const FOOTNOTES = {
  homeworks: '',
  notices: '',
  materials: '历史资料仅供学习参考，不代表本学期考试范围。PDF 可在浏览器中直接查看，Word 文件需下载后打开。'
}

function footnote(kind, state) {
  const note = `${e(FOOTNOTES[kind])}${state.classId !== 'all' ? ` 当前只显示与${e(classLabel(state.classId))}相关的内容。` : ''}`.trim()
  return note ? `<p class="footnote">${note}</p>` : ''
}
const prefs = state => ({ done: state.done || [], read: state.read || [] })
const listed = (data, kind, query = {}) => visibleItems(data, kind, query)
const listChrome = (kind, all, data, state, now) => {
  if (kind === 'homeworks') return all.length > 0
  if (kind === 'notices') return all.length > 0 || !examSchedule(data, state, now)
  return true
}
const classLabel = id => CLASSES.find(([value]) => value === id)?.[1] || ''
const isPending = (item, done, now) => !done.includes(item.id) && !deadlineState(item.deadline, now).expired
const isFiltered = (state, kind) => state.subject !== 'all' || state.filter !== 'all' || Boolean(state.query.trim()) || (kind === 'materials' && (state.format !== 'all' || (state.period || 'all') !== 'all'))
const platformOf = value => typeof value === 'string' && Object.hasOwn(SUBMISSION_PLATFORMS, value) && value !== 'none' ? SUBMISSION_PLATFORMS[value] : null
const meta = parts => parts.filter(Boolean).map(part => `<span>${e(part)}</span>`).join('')
const courseKicker = subject => `<span class="dot" data-tone="${courseTone(subject)}"></span>${e(shortCourse(subject))}`
const flow = (value, key, extra = '') => `data-flow="${value}" data-flow-key="${key}"${extra}`
const quizProgress = (value, max, label) => `<div class="quiz-progress" role="progressbar" aria-valuemin="0" aria-valuemax="${max}" aria-valuenow="${value}" aria-label="${label}"><span class="quiz-progress-fill" data-progress="${value}" data-progress-max="${max}"></span></div>`

export function studentView(data, state, kind, now = new Date()) {
  const parts = regions(data, state, kind, now)
  return `<div class="page" data-kind="${kind}">
  <section class="page-head">
    <div class="page-art" aria-hidden="true"></div>
    <div class="container page-head-inner">
      <div data-region="head">${parts.head}</div>
      ${parts.search ? searchBar(kind, state) : ''}
    </div>
  </section>
  <div class="container layout${parts.facets ? '' : ' layout--solo'}">
    ${parts.facets ? `<aside id="study-sidebar" class="layout-aside" data-region="facets">${parts.facets}</aside>` : ''}
    <div class="layout-main" data-region="body">${parts.body}</div>
  </div>
</div>`
}

export function regions(data, state, kind, now = new Date()) {
  const all = listed(data, kind, { classId: state.classId, archive: Boolean(state.archive) })
  const chrome = listChrome(kind, all, data, state, now)
  const facetHtml = chrome ? facets(kind, all, state) : ''
  return { head: pageHead(kind, all, state, now, data, Boolean(facetHtml)), facets: facetHtml, body: body(data, kind, all, state, now), search: chrome }
}

function pageHead(kind, all, state, now, data, sidebar = true) {
  const scope = state.classId && state.classId !== 'all' ? ` · ${classLabel(state.classId)}` : ''
  return `<p class="page-kicker">${icon('calendar')}<span>${e(formatDate(shanghaiDate(now), { weekday: true, now }))}${e(scope)}</span></p>
${sidebarTitle(SECTIONS[kind].label, sidebar)}
<p class="page-summary">${summary(kind, all, state, now, data)}</p>`
}

function summary(kind, all, state, now, data) {
  const { done, read } = prefs(state)
  if (kind === 'homeworks') {
    if (!all.length) return state.archive ? '目前没有布置作业，新作业发布后会自动出现在这里。' : '本学期作业已全部归档。'
    const pending = all.filter(item => isPending(item, done, now)).sort((a, b) => (a.deadline || '9').localeCompare(b.deadline || '9'))
    if (!pending.length) return '作业都已完成或截止，可以安心休息一下。'
    const days = deadlineState(pending[0].deadline, now).days
    const when = days === 0 ? '<em data-due="today">今天</em>截止' : days === 1 ? '<em data-due="tomorrow">明天</em>截止' : days !== null && days <= 7 ? `${days} 天后截止` : `在${e(formatDate(pending[0].deadline, { now }))}截止`
    return `还有 <strong ${flow(pending.length, 'home-pending')}>${pending.length}</strong> 项待完成，最近一项${when}。`
  }
  if (kind === 'notices') {
    if (!all.length) return examSchedule(data, state, now) ? '期末考试安排如下。' : '暂时没有通知，课程安排和考试信息会第一时间放在这里。'
    const unread = all.filter(item => !read.includes(item.id)).length
    return unread ? `<strong ${flow(unread, 'notice-unread')}>${unread}</strong> 条未读，共 ${all.length} 条通知。` : `${all.length} 条通知都已读过。`
  }
  if (!all.length) return '资料正在整理中，发布后会按课程归类在这里。'
  const courses = new Set(all.map(item => normalizeCourse(item.subject)).filter(Boolean)).size
  return `<strong ${flow(all.length, 'material-count')}>${all.length}</strong> 份资料，覆盖 ${courses} 门课程。`
}

function searchBar(kind, state) {
  const label = SECTIONS[kind].search
  return `<div class="search" role="search">
  ${icon('search', 'search-icon')}
  <input class="search-input" id="search" type="search" enterkeyhint="search" autocomplete="off" spellcheck="false" placeholder="${label}" aria-label="${label}" aria-keyshortcuts="Control+K Meta+K /" value="${e(state.query)}">
  <kbd class="search-kbd" aria-hidden="true">/</kbd>
  <button class="search-clear" type="button" data-action="clear-search" aria-label="清除搜索">${icon('x')}</button>
</div>`
}

function facetButton({ action, value, label, title = label, count, selected, tone, note = '' }) {
  return `<button class="facet${count ? '' : ' is-empty'}" type="button" data-action="${action}" data-value="${e(value)}" aria-pressed="${selected}"${title !== label ? ` title="${e(title)}"` : ''}>${tone === undefined ? '' : `<span class="dot" data-tone="${tone}"></span>`}<span class="facet-label">${e(label)}</span><span class="facet-count">${count}</span>${note && !count ? `<span class="facet-note">${note}</span>` : ''}</button>`
}

function facets(kind, all, state) {
  if (kind === 'notices') {
    const options = [['all', '全部通知', all.length], ...Object.entries(CATEGORIES.notices).map(([id, label]) => [id, label, all.filter(item => item.category === id).length])]
    return `<nav class="facets" aria-label="按类型筛选"><div class="facets-scroll" data-keep-scroll="facets">${options.map(([value, label, count]) => facetButton({ action: 'filter', value, label, count, selected: state.filter === value })).join('')}</div></nav>`
  }
  const counts = new Map()
  for (const item of all) { const course = normalizeCourse(item.subject); if (course) counts.set(course, (counts.get(course) || 0) + 1) }
  const extra = [...counts.keys()].filter(course => !CURRENT_COURSES.includes(course) && !OTHER_COURSES.includes(course))
  const others = [...OTHER_COURSES, ...extra].filter(course => counts.get(course))
  const selected = normalizeCourse(state.subject)
  const showEmptyCourses = Boolean(state.archive) || kind !== 'materials'
  const current = showEmptyCourses ? CURRENT_COURSES : CURRENT_COURSES.filter(name => counts.get(name))
  const course = name => facetButton({ action: 'subject', value: name, label: shortCourse(name), title: name, count: counts.get(name) || 0, selected: selected === name, tone: courseTone(name), note: kind === 'materials' ? '待补充' : '' })
  return `<nav class="facets" aria-label="按课程筛选"><div class="facets-scroll" data-keep-scroll="facets">
${facetButton({ action: 'subject', value: 'all', label: '全部课程', count: all.length, selected: state.subject === 'all' })}
<p class="facet-heading">本学期</p>${current.map(course).join('')}
${others.length ? `<p class="facet-heading">其他课程</p>${others.map(course).join('')}` : ''}
</div></nav>`
}

function segments(kind, all, scoped, state, done, now) {
  let options
  if (kind === 'homeworks') {
    const count = { all: scoped.length, pending: scoped.filter(item => isPending(item, done, now)).length, done: scoped.filter(item => done.includes(item.id)).length, expired: scoped.filter(item => deadlineState(item.deadline, now).expired).length }
    options = STATUS.map(([value, label]) => [value, label, count[value]])
  } else if (kind === 'materials') {
    const present = Object.keys(CATEGORIES.materials).filter(id => id === state.filter || all.some(item => item.category === id))
    if (present.length < 2) return ''
    options = [['all', '全部', scoped.length], ...present.map(id => [id, CATEGORIES.materials[id], scoped.filter(item => item.category === id).length])]
  } else return ''
  return `<div class="segmented" role="group" aria-label="${kind === 'homeworks' ? '按状态筛选' : '按用途筛选'}" data-keep-scroll="segments">${options.map(([value, label, count]) => `<button class="segment" type="button" data-action="filter" data-value="${value}" aria-pressed="${state.filter === value}">${label}<span class="segment-count">${count}</span></button>`).join('')}</div>`
}

function periodFilter(data, kind, state, done) {
  if (kind !== 'materials') return ''
  const selected = state.period || 'all'
  const pool = listed(data, kind, { ...state, done, period: 'all', filter: 'all', archive: Boolean(state.archive) })
  const options = [['all', '全部'], ...Object.entries(MATERIAL_PERIODS)]
  return `<div class="period-filter"><span class="period-filter-label" id="period-filter-label">时期</span><div class="segmented" role="group" aria-labelledby="period-filter-label" data-keep-scroll="periods">${options.map(([value, label]) => {
    const count = value === 'all' ? pool.length : pool.filter(item => item.period === value).length
    return `<button class="segment" type="button" data-action="period" data-value="${value}" aria-pressed="${selected === value}">${label}<span class="segment-count">${count}</span></button>`
  }).join('')}</div></div>`
}

function resultsTools(kind, all, list, state) {
  const tools = []
  if (isFiltered(state, kind)) tools.push('<button class="text-button" type="button" data-action="reset">清除筛选</button>')
  if (kind === 'notices' && list.some(item => !prefs(state).read.includes(item.id))) tools.push('<button class="text-button" type="button" data-action="mark-all-read">全部标为已读</button>')
  if (kind === 'homeworks' && all.length) tools.push(selectChip('sort', '排序方式', SORTS, state.sort))
  if (kind === 'materials') {
    const formats = [...new Set(all.flatMap(item => item.attachments.map(file => fileExtension(file.name))).filter(Boolean))].sort()
    if (formats.length > 1 || state.format !== 'all') tools.push(selectChip('format', '文件格式', [['all', '全部格式'], ...formats.map(ext => [ext, ext.toUpperCase()])], state.format))
  }
  return tools.join('')
}

function selectChip(action, label, options, value) {
  return menuSelect({ action, label, value, options, kind: 'select-chip' })
}

function examListWhen(item, now) {
  const label = examCountdownLabel(item, now)
  const days = daysUntilExam(item, now)
  if (label === '还有 ' + days + ' 天') return `${days} 天后`
  return label
}

function examFocus(item, now, remainingCount) {
  if (!item) return ''
  const phase = examPhase(item, now)
  const days = daysUntilExam(item, now)
  const iso = examIsoDate(item, now)
  const weekday = item.weekday || (iso ? weekdayLabel(iso) : '')
  const count = !iso ? '' : phase === 'live' || phase === 'today'
    ? `<strong class="exam-focus-count" data-phase="${phase}">${phase === 'live' ? '进行中' : '今天'}</strong>`
    : `<strong class="exam-focus-count"><span ${flow(days, 'exam-next-days')}>${days}</span></strong><span class="exam-focus-unit">天后</span>`
  return `<div class="exam-focus" data-phase="${phase}" data-exam-tone="${examTone(item.subject)}">
    <div class="exam-focus-main">
      <p class="exam-focus-kicker">下一场考试 · ${e(item.date || '')} ${e(weekday)}</p>
      <h3 class="exam-focus-subject">${e(item.subject || '')}</h3>
      <p class="exam-focus-when"><span>${e(item.time || '')}</span>${item.place ? `<span class="exam-place">${e(item.place)}</span>` : ''}${item.note ? `<span class="exam-note">${e(item.note)}</span>` : ''}</p>
    </div>
    <div class="exam-focus-count-wrap">${count}</div>
    <div class="exam-focus-foot">
      <span class="exam-focus-remain">${remainingCount ? `剩余 ${remainingCount} 场考试` : '本学期考试已结束'}</span>
      ${remainingCount ? `<button class="exam-ics" type="button" data-action="exam-ics">${icon('calendar')}加入手机日历</button>` : ''}
    </div>
  </div>`
}

function examCalendar(items, now, nextIso = '') {
  const weeks = examWeeks(items, now)
  if (!weeks.length) return ''
  const today = shanghaiDate(now)
  const byDate = new Map()
  for (const item of items) {
    const iso = examIsoDate(item, now)
    if (!iso) continue
    if (!byDate.has(iso)) byDate.set(iso, [])
    byDate.get(iso).push(item)
  }
  const head = ['一', '二', '三', '四', '五', '六', '日'].map(label => `<span class="exam-cal-dow">${label}</span>`).join('')
  const body = weeks.map(week => week.map(iso => {
    const exams = byDate.get(iso) || []
    const day = Number(iso.slice(8))
    const classes = ['exam-day']
    if (iso === today) classes.push('is-today')
    if (exams.length) classes.push('has-exam')
    if (iso === nextIso) classes.push('is-next')
    if (exams.length && exams.every(item => examFinished(item, now))) classes.push('is-done')
    const names = exams.map(item => `<span class="exam-day-name">${e(examShortName(item.subject))}</span>`).join('')
    const mark = exams.length && iso !== nextIso && !exams.every(item => examFinished(item, now)) ? '<span class="exam-day-dot" aria-hidden="true"></span>' : ''
    const inner = `<span class="exam-day-num">${day}</span>${mark}${names}`
    if (!exams.length) return `<div class="${classes.join(' ')}">${inner}</div>`
    return `<button class="${classes.join(' ')}" type="button" data-action="exam-day" data-value="${iso}" data-exam-tone="${examTone(exams[0].subject)}" aria-label="${e(iso)} ${exams.map(item => item.subject).join('、')}">${inner}</button>`
  }).join('')).join('')
  return `<div class="exam-cal" aria-label="考试周日历"><div class="exam-cal-head">${head}</div><div class="exam-cal-grid">${body}</div></div>`
}

function examTimeline(items, now) {
  return `<ol class="exam-list">${items.map(item => {
    const iso = examIsoDate(item, now)
    const done = examFinished(item, now)
    const note = item.note ? `<span class="exam-note">${e(item.note)}</span>` : ''
    const dayNum = iso ? iso.slice(8) : ''
    const month = iso ? `${Number(iso.slice(5, 7))}月` : ''
    const weekday = item.weekday || (iso ? weekdayLabel(iso) : '')
    return `<li class="exam-item${done ? ' is-done' : ''}" data-exam-date="${e(iso)}" data-exam-tone="${examTone(item.subject)}" data-phase="${examPhase(item, now)}">
    <div class="exam-when"><span class="exam-date">${e(dayNum || item.date || '')}</span><span class="exam-week">${e([month, weekday].filter(Boolean).join(' · ') || item.date || '')}</span></div>
    <div class="exam-main"><span class="exam-subject">${e(item.subject || '')}</span><span class="exam-meta"><span>${e(item.time || '')}</span>${item.place ? `<span class="exam-place">${e(item.place)}</span>` : ''}${note}</span></div>
    <span class="exam-when-left">${e(examListWhen(item, now))}</span>
  </li>`
  }).join('')}</ol>`
}

function examSchedule(data, state, now) {
  const schedule = data && data.examSchedule
  const archive = Boolean(state?.archive)
  const rows = examItemsForView(schedule, { archive, now })
  if (!rows.length) return ''
  const remaining = remainingExamItems(schedule, now)
  const next = nextExamItem(schedule, now)
  return `<section class="exam-board" aria-label="${e(schedule.title || '期末考试安排')}">
    <div class="exam-board-head"><h2>${e(schedule.title || '期末考试安排')}</h2>${schedule.note ? `<p>${e(schedule.note)}</p>` : ''}</div>
    ${examFocus(next, now, remaining.length)}
    ${examCalendar(rows, now, next ? examIsoDate(next, now) : '')}
    ${examTimeline(rows, now)}
  </section>`
}

function body(data, kind, all, state, now) {
  const { done } = prefs(state)
  const query = { ...state, done, archive: Boolean(state.archive) }
  const scoped = listed(data, kind, { ...query, filter: 'all' })
  const list = listed(data, kind, query)
  const keyword = state.query.trim()
  const title = keyword ? `搜索“${e(keyword)}”` : state.subject !== 'all' ? e(normalizeCourse(state.subject)) : kind === 'notices' && state.filter !== 'all' ? CATEGORIES.notices[state.filter] || SECTIONS[kind].all : SECTIONS[kind].all
  const shown = list.slice(0, state.limit)
  const rest = list.length - shown.length
  if (!listChrome(kind, all, data, state, now)) {
    if (kind === 'notices') return examSchedule(data, state, now)
    return emptyState(kind, all, state)
  }
  return `${kind === 'notices' ? examSchedule(data, state, now) : ''}${periodFilter(data, kind, state, done)}${segments(kind, all, scoped, state, done, now)}
<div class="results-head">
  <h2 class="results-title" data-count="${list.length}" data-unit="${SECTIONS[kind].unit}"><span class="results-name">${title}</span><span class="results-count"><span ${flow(list.length, 'results-count')}>${list.length}</span> ${SECTIONS[kind].unit}</span></h2>
  <div class="results-tools">${resultsTools(kind, all, list, state)}</div>
</div>
${shown.length ? groups(kind, shown, state, now) : emptyState(kind, all, state)}
${rest > 0 ? `<button class="load-more" type="button" data-action="more">显示更多<span>还有 ${rest} 条</span></button>` : ''}
${footnote(kind, state)}`
}

function groups(kind, items, state, now) {
  let sections, row
  if (kind === 'homeworks') {
    sections = groupHomeworks(items, { done: prefs(state).done, sort: state.sort, now })
    row = item => homeworkRow(item, state, now)
  } else if (kind === 'materials') {
    const byCourse = state.subject === 'all'
    sections = byCourse ? groupBy(items, item => normalizeCourse(item.subject) || '未分类课程') : groupBy(items, item => item.category, key => CATEGORIES.materials[key] || '其他')
    row = item => materialCard(item, { hide: byCourse ? 'course' : 'category', archive: Boolean(state.archive) })
  } else {
    sections = [{ key: 'all', label: '', items }]
    row = item => noticeRow(item, state, now)
  }
  const courseGrouped = (kind === 'materials' && state.subject === 'all') || (kind === 'homeworks' && state.sort === 'subject')
  return sections.map(({ key, label, items: rows }) => `<section class="group" data-group="${e(key)}"${label ? ` aria-label="${e(label)}"` : ''}>
${label ? `<h3 class="group-head">${courseGrouped ? `<span class="dot" data-tone="${courseTone(key)}"></span>` : ''}<span class="group-label">${e(label)}</span><span class="group-count">${rows.length}</span></h3>` : ''}
<div class="rows">${rows.map(row).join('')}</div>
</section>`).join('')
}

function emptyState(kind, all, state) {
  const { noun } = SECTIONS[kind]
  const box = (symbol, title, text, button = '') => `<div class="empty"><span class="empty-icon">${icon(symbol)}</span><p class="empty-title">${title}</p><p class="empty-text">${text}</p>${button}</div>`
  if (!all.length) {
    const scoped = state.classId !== 'all'
    if (kind === 'homeworks' && !state.archive && !scoped) return box('inbox', '本学期作业已全部归档', '新作业发布后会显示在这里。')
    return box('inbox', scoped ? `${e(classLabel(state.classId))}暂时没有${noun}` : `暂时没有${noun}`, kind === 'materials' ? '资料整理好后会按课程出现在这里。' : '发布后会自动出现在这里，不用再翻聊天记录。', scoped ? '<button class="button button--secondary" type="button" data-action="all-classes">查看全部班级</button>' : '')
  }
  const courseOnly = state.subject !== 'all' && state.filter === 'all' && !state.query.trim() && state.format === 'all' && (state.period || 'all') === 'all'
  if (courseOnly) return box('inbox', `${e(shortCourse(state.subject))}还没有${noun}`, '内容发布后会出现在这里。', '<button class="button button--secondary" type="button" data-action="subject" data-value="all">查看全部课程</button>')
  return box('search', '没有找到匹配的内容', '换个关键词试试，或清除筛选条件。', '<button class="button button--secondary" type="button" data-action="reset">清除筛选</button>')
}

function fileBadge(ext) {
  return `<span class="file-badge" data-kind="${FILE_KINDS[ext] || 'other'}" aria-hidden="true">${e((ext || '文件').toUpperCase().slice(0, 4))}</span>`
}

function dueState(item, isDone, now) {
  const { days, expired } = deadlineState(item.deadline, now)
  if (isDone) return ['done', '']
  if (days === null) return ['later', '']
  if (expired) return ['expired', '已截止']
  if (days === 0) return ['today', '今天']
  if (days === 1) return ['tomorrow', '明天']
  return [days <= 7 ? 'week' : 'later', days <= 30 ? `${days} 天` : formatDate(item.deadline, { now })]
}

export function homeworkRow(item, state = {}, now = new Date()) {
  const isDone = prefs(state).done.includes(item.id)
  const [due, badge] = dueState(item, isDone, now)
  const platform = platformOf(item.submissionPlatform)
  const id = e(item.id)
  return `<article class="row hw-row${isDone ? ' is-done' : ''}" data-id="${id}" data-due="${due}">
<button class="check" type="button" data-action="toggle-done" data-id="${id}" aria-pressed="${isDone}" aria-label="标记完成：${e(item.title)}">${icon('check')}</button>
<button class="row-main" type="button" data-action="open" data-id="${id}">
<span class="row-text"><span class="row-kicker">${courseKicker(item.subject)}</span><span class="row-title">${e(item.title)}</span><span class="row-meta">${meta([`${formatDate(item.deadline, { weekday: true, now })}截止`, platform && (item.submissionPlatform === 'notebook' ? '作业本提交' : `${platform.label}提交`)])}</span></span>
${badge ? `<span class="due-badge">${e(badge)}</span>` : ''}
</button>
</article>`
}

export function noticeRow(item, state = {}, now = new Date()) {
  const unread = !prefs(state).read.includes(item.id)
  const excerpt = String(item.description || item.content || '').replace(/\s+/g, ' ').trim().slice(0, 120)
  const date = formatDate(item.updatedAt, { now })
  return `<article class="row notice-row${unread ? ' is-unread' : ''}" data-id="${e(item.id)}">
<button class="row-main" type="button" data-action="open" data-id="${e(item.id)}">
<span class="row-text"><span class="row-kicker"><span class="tag" data-category="${e(item.category)}">${e(CATEGORIES.notices[item.category] || '通知')}</span>${date ? `<span>${e(date)}</span>` : ''}${unread ? '<span class="visually-hidden">未读</span>' : ''}</span><span class="row-title">${e(item.title)}</span>${excerpt ? `<span class="row-excerpt">${e(excerpt)}</span>` : ''}</span>
${icon('chevron-right', 'row-chevron')}
</button>
</article>`
}

function periodTag(item) {
  const label = MATERIAL_PERIODS[item.period]
  return label ? `<span class="tag" data-period="${e(item.period)}">${e(label)}</span>` : ''
}

const practiceLinks = {
  'material-english3-review-word': [['english/reading', '去刷题'], ['english/cloze', '选词填空'], ['english/matching', '段落匹配'], ['english/listening', '听力']],
  'material-00fe07334100fa3f': [['english/reading', '去刷题']],
  'material-python-current-choice': [['python/book', '去刷题']],
  'material-python-current-programming': [['code', '编程实操']],
  'material-python-current-mock': [['python/o', '刷 O 卷'], ['python/p', '刷 P 卷'], ['code', '编程实操']],
  'material-db155f4d9e5faf62': [['psychology/b', '刷 B 卷']],
  'material-78ff7821bad42e36': [['psychology/b', '刷 B 卷']],
  'material-c8c8237a82f4fb2b': [['psychology/class', '去刷题']],
  'material-d3388503a077d085': [['psychology/review', '刷选择题'], ['psychology/cards', '填空闪卡']],
  'material-a59daa7e1e3e0a30': [['gangyao/class-single', '刷单选题'], ['gangyao/class-multi', '刷多选题']],
  'material-be09d51c41565a65': [['gangyao/review-single', '刷单选题'], ['gangyao/review-judge', '刷判断题']],
}

const quizCourseSubjects = {
  english: '大学英语三',
  python: 'Python语言程序设计',
  psychology: '心理学',
  xigai: '习近平新时代中国特色社会主义思想概论',
  gangyao: '中国近现代史纲要'
}

function quizCourseName(path) {
  const id = String(path || '').split('/')[0]
  return shortCourse(quizCourseSubjects[id] || id)
}

function materialQuizLinks(id, archive = false) {
  if (id === 'material-c4c2a22500cff576') return '<div class="material-quiz"><span>配套大题练习</span><a class="button button--small" href="#history-recite">去背诵</a></div>'

  const files = practiceLinks[id]
  if (!Array.isArray(files)) return ''
  const visible = archive ? files : files.filter(([path]) => !practicePathArchived(path))
  if (!visible.length) return ''
  const kind = id.startsWith('material-english3') || id === 'material-00fe07334100fa3f' ? '客观题练习' : visible.some(([path]) => path === 'code') && visible.every(([path]) => path === 'code') ? '编程实操' : visible.some(([path]) => path.endsWith('/cards') || path === 'code') ? '配套练习' : '仅选择题'
  return `<div class="material-quiz"><span>${icon('quiz')}${kind}</span>
    ${visible.map(([path, label]) => {
      const href = path === 'code' ? '#code' : `#quiz/${path}`
      const course = path === 'code' ? 'Python' : quizCourseName(path)
      return `<a href="${href}" class="button button--small" aria-label="${course} ${label}，${kind}">${label}</a>`
    }).join('')}
  </div>`
}

export function materialCard(item, { hide = '', archive = false } = {}) {
  const files = item.attachments
  const size = files.reduce((sum, file) => sum + (file.size || 0), 0)
  return `<article class="row file-row" data-id="${e(item.id)}">
<button class="row-main" type="button" data-action="open" data-id="${e(item.id)}">
${fileBadge(fileExtension(files[0]?.name))}
<span class="row-text"><span class="row-title">${e(item.title)}</span><span class="row-meta">${meta([hide !== 'course' && normalizeCourse(item.subject) && shortCourse(item.subject), hide !== 'category' && CATEGORIES.materials[item.category], files.length > 1 && `${files.length} 个版本`, size && formatSize(size), item.year && `${item.year} 年版`])}</span></span>
${periodTag(item)}
${icon('chevron-right', 'row-chevron')}
</button>
${materialQuizLinks(item.id, archive)}
</article>`
}

function fileItem(file) {
  const url = safeUrl(file.url)
  if (!url) return ''
  const ext = fileExtension(file.name)
  const local = url.startsWith('files/')
  const viewable = VIEWABLE.includes(ext)
  const open = `<a class="button button--small button--secondary" href="${e(url)}" target="_blank" rel="noopener noreferrer"${local && !viewable ? ` download="${e(file.name)}"` : ''}>${viewable ? '查看' : local ? '下载' : '打开'}</a>`
  const download = local && viewable ? `<a class="icon-button icon-button--small" href="${e(url)}" download="${e(file.name)}" aria-label="下载 ${e(file.name)}" title="下载">${icon('download')}</a>` : ''
  return `<div class="file">${fileBadge(ext)}<div class="file-info"><span class="file-name">${e(file.name)}</span><span class="file-meta">${e([file.size ? formatSize(file.size) : '', viewable ? '可在浏览器中查看' : '下载后用对应应用打开'].filter(Boolean).join(' · '))}</span></div><div class="file-actions">${open}${download}</div></div>${/^(png|jpe?g|webp)$/.test(ext) ? `<img class="detail-image" src="${e(url)}" alt="${e(file.name)}" loading="lazy">` : ''}`
}

export function detailView(item, kind, state = {}, now = new Date()) {
  const isDone = prefs(state).done.includes(item.id)
  const classes = item.targetClasses.map(classLabel).filter(Boolean).join('、')
  const facts = []
  let kicker
  if (kind === 'homeworks') {
    const due = deadlineState(item.deadline, now)
    const platform = platformOf(item.submissionPlatform)
    kicker = courseKicker(item.subject)
    facts.push(['截止', `${formatDate(item.deadline, { weekday: true, now })}${due.days === null ? '' : ` · ${due.label}`}`], ['课程', normalizeCourse(item.subject)])
    if (platform) facts.push(['提交', platform.label])
  } else if (kind === 'notices') {
    kicker = `<span class="tag" data-category="${e(item.category)}">${e(CATEGORIES.notices[item.category] || '通知')}</span>`
  } else {
    const period = MATERIAL_PERIODS[item.period]
    kicker = `${periodTag(item)}${normalizeCourse(item.subject) ? courseKicker(item.subject) : period ? '' : '资料'}`
    if (normalizeCourse(item.subject)) facts.push(['课程', normalizeCourse(item.subject)])
    if (period) facts.push(['学期', period])
    facts.push(['用途', CATEGORIES.materials[item.category] || '其他'])
    if (item.year) facts.push(['年份', `${item.year} 年版`])
  }
  facts.push(['范围', classes === '全体' ? '全体同学' : classes])
  if (item.updatedAt) facts.push(['更新', formatDate(item.updatedAt, { now })])
  const text = String(item.description || item.content || '')
  const files = item.attachments.map(fileItem).join('')
  const actions = kind === 'homeworks'
    ? `${submissionLink(item.submissionPlatform, true)}<button class="button button--secondary" type="button" data-action="toggle-done" data-id="${e(item.id)}" aria-pressed="${isDone}">${icon('check')}${isDone ? '已完成' : '标记完成'}</button>`
    : ''
  return `<header class="sheet-head"><p class="sheet-kicker">${kicker}</p><button class="icon-button" type="button" data-action="close" aria-label="关闭详情">${icon('x')}</button></header>
<div class="sheet-body">
<h2 class="sheet-title" id="detail-title">${e(item.title)}</h2>
<dl class="facts">${facts.map(([term, value]) => `<div><dt>${term}</dt><dd>${e(value)}</dd></div>`).join('')}</dl>
${text ? `<div class="prose">${e(text)}</div>` : ''}
${kind === 'materials' ? materialQuizLinks(item.id, Boolean(state.archive)) : ''}
${files ? `<section class="attachments" aria-label="附件"><h3 class="attachments-head">附件<span>${item.attachments.length}</span></h3>${files}</section>` : ''}
</div>
<footer class="sheet-foot">${actions}<button class="button button--ghost" type="button" data-action="share" data-id="${e(item.id)}">${icon('share')}分享</button></footer>`
}

// Names of the current block and of the whole question file it belongs to.
function blockNames(scope) {
  const { course, file, chapter } = scope
  const unit = course.id === 'xigai' ? '讲' : '章'
  const fileName = file ? file.label : course.files.length === 1 ? course.files[0].label : '全部文件'
  const outline = courseOutline(course, scope.file)
  if (outline && chapter) {
    for (const group of outline) {
      if (group.id === chapter) return { block: group.title, file: fileName }
      const type = group.types.find(item => item.id === chapter)
      if (type) return { block: `${group.title} · ${type.title}`, file: fileName }
    }
  }
  if (!chapter || !course.chapters) return { block: fileName, file: fileName }
  const name = course.chapters[Number(chapter) - 1] || ''
  const block = course.id === 'xigai' ? name : `第 ${chapter} 章 · ${name}`
  return { block, file: fileName }
}

// Short labels only; the block name is already the page title.
function blockRestartButtons(scope) {
  const part = blockIsPart(scope)
  const paper = !part && Boolean(scope.file?.paper)
  return `<button class="button button--primary" aria-keyshortcuts="Shift+R" title="快捷键 Shift+R" data-action="quiz-reset">${icon('refresh')}${paper ? '整卷重练' : '整组重练'}</button>
    ${part ? `<button class="button button--secondary" data-action="quiz-reset-file">整卷重练</button>` : ''}`
}

// A topic that merely repeats the lecture/chapter name adds nothing.
function repeatsBlockName(topic, scope) {
  const t = String(topic || '').trim()
  if (!t) return true
  const names = [blockNames(scope).block, ...(scope.course.chapters || [])]
  return names.some(name => String(name).replace(/^第\s*\d+\s*[讲章]\s*/, '').trim() === t)
}

function blockResult(scope, stats) {
  const { course, order, session } = scope
  const names = blockNames(scope)
  if(scope.qtype) names.block += ' · '+displayQuizType(course,scope.qtype)
  const wrong = wrongInBlock(scope)
  const retry = blockRetryIds(scope)
  const rate = Math.round(100 * stats.correct / order.length)
  const openPractice = Boolean(course.openPractice) && order.some(id => isOpen(quizItem(course, id)))
  const fillIds=order.filter(id=>isFill(quizItem(course,id)))
  const fillCorrect=fillIds.filter(id=>session.answers[id]==='fill-right').length
  const fillWrong=fillIds.filter(id=>session.answers[id]==='fill-wrong').length
  const objectiveIds=order.filter(id=>!isOpen(quizItem(course,id)))
  const objectiveCorrect=objectiveIds.filter(id=>practiceRight(quizItem(course,id),session.answers[id])).length
  const objectiveCounts=openPractice&&objectiveIds.length?`<p class="quiz-block-counts"><span>选择答对 <b class="is-right">${objectiveCorrect}</b></span><span>选择答错 <b class="is-wrong">${objectiveIds.length-objectiveCorrect}</b></span></p>`:''
  const allFill=fillIds.length===order.length
  const mainCount=allFill?fillCorrect+fillWrong:openPractice?stats.answered:rate
  const mainLabel=allFill?'已自评':openPractice?(objectiveIds.length?'已完成':'已看解析'):'正确率'
  const fillCounts=fillIds.length?`<p class="quiz-block-counts"><span>填空正确 <b class="is-right">${fillCorrect}</b></span><span>填空错误 <b class="is-wrong">${fillWrong}</b></span><span>填空未自评 <b>${fillIds.length-fillCorrect-fillWrong}</b></span></p>`:''
  return `<section class="quiz-card quiz-results quiz-block-result" aria-label="本组结果">
    <h2 class="quiz-block-title" tabindex="-1">${e(names.block)}</h2>
    <div class="quiz-block-score"><strong ${flow(mainCount, 'block-rate', openPractice ? ' data-flow-from="0"' : ' data-flow-suffix="%" data-flow-from="0"')}>${openPractice ? mainCount : `${rate}<small>%</small>`}</strong><span>${mainLabel}</span></div>
    <p class="quiz-block-counts">${openPractice ? `<span>已看 <b class="is-right">${stats.answered}</b></span>${stats.blank ? `<span>未看 <b>${stats.blank}</b></span>` : ''}` : `<span>答对 <b class="is-right" ${flow(stats.correct, 'block-correct', ' data-flow-from="0"')}>${stats.correct}</b></span><span>答错 <b${stats.missed.length ? ' class="is-wrong"' : ''} ${flow(stats.missed.length, 'block-missed', ' data-flow-from="0"')}>${stats.missed.length}</b></span>${stats.blank ? `<span>未答 <b ${flow(stats.blank, 'block-blank', ' data-flow-from="0"')}>${stats.blank}</b></span>` : ''}`}</p>
    ${objectiveCounts}
    ${fillCounts}
    <div class="quiz-result-actions quiz-block-actions">
      ${blockRestartButtons(scope)}
      ${retry.length ? `<button class="button button--secondary" data-action="quiz-block-retry">只练错题</button>` : ''}
      <button class="button button--ghost" data-action="quiz-review">查看题目</button>
    </div>
    ${wrong.length ? `<h3>错题</h3><div class="quiz-review quiz-block-wrong">${wrong.map(id => {
      const index = order.indexOf(id)
      const item = quizItem(course, id)
      const topic = repeatsBlockName(item.topic, scope) ? '' : `<span>${e(item.topic)}</span>`
      return `<button data-action="quiz-review" data-value="${index}" aria-label="查看第 ${index + 1} 题解析"><b>${index + 1}</b>${topic}<small>${isFill(item)?'自评错误 · 查看参考答案':`你选 ${e(session.answers[id])} · 答案 ${e(item.answer)}`}</small></button>`
    }).join('')}` : ''}
  </section>`
}

function blockReviewBar(scope, stats) {
  const allOpen = scope.order.some(id => isOpen(quizItem(scope.course,id)))
  const restart = blockRestartButtons(scope).replace('button--primary', 'button--secondary button--small').replace('button--secondary" data-action="quiz-reset-file"', 'button--secondary button--small" data-action="quiz-reset-file"').replace(icon('refresh'), '')
  return `<section class="quiz-card quiz-block-bar" aria-label="本组结果">
    <p class="quiz-block-bar-score">${allOpen ? `已看解析 <strong ${flow(stats.answered, 'block-bar-rate')}>${stats.answered}<small>/${scope.order.length}</small></strong>` : `正确率 <strong ${flow(Math.round(100 * stats.correct / scope.order.length), 'block-bar-rate')}>${Math.round(100 * stats.correct / scope.order.length)}<small>%</small></strong>`}</p>
    <div class="quiz-block-bar-actions">
      <button class="button button--ghost button--small" data-action="quiz-show-result">返回结果</button>
      ${restart}
    </div>
  </section>`
}

function displayQuizType(course,type) {
  if(!type) return '全部题型'
  if(type==='选择') return course.openPractice?'选择题':'单选题'
  return type.endsWith('题')?type:type+'题'
}
function quizPicker(catalog, scope, archive = false) {
  const {course,file,chapter,cards,qtype}=scope
  const courses=quizCoursesForView(catalog,archive)
  const all=course.files.length===1 ? course.files[0].id : ''
  const source=cards?'cards':file?.id || all
  const groups=[]
  const scopeTitle=shortCourse(course.subject)
  const option=(action,value,label,count='',selected=false,symbol='')=>filterOption({action,value,label,count,selected,symbol})
  groups.push(filterGroup({label:'科目',symbol:'library',current:scopeTitle,body:courses.map(item=>option('quiz-course',item.id,shortCourse(item.subject),'',course.id===item.id,'library')).join('')}))
  let chapterName='',typeName='',sourceName=''
  if(cards) {
    const total=course.flashcards.reduce((n,g)=>n+g.cards.length,0)
    chapterName=cards.chapter?course.flashcards[Number(cards.chapter)-1]?.title:'全部主题'
    groups.push(filterGroup({label:'按章节分类',symbol:'layers',current:chapterName,
      body:option('card-chapter','','全部主题',total+' 张',!cards.chapter)+course.flashcards.map((g,i)=>option('card-chapter',String(i+1),g.title,g.cards.length+' 张',cards.chapter===String(i+1))).join('')}))
  } else {
    const outline=courseOutline(course,file)
    const ids=scope.ids||[]
    const progress=raw=>{const filtered=mainlineOnly(course,raw);const done=filtered.filter(id=>(scope.practiceAnswers||{})[id]).length;return done+' / '+filtered.length}
    if(outline && !file?.paper) {
      const rows=outline.map(g=>({g,ids:g.types.flatMap(t=>t.ids).filter(id=>ids.includes(id))})).filter(x=>x.ids.length)
      const picked=rows.find(({g})=>g.id===chapter||g.types.some(t=>t.id===chapter))
      const sub=picked?.g.types.find(t=>t.id===chapter)
      chapterName=chapter?(sub?picked.g.title+' · '+sub.title:picked?.g.title||'全部章节'):'全部章节'
      const body=option('quiz-chapter','','全部章节',progress(ids),!chapter,'library')+rows.map(({g,ids:groupIds})=>filterSubgroup({label:g.title,count:progress(groupIds),selected:g.id===chapter||g.types.some(t=>t.id===chapter),body:
        option('quiz-chapter',g.id,'本章全部',progress(groupIds),g.id===chapter,'library')+
        g.types.map(t=>({t,ids:t.ids.filter(id=>ids.includes(id))})).filter(x=>x.ids.length).map(({t,ids})=>option('quiz-chapter',t.id,t.title,progress(ids),t.id===chapter)).join('')})).join('')
      groups.push(filterGroup({label:'按章节分类',symbol:'layers',current:chapterName,body}))
    }else if(course.chapters&&!file?.paper){
      chapterName=chapter?course.chapters[Number(chapter)-1]||'全部章节':'全部章节'
      const getIds=id=>scope.historyChapterIds?.[id]||ids.filter(key=>key.startsWith(id+'-'))
      const body=option('quiz-chapter','','全部章节',progress(ids),!chapter,'library')+course.chapters.map((name,i)=>({id:String(i+1),name,ids:getIds(String(i+1))})).filter(x=>x.ids.length).map(x=>option('quiz-chapter',x.id,'第'+x.id+(course.id==='xigai'?'讲 · ':'章 · ')+x.name,progress(x.ids),chapter===x.id)).join('')
      groups.push(filterGroup({label:'按章节分类',symbol:'layers',current:chapterName,body}))
    }
    if(course.id==='english'){
      typeName=file?.name||'全部题型'
      groups.push(filterGroup({label:'按题型分类',symbol:'grid',current:typeName,kind:'english-type-picker',body:option('quiz-file','','全部题型',allQuestions(course).length+' 题',!file)+course.files.map(f=>option('quiz-file',f.id,f.name,f.ids.length+' 题',f.id===file?.id)).join('')}))
    }else if(!file?.paper){
      const pool=mainlineOnly(course,scope.chapterIds||ids)
      let types=orderedTypes(course,pool)
      if(!course.openPractice) types=types.sort((a,b)=>['选择','多选','判断'].indexOf(a.type)-['选择','多选','判断'].indexOf(b.type))
      if(types.length){
        typeName=displayQuizType(course,qtype)
        groups.push(filterGroup({label:'按题型分类',symbol:'grid',current:typeName,body:option('quiz-qtype','','全部题型',pool.length+' 题',!qtype)+types.map(t=>option('quiz-qtype',t.type,displayQuizType(course,t.type),t.count+' 题',qtype===t.type)).join('')}))
      }
    }
  }
  if(course.id!=='english'&&(course.files.length>1||course.flashcards)){
    const options=course.files.map(f=>option('quiz-file',f.id,f.name,practiceFileCount(course,f)+' 题',source===f.id,'file'))
    if(course.files.length>1)options.unshift(option('quiz-file','','全部文件 · 去重 '+allQuestions(course).length+' 题','',!file&&!cards,'library'))
    if(course.flashcards)options.push(option('quiz-file','cards','填空闪卡',course.flashcards.reduce((n,g)=>n+g.cards.length,0)+' 张',Boolean(cards),'library'))
    sourceName=cards?'填空闪卡':file?.label||'全部文件'
    groups.push(filterGroup({label:'题目文件',symbol:'file',current:sourceName,body:options.join('')}))
  }
  const shortcuts=course.id==='gangyao'?'<a class="study-filter-shortcut" href="#history-recite">'+icon('library')+'大题背诵</a>':
    archive&&course.id==='english'?'<a class="study-filter-shortcut" href="#translation">'+icon('library')+'翻译练习</a>':
    archive&&course.id==='python'?'<a class="study-filter-shortcut" href="#code">'+icon('quiz')+'编程实操</a><a class="study-filter-shortcut" href="#code//memorize">'+icon('library')+'编程背题</a>':''
  const count=cards?cards.ids.length+' 张':(scope.selected?.length||0)+' 题'
  return studyFilter({chips:[scopeTitle,chapterName,typeName,sourceName],count,groups:groups.join(''),resetAction:'quiz-clear-filters',shortcuts})
}

function quizSetup(scope) {
  const { selected, course, file } = scope
  if (course.paper) {
    const paper = assemblePaper(course, () => 0)
    const lines = paper.sections.map(section => `${section.title} ${section.ids.length} 题，每题 ${section.points} 分`).join('；')
    return `<form class="quiz-card quiz-setup" id="exam-setup">
      <h2>${e(shortCourse(course.subject))}模拟卷 · ${paper.ids.length} 题 · 满分 ${paper.max} 分</h2>
      <p>${e(lines)}。按大题顺序作答，可随时交卷。交卷后选择题自动判分，其余题目对照参考答案和解析自行给分。</p>
      <label>${icon('clock')}考试限时 <input type="number" id="quiz-minutes" required min="1" max="180" value="${paper.minutes}" inputmode="numeric"> 分钟</label>
      <p class="quiz-note">离开页面仍计时。时间到会自动交卷。</p>
      <button class="button button--primary" type="submit">开始模拟考试 ${icon('chevron-right')}</button>
    </form>`
  }
  const paper = file?.paper || course.files.length === 1
  const count = paper ? selected.length : Math.min(20, selected.length)
  const title = paper ? (file || course.files[0]).label : '随机组卷'
  return `<form class="quiz-card quiz-setup" id="exam-setup">
    <h2>${e(title)} · ${count} 道${scope.qtype?displayQuizType(course,scope.qtype):'客观题'}</h2>
    <p>${paper ? '按试卷顺序作答' : '从当前范围随机抽题，不重复'}，可在答题卡中检查和改选。交卷或倒计时结束后统一判分，错题和未答题会加入错题本。</p>
    <label>${icon('clock')}选择题限时 <input type="number" id="quiz-minutes" required min="1" max="180" value="${count}" inputmode="numeric"> 分钟</label>
    <p class="quiz-note">默认每题 1 分钟，可按需调整。离开页面仍计时。</p>
    <button class="button button--primary" type="submit">开始模拟考试 ${icon('chevron-right')}</button>
  </form>`
}

function paperScoreBar(course, run) {
  const score = paperScore(course, run)
  return `<section class="quiz-card quiz-paper-score" aria-label="自评得分">
    <p class="quiz-paper-total">当前总分 <strong>${score.total}</strong> / 卷面满分 ${score.max}</p>
    <p class="quiz-paper-parts">${score.sections.map(section => `${e(section.title)} ${section.got}/${section.full}`).join(' · ')}</p>
  </section>`
}

function paperScoreControls(run, id, course) {
  const max = paperPoints(run, id)
  const current = run.scores?.[id]
  const shown = current == null ? '未评' : String(current)
  const half = max / 2
  return `<div class="quiz-self-score" role="group" aria-label="本题自评">
    <span>自评 ${e(shown)} / ${max}</span>
    <button type="button" class="button button--secondary button--small" data-action="quiz-score" data-value="${e(id)}:0">0 分</button>
    <button type="button" class="button button--secondary button--small" data-action="quiz-score" data-value="${e(id)}:${half}">一半</button>
    <button type="button" class="button button--secondary button--small" data-action="quiz-score" data-value="${e(id)}:${max}">满分</button>
    <button type="button" class="button button--ghost button--small" data-action="quiz-score-step" data-value="${e(id)}:-1" aria-label="减 1 分">−</button>
    <button type="button" class="button button--ghost button--small" data-action="quiz-score-step" data-value="${e(id)}:1" aria-label="加 1 分">+</button>
  </div>`
}

function paperQuestion(scope, section, id, number) {
  const { course, session } = scope
  const item = quizItem(course, id)
  const finished = Boolean(session.finished)
  const open = isOpen(item)
  const pick = session.answers[id]
  const options = !open ? `<div class="quiz-options" role="group" aria-label="选项">${item.options.map((value, index) => {
    const letter = OPTION_LETTERS[index]
    const selected = pick === letter
    const right = finished && normalizeAnswer(item.answer).includes(letter)
    const wrong = finished && selected && !right
    return `<button type="button" class="quiz-option${right ? ' is-right' : wrong ? ' is-wrong' : ''}" data-action="quiz-paper-answer" data-value="${e(id)}:${letter}" aria-pressed="${selected}"${finished ? ' disabled' : ''}>
      <span class="quiz-letter">${letter}</span><span class="quiz-value">${formatRich(value)}</span>
    </button>`
  }).join('')}</div>` : ''
  const scored = session.scores?.[id]
  const full = scored === section.points
  const inBook = Boolean(scope.mistakeIds?.[id])
  const steps = String(item.why || '').split('\n').filter(Boolean)
  const mathStudy = mathStudyFor(course,id)
  const canAdd = finished && !inBook && ((open && scored != null && !full) || (!open && !sameAnswer(pick, item.answer)))
  const review = finished ? `<section class="quiz-reason is-right" aria-label="参考答案">
    <h3>参考答案</h3>
    <p class="quiz-open-answer">${open ? formatRich(mathStudy?.answer || item.answer) : e(item.answer)}</p>
    ${mathStudy ? renderMathStudy(mathStudy) : steps.map(step => `<p class="quiz-why-p">${formatRich(step)}</p>`).join('')}
    ${!mathStudy && item.tip ? '<p class="quiz-tip"><strong>容易错的地方</strong>　' + formatRich(item.tip) + '</p>' : ''}
    ${open ? paperScoreControls(session, id, course) : `<p class="quiz-note">${sameAnswer(pick, item.answer) ? '本题答对' : '本题未得满分'}，${section.points} 分。</p>`}
    ${inBook ? '<p class="quiz-note">已加入错题本</p>' : ''}
    ${canAdd ? `<button type="button" class="button button--ghost button--small" data-action="quiz-paper-add" data-value="${e(id)}">加入错题本</button>` : ''}
  </section>` : ''
  return `<article class="quiz-paper-item">
    <p class="quiz-type"><span class="tag">${e(item.qtype || section.qtype)}</span><span>第 ${number} 题 · ${section.points} 分</span>${item.supplemental ? '<span>根据老师复习重点补编练习</span>' : ''}</p>
    <h3 tabindex="-1">${formatRich(item.stem)}</h3>
    ${options}
    ${review}
  </article>`
}

function paperView(scope) {
  const { course, session } = scope
  const finished = Boolean(session.finished)
  let number = 0
  const numerals = ['一', '二', '三', '四', '五', '六']
  const body = (session.sections || []).map((section, index) => `<section class="quiz-paper-section">
    <h2>${numerals[index] || index + 1}、${e(section.title)}<small>每题 ${section.points} 分，共 ${section.full} 分</small></h2>
    ${section.ids.map(id => paperQuestion(scope, section, id, ++number)).join('')}
  </section>`).join('')
  return `<div class="quiz-paper">
    <div class="quiz-card quiz-paper-bar">
      <strong class="quiz-clock">${icon('clock')}<span id="quiz-timer">${finished ? '已交卷' : timeLeft(session.deadline)}</span></strong>
      ${finished ? '<button class="button button--secondary" data-action="quiz-back">返回练习</button>' : '<button class="button button--primary" data-action="quiz-finish">交卷</button>'}
    </div>
    ${finished ? paperScoreBar(course, session) : ''}
    ${body}
    ${finished ? '' : '<div class="quiz-paper-bar quiz-card"><button class="button button--primary" data-action="quiz-finish">交卷</button></div>'}
  </div>`
}

function quizSheet(scope, hidden, stats) {
  const { order, course, session, memorize } = scope
  return `<details class="quiz-sheet">
    <summary>${memorize ? '题目导航' : '答题卡'} <span>${memorize ? '第 ' + (session.index + 1) : '已答 ' + stats.answered} / ${order.length}</span>${icon('chevron-down')}</summary>
    <div class="quiz-grid">${order.map((id, index) => {
      const pick = session.answers[id]
      const item = quizItem(course, id)
      let result = memorize ? '背题' : '未答'
      if (pick) result = isOpen(item) ? (isFill(item)&&fillRating(pick)?(fillRating(pick)==='mastered'?'正确':'错误'):'已看') : hidden ? '已答' : sameAnswer(pick, item.answer) ? '正确' : '错误'
      if (memorize && isFill(item) && fillRating(scope.memorizeFill?.[id])) result=fillRating(scope.memorizeFill[id])==='mastered'?'正确':'错误'
      return `<button data-action="quiz-jump" data-value="${index}" data-result="${result}" aria-label="第 ${index + 1} 题，${result}" aria-current="${index === session.index}">${index + 1}</button>`
    }).join('')}</div>
  </details>`
}

function quizSummary(scope, stats) {
  const { course, order, session } = scope
  const review = order.filter(id => !practiceRight(quizItem(course,id),session.answers[id]))
  const retryCount = retryIds(scope).length
  const unrated=order.filter(id=>isFill(quizItem(course,id))&&session.answers[id]==='revealed').length
  return `<section class="quiz-card quiz-results" aria-label="练习结果">
    <h2 tabindex="-1">正确率 <strong ${flow(Math.round(100 * stats.correct / order.length), 'quiz-rate', ' data-flow-suffix="%" data-flow-from="0"')}>${Math.round(100 * stats.correct / order.length)}%</strong></h2>
    <p>答对 <b class="is-right">${stats.correct}</b> 题　答错 <b${stats.missed.length ? ' class="is-wrong"' : ''}>${stats.missed.length}</b> 题${stats.blank ? `　未答 ${stats.blank} 题` : ''}${unrated?`　未自评 ${unrated} 题`:''}</p>
    <div class="quiz-result-actions">
      ${retryCount ? `<button class="button button--primary" data-action="quiz-retry">重练这 ${retryCount} 题</button>` : ''}
      <button class="button button--secondary" data-action="quiz-back">返回练习</button>
    </div>
    <div class="quiz-block-restart">
      <div class="quiz-result-actions quiz-block-actions">${blockRestartButtons(scope)}</div>
    </div>
    ${review.length ? `<h3>待巩固考点</h3><div class="quiz-review">${review.map(id => `<button data-action="quiz-jump" data-value="${order.indexOf(id)}">${order.indexOf(id) + 1}. ${e(quizItem(course, id).topic)}${session.answers[id] ? '' : '（未答）'}</button>`).join('')}</div>` : ''}
  </section>`
}

function mistakeMark(scope, exam) {
  if (exam || !scope.id) return ''
  const inside = Boolean(scope.mistake)
  return `<button type="button" class="quiz-mark" data-action="${inside ? 'quiz-remove' : 'quiz-add'}" aria-pressed="${inside}">${inside ? '移出错题本' : '加入错题本'}</button>`
}

function mistakeNote() {
  return `<div class="quiz-mistake"><span>已记入错题本，仅可手动移出。</span><button type="button" data-action="quiz-remove">移出错题本</button></div>`
}

function mistakeAdd() {
  return `<div class="quiz-mistake quiz-mistake--add"><button type="button" data-action="quiz-add">加入错题本</button></div>`
}

export function formatAnnotated(text) {
  return formatRich(text)
}

function explanation(item) {
  const steps = item.why.split('\n')
  if (!item.basic) {
    if (item.why.includes('\n')) {
      return `<p class="quiz-why-topic"><strong>${e(item.topic)}</strong></p>${steps.map(p => `<p class="quiz-why-p">${formatAnnotated(p)}</p>`).join('')}`
    }
    return `<p><strong>${e(item.topic)}</strong>　${formatAnnotated(item.why)}</p>`
  }
  const reasoning = steps.length > 1
    ? `<ol class="quiz-steps">${steps.map(step => `<li>${formatAnnotated(step)}</li>`).join('')}</ol>`
    : `<p>${formatAnnotated(item.why)}</p>`
  return `<p class="quiz-basic"><strong>${e(item.topic)}</strong>　${formatAnnotated(item.basic)}</p>${reasoning}`
}

function englishParagraphLabel(item, index, paragraph = '') {
  if (item.questionType === 'matching') return OPTION_LETTERS[index] + ' 段'
  if (item.questionType === 'listening' && /^[MW]\s*[:：]/.test(paragraph)) return '第 ' + (index + 1) + ' 轮 · ' + (paragraph.startsWith('M') ? '男声' : '女声')
  return '第 ' + (index + 1) + ' 段'
}

function highlightSource(text, phrases, currentBlank) {
  const escapeRegex = value => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const terms = [...new Set(phrases)].filter(Boolean).sort((a,b) => b.length - a.length)
  if (!terms.length) return e(text)
  const matcher = new RegExp(terms.map(escapeRegex).join('|'), 'gi')
  let out = '', last = 0
  for (const match of text.matchAll(matcher)) {
    out += e(text.slice(last, match.index))
    out += `<mark class="${match[0] === currentBlank ? 'quiz-current-blank' : 'quiz-hl'}">${e(match[0])}</mark>`
    last = match.index + match[0].length
  }
  return out + e(text.slice(last))
}

function renderEnglishPassage(passage, item, reveal, memorize) {
  const listening = item.questionType === 'listening'
  const cloze = item.questionType === 'cloze'
  const currentBlank = cloze ? '[' + item.sourceNumber + '] ______' : ''
  const evidence = reveal ? item.study?.evidence || [] : []
  const paragraphs = passage.paragraphs.map((paragraph, index) => {
    const anchors = evidence.filter(x => x.index === index).flatMap(x => x.terms)
    let content = paragraph
    if (item.questionType === 'matching') content = content.replace(/^[A-O]\)\s*/, '')
    else if (listening) content = content.replace(/^[MW]\s*[:：]\s*/, '')
    const terms = [...anchors, ...(currentBlank && content.includes(currentBlank) ? [currentBlank] : [])]
    const label = englishParagraphLabel(item,index,paragraph)
    return `<div class="english-passage-paragraph${anchors.length ? ' quiz-evidence-paragraph' : ''}">
      <div class="english-paragraph-tag">${e(label)}${anchors.length ? ' <span>本题定位</span>' : ''}</div>
      <p>${highlightSource(content,terms,currentBlank)}</p>
    </div>`
  }).join('')
  const open = !listening && !cloze && !memorize && !reveal
  return `<details class="quiz-passage${reveal ? ' english-source-after' : ''}"${open ? ' open' : ''}>
    <summary><span class="english-passage-summary">${listening ? '完整听力原文' : '完整阅读原文'}<small>${e(passage.title)}${reveal ? ' · 已标注本题重点' : ''}</small></span>${icon('chevron-down')}</summary>
    <div class="quiz-passage-text" tabindex="0" aria-label="${listening ? '听力原文' : '阅读原文'}">${paragraphs}</div>
  </details>`
}

function renderEnglishStudy(item, passage) {
  const study = item.study
  if (!study?.bridge) return explanation(item)
  const evidence = (study.focus || study.evidence).map(x =>
    `<p class="quiz-why-p english-proof"><strong>${e(englishParagraphLabel(item,x.index,passage?.paragraphs?.[x.index]))}</strong>　<span lang="en">${formatAnnotated(x.quote.replace(/^[A-O]\)\s*/, ''))}</span></p>`
  ).join('')
  return `<div class="english-compact"><p class="english-proof-title"><strong>原文定位</strong></p>${evidence}
    <p class="quiz-why-p english-bridge"><strong>讲解</strong>　${formatAnnotated(study.bridge)}</p></div>`
}

// Compact restart controls near progress so they are available before finishing.
function restartShortcut(action, label, keyboard = true) {
  return `<button type="button" class="button button--ghost button--small quiz-restart" ${keyboard ? 'aria-keyshortcuts="Shift+R" title="快捷键 Shift+R" ' : ''}data-action="${action}">${icon('refresh')}${label}</button>`
}

function openQuestion(scope, stats) {
  const { course, file, session, id, order, memorize } = scope
  const item = quizItem(course, id)
  const revealed = Boolean(memorize || session.answers[id] || session.finished)
  const reveal = revealed && !scope.hiddenOpen
  const last = session.index === order.length - 1
  const origin = file || course.files.find(group => group.ids.includes(id))
  const source = item.supplemental ? '根据老师复习重点补编练习' : course.openPractice ? '' : item.ref || `${origin?.label || course.subject} · 第 ${((origin?.ids || []).indexOf(id) + 1) || session.index + 1} 题`
  const steps = String(item.why || '').split('\n').filter(Boolean)
  const mathStudy = mathStudyFor(course,id)
  const fill=isFill(item)
  const rated=fillRating(memorize?scope.memorizeFill?.[id]:session.answers[id])
  const canRate=fill&&!session.finished&&session.mode!=='exam'
  const rateButtons=canRate?`<div class="history-rating fill-rating" role="group" aria-label="填空题自评"><p>全部空填对选正确，有一空错或漏填选错误。</p><div>${[['mastered','正确'],['missed','错误']].map(([k,label])=>`<button type="button" class="button button--secondary" data-action="quiz-fill-rate" data-value="${k}" data-rating="${k}" aria-pressed="${rated===k}"><span class="history-rating-dot" aria-hidden="true"></span>${label}</button>`).join('')}</div></div>`:''
  const currentTile=fill?`<span class="history-dot fill-current-dot" role="img" aria-label="第 ${session.index+1} 题${rated==='mastered'?'，正确':rated==='missed'?'，错误':'，未自评'}" data-current="true" data-rating="${rated}"${scope.fillAnimation?.id===id&&scope.fillAnimation.from!==rated?' data-rating-from="'+scope.fillAnimation.from+'"':''}><span class="history-dot-number">${session.index+1}</span></span>`: `<b ${flow(session.index+1,'quiz-index')}>${session.index+1}</b>`
  const reason = reveal ? `<section class="quiz-reason is-right" tabindex="-1" aria-label="答案解析">
    <h3>${icon('quiz')}参考答案</h3>
    <p class="quiz-open-answer">${formatRich(mathStudy?.answer || item.answer)}</p>
    ${mathStudy ? renderMathStudy(mathStudy) : `<p class="quiz-why-topic"><strong>${e(item.topic)}</strong></p>${steps.map(step => `<p class="quiz-why-p">${formatRich(step)}</p>`).join('')}`}
    ${!mathStudy && item.tip ? '<p class="quiz-tip"><strong>容易错的地方</strong>　' + formatRich(item.tip) + '</p>' : ''}
    ${rateButtons}
    ${scope.mistake ? mistakeNote() : mistakeAdd()}
  </section>` : ''
  const answerToggle = reveal
    ? '<div class="quiz-actions"><button type="button" class="button button--secondary" data-action="quiz-hide">收起答案</button></div>'
    : '<div class="quiz-actions"><button type="button" class="button button--primary" data-action="quiz-reveal">查看解析</button></div>'
  return `<div class="quiz-card quiz-question quiz-open${memorize ? ' quiz-memorize' : ''}">
    <div class="quiz-meta"><span class="fill-question-index">${currentTile} / ${order.length}</span>
    ${source ? `<span>${e(source)}</span>` : ''}
    ${memorize ? '<span>背题 · 不计入答题成绩</span>' : `<span>已看解析 <span ${flow(stats.answered, 'quiz-seen')}>${stats.answered}</span> 题</span>`}</div>
    ${session.mode || blockDone(scope) ? '' : `<div class="quiz-restart-row">${memorize
      ? restartShortcut('quiz-memorize-restart', '从头背题')
      : restartShortcut('quiz-reset', blockIsPart(scope) ? '本组重练' : '从头重练') + (blockIsPart(scope) ? restartShortcut('quiz-reset-file', '整份重练', false) : '')}</div>`}
    ${quizProgress(memorize ? session.index + 1 : stats.answered, order.length, memorize ? '当前背题位置' : '已看解析')}
    <p class="quiz-type"><span class="tag" data-quiz-type="open">${e(item.qtype || '练习')}</span>${reveal ? '' : mistakeMark(scope, false)}</p>
    <h2 tabindex="-1">${formatRich(item.stem)}</h2>
    ${answerToggle}
    ${reason}
    <div class="quiz-actions">
      <button class="button button--secondary" data-action="quiz-prev" ${session.index === 0 ? 'disabled' : ''} aria-keyshortcuts="ArrowLeft" title="快捷键 ←">上一题</button>
      ${last && blockDone(scope) ? '<button class="button button--primary" data-action="quiz-show-result">查看本组结果</button>' : `<button class="button button--primary" data-action="quiz-next" ${last && (memorize || !stats.blank) ? 'disabled' : ''} aria-keyshortcuts="ArrowRight" title="快捷键 →">${last && !memorize && stats.blank ? '去未答题' : '下一题'} ${icon('chevron-right')}</button>`}
      ${session.mode === 'retry' && !session.finished && (last || !stats.blank) ? '<button class="button button--primary" data-action="quiz-finish">查看结果</button>' : ''}
      ${!last && blockDone(scope) ? '<button class="button button--secondary" data-action="quiz-show-result">查看本组结果</button>' : ''}
      ${last && (memorize || !stats.blank) ? '<strong>本组已完成</strong>' : ''}
    </div>
    ${quizSheet(scope, false, stats)}
  </div>`
}

function quizQuestion(scope, stats) {
  const { course, file, session, id, order, memorize } = scope
  const item = quizItem(course, id)
  if (isOpen(item)) return openQuestion(scope, stats)
  const exam = session.mode === 'exam' && !session.finished
  // Memorization presents a correct answer without writing any practice result.
  const pick = memorize ? item.answer : session.answers[id]
  const multi = isMulti(item)
  const judge = isJudge(item)
  const type = multi ? 'multi' : judge ? 'judge' : 'single'
  const typeLabel = ({ listening: '听力理解', cloze: '选词填空', matching: '段落匹配', reading: '仔细阅读' })[item.questionType] || (multi ? '多选题' : judge ? '判断题' : '单选题')
  const draft = multi && !exam ? normalizeAnswer(session.drafts?.[id]) : ''
  const chosen = multi && !pick && !session.finished ? (exam ? normalizeAnswer(pick) : draft) : normalizeAnswer(pick)
  const reveal = Boolean(memorize || (!exam && (pick || session.finished)))
  const last = session.index === order.length - 1
  const [chapter, number] = id.split('-')
  const origin = file || course.files.find(group => group.ids.includes(id))
  const source = course.openPractice ? '' : course.id === 'english' || file?.paper || !course.chapters
    ? course.questions[id].ref || `${origin.label} · 第 ${origin.ids.indexOf(id) + 1} 题`
    : course.id === 'gangyao'
      ? `第 ${historyChapterOf(course,id)} 章 · 原资料题号 ${id}`
      : `第 ${chapter} ${course.id === 'xigai' ? '讲' : '章'} · 第 ${String(number).replace(/^m/, '')} 题`
  const options = item.options.map((value, index) => {
    const letter = OPTION_LETTERS[index]
    const selected = multi ? chosen.includes(letter) : pick === letter
    const right = reveal && normalizeAnswer(item.answer).includes(letter)
    const wrong = reveal && selected && !right
    const result = right ? '正确答案' : wrong ? '选择错误' : ''
    return `<button type="button" class="quiz-option${right ? ' is-right' : wrong ? ' is-wrong' : ''}" data-action="quiz-answer" data-value="${letter}" aria-pressed="${selected}"${reveal ? ' disabled' : ''}>
      <span class="quiz-letter">${letter}</span><span class="quiz-value">${formatRich(value)}</span>
      ${result ? `<span class="visually-hidden">${result}</span>${icon(right ? 'check' : 'x')}` : ''}
    </button>`
  }).join('')
  const passage = course.passages?.[item.passage]
  const listening = item.questionType === 'listening'
  const cloze = item.questionType === 'cloze'
  const clozeContext = cloze && item.study ? item.study.evidence[0].quote.replace(/⟦[^⟦⟧]+⟧/, '[' + item.sourceNumber + '] ______') : ''
  const contextPanel = clozeContext ? `<div class="english-context"><span>第 ${item.sourceNumber} 空 · 原句</span><p lang="en">${highlightSource(clozeContext, ['[' + item.sourceNumber + '] ______'], '[' + item.sourceNumber + '] ______')}</p></div>` : ''
  const passageView = passage && (!listening || reveal) ? renderEnglishPassage(passage, item, reveal, memorize) : ''
  const correct = sameAnswer(pick, item.answer)
  const wrong = Boolean(pick) && !correct
  const mathStudy = mathStudyFor(course,id)
  const feedback = !pick ? `未作答 · 正确答案 ${item.answer}` : correct ? `答对了 · 正确答案 ${item.answer}` : `正确答案 ${item.answer}`
  const reason = reveal ? `<section class="quiz-reason${wrong || !pick ? ' is-wrong' : ' is-right'}" tabindex="-1" aria-label="答案解析">
    <h3>${icon(correct ? 'quiz' : 'alert')}${feedback}</h3>
    ${mathStudy ? renderMathStudy(mathStudy) : item.study ? renderEnglishStudy(item, passage) : (item.why ? explanation(item) : '')}
    ${!mathStudy && !item.study && item.tip ? '<p class="quiz-tip"><strong>记忆要点</strong>　' + formatAnnotated(item.tip) + '</p>' : ''}
    ${item.study ? passageView : (listening ? passageView : '')}
    ${scope.mistake ? mistakeNote() : mistakeAdd()}
  </section>` : ''
  const next = memorize
    ? `<button class="button button--primary" data-action="quiz-next" ${last ? 'disabled' : ''} aria-keyshortcuts="ArrowRight" title="快捷键 →">下一题 ${icon('chevron-right')}</button>`
    : last && (session.finished || stats.blank <= (pick ? 0 : 1)) ? '' :
    `<button class="button button--primary" data-action="quiz-next" aria-keyshortcuts="ArrowRight" title="快捷键 →">${last ? '去未答题' : '下一题'} ${icon('chevron-right')}</button>`
  const confirm = multi && !exam && !reveal
    ? `<button class="button button--primary" data-action="quiz-answer" data-value="submit" ${draft ? '' : 'disabled'}>确认答案</button>`
    : ''
  return `<div class="quiz-card quiz-question${memorize ? ' quiz-memorize' : ''}${item.study ? ' english-question' : ''}">
    <div class="quiz-meta"><span><b ${flow(session.index + 1, 'quiz-index')}>${session.index + 1}</b> / ${order.length}</span>
    ${source || item.adapted ? `<span>${source ? e(source) : ''}${item.adapted ? `${source ? ' · ' : ''}修订题` : ''}</span>` : ''}
    ${exam ? `<strong class="quiz-clock">${icon('clock')}<span id="quiz-timer">${timeLeft(session.deadline)}</span></strong>` : memorize ? '<span>背题 · 不计入答题成绩</span>' : `<span class="quiz-tally-right">答对 <span ${flow(stats.correct, 'quiz-correct')}>${stats.correct}</span> 题</span>`}</div>
    ${session.mode || blockDone(scope) ? '' : `<div class="quiz-restart-row">${memorize
      ? restartShortcut('quiz-memorize-restart', '从头背题')
      : restartShortcut('quiz-reset', blockIsPart(scope) ? '本组重练' : file?.paper ? '整卷重练' : '从头重练') + (blockIsPart(scope) ? restartShortcut('quiz-reset-file', '整卷重练', false) : '')}</div>`}
    ${quizProgress(memorize ? session.index + 1 : stats.answered, order.length, memorize ? '当前背题位置' : '已答题数')}
    <p class="quiz-type"><span class="tag" data-quiz-type="${type}">${typeLabel}</span>${reveal ? '' : mistakeMark(scope, exam)}</p>
    <h2 tabindex="-1">${formatRich(item.stem)}</h2>
    ${item.code ? `<pre><code>${e(item.code)}</code></pre>` : ''}
    ${listening ? '<p class="english-audio-note">原音频：<a href="files/00fe07334100fa3fe12de546f08f88f8059af64adce0a70bcab218baefa803dd.zip" download>下载课程资料包</a></p>' : (contextPanel + (!reveal ? passageView : ''))}
    <div class="quiz-options${item.questionType === 'cloze' || item.questionType === 'matching' ? ' quiz-options--bank' : ''}" role="group" aria-label="${typeLabel}">${options}</div>
    ${multi && !exam && !reveal ? `<p class="quiz-note">多选题，全部选对才算对。选好后点确认答案。</p>` : ''}
    ${reason}
    <div class="quiz-actions">
      <button class="button button--secondary" data-action="quiz-prev" ${session.index === 0 ? 'disabled' : ''} aria-keyshortcuts="ArrowLeft" title="快捷键 ←">上一题</button>
      ${next}
      ${blockDone(scope) ? `<button class="button ${last ? 'button--primary' : 'button--secondary'}" data-action="quiz-show-result">查看本组结果</button>` : ''}
      ${memorize && last ? '<strong>已到本组最后一题</strong>' : last && !session.mode && !stats.blank ? '<strong>本组已完成</strong>' : ''}
      ${exam ? `<button class="button ${next ? 'button--secondary' : 'button--primary'}" data-action="quiz-finish">交卷</button>` : ''}
      ${session.mode === 'retry' && !session.finished && (last || !stats.blank) ? '<button class="button button--primary" data-action="quiz-finish">查看结果</button>' : ''}
      ${confirm}
    </div>
    ${quizSheet(scope, exam, stats)}
  </div>`
}

function flashcardView({ deck, item, ids, missed, count, done }, flipped) {
  const { order, index, marks } = deck
  const known = count - missed.length
  if (done) return `<section class="quiz-card quiz-results">
    <h2 tabindex="-1">本轮完成，记住了 ${known} / ${count} 张</h2>
    <p>${missed.length ? '还有 ' + missed.length + ' 张需要巩固，试试先用自己的话复述。' : '这组都会了！隔一天再背一遍，看看还能想起多少。'}</p>
    <div class="quiz-result-actions">
      ${missed.length ? `<button class="button button--primary" data-action="card-retry">只练没记住的 ${missed.length} 张</button>` : ''}
      <button class="button button--secondary" aria-keyshortcuts="Shift+R" title="快捷键 Shift+R" data-action="card-restart">重练本组 ${ids.length} 张</button>
    </div>
  </section>`
  const mark = marks[order[index]]
  return `<section class="quiz-card flash-deck">
    <div class="quiz-meta"><span>${order.length < ids.length ? '再练' : '第'} <b ${flow(index + 1, 'card-index')}>${index + 1}</b> / ${order.length} 张</span>
      <span>记住 <span ${flow(known, 'card-known')}>${known}</span>　再练 <span ${flow(missed.length, 'card-missed')}>${missed.length}</span></span>
      <span class="flash-controls"><button data-action="card-shuffle" ${order.length - count < 2 ? 'disabled' : ''}>打乱未练</button>
      ${restartShortcut('card-restart', '从头重练')}</span></div>
    ${quizProgress(count, order.length, '已自评张数')}
    <button type="button" data-action="card-flip" class="flash-face${flipped ? ' is-back' : ''}">
      <span class="flash-source">${e(item.title)} · 填空 ${item.number}${mark ? (mark === 'known' ? ' · 已记住' : ' · 待再练') : ''}</span>
      ${flipped ? `<span class="flash-prompt">${e(item.front)}</span><strong>${e(item.back)}</strong><span class="flash-tip">${e(item.tip)}</span>` : `<strong>${e(item.front)}</strong>`}
      <span class="flash-hint">${icon('refresh')}${flipped ? '翻回题面' : '想好后，点卡片看答案'}</span>
    </button>
    <div class="quiz-actions">
      <button data-action="card-prev" ${index === 0 ? 'disabled' : ''} aria-keyshortcuts="ArrowLeft" title="快捷键 ←">上一张</button>
      ${flipped ? `<button class="button button--secondary" data-action="card-grade" data-value="missed">再练</button>
        <button class="button button--primary" data-action="card-grade" data-value="known">记住了</button>` :
        `<button class="button button--primary" data-action="card-flip">查看答案</button>`}
      <button data-action="card-next" ${index === order.length - 1 ? 'disabled' : ''} aria-keyshortcuts="ArrowRight" title="快捷键 →">下一张</button>
    </div>
  </section>`
}

// Buttons under the question card; nothing is rendered when there is no button.
function quizBottom(scope, done) {
  const { session, cards } = scope
  if (done || scope.memorize) return ''
  const buttons = [
    session.mode === 'retry' && !session.finished ? '<button data-action="quiz-back">返回练习</button>' : '',
    cards ? '<button data-action="quiz-file" data-value="review">刷本资料选择题</button>' : ''
  ].filter(Boolean)
  return buttons.length ? `<div class="quiz-bottom">${buttons.join('')}</div>` : ''
}

export function quizView(catalog, scope, setup, flipped = false, review = '', { archive = false } = {}) {
  const { session = {}, course, wrong, file, chapter, cards, memorize } = scope
  const stats = cards ? null : summarize(scope)
  const paperRun = Boolean(session.paper)
  const done = !cards && !setup && !paperRun && blockDone(scope)
  const reviewing = done && review === blockKey(scope)
  const openPractice = Boolean(course.openPractice)
  const showExam = !openPractice || Boolean(course.paper)
  const title = cards ? '填空闪卡' : session.mode === 'exam' || setup ? '模拟考试' : session.mode === 'retry' ? '错题重练' : memorize ? (openPractice ? '背题模式' : '选择题背题') : (openPractice ? '重点复习' : '选择题练习')
  const subtitle = [shortCourse(course.subject), file?.label || (course.files.length === 1 ? course.files[0].label : '全部文件'), chapter && (course.chapters?.[Number(chapter) - 1] || blockNames(scope).block)].filter(Boolean).join(' · ')
  const main = paperRun ? paperView(scope) : done && !reviewing ? '' : cards ? flashcardView(cards, flipped) : setup ? quizSetup(scope) : scope.id ? quizQuestion(scope, stats) : '<p class="quiz-card">这一范围暂时没有题目。</p>'
  return `<div class="page quiz" data-kind="quiz">
    <section class="page-head"><div class="page-art" aria-hidden="true"></div>
      <div class="container">${sidebarTitle(title, false)}
      ${session.mode ? `<p class="page-summary">${e(subtitle)}</p>` : ''}</div>
    </section>
    <div class="container quiz-layout${session.mode ? ' in-session' : ' compact-quiz-layout'}">
      <div class="quiz-main">
        ${session.mode ? '' : quizPicker(catalog, scope, archive)}
        ${session.mode || cards ? '' : `<div class="quiz-modes">
          <span class="slide-pill slide-pill--mode" aria-hidden="true" hidden></span>
          <button data-action="quiz-practice" aria-pressed="${!setup && !memorize}">${icon('homework')}顺序练习</button>
          <button data-action="quiz-memorize" aria-pressed="${Boolean(memorize && !setup)}">${icon('library')}背题模式</button>
          <button data-action="quiz-retry" ${!wrong.length ? 'disabled' : ''}>${icon('refresh')}错题重练 <span>${wrong.length}</span></button>
          ${showExam ? `<button data-action="quiz-setup" aria-pressed="${setup}" ${scope.selected.length?'':'disabled'}>${icon('clock')}模拟考试</button>` : ''}
        </div>`}
        ${session.finished && !paperRun ? quizSummary(scope, stats) : ''}
        ${done && !reviewing ? blockResult(scope, stats) : ''}
        ${done && reviewing ? blockReviewBar(scope, stats) : ''}
        ${main}
        ${paperRun ? '' : quizBottom({ ...scope, session }, done)}
      </div>
    </div>
  </div>`
}

export function navCounts(data, state, now = new Date()) {
  const { done, read } = prefs(state)
  return {
    homeworks: listed(data, 'homeworks', { classId: state.classId, archive: Boolean(state.archive) }).filter(item => isPending(item, done, now)).length,
    notices: listed(data, 'notices', { classId: state.classId, archive: Boolean(state.archive) }).filter(item => !read.includes(item.id)).length
  }
}

export function errorView(message) {
  return `<div class="container state-screen"><div class="empty"><span class="empty-icon">${icon('alert')}</span><p class="empty-title">暂时没能打开学事板</p><p class="empty-text">${e(message)}</p><button class="button button--primary" type="button" data-action="retry">${icon('refresh')}重新加载</button></div></div>`
}

export function submissionLink(platform, prominent = false) {
  const target = typeof platform === 'string' && Object.hasOwn(SUBMISSION_PLATFORMS, platform) ? SUBMISSION_PLATFORMS[platform] : null
  if (platform === 'notebook') return '<span class="submission-offline">作业本 · 线下提交</span>'
  return target?.url ? `<a class="${prominent ? 'button button--primary' : 'link'} submission-link" href="${target.url}" target="_blank" rel="noopener noreferrer" aria-label="前往${target.label}提交（打开平台网站）">前往提交 · ${target.label}${icon('external')}</a>` : ''
}

export function submissionSelect(platform = 'none') {
  return `<div class="field"><label for="submission-platform">提交方式</label><select id="submission-platform" name="submissionPlatform">${Object.entries(SUBMISSION_PLATFORMS).map(([id, target]) => `<option value="${id}" ${platform === id ? 'selected' : ''}>${target.label}</option>`).join('')}</select><p class="field-hint">在线作业只需选择平台，不用填写具体作业链接。作业本显示线下提交提示；提交时间、地点等要求请写在说明中。</p></div>`
}
