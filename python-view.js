import { escapeHtml as e } from './domain.js?v=20261225-14'
import { formatAnnotated } from './student-view.js?v=20261225-14'
import { icon } from './icons.js?v=20261225-14'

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

function listHtml(bank, currentId, passed) {
  const chapters = []
  for (const q of bank.questions) {
    let group = chapters.find(item => item.chapter === q.chapter)
    if (!group) chapters.push(group = { chapter: q.chapter, title: q.chapterTitle, items: [] })
    group.items.push(q)
  }
  return `<aside class="py-nav" aria-label="编程题目">${chapters.map(group => `<section><h2>${e(group.title)}</h2>${group.items.map(q => `<a href="#code/${e(q.id)}" class="py-nav-item${q.id === currentId ? ' is-current' : ''}${passed[q.id] ? ' is-pass' : ''}" ${q.id === currentId ? 'aria-current="page"' : ''}><span>${e(q.no)}</span>${e(q.title)}</a>`).join('')}</section>`).join('')}</aside>`
}

export function pythonHome(bank, passed = {}) {
  return `<div class="page py-lab" data-kind="code">
    <section class="page-head"><div class="page-art" aria-hidden="true"></div>
      <div class="container"><h1 class="page-title">编程实操</h1>
      <p class="page-summary">Python语言程序设计 · 第2–7章 · ${bank.questions.length} 题</p></div>
    </section>
    <div class="container py-layout">
      ${listHtml(bank, '', passed)}
      <div class="py-main">
        <section class="py-card">
          <h2>从第 2 章第 1 题开始</h2>
          <p>每题都可以自己写代码、真正运行，并按题意检查。编程填空题会预先放入考试时的挖空程序，其余题目请自行输入。</p>
          <p><a class="button button--primary" href="#code/${e(bank.questions[0].id)}">开始第 1 题 ${icon('chevron-right')}</a></p>
        </section>
      </div>
    </div>
  </div>`
}

export function pythonQuestion(bank, question, state) {
  const index = bank.questions.findIndex(item => item.id === question.id)
  const prev = bank.questions[index - 1]
  const next = bank.questions[index + 1]
  const code = state.code ?? (question.template || '')
  const sampleIn = (question.sampleInputs || []).length ? question.sampleInputs.join('\n') : '（本题不需要输入）'
  const sampleOut = [question.sampleOutput || '', question.sampleFiles ? Object.entries(question.sampleFiles).map(([name, text]) => `${name}：\n${text}`).join('\n') : ''].filter(Boolean).join('\n')
  return `<div class="page py-lab" data-kind="code">
    <section class="page-head"><div class="page-art" aria-hidden="true"></div>
      <div class="container"><h1 class="page-title">${e(question.title)}</h1>
      <p class="page-summary">${e(question.chapterTitle)} · 第 ${e(question.no)} 题${question.kind === 'fill' ? ' · 编程填空' : ''}</p></div>
    </section>
    <div class="container py-layout">
      ${listHtml(bank, question.id, state.passed || {})}
      <div class="py-main">
        <section class="py-card" aria-labelledby="py-stem-title">
          <h2 id="py-stem-title">题目</h2>
          <div class="py-stem">${e(question.stem).replace(/\n/g, '<br>')}</div>
          ${question.formula ? `<p class="py-formula">${e(question.formula)}</p>` : ''}
          ${(question.tables || []).map(tableHtml).join('')}
          ${examHtml(question)}
        </section>
        <section class="py-card" aria-labelledby="py-edit-title">
          <h2 id="py-edit-title">编写并运行</h2>
          <label class="py-label" for="py-code">代码</label>
          <textarea id="py-code" class="py-code" spellcheck="false" autocomplete="off" autocapitalize="off">${e(code)}</textarea>
          <p class="py-warn" id="py-warn" hidden></p>
          <div class="py-keys" aria-label="代码快捷输入">${KEYS.map(([label, value]) => `<button type="button" data-action="py-insert" data-value="${e(value)}">${e(label)}</button>`).join('')}</div>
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
        </section>
        <section class="py-card" aria-labelledby="py-ref-title">
          <h2 id="py-ref-title">标准参考程序</h2>
          <button class="button button--secondary py-ref-toggle" type="button" data-action="py-ref-toggle" aria-expanded="${state.refOpen ? 'true' : 'false'}">${state.refOpen ? '收起参考程序' : '查看参考程序'}</button>
          ${state.refOpen ? `<div class="py-ref-body">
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
          ${prev ? `<a class="button button--secondary" href="#code/${e(prev.id)}">上一题</a>` : '<span></span>'}
          ${next ? `<a class="button button--primary" href="#code/${e(next.id)}">下一题</a>` : '<a class="button button--secondary" href="#code">返回目录</a>'}
        </div>
      </div>
    </div>
  </div>`
}

export function pythonError(message) {
  return `<div class="container state-screen"><div class="empty"><p class="empty-title">编程实操暂时打不开</p><p class="empty-text">${e(message)}</p><button class="button button--primary" type="button" data-action="py-reload">重试</button></div></div>`
}
