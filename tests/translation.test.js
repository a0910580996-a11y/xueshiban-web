import test from 'node:test'
import assert from 'node:assert/strict'
import { TRANSLATION_QUESTIONS, translationView, validTranslation, startTranslation, expireTranslation, wordCount, translationPairs, validTranslationStudy, studyMove, translationStudyView, studyQuestion } from '../translation.js'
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
  assert.match(quizView(catalog,scope,false,false,'',{ archive: true }), /href="#translation"/)
})

test('三种模式独立：顺序练习先隐藏答案、背题显示逐句意群、模拟不泄露答案', () => {
  const study = validTranslationStudy(null)
  const run = startTranslation('paper',30)
  let page = translationStudyView(study,run)
  for(const name of ['顺序练习','背题模式','模拟考试']) assert.ok(page.includes(name))
  assert.match(page,/提交并查看译文/)
  assert.doesNotMatch(page,/The 24 Solar Terms is/)
  study.drafts.solar.answer = 'My own draft.'
  studyMove(study,1)
  assert.equal(studyQuestion(study).id,'paper')
  studyMove(study,-1)
  page = translationStudyView(study,run)
  assert.match(page,/My own draft/)
  study.drafts.solar.finished = true
  page = translationStudyView(study,run)
  assert.match(page,/逐句中英对照/)
  assert.match(page,/The 24 Solar Terms is/)
  study.mode='memorize'
  page = translationStudyView(study,run)
  assert.match(page,/英文意群逐段记忆/)
  assert.doesNotMatch(page,/<textarea/)
  studyMove(study,1)
  assert.equal(study.memorizeIndex,1)
  assert.equal(study.practiceIndex,0)
  assert.equal(validTranslationStudy(JSON.parse(JSON.stringify(study))).drafts.solar.answer,'My own draft.')
  study.mode='exam'
  page=translationStudyView(study,run)
  assert.doesNotMatch(page,/Chinese paper-cutting is a widely spread/)
  assert.match(page,/交卷并查看译文/)
})
test('逐句及意群原文逐字重组，节气末句对应两个英文句子，八组都保留完整参考译文', () => {
  for(const q of TRANSLATION_QUESTIONS) {
    const pairs=translationPairs(q)
    assert.equal(pairs.length,4)
    assert.equal(pairs.map(p=>p.chinese).join(''),q.chinese)
    assert.equal(pairs.map(p=>p.english).join(' '),q.english)
    for(const p of pairs) {
      assert.equal(p.chunks.map(c=>c[0]).join(' '),p.english)
      assert.ok(p.chunks.every(c=>c[1].length>0))
    }
  }
  assert.match(translationPairs(TRANSLATION_QUESTIONS[0])[3].english,/widely used\. It has also/)
})
