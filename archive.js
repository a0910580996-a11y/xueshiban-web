// Default student view keeps remaining-exam materials and notices; ?archive=1 restores the full term.
export const DEFAULT_QUIZ_COURSE = 'gangyao'
export const ARCHIVED_QUIZ_COURSES = ['python', 'english', 'xigai', 'psychology']

export function archiveMode(search = '') {
  const query = String(search || '')
  const params = new URLSearchParams(query.startsWith('?') ? query.slice(1) : query)
  return params.get('archive') === '1'
}

export function isArchivedQuizCourse(id) {
  return ARCHIVED_QUIZ_COURSES.includes(id)
}

export function quizCoursesForView(catalog, archive = false) {
  return archive ? catalog : catalog.filter(course => !isArchivedQuizCourse(course.id))
}

export function practicePathArchived(path) {
  if (path === 'code') return true
  return isArchivedQuizCourse(String(path || '').split('/')[0])
}

export function resolveQuizCourse({ archive = false, hashCourse = '', savedCourse = '', catalogIds = [] } = {}) {
  const allowed = catalogIds.filter(id => archive || !isArchivedQuizCourse(id))
  if (hashCourse && catalogIds.includes(hashCourse)) return hashCourse
  if (archive) return allowed.includes(savedCourse) ? savedCourse : (allowed[0] || '')
  if (savedCourse && allowed.includes(savedCourse)) return savedCourse
  return allowed.includes(DEFAULT_QUIZ_COURSE) ? DEFAULT_QUIZ_COURSE : (allowed[0] || '')
}

export function pageHref(hash, loc = { pathname: '/', search: '' }) {
  const path = loc.pathname || '/'
  const search = loc.search || ''
  const next = String(hash || '')
  const fragment = next.startsWith('#') ? next : `#${next}`
  return `${path}${search}${fragment}`
}
