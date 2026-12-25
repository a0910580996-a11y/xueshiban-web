import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, mkdtempSync, writeFileSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { spawnSync } from 'node:child_process'
import { gradeQuestion, testsFor, diagnoseRuntime, findChinesePunctuation, inputPlans } from '../python-grade.js'
import { pythonQuestion, pythonHome } from '../python-view.js'
import { quizView } from '../student-view.js'
import { initialQuiz, quizScope } from '../quiz.js'

const bank = JSON.parse(readFileSync(new URL('../python-data.json', import.meta.url), 'utf8'))
const filesRoot = new URL('../python-files/', import.meta.url)

function mapCode(code, cwd) {
  return String(code)
    .replaceAll('D:\\P\\ihad.txt', join(cwd, 'ihad.txt'))
    .replaceAll('D:\\O\\result.txt', join(cwd, 'result.txt'))
    .replaceAll('D:\\ihad.txt', join(cwd, 'ihad.txt'))
    .replaceAll('D:\\result.txt', join(cwd, 'result.txt'))
    .replaceAll('D:\\file1.txt', join(cwd, 'file1.txt'))
    .replaceAll('D:\\file2.txt', join(cwd, 'file2.txt'))
    .replaceAll('D:\\file3.txt', join(cwd, 'file3.txt'))
}

function runLocal(code, inputs) {
  const cwd = mkdtempSync(join(tmpdir(), 'py-lab-'))
  for (const name of ['file1.txt', 'ihad.txt', 'result.txt']) {
    writeFileSync(join(cwd, name), readFileSync(new URL(name, filesRoot)))
  }
  const plans = inputPlans({}, { inputs })
  let last
  for (const plan of plans) {
    const result = spawnSync('python3', ['-c', mapCode(code, cwd)], {
      input: plan.join('\n') + (plan.length ? '\n' : ''),
      encoding: 'utf8',
      cwd,
      timeout: 15000
    })
    last = {
      ok: result.status === 0,
      stdout: result.stdout || '',
      stderr: result.stderr || '',
      error: result.stderr || '',
      files: {
        'file2.txt': existsSync(join(cwd, 'file2.txt')) ? readFileSync(join(cwd, 'file2.txt'), 'utf8') : null,
        'file3.txt': existsSync(join(cwd, 'file3.txt')) ? readFileSync(join(cwd, 'file3.txt'), 'utf8') : null
      }
    }
    if (last.ok) return last
    if (!/EOFError|没有更多输入/.test(last.error)) return last
  }
  return last
}

function gradeCode(question, code) {
  const runs = testsFor(question).map(item => runLocal(code, item.inputs || []))
  return { result: gradeQuestion(question, code, runs), runs }
}

test('编程题库共 35 题，章节题号连续，填空题带原始模板', () => {
  assert.equal(bank.questions.length, 35)
  assert.deepEqual(bank.questions.map(q => q.id), [
    '2-1','2-2','2-3','2-4','2-5','2-6','2-7',
    '3-1','3-2','3-3','3-4','3-5','3-6','3-7','3-8','3-9','3-10','3-11','3-12',
    '4-1','4-2','4-3','4-4','5-1','5-2','5-3','5-4','6-1','6-2','6-3','6-4','7-1','7-2','7-3','7-4'
  ])
  const fills = bank.questions.filter(q => q.kind === 'fill')
  assert.deepEqual(fills.map(q => q.id), ['2-4', '3-3', '3-4', '3-5'])
  for (const q of fills) {
    assert.match(q.template, /请在此补充/)
    assert.ok(q.framework?.length)
  }
  assert.match(bank.questions.find(q => q.id === '2-4').template, /请输入角度/)
  assert.match(bank.questions.find(q => q.id === '3-3').template, /年是闰年/)
  assert.match(bank.questions.find(q => q.id === '3-4').template, /请输入n的值/)
  assert.match(bank.questions.find(q => q.id === '3-5').template, /1~100以内所有3的倍数的和为/)
})

test('每道参考程序能在本地 Python 3 跑通并通过判题', () => {
  for (const question of bank.questions) {
    const { result, runs } = gradeCode(question, question.reference)
    assert.equal(result.pass, true, `${question.id} 参考程序未通过：${result.message}\n${runs.map(r => r.stderr || r.stdout).join('\n---\n')}`)
  }
})

test('等价写法和明显错答应分别判对、判错并给出中文诊断', () => {
  const q21 = bank.questions.find(q => q.id === '2-1')
  const alt = `a=int(input())
b=int(input())
c=int(input())
print(a*0.4+b*0.3+c*0.3)`
  assert.equal(gradeCode(q21, alt).result.pass, true)

  const wrong = `print(100)`
  const bad = gradeCode(q21, wrong).result
  assert.equal(bad.pass, false)
  assert.match(bad.message, /input|写死|计算/)

  const q24 = bank.questions.find(q => q.id === '2-4')
  const broken = q24.template
  const fillBad = gradeCode(q24, broken).result
  assert.equal(fillBad.pass, false)
  assert.match(fillBad.message, /请在此补充|框架|挖空|还没有/)

  const rewritten = `import math
x=float(input("请输入角度："))
print(math.sin(x))`
  const frame = gradeCode(q24, rewritten).result
  assert.equal(frame.pass, false)
  assert.match(frame.message, /框架/)

  const filled = `#注意：做程序填空题请删除答题位置的注释文字，并书写题目所要求实现功能的代码
import math
x=float(input("请输入角度："))
y=math.sin(x*math.pi/180)
print("x=",x,"sin(x)=",y)`
  assert.equal(gradeCode(q24, filled).result.pass, true)

  const indent = `s=float(input())
if s>=90:
print("A")`
  const syn = runLocal(indent, ['95'])
  assert.equal(syn.ok, false)
  assert.match(diagnoseRuntime(syn.error, indent), /缩进|第 \d+ 行/)

  const cn = findChinesePunctuation('print（1）')
  assert.equal(cn[0].char, '（')
})

test('讲解标注成对，页面含题目、参考程序和讲解三块', () => {
  for (const q of bank.questions) {
    const blob = q.teach.join('\n')
    assert.equal((blob.match(/⟦/g) || []).length, (blob.match(/⟧/g) || []).length, q.id)
    assert.equal((blob.match(/⟪/g) || []).length, (blob.match(/⟫/g) || []).length, q.id)
    assert.ok(q.teach.length >= 3, q.id)
    const html = pythonQuestion(bank, q, { code: q.template || '', passed: {} })
    assert.match(html, />题目</)
    assert.match(html, /标准参考程序/)
    assert.match(html, />讲解</)
    assert.doesNotMatch(html, /原参考答案已更正|进度保存在当前浏览器/)
    assert.doesNotMatch(html, /\sstyle=/)
  }
  const home = pythonHome(bank, {})
  assert.match(home, /编程实操/)
  assert.match(home, /#code\/2-1/)
})

test('刷题页 Python 科目提供编程实操入口，且不改选择题数据', () => {
  const catalog = JSON.parse(readFileSync(new URL('../quiz-data.json', import.meta.url), 'utf8'))
  const html = quizView(catalog, quizScope(catalog, initialQuiz()), false)
  assert.match(html, /href="#code"/)
  assert.match(html, /编程实操/)
  assert.equal(catalog.find(c => c.id === 'python').files.find(f => f.id === 'book').ids.length, 130)
})
