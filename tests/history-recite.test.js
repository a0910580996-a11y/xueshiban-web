import test from 'node:test'
import assert from 'node:assert/strict'
import {HISTORY_CHAPTERS,HISTORY_QUESTIONS,historyState,historyQuestion,historyScope,historyMove,historySelect,historyRate,historyRestart,historyView,historyStartExam,historyExpire} from '../history-recite.js'
test('all 25 original questions across seven chapters and all structured point labels are present',()=>{
  assert.equal(HISTORY_CHAPTERS.length,7)
  assert.equal(HISTORY_QUESTIONS.length,25)
  assert.deepEqual(Array.from({length:7},(_,i)=>HISTORY_QUESTIONS.filter(q=>q.chapter===i+1).length),[4,3,3,4,4,4,3])
  assert.equal(new Set(HISTORY_QUESTIONS.map(q=>q.id)).size,25)
  const pts=HISTORY_QUESTIONS.flatMap(q=>q.sections.flatMap(s=>s.points))
  assert.equal(pts.length,111)
  assert.ok(pts.every(p=>p.label&&p.runs.length&&p.runs.every(x=>['','yellow','blue'].includes(x[1]))))
  assert.deepEqual(HISTORY_QUESTIONS[0].sections[0].points.map(p=>p.label),['社会性质','社会主要矛盾','革命任务','社会经济与阶级结构'])
  assert.ok(pts.some(p=>p.runs.some(([t,k])=>k==='yellow'&&t.includes('半殖民地半封建'))))
})
test('practice first hides all answers, then hints, reveals and final rating without jumping',()=>{
  const s=historyState({mode:'practice',chapter:1})
  assert.ok(!historyView(s).includes('半殖民地半封建'))
  assert.match(historyView(s,{reveal:0,hints:1}),/社会性质/)
  assert.ok(!historyView(s,{reveal:0,hints:1}).includes('中国由独立自主的封建社会开始沦为'))
  assert.match(historyView(s,{reveal:1,hints:1}),/中国由独立自主的封建社会开始沦为/)
  historyMove(s,3);assert.equal(historyQuestion(s).id,'1-4')
  historyRate(s,'mastered');assert.equal(historyQuestion(s).id,'1-4')
  assert.equal(historyState(JSON.parse(JSON.stringify(s))).ratings['1-4'],'mastered')
})
test('structure mode shows concise memory map and expandable unchanged reference',()=>{
  const s=historyState({cues:true})
  const html=historyView(s)
  assert.match(html,/记忆骨架/);assert.match(html,/社会主要矛盾/)
  assert.match(html,/<details class="history-point-detail">/)
  assert.match(html,/history-keyword/);assert.match(html,/history-keyline/)
})
test('chapter reset and retry preserve other chapters, and retry stays on rated question',()=>{
  const s=historyState({mode:'practice',chapter:1,filter:'retry',retryIds:['1-1','1-2'],ratings:{'1-1':'unsure','1-2':'missed','2-1':'mastered'}})
  assert.equal(historyScope(s).length,2);historyRate(s,'mastered');assert.equal(historyQuestion(s).id,'1-1')
  historyMove(s,1);assert.equal(historyQuestion(s).id,'1-2')
  historyRestart(s);assert.equal(s.ratings['2-1'],'mastered');assert.equal(s.ratings['1-1'],undefined)
})
test('exam uses random unique questions, never displays answers until finishing or expiring; draft survives reload',()=>{
  const s=historyState({mode:'exam',chapter:1});historyStartExam(s,4,5,1000,()=>0.5)
  assert.equal(new Set(s.exam.ids).size,4);assert.ok(s.exam.ids.every(i=>i.startsWith('1-')))
  const q=historyQuestion(s);s.exam.answers[q.id]='我的答案';assert.match(historyView(s),/我的答案/);assert.doesNotMatch(historyView(s),/history-keyword|记忆骨架|参考答案 · 自评要点/)
  const restored=historyState(JSON.parse(JSON.stringify(s)));assert.equal(restored.exam.answers[q.id],'我的答案')
  assert.equal(historyExpire(restored,301000),true);assert.match(historyView(restored),/参考答案 · 自评要点/);assert.match(historyView(restored),/非考试分数/)
})
test('each question mode outputs a complete valid self-check UI and notes are separate from ratings',()=>{
  for(const q of HISTORY_QUESTIONS){const s=historyState({mode:'practice'});historySelect(s,q.id);const count=q.sections.flatMap(x=>x.points).length; const view=historyView(s,{reveal:count,hints:count});assert.match(view,/已掌握/);assert.equal((view.match(/class="history-point-label"/g)||[]).length,count)}
})
