import { escapeHtml as e } from './domain.js?v=20261229-6'
import { icon } from './icons.js?v=20261229-6'
import { timeLeft } from './quiz.js?v=20261229-6'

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
export const translationLink = '<a class="flash-link translation-link" href="#translation">翻译模拟考试 <span>2 篇 · 汉译英</span></a>'
export function translationView(run) {
  const question = run && translationQuestion(run.id)
  const result = Boolean(run?.finished)
  const setup = !question
  const back = '<a class="link" href="#quiz/english">← 返回英语刷题</a>'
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
    ${result ? `<div class="translation-review">
      <section class="translation-response"><h3>你的译文</h3><p>${run.answer.trim() ? e(run.answer) : '（未作答）'}</p><small>${wordCount(run.answer)} 词</small></section>
      <section class="quiz-reason translation-reference"><h3>参考译文</h3><p lang="en">${e(question.english)}</p><small>来源：<a class="link" href="${TRANSLATION_SOURCE}" target="_blank" rel="noopener">老师原始翻译资料</a></small></section>
    </div>
    <p class="quiz-note">请对照检查意思是否完整、语法和拼写是否正确。翻译允许不同表达，不按与参考译文逐字一致来判分。</p>
    <div class="translation-actions"><button type="button" class="button button--primary" data-action="translation-retry">再练一篇</button></div>` :
    `<label class="translation-label" for="translation-answer">你的英文译文 <span id="translation-words">${wordCount(run.answer)} 词</span></label>
    <textarea id="translation-answer" lang="en" placeholder="在这里输入英文译文…" spellcheck="false" autocorrect="off" autocapitalize="off" autocomplete="off" rows="9">${e(run.answer)}</textarea>
    <div class="translation-actions"><span class="quiz-note">自动保存草稿 · 交卷后显示答案</span><button class="button button--primary" type="button" data-action="translation-submit">交卷并查看译文</button></div>`}
  </section>`
  return `<div class="page quiz" data-kind="translation">
    <section class="page-head"><div class="page-art" aria-hidden="true"></div><div class="container"><h1 class="page-title">翻译模拟考试</h1><p class="page-summary">大学英语三 · 中文译英文</p></div></section>
    <div class="container quiz-layout in-session"><div class="quiz-main">${back}${body}</div></div>
  </div>`
}
