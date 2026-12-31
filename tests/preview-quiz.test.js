import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { previewMode, quizCoursesForView, resolveQuizCourse, isPreviewQuizCourse } from '../archive.js'
import { initialQuiz, quizScope, revealOpen, outlineIds, isOpen, allQuestions } from '../quiz.js'
import { quizView, formatAnnotated } from '../student-view.js'
import { formatRich } from '../math.js'

const published = JSON.parse(readFileSync(new URL('../quiz-data.json', import.meta.url), 'utf8'))
const preview = JSON.parse(readFileSync(new URL('../quiz-preview.json', import.meta.url), 'utf8'))
const catalog = published.concat(preview)

test('预览参数才打开概率论与数学分析，默认公开科目列表不含这两科', () => {
  assert.equal(previewMode(''), false)
  assert.equal(previewMode('?preview=scope'), true)
  assert.equal(previewMode('preview=scope'), true)
  assert.deepEqual(published.map(course => course.id), ['python', 'psychology', 'xigai', 'gangyao', 'english'])
  assert.deepEqual(preview.map(course => course.id), ['probability', 'analysis'])
  assert.deepEqual(quizCoursesForView(catalog, false, false).map(course => course.id), ['gangyao'])
  assert.deepEqual(quizCoursesForView(catalog, true, false).map(course => course.id), published.map(course => course.id))
  assert.deepEqual(quizCoursesForView(catalog, false, true).map(course => course.id), ['gangyao', 'probability', 'analysis'])
  assert.equal(resolveQuizCourse({ preview: false, hashCourse: 'probability', catalogIds: catalog.map(course => course.id) }), 'gangyao')
  assert.equal(resolveQuizCourse({ preview: true, hashCourse: 'analysis', catalogIds: catalog.map(course => course.id) }), 'analysis')
  assert.equal(isPreviewQuizCourse('probability'), true)
})

test('预览题库按章节和题型划分，答案与解析完整，且不含明确不考的主题', () => {
  const banned = /卷积|增补变量|含参积分|柯西公式|隐函数组|高阶偏导|二阶偏导/
  for (const course of preview) {
    assert.equal(course.openPractice, true)
    const refs = course.files.flatMap(file => file.ids)
    assert.deepEqual(new Set(refs), new Set(Object.keys(course.questions)))
    for (const file of course.files) {
      const outline = course.outlines[file.id]
      assert.ok(outline?.length, file.id)
      const outlined = outline.flatMap(group => group.types.flatMap(type => type.ids))
      assert.deepEqual(outlined, file.ids)
      for (const group of outline) {
        assert.ok(group.title)
        assert.ok(group.types.length)
        for (const type of group.types) assert.ok(type.ids.length, type.id)
      }
    }
    for (const id of allQuestions(course)) {
      const item = course.questions[id]
      assert.doesNotMatch([item.stem, item.answer, item.why, item.tip, item.topic].join('\n'), banned, id)
      assert.doesNotMatch([item.stem, item.why, item.tip].join('\n'), /内测|进度保存在|R-013/)
      assert.ok(item.ref.includes('本学期'), id)
      assert.ok(item.why.split('\n').length >= 2, id)
      if (isOpen(item)) assert.equal(item.kind, 'open')
      else {
        assert.equal(item.options.length, 4, id)
        assert.match(item.answer, /^[A-D]$/)
      }
    }
  }
  const probability = preview.find(course => course.id === 'probability')
  assert.ok(probability.files.some(file => file.id === 'pending'))
  assert.ok(probability.outlines.pending[0].title.includes('待确认'))
  assert.equal(probability.files.find(file => file.id === 'must').ids.some(id => id.startsWith('pend-')), false)
  const analysis = preview.find(course => course.id === 'analysis')
  assert.equal(Object.keys(analysis.questions).length, 30)
})

test('预览练习可按章节筛选，查看解析后记入进度，公式能渲染', () => {
  const state = { ...initialQuiz(), course: 'probability', file: 'must' }
  const all = quizScope(catalog, state)
  assert.equal(all.selected.length, 32)
  state.chapter = 'joint'
  assert.deepEqual(quizScope(catalog, state).selected, ['joint-1', 'joint-2', 'joint-3'])
  state.chapter = 'joint-calc'
  assert.equal(quizScope(catalog, state).selected.length, 3)
  const scope = quizScope(catalog, state)
  revealOpen(state, scope)
  assert.equal(quizScope(catalog, state).session.answers['joint-1'], 'revealed')
  const html = quizView(catalog, quizScope(catalog, { ...state, chapter: 'joint' }), false, false, '', { preview: true })
  assert.match(html, /data-action="quiz-course" data-value="probability"/)
  assert.match(html, /data-action="quiz-course" data-value="analysis"/)
  assert.match(html, /二维随机变量/)
  assert.match(html, /查看解析|参考答案/)
  assert.match(html, /class="math"/)
  assert.doesNotMatch(html, /模拟考试/)
  assert.doesNotMatch(html, /\sstyle=/)
  const closed = quizView(published, quizScope(published, { ...initialQuiz(), course: 'gangyao' }), false)
  assert.doesNotMatch(closed, /data-value="probability"|data-value="analysis"/)
  assert.match(formatRich('求 $x^2$'), /math-sup/)
  assert.match(formatRich('$\\bar{X}$'), /math-bar/)
  assert.match(formatRich('$\\hat{\\theta}$'), /math-hat/)
  assert.match(formatRich('$\\nabla F$'), /∇/)
  assert.match(formatRich('$\\mathbf n$'), /math-bold/)
  assert.match(formatRich('$\\bigl(1\\bigr)$'), /\(1\)/)
  assert.match(formatRich('$\\binom{10}{2}$'), /math-binom/)
  assert.match(formatRich('$5\\%$'), /5%/)
  assert.doesNotMatch(formatRich('$5\\%$'), /%%/)
  assert.match(formatRich('确认 ⟦$1+2=3$⟧。'), /quiz-hl[\s\S]*math/)
  assert.match(formatAnnotated('⟦重点⟧'), /quiz-hl/)
  const leftover = /(?:^|[^A-Za-z])(bar|hat|nabla|mathbf|mathrm|binom|bigl|bigr|Omega|Phi)(?:[^A-Za-z]|$)/
  for (const course of preview) {
    for (const item of Object.values(course.questions)) {
      for (const field of [item.stem, item.answer, item.why, item.tip]) {
        const plain = formatRich(field).replace(/<[^>]+>/g, '')
        assert.doesNotMatch(plain, leftover, item.ref)
      }
    }
  }
  assert.deepEqual(outlineIds(preview[0], 'pending-early', preview[0].files[1]), ['pend-1', 'pend-2', 'pend-3', 'pend-4'])
})
