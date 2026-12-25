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
  if (!includesNumber(text, expected, eps)) return false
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

function compactFramework(text) {
  return String(text || '').replace(/\s+/g, '')
}

function checkFillFramework(question, code) {
  if (!question.template) return null
  const required = question.framework || []
  const compactCode = compactFramework(code)
  const missing = required.filter(snippet => !compactCode.includes(compactFramework(snippet)))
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
    const cases = [
      { sec: 3661, h: 1, m: 1, s: 1 },
      { sec: 59, h: 0, m: 0, s: 59 },
      { sec: 3600, h: 1, m: 0, s: 0 },
      { sec: 7384, h: 2, m: 3, s: 4 }
    ]
    for (let i = 0; i < cases.length; i++) {
      const nums = extractNumbers(runs[i].stdout)
      const { h, m, s, sec } = cases[i]
      const allowed = new Set([h, m, s, sec, 60, 3600])
      const hit = nums.includes(h) && nums.includes(m) && nums.includes(s)
      const foreign = nums.some(n => cases.some(other => other.sec !== sec && [other.h, other.m, other.s].includes(n) && !allowed.has(n)))
      if (!hit || foreign) return fail(`输入 ${sec} 秒应显示 ${h} 小时 ${m} 分 ${s} 秒，不能把其他测试的时间也打印出来。你的输出是：${normalizeOutput(runs[i].stdout) || '（没有输出）'}。小时用 //3600，分钟用 //60%60，秒用 %60。`)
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
    const out = first.stdout
    if (!/1\*1=1/.test(out) || !/9\*9=81/.test(out) || /1\*9=9[\s\S]*2\*1=2/.test(out.replace(/\s/g, ''))) {
      if (!/1\*1=1/.test(out) || !/2\*2=4/.test(out) || !/9\*9=81/.test(out)) {
        return fail(`倒三角乘法表应从 1*1=1 开始，第二行从 2*2=4 开始，最后一行是 9*9=81。你的输出是：${normalizeOutput(out).slice(0, 180) || '（没有输出）'}`)
      }
    }
    if (/2\*1=2/.test(out)) return fail('这是倒三角，第 2 行应从 2*2 开始，不应再出现 2*1。')
    const rows = normalizeOutput(out).split('\n').filter(Boolean)
    if (rows.length < 9) return fail(`倒三角应有 9 行，当前看到 ${rows.length} 行。外层循环控制行，内层从当前行号乘到 9。`)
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
    for (const n of [153, 370, 371, 407]) {
      if (!first.stdout.includes(String(n))) return fail(`水仙花数应包含 ${n}。你的输出是：${normalizeOutput(first.stdout) || '（没有输出）'}。三位数范围是 100 到 999，判断各位立方和是否等于自身。`)
    }
    if (extractNumbers(first.stdout).filter(n => n >= 100 && n <= 999).length > 6) {
      return fail('输出里出现了过多三位数，请确认只打印水仙花数。')
    }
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
    const primes = [2, 3, 5, 7, 11, 13, 17, 19, 23, 29, 31, 37, 41, 43, 47, 53, 59, 61, 67, 71, 73, 79, 83, 89, 97]
    const nums = extractNumbers(first.stdout).filter(n => n >= 2 && n <= 100)
    if (primes.some(p => !nums.includes(p))) return fail(`2~100 的素数没有输出完整。缺少：${primes.filter(p => !nums.includes(p)).join('、')}。你的输出是：${normalizeOutput(first.stdout) || '（没有输出）'}`)
    if (nums.some(n => !primes.includes(n))) return fail(`输出里包含了非素数：${nums.filter(n => !primes.includes(n)).join('、')}。`)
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
    const checks = [
      { out: runs[0].stdout, bmi: 22.86, who: '正常', nat: '正常', tip: '身高 1.75、体重 70' },
      { out: runs[1].stdout, bmi: 17.3, who: '偏瘦', nat: '偏瘦', tip: '身高 1.70、体重 50' },
      { out: runs[2].stdout, bmi: 24.22, who: '正常', nat: '偏胖', tip: '身高 1.70、体重 70' },
      { out: runs[3].stdout, bmi: 31.14, who: '肥胖', nat: '肥胖', tip: '身高 1.70、体重 90' }
    ]
    for (const item of checks) {
      const labels = ['偏瘦', '偏廋', '正常', '偏胖', '肥胖'].filter(label => item.out.includes(label)).map(label => label === '偏廋' ? '偏瘦' : label)
      const uniq = [...new Set(labels)]
      const allowed = [...new Set([item.who, item.nat])]
      const thin = item.who === '偏瘦' ? /偏瘦|偏廋/.test(item.out) : item.out.includes(item.who)
      const thinNat = item.nat === '偏瘦' ? /偏瘦|偏廋/.test(item.out) : item.out.includes(item.nat)
      if (!includesNumber(item.out, item.bmi, 0.08) || !thin || !thinNat || uniq.some(label => !allowed.includes(label))) {
        return fail(`${item.tip} 时，BMI 约 ${item.bmi}，国际应为 ${item.who}，国内应为 ${item.nat}。你的输出是：${normalizeOutput(item.out) || '（没有输出）'}。国内和国际的分界不同，24 和 28 附近要分开判断。`)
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
    const nums = extractNumbers(first.stdout)
    const counts = []
    for (let face = 2; face <= 12; face++) {
      const re = new RegExp(`点数\\s*${face}[^\\d]{0,8}(\\d+)`)
      const m = first.stdout.match(re)
      if (m) counts.push(Number(m[1]))
    }
    const used = counts.length === 11 ? counts : nums.filter(n => n > 1000 && n < 30000)
    if (used.length < 11) return fail(`应统计点数 2 到 12 各自出现的次数。你的输出是：${normalizeOutput(first.stdout).slice(0, 200) || '（没有输出）'}`)
    const total = used.slice(0, 11).reduce((a, b) => a + b, 0)
    if (Math.abs(total - 100000) > 5 && Math.abs(total - 100000) / 100000 > 0.001) {
      return fail(`两个骰子掷 100000 次，各点数次数之和应约为 100000，当前合计 ${total}。`)
    }
    const byFace = counts.length === 11 ? counts : used.slice(0, 11)
    if (!(byFace[5] > byFace[0] * 3 && byFace[5] > byFace[10] * 3)) {
      return fail(`点数 7 出现次数应明显多于 2 和 12。当前 2/7/12 的次数是 ${byFace[0]} / ${byFace[5]} / ${byFace[10]}。请确认每次是两个骰子点数相加。`)
    }
    if (!/概率|%/.test(first.stdout) && !byFace.every((_, i) => includesNumber(first.stdout, byFace[i] / 1000, 0.2))) {
      return fail('题目要求统计各点数出现的概率。请把每个点数的次数或百分比都输出出来，不要只打印最后一种点数。')
    }
    return ok()
  }

  if (id === '4-2') {
    const out = first.stdout
    if (/小偷不是\s*D|D\s*不是小偷|不是小偷的是\s*D|答案不是\s*D/.test(out)) {
      return fail(`结论否定了 D，但按“三人真话、一人假话”，小偷是 D。你的输出是：${normalizeOutput(out) || '（没有输出）'}。`)
    }
    const lines = normalizeOutput(out).split('\n').filter(Boolean)
    let concludedD = false
    for (const line of lines) {
      if (/假设/.test(line) || /不是小偷|都不是/.test(line)) continue
      const named = ['A', 'B', 'C', 'D'].filter(name => new RegExp(`(?:^|[^A-Za-z])${name}(?:[^A-Za-z]|$)`).test(line))
      const conclusion = /小偷是|小偷为|是小偷|答案是|答案为|小偷\s*[:：]|答案\s*[:：]|所以是/.test(line) || /(?:^|[^不])是\s*[ABCD]\s*$/.test(line.trim()) || /^[ABCD]$/.test(line.trim())
      if (!conclusion) continue
      if (named.some(name => name !== 'D')) {
        return fail(`有一行把 A、B、C 当作小偷结论列了出来。小偷只有 D。你的输出是：${normalizeOutput(out) || '（没有输出）'}。`)
      }
      if (named.length === 1 && named[0] === 'D') concludedD = true
    }
    if (concludedD) return ok()
    const bare = normalizeOutput(out)
    if (/^(?:答案是\s*)?D$/.test(bare)) return ok()
    if (/\bC\b/.test(bare) && !/\bD\b/.test(bare)) return fail('按题目条件逐一假设：只有小偷是 D 时，恰好三人说真话、一人说假话。输出 C 不符合“三人真话、一人假话”。请把 A、B、C、D 四句话都写成条件再统计。')
    return fail(`应分析出小偷是 D。你的输出是：${bare || '（没有输出）'}。`)
  }

  if (id === '4-3') {
    const out = first.stdout
    if (!out.includes('张强') || !out.includes('郭亮') || !out.includes('李万能')) return fail('应输出三名学生的成绩信息。')
    if (out.indexOf('张强') > out.indexOf('郭亮') || out.indexOf('郭亮') > out.indexOf('李万能')) {
      return fail('应按成绩从高到低输出：张强 98、郭亮 84、李万能 78。')
    }
    if (!/张强[\s\S]{0,24}98/.test(out) || !/郭亮[\s\S]{0,24}84/.test(out) || !/李万能[\s\S]{0,24}78/.test(out)) {
      return fail('学生和成绩要对应：张强 98、郭亮 84、李万能 78。不能把成绩对调。')
    }
    if (!includesNumber(out, 86.67, 0.02) && !includesNumber(out, 86.666, 0.02)) return fail(`平均分应为 86.67 左右。你的输出是：${normalizeOutput(out)}`)
    if (!/\[|\(|列表|张强/.test(code + out)) return fail('题目要求把成绩表保存到列表中。')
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
    const origin = 'Your smile will make my whole world bright.'
    if (!includesNumber(runs[0].stdout, 100, 0.2) && !/100(?:\.0+)?%/.test(runs[0].stdout) && !includesNumber(runs[0].stdout, 1, 0.001)) {
      return fail(`输入与原文完全一致时，准确率应为 100% 或 1。你的输出是：${normalizeOutput(runs[0].stdout) || '（没有输出）'}`)
    }
    if (!/长度不一致|重新输入|长度不同/.test(runs[1].stdout) && !includesNumber(runs[1].stdout, 0, 0)) {
      return fail('输入长度与原文不一致时，应提示长度不一致，或按题目参考程序的处理方式给出结果。')
    }
    const half = origin.slice(0, -1) + '?'
    if (half.length === origin.length && runs[2] && (/100(?:\.0+)?%/.test(runs[2].stdout) || includesNumber(runs[2].stdout, 1, 0.001))) {
      return fail('只改错最后一个字符时，准确率不应仍是 100%。请逐个比较对应位置的字符。')
    }
    return ok()
  }

  if (id === '6-2') {
    const acronyms = [
      [runs[0].stdout, 'VIP'],
      [runs[1].stdout, 'CPU'],
      [runs[2].stdout, 'WHO']
    ]
    for (const [text, expect] of acronyms) {
      const shown = ['VIP', 'CPU', 'WHO'].filter(item => new RegExp(item, 'i').test(text))
      if (shown.length !== 1 || shown[0] !== expect) return fail(`这次输入的缩略词应只输出 ${expect}，不能把其他例子的答案一起打印出来。你的输出是：${normalizeOutput(text) || '（没有输出）'}`)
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
    const top = ['will', 'that', 'is', 'we', 'in', 'freedom', 'have']
    for (const word of top) {
      if (!new RegExp(`\\b${word}\\b`).test(first.stdout)) return fail(`出现频率最高的单词应包含 ${word}。请先去掉标点，再排除 the、of、to、and、a、be，然后按次数从高到低取前 10 个。你的输出是：${normalizeOutput(first.stdout) || '（没有输出）'}`)
    }
    const shown = ['I', 'as', 'our'].filter(word => new RegExp(`\\b${word}\\b`).test(first.stdout))
    if (shown.length < 2) return fail('前 10 名里还应包含次数为 16 的 I、as、our。请确认统计了完整的 10 个单词，而不是只打印了最后一个。')
    if (/\bthe\b|\bof\b|\band\b/.test(first.stdout)) return fail('结果中不应包含 the、of、to、and、a、be。')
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
    if (!/最多[\s\S]{0,12}很满意|很满意[\s\S]{0,8}最多/.test(out) && !out.includes('很满意')) return fail('出现次数最多的评语是很满意。')
    return ok()
  }

  if (id === '7-3') {
    const content = first.files?.['file2.txt']
    if (!content) return fail('没有写出 D:\\file2.txt。请把排序后的整数保存到这个文件。')
    const nums = extractNumbers(content)
    const expect = [8, 41, 45, 63, 65, 68, 86, 95, 98, 150]
    if (expect.some((n, i) => nums[i] !== n) || nums.length < 10) {
      return fail(`file2.txt 中的整数应按从小到大排列：${expect.join(' ')}。当前文件内容是：${normalizeOutput(content) || '（空文件）'}`)
    }
    return ok()
  }

  if (id === '7-4') {
    const out = first.stdout
    if (!/张三[\s\S]{0,16}80/.test(out) || !/李四[\s\S]{0,16}70/.test(out) || !/语文[\s\S]{0,12}70/.test(out) || !/数学[\s\S]{0,12}80/.test(out) || !/英语[\s\S]{0,12}75/.test(out)) {
      return fail(`按测试数据，张三平均 80、李四平均 70，语文平均 70、数学平均 80、英语平均 75，名称和分数要对应。你的输出是：${normalizeOutput(out) || '（没有输出）'}`)
    }
    if (!first.files?.['file3.txt']) return fail('应新建并写入成绩文件，参考路径为 D:\\file3.txt。')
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
  const roots = extractNumbers(text).filter(n => expected.some(item => almostEqual(n, item, 0.02)))
  return expected.every(item => roots.some(n => almostEqual(n, item, 0.02)))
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
  const hits = extractNumbers(text).filter(n => almostEqual(n, root, 0.02))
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
  if (id === '3-11') {
    const checks = [
      { bmi: 22.86, who: '正常', nat: '正常' },
      { bmi: 17.3, who: '偏瘦', nat: '偏瘦' },
      { bmi: 24.22, who: '正常', nat: '偏胖' },
      { bmi: 31.14, who: '肥胖', nat: '肥胖' }
    ]
    const item = checks[index]
    if (!item) return false
    const thin = item.who === '偏瘦' ? /偏瘦|偏廋/.test(out) : out.includes(item.who)
    const thinNat = item.nat === '偏瘦' ? /偏瘦|偏廋/.test(out) : out.includes(item.nat)
    return includesNumber(out, item.bmi, 0.08) && thin && thinNat
  }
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
    '3-11': [{ inputs: ['1.75,70'] }, { inputs: ['1.70,50'] }, { inputs: ['1.70,70'] }, { inputs: ['1.70,90'] }],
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
    '7-4': [{ inputs: ['2', '001', '张三', '80', '90', '70', '002', '李四', '60', '70', '80'] }]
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
  const req = checkCommonRequirements(question, code)
  if (req) return req
  for (const run of runs) {
    const bad = requireNoError(run, code)
    if (bad) return bad
  }
  return gradeById(question, code, runs)
}

export { compact }
