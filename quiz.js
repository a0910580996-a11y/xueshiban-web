// Practice records are independent per selection. Mistakes follow the question across files.
export const initialQuiz = () => ({ course: '', file: '', chapter: '', practice: {}, mistakes: {}, run: null })
const REVIEW_INTERVAL = 24 * 60 * 60 * 1000

export function selectQuizFile(catalog, state, courseId, fileId) {
  const course = catalog.find(item => item.id === courseId)
  if (state.run || !course?.files.some(item => item.id === fileId)) return false
  Object.assign(state, { course: courseId, file: fileId, chapter: '' })
  return true
}

export function quizScope(catalog, state) {
  const course = catalog.find(item => item.id === state.course) || catalog[0]
  const file = course.files.find(item => item.id === state.file)
  const ids = file ? file.ids : Object.keys(course.questions)
  const chapter = file?.paper ? '' : state.chapter
  const selected = chapter ? ids.filter(id => id.startsWith(chapter + '-')) : ids
  const key = [course.id, file?.id || 'all'].join('/')
  const saved = state.practice[key]
  const session = state.run || { index: saved?.positions[chapter] || 0, answers: saved?.answers || {} }
  const order = state.run?.ids || selected
  const mistakes = state.mistakes[course.id] || {}
  const wrong = selected.filter(id => mistakes[id])
  const id = order[session.index]
  const mistake = mistakes[id]
  return { course, file, chapter, key, ids, selected, wrong, order, session, id, mistake }
}

export function moveTo(state, scope, index) {
  if (!Number.isInteger(index) || index < 0 || index >= scope.order.length) return
  if (state.run) state.run.index = index
  else {
    const saved = state.practice[scope.key] ??= { positions: {}, answers: scope.session.answers }
    saved.positions[scope.chapter] = index
  }
}

export function resetPractice(state, scope) {
  if (!scope.chapter) delete state.practice[scope.key]
  else {
    for (const id of scope.selected) delete scope.session.answers[id]
    moveTo(state, scope, 0)
  }
}

export function summarize({ course, order, session }) {
  const missed = []
  let correct = 0
  let blank = 0
  for (const id of order) {
    const answer = session.answers[id]
    if (answer === course.questions[id].answer) correct++
    else if (!answer) blank++
    else missed.push(id)
  }
  return { correct, blank, missed, answered: order.length - blank }
}

export function retryIds({ session, wrong, order, course }) {
  if (!session.finished) return [...wrong]
  return order.filter(id => wrong.includes(id) && session.answers[id] !== course.questions[id].answer)
}

export function beginRun(scope, mode, minutes, now = Date.now()) {
  const ids = mode === 'exam' ? [...scope.selected] : retryIds(scope)
  if (mode === 'exam' && !scope.file?.paper && scope.course.files.length > 1) {
    for (let i = ids.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1))
      ;[ids[i], ids[j]] = [ids[j], ids[i]]
    }
    ids.length = Math.min(ids.length, 20)
  }
  const run = { mode, ids, answers: {}, index: 0, finished: false }
  if (mode === 'exam') run.deadline = now + minutes * 60000
  return run
}

function recordOutcome(state, course, id, answer, now) {
  const mistakes = state.mistakes[course.id] ??= {}
  // Existing entries use true. A mistake or a blank restarts the review interval.
  const previous = mistakes[id]
  if (answer !== course.questions[id].answer) mistakes[id] = true
  else if (previous === true) mistakes[id] = { firstCorrectAt: now }
  else if (previous && now - previous.firstCorrectAt >= REVIEW_INTERVAL) delete mistakes[id]
}

export function finishRun(state, scope, now = Date.now()) {
  const run = state.run
  if (!run || run.finished) return
  run.finished = true
  if (run.mode === 'exam') {
    for (const id of run.ids) recordOutcome(state, scope.course, id, run.answers[id], Math.min(now, run.deadline))
  }
  const firstMiss = run.ids.findIndex(id => run.answers[id] !== scope.course.questions[id].answer)
  run.index = Math.max(0, firstMiss)
}

export function answerQuestion(state, scope, answer, now = Date.now()) {
  const { id, session, course } = scope
  if (session.finished || !/^[ABCD]$/.test(answer)) return
  if (session.mode !== 'exam') {
    if (session.answers[id]) return
    recordOutcome(state, course, id, answer, now)
  }
  session.answers[id] = answer
  if (!state.run) moveTo(state, scope, session.index)
}

export function timeLeft(deadline, now = Date.now()) {
  const seconds = Math.max(0, Math.ceil((deadline - now) / 1000))
  return Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0')
}
