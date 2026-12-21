import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { initialQuiz, quizScope, summarize, beginRun, answerQuestion, finishRun, timeLeft, moveTo, resetPractice } from '../quiz.js'
import { quizView } from '../student-view.js'

const catalog = JSON.parse(readFileSync(new URL('../quiz-data.json', import.meta.url), 'utf8'))
const scope = state => quizScope(catalog, state)
const view = state => quizView(catalog, scope(state), false)

test('题库的选项、答案、考点、推理与记忆提示完整，文件题号唯一且覆盖全部题目', () => {
  assert.deepEqual(catalog.map(c => [c.id, Object.keys(c.questions).length]), [['python', 130], ['psychology', 15]])
  for (const course of catalog) {
    const refs = course.files.flatMap(file => file.ids)
    assert.deepEqual(new Set(refs), new Set(Object.keys(course.questions)))
    for (const file of course.files) assert.equal(new Set(file.ids).size, file.ids.length)
    for (const [id, item] of Object.entries(course.questions)) {
      assert.equal(item.options.length, 4, id)
      assert.equal(new Set(item.options).size, 4, id)
      assert.match(item.answer, /^[A-D]$/)
      for (const text of [item.stem, ...item.options, item.topic, item.why, item.tip]) {
        assert.ok(text.trim() && !text.includes('�'), id)
      }
    }
  }
})

test('原卷题号和答案与核对稿一致，模拟考试保持原卷顺序，全部文件去重', () => {
  const state = initialQuiz()
  assert.equal(scope(state).selected.length, 130)
  for (const [course, file, answers] of [['python','o','ACDDABABBBACCBAABACB'], ['python','p','ABABDCDACBDABDDCACDC'], ['psychology','b','DBCBABACDCBCCAC']]) {
    Object.assign(state, { course, file })
    const group = scope(state)
    const run = beginRun(group, 'exam', 20)
    assert.deepEqual(run.ids, group.file.ids)
    assert.equal(run.ids.map(id => group.course.questions[id].answer).join(''), answers)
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

test('错题按科目隔离，跨文件自动关联，重练正确后移出，原始作答保留', () => {
  const state = { ...initialQuiz(), file: 'o' }
  answerQuestion(state, scope(state), 'B')
  assert.match(view(state), /你选了 B · 正确答案 A/)
  state.course = 'psychology'
  state.file = ''
  assert.equal(scope(state).wrong.length, 0)
  state.course = 'python'
  state.chapter = '2'
  assert.deepEqual(scope(state).wrong, ['2-16'])
  state.run = beginRun(scope(state), 'retry')
  answerQuestion(state, scope(state), 'A')
  finishRun(state, scope(state))
  assert.equal(summarize(scope(state)).correct, 1)
  assert.equal(scope(state).wrong.length, 0)
  state.run = null
  state.file = 'o'
  assert.equal(scope(state).session.answers['2-16'], 'B')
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

test('145 题可逐题作答，答前隐藏解析，答后显示本题考点和答案，代码已转义', () => {
  for (const course of catalog) {
    const state = { ...initialQuiz(), course: course.id }
    for (const [index, id] of scope(state).order.entries()) {
      moveTo(state, scope(state), index)
      assert.doesNotMatch(view(state), /答案解析/)
      const item = course.questions[id]
      answerQuestion(state, scope(state), item.answer)
      const html = view(state)
      assert.ok(html.includes('答对了 · 正确答案 ' + item.answer))
      assert.ok(html.includes('记忆要点'))
      if (id === '3-9') assert.ok(html.includes('a&lt;1000'))
    }
    assert.equal(summarize(scope(state)).correct, scope(state).order.length)
  }
})
