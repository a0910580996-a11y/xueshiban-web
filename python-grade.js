// Grade student Python against problem intent, not a single reference wording.
const CN_PUNCT = /[，。；：？！（）【】《》“”‘’、]/

export function findChinesePunctuation(code) {
  const hits = []
  String(code).split('\n').forEach((line, index) => {
    const noComment = line.replace(/#.*$/, '')
    const stripped = noComment.replace(/(['"]).*?\1/g, '')
    const match = stripped.match(CN_PUNCT)
    if (match) hits.push({ line: index + 1, char: match[0], text: line })
  })
  return hits
}

export function normalizeOutput(text) {
  return String(text || '')
    .replace(/\r\n/g, '\n')
    .replace(/\u00a0/g, ' ')
    .split('\n')
    .map(line => line.replace(/[ \t]+$/g, '').replace(/[ \t]+/g, ' '))
    .join('\n')
    .replace(/\n+$/g, '')
    .trim()
}

export function extractNumbers(text) {
  return [...String(text).matchAll(/-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?/g)].map(m => Number(m[0]))
}


// Compare complete values rather than checking whether expected values merely appear.
function sameNumbersUnordered(actual,expected) {
  const sortedExpected=[...expected].sort((a,b)=>a-b)
  return actual.length===expected.length && [...actual].sort((a,b)=>a-b).every((n,i)=>n===sortedExpected[i])
}
const BMI_CASES=[
  {inputs:['1.75,70'],bmi:22.86,who:'正常',nat:'正常',tip:'身高 1.75、体重 70'},
  {inputs:['1.70,50'],bmi:17.30,who:'偏瘦',nat:'偏瘦',tip:'身高 1.70、体重 50'},
  {inputs:['1.70,70'],bmi:24.22,who:'正常',nat:'偏胖',tip:'身高 1.70、体重 70'},
  {inputs:['1.70,90'],bmi:31.14,who:'肥胖',nat:'肥胖',tip:'身高 1.70、体重 90'},
  ...[
    [18.5,'正常','正常'],[24,'正常','偏胖'],[25,'偏胖','偏胖'],[28,'偏胖','肥胖'],[30,'肥胖','肥胖']
  ].map(([bmi,who,nat])=>({inputs:[`1,${bmi}`],bmi,who,nat,tip:`BMI 恰为 ${bmi}`}))
]
function bmiOutputMatches(out,item) {
  const txt=String(out).replaceAll('偏廋','偏瘦')
  const labels=[...txt.matchAll(/偏瘦|正常|偏胖|肥胖/g)].map(m=>m[0])
  const who=txt.match(/(?:国际|WHO)[^\n偏正肥]{0,16}(偏瘦|正常|偏胖|肥胖)/i)
  const nat=txt.match(/(?:国内|中国)[^\n偏正肥]{0,16}(偏瘦|正常|偏胖|肥胖)/)
  const values=who&&nat?[who[1],nat[1]]:labels
  const number=extractNumbers(txt).at(-1)
  return Number.isFinite(number)&&Math.abs(number-item.bmi)<=0.06 && values.length===2 && values[0]===item.who && values[1]===item.nat && labels.length===2
}
function accuracyMatches(out,expected) {
  const line=normalizeOutput(out).split('\n').at(-1)||''
  const nums=extractNumbers(line)
  if (nums.length!==1) return false
  return line.includes('%') || nums[0]>1 ? Math.abs(nums[0]/100-expected)<=0.0006 : Math.abs(nums[0]-expected)<=0.0006
}
const STUDENT_CASES=[
  [['001','张三','80','90','70'],['002','李四','60','70','80']],
  [['007','王五','90','70','50'],['018','赵六','60','80','100'],['025','周七','96','72','90']]
]
function almostEqual(a, b, eps = 1e-4) {
  return Math.abs(a - b) <= eps * Math.max(1, Math.abs(b))
}

function includesNumber(text, expected, eps = 1e-3) {
  return extractNumbers(text).some(n => almostEqual(n, expected, eps))
}

function inputNumbers(inputs = []) {
  return inputs.flatMap(item => extractNumbers(String(item)))
}

function explainedByInput(candidate, inputs = []) {
  const raw = inputs.map(String).join(' ')
  if (raw.includes(String(candidate))) return true
  return inputNumbers(inputs).some(n => almostEqual(n, candidate, 1e-6))
}

function factorialSteps(n) {
  const value = Number(n)
  const steps = [1]
  if (!Number.isInteger(value) || value < 1) return steps
  let product = 1
  for (let i = 1; i <= value; i++) {
    product *= i
    steps.push(product)
  }
  return steps
}

function answerNumberOk(text, expected, candidates, eps = 1e-6, inputs = [], steps = []) {
  if (!includesNumber(text, expected, eps) || Math.abs(extractNumbers(text).at(-1) - expected) > eps) return false
  const nums = extractNumbers(text)
  const tol = Math.max(eps, 1e-6)
  return !candidates.some(candidate => {
    if (Math.abs(candidate - expected) <= tol || almostEqual(candidate, expected, eps)) return false
    if (explainedByInput(candidate, inputs)) return false
    if (steps.some(step => Math.abs(step - candidate) <= 1e-6)) return false
    return nums.some(n => Math.abs(n - candidate) <= tol)
  })
}

function tokensIn(text, tokens) {
  return tokens.filter(token => String(text).includes(token))
}

function compact(text) {
  return normalizeOutput(text).replace(/\s+/g, '')
}

function hasDef(code) {
  return /^\s*def\s+\w+\s*\(/m.test(code)
}

function hasDict(code) {
  return /\{[^{}]*:/.test(code) || /\bdict\s*\(/.test(code) || /=\s*\{\s*\}/.test(code)
}

function hasLoop(code) {
  return /\b(for|while)\b/.test(code)
}

function looksHardcoded(code, needles) {
  const src = String(code)
  if (/\binput\s*\(/.test(src) || /\bopen\s*\(/.test(src) || hasLoop(src) || hasDef(src)) return false
  return needles.every(item => src.includes(String(item)))
}

function parseTrace(errorText) {
  const text = String(errorText || '')
  const lineMatch = [...text.matchAll(/File "main\.py", line (\d+)/g)].pop()
  const typeMatch = text.match(/(\w+(?:Error|Exception|Interrupt)):?\s*(.*)$/m)
  return {
    line: lineMatch ? Number(lineMatch[1]) : null,
    type: typeMatch ? typeMatch[1] : '',
    detail: typeMatch ? typeMatch[2].trim() : text.trim(),
    text
  }
}

export function diagnoseRuntime(errorText, code = '') {
  const cn = findChinesePunctuation(code)
  if (cn.length) {
    const hit = cn[0]
    return `第 ${hit.line} 行出现了中文标点“${hit.char}”。Python 代码里的逗号、括号、冒号、引号都要换成英文符号。这一行是：${hit.text.trim()}`
  }
  const info = parseTrace(errorText)
  const line = info.line ? `第 ${info.line} 行` : '程序'
  const detail = info.detail || ''
  if (info.type === 'IndentationError' || info.type === 'TabError') {
    if (/expected an indented block/i.test(detail)) return `${line}缩进不够。if、elif、else、for、while、def 后面属于它们的语句必须向右缩进，通常空 4 格。`
    if (/unexpected indent/i.test(detail)) return `${line}多缩进了。这一行左边空格比它应该在的层次更多，请和同一层的其他语句对齐。`
    if (/unindent does not match/i.test(detail)) return `${line}缩进对不齐。同一层的语句左边空格数要完全一样，不要混用 Tab 和空格。`
    return `${line}缩进有问题。Python 靠行首空格判断层次，请检查 if / for / def 下面的语句有没有对齐。`
  }
  if (info.type === 'SyntaxError') {
    if (/unterminated|EOL while scanning string|was never closed/i.test(detail)) return `${line}的引号或括号没有成对写完。请检查这一行有没有漏掉右边的 "、'、) 或 ]。`
    if (/invalid syntax/i.test(detail) && /:$|：/.test((code.split('\n')[info.line - 1] || ''))) return `${line}语法不对。条件或循环那一行末尾要用英文冒号 : ，并且下一行要缩进。`
    if (/invalid character/i.test(detail)) return `${line}出现了 Python 不认识的符号，常见原因是用了中文括号、中文冒号或中文引号。`
    if (/f-string/i.test(detail)) return `${line}的 f-string 写法有问题。花括号要成对，表达式里不要多写或少写括号。`
    return `${line}语法不对。请检查冒号、括号、引号是否写全，关键字有没有拼错。原始提示：${detail || 'invalid syntax'}`
  }
  if (info.type === 'NameError') {
    const name = (detail.match(/name '([^']+)'/) || [])[1]
    return `${line}用到了名字 ${name ? '“' + name + '”' : ''}，但前面还没有给它赋值，或者拼写和前面不一致。`
  }
  if (info.type === 'TypeError') return `${line}的数据类型对不上。例如文字和数字不能直接加减，input() 得到的是文字，计算前要先转成 int 或 float。细节：${detail}`
  if (info.type === 'ValueError') return `${line}的值不符合当前操作。例如把“abc”转成整数，或拆分后的个数和变量个数不一致。细节：${detail}`
  if (info.type === 'ZeroDivisionError') return `${line}出现了除以 0。请检查分母会不会变成 0，比如一元二次方程里 a 为 0 的情况。`
  if (info.type === 'IndexError') return `${line}的下标超出了范围。列表、字符串从 0 开始编号，最后一个元素的下标是长度减 1。`
  if (info.type === 'KeyError') return `${line}在字典里找不到这个键。可以先用 in 判断，或改用 get()。细节：${detail}`
  if (info.type === 'FileNotFoundError') return `${line}没有找到文件。请继续使用题目给出的路径，例如 D:\\ihad.txt、D:\\result.txt、D:\\file1.txt，不要改成别的盘符。细节：${detail}`
  if (info.type === 'EOFError') return `程序调用了 input()，但这次运行没有读到足够的输入。请按题目要求依次输入数据。`
  if (info.type === 'ModuleNotFoundError') return `${line}导入的模块名不对。本题常用 math、random、cmath、string。`
  if (info.type === 'AttributeError') return `${line}调用了对象没有的方法或属性。请检查函数名是否拼错。细节：${detail}`
  return `${line}运行出错：${info.type || 'Error'}。${detail || info.text.split('\n').slice(-3).join(' ')}`
}

function fail(message, extra = {}) {
  return { pass: false, message, ...extra }
}

function ok(message = '通过。程序结果符合题意。') {
  return { pass: true, message }
}

function requireNoError(run, code) {
  if (run.needInput) return fail('程序还在等待输入。请按题目要求把数据输入完整。')
  if (!run.ok) return fail(diagnoseRuntime(run.error || run.stderr, code), { runtime: true })
  return null
}

function checkFillFramework(question, code) {
  if (!question.template) return null
  const required = question.framework || []
  const missing = required.filter(snippet => !normalizeOutput(code).includes(snippet) && !code.includes(snippet))
  if (missing.length) {
    return fail(`填空题要保留原来的程序框架，只补全挖空处。当前代码缺少原框架中的：${missing.join('；')}。请不要把整题改写成另一份程序。`)
  }
  if (/请在此补充/.test(code)) return fail('代码里还留着“请在此补充……”的注释，挖空处还没有写成真正的语句。')
  return null
}

function checkCommonRequirements(question, code) {
  if (question.needDef && !hasDef(code)) return fail('题目要求使用函数编写。请先用 def 定义函数，再在后面调用它，不要把全部计算都写在函数外面。')
  if (question.needDict && !hasDict(code)) return fail('题目要求使用字典编写。请用字典保存每个字符及其出现次数。')
  if (question.needLoop && !hasLoop(code) && question.id !== '3-5') return fail('这题需要用循环重复处理数据。请检查有没有写出 for 或 while。')
  if (question.needInput && !/\binput\s*\(/.test(code)) return fail('题目要求从键盘输入数据。请使用 input() 读取，不要把示例数据直接写死在程序里。')
  if (question.needOpen && !/\bopen\s*\(/.test(code)) return fail('题目要求读写文件。请使用 open() 打开题目给出的路径。')
  if (question.hardcodeNeedles && looksHardcoded(code, question.hardcodeNeedles)) {
    return fail('看起来是把答案直接 print 出来了。请按题意编写计算过程，让程序根据输入或文件得到结果。')
  }
  return checkFillFramework(question, code)
}

function gradeById(question, code, runs) {
  const id = question.id
  const text = runs.map(run => run.stdout).join('\n')
  const first = runs[0]

  if (id === '2-1') {
    const cases = [
      { inputs: [80, 90, 70], expect: 80 },
      { inputs: [100, 100, 100], expect: 100 },
      { inputs: [60, 70, 80], expect: 69 }
    ]
    for (let i = 0; i < cases.length; i++) {
      if (!answerNumberOk(runs[i].stdout, cases[i].expect, [80, 100, 69], 0.02, cases[i].inputs.map(String))) {
        return fail(`输入短跑 ${cases[i].inputs[0]}、跳绳 ${cases[i].inputs[1]}、跳远 ${cases[i].inputs[2]} 时，总评应约为 ${cases[i].expect}。你的输出是：${normalizeOutput(runs[i].stdout) || '（没有输出）'}。请检查权重是否分别是 0.4、0.3、0.3。`)
      }
    }
    return ok()
  }

  if (id === '2-2') {
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
    for (let i = 0; i < runs.length; i++) {
      const m = i + 1
      const shown = tokensIn(runs[i].stdout, months)
      if (shown.length !== 1 || shown[0] !== months[m - 1]) {
        return fail(`输入 ${m} 时应只输出 ${months[m - 1]}，不能把全部月份缩写都打印出来。你的输出是：${normalizeOutput(runs[i].stdout) || '（没有输出）'}。注意 1 对应 Jan，不是从 0 开始。`)
      }
    }
    return ok()
  }

  if (id === '2-3') {
    const cases = [[123, 6], [908, 17], [100, 1]]
    for (let i = 0; i < cases.length; i++) {
      if (!answerNumberOk(runs[i].stdout, cases[i][1], [6, 17, 1], 1e-6, [String(cases[i][0])])) {
        return fail(`输入 ${cases[i][0]} 时，各位数字之和应为 ${cases[i][1]}。你的输出是：${normalizeOutput(runs[i].stdout) || '（没有输出）'}。可用 // 和 % 分别取出百位、十位、个位。`)
      }
    }
    return ok()
  }

  if (id === '2-4') {
    const cases = [[0, 0], [30, 0.5], [90, 1]]
    for (let i = 0; i < cases.length; i++) {
      if (!answerNumberOk(runs[i].stdout, cases[i][1], [0, 0.5, 1], 0.02, [String(cases[i][0])])) {
        return fail(`输入 ${cases[i][0]} 度时，正弦值应约为 ${cases[i][1]}，不能把 0、0.5、1 一起打印出来。你的输出是：${normalizeOutput(runs[i].stdout) || '（没有输出）'}。math.sin 使用弧度，角度要先乘 π/180。`)
      }
    }
    if (!/math/.test(code) && !/\bsin\s*\(/.test(code)) return fail('请调用正弦函数计算，不要手写一个固定小数。')
    return ok()
  }

  if (id === '2-5') {
    const cases = [[3661,1,1,1], [59,0,0,59], [3600,1,0,0], [7384,2,3,4]]
    for (let i = 0; i < cases.length; i++) {
      const [sec,h,m,ss] = cases[i]
      const nums = extractNumbers(runs[i].stdout).slice(-3)
      if (nums.length !== 3 || ![h,m,ss].every((n,j)=>nums[j]===n)) {
        return fail(`输入 ${sec} 秒应依次显示 ${h} 小时 ${m} 分 ${ss} 秒。注意三项的顺序和重复出现的零；不能只输出一个数。你的输出是：${normalizeOutput(runs[i].stdout) || '（没有输出）'}。`)
      }
    }
    return ok()
  }

  if (id === '2-6') {
    const cases = [[345, 543], [100, 1], [120, 21], [907, 709]]
    for (let i = 0; i < cases.length; i++) {
      if (!answerNumberOk(runs[i].stdout, cases[i][1], [543, 1, 21, 709], 1e-6, [String(cases[i][0])])) {
        return fail(`输入 ${cases[i][0]} 时，倒置结果应为 ${cases[i][1]}。你的输出是：${normalizeOutput(runs[i].stdout) || '（没有输出）'}。注意 100 倒置后是 1，不是 001。`)
      }
    }
    return ok()
  }

  if (id === '2-7') {
    const cases = [[2000, '龙'], [1996, '鼠'], [2008, '鼠'], [2020, '鼠'], [1987, '兔']]
    for (let i = 0; i < cases.length; i++) {
      const animals = [...'鼠牛虎兔龙蛇马羊猴鸡狗猪']
      const shown = tokensIn(runs[i].stdout, animals)
      if (shown.length !== 1 || shown[0] !== cases[i][1]) {
        return fail(`出生年份 ${cases[i][0]} 应只输出生肖 ${cases[i][1]}，不能把十二生肖全部打印出来。你的输出是：${normalizeOutput(runs[i].stdout) || '（没有输出）'}。生肖顺序是鼠牛虎兔龙蛇马羊猴鸡狗猪，可用 (year-4)%12。`)
      }
    }
    return ok()
  }

  if (id === '3-1') {
    const rows = normalizeOutput(first.stdout).split('\n').filter(line=>line.trim())
    const matches = rows.map(line=>[...line.matchAll(/(\d+)\s*[*×xX]\s*(\d+)\s*=\s*(\d+)/g)].map(m=>m.slice(1).map(Number))).filter(row=>row.length)
    if (matches.length !== 9) return fail(`倒三角应有 9 行乘式，目前为 ${matches.length} 行。每一行都要输出完整。`)
    for (let i=1;i<=9;i++) {
      const row=matches[i-1]
      if (row.length!==10-i || !row.every(([a,b,c],j)=>a===i && b===i+j && c===a*b)) {
        return fail(`第 ${i} 行应从 ${i}*${i}=${i*i} 到 ${i}*9=${i*9}，共 ${10-i} 项。请检查内层循环和乘积。`)
      }
    }
    return ok()
  }

  if (id === '3-2') {
    const expect = ['E', 'D', 'C', 'B', 'A', 'A', '成绩有误', '成绩有误', 'D']
    const labels = ['59', '60', '70', '80', '90', '100', '-1', '101', '69']
    for (let i = 0; i < expect.length; i++) {
      const shown = []
      if (/成绩有误/.test(runs[i].stdout)) shown.push('成绩有误')
      for (const grade of ['A', 'B', 'C', 'D', 'E']) {
        if (new RegExp(`(?:^|[^A-Za-z])${grade}(?:[^A-Za-z]|$)`).test(runs[i].stdout)) shown.push(grade)
      }
      if (shown.length !== 1 || shown[0] !== expect[i]) {
        return fail(`输入 ${labels[i]} 时应只输出“${expect[i]}”，不能把 A、B、C、D、E 和成绩有误全部打印出来。你的输出是：${normalizeOutput(runs[i].stdout) || '（没有输出）'}。注意 90 分以上为 A，小于 0 或大于 100 为成绩有误，边界 60、70、80、90 要单独核对。`)
      }
    }
    return ok()
  }

  if (id === '3-3') {
    const cases = [[2024, true], [2023, false], [2000, true], [1900, false], [2100, false]]
    for (let i = 0; i < cases.length; i++) {
      const yes = /是闰年/.test(runs[i].stdout) && !/不是闰年/.test(runs[i].stdout)
      const no = /不是闰年/.test(runs[i].stdout) && !/(^|[^不])是闰年/.test(runs[i].stdout.replace(/不是闰年/g, ''))
      if (cases[i][1] ? !yes : !no) {
        return fail(`${cases[i][0]} 年${cases[i][1] ? '是' : '不是'}闰年。你的输出是：${normalizeOutput(runs[i].stdout) || '（没有输出）'}。能被 4 整除且不能被 100 整除，或者能被 400 整除，才是闰年。`)
      }
    }
    return ok()
  }

  if (id === '3-4') {
    const cases = [[0, 1], [1, 1], [5, 120], [7, 5040]]
    for (let i = 0; i < cases.length; i++) {
      if (!answerNumberOk(runs[i].stdout, cases[i][1], [1, 120, 5040], 1e-6, [String(cases[i][0])], factorialSteps(cases[i][0]))) {
        return fail(`n=${cases[i][0]} 时，n! 应为 ${cases[i][1]}。你的输出是：${normalizeOutput(runs[i].stdout) || '（没有输出）'}。0! 和 1! 都是 1，循环要从 1 乘到 n。`)
      }
    }
    return ok()
  }

  if (id === '3-5') {
    if (!includesNumber(first.stdout, 1683, 0)) return fail(`1~100 以内所有 3 的倍数之和应为 1683。你的输出是：${normalizeOutput(first.stdout) || '（没有输出）'}。注意要包含 3 和 99，不要把 100 算进去。`)
    return ok()
  }

  if (id === '3-6') {
    const nums = extractNumbers(first.stdout.replace(/(?:所有|全部)?(?:3|三)位(?:的)?水仙花数[^\d\n]*/g,''))
    const expected=[153,370,371,407]
    if (!sameNumbersUnordered(nums,expected)) return fail(`只能输出四个水仙花数 153、370、371、407，各一次。请逐个判断三位数的立方和。当前输出：${normalizeOutput(first.stdout)}`)
    return ok()
  }

  if (id === '3-7') {
    const cases = [[2, true], [9, false], [17, true], [25, false], [97, true]]
    for (let i = 0; i < cases.length; i++) {
      const prime = /是素数/.test(runs[i].stdout) && !/不是素数/.test(runs[i].stdout)
      const notPrime = /不是素数/.test(runs[i].stdout) && !runs[i].stdout.replace(/不是素数/g, '').includes('是素数')
      if (cases[i][1] ? !prime : !notPrime) {
        return fail(`${cases[i][0]} ${cases[i][1] ? '是' : '不是'}素数。你的输出是：${normalizeOutput(runs[i].stdout) || '（没有输出）'}。2 是素数；判断时用 2 到 n-1 试除，有一个能整除就不是素数。`)
      }
    }
    return ok()
  }

  if (id === '3-8') {
    const primes=[2,3,5,7,11,13,17,19,23,29,31,37,41,43,47,53,59,61,67,71,73,79,83,89,97]
    const nums=extractNumbers(first.stdout.replace(/2\s*[~～—–-]\s*100\s*(?:之间|以内|间|的)*\s*(?:的)?素数/g,'素数'))
    if (!sameNumbersUnordered(nums,primes)) return fail(`2～100 之间应恰好输出 25 个素数，每个一次，不应含 1、100、重复项或其他非题设范围内的数。你的输出：${normalizeOutput(first.stdout)}`)
    return ok()
  }

  if (id === '3-9') {
    if (!answerNumberOk(runs[0].stdout, 6, [6, 12], 0.05, ['3', '4', '5'])) return fail(`边长 3、4、5 的三角形面积应为 6.00 左右。你的输出是：${normalizeOutput(runs[0].stdout) || '（没有输出）'}。`)
    if (!answerNumberOk(runs[1].stdout, 12, [6, 12], 0.05, ['5', '5', '6'])) return fail(`边长 5、5、6 的面积应约为 12。你的输出是：${normalizeOutput(runs[1].stdout) || '（没有输出）'}。海伦公式里 t=(a+b+c)/2。`)
    if (!/不.?能构成|无法构成|不是三角形|不能组成/.test(runs[2].stdout)) return fail(`边长 1、2、3 不能构成三角形，应给出提示。你的输出是：${normalizeOutput(runs[2].stdout) || '（没有输出）'}。任意两边之和要大于第三边。`)
    if (extractNumbers(runs[2].stdout).some(n => ![1, 2, 3].includes(n))) return fail(`边长 1、2、3 不能构成三角形，不应再输出面积。你的输出是：${normalizeOutput(runs[2].stdout) || '（没有输出）'}。`)
    return ok()
  }

  if (id === '3-10') {
    if (!answerNumberOk(runs[0].stdout, 0, [0, 212, 37], 0.2, ['32']) || !/[Cc]/.test(runs[0].stdout)) return fail(`输入 32F 应转换成约 0C。你的输出是：${normalizeOutput(runs[0].stdout) || '（没有输出）'}。`)
    if (!answerNumberOk(runs[1].stdout, 212, [0, 212, 37], 0.2, ['100']) || !/[Ff]/.test(runs[1].stdout)) return fail(`输入 100C 应转换成约 212F。你的输出是：${normalizeOutput(runs[1].stdout) || '（没有输出）'}。`)
    if (!answerNumberOk(runs[2].stdout, 37, [0, 212, 37], 0.2, ['98.6'])) return fail(`输入 98.6F 应约为 37C。你的输出是：${normalizeOutput(runs[2].stdout) || '（没有输出）'}。公式 C=(F-32)/1.8。`)
    if (!/有误|错误|不正确|无效/.test(runs[3].stdout)) return fail(`输入 12K 这类无法识别的符号时应提示有误。你的输出是：${normalizeOutput(runs[3].stdout) || '（没有输出）'}。`)
    return ok()
  }

  if (id === '3-11') {
    for (let i=0;i<BMI_CASES.length;i++) {
      const item=BMI_CASES[i]
      if (!bmiOutputMatches(runs[i].stdout,item)) {
        return fail(`${item.tip} 时，BMI 约 ${item.bmi}，国际应为 ${item.who}，国内应为 ${item.nat}。顺序或明确的国际/国内标签都必须正确。你的输出：${normalizeOutput(runs[i].stdout)}`)
      }
    }
    return ok()
  }

  if (id === '3-12') {
    if (!/不是二次方程|a\s*=\s*0|二次项系数/.test(runs[0].stdout)) return fail(`a=0 时应提示不是二次方程。你的输出是：${normalizeOutput(runs[0].stdout) || '（没有输出）'}。`)
    if (/x1=/.test(runs[0].stdout) && /None|Error/.test(runs[0].stdout)) return fail('a=0 时不要继续求根，否则后面会用到还没有算出来的 x1、x2。')
    if (!realRootsMatch(runs[1].stdout, [1, 2])) return fail(`方程 x^2-3x+2=0 的两个根应是 1 和 2。你的输出是：${normalizeOutput(runs[1].stdout) || '（没有输出）'}。`)
    if (!complexRootsMatch(runs[2].stdout, 1, 0, 1)) return fail(`方程 x^2+1=0 的根应是 i 和 -i，也就是 1j 和 -1j。不能只打印几个无关数字。你的输出是：${normalizeOutput(runs[2].stdout) || '（没有输出）'}。`)
    if (!doubleRootMatch(runs[3].stdout, -1)) return fail(`方程 x^2+2x+1=0 的两个根都是 -1。你的输出是：${normalizeOutput(runs[3].stdout) || '（没有输出）'}。判别式等于 0 时两个根相同，不能只在输出里碰巧出现一次 -1。`)
    return ok()
  }

  if (id === '4-1') {
    const rows = normalizeOutput(first.stdout).split('\n')
      .map(line=>({line,nums:extractNumbers(line)}))
      .filter(({nums})=>nums.length>=2 && Number.isInteger(nums[0]) && nums[0]>=2 && nums[0]<=12)
    if (rows.length!==11 || new Set(rows.map(({nums})=>nums[0])).size!==11) return fail('应分别输出点数 2 到 12 的概率，每种点数恰好一行。')
    const rates=[],counts=[]
    for (const {line,nums} of rows) {
      if (nums.length!==2 && nums.length!==3) return fail('每行请显示点数、概率；若同时显示次数，则必须与概率匹配。')
      const [face,n,value]=nums
      const hasCounts=nums.length===3
      const raw=hasCounts?value:n
      const rate=line.includes('%') || raw>1 ? raw/100 : raw
      if (rate<0 || rate>1) return fail('出现概率必须是 0～1 的比例，或 0～100% 的百分数。')
      if (hasCounts) {
        if (!Number.isInteger(n) || n<0 || Math.abs(rate-n/100000)>0.0006) return fail(`点数 ${face} 的概率与其出现次数除以 100000 不一致。`)
        counts.push(n)
      }
      rates.push([face,rate])
    }
    if (counts.length && (counts.length!==11 || counts.reduce((a,b)=>a+b,0)!==100000)) return fail('各点数次数总和必须恰好等于 100000。')
    if (Math.abs(rates.reduce((a,[,v])=>a+v,0)-1)>0.007) return fail('各点数概率之和应接近 100%（允许显示时的舍入误差）。')
    if (rates.some(([face,rate])=>Math.abs(rate-(6-Math.abs(7-face))/36)>0.02)) return fail('每种点数的概率应接近两个公平骰子之和的理论分布。请检查是不是每次掷两个骰子再相加。')
    return ok()
  }

  if (id === '4-2') {
    const out=first.stdout
    const lines=normalizeOutput(out).split('\n').filter(Boolean)
    let concluded=false
    for (const line of lines) {
      if (/假设|不是小偷|都不是/.test(line)) continue
      const named=['A','B','C','D'].filter(name=>new RegExp(`(?:^|[^A-Za-z])${name}(?:[^A-Za-z]|$)`).test(line))
      const conclusion=/小偷是|小偷为|是小偷|答案是|答案为|小偷\s*[:：]|答案\s*[:：]|所以是/.test(line) || /(?:^|[^不])是\s*[ABCD]\s*$/.test(line.trim()) || /^[ABCD]$/.test(line.trim())
      if (!conclusion) continue
      if (named.length!==1 || named[0]!=='C') return fail(`按老师《编程复习题》原参考程序，唯一小偷是 C（假设 C 时 A、B、D 为真，C 为假）。你的输出：${normalizeOutput(out)}`)
      concluded=true
    }
    if (!concluded || /(?:小偷不是\s*C|C\s*不是小偷|答案不是\s*C)/.test(out)) return fail(`按原题参考，D 的意思是 C 对 D 的指控不成立。逐一假设后，小偷应为 C。你的输出：${normalizeOutput(out) || '（没有输出）'}`)
    return ok()
  }

  if (id === '4-3') {
    const lines=normalizeOutput(first.stdout).split('\n')
    const rows=[['20101001','张强',98],['20101003','郭亮',84],['20101002','李万能',78]]
    const text=lines.join('\n')
    const actual=[...text.matchAll(/2010100[123]/g)]
    if (actual.length!==3 || !rows.every(([num,name,score],i)=>{
      const record=text.slice(actual[i].index, actual[i+1]?.index??text.length)
      return actual[i][0]===num && record.includes(name) && extractNumbers(record.slice(record.indexOf(name))).at(0)===score
    })) {
      return fail('按成绩从高到低输出每名学生的完整学号、姓名、成绩：张强 98、郭亮 84、李万能 78。')
    }
    const average=extractNumbers(lines.at(-1)).at(-1)
    if (!Number.isFinite(average) || Math.abs(average-260/3)>0.06) return fail(`平均分应约为 86.67，而不是仅接近该值的其他分数。当前输出：${normalizeOutput(first.stdout)}`)
    return ok()
  }

  if (id === '4-4') {
    const cases = [
      ['2024.3.1', 61],
      ['2023.3.1', 60],
      ['2024.1.5', 5],
      ['2023.12.31', 365],
      ['2024.12.31', 366]
    ]
    for (let i = 0; i < cases.length; i++) {
      if (!answerNumberOk(runs[i].stdout, cases[i][1], [61, 60, 5, 365, 366], 1e-6, [cases[i][0]])) {
        return fail(`日期 ${cases[i][0]} 是该年的第 ${cases[i][1]} 天。你的输出是：${normalizeOutput(runs[i].stdout) || '（没有输出）'}。闰年 2 月有 29 天，3 月 1 日在闰年是第 61 天。`)
      }
    }
    return ok()
  }

  if (id === '5-1') {
    const out = first.stdout
    const need = [['江苏', 12], ['浙江', 7], ['山东', 5], ['安徽', 4], ['福建', 2], ['吉林', 1]]
    for (const [prov, n] of need) {
      const paired = new RegExp(`${prov}['"]?\\s*[:：,，]?\\s*${n}(?:\\D|$)`)
      if (!paired.test(out)) return fail(`合并后 ${prov} 应为 ${n} 人，省份和人数要对应。你的输出是：${normalizeOutput(out) || '（没有输出）'}。相同省份要把男女人数加起来，只出现在一边的省份也要保留。`)
    }
    return ok()
  }

  if (id === '5-2') {
    const out = first.stdout
    if (!/女[^0-9]{0,8}4|4[^0-9]{0,8}女/.test(out) || !/男[^0-9]{0,8}2|2[^0-9]{0,8}男/.test(out)) return fail(`女生应有 4 名，男生应有 2 名，人数不能对调。你的输出是：${normalizeOutput(out) || '（没有输出）'}`)
    for (const name of ['李四', '王二', '丁克']) {
      if (!out.includes(name)) return fail(`年龄超过 18 岁的学生应包含 ${name}。注意“超过 18 岁”不包含刚好 18 岁的张三、赵六。`)
    }
    if (/张三|赵六|程一/.test(out.split('超过')[1] || '')) return fail('刚好 18 岁或不足 18 岁的学生不应出现在“超过 18 岁”的名单里。')
    return ok()
  }

  if (id === '5-3') {
    const hello = countReport(runs[0].stdout, 'hello')
    if (!hello.ok) return fail(`输入 hello 时，l 出现 2 次，h、e、o 各 1 次。你的输出是：${normalizeOutput(runs[0].stdout) || '（没有输出）'}。${hello.reason}`)
    if (!hello.descending) return fail(`输入 hello 时，应按出现次数从大到小输出，l 的 2 次要排在只出现 1 次的字母前面。你的输出是：${normalizeOutput(runs[0].stdout)}`)
    const second = countReport(runs[1].stdout, 'aba c')
    if (!second.ok) return fail(`输入 aba c 时，a 出现 2 次，b、空格、c 各 1 次。空格也是字符。你的输出是：${normalizeOutput(runs[1].stdout) || '（没有输出）'}。${second.reason}`)
    if (!second.descending) return fail(`输入 aba c 时，也要按出现次数从大到小输出。你的输出是：${normalizeOutput(runs[1].stdout)}`)
    return ok()
  }

  if (id === '5-4') {
    const checked = checkRankingSets(first.stdout)
    if (!checked.ok) return fail(checked.reason)
    return ok()
  }

  if (id === '6-1') {
    const origin='Your smile will make my whole world bright.'
    if (!accuracyMatches(runs[0].stdout,1)) return fail('与原文完全一致时，准确率必须是 100%（或比例 1）。')
    if (!/长度不一致|重新输入|长度不同|长度有误|长度错误/.test(runs[1].stdout)) return fail('长度不一致时按老师参考程序应提示重新输入。')
    if (!accuracyMatches(runs[2].stdout,(origin.length-1)/origin.length)) return fail(`只错最后一个字符时，应为 ${origin.length-1}/${origin.length}，即 97.67% 左右，而不是 0% 或任意非100%的数字。`)
    return ok()
  }

  if (id === '6-2') {
    const expected=['VIP','CPU','WHO']
    for (let i=0;i<expected.length;i++) {
      const text=normalizeOutput(runs[i].stdout)
      const words=text.match(/[A-Za-z]+/g)||[]
      if (words.at(-1)!==expected[i] || words.filter(word=>expected.includes(word.toUpperCase())).length!==1) return fail(`应输出大写缩略词 ${expected[i]}，不能是小写，也不能同时输出其他答案。当前输出：${text || '（没有输出）'}`)
    }
    return ok()
  }

  if (id === '6-3') {
    if (!answerNumberOk(runs[0].stdout, 9, [9, 150], 1e-6, ['1', '2', '3'])) return fail(`1!+2!+3! 应为 9。你的输出是：${normalizeOutput(runs[0].stdout) || '（没有输出）'}`)
    if (!answerNumberOk(runs[1].stdout, 150, [9, 150], 1e-6, ['3', '4', '5'])) return fail(`3!+4!+5! 应为 150。你的输出是：${normalizeOutput(runs[1].stdout) || '（没有输出）'}。请先分别求阶乘，再把三个结果加起来。`)
    return ok()
  }

  if (id === '6-4') {
    if (!answerNumberOk(runs[0].stdout, 120, [120, 1], 1e-6, ['5'], factorialSteps(5))) return fail(`5! 应为 120。你的输出是：${normalizeOutput(runs[0].stdout) || '（没有输出）'}`)
    if (!answerNumberOk(runs[1].stdout, 1, [120, 1], 1e-6, ['1'], factorialSteps(1))) return fail(`1! 应为 1。你的输出是：${normalizeOutput(runs[1].stdout) || '（没有输出）'}`)
    return ok()
  }

  if (id === '7-1') {
    const expected={will:27,that:24,is:22,we:21,in:20,freedom:20,have:17,I:16,as:16,our:16}
    const entries=[]
    for (const line of normalizeOutput(first.stdout).split('\n')) {
      const match=line.match(/^\s*['"]?([A-Za-z]+)['"]?\s*[:：,，]?\s+(\d+)\s*$/) || line.match(/^\s*['"]?([A-Za-z]+)['"]?\s*[:：,，]\s*(\d+)\s*$/) || line.match(/^\s*[([]\s*['"]([A-Za-z]+)['"]\s*,\s*(\d+)\s*[)\]]\s*$/)
      if (match) entries.push([match[1],Number(match[2])])
    }
    if (entries.length!==10 || new Set(entries.map(([word])=>word)).size!==10 || entries.some(([word,n],i)=>expected[word]!==n || (i>0 && entries[i-1][1]<n))) {
      return fail('按配套文件，必须输出完整 10 个单词及其正确次数，并按次数降序；同频次顺序不限。首位 will 出现 27 次，末组 I、as、our 各 16 次。')
    }
    if (/\b(?:the|of|to|and|a|be)\b/.test(first.stdout)) return fail('结果不应包含题目要求排除的六个词。')
    return ok()
  }

  if (id === '7-2') {
    const out = first.stdout
    const pairs = [['很满意', 28], ['不满意', 18], ['满意', 27], ['一般', 14]]
    for (const [label, n] of pairs) {
      const re = label === '满意'
        ? new RegExp(`(^|[^不很])满意[^0-9]{0,8}${n}`)
        : new RegExp(`${label}[^0-9]{0,8}${n}`)
      if (!re.test(out)) return fail(`按配套文件统计，很满意 28、满意 27、一般 14、不满意 18，评语和人数要对应。你的输出是：${normalizeOutput(out) || '（没有输出）'}。请按逗号拆分后逐项计数；文件里另有一处“不满”，它和“不满意”不是同一个词。`)
    }
    const finalLine=normalizeOutput(out).split('\n').at(-1) || ''
    if (!/很满意/.test(finalLine) || /满意|一般/.test(finalLine.replace(/很满意/g,'')) || !(/最多|最大|最高/.test(finalLine) || /^\s*['"]?很满意['"]?\s*$/.test(finalLine))) return fail('最后应明确指出出现次数最多的评语是很满意，而不是只在计数列表中出现这个词。')
    return ok()
  }

  if (id === '7-3') {
    const content=first.files?.['file2.txt']
    const lines=String(content??'').trim().split(/\r?\n/)
    const expected=[8,41,45,63,65,68,86,95,98,150]
    if (!content || lines.length!==expected.length || !lines.every((line,i)=>/^[-+]?\d+$/.test(line.trim()) && Number(line.trim())===expected[i])) {
      return fail('file2.txt 必须恰好写入排序后的十个整数，每行一个，不能漏项、多写或加入其他文字。')
    }
    return ok()
  }

  if (id === '7-4') {
    for (let i=0;i<STUDENT_CASES.length;i++) {
      const records=STUDENT_CASES[i]
      const content=runs[i].files?.['file3.txt']
      const rows=String(content??'').trim().split(/\r?\n/).map(line=>line.split(',').map(v=>v.trim()))
      if (!content || rows.length!==records.length || !rows.every((row,j)=>row.length===5 && row[0]===records[j][0] && row[1]===records[j][1] && row.slice(2).every((v,k)=>v!=='' && Number(v)===Number(records[j][k+2])))) return fail('file3.txt 应保存本次输入的全部学生记录（学号、姓名、语文、数学、英语），每行五个逗号分隔字段；学号的前导零不能丢失。')
      const lines=normalizeOutput(runs[i].stdout).split('\n')
      const expected=records.map(row=>[row[1],row.slice(2).reduce((sum,n)=>sum+Number(n),0)/3])
      for (const [j,label] of ['语文','数学','英语'].entries()) expected.push([label,records.reduce((sum,row)=>sum+Number(row[j+2]),0)/records.length])
      for (const [label,n] of expected) {
        if (!lines.some(line=>line.includes(label) && Math.abs(extractNumbers(line).at(-1)-n)<=0.06)) return fail(`${label}的平均分应约为 ${n.toFixed(2)}，请检查分别除以课程数 3 或本次学生人数。`)
      }
    }
    return ok()
  }

  return fail('这一题还没有配置判分规则。')
}

export function inputPlans(question, test) {
  const inputs = (test.inputs || []).map(String)
  const plans = []
  const add = plan => {
    const key = JSON.stringify(plan)
    if (!plans.some(item => JSON.stringify(item) === key)) plans.push(plan)
  }
  add(inputs)
  if (inputs.length > 1 && inputs.every(item => !/[,，\s]/.test(item))) {
    add([inputs.join(',')])
    add([inputs.join(' ')])
  }
  if (inputs.length === 1 && /[,，\s]/.test(inputs[0])) {
    add([inputs[0].replace(/[,，]/g, ' ')])
    add(inputs[0].split(/[,，\s]+/).filter(Boolean))
  }
  return plans
}

export function shouldRetryInput(run) {
  if (!run || run.ok) return false
  return /EOFError|ValueError|TypeError|没有更多输入|等待输入|not enough values|could not convert|unpack|invalid literal/i.test(String(run.error || run.stderr || ''))
}

function realRootsMatch(text, expected) {
  const roots=extractNumbers(String(text).replace(/x\s*[12]\s*[:=：]\s*/gi,''))
  return sameNumbersUnordered(roots,expected) || (roots.length===expected.length && expected.every(item=>roots.some(n=>almostEqual(n,item,0.002))))
}

function extractComplexRoots(text) {
  const roots = []
  const src = String(text || '')
  const full = /([+-]?\d+(?:\.\d+)?)\s*([+-])\s*(\d+(?:\.\d+)?)\s*[ji]/gi
  let match
  while ((match = full.exec(src))) {
    roots.push({ re: Number(match[1]), im: (match[2] === '-' ? -1 : 1) * Number(match[3]) })
  }
  const stripped = src.replace(full, ' ')
  const imag = /([+-]?\d+(?:\.\d+)?)\s*[ji]/gi
  while ((match = imag.exec(stripped))) roots.push({ re: 0, im: Number(match[1]) })
  if (/\b([+-]?)[ji]\b/i.test(stripped)) {
    for (const item of stripped.matchAll(/(^|[^0-9.])([+-]?)[ji]\b/gi)) {
      roots.push({ re: 0, im: item[2] === '-' ? -1 : 1 })
    }
  }
  return roots
}

function isRoot(root, a, b, c) {
  const re = a * (root.re * root.re - root.im * root.im) + b * root.re + c
  const im = a * (2 * root.re * root.im) + b * root.im
  return Math.hypot(re, im) < 1e-3
}

function complexRootsMatch(text, a, b, c) {
  const roots = extractComplexRoots(text).filter(root => isRoot(root, a, b, c))
  const uniq = []
  for (const root of roots) {
    if (!uniq.some(item => almostEqual(item.re, root.re, 0.02) && almostEqual(item.im, root.im, 0.02))) uniq.push(root)
  }
  return uniq.length >= 2 && uniq.some(root => root.im > 0.5) && uniq.some(root => root.im < -0.5)
}

function doubleRootMatch(text, root) {
  const hits = extractNumbers(String(text).replace(/x\s*[12]\s*[:=：]\s*/gi,'')).filter(n => almostEqual(n, root, 0.002))
  if (hits.length >= 2) return true
  return new RegExp(`(?:两个根|重根|x1\\s*=\\s*x2).{0,12}${root}`).test(String(text)) && hits.length >= 1
}

function parseCountPairs(text) {
  const pairs = []
  for (const line of String(text || '').split(/\n/)) {
    const quoted = line.match(/["']([^"']*)["']\s*[:：,，]?\s*(-?\d+)/)
    if (quoted) {
      const raw = quoted[1]
      pairs.push([raw.trim() === '' ? ' ' : raw.trim(), Number(quoted[2])])
      continue
    }
    const plain = line.match(/^\s*(\S)\s*[:：,，]?\s*(-?\d+)\s*$/)
    if (plain) {
      pairs.push([plain[1], Number(plain[2])])
      continue
    }
    const spaced = line.match(/^(.*?)\s*[:：]\s*(-?\d+)\s*$/)
    if (spaced && spaced[1] !== '') pairs.push([spaced[1].replace(/^["'\s]+|["'\s]+$/g, '') || ' ', Number(spaced[2])])
  }
  return pairs
}

function countReport(text, sample) {
  const expect = {}
  for (const ch of sample) expect[ch] = (expect[ch] || 0) + 1
  const pairs = parseCountPairs(text)
  if (!pairs.length) return { ok: false, descending: false, reason: '没有看到“字符 : 次数”这样的统计结果。' }
  const got = {}
  for (const [ch, n] of pairs) got[ch] = n
  if (pairs.length !== Object.keys(expect).length || Object.keys(got).length !== pairs.length) return {ok:false, descending:false, reason:'字符必须完整统计且每种只输出一次，不能添加未输入的字符。'}
  for (const [ch, n] of Object.entries(expect)) {
    const key = ch === ' ' ? (Object.hasOwn(got, ' ') ? ' ' : Object.keys(got).find(item => item.trim() === '')) : ch
    if (got[key] !== n) return { ok: false, descending: false, reason: `字符 ${ch === ' ' ? '空格' : ch} 的次数应为 ${n}。` }
  }
  const descending = pairs.every((pair, i) => i === 0 || pairs[i - 1][1] >= pair[1])
  return { ok: true, descending, reason: '' }
}

function languageSet(text) {
  const found = new Set()
  const src = String(text || '')
  if (/\bPython\b/.test(src)) found.add('Python')
  if (/C\+\+/.test(src)) found.add('C++')
  if (/(^|[^A-Za-z0-9+#])C([^A-Za-z0-9+#]|$)/.test(src)) found.add('C')
  if (/\bJava\b/.test(src)) found.add('Java')
  if (/C#/.test(src)) found.add('C#')
  if (/VB\.?NET/i.test(src)) found.add('VB.NET')
  return found
}

function sameSet(actual, expected) {
  return actual.size === expected.size && [...expected].every(item => actual.has(item))
}

function sectionAfter(text, labels) {
  const src = String(text || '')
  const starts = labels.map(label => src.search(label)).filter(i => i >= 0)
  if (!starts.length) return ''
  const start = Math.min(...starts)
  const lineEnd = src.indexOf('\n', start)
  const head = lineEnd >= 0 ? src.slice(start, lineEnd + 1) : src.slice(start)
  const rest = lineEnd >= 0 ? src.slice(lineEnd + 1) : ''
  const next = rest.search(/上榜|同时排名|两个榜单中同时|只在\s*IEEE|只有在IEEE|只有在一个|只在一个|IEEE排行榜前五|TIOBE排行榜前五|并集|交集|对称差/)
  return head + (next >= 0 ? rest.slice(0, next) : rest)
}

function numberedSections(text) {
  const src = String(text || '')
  const marks = [...src.matchAll(/[（(]\s*([1-4])\s*[）)]/g)]
  if (marks.length < 4) return null
  const sections = []
  for (let n = 1; n <= 4; n++) {
    const start = marks.find(item => item[1] === String(n))
    const next = marks.find(item => item.index > start.index)
    if (!start) return null
    sections.push(src.slice(start.index, next ? next.index : src.length))
  }
  return sections
}

function setGroups(text) {
  return [...String(text || '').matchAll(/\{([^{}]*)\}/g)].map(match => languageSet(match[1]))
}

function fourAnswersMatch(groups) {
  const expect = [
    new Set(['Python', 'C++', 'C', 'Java', 'C#', 'VB.NET']),
    new Set(['Python', 'C++', 'C', 'Java']),
    new Set(['C#']),
    new Set(['C#', 'VB.NET'])
  ]
  if (groups.length < 4) return false
  for (let i = 0; i <= groups.length - 4; i++) {
    if (expect.every((item, offset) => sameSet(groups[i + offset], item))) return true
  }
  return false
}

function checkRankingSets(text) {
  const titled = [/上榜的所有语言/, /并集/].some(label => label.test(text))
    && [/同时排名前五/, /两个榜单中同时/, /交集/].some(label => label.test(text))
    && [/只在\s*IEEE/, /只有在IEEE/, /没有在TIOBE/].some(label => label.test(text))
    && [/只有在一个榜单/, /只在一个榜单/, /对称差/].some(label => label.test(text))
  if (titled) {
    const union = languageSet(sectionAfter(text, [/上榜的所有语言/, /并集/]))
    const inter = languageSet(sectionAfter(text, [/同时排名前五/, /两个榜单中同时/, /交集/]))
    const onlyI = languageSet(sectionAfter(text, [/只在\s*IEEE/, /只有在IEEE/, /没有在TIOBE/]))
    const xor = languageSet(sectionAfter(text, [/只有在一个榜单/, /只在一个榜单/, /对称差/]))
    const expectUnion = new Set(['Python', 'C++', 'C', 'Java', 'C#', 'VB.NET'])
    const expectInter = new Set(['Python', 'C++', 'C', 'Java'])
    const expectOnlyI = new Set(['C#'])
    const expectXor = new Set(['C#', 'VB.NET'])
    if (!sameSet(union, expectUnion)) return { ok: false, reason: `上榜的所有语言应包含 Python、C++、C、Java、C#、VB.NET。当前这一问看到的是：${[...union].join('、') || '（没有找到这一问的结果）'}。` }
    if (!sameSet(inter, expectInter)) return { ok: false, reason: `两个榜单同时前五的语言应是 Python、C++、C、Java，不应包含 C# 或 VB.NET。当前这一问看到的是：${[...inter].join('、') || '（没有找到这一问的结果）'}。` }
    if (!sameSet(onlyI, expectOnlyI)) return { ok: false, reason: `只在 IEEE 前五的语言应只有 C#。当前这一问看到的是：${[...onlyI].join('、') || '（没有找到这一问的结果）'}。` }
    if (!sameSet(xor, expectXor)) return { ok: false, reason: `只在一个榜单前五的语言应是 C# 和 VB.NET。当前这一问看到的是：${[...xor].join('、') || '（没有找到这一问的结果）'}。` }
    return { ok: true, reason: '' }
  }
  const numbered = numberedSections(text)
  const groups = numbered ? numbered.map(languageSet) : setGroups(text)
  if (fourAnswersMatch(groups) || fourAnswersMatch(setGroups(text))) return { ok: true, reason: '' }
  return { ok: false, reason: `请按题目四个问题依次给出结果：上榜全部语言、两边都有的语言、只在 IEEE 的 C#、只在一个榜单的 C# 和 VB.NET。当前输出是：${normalizeOutput(text) || '（没有输出）'}。` }
}

export function caseLooksRight(question, index, run) {
  if (!run?.ok) return false
  const id = question.id
  const out = run.stdout || ''
  if (id === '3-9') {
    if (index === 0) return includesNumber(out, 6, 0.05)
    if (index === 1) return includesNumber(out, 12, 0.05)
    return /不.?能构成|无法构成|不是三角形|不能组成/.test(out)
  }
  if (id === '3-11') return !!BMI_CASES[index] && bmiOutputMatches(out,BMI_CASES[index])
  if (id === '3-12') {
    if (index === 0) return /不是二次方程|a\s*=\s*0|二次项系数/.test(out)
    if (index === 1) return realRootsMatch(out, [1, 2])
    if (index === 2) return complexRootsMatch(out, 1, 0, 1)
    return doubleRootMatch(out, -1)
  }
  if (id === '6-3') return includesNumber(out, index === 0 ? 9 : 150, 0)
  return true
}

export function chooseGradedRun(question, index, attempts) {
  const matched = attempts.find(run => caseLooksRight(question, index, run))
  if (matched) return matched
  const okRun = attempts.find(run => run?.ok)
  if (okRun) return okRun
  return attempts[attempts.length - 1]
}

export function testsFor(question) {
  const id = question.id
  const table = {
    '2-1': [{ inputs: ['80', '90', '70'] }, { inputs: ['100', '100', '100'] }, { inputs: ['60', '70', '80'] }],
    '2-2': Array.from({ length: 12 }, (_, i) => ({ inputs: [String(i + 1)] })),
    '2-3': [{ inputs: ['123'] }, { inputs: ['908'] }, { inputs: ['100'] }],
    '2-4': [{ inputs: ['0'] }, { inputs: ['30'] }, { inputs: ['90'] }],
    '2-5': [{ inputs: ['3661'] }, { inputs: ['59'] }, { inputs: ['3600'] }, { inputs: ['7384'] }],
    '2-6': [{ inputs: ['345'] }, { inputs: ['100'] }, { inputs: ['120'] }, { inputs: ['907'] }],
    '2-7': [{ inputs: ['2000'] }, { inputs: ['1996'] }, { inputs: ['2008'] }, { inputs: ['2020'] }, { inputs: ['1987'] }],
    '3-1': [{ inputs: [] }],
    '3-2': ['59', '60', '70', '80', '90', '100', '-1', '101', '69'].map(v => ({ inputs: [v] })),
    '3-3': ['2024', '2023', '2000', '1900', '2100'].map(v => ({ inputs: [v] })),
    '3-4': ['0', '1', '5', '7'].map(v => ({ inputs: [v] })),
    '3-5': [{ inputs: [] }],
    '3-6': [{ inputs: [] }],
    '3-7': ['2', '9', '17', '25', '97'].map(v => ({ inputs: [v] })),
    '3-8': [{ inputs: [] }],
    '3-9': [{ inputs: ['3,4,5'] }, { inputs: ['5,5,6'] }, { inputs: ['1,2,3'] }],
    '3-10': [{ inputs: ['32F'] }, { inputs: ['100C'] }, { inputs: ['98.6F'] }, { inputs: ['12K'] }],
    '3-11': BMI_CASES.map(({inputs})=>({inputs})),
    '3-12': [{ inputs: ['0,1,1'] }, { inputs: ['1,-3,2'] }, { inputs: ['1,0,1'] }, { inputs: ['1,2,1'] }],
    '4-1': [{ inputs: [] }],
    '4-2': [{ inputs: [] }],
    '4-3': [{ inputs: [] }],
    '4-4': ['2024.3.1', '2023.3.1', '2024.1.5', '2023.12.31', '2024.12.31'].map(v => ({ inputs: [v] })),
    '5-1': [{ inputs: [] }],
    '5-2': [{ inputs: [] }],
    '5-3': [{ inputs: ['hello'] }, { inputs: ['aba c'] }],
    '5-4': [{ inputs: [] }],
    '6-1': [
      { inputs: ['Your smile will make my whole world bright.'] },
      { inputs: ['short'] },
      { inputs: ['Your smile will make my whole world bright?'] }
    ],
    '6-2': [{ inputs: ['very important person'] }, { inputs: ['central processing unit'] }, { inputs: ['world health organization'] }],
    '6-3': [{ inputs: ['1,2,3'] }, { inputs: ['3,4,5'] }],
    '6-4': [{ inputs: ['5'] }, { inputs: ['1'] }],
    '7-1': [{ inputs: [] }],
    '7-2': [{ inputs: [] }],
    '7-3': [{ inputs: [] }],
    '7-4': STUDENT_CASES.map(rows=>({inputs:[String(rows.length),...rows.flat()]}))
  }
  return table[id] || [{ inputs: [] }]
}

export function gradeQuestion(question, code, runs) {
  const cn = findChinesePunctuation(code)
  if (cn.length) {
    const hit = cn[0]
    return fail(`第 ${hit.line} 行出现了中文标点“${hit.char}”。请改成英文符号后再运行。这一行是：${hit.text.trim()}`)
  }
  if (!String(code).trim()) return fail('代码区还是空的。请先按题意编写程序，再点击运行或判题。')
  if (!Array.isArray(runs) || runs.length !== testsFor(question).length) return fail('测试未完整运行，请重新判题。')
  const req = checkCommonRequirements(question, code)
  if (req) return req
  for (const run of runs) {
    const bad = requireNoError(run, code)
    if (bad) return bad
  }
  return gradeById(question, code, runs)
}

export { compact }
