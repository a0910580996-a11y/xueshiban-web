import { escapeHtml as e } from './domain.js?v=20270101-11'
import { formatAnnotated } from './student-view.js?v=20270101-11'
import { icon } from './icons.js?v=20270101-11'
import { sidebarTitle } from './sidebar.js?v=20270101-11'

const KEYS = [
  ['缩进', '    '], ['"', '"'], ["'", "'"], ['(', '('], [')', ')'], ['[', '['], [']', ']'],
  [':', ':'], [',', ','], ['=', '='], ['==', '=='], ['#', '#'], ['+', '+'], ['-', '-'],
  ['*', '*'], ['/', '/'], ['%', '%'], ['<', '<'], ['>', '>'], ['_', '_'], ['.', '.'], ['\\', '\\']
]

function tableHtml(table) {
  if (!table) return ''
  return `<div class="py-table-wrap"><table class="py-table"><caption>${e(table.caption || '')}</caption><thead><tr>${table.headers.map(h => `<th>${e(h)}</th>`).join('')}</tr></thead><tbody>${table.rows.map(row => `<tr>${row.map(cell => `<td>${e(cell)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`
}

function examHtml(question) {
  if (!question.exam?.length) return ''
  return question.exam.map(item => `<div class="py-exam"><p>模拟卷 ${e(item.paper)} 第 ${e(item.no)} 题 · ${e(item.type)}</p><p>${e(item.note)}</p>${question.template ? `<pre class="py-pre"><code>${e(question.template)}</code></pre>` : ''}</div>`).join('')
}

// O/P 两套老师提供的模拟卷：1–2 编程填空、3–4 基本编程、5–6 综合应用。
function questionType(question) {
  const exam = question.exam?.[0]
  if (exam) return { label: exam.type + '题', source: question.exam.map(item => item.paper + '卷第' + item.no + '题').join(' / '), confirmed: true }
  // 其他题仅按模拟卷各章的命题分布归类，非正式考试题型。
  return { label: '参考：' + (question.chapter >= 6 ? '综合应用题' : '基本编程题'), source: '', confirmed: false }
}

function typeBadge(question) {
  const type = questionType(question)
  return `<small class="py-type${type.confirmed ? ' is-confirmed' : ''}">${e(type.label)}${type.source ? ' · ' + e(type.source) : ''}</small>`
}

function codeHref(id = '', memorize = false) {
  return '#code' + (id || memorize ? '/' + e(id) : '') + (memorize ? '/memorize' : '')
}

function modeHtml(id, memorize, count, total) {
  return `<section class="py-card py-mode-card" aria-label="编程题学习模式">
    <nav class="py-modes" aria-label="切换学习模式">
      <a href="${codeHref(id)}" ${!memorize ? 'aria-current="page"' : ''}>编程实操</a>
      <a href="${codeHref(id, true)}" ${memorize ? 'aria-current="page"' : ''}>背题模式</a>
    </nav>
    ${memorize ? `<p class="py-type-note">已浏览 <span data-flow="${count}" data-flow-key="py-seen">${count}</span> / ${total} 题 · 直接看参考程序与讲解，不计入实操成绩。</p>` : '<p class="py-type-note">独立编写、运行与判题；切换背题模式不会改变草稿或通过记录。</p>'}
  </section>`
}

function listHtml(bank, currentId, passed, memorize = false) {
  const chapters = []
  for (const q of bank.questions) {
    let group = chapters.find(item => item.chapter === q.chapter)
    if (!group) chapters.push(group = { chapter: q.chapter, title: q.chapterTitle, items: [] })
    group.items.push(q)
  }
  return `<aside id="study-sidebar" class="py-nav" aria-label="编程题目">${chapters.map(group => `<section><h2>${e(group.title)}</h2>${group.items.map(q => `<a href="${codeHref(q.id, memorize)}" class="py-nav-item${q.id === currentId ? ' is-current' : ''}${passed[q.id] ? (memorize ? ' is-seen' : ' is-pass') : ''}" ${q.id === currentId ? 'aria-current="page"' : ''}><span>${e(q.no)}</span><div class="py-nav-label"><div>${e(q.title)}</div>${typeBadge(q)}${memorize && passed[q.id] ? '<small class="py-seen-label">已浏览</small>' : ''}</div></a>`).join('')}</section>`).join('')}</aside>`
}

export function pythonHome(bank, passed = {}, memorize = false) {
  const next = memorize ? bank.questions.find(q => !passed[q.id]) || bank.questions[0] : bank.questions[0]
  const count = bank.questions.filter(q => passed[q.id]).length
  return `<div class="page py-lab" data-kind="code">
    <section class="page-head"><div class="page-art" aria-hidden="true"></div>
      <div class="container">${sidebarTitle(memorize ? '编程题 · 背题模式' : '编程实操')}
      <p class="page-summary">Python语言程序设计 · 第2–7章 · ${bank.questions.length} 题</p></div>
    </section>
    <div class="container py-layout">
      ${listHtml(bank, '', passed, memorize)}
      <div class="py-main">
        ${modeHtml('', memorize, count, bank.questions.length)}
        <section class="py-card">
          <h2>O / P 模拟卷题型分布</h2>
          <p>两套试卷均为 90 分钟、100 分：选择题 20 道 × 1 分；编程填空题 2 道 × 10 分；基本编程题 2 道 × 15 分；综合应用题 2 道 × 15 分。</p>
          <p class="py-type-note">35 道编程复习题中，标有 O/P 卷题号的 12 道已与原模拟卷核对；其余题目按相近章节题型标为「参考」，不保证实际考卷题型。</p>
        </section>
        <section class="py-card">
          <h2>${memorize ? '直接背参考程序' : '从第 2 章第 1 题开始'}</h2>
          <p>${memorize ? '每题直接展示标准参考程序、示例输入输出与彩色讲解。可按目录跳转，也可连续浏览。' : '每题都可以自己写代码、真正运行，并按题意检查。编程填空题会预先放入考试时的挖空程序，其余题目请自行输入。'}</p>
          <p><a class="button button--primary" href="${codeHref(next.id, memorize)}">${memorize ? (count && count < bank.questions.length ? '继续背题' : '开始背题') : '开始第 1 题'} ${icon('chevron-right')}</a></p>
        </section>
      </div>
    </div>
  </div>`
}

export function pythonQuestion(bank, question, state) {
  const index = bank.questions.findIndex(item => item.id === question.id)
  const prev = bank.questions[index - 1]
  const next = bank.questions[index + 1]
  const memorize = Boolean(state.memorize)
  const progress = state.passed || {}
  const count = bank.questions.filter(q => progress[q.id]).length
  const code = state.code ?? (question.template || '')
  const sampleIn = (question.sampleInputs || []).length ? question.sampleInputs.join('\n') : '（本题不需要输入）'
  const sampleOut = [question.sampleOutput || '', question.sampleFiles ? Object.entries(question.sampleFiles).map(([name, text]) => `${name}：\n${text}`).join('\n') : ''].filter(Boolean).join('\n')
  return `<div class="page py-lab" data-kind="code">
    <section class="page-head"><div class="page-art" aria-hidden="true"></div>
      <div class="container">${sidebarTitle(question.title)}
      <p class="page-summary">${e(question.chapterTitle)} · 第 ${e(question.no)} 题 · ${e(questionType(question).label)}</p></div>
    </section>
    <div class="container py-layout">
      ${listHtml(bank, question.id, progress, memorize)}
      <div class="py-main">
        ${modeHtml(question.id, memorize, count, bank.questions.length)}
        ${memorize ? `<div class="py-pager py-memo-top"><a class="button button--secondary" href="${codeHref('', true)}">题目目录</a><span>第 <span data-flow="${index + 1}" data-flow-key="py-index">${index + 1}</span> / ${bank.questions.length} 题</span>${next ? `<a class="button button--primary" href="${codeHref(next.id, true)}" data-study-nav="next" aria-keyshortcuts="ArrowRight" title="快捷键 →">下一题</a>` : ''}</div>` : ''}
        <section class="py-card" aria-labelledby="py-stem-title">
          <h2 id="py-stem-title">题目</h2>
          <div class="py-type-row">${typeBadge(question)}${question.exam?.length ? '' : '<small class="py-type-note">依据模拟卷题型分布归类，实际考试以老师公布为准。</small>'}</div>
          <div class="py-stem">${e(question.stem).replace(/\n/g, '<br>')}</div>
          ${question.formula ? `<p class="py-formula">${e(question.formula)}</p>` : ''}
          ${(question.tables || []).map(tableHtml).join('')}
          ${examHtml(question)}
        </section>
        ${memorize ? '' : `<section class="py-card" aria-labelledby="py-edit-title">
          <h2 id="py-edit-title">编写并运行</h2>
          <label class="py-label" for="py-code">代码 · 回车自动缩进（Tab 缩进，Shift + Tab 反缩进）</label>
          <textarea id="py-code" class="py-code" spellcheck="false" autocomplete="off" autocapitalize="off">${e(code)}</textarea>
          <p class="py-warn" id="py-warn" hidden></p>
          <div class="py-keys" aria-label="代码快捷输入">${KEYS.map(([label, value]) => `<button type="button" data-action="py-insert" data-value="${e(value)}">${e(label)}</button>`).join('')}<button type="button" data-action="py-outdent">反缩进</button></div>
          <div class="py-actions">
            <button class="button button--primary" type="button" data-action="py-run">运行</button>
            <button class="button button--secondary" type="button" data-action="py-grade">判题</button>
            <button class="button button--ghost" type="button" data-action="py-reset">恢复初始代码</button>
          </div>
          <div class="py-io" id="py-io" ${state.needInput ? '' : 'hidden'}>
            <label class="py-label" for="py-stdin">${e(state.prompt || '请输入')}</label>
            <div class="py-stdin-row"><input id="py-stdin" type="text" autocomplete="off"><button class="button button--primary" type="button" data-action="py-send">确定</button></div>
          </div>
          <pre class="py-out" id="py-out" tabindex="0">${e(state.output || '')}</pre>
          ${state.diagnosis ? `<div class="py-diag${state.passedNow ? ' is-pass' : ''}" id="py-diag" tabindex="-1">${e(state.diagnosis)}</div>` : ''}
        </section>`}
        <section class="py-card" aria-labelledby="py-ref-title">
          <h2 id="py-ref-title">标准参考程序</h2>
          ${memorize ? '' : `<button class="button button--secondary py-ref-toggle" type="button" data-action="py-ref-toggle" aria-expanded="${state.refOpen ? 'true' : 'false'}">${state.refOpen ? '收起参考程序' : '查看参考程序'}</button>`}
          ${(memorize || state.refOpen) ? `<div class="py-ref-body">
          <pre class="py-pre"><code>${e(question.reference)}</code></pre>
          <p class="py-sample-label">示例输入</p>
          <pre class="py-pre"><code>${e(sampleIn)}</code></pre>
          <p class="py-sample-label">运行输出</p>
          <pre class="py-pre"><code>${e(sampleOut || '（无屏幕输出）')}</code></pre>
          </div>` : ''}
        </section>
        <section class="py-card" aria-labelledby="py-teach-title">
          <h2 id="py-teach-title">讲解</h2>
          ${question.newPoints ? `<p class="py-new">本题新增：${e(question.newPoints)}</p>` : ''}
          ${question.teach.map(p => `<p class="quiz-why-p">${formatAnnotated(p)}</p>`).join('')}
        </section>
        <div class="py-pager">
          ${prev ? `<a class="button button--secondary" href="${codeHref(prev.id, memorize)}" data-study-nav="prev" aria-keyshortcuts="ArrowLeft" title="快捷键 ←">上一题</a>` : '<span></span>'}
          ${next ? `<a class="button button--primary" href="${codeHref(next.id, memorize)}" data-study-nav="next" aria-keyshortcuts="ArrowRight" title="快捷键 →">下一题</a>` : `<a class="button button--secondary" href="${codeHref('', memorize)}">返回目录</a>`}
        </div>
      </div>
    </div>
  </div>`
}

export function pythonError(message) {
  return `<div class="container state-screen"><div class="empty"><p class="empty-title">编程实操暂时打不开</p><p class="empty-text">${e(message)}</p><button class="button button--primary" type="button" data-action="py-reload">重试</button></div></div>`
}
