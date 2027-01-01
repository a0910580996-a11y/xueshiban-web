import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { mathStudy, mathStudyFor, renderMathStudy } from '../math-study.js'
import { initialQuiz, quizScope, moveTo, revealOpen, hideOpen, beginRun, finishRun } from '../quiz.js'
import { quizView } from '../student-view.js'
const catalog=JSON.parse(readFileSync(new URL('../quiz-data.json',import.meta.url),'utf8'))
test('数学98题有独立结构，开放题82道均含考场规范写法，不影响其他科目',()=>{
 const math=catalog.filter(c=>['probability','analysis'].includes(c.id))
 assert.equal(Object.keys(mathStudy).length,98)
 let open=0
 for(const course of math) for(const [id,q] of Object.entries(course.questions)){
  const study=mathStudyFor(course,id)
  assert.ok(study?.idea && study.method,course.id+'/'+id)
  assert.equal(Boolean(study.writeup),q.kind==='open')
  if(q.kind==='open')open++
  const html=renderMathStudy(study)
  if(study.short){
   assert.match(html,/核心考点/)
   assert.match(html,study.short.kind==='choice'?/逐项分析/:/逐空推导/)
   assert.match(html,/quiz-hl/)
  }else{
   assert.match(html,/核心解题思路/)
   assert.match(html,/核心方法/)
   if(q.kind==='open')assert.match(html,/规范写法/)
  }
  assert.doesNotMatch(html,/\\[A-Za-z]|⟦|⟧|⟪|⟫|\$|\sstyle=/)
 }
 assert.equal(open,82)
 for(const c of catalog.filter(c=>!math.includes(c))) for(const id of Object.keys(c.questions))assert.equal(mathStudyFor(c,id),null)
})
test('容斥三小题依照题序分段，最后答案有方框，并不把 ABC 的补误当都没买',()=>{
 const html=renderMathStudy(mathStudy['probability/add-1'])
 assert.ok(html.indexOf('（1）')<html.indexOf('（2）') && html.indexOf('（2）')<html.indexOf('（3）'))
 for(const value of ['0.28','0.83','0.72'])assert.ok(html.includes('math-study-result"><span class="math">'+value))
 assert.match(html,/三个补事件的交/)
})
test('明确纠正相互矛盾的参考答案、单选题歧义有标识',()=>{
 assert.match(mathStudy['probability/ci-1'].answer,/4\.804/)
 assert.match(mathStudy['probability/calc-13'].answer,/0\.999987/)
 assert.match(mathStudy['probability/func-2'].answer,/=1/)
 assert.match(mathStudy['probability/choice-15'].pitfall,/B 和 C/)
})
test('实际顺序练习可展开收起新解析，不改变练习状态',()=>{
 const st={...initialQuiz(),course:'probability',file:'must'}
 let scope=quizScope(catalog,st)
 assert.notEqual(scope.order.indexOf('add-1'),-1)
 moveTo(st,scope,scope.order.indexOf('add-1'))
 scope=quizScope(catalog,st)
 assert.doesNotMatch(quizView(catalog,scope,false),/math-study-paper/)
 revealOpen(st,scope)
 assert.match(quizView(catalog,quizScope(catalog,st),false),/math-study-paper/)
 hideOpen(st,quizScope(catalog,st))
 assert.equal(quizScope(catalog,st).session.answers['add-1'],'revealed')
 assert.doesNotMatch(quizView(catalog,quizScope(catalog,st),false),/math-study-paper/)
})
test('模拟考试交卷后显示结构化解析，交卷前不泄漏',()=>{
 const st={...initialQuiz(),course:'probability',file:'must'}
 st.run=beginRun(quizScope(catalog,st),'exam',120)
 assert.doesNotMatch(quizView(catalog,quizScope(catalog,st),false),/math-study-paper/)
 finishRun(st,quizScope(catalog,st))
 assert.match(quizView(catalog,quizScope(catalog,st),false),/math-study-paper/)
})

test('49道选填独立结构：16道逐项按ABCD、33道逐空推导，考点在推导之前，记忆点最后',()=>{
 let choices=0,fills=0
 for(const [key,study] of Object.entries(mathStudy)){
  if(!study.short)continue
  const short=study.short
  const html=renderMathStudy(study)
  assert.ok(short.point.length>8 && short.memory.length>8,key)
  const pointIndex=html.indexOf('核心考点')
  const reasonIndex=html.indexOf(short.kind==='choice'?'逐项分析':'逐空推导')
  assert.ok(pointIndex>=0 && reasonIndex>pointIndex && html.indexOf('记忆要点与易错点')>reasonIndex,key)
  if(short.kind==='choice'){
   choices++
   assert.deepEqual(short.options.map(o=>o.letter),['A','B','C','D'],key)
   assert.equal(short.options.filter(o=>o.status==='right').length,1,key)
   assert.ok(short.options.every(o=>o.lines.join('').length>5),key)
   assert.equal((html.match(/class="math-option-explanation /g)||[]).length,4,key)
  }else{fills++;assert.ok(study.writeup.length>=1,key)}
 }
 assert.equal(choices,16)
 assert.equal(fills,33)
})
test('互斥独立题使用有效骰子反例，正选项附独立性推导；有歧义选项不被解析误判',()=>{
 const s=mathStudy['probability/choice-4'].short
 assert.match(s.options[0].lines[0],/掷出3/)
 assert.match(s.options[1].lines[0],/公共点3、4/)
 assert.equal(s.options[3].lines.length,5)
 assert.equal(mathStudy['probability/choice-15'].short.options[1].status,'ambiguous')
})
