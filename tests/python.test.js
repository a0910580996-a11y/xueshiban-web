import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, mkdtempSync, writeFileSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { spawnSync } from 'node:child_process'
import { gradeQuestion, testsFor, diagnoseRuntime, findChinesePunctuation, inputPlans, chooseGradedRun, caseLooksRight } from '../python-grade.js'
import { pythonQuestion, pythonHome } from '../python-view.js'
import { escapeHtml } from '../domain.js'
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

function runPlan(code, plan) {
  const cwd = mkdtempSync(join(tmpdir(), 'py-lab-'))
  for (const name of ['file1.txt', 'ihad.txt', 'result.txt']) {
    writeFileSync(join(cwd, name), readFileSync(new URL(name, filesRoot)))
  }
  const result = spawnSync('python3', ['-c', mapCode(code, cwd)], {
    input: plan.join('\n') + (plan.length ? '\n' : ''),
    encoding: 'utf8',
    cwd,
    timeout: 15000
  })
  return {
    ok: result.status === 0,
    stdout: result.stdout || '',
    stderr: result.stderr || '',
    error: result.stderr || '',
    files: {
      'file2.txt': existsSync(join(cwd, 'file2.txt')) ? readFileSync(join(cwd, 'file2.txt'), 'utf8') : null,
      'file3.txt': existsSync(join(cwd, 'file3.txt')) ? readFileSync(join(cwd, 'file3.txt'), 'utf8') : null
    }
  }
}

function runLocal(question, index, code, inputs) {
  const attempts = []
  for (const plan of inputPlans(question, { inputs })) {
    const run = runPlan(code, plan)
    attempts.push(run)
    if (caseLooksRight(question, index, run)) break
  }
  return chooseGradedRun(question, index, attempts)
}

function gradeCode(question, code) {
  const runs = testsFor(question).map((item, index) => runLocal(question, index, code, item.inputs || []))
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
  const syn = runPlan(indent, ['95'])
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
    assert.match(html, /查看参考程序/)
    assert.doesNotMatch(html, /收起参考程序/)
    assert.equal(html.includes(escapeHtml(q.reference)), false, `${q.id} 默认页露出了参考程序正文`)
    assert.doesNotMatch(html, /示例输入/)
    assert.doesNotMatch(html, /运行输出/)
    if (q.template) assert.match(html, /请在此补充/)
    assert.match(html, />讲解</)
    assert.equal((html.match(/本题新增/g) || []).length, 1, q.id)
    assert.doesNotMatch(q.teach.join('\n'), /本题新增/)
    assert.doesNotMatch(html, /原参考答案已更正|进度保存在当前浏览器/)
    assert.doesNotMatch(html, /\sstyle=/)
  }
  const home = pythonHome(bank, {})
  assert.match(home, /编程实操/)
  assert.match(home, /#code\/2-1/)
})

test('参考程序默认不出现在题目页，展开后才显示', () => {
  for (const q of bank.questions) {
    const closed = pythonQuestion(bank, q, { code: q.template || '', passed: {}, refOpen: false })
    const opened = pythonQuestion(bank, q, { code: q.template || '', passed: {}, refOpen: true })
    assert.equal(closed.includes(escapeHtml(q.reference)), false, q.id)
    assert.match(closed, /查看参考程序/)
    assert.doesNotMatch(closed, /示例输入|运行输出/)
    assert.match(opened, /收起参考程序/)
    assert.match(opened, /示例输入/)
    assert.match(opened, /运行输出/)
    assert.equal(opened.includes(escapeHtml(q.reference)), true, q.id)
    assert.match(opened, />讲解</)
    if (q.template) assert.match(closed, /请在此补充/)
  }
})

test('等价输入可通过，已指出的错答不能通过', () => {
  const byId = id => bank.questions.find(q => q.id === id)
  const triangle = `import math
a=float(input())
b=float(input())
c=float(input())
if a+b>c and b+c>a and c+a>b:
    t=(a+b+c)/2
    print(math.sqrt(t*(t-a)*(t-b)*(t-c)))
else:
    print("不能构成三角形")`
  assert.equal(gradeCode(byId('3-9'), triangle).result.pass, true)
  const triangleSpace = `import math
a,b,c=map(float, input().split())
if a+b>c and b+c>a and c+a>b:
    t=(a+b+c)/2
    print(math.sqrt(t*(t-a)*(t-b)*(t-c)))
else:
    print("不能构成三角形")`
  assert.equal(gradeCode(byId('3-9'), triangleSpace).result.pass, true)
  assert.equal(gradeCode(byId('3-9'), byId('3-9').reference).result.pass, true)

  const bmi = `h=float(input())
w=float(input())
bmi=w/h/h
print(bmi)
if bmi<18.5:
    print("偏瘦","偏瘦")
elif bmi<24:
    print("正常","正常")
elif bmi<25:
    print("正常","偏胖")
elif bmi<28:
    print("偏胖","偏胖")
elif bmi<30:
    print("偏胖","肥胖")
else:
    print("肥胖","肥胖")`
  assert.equal(gradeCode(byId('3-11'), bmi).result.pass, true)

  const quad = `import math, cmath
a=float(input())
b=float(input())
c=float(input())
if a==0:
    print("不是二次方程")
else:
    d=b*b-4*a*c
    if d>=0:
        print((-b+math.sqrt(d))/(2*a))
        print((-b-math.sqrt(d))/(2*a))
    else:
        print((-b+cmath.sqrt(d))/(2*a))
        print((-b-cmath.sqrt(d))/(2*a))`
  assert.equal(gradeCode(byId('3-12'), quad).result.pass, true)
  const fakeRoots = `a,b,c=eval(input())
if a==0:
    print("不是二次方程")
else:
    print(1,2,-1,0)`
  const fake = gradeCode(byId('3-12'), fakeRoots).result
  assert.equal(fake.pass, false)
  assert.match(fake.message, /i 和 -i|两个根都是 -1|1 和 2/)

  const fact = `def f(n):
    s=1
    for i in range(1,n+1):
        s*=i
    return s
a=int(input())
b=int(input())
c=int(input())
print(f(a)+f(b)+f(c))`
  assert.equal(gradeCode(byId('6-3'), fact).result.pass, true)

  const unsorted = `s=input()
d={}
for ch in s:
    d[ch]=d.get(ch,0)+1
for ch,n in d.items():
    print(ch, n)`
  const unsortedResult = gradeCode(byId('5-3'), unsorted).result
  assert.equal(unsortedResult.pass, false)
  assert.match(unsortedResult.message, /从大到小|hello|次数/)

  const alwaysHello = `s=input()
d={"h":1,"e":1,"l":2,"o":1}
for ch,n in sorted(d.items(), key=lambda x:x[1], reverse=True):
    print(ch, n)`
  const helloOnly = gradeCode(byId('5-3'), alwaysHello).result
  assert.equal(helloOnly.pass, false)
  assert.match(helloOnly.message, /aba c|空格|a 出现/)

  const listed = `print('Python','C++','C','Java','C#','VB.NET')`
  const listedResult = gradeCode(byId('5-4'), listed).result
  assert.equal(listedResult.pass, false)
  assert.match(listedResult.message, /上榜|同时前五|只在 IEEE|只在一个榜单|四个问题/)
  const numbered = `setI={'Python','C++','C','Java','C#'}
setT={'Java','C','Python','C++','VB.NET'}
print("(1)", setI|setT)
print("(2)", setI&setT)
print("(3)", setI-setT)
print("(4)", setI^setT)`
  assert.equal(gradeCode(byId('5-4'), numbered).result.pass, true)
  assert.equal(gradeCode(byId('5-4'), byId('5-4').reference).result.pass, true)
})

test('否定答案、对应关系写反和打印全部候选都不能通过', () => {
  const byId = id => bank.questions.find(q => q.id === id)
  // 赵鑫老师《编程复习题.docx》第4章第2题：原参考程序输出 C。
  // D 说 C 冤枉自己，条件为 x != 'D'；四句话的完整枚举与原参考公式一致。
  assert.equal(gradeCode(byId('4-2'), byId('4-2').reference).result.pass, true)
  for (const conclusion of ['C','答案是C','所以是C','小偷：C','答案：C','是C']) {
    assert.equal(gradeCode(byId('4-2'), 'print('+JSON.stringify(conclusion)+')').result.pass,true,conclusion)
  }
  for (const conclusion of ['D','小偷是D','小偷不是 C','小偷是 A B C D','A是小偷']) {
    assert.equal(gradeCode(byId('4-2'), 'print('+JSON.stringify(conclusion)+')').result.pass,false,conclusion)
  }
  const trace = `suspects=['A','B','C','D']
for x in suspects:
    said=[x!='A',x=='C',x=='D',x!='D']
    print("假设",x,"是小偷，说真话的人数是",sum(said))
    if sum(said)==3:
        print("小偷是：",x)
        break`
  assert.equal(gradeCode(byId('4-2'), trace).result.pass,true)
  assert.equal(gradeCode(byId('4-2'), 'print("假设 A 是小偷")\nprint("所以是C")').result.pass,true)
  assert.equal(gradeCode(byId('4-2'), 'print("小偷是 A B D")\nprint("小偷是：C")').result.pass,false)

  assert.equal(gradeCode(byId('5-1'), byId('5-1').reference).result.pass, true)
  const swapped = `print("江苏 7")
print("浙江 12")
print("山东 5")
print("安徽 4")
print("福建 2")
print("吉林 1")`
  assert.equal(gradeCode(byId('5-1'), swapped).result.pass, false)

  const months = `m=int(input())
print('Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec')`
  assert.equal(gradeCode(byId('2-2'), months).result.pass, false)
  assert.equal(gradeCode(byId('2-2'), byId('2-2').reference).result.pass, true)
  assert.equal(gradeCode(byId('2-2'), `m=int(input())
months=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec']
print(months[m-1])`).result.pass, true)

  const grades = `s=eval(input())
print('A B C D E 成绩有误')`
  assert.equal(gradeCode(byId('3-2'), grades).result.pass, false)
  assert.equal(gradeCode(byId('3-2'), byId('3-2').reference).result.pass, true)

  const zodiac = `y=int(input())
print('鼠牛虎兔龙蛇马羊猴鸡狗猪')`
  assert.equal(gradeCode(byId('2-7'), zodiac).result.pass, false)
  assert.equal(gradeCode(byId('2-7'), byId('2-7').reference).result.pass, true)

  assert.equal(gradeCode(byId('2-1'), `a,b,c=80,90,70
input()
print(80, 100, 69)`).result.pass, false)
  assert.equal(gradeCode(byId('3-4'), `n=int(input("请输入n的值："))
s=1
for i in range(1, n+1):
    s*=i
print(1, 120, 5040)
print(f"{n}!={s}")`).result.pass, false)
  assert.equal(gradeCode(byId('5-2'), `print("女生共有2名，男生共有4名")
print("李四 王二 丁克")`).result.pass, false)
  assert.equal(gradeCode(byId('7-2'), `print("很满意 18")
print("满意 27")
print("一般 14")
print("不满意 28")
print("很满意")`).result.pass, false)
})

test('结果旁边打印输入或计算过程仍应通过', () => {
  const byId = id => bank.questions.find(q => q.id === id)
  const cases = [
    ['2-1', `a,b,c=eval(input()),eval(input()),eval(input())
print("三项成绩", a, b, c)
print("总评", a*0.4+b*0.3+c*0.3)`],
    ['2-3', `n=input()
print("输入", n, "各位", n[0], n[1], n[2])
print(int(n[0])+int(n[1])+int(n[2]))`],
    ['2-5', `sec=int(input())
print("输入秒数", sec)
print(sec//3600, (sec//60)%60, sec%60)`],
    ['2-6', `n=input()
print("原数", n)
print(int(n[::-1]))`],
    ['3-4', `n=int(input("请输入n的值："))
s=1
for i in range(1, n+1):
    s*=i
    print("乘到", i, "当前是", s)
print(f"{n}!={s}")`],
    ['4-4', `date=input()
y,m,d=map(int, date.split('.'))
days=[0,31,28,31,30,31,30,31,31,30,31,30,31]
if y%400==0 or (y%4==0 and y%100!=0):
    days[2]=29
print("输入日期", date)
print(sum(days[:m])+d)`],
    ['2-3-lines', `n=int(input())
print(n//100)
print(n//10%10)
print(n%10)
print(n//100 + n//10%10 + n%10)`],
    ['6-4', `def fact(n):
    print("计算", "*".join(str(i) for i in range(1, n+1)) or "1")
    s=1
    for i in range(1, n+1):
        s*=i
        print(s)
    return s
n=int(input())
print(fact(n))`],
    ['5-2', `print("男生共有2名")
print("女生共有4名")
print("李四 王二 丁克")`]
  ]
  for (const [id, code] of cases) {
    const graded = gradeCode(byId(id.replace('-lines', '')), code)
    assert.equal(graded.result.pass, true, `${id}: ${graded.result.message}`)
  }
})

test('分行打印其他测试的候选答案不能通过', () => {
  const byId = id => bank.questions.find(q => q.id === id)
  const dumps = [
    ['2-1', 'input(); input(); input()\nprint(80)\nprint(100)\nprint(69)'],
    ['2-3', 'input()\nprint(6)\nprint(17)\nprint(1)'],
    ['2-6', 'input()\nprint(543)\nprint(1)\nprint(21)\nprint(709)'],
    ['3-4', `n=int(input("请输入n的值："))
s=1
for i in range(1, n+1):
    s*=i
print(f"{n}!={s}")
print(1)
print(120)
print(5040)`],
    ['6-3', `def f(n):
    s=1
    for i in range(1, n+1):
        s*=i
    return s
a,b,c=eval(input())
print(f(a)+f(b)+f(c))
print(9)
print(150)`],
    ['6-4', `def f(n):
    s=1
    for i in range(1, n+1):
        s*=i
    return s
n=int(input())
print(f(n))
print(120)
print(1)`],
    ['4-4', `date=input()
y,m,d=map(int, date.split('.'))
days=[0,31,28,31,30,31,30,31,31,30,31,30,31]
if y%400==0 or (y%4==0 and y%100!=0):
    days[2]=29
print(sum(days[:m])+d)
print(61)
print(60)
print(5)
print(365)
print(366)`],
    ['3-9', `a,b,c=eval(input())
if a+b>c and a+c>b and b+c>a:
    t=(a+b+c)/2
    print((t*(t-a)*(t-b)*(t-c))**0.5)
else:
    print("不能构成三角形")
print(6)
print(12)`],
    ['3-10', `s=input()
v=float(s[:-1]); u=s[-1]
if u in 'Ff': print((v-32)/1.8, 'C')
elif u in 'Cc': print(v*1.8+32, 'F')
else: print('有误')
print(0)
print(212)
print(37)`]
  ]
  for (const [id, code] of dumps) {
    assert.equal(gradeCode(byId(id), code).result.pass, false, id)
  }
  assert.equal(gradeCode(byId('3-9'), `a,b,c=eval(input())
print("不能构成三角形")
print(6)`).result.pass, false)
})

test('刷题页 Python 科目提供编程实操入口，且不改选择题数据', () => {
  const catalog = JSON.parse(readFileSync(new URL('../quiz-data.json', import.meta.url), 'utf8'))
  const html = quizView(catalog, quizScope(catalog, { ...initialQuiz(), course: 'python' }), false, false, '', { archive: true })
  assert.match(html, /href="#code"/)
  assert.match(html, /编程实操/)
  assert.equal(catalog.find(c => c.id === 'python').files.find(f => f.id === 'book').ids.length, 130)
})

test('审校回归：实际执行错误程序，逐题拒绝曾被误放行的输出', () => {
  const byId = id => bank.questions.find(q=>q.id===id)
  const cases = [
    ['2-5', q=>q.reference.replace('print(h,":",m,":",s)','print(s,":",m,":",h)')],
    ['2-5', q=>q.reference.replace('print(h,":",m,":",s)','print(x)')],
    ['3-1', q=>q.reference.replace('range(i,10)','range(i,i+1)')],
    ['3-6', q=>q.reference+'\nprint(999)'],
    ['3-8', q=>q.reference+'\nprint(1,101)'],
    ['3-11', q=>q.reference.replace("国际'{who}', 国内'{nat}'","国际'{nat}', 国内'{who}'")],
    ['4-3', q=>q.reference.replace('avg = sum([c[2] for c in lst])/len(lst)','avg = 88')],
    ['6-1', q=>q.reference.replace('return right/len(origin)','return int(right == len(origin))')],
    ['6-2', q=>q.reference.replace('.upper()', '.lower()')],
    ['7-1', q=>q.reference.replace('print(f"{word:<10}{count:>5}")','print(f"{word:<10}{1:>5}")')],
    ['7-2', q=>q.reference.replace('mostComment=comments[commentCnts.index(most)]','mostComment="不满意"')],
    ['7-3', q=>q.reference+'\nwith open(r"D:\\file2.txt","a") as f: f.write("999\\n")'],
    ['7-4', q=>q.reference+'\nwith open(r"D:\\file3.txt","w") as f: f.write("学号和成绩丢失")'],
    ['4-1', q=>q.reference.replace('rate=faces[i]/100000*100','rate=0')],
    ['3-12', q=>q.reference.replace('print(f"x1={x1:.2f}")','print(f"x1={999 if d>0 else x1:.2f}")').replace('print(f"x2={x2:.2f}")','print(f"x2={999 if d>0 else x2:.2f}")')],
    ['5-3', q=>q.reference+'\nprint("z : 0")']
  ]
  for (const [id,change] of cases) {
    const q=byId(id), code=change(q)
    assert.notEqual(code,q.reference,id)
    const {result,runs}=gradeCode(q,code)
    assert.ok(runs.every(r=>r.ok),`${id}: 错误示例应能运行而不是语法错误。${runs.map(r=>r.stderr).join('\n')}`)
    assert.equal(result.pass,false,`${id} 错误程序不应通过。`)
  }
})

test('审校回归：源参考与可行等价解仍能通过，新增边界实际运行', () => {
  const byId=id=>bank.questions.find(q=>q.id===id)
  const cases=[
    ['2-5', 'x=int(input())\nh,m=divmod(x,3600)\nm,s=divmod(m,60)\nprint(h,m,s)'],
    ['3-6', byId('3-6').reference.replace('range(100,1000)','range(999,99,-1)')],
    ['3-8', byId('3-8').reference.replace('range(2,101)','range(100,1,-1)')],
    ['3-11', byId('3-11').reference.replace("国际'{who}', 国内'{nat}'","国内'{nat}', 国际'{who}'")],
    ['4-1', byId('4-1').reference.replace(/    print\("点数\{\}共出现了\{\}次".*\n    print\("出现概率\{:.2f\}%".*/, '    print(i, faces[i]/100000)')],
    ['6-1', byId('6-1').reference.replace(':.2%','')],
    ['7-1', byId('7-1').reference.replace('print(f"{word:<10}{count:>5}")','print(word,":",count)')],
    ['7-2', byId('7-2').reference.replace('print(f"调查结果中，出现次数最多的评语是{mostComment}")','print(mostComment)')]
  ]
  for (const [id,code] of cases) {
    const {result,runs}=gradeCode(byId(id),code)
    assert.equal(result.pass,true,`${id}: ${result.message}\n${runs.map(r=>r.stderr||r.stdout).join('\n---\n')}`)
  }
  assert.equal(testsFor(byId('3-11')).length,9)
  assert.equal(testsFor(byId('7-4')).length,2)
})

test('修正 4-2 原参考答案后，只要求该题重新判题，不删除其他通过状态或草稿',async()=>{
  const data=new Map([
    ['xueshiban:python-pass',JSON.stringify({'4-2':true,'2-2':true})],
    ['xueshiban:python-code',JSON.stringify({'4-2':'old draft'})]
  ])
  const previous=globalThis.localStorage
  Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{
    getItem:key=>data.get(key)??null,
    setItem:(key,value)=>data.set(key,value)
  }})
  try {
    const {loadPassed,loadDrafts,savePassed}=await import('../python-page.js')
    assert.deepEqual(loadPassed(),{'2-2':true})
    assert.equal(loadDrafts()['4-2'],'old draft')
    savePassed('3-5')
    assert.deepEqual(loadPassed(),{'2-2':true,'3-5':true})
    savePassed('4-2')
    assert.deepEqual(loadPassed(),{'4-2':true,'2-2':true,'3-5':true})
  } finally {
    Object.defineProperty(globalThis,'localStorage',{configurable:true,value:previous})
  }
})

test('编程目录展示每道题的题型，O/P卷原题明确区分参考分类', () => {
  const home = pythonHome(bank)
  assert.match(home, /选择题 20 道 × 1 分/)
  assert.match(home, /编程填空题 2 道 × 10 分/)
  assert.match(home, /基本编程题 2 道 × 15 分/)
  assert.match(home, /综合应用题 2 道 × 15 分/)
  const actual = {'2-2':'基本编程题 · O卷第3题','2-4':'编程填空题 · P卷第2题','3-3':'编程填空题 · O卷第2题','3-4':'编程填空题 · O卷第1题','3-5':'编程填空题 · P卷第1题','3-6':'基本编程题 · P卷第3题','5-1':'基本编程题 · O卷第4题','5-2':'基本编程题 · P卷第4题','6-1':'综合应用题 · O卷第5题','6-2':'综合应用题 · P卷第5题','7-1':'综合应用题 · P卷第6题','7-2':'综合应用题 · O卷第6题'}
  assert.equal(bank.questions.filter(q => q.exam?.length).length, Object.keys(actual).length)
  for (const q of bank.questions) {
    const expected = actual[q.id] || (q.chapter >= 6 ? '参考：综合应用题' : '参考：基本编程题')
    const nav = home.split('href="#code/' + q.id + '"')[1].split('</a>')[0]
    assert.ok(nav.includes(expected), q.id + ' 目录缺少正确类型')
    const detail = pythonQuestion(bank, q, { passed: {} }).split('class="py-type-row"')[1].split('</div>')[0]
    assert.ok(detail.includes(expected), q.id + ' 题目缺少正确类型')
    if (!actual[q.id]) assert.match(detail, /实际考试以老师公布为准/)
  }
})

test('35道编程题背题模式自动显示标准参考程序和完整解析，导航保持模式', () => {
  const home = pythonHome(bank, {'2-1':true}, true)
  assert.match(home, /已浏览 (?:<span[^>]*>)?1(?:<\/span>)? \/ 35 题/)
  assert.match(home, /href="#code\/2-2\/memorize">继续背题/)
  for (const [i,q] of bank.questions.entries()) {
    const html = pythonQuestion(bank, q, {memorize:true, passed:{[q.id]:true}, code:'private draft', refOpen:false})
    assert.ok(html.includes(escapeHtml(q.reference)), q.id)
    assert.match(html, /示例输入/)
    assert.match(html, /运行输出/)
    assert.match(html, /讲解/)
    for (const line of q.teach) {
      assert.ok(line.length > 0, q.id)
    }
    assert.doesNotMatch(html, /id="py-code"|data-action="py-grade"|data-action="py-reset"|data-action="py-run"|data-action="py-ref-toggle"|private draft/)
    assert.match(html, /已浏览 (?:<span[^>]*>)?1(?:<\/span>)? \/ 35 题/)
    assert.doesNotMatch(html, /class="py-nav-item[^"]*is-pass/)
    assert.ok(html.includes('href="#code/'+q.id+'"'), q.id+' 切换实操')
    if(i>0) assert.ok(html.includes('href="#code/'+bank.questions[i-1].id+'/memorize" data-study-nav="prev"'))
    if(i<bank.questions.length-1) assert.ok(html.includes('href="#code/'+bank.questions[i+1].id+'/memorize" data-study-nav="next"'))
    else assert.match(html, /href="#code\/\/memorize">返回目录/)
    const normal = pythonQuestion(bank,q,{code:'private draft',passed:{}})
    assert.match(normal, /id="py-code"/)
    assert.match(normal, /data-action="py-grade"/)
    assert.match(normal, /private draft/)
    assert.equal(normal.includes(escapeHtml(q.reference)), false, q.id)
  }
})

test('背题进度与实操草稿和通过状态独立保存', async () => {
  const saved=new Map([
    ['xueshiban:python-code', JSON.stringify({'2-1':'my draft'})],
    ['xueshiban:python-pass', JSON.stringify({'2-2':true})]
  ])
  const previous=globalThis.localStorage
  Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{getItem:key=>saved.get(key)??null,setItem:(key,value)=>saved.set(key,value)}})
  try {
    const {loadMemorized,markMemorized,loadDrafts,loadPassed,renderPython}=await import('../python-page.js')
    const before=[saved.get('xueshiban:python-code'),saved.get('xueshiban:python-pass')]
    markMemorized('2-1'); markMemorized('2-1'); markMemorized('2-4')
    assert.deepEqual(loadMemorized(), {'2-1':true,'2-4':true})
    assert.deepEqual(loadDrafts(), {'2-1':'my draft'})
    assert.deepEqual(loadPassed(), {'2-2':true})
    const memo=renderPython(bank,{id:'2-1',memorize:true})
    assert.match(memo,/已浏览 (?:<span[^>]*>)?2(?:<\/span>)? \/ 35 题/)
    const practice=renderPython(bank,{id:'2-1',code:'my draft'})
    assert.match(practice,/my draft/)
    assert.deepEqual([saved.get('xueshiban:python-code'),saved.get('xueshiban:python-pass')],before)
  } finally { Object.defineProperty(globalThis,'localStorage',{configurable:true,value:previous}) }
})

test('切编程题、背题与重新渲染时保留目录独立滚动位置', async () => {
  const {renderPythonInto} = await import('../python-page.js')
  let nav = {scrollTop: 478, scrollLeft: 0, marker: 'old'}
  const root = {
    querySelector: selector => selector === '.py-nav' ? nav : null,
    set innerHTML(html) { this.html = html; nav = {scrollTop:0, scrollLeft:0} }
  }
  renderPythonInto(root, bank, {id:'3-6'})
  assert.equal(nav.scrollTop,478)
  assert.match(root.html,/水仙花数/)
  assert.match(root.html,/id="py-code"/)
  assert.notEqual(nav.marker,'old')
  nav.scrollTop=710
  renderPythonInto(root,bank,{id:'6-2',memorize:true})
  assert.equal(nav.scrollTop,710)
  assert.doesNotMatch(root.html,/id="py-code"/)
  nav.scrollTop=0
  renderPythonInto(root,bank,{id:'2-1'})
  assert.equal(nav.scrollTop,0)
  nav=null
  renderPythonInto(root,bank,{id:'2-1'})
  assert.equal(nav.scrollTop,0)
})

test('Python回车智能缩进遵循代码块、注释、字符串和续行', async () => {
  const {pythonNewline,pythonBackspace,pythonOutdent,pythonIndent}=await import('../python-page.js')
  const cases=[
    ['if x > 0:', '\n    '],
    ['if x > 0:  # true branch', '\n    '],
    ['if x > 0:\n    print(x)', '\n    '],
    ['if x > 0:\n    for i in range(x):', '\n        '],
    ['if x > 0:\n    if y:', '\n        '],
    ['if x > 0:\n    print("x:")', '\n    '],
    ['s = "not a block:"', '\n'],
    ['# comment:', '\n'],
    ['a = {"key":', '\n    '],
    ['print(\n    123)', '\n'],
    ['if (\n    x > 0):', '\n    '],
    ['def f():\n    return 1', '\n'],
    ['for i in range(3):\n    pass', '\n'],
    ['def f():\n    x = 3\n    # comment:', '\n    '],
    ['def f():\n    """line:', '\n    '],
    ['if test:\n    ', '\n    '],
  ]
  for(const [code,expected] of cases) assert.equal(pythonNewline(code,code.length),expected,code)
  assert.equal(pythonNewline('if True: print(1)',8),'\n    ')
  assert.deepEqual(pythonBackspace('x\n        ',10),{start:6,end:10,text:''})
  assert.deepEqual(pythonBackspace('  ',2),{start:0,end:2,text:''})
  assert.equal(pythonBackspace('    x',5),null)
  assert.equal(pythonBackspace('    x',0,4),null)
  assert.deepEqual(pythonOutdent('    x\n    y',4,11),{start:0,end:11,text:'x\ny',selectionStart:0,selectionEnd:3})
  assert.equal(pythonOutdent('x',1),null)
  assert.deepEqual(pythonIndent('  ',2),{start:2,end:2,text:'  '})
  assert.deepEqual(pythonIndent('x\ny',0,3),{start:0,end:3,text:'    x\n    y',selectionStart:4,selectionEnd:11})
  assert.deepEqual(pythonIndent('abc',1,2),{start:0,end:0,text:'    ',selectionStart:5,selectionEnd:6})
})

test('题目笔记按题目及科目独立存储，不改变已有练习数据；允许修改和删除', async () => {
  const {readNotes,writeNote,noteEntries,noteContextPython,noteContextQuiz,NOTE_KEY} = await import('../notes.js')
  const vals = new Map([['xueshiban:python-code','{"3-6":"original"}'],['xueshiban:quiz-v1','{"practice":{}}']])
  const store = {getItem:k=>vals.get(k),setItem:(k,v)=>vals.set(k,v)}
  const q = noteContextPython(bank.questions.find(q=>q.id==='3-6'))
  const q2 = noteContextPython(bank.questions.find(q=>q.id==='3-7'))
  const choice = noteContextQuiz({id:'alias',canonicalId:'3-6',course:{id:'python',subject:'Python',questions:{'3-6':{stem:'选择题'}}}})
  assert.notEqual(q.key,choice.key)
  assert.equal(q.href,'#code/3-6')
  assert.equal(writeNote(store,q,'循环范围 < 1000\n缩进',1),true)
  assert.equal(writeNote(store,q2,'注意边界',2),true)
  assert.equal(writeNote(store,choice,'不要混淆',3),true)
  assert.equal(noteEntries(readNotes(store)).length,3)
  assert.equal(noteEntries(readNotes(store))[0].key,choice.key)
  assert.equal(readNotes(store)[q.key].text,'循环范围 < 1000\n缩进')
  writeNote(store,q,'修改后的笔记',4)
  assert.equal(readNotes(store)[q.key].text,'修改后的笔记')
  writeNote(store,q,'')
  assert.equal(readNotes(store)[q.key],undefined)
  assert.equal(vals.get('xueshiban:python-code'),'{"3-6":"original"}')
  assert.equal(vals.get('xueshiban:quiz-v1'),'{"practice":{}}')
  assert.equal(writeNote({getItem:()=>null,setItem:()=>{throw Error()}},q,'失败'),false)
  vals.set(NOTE_KEY,'not json')
  assert.deepEqual(readNotes(store),{})
})
