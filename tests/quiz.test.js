import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { initialQuiz, quizScope, summarize, beginRun, answerQuestion, finishRun, timeLeft, moveTo, resetPractice, selectQuizFile, retryIds, quizItem, allQuestions, studyCards } from '../quiz.js'
import { quizView, materialCard, detailView } from '../student-view.js'

const catalog = JSON.parse(readFileSync(new URL('../quiz-data.json', import.meta.url), 'utf8'))
const scope = state => quizScope(catalog, state)
const view = state => quizView(catalog, scope(state), false)

test('题库的选项、答案、考点、推理与记忆提示完整，文件题号唯一且覆盖全部题目', () => {
  assert.deepEqual(catalog.map(c => [c.id, Object.keys(c.questions).length, allQuestions(c).length]), [['python', 130, 130], ['psychology', 297, 235], ['xigai', 366, 363]])
  const psych = catalog.find(c => c.id === 'psychology')
  assert.equal(new Set(allQuestions(psych).map(id => psych.questions[id].stem)).size, 235)
  for (const course of catalog) {
    const refs = course.files.flatMap(file => file.ids)
    assert.deepEqual(new Set(refs), new Set(Object.keys(course.questions)))
    for (const file of course.files) assert.equal(new Set(file.ids).size, file.ids.length)
    for (const id of Object.keys(course.questions)) {
      const item = quizItem(course, id)
      if (item.sameAs) {
        const original = course.questions[item.sameAs]
        assert.equal(item.options['ABCD'.indexOf(item.answer)], original.options['ABCD'.indexOf(original.answer)])
      }
      if (id.startsWith('r')) assert.ok(course.questions[id].ref, id)
      assert.equal(item.options.length, 4, id)
      assert.equal(new Set(item.options).size, 4, id)
      assert.match(item.answer, item.kind === 'multi' ? /^[A-D]{1,4}$/ : /^[A-D]$/)
      if (course.id === 'python') assert.ok(item.basic.trim(), id)
      if (item.code) assert.ok(item.why.split('\n').length >= 2, id)
      for (const text of [item.stem, ...item.options, item.topic, item.why, item.tip]) {
        assert.ok(text.trim() && !text.includes('�'), id)
      }
    }
  }
})

test('原卷题号和答案与核对稿一致，模拟考试保持原卷顺序，全部文件去重', () => {
  const state = initialQuiz()
  assert.equal(scope(state).selected.length, 130)
  for (const [course, file, answers] of [['python','o','ACDDABABBBACCBAABACB'], ['python','p','ABABDCDACBDABDDCACDC'], ['psychology','b','DBCBABACDCBCCAC'], ['psychology','class','CCBDCCBCCCABDACCBBCCBBBCCDCBCCBBACCBDDBCCBABDBCBDB']]) {
    Object.assign(state, { course, file })
    const group = scope(state)
    const run = beginRun(group, 'exam', 20)
    assert.deepEqual(run.ids, group.file.ids)
    assert.equal(run.ids.map(id => quizItem(group.course, id).answer).join(''), answers)
  }
})

test('按章练习共享同一文件的记录，能恢复位置，重置只清当前范围', () => {
  const state = initialQuiz()
  answerQuestion(state, scope(state), 'D')
  state.chapter = '2'
  moveTo(state, scope(state), 1)
  answerQuestion(state, scope(state), 'C')
  answerQuestion(state, scope(state), 'D')
  assert.equal(scope(JSON.parse(JSON.stringify(state))).id, '2-2')
  assert.equal(summarize(scope(state)).correct, 1)
  state.chapter = ''
  assert.equal(summarize(scope(state)).correct, 2)
  state.chapter = '2'
  resetPractice(state, scope(state))
  assert.equal(summarize(scope(state)).answered, 0)
  state.chapter = ''
  assert.equal(summarize(scope(state)).correct, 1)
})

test('错题跨文件关联，首次答对仍保留，间隔满一天再次答对才移出，保留原始作答', () => {
  const state = { ...initialQuiz(), file: 'o' }
  answerQuestion(state, scope(state), 'B')
  assert.match(view(state), /你选了 B · 正确答案 A/)
  state.course = 'psychology'
  state.file = ''
  assert.equal(scope(state).wrong.length, 0)
  state.course = 'python'
  state.chapter = '2'
  assert.deepEqual(scope(state).wrong, ['2-16'])
  const now = Date.now()
  state.run = beginRun(scope(state), 'retry')
  answerQuestion(state, scope(state), 'A', now)
  finishRun(state, scope(state))
  assert.equal(summarize(scope(state)).correct, 1)
  assert.match(view(state), /已答对一次/)
  assert.equal(scope(state).wrong.length, 1)
  for (const delay of [86399999, 86400000]) {
    state.run = null
    state.run = beginRun(scope(state), 'retry')
    answerQuestion(state, scope(state), 'A', now + delay)
    assert.equal(scope(state).wrong.length, delay === 86400000 ? 0 : 1)
  }
  assert.equal(scope(state).wrong.length, 0)
  state.run = null
  state.file = 'o'
  assert.equal(scope(state).session.answers['2-16'], 'B')
})

test('旧错题可直接重练，答错或模拟漏答重新计时，手动移出后不再进入本轮重练', () => {
  const state = { ...initialQuiz(), chapter: '1', mistakes: { python: { '1-1': true } } }
  state.run = beginRun(scope(state), 'retry')
  answerQuestion(state, scope(state), 'D', 100)
  assert.equal(scope(state).mistake.firstCorrectAt, 100)
  state.run = beginRun(scope(state), 'retry')
  answerQuestion(state, scope(state), 'A', 200)
  assert.equal(scope(state).mistake, true)
  state.run = beginRun(scope(state), 'retry')
  answerQuestion(state, scope(state), 'D', 86400100)
  assert.equal(scope(state).mistake.firstCorrectAt, 86400100)
  state.run = beginRun(scope(state), 'exam', 20, 86400101)
  assert.doesNotMatch(view(state), /移出错题本|已答对一次|记忆要点/)
  finishRun(state, scope(state), 86400200)
  assert.equal(scope(state).mistake, true)
  assert.deepEqual(retryIds(scope(state)), ['1-1'])
  delete state.mistakes.python['1-1']
  assert.deepEqual(retryIds(scope(state)), [])
  assert.doesNotMatch(view(state), /data-action="quiz-retry"/)
  assert.equal(summarize(scope(state)).blank, 1)
})

test('资料卡和详情仅关联对应题目，原卷和闪卡跳转不会覆盖在考记录', () => {
  const { materials } = JSON.parse(readFileSync(new URL('../content.json', import.meta.url), 'utf8'))
  const state = { ...initialQuiz(), course: 'psychology' }
  const links = {
    'material-python-current-choice': ['python/book'], 'material-python-current-mock': ['python/o', 'python/p'],
    'material-db155f4d9e5faf62': ['psychology/b'], 'material-78ff7821bad42e36': ['psychology/b'],
    'material-c8c8237a82f4fb2b': ['psychology/class'], 'material-d3388503a077d085': ['psychology/review', 'psychology/cards']
  }
  for (const id in links) assert.ok(materials.some(m => m.id === id), id)
  for (const item of materials) {
    for (const html of [materialCard(item), detailView(item, 'materials')]) {
      const files = [...html.matchAll(/href="#quiz\/([\w/]+)"/g)].map(match => match[1])
      assert.deepEqual(files, links[item.id] || [])
      for (const path of files) {
        const [course, file] = path.split('/')
        assert.ok(selectQuizFile(catalog, state, course, file))
        assert.equal(scope(state).cards?.ids.length || scope(state).order.length, { book: 130, o: 20, p: 20, b: 15, class: 50, review: 232, cards: 112 }[file])
      }
    }
  }
  assert.equal(selectQuizFile(catalog, state, 'python', 'nothing'), false)
  assert.equal(selectQuizFile(catalog, state, 'python', 'cards'), false)
  selectQuizFile(catalog, state, 'psychology', 'class')
  state.run = beginRun(scope(state), 'exam', 15)
  const snapshot = JSON.stringify(state)
  assert.equal(selectQuizFile(catalog, state, 'psychology', 'cards'), false)
  assert.equal(selectQuizFile(catalog, state, 'python', 'o'), false)
  assert.equal(JSON.stringify(state), snapshot)
})

test('随机组卷不跨章节、不重复、最多 20 题，小章节全取', () => {
  for (const [chapter, count] of [['',20], ['1',1], ['7',14], ['6',20]]) {
    const state = { ...initialQuiz(), chapter }
    const run = beginRun(scope(state), 'exam', 10)
    assert.equal(run.ids.length, count)
    assert.equal(new Set(run.ids).size, count)
    assert.ok(run.ids.every(id => !chapter || id.startsWith(chapter + '-')))
  }
})

test('模拟交卷前可以改选、无正误提示，交卷后统计错题与漏答、锁定答案、首次定位到错题', () => {
  const state = { ...initialQuiz(), file: 'p' }
  state.run = beginRun(scope(state), 'exam', 1, 1000)
  assert.equal(timeLeft(state.run.deadline, 1000), '1:00')
  assert.equal(timeLeft(state.run.deadline, 60600), '0:01')
  assert.equal(timeLeft(state.run.deadline, 62000), '0:00')
  answerQuestion(state, scope(state), 'C')
  answerQuestion(state, scope(state), 'A')
  moveTo(state, scope(state), 1)
  answerQuestion(state, scope(state), 'C')
  moveTo(state, scope(state), 5)
  assert.doesNotMatch(view(state), /正确答案|答案解析|is-right|is-wrong|答对|data-result="错误"/)
  assert.deepEqual(state.mistakes, {})
  finishRun(state, scope(state))
  assert.equal(scope(state).session.index, 1)
  answerQuestion(state, scope(state), 'B')
  assert.deepEqual(summarize(scope(state)), { correct: 1, blank: 18, missed: ['2-8'], answered: 2 })
  assert.equal(scope(state).wrong.length, 19)
  assert.match(view(state), /正确答案 B/)
  assert.match(view(state), /待巩固考点/)
})

test('365 道去重题和心理学各文件题位均可作答，答前隐藏解析，答后显示考点和答案，代码已转义', () => {
  for (const [course, file] of [['python',''], ['psychology',''], ['psychology','class'], ['psychology','review']]) {
    const state = { ...initialQuiz(), course, file }
    for (const [index, id] of scope(state).order.entries()) {
      moveTo(state, scope(state), index)
      assert.doesNotMatch(view(state), /答案解析/)
      const item = quizItem(scope(state).course, id)
      answerQuestion(state, scope(state), item.answer)
      const html = view(state)
      assert.doesNotMatch(html, /第 0 题|undefined/)
      assert.ok(html.includes('答对了 · 正确答案 ' + item.answer))
      assert.ok(html.includes('记忆要点'))
      if (id === '3-9') assert.ok(html.includes('a&lt;1000'))
    }
    assert.equal(summarize(scope(state)).correct, scope(state).order.length)
  }
})

test('同题跨资料共用错题，卷内重复保留独立作答，错过一次就需重练', () => {
  const state = { ...initialQuiz(), course: 'psychology', file: 'class' }
  moveTo(state, scope(state), 8)
  answerQuestion(state, scope(state), 'A')
  state.file = 'b'
  assert.deepEqual(scope(state).wrong, ['8'])
  state.file = 'class'
  state.run = beginRun(scope(state), 'exam', 50)
  for (const id of state.run.ids) state.run.answers[id] = quizItem(scope(state).course, id).answer
  state.run.answers.t24 = 'A'
  finishRun(state, scope(state))
  assert.equal(summarize(scope(state)).correct, 49)
  assert.equal(scope(state).mistake, true)
  assert.deepEqual(retryIds(scope(state)), ['t24'])
  assert.match(view(state), /课堂检测 · 第 24 题/)
  state.run = null
  state.file = 'review'
  const group = scope(state)
  const run = beginRun(group, 'exam', 20)
  assert.equal(new Set(run.ids.map(id => quizItem(group.course, id).stem)).size, 20)
})

test('112 张闪卡题面不泄漏，翻面读到答案和提示，按主题保存进度，跳过后补练，仅重练未记住的卡', () => {
  const state = { ...initialQuiz(), course: 'psychology', file: 'cards' }
  const cards = () => scope(state).cards
  const act = (name, value) => studyCards(state, cards(), 'card-' + name, value)
  assert.deepEqual(scope(state).course.flashcards.map(g => g.cards.length), [10,20,10,15,12,10,12,10,13])
  for (let i = 0; i < 112; i++) {
    const { front, back, tip } = cards().item
    assert.ok(front.trim() && back.trim() && tip.trim())
    assert.doesNotMatch(view(state), /flash-tip|card-grade|quiz-answer/)
    const revealed = quizView(catalog, scope(state), false, true)
    assert.match(revealed, /flash-tip/)
    assert.ok(revealed.includes(back) && revealed.includes(tip), front)
    act('grade', i === 1 ? 'missed' : 'known')
  }
  assert.match(view(state), /只练没记住的 1 张/)
  act('retry')
  assert.deepEqual(cards().deck.order, [1])
  act('chapter', '3')
  act('next')
  act('grade', 'known')
  assert.equal(scope(JSON.parse(JSON.stringify(state))).cards.deck.index, 2)
  for (let i = 0; i < 8; i++) act('grade', 'known')
  assert.equal(cards().deck.index, 0)
  act('grade', 'missed')
  assert.equal(cards().done, true)
  act('chapter', '')
  assert.deepEqual(cards().deck.order, [1])
  act('grade', 'known')
  act('restart')
  act('grade', 'known')
  act('shuffle')
  assert.equal(cards().deck.order[0], 0)
  assert.equal(new Set(cards().deck.order).size, 112)
  assert.equal(cards().count, 1)
  assert.deepEqual(state.mistakes, {})
})

test('习概多选题可多选，确认后只有全部选对才算对，闪卡不再收录多选', async () => {
  const { sameAnswer } = await import('../quiz.js')
  const xigai = catalog.find(c => c.id === 'xigai')
  assert.equal(xigai.flashcards.flatMap(g => g.cards).some(c => c.front.startsWith('【多选】')), false)
  assert.equal(xigai.files.find(f => f.id === 'multi').ids.length, 161)
  assert.equal(xigai.questions['9-m1'], undefined)

  const state = initialQuiz()
  state.course = 'xigai'
  state.file = 'multi'
  state.chapter = '1'
  const id = scope(state).id
  const answer = quizItem(scope(state).course, id).answer
  assert.equal(answer, 'ABCD')
  for (const letter of answer) answerQuestion(state, scope(state), letter)
  assert.equal(scope(state).session.answers[id], undefined)
  assert.equal(scope(state).session.drafts[id], 'ABCD')
  assert.match(view(state), /确认答案/)
  answerQuestion(state, scope(state), 'submit')
  assert.equal(scope(state).session.answers[id], 'ABCD')
  assert.equal(summarize(scope(state)).correct, 1)
  assert.match(view(state), /答对了/)

  const partial = initialQuiz()
  partial.course = 'xigai'
  partial.file = 'multi'
  partial.chapter = '2'
  const pid = scope(partial).id
  answerQuestion(partial, scope(partial), 'A')
  answerQuestion(partial, scope(partial), 'submit')
  assert.equal(sameAnswer(scope(partial).session.answers[pid], quizItem(scope(partial).course, pid).answer), false)
  assert.equal(summarize(scope(partial)).missed.includes(pid), true)
  assert.equal(partial.mistakes.xigai[pid], true)

  const exam = initialQuiz()
  exam.course = 'xigai'
  exam.file = 'multi'
  exam.chapter = '1'
  exam.run = beginRun(scope(exam), 'exam', 10, 1000)
  const eid = scope(exam).id
  answerQuestion(exam, scope(exam), 'A')
  answerQuestion(exam, scope(exam), 'B')
  assert.equal(scope(exam).session.answers[eid], 'AB')
  answerQuestion(exam, scope(exam), 'B')
  assert.equal(scope(exam).session.answers[eid], 'A')

  const cards = initialQuiz()
  cards.course = 'xigai'
  cards.file = 'cards'
  assert.match(view(cards), /闪卡|知识点|简答/)

  const py = initialQuiz()
  answerQuestion(py, scope(py), 'A')
  assert.equal(scope(py).session.answers['1-1'], 'A')
})
