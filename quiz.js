// Practice records are independent per selection. Mistakes follow the question across files.

export const OPTION_LETTERS = 'ABCDEFGHIJKLMNO'

export function normalizeAnswer(value) {
  return [...new Set(String(value || '').toUpperCase())].filter(ch => OPTION_LETTERS.includes(ch)).sort().join('')
}

export function isMulti(item) {
  return item?.kind === 'multi' || normalizeAnswer(item?.answer).length > 1
}

export function isJudge(item) {
  return !isMulti(item) && item?.options?.length === 2 && item.options[0] === '正确' && item.options[1] === '错误'
}

export function isOpen(item) {
  return item?.kind === 'open'
}

export function sameAnswer(picked, expected) {
  if (expected === 'revealed') return picked === 'revealed'
  return Boolean(picked) && normalizeAnswer(picked) === normalizeAnswer(expected)
}

function toggleLetters(current, letter) {
  const set = new Set(normalizeAnswer(current))
  if (set.has(letter)) set.delete(letter)
  else set.add(letter)
  return [...set].sort().join('')
}

export const initialQuiz = () => ({ course: '', file: '', chapter: '', practice: {}, mistakes: {}, run: null })

const questionId = (course, id) => course.questions[id].sameAs || id
export function quizItem(course, id) {
  const slot = course.questions[id]
  return slot.sameAs ? { ...course.questions[slot.sameAs], ...slot } : slot
}

// Preserve the first occurrence in the chosen file, including its original number.
function distinct(course, ids) {
  const seen = new Set()
  return ids.filter(id => {
    const key = questionId(course, id)
    if (seen.has(key)) return false
    seen.add(key)
    return true
  })
}

export const allQuestions = course => Object.keys(course.questions).filter(id => !course.questions[id].sameAs)

export function selectQuizFile(catalog, state, courseId, fileId) {
  const course = catalog.find(item => item.id === courseId)
  if (state.run || !course) return false
  if (fileId === 'cards' ? !course.flashcards : !course.files.some(item => item.id === fileId)) return false
  Object.assign(state, { course: courseId, file: fileId, chapter: '' })
  return true
}

export function courseOutline(course, file) {
  if (file && course?.outlines?.[file.id]) return course.outlines[file.id]
  if (course?.outlines) return Object.values(course.outlines).flat()
  return course?.outline || null
}

export function outlineIds(course, chapter = '', file = null) {
  const outline = courseOutline(course, file)
  if (!outline) return null
  if (!chapter) return outline.flatMap(group => group.types.flatMap(type => type.ids))
  for (const group of outline) {
    if (group.id === chapter) return group.types.flatMap(type => type.ids)
    const type = group.types.find(item => item.id === chapter)
    if (type) return type.ids
  }
  return []
}

export function quizScope(catalog, state) {
  const course = catalog.find(item => item.id === state.course) || catalog[0]
  const file = course.files.find(item => item.id === state.file)
  if (state.file === 'cards' && course.flashcards) return { course, cards: cardScope(course, state) }
  const ids = file ? file.ids : allQuestions(course)
  const chapter = file?.paper ? '' : state.chapter
  const scoped = outlineIds(course, chapter, file)
  const selected = scoped ? ids.filter(id => scoped.includes(id)) : chapter ? ids.filter(id => id.startsWith(chapter + '-')) : ids
  const key = [course.id, file?.id || 'all'].join('/')
  const saved = state.practice[key]
  const memorize = Boolean(state.memorize && !state.run)
  const memorizeKey = [key, chapter || ''].join('/')
  const studyIndex = state.memorizePositions?.[memorizeKey] ?? saved?.positions[chapter] ?? 0
  const session = state.run || (memorize
    ? { index: Math.max(0, Math.min(Number.isInteger(studyIndex) ? studyIndex : 0, selected.length - 1)), answers: {}, drafts: {} }
    : { index: saved?.positions[chapter] || 0, answers: saved?.answers || {}, drafts: saved?.drafts || {} })
  if (!state.run && !memorize) {
    const record = state.practice[key] ??= { positions: {}, answers: session.answers, drafts: session.drafts }
    record.drafts ??= session.drafts
    session.drafts = record.drafts
  }
  const order = state.run?.ids || selected
  const mistakes = state.mistakes[course.id] || {}
  const wrong = distinct(course, selected.filter(id => mistakes[questionId(course, id)]))
  const id = order[session.index]
  const base = { course, file, chapter, key, ids, selected, wrong, order, session, memorize, memorizeKey, practiceAnswers: saved?.answers || session.answers }
  if (!id) return { ...base, id: '', canonicalId: '', mistake: undefined }
  const canonicalId = questionId(course, id)
  const mistake = mistakes[canonicalId]
  return { ...base, id, canonicalId, mistake }
}

export function moveTo(state, scope, index) {
  if (!Number.isInteger(index) || index < 0 || index >= scope.order.length) return
  if (state.run) state.run.index = index
  else if (scope.memorize) {
    const positions = state.memorizePositions ??= {}
    positions[scope.memorizeKey] = index
  } else {
    const saved = state.practice[scope.key] ??= { positions: {}, answers: scope.session.answers }
    saved.positions[scope.chapter] = index
  }
}

// The current block is the chosen practice range: one chapter/lecture, one file, one paper, or every file.
export function blockDone(scope) {
  const { order, session } = scope
  return !scope.cards && !scope.memorize && !session.mode && order.length > 0 && order.every(id => Boolean(session.answers[id]))
}

// A chapter/lecture inside a file that holds more questions is a part; the whole file is the 卷.
export function blockIsPart(scope) {
  return Boolean(scope.chapter) && scope.selected.length < scope.ids.length
}

export const blockKey = scope => scope.cards ? '' : [scope.key, scope.chapter].join('/')

export function wrongInBlock(scope) {
  return scope.order.filter(id => scope.session.answers[id] && !sameAnswer(scope.session.answers[id], quizItem(scope.course, id).answer))
}

// This round's wrong answers, plus questions already in the mistake book (including guessed-correct marks).
export function blockRetryIds(scope) {
  const retry = new Set([...wrongInBlock(scope), ...scope.wrong])
  return scope.order.filter(id => retry.has(id))
}

export function markMistake(state, course, id) {
  if (!id || !course?.questions[id]) return
  const key = questionId(course, id)
  const mistakes = state.mistakes[course.id] ??= {}
  mistakes[key] = true
}

export function unmarkMistake(state, course, id) {
  if (!id || !course?.questions[id]) return
  const key = questionId(course, id)
  const mistakes = state.mistakes[course.id]
  if (mistakes) delete mistakes[key]
}

export function resetPractice(state, scope) {
  if (!scope.chapter) delete state.practice[scope.key]
  else {
    for (const id of scope.selected) {
      delete scope.session.answers[id]
      if (scope.session.drafts) delete scope.session.drafts[id]
    }
    moveTo(state, scope, 0)
  }
}

export function summarize({ course, order, session }) {
  const missed = []
  let correct = 0
  let blank = 0
  for (const id of order) {
    const answer = session.answers[id]
    if (sameAnswer(answer, quizItem(course, id).answer)) correct++
    else if (!answer) blank++
    else missed.push(id)
  }
  return { correct, blank, missed, answered: order.length - blank }
}

// Clear every answer of the current question file and return to all chapters.
export function resetFilePractice(state, scope) {
  delete state.practice[scope.key]
  state.chapter = ''
}

// Practise this block's wrong answers and any questions marked into the mistake book.
export function beginBlockRetry(scope) {
  return { mode: 'retry', ids: blockRetryIds(scope), answers: {}, index: 0, finished: false }
}

export function retryIds({ session, wrong, order, course }) {
  if (!session.finished) return [...wrong]
  const active = new Set(wrong.map(id => questionId(course, id)))
  return distinct(course, order.filter(id => active.has(questionId(course, id)) && !sameAnswer(session.answers[id], quizItem(course, id).answer)))
}

function shuffle(ids) {
  for (let i = ids.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[ids[i], ids[j]] = [ids[j], ids[i]]
  }
}

export function beginRun(scope, mode, minutes, now = Date.now()) {
  let ids = mode === 'exam' ? [...scope.selected] : retryIds(scope)
  if (mode === 'exam' && !scope.file?.paper && scope.course.files.length > 1) {
    ids = distinct(scope.course, ids)
    shuffle(ids)
    ids.length = Math.min(ids.length, 20)
  }
  const run = { mode, ids, answers: {}, index: 0, finished: false }
  if (mode === 'exam') run.deadline = now + minutes * 60000
  return run
}

function recordOutcome(state, course, id, answer) {
  if (!sameAnswer(answer, quizItem(course, id).answer)) markMistake(state, course, id)
}

export function finishRun(state, scope) {
  const run = state.run
  if (!run || run.finished) return
  run.finished = true
  if (run.mode === 'exam') {
    for (const id of run.ids) recordOutcome(state, scope.course, id, run.answers[id])
  }
  const firstMiss = run.ids.findIndex(id => !sameAnswer(run.answers[id], quizItem(scope.course, id).answer))
  run.index = Math.max(0, firstMiss)
}

export function revealOpen(state, scope) {
  const { id, session, course } = scope
  if (scope.memorize || session.finished || !id) return
  const item = quizItem(course, id)
  if (!isOpen(item) || session.answers[id]) return
  session.answers[id] = 'revealed'
  if (!state.run) moveTo(state, scope, session.index)
}

export function answerQuestion(state, scope, answer) {
  const { id, session, course } = scope
  if (scope.memorize || session.finished || !id) return
  const item = quizItem(course, id)
  if (isOpen(item)) return
  const validOption = typeof answer === 'string' && answer.length === 1 && OPTION_LETTERS.slice(0, item.options.length).includes(answer)
  if (isMulti(item)) {
    if (session.mode === 'exam') {
      if (!validOption) return
      const next = toggleLetters(session.answers[id], answer)
      if (next) session.answers[id] = next
      else delete session.answers[id]
      return
    }
    if (session.answers[id]) return
    const drafts = session.drafts ??= {}
    if (answer === 'submit') {
      const picked = normalizeAnswer(drafts[id])
      if (!picked) return
      session.answers[id] = picked
      recordOutcome(state, course, id, picked)
      delete drafts[id]
      return
    }
    if (!validOption) return
    const next = toggleLetters(drafts[id], answer)
    if (next) drafts[id] = next
    else delete drafts[id]
    return
  }
  if (!validOption) return
  if (session.mode !== 'exam') {
    if (session.answers[id]) return
    recordOutcome(state, course, id, answer)
  }
  session.answers[id] = answer
  if (!state.run) moveTo(state, scope, session.index)
}

export function timeLeft(deadline, now = Date.now()) {
  const seconds = Math.max(0, Math.ceil((deadline - now) / 1000))
  return Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0')
}

function cardScope(course, state) {
  const chapter = state.cardChapter || ''
  const key = course.id + '/' + (chapter || 'all')
  const items = course.flashcards.flatMap((group, i) => group.cards.map((card, j) =>
    ({ ...card, title: group.title, chapter: String(i + 1), number: j + 1 })))
  const ids = items.map((_, i) => i).filter(i => !chapter || items[i].chapter === chapter)
  const deck = state.decks?.[key] || { order: ids, index: 0, marks: {} }
  const { order, index, marks } = deck
  const missed = order.filter(id => marks[id] === 'missed')
  const count = Object.keys(marks).length
  return { key, chapter, ids, deck, item: items[order[index]], missed, count, done: count === order.length }
}

export function studyCards(state, cards, action, value) {
  const { key, deck, missed, done } = cards
  const decks = state.decks ??= {}
  if (action === 'card-chapter') state.cardChapter = value
  else if (action === 'card-restart') delete decks[key]
  else if (action === 'card-retry' && done && missed.length) decks[key] = { order: missed, index: 0, marks: {} }
  else if (!done) {
    const { order, index, marks } = deck
    if (action === 'card-grade' && ['known', 'missed'].includes(value)) {
      marks[order[index]] = value
      const next = order.findIndex((id, i) => i > index && !marks[id])
      deck.index = next < 0 ? Math.max(0, order.findIndex(id => !marks[id])) : next
    } else if (action === 'card-shuffle') {
      const unread = order.filter(id => !marks[id])
      shuffle(unread)
      deck.order = order.filter(id => marks[id]).concat(unread)
      deck.index = order.length - unread.length
    } else if (action === 'card-prev' && index > 0) deck.index--
    else if (action === 'card-next' && index < order.length - 1) deck.index++
    decks[key] = deck
  }
}
