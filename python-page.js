import { runPython, getRuntime } from './python-run.js?v=20270101-15'
import { gradeQuestion, testsFor, inputPlans, findChinesePunctuation, chooseGradedRun, caseLooksRight } from './python-grade.js?v=20270101-15'
import { pythonHome, pythonQuestion, pythonError } from './python-view.js?v=20270101-15'

const DRAFT_KEY = 'python-code'
const PASS_KEY = 'python-pass'
const MEMORIZE_KEY = 'python-memorized'
// Only 4-2 had a wrong reference answer. Preserve old data; require a fresh pass for that corrected item.
const THIEF_REVIEW_KEY = 'python-pass-4-2-source-v2'

export function initialPython() {
  return { id: '', memorize: false, code: '', output: '', diagnosis: '', passedNow: false, needInput: false, prompt: '', pendingInputs: [], busy: false, refOpen: false }
}

function readStore(key, fallback) {
  try { return JSON.parse(localStorage.getItem('xueshiban:' + key)) ?? fallback } catch { return fallback }
}
function writeStore(key, value) {
  try { localStorage.setItem('xueshiban:' + key, JSON.stringify(value)) } catch { /* ignore quota */ }
}

export function loadDrafts() { return readStore(DRAFT_KEY, {}) }
export function loadPassed() {
  const passed = readStore(PASS_KEY, {})
  if (passed['4-2'] && !readStore(THIEF_REVIEW_KEY, false)) delete passed['4-2']
  return passed
}
export function loadMemorized() {
  const seen = readStore(MEMORIZE_KEY, {})
  return seen && typeof seen === 'object' && !Array.isArray(seen) ? seen : {}
}
export function markMemorized(id) {
  const seen = loadMemorized()
  if (!seen[id]) { seen[id] = true; writeStore(MEMORIZE_KEY, seen) }
}
export function saveDraft(id, code) {
  const drafts = loadDrafts()
  drafts[id] = code
  writeStore(DRAFT_KEY, drafts)
}
export function savePassed(id) {
  const passed = readStore(PASS_KEY, {})
  passed[id] = true
  writeStore(PASS_KEY, passed)
  if (id === '4-2') writeStore(THIEF_REVIEW_KEY, true)
}

export async function loadPythonBank() {
  const response = await fetch('./python-data.json?v=20270101-15')
  if (!response.ok) throw new Error('题目加载失败，请检查网络。')
  return response.json()
}

export function questionById(bank, id) {
  return bank.questions.find(item => item.id === id) || null
}

export function starterCode(question, drafts) {
  if (drafts[question.id] != null) return drafts[question.id]
  return question.template || ''
}

export function renderPython(bank, state) {
  if (!bank) return pythonError('题目还没有加载完成。')
  const passed = state.memorize ? loadMemorized() : loadPassed()
  if (!state.id) return pythonHome(bank, passed, state.memorize)
  const question = questionById(bank, state.id)
  if (!question) return pythonError('没有找到这道题。')
  return pythonQuestion(bank, question, { ...state, passed })
}

// Keep the independently scrolling question index stable while the detail is rerendered.
export function renderPythonInto(root, bank, state) {
  const previous = root.querySelector('.py-nav')
  const top = previous?.scrollTop
  const left = previous?.scrollLeft
  root.innerHTML = renderPython(bank, state)
  const nav = root.querySelector('.py-nav')
  if (nav && top != null) {
    nav.scrollTop = top
    nav.scrollLeft = left
  }
}

function currentCode() {
  return document.querySelector('#py-code')?.value ?? ''
}

const INDENT = '    '

// Lex the prefix, ignoring comments and quoted strings; a colon within a
// string, slice or dictionary is not a Python suite opener.
export function pythonNewline(code, cursor) {
  const before = code.slice(0, cursor)
  const current = before.slice(before.lastIndexOf('\n') + 1)
  const indent = current.match(/^[ \t]*/)[0]
  const stack = []
  let quote = '', triple = false, escaped = false, comment = false
  let last = '', lineStart = 0, currentIndent = '', logicalIndent = '', logicalStart = true
  for (let i = 0; i < before.length; i++) {
    const ch = before[i]
    if (ch === '\n') {
      comment = false
      currentIndent = ''
      lineStart = i + 1
      if (!quote && !stack.length && last !== '\\') { last = ''; logicalStart = true }
      escaped = false
      continue
    }
    if (i === lineStart) currentIndent = before.slice(i).match(/^[ \t]*/)[0]
    if (comment) continue
    if (quote) {
      if (escaped) { escaped = false; continue }
      if (ch === '\\') { escaped = true; continue }
      if (ch === quote && (!triple || before.slice(i, i + 3) === quote.repeat(3))) {
        if (triple) i += 2
        quote = ''; triple = false; last = 'string'
      }
      continue
    }
    if (ch === '#') { comment = true; continue }
    if (/\s/.test(ch)) continue
    if (logicalStart) { logicalIndent = currentIndent; logicalStart = false }
    if (ch === '"' || ch === "'") {
      quote = ch
      triple = before.slice(i, i + 3) === ch.repeat(3)
      if (triple) i += 2
      last = 'string'
      continue
    }
    if ('([{'.includes(ch)) {
      // Continuation indentation: match the opener line, adding one level.
      stack.push({indent: currentIndent})
    } else if (')]}'.includes(ch) && stack.length) stack.pop()
    last = ch
  }
  if (quote) return '\n' + indent
  if (stack.length) {
    const base = stack[stack.length - 1].indent + INDENT
    return '\n' + (indent.length >= base.length ? indent : base)
  }
  if (last === ':') return '\n' + logicalIndent + INDENT
  if (last === '\\') return '\n' + logicalIndent + INDENT
  // An explicit block-ending statement behaves like IDLE: one level out.
  if (/^\s*(return|raise|break|continue|pass)\b/.test(current) && indent.length) {
    return '\n' + indent.slice(0, Math.max(0, indent.length - (indent.endsWith('\t') ? 1 : (indent.length % 4 || 4))))
  }
  return '\n' + (last && logicalIndent !== indent ? logicalIndent : indent)
}

export function pythonBackspace(code, start, end = start) {
  if (start !== end || !start) return null
  const prefix = code.slice(code.lastIndexOf('\n', start - 1) + 1, start)
  if (!/^[ \t]+$/.test(prefix)) return null
  const count = prefix.endsWith('\t') ? 1 : Math.min(prefix.match(/ *$/)[0].length, prefix.length % 4 || 4)
  return {start: start - count, end, text: ''}
}

export function pythonIndent(code, start, end = start) {
  const lineStart = start === 0 ? 0 : code.lastIndexOf('\n', start - 1) + 1
  const prefix = code.slice(lineStart, start)
  if (start === end || !code.slice(start, end).includes('\n')) {
    const spaces = /^[ ]*$/.test(prefix) ? 4 - prefix.length % 4 : 4
    if (start === end) return {start, end, text: ' '.repeat(spaces)}
    // Indent a selected line without deleting the user's selection.
    return {start:lineStart, end:lineStart, text:INDENT, selectionStart:start+4, selectionEnd:end+4}
  }
  const selectionEnd = code[end - 1] === '\n' ? end - 1 : end
  const lineEnd = code.indexOf('\n', selectionEnd)
  const stop = lineEnd === -1 ? code.length : lineEnd
  const lines = code.slice(lineStart, stop).split('\n')
  const text = lines.map(line => INDENT + line).join('\n')
  return {start:lineStart, end:stop, text, selectionStart:start+4, selectionEnd:end+4*lines.length}
}

export function pythonOutdent(code, start, end = start) {
  const lineStart = start === 0 ? 0 : code.lastIndexOf('\n', start - 1) + 1
  const selectionEnd = start !== end && code[end - 1] === '\n' ? end - 1 : end
  const lineEnd = code.indexOf('\n', selectionEnd)
  const stop = lineEnd === -1 ? code.length : lineEnd
  const original = code.slice(lineStart, stop)
  const lines = original.split('\n')
  const dropped = lines.map(line => line.match(/^(?: {1,4}|\t)/)?.[0].length || 0)
  if (!dropped.some(Boolean)) return null
  const text = lines.map((line, i) => line.slice(dropped[i])).join('\n')
  const adjust = pos => {
    const upto = code.slice(lineStart, pos).split('\n')
    const i = upto.length - 1
    const count = dropped.slice(0, i).reduce((a, b) => a + b, 0) + Math.min(upto[i].length, dropped[i] || 0)
    return pos - count
  }
  return {start: lineStart, end: stop, text, selectionStart: adjust(start), selectionEnd: adjust(end)}
}

function applyEditorEdit(area, edit) {
  area.setRangeText(edit.text, edit.start, edit.end, 'end')
  if (edit.selectionStart != null) area.setSelectionRange(edit.selectionStart, edit.selectionEnd)
  area.dispatchEvent(new Event('input', {bubbles: true}))
}

export function outdentCode() {
  const area = document.querySelector('#py-code')
  if (!area) return
  const edit = pythonOutdent(area.value, area.selectionStart, area.selectionEnd)
  if (edit) applyEditorEdit(area, edit)
  area.focus()
}

export function bindPythonEditor(state, onChange) {
  if (state.memorize) return
  const area = document.querySelector('#py-code')
  if (!area) return
  const warn = document.querySelector('#py-warn')
  const refreshWarn = () => {
    const hits = findChinesePunctuation(area.value)
    if (!warn) return
    if (!hits.length) { warn.hidden = true; warn.textContent = ''; return }
    warn.hidden = false
    warn.textContent = `第 ${hits[0].line} 行有中文标点“${hits[0].char}”，请改成英文符号。`
  }
  area.addEventListener('input', () => {
    state.code = area.value
    if (state.id) saveDraft(state.id, area.value)
    refreshWarn()
    onChange?.()
  })
  const newline = () => ({start:area.selectionStart, end:area.selectionEnd, text:pythonNewline(area.value, area.selectionStart)})
  area.addEventListener('keydown', event => {
    if (event.isComposing || event.ctrlKey || event.metaKey || event.altKey) return
    const start = area.selectionStart
    const end = area.selectionEnd
    let edit = null
    if (event.key === 'Enter') edit = newline()
    else if (event.key === 'Tab') {
      event.preventDefault()
      edit = event.shiftKey ? pythonOutdent(area.value, start, end) : pythonIndent(area.value, start, end)
    } else if (event.key === 'Backspace') edit = pythonBackspace(area.value, start, end)
    if (edit) { event.preventDefault(); applyEditorEdit(area, edit) }
  })
  // Mobile soft keyboards may emit beforeinput without a physical keydown.
  area.addEventListener('beforeinput', event => {
    if (event.isComposing || !event.cancelable) return
    const edit = ['insertLineBreak', 'insertParagraph'].includes(event.inputType)
      ? newline()
      : event.inputType === 'deleteContentBackward'
        ? pythonBackspace(area.value, area.selectionStart, area.selectionEnd)
        : null
    if (edit) { event.preventDefault(); applyEditorEdit(area, edit) }
  })
  refreshWarn()
}

export function insertCode(text) {
  const area = document.querySelector('#py-code')
  if (!area) return
  const start = area.selectionStart
  const end = area.selectionEnd
  if (text === INDENT) { applyEditorEdit(area, pythonIndent(area.value, start, end)); area.focus(); return }
  area.setRangeText(text, start, end, 'end')
  area.focus()
  area.dispatchEvent(new Event('input'))
}

async function runOnce(code, inputs, interactive) {
  return runPython(code, { inputs, interactive, echoInput: true })
}

export async function runInteractive(state, question) {
  const code = currentCode()
  state.code = code
  state.diagnosis = ''
  state.passedNow = false
  state.output = '正在准备运行环境…'
  paintOutput(state)
  await getRuntime()
  state.pendingInputs = state.pendingInputs || []
  const result = await runOnce(code, state.pendingInputs, true)
  if (result.needInput) {
    state.needInput = true
    state.prompt = result.prompt || '请输入'
    state.output = result.stdout || ''
    paintAll(state)
    const stdin = document.querySelector('#py-stdin')
    if (stdin) { stdin.value = ''; stdin.focus() }
    return
  }
  state.needInput = false
  state.prompt = ''
  state.pendingInputs = []
  state.output = (result.stdout || '') + (result.stderr && !result.ok ? '\n' + result.stderr : '')
  if (result.files?.['file2.txt']) state.output += `\n[D:\\file2.txt]\n${result.files['file2.txt']}`
  if (result.files?.['file3.txt']) state.output += `\n[D:\\file3.txt]\n${result.files['file3.txt']}`
  if (!result.ok) {
    const { diagnoseRuntime } = await import('./python-grade.js?v=20270101-15')
    state.diagnosis = diagnoseRuntime(result.error || result.stderr, code)
  }
  paintAll(state)
}

export async function sendInteractiveInput(state, question) {
  const box = document.querySelector('#py-stdin')
  const value = box?.value ?? ''
  if (box) box.value = ''
  state.pendingInputs = [...(state.pendingInputs || []), value]
  await runInteractive(state, question)
}

async function runForGrade(question, index, code, inputs) {
  const plans = inputPlans(question, { inputs })
  const attempts = []
  for (const plan of plans) {
    const run = await runPython(code, { inputs: plan, interactive: false, echoInput: false })
    attempts.push(run)
    if (caseLooksRight(question, index, run)) break
  }
  return chooseGradedRun(question, index, attempts)
}

export async function gradeCurrent(state, question) {
  const code = currentCode()
  state.code = code
  state.needInput = false
  state.output = '正在按题意检查…'
  state.diagnosis = ''
  paintOutput(state)
  await getRuntime()
  const tests = testsFor(question)
  const runs = []
  for (const [index, test] of tests.entries()) {
    runs.push(await runForGrade(question, index, code, test.inputs || []))
  }
  const result = gradeQuestion(question, code, runs)
  state.passedNow = result.pass
  state.diagnosis = result.message
  state.output = runs.map((run, index) => {
    const files = `${run.files?.['file2.txt'] ? `\n[D:\\file2.txt]\n${run.files['file2.txt']}` : ''}${run.files?.['file3.txt'] ? `\n[D:\\file3.txt]\n${run.files['file3.txt']}` : ''}`
    return `第 ${index + 1} 组检查\n${run.stdout || '（无屏幕输出）'}${files}`
  }).join('\n\n')
  if (result.pass) savePassed(question.id)
  paintAll(state)
}

function paintOutput(state) {
  const out = document.querySelector('#py-out')
  if (out) out.textContent = state.output || ''
}

function paintFailure(state) {
  paintAll(state)
}

function paintAll(state) {
  paintOutput(state)
  const io = document.querySelector('#py-io')
  if (io) io.hidden = !state.needInput
  const label = io?.querySelector('label')
  if (label && state.prompt) label.textContent = state.prompt
  let diag = document.querySelector('#py-diag')
  if (state.diagnosis) {
    if (!diag) {
      diag = document.createElement('div')
      diag.id = 'py-diag'
      diag.tabIndex = -1
      document.querySelector('#py-out')?.after(diag)
    }
    diag.className = 'py-diag' + (state.passedNow ? ' is-pass' : '')
    diag.textContent = state.diagnosis
    diag.focus({ preventScroll: true })
  } else if (diag) diag.remove()
}

export function resetQuestion(state, question) {
  const drafts = loadDrafts()
  delete drafts[question.id]
  writeStore(DRAFT_KEY, drafts)
  state.code = question.template || ''
  state.output = ''
  state.diagnosis = ''
  state.passedNow = false
  state.needInput = false
  state.pendingInputs = []
}
