import { runPython, getRuntime } from './python-run.js?v=20261228-3'
import { gradeQuestion, testsFor, inputPlans, findChinesePunctuation, chooseGradedRun, caseLooksRight } from './python-grade.js?v=20261228-3'
import { pythonHome, pythonQuestion, pythonError } from './python-view.js?v=20261228-3'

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
  const response = await fetch('./python-data.json?v=20261228-3')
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
  area.addEventListener('keydown', event => {
    if (event.key !== 'Tab') return
    event.preventDefault()
    const start = area.selectionStart
    const end = area.selectionEnd
    area.setRangeText('    ', start, end, 'end')
    area.dispatchEvent(new Event('input'))
  })
  refreshWarn()
}

export function insertCode(text) {
  const area = document.querySelector('#py-code')
  if (!area) return
  const start = area.selectionStart
  const end = area.selectionEnd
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
    const { diagnoseRuntime } = await import('./python-grade.js?v=20261228-3')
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
