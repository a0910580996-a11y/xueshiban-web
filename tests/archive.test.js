import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { archiveMode, pageHref, resolveQuizCourse, quizCoursesForView, DEFAULT_QUIZ_COURSE, ARCHIVED_QUIZ_COURSES } from '../archive.js'
import { initialQuiz, quizScope, allQuestions } from '../quiz.js'
import { quizView, materialCard, detailView, studentView } from '../student-view.js'

const catalog = JSON.parse(readFileSync(new URL('../quiz-data.json', import.meta.url), 'utf8'))
const pythonBank = JSON.parse(readFileSync(new URL('../python-data.json', import.meta.url), 'utf8'))
const { materials } = JSON.parse(readFileSync(new URL('../content.json', import.meta.url), 'utf8'))
const catalogIds = catalog.map(course => course.id)
const view = (state, archive = false) => quizView(catalog, quizScope(catalog, state), false, false, '', { archive })
const gangyaoState = { ...initialQuiz(), course: 'gangyao' }
const archivedButtons = html => ARCHIVED_QUIZ_COURSES.filter(id => html.includes(`data-action="quiz-course" data-value="${id}"`))

test('题库、Python 实操与翻译数据完整保留', () => {
  assert.deepEqual(catalogIds, ['python', 'psychology', 'xigai', 'gangyao', 'english'])
  assert.equal(allQuestions(catalog.find(course => course.id === 'python')).length, 130)
  assert.equal(pythonBank.questions.length, 35)
  assert.ok(materials.some(item => item.id === 'material-python-current-programming'))
  assert.ok(materials.some(item => item.id === 'material-english3-review-word'))
})

test('默认模式只显示纲要并选中 gangyao，不出现空白科目栏', () => {
  assert.equal(archiveMode(''), false)
  assert.equal(archiveMode('?foo=1'), false)
  assert.equal(resolveQuizCourse({ archive: false, savedCourse: 'python', catalogIds }), DEFAULT_QUIZ_COURSE)
  assert.equal(resolveQuizCourse({ archive: false, savedCourse: '', catalogIds }), 'gangyao')
  assert.deepEqual(quizCoursesForView(catalog, false).map(course => course.id), ['gangyao'])
  const html = view(gangyaoState)
  assert.match(html, /data-action="quiz-course" data-value="gangyao"/)
  assert.match(html, /aria-pressed="true">近代史纲要</)
  assert.deepEqual(archivedButtons(html), [])
  assert.doesNotMatch(html, /href="#code"/)
  assert.doesNotMatch(html, /编程实操/)
  assert.doesNotMatch(html, /href="#translation"/)
  assert.doesNotMatch(html, /archive=1|已隐藏|已考完/)
  assert.doesNotMatch(html, /这一范围暂时没有题目/)
})

test('默认模式资料卡保留纲要入口，已考科目的刷题和编程实操入口隐藏', () => {
  const gangyao = materials.find(item => item.id === 'material-388fa737874c2a33')
  const python = materials.find(item => item.id === 'material-python-current-programming')
  const english = materials.find(item => item.id === 'material-english3-review-word')
  const psychology = materials.find(item => item.id === 'material-c8c8237a82f4fb2b')
  assert.match(materialCard(gangyao), /href="#quiz\/gangyao\/exercise"/)
  assert.doesNotMatch(materialCard(python), /href="#code"|编程实操|去刷题/)
  assert.doesNotMatch(detailView(python, 'materials'), /href="#code"|编程实操/)
  assert.doesNotMatch(materialCard(english), /href="#quiz\/english/)
  assert.doesNotMatch(materialCard(psychology), /href="#quiz\/psychology/)
  const html = studentView({ materials, homeworks: [], notices: [] }, { classId: 'all', query: '', filter: 'all', subject: 'all', sort: 'deadline-asc', format: 'all', period: 'all', limit: 24 }, 'materials')
  assert.match(html, /概率论|数学分析|纲要|中国近现代史纲要/)
  assert.doesNotMatch(html, /href="#code"/)
  assert.doesNotMatch(html, /href="#quiz\/python/)
  assert.doesNotMatch(html, /href="#quiz\/english/)
  assert.doesNotMatch(html, /href="#quiz\/psychology/)
  const gangyaoPage = studentView({ materials, homeworks: [], notices: [] }, { classId: 'all', query: '', filter: 'all', subject: '中国近现代史纲要', sort: 'deadline-asc', format: 'all', period: 'all', limit: 24 }, 'materials')
  assert.match(gangyaoPage, /href="#quiz\/gangyao/)
})

test('archive=1 恢复全部 5 科、Python 实操入口和资料卡快捷入口', () => {
  assert.equal(archiveMode('?archive=1'), true)
  assert.equal(archiveMode('archive=1'), true)
  assert.equal(resolveQuizCourse({ archive: true, savedCourse: 'python', catalogIds }), 'python')
  assert.equal(resolveQuizCourse({ archive: true, savedCourse: '', catalogIds }), 'python')
  assert.deepEqual(quizCoursesForView(catalog, true).map(course => course.id), catalogIds)
  const html = view({ ...initialQuiz(), course: 'python' }, true)
  for (const id of catalogIds) assert.match(html, new RegExp(`data-action="quiz-course" data-value="${id}"`))
  assert.match(html, /href="#code"/)
  assert.match(html, /编程实操/)
  const english = view({ ...initialQuiz(), course: 'english' }, true)
  assert.match(english, /href="#translation"/)
  const python = materials.find(item => item.id === 'material-python-current-programming')
  const englishMaterial = materials.find(item => item.id === 'material-english3-review-word')
  assert.match(materialCard(python, { archive: true }), /href="#code"/)
  assert.match(detailView(python, 'materials', { archive: true }), /编程实操/)
  assert.match(materialCard(englishMaterial, { archive: true }), /href="#quiz\/english\/reading"/)
})

test('结果页正确率标签样式不覆盖数字滚动内部 span', () => {
  const css = readFileSync(new URL('../styles.css', import.meta.url), 'utf8')
  assert.match(css, /\.quiz-block-score > span\s*\{[^}]*font-size:\s*15px/)
  assert.doesNotMatch(css, /\.quiz-block-score span\s*\{/)
})

test('hash 跳转保留 archive=1，直接打开已考科目深链仍可选中该科', () => {
  assert.equal(pageHref('#code', { pathname: '/', search: '?archive=1' }), '/?archive=1#code')
  assert.equal(pageHref('#materials', { pathname: '/index.html', search: '?archive=1' }), '/index.html?archive=1#materials')
  assert.equal(pageHref('#quiz', { pathname: '/', search: '' }), '/#quiz')
  assert.equal(resolveQuizCourse({ archive: false, hashCourse: 'python', savedCourse: 'gangyao', catalogIds }), 'python')
  assert.equal(resolveQuizCourse({ archive: false, hashCourse: 'english', savedCourse: 'gangyao', catalogIds }), 'english')
})
