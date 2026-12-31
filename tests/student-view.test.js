import test from 'node:test'
import assert from 'node:assert/strict'
import { studentView, materialCard, detailView } from '../student-view.js'
const record={id:'m',title:'<资料>',subject:'数学分析三',category:'review',status:'published',targetClasses:['all'],attachments:[{name:'test.pdf',url:'files/test.pdf',size:1048576}]}
const state={classId:'all',query:'',filter:'all',subject:'all',sort:'deadline-asc',format:'all',limit:24,archive:true}
test('资料分批展示而不丢失总数，空课程保留清楚的空状态',()=>{
  const data={materials:Array.from({length:30},(_,i)=>({...record,id:'m'+i})),homeworks:[],notices:[]}
  const html=studentView(data,state,'materials')
  assert.equal((html.match(/class="row file-row"/g)||[]).length,24)
  assert.ok(html.includes('还有 6 条'))
  assert.ok(html.includes('大学语文'))
  const empty=studentView(data,{...state,subject:'大学语文'},'materials')
  assert.ok(empty.includes('大学语文还没有资料'))
  assert.match(empty,/data-action="subject" data-value="all"/)
  const noMatch=studentView(data,{...state,query:'不存在的关键词'},'materials')
  assert.ok(noMatch.includes('没有找到匹配的内容'))
  assert.match(noMatch,/data-action="reset"/)
})
test('资料库可筛本学期和往年，未标记资料仍在全部里，课程用途格式筛选还在',()=>{
  const past={...record,id:'past',title:'习概练习题',subject:'习近平新时代中国特色社会主义思想概论',category:'paper',period:'past',description:'往年资料，含往年选择题。'}
  const plain={...record,id:'plain',attachments:[{name:'notes.docx',url:'files/notes.docx',size:20}]}
  const data={materials:[past,plain],homeworks:[],notices:[]}
  const all=studentView(data,state,'materials')
  assert.match(all,/data-action="period" data-value="all"/)
  assert.match(all,/data-action="period" data-value="current"/)
  assert.match(all,/data-action="period" data-value="past"/)
  assert.match(all,/class="period-filter"/)
  assert.match(all,/data-action="subject" data-value="数学分析三"/)
  assert.match(all,/data-action="filter" data-value="review"/)
  assert.match(all,/data-action="filter" data-value="paper"/)
  assert.match(all,/data-action="format"/)
  assert.match(all,/data-id="past"/)
  assert.match(all,/data-id="plain"/)
  assert.match(all,/data-period="past">往年</)
  assert.doesNotMatch(materialCard(plain),/data-period=/)
  const onlyPast=studentView(data,{...state,period:'past'},'materials')
  assert.match(onlyPast,/data-id="past"/)
  assert.doesNotMatch(onlyPast,/data-id="plain"/)
  assert.match(onlyPast,/aria-pressed="true">往年/)
  assert.match(onlyPast,/data-action="reset"/)
  const onlyCurrent=studentView(data,{...state,period:'current'},'materials')
  assert.match(onlyCurrent,/没有找到匹配的内容/)
  assert.doesNotMatch(onlyCurrent,/data-id="past"/)
  assert.doesNotMatch(onlyCurrent,/data-id="plain"/)
  const detail=detailView(past,'materials',{},new Date('2026-12-13T08:00:00Z'))
  assert.match(detail,/data-period="past">往年</)
  assert.match(detail,/<dt>学期<\/dt><dd>往年<\/dd>/)
  assert.match(detail,/往年资料，含往年选择题。/)
  assert.doesNotMatch(detailView(plain,'materials'),/<dt>学期<\/dt>/)
  assert.doesNotMatch(studentView({homeworks:[],notices:[],materials:[]},state,'homeworks'),/data-action="period"/)
  assert.doesNotMatch(all,/\sstyle=/)
})
test('资料标题转义，大小、所属课程与版本数量可见',()=>{
  const html=materialCard(record)
  assert.ok(html.includes('&lt;资料&gt;'))
  assert.ok(html.includes('1.0 MB'))
  assert.ok(html.includes('数学分析三'))
  assert.ok(materialCard({...record,attachments:[...record.attachments,{name:'test.docx',url:'files/test.docx',size:1}]}).includes('2 个版本'))
})
