import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { initialQuiz, quizScope, isFill, rateFill, revealOpen, hideOpen, summarize, wrongInBlock, blockRetryIds, beginBlockRetry, resetPractice, moveTo, beginRun, finishRun, retryIds, quizItem } from '../quiz.js'
import { quizView } from '../student-view.js'
const catalog=JSON.parse(readFileSync(new URL('../quiz-data.json',import.meta.url),'utf8'))
const scope=s=>quizScope(catalog,s)
const setup=(course='probability')=>{
  const c=catalog.find(c=>c.id===course)
  const s={...initialQuiz(),course,file:c.files[0].id,qtype:'填空'}
  return s
}
const html=s=>quizView(catalog,scope(s),false,false,'',{archive:true})
test('所有数学填空均适用整题自评，不影响选择或其他大题',()=>{
  const fills=catalog.flatMap(c=>Object.keys(c.questions).filter(id=>isFill(quizItem(c,id))))
  assert.equal(fills.length,42)
  const state=setup()
  const sc=scope(state)
  assert.ok(isFill(quizItem(sc.course,sc.id)))
  assert.doesNotMatch(html(state),/data-action="quiz-fill-rate"/)
  assert.equal(rateFill(state,sc,'mastered'),false)
  revealOpen(state,sc)
  assert.equal((html(state).match(/data-action="quiz-fill-rate"/g)||[]).length,2)
  assert.match(html(state),/全部空填对选正确，有一空错或漏填选错误/)
  assert.equal(summarize(scope(state)).correct,0)
  assert.equal(summarize(scope(state)).answered,1)
  assert.equal(rateFill(state,scope(state),'missed'),true)
  assert.deepEqual(wrongInBlock(scope(state)),[sc.id])
  assert.equal(state.mistakes.probability[sc.id],true)
  assert.deepEqual(blockRetryIds(scope(state)),[sc.id])
  assert.equal(summarize(scope(state)).missed.length,1)
  assert.match(html(state),/data-rating="missed" aria-pressed="true"/)
  assert.equal(rateFill(state,scope(state),'mastered'),true)
  assert.equal(summarize(scope(state)).correct,1)
  assert.deepEqual(wrongInBlock(scope(state)),[])
  assert.equal(state.mistakes.probability[sc.id],true,'错题本只可手动移除')
  hideOpen(state,scope(state))
  assert.equal(rateFill(state,scope(state),'missed'),false)
  assert.equal(scope(state).session.answers[sc.id],'fill-right')
})
test('多空填空与旧已看记录：不伪造正确，刷新保存，重练仅重置本组',()=>{
  const s=setup('analysis'), sc=scope(s)
  moveTo(s,sc,sc.order.indexOf('lim-3'))
  revealOpen(s,scope(s))
  assert.equal(scope(s).session.answers['lim-3'],'revealed')
  assert.equal(summarize(scope(s)).correct,0)
  rateFill(s,scope(s),'missed')
  const resumed=JSON.parse(JSON.stringify(s))
  assert.equal(scope(resumed).session.answers['lim-3'],'fill-wrong')
  assert.match(html(resumed),/data-rating="missed" aria-pressed="true"/)
  resetPractice(resumed,scope(resumed))
  assert.equal(scope(resumed).session.answers['lim-3'],undefined)
  assert.equal(resumed.mistakes.analysis['lim-3'],true)
})
test('背题自评独立于顺序练习，错误可入错题本；模拟考试保持原分数控件',()=>{
  const s=setup();const id=scope(s).id
  revealOpen(s,scope(s))
  s.memorize=true
  rateFill(s,scope(s),'missed')
  assert.equal(scope(s).memorizeFill[id],'fill-wrong')
  s.memorize=false
  assert.equal(scope(s).session.answers[id],'revealed')
  s.run=beginRun(scope(s),'exam',120)
  assert.doesNotMatch(html(s),/data-action="quiz-fill-rate"/)
  finishRun(s,scope(s))
  assert.doesNotMatch(html(s),/data-action="quiz-fill-rate"/)
  assert.match(html(s),/本题自评/)
})
test('错题重练可重新判断并查看结果而非跳过最后一题',()=>{
  const s=setup(), sc=scope(s)
  revealOpen(s,sc)
  rateFill(s,scope(s),'missed')
  s.run=beginBlockRetry(scope(s))
  revealOpen(s,scope(s))
  rateFill(s,scope(s),'mastered')
  assert.match(html(s),/data-action="quiz-finish">查看结果/)
  finishRun(s,scope(s))
  assert.equal(summarize(scope(s)).correct,1)
  assert.deepEqual(retryIds(scope(s)),[])
})
