import test from 'node:test'
import assert from 'node:assert/strict'
import {HISTORY_CHAPTERS,HISTORY_QUESTIONS,historyState,historyQuestion,historyScope,historyMove,historySelect,historyRate,historyAnswerVisible,historyRetryIds,historySetFilter,historyRatingCount,historyRestart,historyView,historyStartExam,historyExpire} from '../history-recite.js'
test('all 25 original questions across seven chapters and all structured point labels are present',()=>{
  assert.equal(HISTORY_CHAPTERS.length,7)
  assert.equal(HISTORY_QUESTIONS.length,25)
  assert.deepEqual(Array.from({length:7},(_,i)=>HISTORY_QUESTIONS.filter(q=>q.chapter===i+1).length),[4,3,3,4,4,4,3])
  assert.equal(new Set(HISTORY_QUESTIONS.map(q=>q.id)).size,25)
  const pts=HISTORY_QUESTIONS.flatMap(q=>q.sections.flatMap(s=>s.points))
  assert.equal(pts.length,111)
  assert.ok(pts.every(p=>p.label&&p.runs.length&&p.runs.every(x=>['','yellow','blue'].includes(x[1]))))
  assert.deepEqual(HISTORY_QUESTIONS[0].sections[0].points.map(p=>p.label),['社会性质','社会主要矛盾','革命任务','自然经济与阶级变化'])
  assert.ok(pts.some(p=>p.runs.some(([t,k])=>k==='yellow'&&t.includes('半殖民地半封建'))))
})
test('practice hides all answers initially and toggles the whole reference without auto-jumping',()=>{
  const s=historyState({mode:'practice',chapter:1})
  const initial=historyView(s)
  assert.ok(!initial.includes('半殖民地半封建'))
  assert.match(initial,/展开答案/)
  const opened=historyView(s,{expanded:true})
  assert.match(opened,/中国由独立自主的封建社会开始沦为/)
  assert.match(opened,/收起答案/)
  assert.equal((opened.match(/class="history-full"/g)||[]).length,4)
  assert.doesNotMatch(opened,/提示下一点|逐点揭晓|记忆骨架|展开完整表述/)
  assert.doesNotMatch(historyView(s,{expanded:false}),/class="history-full"/)
  historyMove(s,3);assert.equal(historyQuestion(s).id,'1-4')
  historyRate(s,'mastered');assert.equal(historyQuestion(s).id,'1-4')
  assert.equal(historyState(JSON.parse(JSON.stringify(s))).ratings['1-4'],'mastered')
})
test('memorize shows all highlighted original reference text by default, one entire answer toggle, no memory map',()=>{
  const s=historyState({cues:true})
  const html=historyView(s)
  assert.doesNotMatch(html,/记忆骨架|只看关键词|展开完整表述|history-point-label/)
  assert.match(html,/社会主要矛盾/);assert.match(html,/收起答案/)
  assert.match(html,/history-keyword/);assert.doesNotMatch(html,/history-keyline|蓝色底线/)
  const closed=historyView(s,{expanded:false})
  assert.match(closed,/展开答案/);assert.doesNotMatch(closed,/history-full|半殖民地半封建/)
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
  for(const q of HISTORY_QUESTIONS){const s=historyState({mode:'practice'});historySelect(s,q.id);const count=q.sections.flatMap(x=>x.points).length; const view=historyView(s,{expanded:true});assert.match(view,/已掌握/);assert.equal((view.match(/class="history-full"/g)||[]).length,count)}
})
test('question number tiles are square, centered, and use theme-aware rating gradients',async()=>{
  const {readFile}=await import('node:fs/promises')
  const css=await readFile(new URL('../styles.css',import.meta.url),'utf8')
  const rules=css.match(/\.history-dot\s*\{([^}]+)\}/)[1]
  assert.match(rules,/display: grid; place-items: center; text-align: center; padding: 0/)
  assert.match(rules,/width: 44px; height: 44px/)
  assert.match(css,/:root\[data-palette="classic"\] \.history-dot\[aria-pressed=true\]/)
  assert.match(css,/linear-gradient\(145deg,var\(--dot-start\),var\(--dot-end\)\)/)
  const html=historyView(historyState(null))
  assert.equal((html.match(/class="history-dot"/g)||[]).length,25)
  assert.doesNotMatch(html,/class="history-dot" data-tone=/)
})

test('first question omits the requested extra sentence, retaining the two main contradictions',()=>{
 const q=HISTORY_QUESTIONS[0].sections[0].points[1].runs.map(x=>x[0]).join('')
 assert.doesNotMatch(q,/取代了原先地主与农民/)
 assert.match(q,/帝国主义和中华民族的矛盾（最主要矛盾）、封建主义和人民大众的矛盾。$/)
})

test('全部25题逐点具备原句中的结构性黄色标记，首题前三个维度及第四点核心关键词完整',()=>{
 let count=0
 for(const q of HISTORY_QUESTIONS)for(const section of q.sections)for(const point of section.points){
   assert.ok(point.structureKeywords?.length,q.id)
   const chars=point.runs.flatMap(([text,color])=>[...text].map(c=>({c,color})))
   const full=chars.map(x=>x.c).join('')
   for(const keyword of point.structureKeywords){
     const i=full.indexOf(keyword);assert.ok(i>=0,q.id+' '+keyword)
     assert.ok(chars.slice([...full.slice(0,i)].length,[...full.slice(0,i+keyword.length)].length).every(c=>c.color==='yellow'),q.id+' '+keyword)
   }
   count++
 }
 assert.equal(count,111)
 const s=historyState(null)
 const html=historyView(s)
 for(const term of ['社会性质','社会主要矛盾','革命任务','自然经济逐步解体','无产阶级','资产阶级'])assert.match(html,new RegExp('<mark class="history-keyword">'+term+'</mark>'))
 assert.doesNotMatch(html,/记忆骨架|history-keyline|社会经济与阶级结构开始变动/)
})

test('默认背题和顺序练习共用三级自评，隐藏答案及模拟考不显示评级',()=>{
 const s=historyState(null)
 assert.equal(s.mode,'memorize')
 assert.equal(historyAnswerVisible(s),true)
 let html=historyView(s)
 assert.match(html,/aria-label="熟悉度自评"/)
 assert.deepEqual([...html.matchAll(/data-action="history-rate" data-value="([^"]+)"/g)].map(m=>m[1]),['missed','unsure','mastered'])
 for(const v of ['missed','unsure','mastered']){
   assert.equal(historyRate(s,v),true)
   assert.equal(historyQuestion(s).id,'1-1')
   assert.match(historyView(s),new RegExp('data-rating="'+v+'" aria-pressed="true"'))
 }
 assert.doesNotMatch(historyView(s,{expanded:false}),/data-action="history-rate"/)
 assert.equal(historyAnswerVisible(s,{expanded:false}),false)
 s.mode='practice'
 assert.equal(historyAnswerVisible(s),false)
 assert.doesNotMatch(historyView(s),/data-action="history-rate"/)
 assert.match(historyView(s,{expanded:true}),/data-action="history-rate"/)
 assert.equal(s.ratings['1-1'],'mastered')
 s.mode='exam'
 assert.equal(historyRate(s,'missed'),false)
 assert.equal(historyAnswerVisible(s,{expanded:true}),false)
 assert.doesNotMatch(historyView(s),/data-action="history-rate"/)
})
test('背题评级保留到刷新，待巩固筛选同一章节的两种等级并可继续复习',()=>{
 let s=historyState({chapter:1,ratings:{'2-1':'unsure'}})
 assert.equal(historyRetryIds(s).length,0)
 historyRate(s,'missed')
 historyMove(s,1);historyRate(s,'unsure')
 historyMove(s,1);historyRate(s,'mastered')
 assert.deepEqual(historyRetryIds(s),['1-1','1-2'])
 assert.match(historyView(s),/只练不熟悉 2/)
 s=historyState(JSON.parse(JSON.stringify(s)))
 assert.deepEqual(s.ratings,{'1-1':'missed','1-2':'unsure','1-3':'mastered','2-1':'unsure'})
 s.filter='retry';s.retryIds=historyRetryIds(s)
 assert.equal(historyScope(s).length,2)
 historyRate(s,'mastered')
 assert.equal(historyQuestion(s).id,'1-1') // 不自动跳转，便于纠正自评
 assert.deepEqual(historyRetryIds(s),['1-2'])
 assert.equal(s.ratings['2-1'],'unsure')
})
test('首题第四点只删除指定总括语，保留两项实际变化',()=>{
 const q=HISTORY_QUESTIONS[0].sections[0].points[3]
 assert.equal(q.runs.map(x=>x[0]).join(''),'(4) 自给自足的自然经济逐步解体，近代无产阶级和资产阶级随后产生。')
})
test('点击入口和渲染共用可见性判定，不会因背题默认展开而丢失评级',async()=>{
 const {readFile}=await import('node:fs/promises')
 const app=await readFile(new URL('../app.js',import.meta.url),'utf8')
 assert.match(app,/action==='history-rate' && historyAnswerVisible\(s,historyReveal\) && q/)
 assert.match(app,/if\(!historyRate\(s,value\)\)return/)
 assert.match(app,/historySetFilter\(s,value\)/)
})

test('大题可按章节叠加三级熟悉度、未自评与待巩固，选择后范围准确',()=>{
 const s=historyState({mode:'memorize',chapter:1,ratings:{'1-1':'missed','1-2':'unsure','1-3':'mastered','2-1':'mastered'}})
 for(const [key,ids] of Object.entries({all:['1-1','1-2','1-3','1-4'],missed:['1-1'],unsure:['1-2'],mastered:['1-3'],unrated:['1-4'],retry:['1-1','1-2']})){
   historySetFilter(s,key)
   assert.deepEqual(historyScope(s).map(q=>q.id),ids)
   assert.equal(historyRatingCount(s,key),ids.length)
   const html=historyView(s)
   assert.match(html,/按熟悉度分类/)
   assert.match(html,new RegExp('data-action="history-filter" data-value="'+key+'" aria-pressed="true"'))
   assert.equal(historyState(JSON.parse(JSON.stringify(s))).filter,key)
 }
 historySetFilter(s,'missed')
 historyRate(s,'mastered')
 assert.equal(historyScope(s).length,0)
 assert.match(historyView(s),/本范围暂无「没记住」题目/)
 historySetFilter(s,'mastered');assert.deepEqual(historyScope(s).map(q=>q.id),['1-1','1-3'])
 s.chapter=2;historySetFilter(s,s.filter);assert.deepEqual(historyScope(s).map(q=>q.id),['2-1'])
 assert.equal(s.ratings['1-2'],'unsure')
})
test('熟悉度按钮选中态复用主题品牌色，语义色限定为小圆点',async()=>{
 const {readFile}=await import('node:fs/promises')
 const css=await readFile(new URL('../styles.css',import.meta.url),'utf8')
 assert.match(css,/history-rating \[data-rating\]\[aria-pressed=true\] \{ color:var\(--brand-strong\); background:var\(--brand-soft\)/)
 assert.match(css,/:root\[data-palette="classic"\] \.history-rating/)
 assert.match(css,/history-rating-dot \{ width:8px; height:8px/)
})

test('题号熟悉度渐变使用主题令牌，只有实际更改的题号淡入',async()=>{
 const {readFile}=await import('node:fs/promises')
 const css=await readFile(new URL('../styles.css',import.meta.url),'utf8')
 assert.match(css,/--dot-tone: var\(--hue-blue\)/)
 assert.match(css,/history-dot\[data-rating=mastered\] \{ --dot-tone:var\(--tone-green\)/)
 assert.match(css,/history-dot\[data-rating=missed\] \{ --dot-tone:var\(--danger\)/)
 assert.match(css,/history-dot\[data-rating=unsure\] \{ --dot-tone:var\(--ink-3\)/)
 assert.match(css,/history-dot\[data-rating-from\]::before/)
 assert.match(css,/animation:history-rating-gradient 1\.5s/)
 assert.match(css,/background-size:360% 100%/)
 assert.match(css,/68% \{ background-position:86% 50%;opacity:1;/)
 assert.match(css,/100% \{ background-position:100% 50%;opacity:0;/)
 assert.match(css,/--dot-start: color-mix\(in srgb,var\(--dot-tone\) 58%,var\(--surface\)\)/)
 assert.match(css,/--dot-end: color-mix\(in srgb,var\(--dot-tone\) 7%,var\(--surface\)\)/)
 assert.match(css,/prefers-reduced-motion:reduce/)
 const s=historyState({ratings:{'1-2':'unsure'}})
 historyRate(s,'mastered')
 const html=historyView(s,{ratingAnimation:{id:'1-1',from:'unrated'}})
 assert.equal((html.match(/data-rating-from=/g)||[]).length,1)
 assert.match(html,/data-value="1-1" data-rating-from="unrated" data-rating="mastered"/)
 assert.match(html,/data-value="1-2" data-rating="unsure"/)
 assert.doesNotMatch(historyView(s),/data-rating-from=/)
 assert.doesNotMatch(historyView(s,{ratingAnimation:{id:'1-1',from:'mastered'}}),/data-rating-from=/)
 historyRate(s,'missed')
 assert.match(historyView(s,{ratingAnimation:{id:'1-1',from:'mastered'}}),/data-value="1-1" data-rating-from="mastered" data-rating="missed"/)
 assert.doesNotMatch(historyView(historyState(JSON.parse(JSON.stringify(s)))),/data-rating-from=/)
 const app=await readFile(new URL('../app.js',import.meta.url),'utf8')
 assert.match(app,/delete historyReveal\.ratingAnimation/)
 assert.match(app,/from!==value&&!motionOff\(\)/)
})
