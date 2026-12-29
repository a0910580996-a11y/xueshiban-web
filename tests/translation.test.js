import test from 'node:test'
import assert from 'node:assert/strict'
import { TRANSLATION_QUESTIONS, translationView, validTranslation, startTranslation, expireTranslation, wordCount } from '../translation.js'
import { quizView } from '../student-view.js'
import { initialQuiz, quizScope } from '../quiz.js'
import { readFileSync } from 'node:fs'

test('翻译题库只收录老师指定的两篇；随机考试抽取一篇且不提前展示英文参考译文', () => {
  assert.deepEqual(TRANSLATION_QUESTIONS.map(q => q.title), ['二十四节气', '中国剪纸'])
  for (const random of [() => 0, () => .99]) {
    const run = startTranslation('random', 30, 1000, random)
    const item = TRANSLATION_QUESTIONS.find(q => q.id === run.id)
    assert.equal(run.deadline, 1801000)
    const page = translationView(run)
    assert.ok(page.includes(item.chinese))
    assert.ok(page.includes('id="translation-answer"'))
    assert.ok(!page.includes(item.english))
    assert.ok(!page.includes('class="quiz-reason translation-reference"'))
    assert.ok(!page.includes('老师原始翻译资料'))
  }
  assert.equal(startTranslation('paper', 5, 0, () => 0).id, 'paper')
})
test('保留草稿且到时交卷，交卷后才显示对应的原参考译文，允许不同表达', () => {
  const run = startTranslation('paper', 2, 1000)
  run.answer = "Chinese paper-cutting is a folk art.\n<script>"
  const restored = validTranslation(JSON.parse(JSON.stringify(run)))
  assert.deepEqual(restored, run)
  assert.equal(expireTranslation(restored, 120999), false)
  assert.equal(expireTranslation(restored, 121000), true)
  const page = translationView(restored)
  assert.ok(page.includes(TRANSLATION_QUESTIONS[1].english))
  assert.ok(!page.includes(TRANSLATION_QUESTIONS[0].english))
  assert.match(page, /&lt;script&gt;/)
  assert.doesNotMatch(page, /<script>/)
  assert.doesNotMatch(page, /<textarea/)
  assert.match(page, /不按与参考译文逐字一致来判分/)
  assert.equal(wordCount('China’s 2,000-year history'), 3)
  assert.equal(validTranslation({id:'other',answer:'',deadline:1}), null)
})
test('英语客观题入口提供独立翻译模拟，不更改原选择题进度和总数', () => {
  const catalog = JSON.parse(readFileSync(new URL('../quiz-data.json', import.meta.url), 'utf8'))
  const state = {...initialQuiz(),course:'english'}
  const scope=quizScope(catalog,state)
  assert.equal(scope.order.length,129)
  assert.match(quizView(catalog,scope,false), /href="#translation"/)
})
