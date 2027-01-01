import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {initialQuiz,quizScope,questionType,quizItem,moveTo,answerQuestion,resetPractice,blockIsPart,markMistake,blockKey} from '../quiz.js'
import {quizView} from '../student-view.js'
import {historyView,historyState} from '../history-recite.js'
const catalog=JSON.parse(readFileSync(new URL('../quiz-data.json',import.meta.url),'utf8'))
const scope=s=>quizScope(catalog,s)
const view=s=>quizView(catalog,scope(s),false)
test('默认只显示简洁筛选摘要，完整目录仅位于闭合临时菜单，章节与题型均可选',()=>{
 const s={...initialQuiz(),course:'gangyao'}
 const html=view(s)
 assert.match(html,/class="study-filter" data-study-filter><summary/)
 assert.match(html,/class="study-filter-popover"/)
 assert.match(html,/按章节分类/);assert.match(html,/按题型分类/)
 assert.doesNotMatch(html,/id="study-sidebar"|class="quiz-type-filter"/)
 for(const t of ['选择','多选','判断'])assert.match(html,new RegExp('data-action="quiz-qtype" data-value="'+t+'"'))
 assert.match(html,/295 题/);assert.match(html,/135 题/);assert.match(html,/70 题/)
 assert.match(html,/清除全部筛选/)
 const recite=historyView(historyState(null))
 assert.match(recite,/class="study-filter" data-study-filter>/)
 assert.doesNotMatch(recite,/id="study-sidebar"/)
})
test('历史章节与题型交叉筛选，切换和重练保持其他题型答案、错题',()=>{
 const s={...initialQuiz(),course:'gangyao',chapter:'2'}
 const all=scope(s);assert.equal(all.selected.length,55)
 const one=all.selected.find(id=>questionType(quizItem(all.course,id))==='选择')
 const multi=all.selected.find(id=>questionType(quizItem(all.course,id))==='多选')
 const record=s.practice[all.key];record.answers[one]='A';record.answers[multi]='AB'
 markMistake(s,all.course,one)
 s.qtype='多选'
 const filtered=scope(s);assert.equal(filtered.selected.length,12)
 assert.ok(filtered.selected.every(id=>questionType(quizItem(filtered.course,id))==='多选'))
 assert.ok(blockIsPart(filtered));assert.notEqual(blockKey(filtered),blockKey(all))
 resetPractice(s,filtered);assert.equal(record.answers[one],'A');assert.equal(record.answers[multi],undefined)
 assert.equal(s.mistakes.gangyao[all.course.questions[one].duplicateOf||one],true)
 s.qtype='';s.chapter='';assert.equal(scope(s).selected.length,500)
})
test('全章节按题型筛选，不会把同文件其他题型清空；数学二级考点仍可用',()=>{
 const s={...initialQuiz(),course:'probability',file:'must',qtype:'填空'}
 const fills=scope(s);assert.equal(fills.selected.length,36)
 const other=fills.ids.find(id=>questionType(quizItem(fills.course,id))!=='填空')
 s.practice[fills.key].answers[other]='A';s.practice[fills.key].answers[fills.id]='revealed'
 resetPractice(s,fills);assert.equal(s.practice[fills.key].answers[other],'A')
 assert.equal(s.practice[fills.key].answers[fills.id],undefined)
 s.chapter='ch23-joint';assert.deepEqual(scope(s).selected,['fill-11'])
 s.qtype='';assert.equal(scope(s).selected.length,4)
 const html=view(s);assert.match(html,/study-filter-subgroup/);assert.match(html,/联合分布/)
})
