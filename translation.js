import { escapeHtml as e } from './domain.js?v=20270101-11'
import { icon } from './icons.js?v=20270101-11'
import { timeLeft } from './quiz.js?v=20270101-11'

// 本学期老师原始《翻译.pdf》：两题，保留原参考译文，中文只补齐明显缺失的句末标点。
export const TRANSLATION_SOURCE = 'files/c3923dfa180bb1815e0aca4186de2b4825729a084d491b5c2af18ed30f0010bf.pdf'
export const TRANSLATION_QUESTIONS = [
  { id: 'solar', title: '二十四节气',
    chinese: '二十四节气是中国古代劳动人民根据太阳运行规律总结出的时间知识体系，至今已有两千多年的历史。它将一年划分为二十四个不同的时段，每个时段对应独特的气候特征与农事活动。在过去，二十四节气指导着人们的农业生产和日常生活，帮助他们合理安排播种、收获等事务。现在，这项古老的文化智慧依然被广泛使用，还被列入了联合国非物质文化遗产名录，成为中外文化交流的重要载体。',
    english: "The 24 Solar Terms is a time knowledge system summed up by the ancient Chinese working people based on the operation rule of the sun, which has a history of more than 2,000 years. It divides a year into 24 different periods, and each period corresponds to unique climate characteristics and agricultural activities. In the past, the 24 Solar Terms guided people's agricultural production and daily life, helping them arrange sowing, harvesting and other affairs reasonably. Now, this ancient cultural wisdom is still widely used. It has also been included in the UNESCO Intangible Cultural Heritage List, becoming an important carrier for cultural exchanges between China and foreign countries."
  },
  { id: 'paper', title: '中国剪纸',
    chinese: '中国剪纸是一项流传广泛的传统民间艺术，距今已有超过两千年的悠久历史。手艺人使用普通的剪刀或刻刀，在红纸上剪出各种寓意吉祥的图案。过去，剪纸作品常被人们贴在门窗、墙壁上，用来烘托春节、婚礼等喜庆场合的氛围。如今，这项传统技艺不仅走进了中小学的美育课堂，还作为中国文化的独特符号，出现在不少国际文化交流活动中，受到了世界各地爱好者的喜爱。',
    english: 'Chinese paper-cutting is a widely spread traditional folk art, with a long history of more than 2,000 years. Craftsmen use ordinary scissors or carving knives to cut out various patterns with auspicious meanings on red paper. In the past, paper-cutting works were often pasted on doors, windows and walls to create a festive atmosphere for happy occasions such as the Spring Festival and weddings. Nowadays, this traditional skill has not only entered the aesthetic education classes in primary and secondary schools, but also appeared in many international cultural exchange activities as a unique symbol of Chinese culture, winning the love of enthusiasts all over the world.'
  }
]
export const translationQuestion = id => TRANSLATION_QUESTIONS.find(q => q.id === id)
export function wordCount(text) { return String(text || '').match(/[\p{L}\p{N}]+(?:['’,-][\p{L}\p{N}]+)*/gu)?.length || 0 }
export function validTranslation(saved) {
  if (!saved || !translationQuestion(saved.id) || typeof saved.answer !== 'string' || !Number.isFinite(saved.deadline)) return null
  return { id: saved.id, answer: saved.answer, deadline: saved.deadline, finished: Boolean(saved.finished) }
}
export function startTranslation(choice, minutes, now = Date.now(), random = Math.random) {
  const id = translationQuestion(choice)?.id || TRANSLATION_QUESTIONS[Math.floor(random() * TRANSLATION_QUESTIONS.length)].id
  const duration = Math.min(120, Math.max(1, Math.round(Number(minutes) || 30)))
  return { id, answer: '', deadline: now + duration * 60000, finished: false }
}
export function expireTranslation(run, now = Date.now()) {
  if (run && !run.finished && now >= run.deadline) { run.finished = true; return true }
  return false
}
export const translationLink = '<a class="flash-link translation-link" href="#translation">翻译练习 <span>2 篇 · 三种模式</span></a>'
// English chunks are verbatim slices of the teacher's reference translation.
// Chinese cues are concise meaning prompts, not a second reference translation.
export const TRANSLATION_CHUNKS = {
  solar: [
    [
      ["The 24 Solar Terms is a time knowledge system", "二十四节气是一种时间知识体系"],
      ["summed up by the ancient Chinese working people", "由中国古代劳动人民总结"],
      ["based on the operation rule of the sun,", "根据太阳运行规律"],
      ["which has a history of more than 2,000 years.", "已有两千多年历史"]
    ],
    [
      ["It divides a year into 24 different periods,", "将一年划为24个时段"],
      ["and each period corresponds to", "每个时段对应"],
      ["unique climate characteristics and agricultural activities.", "独特气候特征与农事活动"]
    ],
    [
      ["In the past, the 24 Solar Terms guided", "过去，二十四节气指导"],
      ["people's agricultural production and daily life,", "人们的农业生产和日常生活"],
      ["helping them arrange sowing, harvesting and other affairs reasonably.", "帮助合理安排播种、收获等事务"]
    ],
    [
      ["Now, this ancient cultural wisdom is still widely used.", "现在，这一古老文化智慧仍被广泛使用"],
      ["It has also been included in the UNESCO Intangible Cultural Heritage List,", "还被列入联合国非物质文化遗产名录"],
      ["becoming an important carrier for cultural exchanges", "成为文化交流的重要载体"],
      ["between China and foreign countries.", "中国与外国之间"]
    ]
  ],
  paper: [
    [
      ["Chinese paper-cutting is a widely spread traditional folk art,", "中国剪纸是流传广泛的传统民间艺术"],
      ["with a long history of more than 2,000 years.", "有超过两千年的悠久历史"]
    ],
    [
      ["Craftsmen use ordinary scissors or carving knives", "手艺人使用普通剪刀或刻刀"],
      ["to cut out various patterns", "剪出各种图案"],
      ["with auspicious meanings on red paper.", "在红纸上，寓意吉祥"]
    ],
    [
      ["In the past, paper-cutting works were often pasted", "过去，剪纸作品常被贴在"],
      ["on doors, windows and walls", "门窗、墙壁上"],
      ["to create a festive atmosphere", "营造喜庆氛围"],
      ["for happy occasions such as the Spring Festival and weddings.", "用于春节、婚礼等喜庆场合"]
    ],
    [
      ["Nowadays, this traditional skill has not only entered", "如今，这项传统技艺不仅走进了"],
      ["the aesthetic education classes in primary and secondary schools,", "中小学美育课堂"],
      ["but also appeared in many international cultural exchange activities", "还出现在不少国际文化交流活动中"],
      ["as a unique symbol of Chinese culture,", "作为中国文化的独特符号"],
      ["winning the love of enthusiasts all over the world.", "受到世界各地爱好者喜爱"]
    ]
  ]
}
// Source has four Chinese sentences in each passage. The last solar-term sentence
// corresponds to two English sentences; keep that pair intact rather than forcing 1:1.
export function translationPairs(question) {
  const cn = question.chinese.match(/[^。]+。/g) || []
  const en = question.english.split(/(?<=\.)\s+/)
  return cn.map((chinese, i) => ({ chinese, english: i === cn.length - 1 ? en.slice(i).join(' ') : en[i], chunks: TRANSLATION_CHUNKS[question.id][i] }))
}
export function validTranslationStudy(saved, exam = null) {
  const modes = ['practice','memorize','exam']
  const mode = modes.includes(saved?.mode) ? saved.mode : exam ? 'exam' : 'practice'
  const clamp = n => Number.isInteger(n) ? Math.max(0, Math.min(TRANSLATION_QUESTIONS.length - 1, n)) : 0
  const drafts = Object.fromEntries(TRANSLATION_QUESTIONS.map(q => {
    const v = saved?.drafts?.[q.id]
    return [q.id, { answer: typeof v?.answer === 'string' ? v.answer : '', finished: Boolean(v?.finished) }]
  }))
  return { mode, practiceIndex: clamp(saved?.practiceIndex), memorizeIndex: clamp(saved?.memorizeIndex), drafts }
}
export const studyQuestion = study => TRANSLATION_QUESTIONS[study.mode === 'memorize' ? study.memorizeIndex : study.practiceIndex]
export function studyMove(study, delta) {
  if (!['practice','memorize'].includes(study.mode)) return
  const key = study.mode === 'memorize' ? 'memorizeIndex' : 'practiceIndex'
  study[key] = Math.max(0, Math.min(TRANSLATION_QUESTIONS.length - 1, study[key] + delta))
}
function sourceLink() { return `<a class="link" href="${TRANSLATION_SOURCE}" target="_blank" rel="noopener">老师原始翻译资料</a>` }
function pairedReference(question, collapsible = false) {
  const pairs = `<div class="translation-pairs">${translationPairs(question).map((pair,i) => `<section class="translation-pair"><span class="translation-pair-number">第 ${i+1} 句</span><div><p class="translation-pair-cn">${e(pair.chinese)}</p><div class="translation-chunks">${pair.chunks.map(([english,cue],j)=>`<div class="translation-chunk"><span class="translation-chunk-index">${j+1}</span><div><p lang="en">${e(english)}</p><small>${e(cue)}</small></div></div>`).join('')}</div></div></section>`).join('')}</div>`
  return collapsible ? `<details class="translation-align"><summary>逐句中英对照</summary>${pairs}</details>` : `<section class="translation-align"><h3>逐句中英对照</h3><p class="quiz-note">先读中文，再按编号的英文意群逐段记忆，最后连成完整句子。</p>${pairs}</section>`
}
function translationModes(mode, run) {
  return `<div class="quiz-modes translation-modes" role="group" aria-label="翻译练习模式"><span class="slide-pill slide-pill--mode" aria-hidden="true" hidden></span>${[['practice','homework','顺序练习'],['memorize','library','背题模式'],['exam','clock','模拟考试']].map(([key,symbol,label])=>`<button type="button" data-action="translation-mode" data-value="${key}" aria-pressed="${mode===key}">${icon(symbol)}${label}</button>`).join('')}</div>${mode!=='exam' && run && !run.finished ? '<p class="quiz-note">模拟考试仍在计时，返回模拟考试可继续作答。</p>' : ''}`
}
function workspace(mode, body, run) {
  const back = '<a class="link" href="#quiz/english">← 返回英语刷题</a>'
  return `<div class="page quiz" data-kind="translation">
    <section class="page-head"><div class="page-art" aria-hidden="true"></div><div class="container"><h1 class="page-title">英语翻译练习</h1><p class="page-summary">大学英语三 · 中文译英文</p></div></section>
    <div class="container quiz-layout in-session"><div class="quiz-main">${back}${translationModes(mode,run)}${body}</div></div>
  </div>`
}
function answerEditor(answer, mode) {
  return `<label class="translation-label" for="translation-answer">你的英文译文 <span id="translation-words">${wordCount(answer)} 词</span></label>
    <textarea id="translation-answer" lang="en" placeholder="在这里输入英文译文…" spellcheck="false" autocorrect="off" autocapitalize="off" autocomplete="off" rows="9">${e(answer)}</textarea>
    <div class="translation-actions"><span class="quiz-note">自动保存草稿 · ${mode==='exam'?'交卷':'提交'}后显示答案</span><button class="button button--primary" type="button" data-action="translation-submit">${mode==='exam'?'交卷并查看译文':'提交并查看译文'}</button></div>`
}
function fullReference(question, answer) {
  return `<div class="translation-review">
    <section class="translation-response"><h3>你的译文</h3><p>${answer.trim() ? e(answer) : '（未作答）'}</p><small>${wordCount(answer)} 词</small></section>
    <section class="quiz-reason translation-reference"><h3>参考译文</h3><p lang="en">${e(question.english)}</p><small>来源：${sourceLink()}</small></section></div>
    ${pairedReference(question,true)}
    <p class="quiz-note">请对照检查意思是否完整、语法和拼写是否正确。翻译允许不同表达，不按与参考译文逐字一致来判分。</p>`
}
export function translationStudyView(study, run) {
  if (study.mode === 'exam') return translationView(run)
  const q = studyQuestion(study)
  const memorize = study.mode === 'memorize'
  const index = memorize ? study.memorizeIndex : study.practiceIndex
  const record = study.drafts[q.id]
  const meta = `<div class="quiz-meta"><span>${index+1} / ${TRANSLATION_QUESTIONS.length} · 汉译英</span><span>${memorize?'背题 · 不计成绩':record.finished?'已提交':'不计时 · 独立作答'}</span></div>`
  const nav = `<div class="quiz-actions translation-nav"><button class="button button--secondary" data-action="translation-prev" aria-keyshortcuts="ArrowLeft" title="快捷键 ←" ${index===0?'disabled':''}>上一题</button>
    <div class="translation-dots" role="group" aria-label="翻译题目导航">${TRANSLATION_QUESTIONS.map((item,i)=>`<button type="button" class="button button--secondary" aria-pressed="${i===index}" data-action="translation-jump" data-value="${i}">${i+1}</button>`).join('')}</div>
    <button class="button button--secondary" data-action="translation-next" aria-keyshortcuts="ArrowRight" title="快捷键 →" ${index===TRANSLATION_QUESTIONS.length-1?'disabled':''}>下一题</button></div>`
  const body = `<section class="quiz-card translation-card">${meta}
    <h2 class="translation-title">${e(q.title)}</h2>
    ${memorize ? `${pairedReference(q)}<details class="translation-align"><summary>查看完整参考译文</summary><p class="translation-full" lang="en">${e(q.english)}</p></details><p class="quiz-note">来源：${sourceLink()}</p>` : `<p class="translation-prompt">${e(q.chinese)}</p>${record.finished ? `${fullReference(q,record.answer)}<div class="translation-actions"><button type="button" class="button button--secondary" data-action="translation-reset">重新练习本题</button></div>` : answerEditor(record.answer,'practice')}`}
    ${nav}
    </section>`
  return workspace(study.mode,body,run)
}
export function translationView(run) {
  const question = run && translationQuestion(run.id)
  const result = Boolean(run?.finished)
  const setup = !question
  const meta = setup ? '' : `<div class="quiz-meta"><span>汉译英 · 1 道题</span>${result ? '<span>已交卷</span>' : `<span class="quiz-clock">${icon('clock')}<span id="translation-timer">${e(timeLeft(run.deadline))}</span></span>`}</div>`
  const body = setup ? `<form id="translation-setup" class="quiz-card translation-card quiz-setup">
    <h2>两篇原题 · 模拟考试</h2>
    <p>从本学期老师指定的两篇翻译中抽取一篇。作答时仅显示中文，交卷后查看原参考译文。</p>
    <fieldset class="translation-choices"><legend>选择题目</legend>
      <label><input type="radio" name="translation-choice" value="random" checked> 随机抽取一篇</label>
      ${TRANSLATION_QUESTIONS.map(q => `<label><input type="radio" name="translation-choice" value="${e(q.id)}"> ${e(q.title)}</label>`).join('')}
    </fieldset>
    <label>${icon('clock')}练习限时 <input id="translation-minutes" type="number" min="1" max="120" value="30" inputmode="numeric" required> 分钟</label>
    <p class="quiz-note">默认 30 分钟可自行调整；离开页面继续计时，作答仅保存在本浏览器。</p>
    <button class="button button--primary" type="submit">开始翻译模拟 ${icon('chevron-right')}</button>
  </form>` : `<section class="quiz-card translation-card">
    ${meta}
    <h2 class="translation-title">${e(question.title)}</h2>
    <p class="translation-prompt">${e(question.chinese)}</p>
    ${result ? `${fullReference(question,run.answer)}
    <div class="translation-actions"><button type="button" class="button button--primary" data-action="translation-retry">再练一篇</button></div>` : answerEditor(run.answer,'exam')}
  </section>`
  return workspace('exam',body,run)
}
