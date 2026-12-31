// Default student view keeps the remaining exam; ?archive=1 restores the full term for portfolio demos.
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
  return archive ? catalog : catalog.filter(course => course.id === DEFAULT_QUIZ_COURSE)
}

export function practicePathArchived(path) {
  if (path === 'code') return true
  return isArchivedQuizCourse(String(path || '').split('/')[0])
}

export function resolveQuizCourse({ archive = false, hashCourse = '', savedCourse = '', catalogIds = [] } = {}) {
  if (hashCourse && catalogIds.includes(hashCourse)) return hashCourse
  if (archive) return catalogIds.includes(savedCourse) ? savedCourse : (catalogIds[0] || '')
  return catalogIds.includes(DEFAULT_QUIZ_COURSE) ? DEFAULT_QUIZ_COURSE : (catalogIds[0] || '')
}

export function pageHref(hash, loc = { pathname: '/', search: '' }) {
  const path = loc.pathname || '/'
  const search = loc.search || ''
  const next = String(hash || '')
  const fragment = next.startsWith('#') ? next : `#${next}`
  return `${path}${search}${fragment}`
}
