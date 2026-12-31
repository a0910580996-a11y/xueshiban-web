// Default student view keeps remaining-exam materials and notices; ?archive=1 restores the full term.
export const DEFAULT_QUIZ_COURSE = 'gangyao'
export const ARCHIVED_QUIZ_COURSES = ['python', 'english', 'xigai', 'psychology']
export const PREVIEW_QUIZ_COURSES = ['probability', 'analysis']

export function archiveMode(search = '') {
  const query = String(search || '')
  const params = new URLSearchParams(query.startsWith('?') ? query.slice(1) : query)
  return params.get('archive') === '1'
}

export function previewMode(search = '') {
  const query = String(search || '')
  const params = new URLSearchParams(query.startsWith('?') ? query.slice(1) : query)
  return params.get('preview') === 'scope'
}

export function isPreviewQuizCourse(id) {
  return PREVIEW_QUIZ_COURSES.includes(id)
}

export function isArchivedQuizCourse(id) {
  return ARCHIVED_QUIZ_COURSES.includes(id)
}

export function quizCoursesForView(catalog, archive = false, preview = false) {
  const visible = catalog.filter(course => !isPreviewQuizCourse(course.id))
  if (preview) return catalog.filter(course => isPreviewQuizCourse(course.id) || course.id === DEFAULT_QUIZ_COURSE)
  return archive ? visible : visible.filter(course => course.id === DEFAULT_QUIZ_COURSE)
}

export function practicePathArchived(path) {
  if (path === 'code') return true
  return isArchivedQuizCourse(String(path || '').split('/')[0])
}

export function resolveQuizCourse({ archive = false, preview = false, hashCourse = '', savedCourse = '', catalogIds = [] } = {}) {
  const allowed = catalogIds.filter(id => preview ? (isPreviewQuizCourse(id) || id === DEFAULT_QUIZ_COURSE) : !isPreviewQuizCourse(id))
  if (hashCourse && allowed.includes(hashCourse)) return hashCourse
  if (preview) return allowed.includes(savedCourse) && isPreviewQuizCourse(savedCourse) ? savedCourse : (allowed.find(isPreviewQuizCourse) || allowed[0] || '')
  if (archive) return allowed.includes(savedCourse) ? savedCourse : (allowed[0] || '')
  return allowed.includes(DEFAULT_QUIZ_COURSE) ? DEFAULT_QUIZ_COURSE : (allowed[0] || '')
}

export function pageHref(hash, loc = { pathname: '/', search: '' }) {
  const path = loc.pathname || '/'
  const search = loc.search || ''
  const next = String(hash || '')
  const fragment = next.startsWith('#') ? next : `#${next}`
  return `${path}${search}${fragment}`
}
