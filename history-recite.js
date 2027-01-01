import { escapeHtml as e } from './domain.js?v=20270101-16'
import { filterOption, filterGroup, studyFilter } from './study-filter.js?v=20270101-16'
import { icon } from './icons.js?v=20270101-16'
import { timeLeft } from './quiz.js?v=20270101-16'
import { HISTORY_CHAPTERS, HISTORY_QUESTIONS } from './history-recite-data.js?v=20270101-16'
export { HISTORY_CHAPTERS, HISTORY_QUESTIONS }
export const HISTORY_SOURCE = 'files/c4c2a22500cff5760b4faf4908a571d4bb12f0a327b6d70c9fc1785d0591cbb5.pdf'
export const HISTORY_LINK = '<a class="flash-link history-recite-link" href="#history-recite">大题背诵 <span>本学期 · 25 题</span></a>'
export const RATINGS = { mastered:'已掌握', unsure:'不熟悉', missed:'没记住' }
const RATING_FILTERS = { all:'全部熟悉度', retry:'待巩固', missed:RATINGS.missed, unsure:RATINGS.unsure, mastered:RATINGS.mastered, unrated:'未自评' }
const exactRating = filter => ['missed','unsure','mastered','unrated'].includes(filter)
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
  return { mode, chapter, filter: Object.hasOwn(RATING_FILTERS,saved?.filter)?saved.filter:'all', ratings,cursors,cues:Boolean(saved?.cues),retryIds:Array.isArray(saved?.retryIds)?saved.retryIds.filter(id=>byId(id)):[],
    exam: ids.length && Number.isFinite(exam.deadline) ? {ids, deadline:exam.deadline, finished:Boolean(exam.finished),
      index:bounded(exam.index,0,ids.length-1,0), answers:Object.fromEntries(ids.map(id=>[id,typeof exam.answers?.[id]==='string'?exam.answers[id]:''])),
      checks:Object.fromEntries(ids.map(id=>[id,Array.from({length:points(byId(id)).length},(_,i)=>Boolean(exam.checks?.[id]?.[i]))]))} : null }
}
export function historyScope(s) {
  return HISTORY_QUESTIONS.filter(q=>(!s.chapter || q.chapter===s.chapter)&&(s.filter==='retry'?s.retryIds.includes(q.id):s.filter==='unrated'?!s.ratings[q.id]:exactRating(s.filter)?s.ratings[q.id]===s.filter:true))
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
export function historyAnswerVisible(s,view={}) {
  return s.mode!=='exam' && (view.expanded ?? (s.mode==='memorize'))
}
export function historyRetryIds(s) {
  return HISTORY_QUESTIONS.filter(q=>(!s.chapter||q.chapter===s.chapter)&&['unsure','missed'].includes(s.ratings[q.id])).map(q=>q.id)
}
export function historySetFilter(s,filter) {
  s.filter=Object.hasOwn(RATING_FILTERS,filter)?filter:'all'
  s.retryIds=s.filter==='retry'?historyRetryIds(s):[]
}
export function historyRatingCount(s,filter) {
  const qs=HISTORY_QUESTIONS.filter(q=>!s.chapter||q.chapter===s.chapter)
  if(filter==='all')return qs.length
  if(filter==='retry')return historyRetryIds(s).length
  return qs.filter(q=>filter==='unrated'?!s.ratings[q.id]:s.ratings[q.id]===filter).length
}
export function historyRate(s,rating) {
  const q=historyQuestion(s)
  if(!q || s.mode==='exam' || !Object.hasOwn(RATINGS,rating)) return false
  const index=historyScope(s).findIndex(x=>x.id===q.id)
  s.ratings[q.id]=rating
  if(exactRating(s.filter)&&!historyScope(s).some(x=>x.id===q.id)){
    const remaining=historyScope(s)
    if(remaining.length)historySelect(s,remaining[Math.min(index,remaining.length-1)].id)
  }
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
function textRuns(p){return p.runs.map(([t,k])=>k==='yellow'?'<mark class="history-keyword">'+e(t)+'</mark>':e(t)).join('')}
function progress(s,chapter=0){const qs=HISTORY_QUESTIONS.filter(q=>!chapter||q.chapter===chapter);return [qs.filter(q=>s.ratings[q.id]==='mastered').length,qs.length]}
function reference(q,{checks,exam=false}={}){
  let n=0
  return `<div class="history-reference" id="history-reference">${q.sections.map(section=>`<section class="history-group">${section.label?`<h3><mark class="history-keyword">${e(section.label)}</mark></h3>`:''}
  ${section.points.map(p=>{
    const idx=n++
    return `<div class="history-point"><p class="history-full">${textRuns(p)}</p>${exam?`<label class="history-check"><input type="checkbox" data-history-check="${idx}" ${checks?.[idx]?'checked':''}> 我的答案覆盖此要点</label>`:''}</div>`
  }).join('')}</section>`).join('')}</div>`
}
function modes(s){return `<div class="quiz-modes history-modes" role="group" aria-label="大题学习模式"><span class="slide-pill slide-pill--mode" aria-hidden="true" hidden></span>${[['memorize','library','背题模式'],['practice','homework','顺序练习'],['exam','clock','模拟考试']].map(([value,symbol,label])=>`<button data-action="history-mode" data-value="${value}" aria-pressed="${s.mode===value}">${icon(symbol)}${label}</button>`).join('')}</div>`}
function chapterPicker(s){
  const chapterName=s.chapter?HISTORY_CHAPTERS[s.chapter-1]:'全部章节'
  const body=[0,1,2,3,4,5,6,7].map(i=>{const [a,b]=progress(s,i);return filterOption({action:'history-chapter',value:i,label:i?HISTORY_CHAPTERS[i-1]:'全部章节',count:a+'/'+b,selected:s.chapter===i,symbol:i?'layers':'library'})}).join('')
  const ratingGroup=s.mode==='exam'?'':filterGroup({label:'按熟悉度分类',symbol:'check',current:RATING_FILTERS[s.filter],body:Object.entries(RATING_FILTERS).map(([key,label])=>filterOption({action:'history-filter',value:key,label,count:historyRatingCount(s,key)+' 题',selected:s.filter===key,extra:'data-rating-filter="'+key+'"'})).join('')})
  const groups=filterGroup({label:'按章节分类',symbol:'layers',current:chapterName,body})+ratingGroup
  const count=(s.mode==='exam'?HISTORY_QUESTIONS.filter(q=>!s.chapter||q.chapter===s.chapter):historyScope(s)).length
  return studyFilter({chips:['近代史纲要',chapterName,'大题',s.mode==='exam'?'':RATING_FILTERS[s.filter]],count:count+' 题',groups,resetAction:'history-clear-filters',shortcuts:`<a class="study-filter-shortcut" href="${HISTORY_SOURCE}" target="_blank" rel="noopener">${icon('file')}原版 PDF</a>`})
}
function navigation(s,qs,q,animation){
  const i=qs.findIndex(x=>x.id===q.id)
  return `<div class="history-navigation"><div class="history-nav-row">${btn('prev','上一题','',(i<=0?'disabled ':'')+'aria-keyshortcuts="ArrowLeft" title="快捷键 ←"' )}<span class="quiz-note">${i+1} / ${qs.length}</span>${btn('next','下一题','',(i===qs.length-1?'disabled ':'')+'aria-keyshortcuts="ArrowRight" title="快捷键 →"' )}</div>
  <div class="history-dots" role="group" aria-label="题号">${qs.map((x,j)=>`<button type="button" class="history-dot" title="${e(x.question)}" data-action="history-jump" data-value="${x.id}"${s.mode!=='exam'&&animation?.id===x.id&&animation.from!==s.ratings[x.id]&&['unrated',...Object.keys(RATINGS)].includes(animation.from)?' data-rating-from="'+animation.from+'"':''} data-rating="${s.mode==='exam'?(s.exam.answers[x.id]?.trim()?'answered':''):s.ratings[x.id]||''}" aria-pressed="${x.id===q.id}" aria-label="第${j+1}题${s.mode!=='exam'&&s.ratings[x.id]?' '+RATINGS[s.ratings[x.id]]:''}"><span class="history-dot-number">${j+1}</span></button>`).join('')}</div></div>`
}
export function historyView(s,view={}) {
  const q=historyQuestion(s), exam=s.mode==='exam', run=s.exam, qs=exam&&run?run.ids.map(byId):historyScope(s)
  const [mastered,total]=progress(s,s.chapter)
  const retry=historyRetryIds(s).length
  const controls=!exam?`<div class="history-controls"><span>${mastered} / ${total} 已掌握 · ${retry} 待巩固</span><div>${btn('filter',s.filter==='retry'?'查看全部':'只练不熟悉 '+retry,s.filter==='retry'?'all':'retry',s.filter!=='retry'&&!retry?'disabled':'')}${btn('restart','从头重练')}</div></div>`:''
  let body=''
  if(exam&&!run){
    const len=HISTORY_QUESTIONS.filter(x=>!s.chapter||x.chapter===s.chapter).length
    body=`<form class="quiz-card quiz-setup history-exam-setup" id="history-exam-setup"><h2>大题随机模拟</h2><p>从当前章节范围随机抽题，不重复。限时键盘作答，交卷后对照原参考答案逐点自评，不按字数或关键词自动判分。</p><label>抽取题数 <input type="number" name="count" min="1" max="${len}" value="${Math.min(3,len)}" required> 道</label><label>考试限时 <input type="number" name="minutes" min="1" max="180" value="30" required> 分钟</label><button class="button button--primary" type="submit">开始模拟考试 ${icon('chevron-right')}</button></form>`
  }else if(!q){
    body=`<section class="quiz-card"><h2>${s.filter==='retry'?'本范围没有待巩固题':exactRating(s.filter)?'本范围暂无「'+RATING_FILTERS[s.filter]+'」题目':'本范围暂无题目'}</h2><p class="quiz-note">继续复习可返回全部题目。</p>${btn('filter','返回全部题目','all')}</section>`
  }else{
    const rated=s.ratings[q.id]
    const head=`<div class="history-question-header"><span class="quiz-note">第 ${q.chapter} 章 · 第 ${q.number} 题 ${!exam&&rated?' · '+RATINGS[rated]:''}</span>${!exam?`<a class="link history-source-link" href="${HISTORY_SOURCE}#page=${q.page}" target="_blank" rel="noopener">原资料第 ${q.page} 页</a>`:''}</div><h2 class="history-question-title">${e(q.question)}</h2>`
    let content=''
    if(exam){
      const answered=run.ids.filter(id=>run.answers[id]?.trim()).length
      const checked=run.ids.reduce((n,id)=>n+(run.checks[id]||[]).filter(Boolean).length,0)
      const pointTotal=run.ids.reduce((n,id)=>n+points(byId(id)).length,0)
      content=run.finished?`<div class="history-exam-summary"><strong>已交卷 · ${answered} / ${run.ids.length} 道已作答</strong><span id="history-check-count">已自评覆盖 ${checked} / ${pointTotal} 个参考要点（非考试分数）</span>${btn('new-exam','再模拟一次')}</div><section class="history-your-answer"><h3>你的答案</h3><p>${e(run.answers[q.id]||'（未作答）')}</p></section><div class="history-reference-head"><h3>参考答案 · 自评要点</h3><p class="quiz-note">表述可不同，意思正确、要点完整即可。</p></div>${reference(q,{checks:run.checks[q.id],exam:true})}`:
        `<div class="history-exam-summary"><strong id="history-timer">${timeLeft(run.deadline)}</strong><span id="history-answered">已作答 ${answered} / ${run.ids.length} 道</span>${primary('finish','交卷')}</div><label class="history-answer-label" for="history-answer">你的答案（自动保存）</label><textarea id="history-answer" rows="9" placeholder="输入你回忆出的答案…">${e(run.answers[q.id])}</textarea><p class="quiz-note">交卷后才显示参考答案与自评要点。离开页面仍计时。</p>`
    }else{
      const show=historyAnswerVisible(s,view)
      const actionLabel=show?'收起答案':'展开答案'
      content=`<div class="history-reference-head"><div><h3>参考答案</h3>${show?'<p class="quiz-note">黄色高亮＝关键词</p>':''}</div>${btn('toggle',actionLabel,'',`aria-expanded="${show}"`)}</div>
      ${show?reference(q):''}
      ${show?`<div class="history-rating" role="group" aria-label="熟悉度自评"><p>这道题掌握得怎么样？</p><div>${['missed','unsure','mastered'].map(k=>`<button type="button" class="button button--secondary" data-action="history-rate" data-value="${k}" data-rating="${k}" aria-pressed="${rated===k}"><span class="history-rating-dot" aria-hidden="true"></span>${RATINGS[k]}</button>`).join('')}</div></div>`:''}`
    }
    body=`<article class="quiz-card quiz-question history-question">${head}${content}${navigation(s,qs,q,view.ratingAnimation)}</article>`
  }
  const side=!(exam&&run&&!run.finished)
  return `<div class="page quiz history-recite" data-kind="history-recite"><section class="page-head"><div class="page-art" aria-hidden="true"></div><div class="container"><h1 class="page-title">纲要大题背诵</h1><p class="page-summary">本学期 · 教材第一至七章 · 25 道</p></div></section><div class="container quiz-layout${side?' compact-quiz-layout':' in-session'}"><div class="quiz-main"><div class="history-top"><a class="link" href="#quiz/gangyao">← 返回纲要刷题</a>${exam&&run&&!run.finished?'<span class="quiz-note">模拟考试进行中</span>':''}</div>${side?chapterPicker(s):''}${modes(s)}${!exam&&run&&!run.finished?'<p class="quiz-note">模拟考试仍在计时，切回模拟考试即可继续。</p>':''}${controls}${body}</div></div></div>`
}
