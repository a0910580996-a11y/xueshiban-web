import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { quizCoursesForView, resolveQuizCourse } from '../archive.js'
import { initialQuiz, quizScope, migrateMathMerged, reviewAfterPracticeAnswer, answerQuestion, revealOpen, hideOpen, outlineIds, isOpen, allQuestions, assemblePaper, beginRun, finishRun, setPaperScore, paperScore, answerPaperQuestion, summarize, markMistake, moveTo } from '../quiz.js'
import { quizView, formatAnnotated } from '../student-view.js'
import { formatRich } from '../math.js'

const catalog = JSON.parse(readFileSync(new URL('../quiz-data.json', import.meta.url), 'utf8'))
const preview = catalog.filter(course => course.id === 'probability' || course.id === 'analysis')
const probabilityIds = (courses, chapter) => {
  const course = courses.find(item => item.id === 'probability')
  const group = course.outlines.must.find(item => item.id === chapter)
  return group.types.flatMap(type => type.ids)
}

test('默认刷题页打开概率论与数学分析，已考科目仍只在归档里', () => {
  assert.deepEqual(catalog.map(course => course.id), ['python', 'psychology', 'xigai', 'gangyao', 'english', 'probability', 'analysis'])
  assert.deepEqual(preview.map(course => course.id), ['probability', 'analysis'])
  assert.deepEqual(quizCoursesForView(catalog, false).map(course => course.id), ['gangyao', 'probability', 'analysis'])
  assert.deepEqual(quizCoursesForView(catalog, true).map(course => course.id), catalog.map(course => course.id))
  assert.equal(resolveQuizCourse({ hashCourse: 'probability', catalogIds: catalog.map(course => course.id) }), 'probability')
  assert.equal(resolveQuizCourse({ hashCourse: 'analysis', catalogIds: catalog.map(course => course.id) }), 'analysis')
  assert.equal(preview.every(course => course.preview !== true), true)
})

test('预览题库按章节和题型划分，答案与解析完整，且不含明确不考的主题', () => {
  const banned = /卷积|增补变量|含参积分|柯西公式|隐函数组|高阶偏导|二阶偏导/
  for (const course of preview) {
    assert.equal(course.openPractice, true)
    const refs = course.files.flatMap(file => file.ids)
    assert.deepEqual(new Set(refs), new Set(Object.keys(course.questions)))
    for (const file of course.files) {
      const outline = course.outlines[file.id]
      assert.ok(outline?.length, file.id)
      const outlined = outline.flatMap(group => group.types.flatMap(type => type.ids))
      assert.deepEqual(outlined, file.ids)
      for (const group of outline) {
        assert.ok(group.title)
        assert.ok(group.types.length)
        for (const type of group.types) assert.ok(type.ids.length, type.id)
      }
    }
    for (const id of allQuestions(course)) {
      const item = course.questions[id]
      assert.doesNotMatch([item.stem, item.answer, item.why, item.tip, item.topic].join('\n'), banned, id)
      assert.doesNotMatch([item.stem, item.answer, item.why, item.tip].join('\n'), /内测|进度保存在|R-013|原件|作答时先按/)
      assert.ok(item.ref.includes('本学期'), id)
      assert.ok(item.why.split('\n').length >= 2, id)
      if (isOpen(item)) assert.equal(item.kind, 'open')
      else {
        assert.equal(item.options.length, 4, id)
        assert.match(item.answer, /^[A-D]$/)
      }
    }
  }
  const probability = preview.find(course => course.id === 'probability')
  assert.equal(probability.files.length, 1)
  assert.equal(probability.files[0].id, 'must')
  assert.equal(probability.files.some(file => file.id === 'pending'), false)
  assert.doesNotMatch(JSON.stringify(probability.outlines), /待确认/)
  const must = probability.files[0].ids
  for (const id of ['event-1', 'classic-1', 'fill-2', 'fill-8', 'fill-11', 'choice-1', 'choice-4', 'choice-6', 'choice-15', 'calc-5', 'calc-8', 'calc-13', 'sample-1', 'test-6']) {
    assert.ok(must.includes(id), id)
  }
  assert.equal('choice-5' in probability.questions, false)
  assert.equal('choice-16' in probability.questions, false)
  assert.equal('sample-2' in probability.questions, false)
  assert.equal('sample-3' in probability.questions, false)
  assert.equal(Object.keys(probability.questions).length, 79)
  assert.equal(must.filter(id => probability.questions[id].qtype === '选择').length, 16)
  assert.ok(probability.outlines.must.some(group => group.title === '第1章 随机事件与概率'))
  assert.ok(probability.outlines.must.some(group => group.title === '第2、3章 随机变量及其分布'))
  const keyPoints = probability.outlines.must.flatMap(group => group.types.map(type => type.title))
  assert.ok(keyPoints.includes('古典方法（抽样模型、盒子模型）'))
  assert.ok(keyPoints.includes('几何方法（会面问题）'))
  assert.ok(keyPoints.includes('事件独立性'))
  assert.ok(keyPoints.includes('二项分布与泊松分布'))
  assert.ok(keyPoints.includes('一维连续型随机变量函数的密度'))
  assert.equal(keyPoints.some(title => ['填空', '选择', '计算', '应用'].includes(title)), false)
  assert.equal(probability.outlines.must.some(group => group.types.some(type => /卷积|增补变量|比丰投针/.test(type.title))), false)
  const analysis = preview.find(course => course.id === 'analysis')
  assert.equal(Object.keys(analysis.questions).length, 30)
  assert.match(analysis.questions['dbl-3'].stem, /\\int_0\^y/)
  assert.match(analysis.questions['dbl-3'].stem, /2R\^2/)
  assert.match(analysis.questions['dbl-3'].answer, /8\\pi R\^2/)
  assert.doesNotMatch(analysis.questions['dbl-3'].why, /不一致/)
  const birth = probability.questions['hw-birth-1']
  assert.equal(birth.qtype, '计算')
  assert.equal(birth.kind, 'open')
  assert.equal(birth.answer, '$\\dfrac{\\binom{365}{2}\\binom{20}{10}}{365^{20}}$')
})

test('预览练习可按章节筛选，查看解析后记入进度，公式能渲染', () => {
  const state = { ...initialQuiz(), course: 'probability', file: 'must' }
  const all = quizScope(catalog, state)
  assert.equal(all.selected.length, 79)
  assert.equal(all.selected.includes('classic-1'), true)
  assert.equal(all.selected.includes('joint-3'), true)
  state.chapter = 'ch23'
  assert.deepEqual(quizScope(catalog, state).selected, probabilityIds(preview, 'ch23').filter(id => all.selected.includes(id)))
  state.chapter = 'ch23-joint'
  assert.deepEqual(quizScope(catalog, state).selected, ['fill-11', 'joint-1', 'joint-2', 'joint-3'])
  const scope = quizScope(catalog, state)
  revealOpen(state, scope)
  assert.equal(quizScope(catalog, state).session.answers['fill-11'], 'revealed')
  state.chapter = ''
  state.qtype = '选择'
  assert.equal(quizScope(catalog, state).selected.length, 16)
  state.qtype = ''
  const html = quizView(catalog, quizScope(catalog, { ...state, chapter: 'ch23', expanded: ['ch1', 'ch23'] }), false)
  assert.match(html, /data-action="quiz-course" data-value="probability"/)
  assert.match(html, /data-action="quiz-course" data-value="analysis"/)
  assert.match(html, /按章节分类/)
  assert.match(html, /第2、3章(?:<wbr>)? 随机变量及其分布/)
  assert.match(html, /几何方法（会面问题）/)
  assert.match(html, /查看解析|参考答案/)
  assert.match(html, /class="math"/)
  assert.match(html, /模拟考试/)
  assert.match(html, /按题型分类/)
  assert.match(html, /class="study-filter-subgroup"/)
  assert.match(html, /全部题型/)
  assert.doesNotMatch(html, /待确认/)
  assert.doesNotMatch(html, /\sstyle=/)
  const open = quizView(catalog, quizScope(catalog, { ...initialQuiz(), course: 'gangyao' }), false)
  assert.match(open, /data-value="probability"/)
  assert.match(open, /data-value="analysis"/)
  assert.doesNotMatch(open, /data-value="python"|data-value="english"|data-value="xigai"|data-value="psychology"/)
  assert.doesNotMatch(html, /<select/)
  assert.match(html, /<h1 class="page-title">重点复习<\/h1>/)
  assert.doesNotMatch(html, /范围练习/)
  assert.doesNotMatch(html, /aria-label="题目文件"/)
  assert.doesNotMatch(html, /本学期习题与作业 · 68 题/)
  assert.doesNotMatch(html, /本学期｜/)
  const analysisHtml = quizView(catalog, quizScope(catalog, { ...initialQuiz(), course: 'analysis' }), false)
  assert.match(analysisHtml, /<h1 class="page-title">重点复习<\/h1>/)
  assert.match(analysisHtml, /按章节分类/)
  assert.doesNotMatch(analysisHtml, /aria-label="题目文件"/)
  assert.doesNotMatch(analysisHtml, /本学期｜/)
  assert.doesNotMatch(analysisHtml, /范围练习/)
  assert.doesNotMatch(html, /data-action="quiz-variants"/)
  const classicState = { ...initialQuiz(), course: 'probability', file: 'must', chapter: 'ch1-classic' }
  const classicScope = quizScope(catalog,classicState)
  assert.equal(classicScope.selected.length,5)
  assert.match(quizView(catalog,classicScope,false), /SCIENCE/)
  const jointState = { ...initialQuiz(), course: 'probability', file: 'must', chapter:'ch23-joint', memorize:true }
  let jointScope = quizScope(catalog,jointState)
  moveTo(jointState,jointScope,jointScope.order.indexOf('joint-3'))
  const dependent=quizView(catalog,quizScope(catalog,jointState),false)
  assert.match(dependent, /24y\(1-x\)/)
  assert.doesNotMatch(dependent, /在上题条件下|变式题目|返回主线/)
  assert.match(formatRich('求 $x^2$'), /math-sup/)
  assert.match(formatRich('$X\\sim N$'), /X~ N/)
  assert.doesNotMatch(formatRich('$X\\sim N$'), /∼/)
  assert.match(formatRich('$\\bar{X}$'), /math-bar/)
  assert.match(formatRich('$\\hat{\\theta}$'), /math-hat/)
  assert.match(formatRich('$\\nabla F$'), /∇/)
  assert.match(formatRich('$\\mathbf n$'), /math-bold/)
  assert.match(formatRich('$\\bigl(1\\bigr)$'), /\(1\)/)
  assert.match(formatRich('$\\binom{10}{2}$'), /math-binom/)
  const combination = formatRich('$\\binom{10}{2}$')
  assert.match(combination, /math-binom-symbol">C<\/span>/)
  assert.match(combination, /math-binom-k">[^]*?>2<\/span><\/sup><sub class="math-binom-n">[^]*?>10<\/span><\/sub>/)
  assert.doesNotMatch(combination, /math-num|math-den|math-frac/)
  const nested = formatRich('$\\frac{\\binom72}{\\binom{10}2}$')
  assert.equal((nested.match(/class="math-num"/g)||[]).length,1)
  assert.equal((nested.match(/class="math-binom"/g)||[]).length,2)
  assert.match(formatRich('$\\dfrac{1}{2}$'), /math-frac/)

  assert.match(formatRich('$5\\%$'), /5%/)
  assert.doesNotMatch(formatRich('$5\\%$'), /%%/)
  assert.match(formatRich('确认 ⟦$1+2=3$⟧。'), /quiz-hl[\s\S]*math/)
  assert.match(formatAnnotated('⟦重点⟧'), /quiz-hl/)
  const leftover = /(?:^|[^A-Za-z])(bar|hat|nabla|mathbf|mathrm|binom|bigl|bigr|Omega|Phi)(?:[^A-Za-z]|$)/
  for (const course of preview) {
    for (const item of Object.values(course.questions)) {
      for (const field of [item.stem, item.answer, item.why, item.tip]) {
        const plain = formatRich(field).replace(/<[^>]+>/g, '')
        assert.doesNotMatch(plain, leftover, item.ref)
      }
    }
  }
  assert.deepEqual(outlineIds(preview[0], 'ch1-geom', preview[0].files[0]), ['hw-geom-1', 'hw-meet-1'])
})

test('概率论与数学分析按卷面结构组卷，交卷后可自评主观题', () => {
  const probability = preview.find(course => course.id === 'probability')
  const analysis = preview.find(course => course.id === 'analysis')
  const variantSet = new Set([...Object.values(probability.mergedPracticeGroups).flat(), ...Object.values(analysis.mergedPracticeGroups).flat()])
  const probPaper = assemblePaper(probability, () => 0)
  assert.equal(probPaper.ids.some(id => variantSet.has(id)), true)
  assert.ok(!probPaper.ids.includes("test-6"))
  assert.deepEqual(probPaper.sections.map(section => [section.qtype, section.ids.length, section.points]), [
    ['填空', 5, 3],
    ['选择', 5, 3],
    ['计算', 5, 10],
    ['应用', 2, 10]
  ])
  assert.equal(probPaper.max, 100)
  const analysisPaper = assemblePaper(analysis, () => 0)
  assert.equal(analysisPaper.ids.some(id => variantSet.has(id)), true)
  assert.deepEqual(analysisPaper.sections.map(section => [section.qtype, section.ids.length, section.points]), [
    ['填空', 6, 2],
    ['计算', 5, 6],
    ['解答', 2, 10],
    ['证明', 2, 10],
    ['应用', 1, 10]
  ])
  assert.equal(analysis.paper.sections[0].count, 10)
  const state = { ...initialQuiz(), course: 'probability', file: 'must' }
  const scope = quizScope(catalog, state)
  state.run = beginRun(scope, 'exam', 120)
  assert.equal(state.run.paper, true)
  const choiceId = state.run.sections.find(section => section.qtype === '选择').ids[0]
  answerPaperQuestion(state, probability, choiceId, probability.questions[choiceId].answer)
  finishRun(state, quizScope(catalog, state))
  const openId = state.run.sections.find(section => section.qtype === '计算').ids[0]
  assert.equal(setPaperScore(state.run, openId, 5), true)
  const score = paperScore(probability, state.run)
  assert.equal(score.max, 100)
  assert.ok(score.total >= 5)
  const html = quizView(catalog, quizScope(catalog, state), false)
  assert.match(html, /当前总分/)
  assert.match(html, /一半/)
  assert.match(html, /加入错题本|本题答对|参考答案/)
  assert.doesNotMatch(html, /\sstyle=/)
})

test('开放题展开后可收起答案，收起不改已看解析、错题本和模拟考试结果', () => {
  const cases = [
    { course: 'probability', id: 'fill-11', qtype: '填空' },
    { course: 'probability', id: 'calc-5', qtype: '计算' },
    { course: 'probability', id: 'calc-13', qtype: '应用' },
    { course: 'analysis', id: 'lag-1', qtype: '解答' },
    { course: 'analysis', id: 'diff-4', qtype: '证明' }
  ]
  for (const item of cases) {
    const state = { ...initialQuiz(), course: item.course, file: 'must' }
    const start = quizScope(catalog, state)
    const index = start.order.indexOf(item.id)
    assert.notEqual(index, -1, item.id)
    moveTo(state, start, index)
    const before = quizScope(catalog, state)
    assert.equal(before.id, item.id, item.id)
    const hiddenHtml = quizView(catalog, before, false)
    assert.match(hiddenHtml, /data-action="quiz-reveal">查看解析/)
    assert.doesNotMatch(hiddenHtml, /收起答案|参考答案/)
    revealOpen(state, before)
    const shown = quizScope(catalog, state)
    const shownHtml = quizView(catalog, shown, false)
    assert.equal(shown.session.answers[item.id], 'revealed')
    assert.equal(summarize(shown).answered, 1)
    assert.match(shownHtml, /data-action="quiz-hide">收起答案/)
    assert.match(shownHtml, /参考答案/)
    assert.doesNotMatch(shownHtml, /data-action="quiz-reveal"/)
    assert.match(shownHtml, /已看解析 <span[^>]*>1<\/span> 题/)
    markMistake(state, shown.course, item.id)
    const mistakes = JSON.stringify(state.mistakes)
    hideOpen(state, quizScope(catalog, state))
    const folded = quizScope(catalog, state)
    const foldedHtml = quizView(catalog, folded, false)
    assert.equal(folded.session.answers[item.id], 'revealed')
    assert.equal(summarize(folded).answered, 1)
    assert.equal(summarize(folded).blank, folded.order.length - 1)
    assert.equal(JSON.stringify(state.mistakes), mistakes)
    assert.match(foldedHtml, /data-action="quiz-reveal">查看解析/)
    assert.doesNotMatch(foldedHtml, /收起答案|参考答案|quiz-reason/)
    assert.match(foldedHtml, /已看解析 <span[^>]*>1<\/span> 题/)
    revealOpen(state, folded)
    const again = quizScope(catalog, state)
    assert.equal(again.session.answers[item.id], 'revealed')
    assert.equal(summarize(again).answered, 1)
    assert.match(quizView(catalog, again, false), /收起答案/)
    assert.match(quizView(catalog, again, false), /参考答案/)
  }

  const choice = { ...initialQuiz(), course: 'probability', file: 'must', qtype: '选择' }
  const choiceHtml = quizView(catalog, quizScope(catalog, choice), false)
  assert.match(choiceHtml, /quiz-option/)
  assert.doesNotMatch(choiceHtml, /收起答案|quiz-hide/)

  const memorize = { ...initialQuiz(), course: 'probability', file: 'must', qtype: '填空', memorize: true }
  const memoScope = quizScope(catalog, memorize)
  const memoHtml = quizView(catalog, memoScope, false)
  assert.match(memoHtml, /背题 · 不计入答题成绩/)
  assert.match(memoHtml, /参考答案/)
  assert.match(memoHtml, /data-action="quiz-hide">收起答案/)
  hideOpen(memorize, memoScope)
  const memoFolded = quizView(catalog, quizScope(catalog, memorize), false)
  assert.match(memoFolded, /data-action="quiz-reveal">查看解析/)
  assert.doesNotMatch(memoFolded, /参考答案|收起答案/)
  assert.deepEqual(memorize.practice, {})
  revealOpen(memorize, quizScope(catalog, memorize))
  assert.match(quizView(catalog, quizScope(catalog, memorize), false), /参考答案/)
  assert.deepEqual(memorize.practice, {})

  const paper = { ...initialQuiz(), course: 'probability', file: 'must' }
  paper.run = beginRun(quizScope(catalog, paper), 'exam', 120)
  finishRun(paper, quizScope(catalog, paper))
  const openId = paper.run.sections.find(section => section.qtype === '计算').ids[0]
  assert.equal(setPaperScore(paper.run, openId, 5), true)
  const paperBefore = JSON.stringify({ answers: paper.run.answers, scores: paper.run.scores, finished: paper.run.finished })
  hideOpen(paper, quizScope(catalog, paper))
  const paperHtml = quizView(catalog, quizScope(catalog, paper), false)
  assert.equal(JSON.stringify({ answers: paper.run.answers, scores: paper.run.scores, finished: paper.run.finished }), paperBefore)
  assert.match(paperHtml, /当前总分/)
  assert.match(paperHtml, /参考答案/)
  assert.doesNotMatch(paperHtml, /收起答案|quiz-hide/)
})

test('概率论第4–7章新增11道补编题均在主线，单侧卡方检验不再是隐藏变式', () => {
  const p = preview.find(c => c.id === 'probability')
  const state = { ...initialQuiz(), course: 'probability', file: 'must' }
  const main = quizScope(catalog, state).selected
  const expected = {
    ch4: ['supp-clt-iid'],
    ch5: ['sample-1','supp-sample-coeff','supp-sample-chi','supp-sample-mean','supp-sample-t','supp-sample-f'],
    ch6: ['supp-ci-t','supp-ci-variance','supp-est-unbiased','supp-est-efficient'],
    ch7: ['test-3','test-4','test-5','supp-test-t'],
  }
  for (const [chapter, ids] of Object.entries(expected)) {
    const chapterScope = quizScope(catalog, {...state, chapter})
    for (const id of ids) {
      assert.ok(main.includes(id), id)
      assert.ok(chapterScope.selected.includes(id), id)
    }
  }
  assert.equal(p.variants,undefined)
  assert.equal(Object.values(p.questions).filter(q=>q.supplemental).length,11)
  for(const id of main.filter(i=>p.questions[i].supplemental)) {
    const q=p.questions[id]
    assert.equal(q.kind,'open')
    assert.match(q.ref,/根据老师复习重点补编练习（非原题）/)
  }
  const ch5State={...state, chapter:'ch5'}
  let scope=quizScope(catalog,ch5State)
  moveTo(ch5State,scope,scope.order.indexOf('supp-sample-coeff'))
  scope=quizScope(catalog,ch5State)
  assert.match(quizView(catalog,scope,false),/根据老师复习重点补编练习/)
  assert.doesNotMatch(quizView(catalog,scope,false),/逐空推导/)
  revealOpen(ch5State,scope)
  assert.match(quizView(catalog,quizScope(catalog,ch5State),false),/逐空推导/)
  assert.equal(quizScope(catalog,ch5State).session.answers['supp-sample-coeff'],'revealed')
})

test('两科全部109题归入连续练习，题型过滤、分组和答案一致，已无单独变式入口',()=>{
 for(const course of preview) {
  const state={...initialQuiz(),course:course.id,file:'must',memorize:true}
  const all=quizScope(catalog,state)
  assert.deepEqual(all.selected,course.files[0].ids)
  assert.equal(all.selected.length,course.id==='probability'?79:30)
  for(const g of course.outline) for(const t of g.types) {
   const sc=quizScope(catalog,{...state,chapter:t.id})
   assert.deepEqual(sc.selected,t.ids)
   for(const id of t.ids) {
    const v={...state,chapter:t.id,memorizePositions:{}}
    const x=quizScope(catalog,v)
    moveTo(v,x,x.order.indexOf(id))
    assert.doesNotMatch(quizView(catalog,quizScope(catalog,v),false),/变式题目|返回主线|data-action="quiz-variants/)
   }
  }
 }
 const s={...initialQuiz(),course:'analysis',file:'must',chapter:'diff-proof'}
 assert.deepEqual(quizScope(catalog,s).selected,['diff-4','proof-2'])
 assert.ok(!quizScope(catalog,{...s,chapter:'proofapp-proof'}).selected.includes('proof-2'))
})

test('数学旧顺序及正在查看的独立题按题号迁移，答案、笔记、错题和考试保留',()=>{
 const p=preview.find(c=>c.id==='probability'),a=preview.find(c=>c.id==='analysis')
 const state={...initialQuiz(),course:'analysis',file:'must',chapter:'diff-proof',qtype:'证明',variants:'diff-4',practice:{
   'probability/must':{answers:{'classic-2':'revealed','classic-1':'revealed'},drafts:{'choice-3':'A'},positions:{'ch1-classic||':0,'ch23-joint||':1,'|选择|':0}},
   'analysis/must':{answers:{'proof-2':'revealed'},positions:{'diff-proof|证明|diff-4':0,'proofapp-proof||':1}},
   'gangyao/all':{answers:{'1-1':'A'},positions:{'||':2}}
 },mistakes:{probability:{'classic-1':true},analysis:{'proof-2':true}},memorizePositions:{'probability/must/ch1-classic/':0},run:{ids:['diff-4','lim-2'],index:1,answers:{'diff-4':'revealed'},mode:'exam'}}
 const before=structuredClone(state)
 assert.equal(migrateMathMerged(catalog,state),true)
 assert.deepEqual(state.run,before.run)
 assert.deepEqual(state.mistakes,before.mistakes)
 for(const key of Object.keys(before.practice)) {
  assert.deepEqual(state.practice[key].answers,before.practice[key].answers)
  assert.deepEqual(state.practice[key].drafts,before.practice[key].drafts)
 }
 assert.deepEqual(state.practice['gangyao/all'],before.practice['gangyao/all'])
 state.run=null
 assert.equal(state.variants,'')
 assert.equal(quizScope(catalog,state).id,'proof-2')
 assert.equal(quizScope(catalog,{...state,course:'analysis',chapter:'proofapp-proof',qtype:''}).id,'proof-3')
 assert.equal(quizScope(catalog,{...state,course:'probability',chapter:'ch1-classic',qtype:''}).id,'classic-2')
 assert.equal(quizScope(catalog,{...state,course:'probability',chapter:'ch1-classic',qtype:'',memorize:true}).id,'classic-2')
 assert.equal(quizScope(catalog,{...state,course:'probability',chapter:'ch23-joint',qtype:''}).id,'joint-1')
 assert.equal(migrateMathMerged(catalog,state),false)
 const active={...initialQuiz(),course:'probability',file:'must',chapter:'ch1-classic',qtype:'计算',variants:'classic-2',practice:{'probability/must':{answers:{'classic-1':'revealed'},positions:{'ch1-classic|计算|classic-2':0}}}}
 assert.equal(quizScope(catalog,active).id,'classic-1')
 assert.equal(active.qtype,'')
 assert.equal(active.variants,'')
 assert.equal(quizScope(catalog,active).session.answers['classic-1'],'revealed')
})

test('最后一道开放题查看解析时留在原题，只在主动查看结果后显示已看统计',()=>{
 const s={...initialQuiz(),course:'analysis',file:'must',chapter:'tangent-calc'}
 let sc=quizScope(catalog,s)
 revealOpen(s,sc)
 moveTo(s,quizScope(catalog,s),1)
 sc=quizScope(catalog,s)
 revealOpen(s,sc)
 const key=reviewAfterPracticeAnswer(quizScope(catalog,s),'quiz-reveal')
 const html=quizView(catalog,quizScope(catalog,s),false,false,key)
 assert.match(html,/class="quiz-card quiz-question quiz-open/)
 assert.match(html,/参考答案/)
 assert.match(html,/data-action="quiz-show-result">查看本组结果/)
 assert.match(html,/quiz-block-bar-score">已看解析/)
 assert.doesNotMatch(html,/quiz-block-result/)
 assert.match(quizView(catalog,quizScope(catalog,s),false,false,''),/quiz-block-result/)
 // A one-question practice range behaves identically.
 const one={...initialQuiz(),course:'analysis',file:'must',chapter:'limit-fill'}
 const oneScope=quizScope(catalog,one)
 assert.equal(oneScope.order.length,1)
 revealOpen(one,oneScope)
 const onePage=quizView(catalog,quizScope(catalog,one),false,false,reviewAfterPracticeAnswer(quizScope(catalog,one),'quiz-reveal'))
 assert.match(onePage,/参考答案/)
 assert.match(onePage,/查看本组结果/)
 assert.doesNotMatch(onePage,/quiz-block-result/)
})

test('最后一道客观题作答后显示对错和解析，不自动跳到组结果',()=>{
 const s={...initialQuiz(),course:'probability',file:'must',chapter:'ch1-geom',qtype:'选择'}
 const sc=quizScope(catalog,s)
 assert.equal(sc.order.length,1)
 const item=sc.course.questions[sc.id]
 const wrong='ABCD'.replace(item.answer,'')[0]
 answerQuestion(s,sc,wrong)
 const key=reviewAfterPracticeAnswer(quizScope(catalog,s),'quiz-answer')
 const html=quizView(catalog,quizScope(catalog,s),false,false,key)
 assert.match(html,/quiz-reason is-wrong/)
 assert.match(html,/data-action="quiz-show-result">查看本组结果/)
 assert.doesNotMatch(html,/quiz-block-result/)
 assert.equal(quizScope(catalog,s).session.answers[sc.id],wrong)
})
