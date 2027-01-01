import { escapeHtml as e } from './domain.js?v=20270101-9'
import { icon } from './icons.js?v=20270101-9'
import { timeLeft } from './quiz.js?v=20270101-9'
import { HISTORY_CHAPTERS, HISTORY_QUESTIONS } from './history-recite-data.js?v=20270101-9'
export { HISTORY_CHAPTERS, HISTORY_QUESTIONS }
export const HISTORY_SOURCE = 'files/c4c2a22500cff5760b4faf4908a571d4bb12f0a327b6d70c9fc1785d0591cbb5.pdf'
export const HISTORY_LINK = '<a class="flash-link history-recite-link" href="#history-recite">大题背诵 <span>本学期 · 25 题</span></a>'
export const RATINGS = { mastered:'已掌握', unsure:'不熟悉', missed:'没记住' }
const byId = id => HISTORY_QUESTIONS.find(q => q.id === id)
const points = q => q.sections.flatMap(s=>s.points)
const bounded = (n,min,max,fallback) => Number.isFinite(Number(n)) ? Math.max(min,Math.min(max,Math.round(Number(n)))) : fallback
export function historyState(saved) {
  const mode = ['memorize','practice','exam'].includes(saved?.mode) ? saved.mode : 'memorize'
  const chapter = bounded(saved?.chapter,0,7,0)
  const ratings = Object.fromEntries(Object.entries(saved?.ratings || {}).filter(([id,v])=>byId(id)&&Object.hasOwn(RATINGS,v)))
  const cursors = Object.fromEntries(Object.entries(saved?.cursors || {}).filter(([key,id])=>typeof key==='string'&&byId(id)))
  const exam = saved?.exam
  const ids = Array.isArray(exam?.ids) ? [...new Set(exam.ids.filter(id=>byId(id)))] : []
  return { mode, chapter, filter: saved?.filter==='retry'?'retry':'all', ratings,cursors,cues:Boolean(saved?.cues),retryIds:Array.isArray(saved?.retryIds)?saved.retryIds.filter(id=>byId(id)):[],
    exam: ids.length && Number.isFinite(exam.deadline) ? {ids, deadline:exam.deadline, finished:Boolean(exam.finished),
      index:bounded(exam.index,0,ids.length-1,0), answers:Object.fromEntries(ids.map(id=>[id,typeof exam.answers?.[id]==='string'?exam.answers[id]:''])),
      checks:Object.fromEntries(ids.map(id=>[id,Array.from({length:points(byId(id)).length},(_,i)=>Boolean(exam.checks?.[id]?.[i]))]))} : null }
}
export function historyScope(s) {
  return HISTORY_QUESTIONS.filter(q=>(!s.chapter || q.chapter===s.chapter)&&(s.filter!=='retry'||s.retryIds.includes(q.id)))
}
const cursorKey = s => s.mode+':'+s.chapter+':'+s.filter
export function historyQuestion(s) {
  if(s.mode==='exam') return byId(s.exam?.ids[s.exam.index])
  const qs=historyScope(s)
  return qs.find(q=>q.id===s.cursors[cursorKey(s)]) || qs[0]
}
export function historySelect(s,id) {
  if(s.mode==='exam') {
    if(s.exam?.ids.includes(id)) s.exam.index=s.exam.ids.indexOf(id)
  } else if(historyScope(s).some(q=>q.id===id)) s.cursors[cursorKey(s)]=id
}
export function historyMove(s,step) {
  const list=s.mode==='exam' ? (s.exam?.ids||[]) : historyScope(s).map(q=>q.id)
  const i=list.indexOf(historyQuestion(s)?.id)
  if(list.length) historySelect(s,list[Math.max(0,Math.min(list.length-1,i+step))])
}
export function historyRate(s,rating) {
  const q=historyQuestion(s)
  if(!q || s.mode!=='practice' || !Object.hasOwn(RATINGS,rating)) return false
  s.ratings[q.id]=rating
  return true
}
export function historyRestart(s) {
  if(s.mode==='exam') return
  for(const q of historyScope(s)) delete s.ratings[q.id]
  const key=cursorKey(s);s.filter='all';s.retryIds=[];delete s.cursors[key];delete s.cursors[cursorKey(s)]
}
export function historyStartExam(s,count,minutes,now=Date.now(),random=Math.random) {
  const pool=HISTORY_QUESTIONS.filter(q=>!s.chapter||q.chapter===s.chapter).map(q=>q.id)
  for(let i=pool.length-1;i>0;i--){const j=Math.floor(random()*(i+1));[pool[i],pool[j]]=[pool[j],pool[i]]}
  const ids=pool.slice(0,bounded(count,1,pool.length,3))
  s.mode='exam';s.exam={ids,deadline:now+bounded(minutes,1,180,30)*60000,finished:false,index:0,
    answers:Object.fromEntries(ids.map(id=>[id,''])),checks:Object.fromEntries(ids.map(id=>[id,points(byId(id)).map(()=>false)]))}
}
export function historyExpire(s,now=Date.now()) {
  if(s.exam&&!s.exam.finished&&now>=s.exam.deadline){s.exam.finished=true;return true}return false
}
const btn=(action,label,value='',extra='')=>`<button type="button" class="button button--secondary" data-action="history-${action}" data-value="${e(value)}" ${extra}>${label}</button>`
const primary=(action,label,value='',extra='')=>`<button type="button" class="button button--primary" data-action="history-${action}" data-value="${e(value)}" ${extra}>${label}</button>`
function memoryMap(q){return `<section class="history-memory-map"><h3>记忆骨架</h3>${q.sections.map(s=>`<div class="history-map-group">${s.label?`<strong>${e(s.label)}</strong>`:''}<div class="history-map-items">${s.points.map(p=>`<span>${e(p.label)}</span>`).join('')}</div></div>`).join('')}<p class="quiz-note">先记结构，再用关键词把每一点展开成完整表述。</p></section>`}
function textRuns(p){return p.runs.map(([t,k])=>k==='yellow'?'<mark class="history-keyword">'+e(t)+'</mark>':k==='blue'?'<span class="history-keyline">'+e(t)+'</span>':e(t)).join('')}
function cue(p){const keys=p.keywords.filter(Boolean);return keys.length?keys.join(' · '):p.runs.map(([t])=>t).join('').replace(/^\([1-9]\)\s*/,'').split(/[：，；。]/)[0]}
function progress(s,chapter=0){const qs=HISTORY_QUESTIONS.filter(q=>!chapter||q.chapter===chapter);return [qs.filter(q=>s.ratings[q.id]==='mastered').length,qs.length]}
function reference(q,{cues=false,reveal=Infinity,hints=Infinity,checks,exam=false}={}){
  let n=0
  return `<div class="history-reference">${q.sections.map(section=>`<section class="history-group">${section.label && (reveal>n || hints>n || cues)?`<h3>${e(section.label)}</h3>`:''}
  ${section.points.map(p=>{
    const idx=n++,shown=idx<reveal, hint=idx<hints
    if(!shown&&!hint&&!cues)return ''
    return `<div class="history-point"><span class="history-point-index">${idx+1}</span><div class="history-point-body"><h4 class="history-point-label">${e(p.label)}</h4>${cues||!shown?`<p class="history-cue">${e(cue(p))}</p>`:''}
      ${shown&&!cues?`<p class="history-full">${textRuns(p)}</p>`:''}
      ${cues?`<details class="history-point-detail"><summary>展开完整表述</summary><p class="history-full">${textRuns(p)}</p></details>`:''}
      ${exam?`<label class="history-check"><input type="checkbox" data-history-check="${idx}" ${checks?.[idx]?'checked':''}> 我的答案覆盖此要点</label>`:''}</div></div>`
  }).join('')}</section>`).join('')}</div>`
}
function modes(s){return `<div class="quiz-modes history-modes" role="group" aria-label="大题学习模式"><span class="slide-pill slide-pill--mode" aria-hidden="true" hidden></span>${[['memorize','library','背题模式'],['practice','homework','顺序练习'],['exam','clock','模拟考试']].map(([value,symbol,label])=>`<button data-action="history-mode" data-value="${value}" aria-pressed="${s.mode===value}">${icon(symbol)}${label}</button>`).join('')}</div>`}
function chapterPicker(s){return `<aside id="study-sidebar" class="quiz-picker" aria-label="大题章节"><div class="quiz-chapters history-chapters"><p>章节进度 <span>已掌握 / 总题数</span></p>
${[0,1,2,3,4,5,6,7].map(i=>{const [a,b]=progress(s,i);return `<button type="button" data-action="history-chapter" data-value="${i}" aria-pressed="${s.chapter===i}"><span>${i?String(i).padStart(2,'0'):icon('library')}</span><span class="quiz-chapter-name">${e(i?HISTORY_CHAPTERS[i-1]:'全部章节')}</span><small>${a} / ${b}</small></button>`}).join('')}</div>
<a class="flash-link" href="#quiz/gangyao">客观题练习 ${icon('chevron-right')}</a><a class="flash-link" href="${HISTORY_SOURCE}" target="_blank" rel="noopener">25题原版 PDF ${icon('chevron-right')}</a></aside>`}
function navigation(s,qs,q){
  const i=qs.findIndex(x=>x.id===q.id)
  return `<div class="history-navigation"><div class="history-nav-row">${btn('prev','上一题','',i<=0?'disabled':'')}<span class="quiz-note">${i+1} / ${qs.length}</span>${btn('next','下一题','',i===qs.length-1?'disabled':'')}</div>
  <div class="history-dots" role="group" aria-label="题号">${qs.map((x,j)=>`<button type="button" class="history-dot" title="${e(x.question)}" data-action="history-jump" data-value="${x.id}" data-rating="${s.mode==='exam'?(s.exam.answers[x.id]?.trim()?'mastered':''):s.ratings[x.id]||''}" aria-pressed="${x.id===q.id}" aria-label="第${j+1}题${s.mode!=='exam'&&s.ratings[x.id]?' '+RATINGS[s.ratings[x.id]]:''}">${j+1}</button>`).join('')}</div></div>`
}
export function historyView(s,view={reveal:0,hints:0}) {
  const q=historyQuestion(s), exam=s.mode==='exam', run=s.exam, qs=exam&&run?run.ids.map(byId):historyScope(s)
  const [mastered,total]=progress(s,s.chapter)
  const retry=HISTORY_QUESTIONS.filter(x=>(!s.chapter||x.chapter===s.chapter)&&['unsure','missed'].includes(s.ratings[x.id])).length
  const controls=!exam?`<div class="history-controls"><span>${mastered} / ${total} 已掌握 · ${retry} 待巩固</span><div>${btn('filter',s.filter==='retry'?'查看全部':'只练不熟悉 '+retry,s.filter==='retry'?'all':'retry',s.filter==='all'&&!retry?'disabled':'')}${btn('restart','从头重练')}</div></div>`:''
  let body=''
  if(exam&&!run){
    const len=HISTORY_QUESTIONS.filter(x=>!s.chapter||x.chapter===s.chapter).length
    body=`<form class="quiz-card quiz-setup history-exam-setup" id="history-exam-setup"><h2>大题随机模拟</h2><p>从当前章节范围随机抽题，不重复。限时键盘作答，交卷后对照原参考答案逐点自评，不按字数或关键词自动判分。</p><label>抽取题数 <input type="number" name="count" min="1" max="${len}" value="${Math.min(3,len)}" required> 道</label><label>考试限时 <input type="number" name="minutes" min="1" max="180" value="30" required> 分钟</label><button class="button button--primary" type="submit">开始模拟考试 ${icon('chevron-right')}</button></form>`
  }else if(!q){
    body=`<section class="quiz-card"><h2>${s.filter==='retry'?'本范围没有待巩固题':'本范围暂无题目'}</h2><p class="quiz-note">继续复习可返回全部题目。</p>${btn('filter','返回全部题目','all')}</section>`
  }else{
    const totalPoints=points(q).length, rated=s.ratings[q.id], count=qs.indexOf(q)+1
    const head=`<div class="history-question-header"><span class="quiz-note">第 ${q.chapter} 章 · 第 ${q.number} 题 ${!exam&&rated?' · '+RATINGS[rated]:''}</span>${!exam?`<a class="link history-source-link" href="${HISTORY_SOURCE}#page=${q.page}" target="_blank" rel="noopener">原资料第 ${q.page} 页</a>`:''}</div><h2 class="history-question-title">${e(q.question)}</h2>`
    let content=''
    if(exam){
      const answered=run.ids.filter(id=>run.answers[id]?.trim()).length
      const checked=run.ids.reduce((n,id)=>n+(run.checks[id]||[]).filter(Boolean).length,0)
      const pointTotal=run.ids.reduce((n,id)=>n+points(byId(id)).length,0)
      content=run.finished?`<div class="history-exam-summary"><strong>已交卷 · ${answered} / ${run.ids.length} 道已作答</strong><span id="history-check-count">已自评覆盖 ${checked} / ${pointTotal} 个参考要点（非考试分数）</span>${btn('new-exam','再模拟一次')}</div><section class="history-your-answer"><h3>你的答案</h3><p>${e(run.answers[q.id]||'（未作答）')}</p></section><div class="history-reference-head"><h3>参考答案 · 自评要点</h3><p class="quiz-note">表述可不同，意思正确、要点完整即可。</p></div>${reference(q,{checks:run.checks[q.id],exam:true})}`:
        `<div class="history-exam-summary"><strong id="history-timer">${timeLeft(run.deadline)}</strong><span id="history-answered">已作答 ${answered} / ${run.ids.length} 道</span>${primary('finish','交卷')}</div><label class="history-answer-label" for="history-answer">你的答案（自动保存）</label><textarea id="history-answer" rows="9" placeholder="输入你回忆出的答案…">${e(run.answers[q.id])}</textarea><p class="quiz-note">交卷后才显示参考答案与自评要点。离开页面仍计时。</p>`
    }else if(s.mode==='memorize'){
      content=`<div class="history-reference-head"><div><h3>参考答案</h3><p class="quiz-note">蓝色底线＝关键句　黄色高亮＝关键词</p></div>${btn('cues',s.cues?'显示完整答案':'只看关键词')}</div>${memoryMap(q)}${reference(q,{cues:s.cues})}`
    }else{
      const r=Math.min(view.reveal||0,totalPoints),h=Math.max(r,Math.min(view.hints||0,totalPoints))
      content=`<p class="quiz-note">先在心中完整回忆，再逐个核对。不要急着看答案。</p><div class="history-practice-controls">${btn('hint','提示下一点','',h>=totalPoints?'disabled':'')}${primary('reveal','逐点揭晓','',r>=totalPoints?'disabled':'')}${btn('all','查看全部答案','',r>=totalPoints?'disabled':'')}<span class="quiz-note">${r} / ${totalPoints} 要点</span></div>
      ${reference(q,{reveal:r,hints:h})}
      ${r>=totalPoints?`<div class="history-rating"><p>这道题你掌握了多少？</p><div>${Object.entries(RATINGS).map(([k,label])=>`<button type="button" class="button button--secondary" data-action="history-rate" data-value="${k}" data-rating="${k}" aria-pressed="${rated===k}">${label}</button>`).join('')}</div><p class="quiz-note">评价自动保存；你可以继续阅读答案，再手动点击下一题。</p></div>`:''}`
    }
    body=`<article class="quiz-card quiz-question history-question">${head}${content}${navigation(s,qs,q)}</article>`
  }
  const side=!(exam&&run&&!run.finished)
  return `<div class="page quiz history-recite" data-kind="history-recite"><section class="page-head"><div class="page-art" aria-hidden="true"></div><div class="container"><h1 class="page-title">纲要大题背诵</h1><p class="page-summary">本学期 · 教材第一至七章 · 25 道</p></div></section><div class="container quiz-layout${side?'':' in-session'}">${side?chapterPicker(s):''}<div class="quiz-main"><div class="history-top"><a class="link" href="#quiz/gangyao">← 返回纲要刷题</a>${exam&&run&&!run.finished?'<span class="quiz-note">模拟考试进行中</span>':''}</div>${modes(s)}${!exam&&run&&!run.finished?'<p class="quiz-note">模拟考试仍在计时，切回模拟考试即可继续。</p>':''}${controls}${body}</div></div></div>`
}
