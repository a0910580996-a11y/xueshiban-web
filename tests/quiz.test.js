import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { initialQuiz, quizScope, migrateHistoryQuiz, migrateHistoryChapters, migrateHistoryReviewOrder, historyChapterOf, practiceFileCount, summarize, beginRun, answerQuestion, finishRun, timeLeft, moveTo, resetPractice, selectQuizFile, retryIds, quizItem, allQuestions, studyCards, blockDone, blockIsPart, blockKey, reviewAfterPracticeAnswer, beginBlockRetry, resetFilePractice, normalizeAnswer, markMistake, unmarkMistake, blockRetryIds, wrongInBlock, sameAnswer, isJudge, isMulti } from '../quiz.js'
import { quizView, materialCard, detailView, formatAnnotated } from '../student-view.js'

const catalog = JSON.parse(readFileSync(new URL('../quiz-data.json', import.meta.url), 'utf8'))
const scope = state => quizScope(catalog, state)
const view = state => quizView(catalog, scope(state), false, false, '', { archive: true })

test('题库的选项、答案、考点、推理与记忆提示完整，文件题号唯一且覆盖全部题目', () => {
  assert.deepEqual(catalog.map(c => [c.id, Object.keys(c.questions).length, allQuestions(c).length]), [['python', 130, 130], ['psychology', 297, 235], ['xigai', 366, 363], ['gangyao', 543, 500], ['english', 129, 129], ['probability', 79, 79], ['analysis', 30, 30]])
  const psych = catalog.find(c => c.id === 'psychology')
  assert.equal(new Set(allQuestions(psych).map(id => psych.questions[id].stem)).size, 235)
  const gangyao = catalog.find(c => c.id === 'gangyao')
  assert.equal(gangyao.subject, '中国近现代史纲要')
  assert.equal(gangyao.chapters.length, 11)
  assert.deepEqual(gangyao.files.map(file => file.id), ['class-single', 'class-multi', 'review-single', 'review-judge'])
  assert.equal(gangyao.files.some(file => file.id === 'exercise'), false)
  assert.equal(Object.values(gangyao.questions).filter(item => item.sameAs).length, 1)
  assert.equal(gangyao.questions['2-38']?.sameAs, '2-24')
  assert.ok(gangyao.questions['2-24'])
  const unique = allQuestions(gangyao).map(id => quizItem(gangyao, id))
  assert.equal(unique.filter(item => isMulti(item)).length, 135)
  assert.equal(unique.filter(item => isJudge(item)).length, 70)
  assert.equal(unique.filter(item => !isMulti(item) && !isJudge(item)).length, 295)
  for (const course of catalog) {
    const refs = course.files.flatMap(file => file.ids)
    assert.deepEqual(new Set(refs), new Set(Object.keys(course.questions)))
    for (const file of course.files) assert.equal(new Set(file.ids).size, file.ids.length)
    if (course.openPractice) continue
    for (const id of Object.keys(course.questions)) {
      const item = quizItem(course, id)
      if (item.sameAs) {
        const original = course.questions[item.sameAs]
        assert.equal(item.options['ABCD'.indexOf(item.answer)], original.options['ABCD'.indexOf(original.answer)])
      }
      if (id.startsWith('r')) assert.ok(course.questions[id].ref, id)
      const judge = isJudge(item)
      if (course.id === 'english') {
        assert.equal(item.options.length, item.questionType === 'cloze' ? 15 : item.questionType === 'matching' ? (item.passage === 'matching-3' ? 9 : 10) : 4, id)
        assert.match(item.answer, /^[A-O]$/)
        assert.ok(item.options[item.answer.charCodeAt(0) - 65], id)
      } else {
        assert.equal(item.options.length, judge ? 2 : 4, id)
        assert.match(item.answer, item.kind === 'multi' ? /^[A-D]{1,4}$/ : /^[A-D]$/)
      }
      assert.equal(new Set(item.options).size, item.options.length, id)
      if (course.id === 'python') assert.ok(item.basic.trim(), id)
      if (item.code) assert.ok(item.why.split('\n').length >= 2, id)
      for (const text of [item.stem, ...item.options, item.topic, item.why, item.tip]) {
        assert.ok(text.trim() && !text.includes('�'), id)
      }
      assert.doesNotMatch([item.stem, item.topic, item.why, item.tip].join('\n'), /R-013/)
    }
  }
})

test('原卷题号和答案与核对稿一致，模拟考试保持原卷顺序，全部文件去重', () => {
  const state = initialQuiz()
  assert.equal(scope(state).selected.length, 130)
  for (const [course, file, answers] of [['python','o','ACDDABABBBACCBAABACB'], ['python','p','ABABDCDACBDABDDCACDC'], ['psychology','b','DBCBABACDCBCCAC'], ['psychology','class','CCBDCCBCCCABDACCBBCCBBBCCDCBCCBBACCBDDBCCBABDBCBDB']]) {
    Object.assign(state, { course, file })
    const group = scope(state)
    const run = beginRun(group, 'exam', 20)
    assert.deepEqual(run.ids, group.file.ids)
    assert.equal(run.ids.map(id => quizItem(group.course, id).answer).join(''), answers)
  }
})

test('按章练习共享同一文件的记录，能恢复位置，重置只清当前范围', () => {
  const state = initialQuiz()
  answerQuestion(state, scope(state), 'D')
  state.chapter = '2'
  moveTo(state, scope(state), 1)
  answerQuestion(state, scope(state), 'C')
  answerQuestion(state, scope(state), 'D')
  assert.equal(scope(JSON.parse(JSON.stringify(state))).id, '2-2')
  assert.equal(summarize(scope(state)).correct, 1)
  state.chapter = ''
  assert.equal(summarize(scope(state)).correct, 2)
  state.chapter = '2'
  resetPractice(state, scope(state))
  assert.equal(summarize(scope(state)).answered, 0)
  state.chapter = ''
  assert.equal(summarize(scope(state)).correct, 1)
})

test('错题跨文件关联，反复答对仍保留，手动移出不影响原始作答', () => {
  const state = { ...initialQuiz(), file: 'o' }
  answerQuestion(state, scope(state), 'B')
  assert.match(view(state), /正确答案 A/)
  assert.doesNotMatch(view(state), /你选了/)
  assert.match(view(state), /quiz-reason is-wrong/)
  state.course = 'psychology'
  state.file = ''
  assert.equal(scope(state).wrong.length, 0)
  state.course = 'python'
  state.chapter = '2'
  assert.deepEqual(scope(state).wrong, ['2-16'])
  for (let i = 0; i < 3; i++) {
    state.run = beginRun(scope(state), 'retry')
    answerQuestion(state, scope(state), 'A')
    finishRun(state, scope(state))
    assert.equal(summarize(scope(state)).correct, 1)
    assert.equal(scope(state).mistake, true)
    assert.match(view(state), /仅可手动移出/)
    state.run = null
    assert.deepEqual(scope(state).wrong, ['2-16'])
  }
  unmarkMistake(state, scope(state).course, '2-16')
  assert.equal(scope(state).wrong.length, 0)
  state.file = 'o'
  assert.equal(scope(state).session.answers['2-16'], 'B')
})

test('所有科目旧版错题间隔超过一天后答对仍保留，覆盖练习、重练和模拟交卷', () => {
  for (const course of catalog) {
    if (course.openPractice) continue
    for (const file of course.files) {
      const state = { ...initialQuiz(), course: course.id, file: file.id }
      const { id, canonicalId } = scope(state)
      const item = quizItem(course, id)
      state.mistakes[course.id] = { [canonicalId]: { firstCorrectAt: Date.now() - 2 * 86400000 } }
      for (const mode of ['practice', 'retry', 'exam']) {
        if (mode !== 'practice') state.run = beginRun(scope(state), mode, 20)
        if (mode === 'exam') state.run.ids = [id]
        for (const letter of item.answer) answerQuestion(state, scope(state), letter)
        if (isMulti(item) && mode !== 'exam') answerQuestion(state, scope(state), 'submit')
        if (state.run) finishRun(state, scope(state))
        assert.equal(summarize(scope(state)).correct, 1)
        assert.deepEqual(scope(state).wrong, [id], [course.id, file.id, mode].join('/'))
        assert.match(view(state), /data-action="quiz-remove"/)
        assert.doesNotMatch(view(state), /24 小时|已答对一次/)
        state.run = null
      }
      unmarkMistake(state, course, id)
      assert.deepEqual(scope(state).wrong, [])
    }
  }
})

test('模拟漏答加入错题本，手动移出后不再进入本轮重练', () => {
  const state = { ...initialQuiz(), chapter: '1' }
  state.run = beginRun(scope(state), 'exam', 20)
  assert.doesNotMatch(view(state), /移出错题本|已答对一次|记忆要点/)
  finishRun(state, scope(state))
  assert.equal(scope(state).mistake, true)
  assert.deepEqual(retryIds(scope(state)), ['1-1'])
  unmarkMistake(state, scope(state).course, '1-1')
  assert.deepEqual(retryIds(scope(state)), [])
  assert.doesNotMatch(view(state), /data-action="quiz-retry"/)
  assert.equal(summarize(scope(state)).blank, 1)
})

test('资料卡和详情仅关联对应题目，原卷和闪卡跳转不会覆盖在考记录', () => {
  const { materials } = JSON.parse(readFileSync(new URL('../content.json', import.meta.url), 'utf8'))
  const state = { ...initialQuiz(), course: 'psychology' }
  const links = {
    'material-english3-review-word': ['english/reading','english/cloze','english/matching','english/listening'],
    'material-00fe07334100fa3f': ['english/reading'],
    'material-python-current-choice': ['python/book'], 'material-python-current-mock': ['python/o', 'python/p'],
    'material-db155f4d9e5faf62': ['psychology/b'], 'material-78ff7821bad42e36': ['psychology/b'],
    'material-c8c8237a82f4fb2b': ['psychology/class'], 'material-d3388503a077d085': ['psychology/review', 'psychology/cards'],
    'material-a59daa7e1e3e0a30': ['gangyao/class-single', 'gangyao/class-multi'],
    'material-be09d51c41565a65': ['gangyao/review-single', 'gangyao/review-judge']
  }
  const sizes = {
    'english/reading':30, 'english/cloze':40, 'english/matching':30, 'english/listening':29,
    'python/book': 130, 'python/o': 20, 'python/p': 20,
    'psychology/b': 15, 'psychology/class': 50, 'psychology/review': 232, 'psychology/cards': 112,
    'gangyao/class-single': 172, 'gangyao/class-multi': 135, 'gangyao/review-single': 154,
    'gangyao/review-judge': 70
  }
  for (const id in links) assert.ok(materials.some(m => m.id === id), id)
  for (const item of materials) {
    for (const html of [materialCard(item, { archive: true }), detailView(item, 'materials', { archive: true })]) {
      const files = [...html.matchAll(/href="#quiz\/([\w/-]+)"/g)].map(match => match[1])
      assert.deepEqual(files, links[item.id] || [])
      for (const path of files) {
        const [course, file] = path.split('/')
        assert.ok(selectQuizFile(catalog, state, course, file))
        assert.equal(scope(state).cards?.ids.length || scope(state).order.length, sizes[path])
        if (course === 'gangyao') assert.match(html, /aria-label="近代史纲要 /)
        if (course === 'python') assert.match(html, /aria-label="Python /)
        if (course === 'psychology') assert.match(html, /aria-label="心理学 /)
      }
    }
  }
  const programming = materials.find(item => item.id === 'material-python-current-programming')
  assert.match(materialCard(programming, { archive: true }), /href="#code"/)
  assert.match(detailView(programming, 'materials', { archive: true }), /编程实操/)
  assert.equal(selectQuizFile(catalog, state, 'python', 'nothing'), false)
  assert.equal(selectQuizFile(catalog, state, 'python', 'cards'), false)
  selectQuizFile(catalog, state, 'psychology', 'class')
  state.run = beginRun(scope(state), 'exam', 15)
  const snapshot = JSON.stringify(state)
  assert.equal(selectQuizFile(catalog, state, 'psychology', 'cards'), false)
  assert.equal(selectQuizFile(catalog, state, 'python', 'o'), false)
  assert.equal(JSON.stringify(state), snapshot)
})

test('随机组卷不跨章节、不重复、最多 20 题，小章节全取', () => {
  for (const [chapter, count] of [['',20], ['1',1], ['7',14], ['6',20]]) {
    const state = { ...initialQuiz(), chapter }
    const run = beginRun(scope(state), 'exam', 10)
    assert.equal(run.ids.length, count)
    assert.equal(new Set(run.ids).size, count)
    assert.ok(run.ids.every(id => !chapter || id.startsWith(chapter + '-')))
  }
})

test('模拟交卷前可以改选、无正误提示，交卷后统计错题与漏答、锁定答案、首次定位到错题', () => {
  const state = { ...initialQuiz(), file: 'p' }
  state.run = beginRun(scope(state), 'exam', 1, 1000)
  assert.equal(timeLeft(state.run.deadline, 1000), '1:00')
  assert.equal(timeLeft(state.run.deadline, 60600), '0:01')
  assert.equal(timeLeft(state.run.deadline, 62000), '0:00')
  answerQuestion(state, scope(state), 'C')
  answerQuestion(state, scope(state), 'A')
  moveTo(state, scope(state), 1)
  answerQuestion(state, scope(state), 'C')
  moveTo(state, scope(state), 5)
  assert.doesNotMatch(view(state), /正确答案|答案解析|is-right|is-wrong|答对|data-result="错误"/)
  assert.deepEqual(state.mistakes, {})
  finishRun(state, scope(state))
  assert.equal(scope(state).session.index, 1)
  answerQuestion(state, scope(state), 'B')
  assert.deepEqual(summarize(scope(state)), { correct: 1, blank: 18, missed: ['2-8'], answered: 2 })
  assert.equal(scope(state).wrong.length, 19)
  assert.match(view(state), /正确答案 B/)
  assert.match(view(state), /待巩固考点/)
})

test('365 道去重题和心理学各文件题位均可作答，答前隐藏解析，答后显示考点和答案，代码已转义', () => {
  for (const [course, file] of [['python',''], ['psychology',''], ['psychology','class'], ['psychology','review']]) {
    const state = { ...initialQuiz(), course, file }
    for (const [index, id] of scope(state).order.entries()) {
      moveTo(state, scope(state), index)
      assert.doesNotMatch(view(state), /答案解析/)
      const item = quizItem(scope(state).course, id)
      answerQuestion(state, scope(state), item.answer)
      // A finished block now opens on its result page; the answered question is checked in review.
      const html = blockDone(scope(state)) ? quizView(catalog, scope(state), false, false, blockKey(scope(state))) : view(state)
      assert.doesNotMatch(html, /第 0 题|undefined/)
      assert.ok(html.includes('答对了 · 正确答案 ' + item.answer))
      assert.doesNotMatch(html, /quiz-reason is-wrong/)
      assert.ok(html.includes('记忆要点'))
      if (id === '3-9') assert.ok(html.includes('a&lt;1000'))
    }
    assert.equal(summarize(scope(state)).correct, scope(state).order.length)
  }
})

test('同题跨资料共用错题，卷内重复保留独立作答，错过一次就需重练', () => {
  const state = { ...initialQuiz(), course: 'psychology', file: 'class' }
  moveTo(state, scope(state), 8)
  answerQuestion(state, scope(state), 'A')
  state.file = 'b'
  assert.deepEqual(scope(state).wrong, ['8'])
  state.file = 'class'
  state.run = beginRun(scope(state), 'exam', 50)
  for (const id of state.run.ids) state.run.answers[id] = quizItem(scope(state).course, id).answer
  state.run.answers.t24 = 'A'
  finishRun(state, scope(state))
  assert.equal(summarize(scope(state)).correct, 49)
  assert.equal(scope(state).mistake, true)
  assert.deepEqual(retryIds(scope(state)), ['t24'])
  assert.match(view(state), /课堂检测 · 第 24 题/)
  state.run = null
  state.file = 'review'
  const group = scope(state)
  const run = beginRun(group, 'exam', 20)
  assert.equal(new Set(run.ids.map(id => quizItem(group.course, id).stem)).size, 20)
})

test('112 张闪卡题面不泄漏，翻面读到答案和提示，按主题保存进度，跳过后补练，仅重练未记住的卡', () => {
  const state = { ...initialQuiz(), course: 'psychology', file: 'cards' }
  const cards = () => scope(state).cards
  const act = (name, value) => studyCards(state, cards(), 'card-' + name, value)
  assert.deepEqual(scope(state).course.flashcards.map(g => g.cards.length), [10,20,10,15,12,10,12,10,13])
  for (let i = 0; i < 112; i++) {
    const { front, back, tip } = cards().item
    assert.ok(front.trim() && back.trim() && tip.trim())
    assert.doesNotMatch(view(state), /flash-tip|card-grade|quiz-answer/)
    const revealed = quizView(catalog, scope(state), false, true)
    assert.match(revealed, /flash-tip/)
    assert.ok(revealed.includes(back) && revealed.includes(tip), front)
    act('grade', i === 1 ? 'missed' : 'known')
  }
  assert.match(view(state), /只练没记住的 1 张/)
  act('retry')
  assert.deepEqual(cards().deck.order, [1])
  act('chapter', '3')
  act('next')
  act('grade', 'known')
  assert.equal(scope(JSON.parse(JSON.stringify(state))).cards.deck.index, 2)
  for (let i = 0; i < 8; i++) act('grade', 'known')
  assert.equal(cards().deck.index, 0)
  act('grade', 'missed')
  assert.equal(cards().done, true)
  act('chapter', '')
  assert.deepEqual(cards().deck.order, [1])
  act('grade', 'known')
  act('restart')
  act('grade', 'known')
  act('shuffle')
  assert.equal(cards().deck.order[0], 0)
  assert.equal(new Set(cards().deck.order).size, 112)
  assert.equal(cards().count, 1)
  assert.deepEqual(state.mistakes, {})
})

test('习概多选题可多选，确认后只有全部选对才算对，闪卡不再收录多选', async () => {
  const { sameAnswer } = await import('../quiz.js')
  const xigai = catalog.find(c => c.id === 'xigai')
  assert.equal(xigai.flashcards.flatMap(g => g.cards).some(c => c.front.startsWith('【多选】')), false)
  assert.equal(xigai.files.find(f => f.id === 'multi').ids.length, 161)
  assert.equal(xigai.questions['9-m1'], undefined)

  const state = initialQuiz()
  state.course = 'xigai'
  state.file = 'multi'
  state.chapter = '1'
  const id = scope(state).id
  const answer = quizItem(scope(state).course, id).answer
  assert.equal(answer, 'ABCD')
  for (const letter of answer) answerQuestion(state, scope(state), letter)
  assert.equal(scope(state).session.answers[id], undefined)
  assert.equal(scope(state).session.drafts[id], 'ABCD')
  assert.match(view(state), /确认答案/)
  answerQuestion(state, scope(state), 'submit')
  assert.equal(scope(state).session.answers[id], 'ABCD')
  assert.equal(summarize(scope(state)).correct, 1)
  assert.match(view(state), /答对了/)

  const partial = initialQuiz()
  partial.course = 'xigai'
  partial.file = 'multi'
  partial.chapter = '2'
  const pid = scope(partial).id
  answerQuestion(partial, scope(partial), 'A')
  answerQuestion(partial, scope(partial), 'submit')
  assert.equal(sameAnswer(scope(partial).session.answers[pid], quizItem(scope(partial).course, pid).answer), false)
  assert.equal(summarize(scope(partial)).missed.includes(pid), true)
  assert.equal(partial.mistakes.xigai[pid], true)

  const exam = initialQuiz()
  exam.course = 'xigai'
  exam.file = 'multi'
  exam.chapter = '1'
  exam.run = beginRun(scope(exam), 'exam', 10, 1000)
  const eid = scope(exam).id
  answerQuestion(exam, scope(exam), 'A')
  answerQuestion(exam, scope(exam), 'B')
  assert.equal(scope(exam).session.answers[eid], 'AB')
  answerQuestion(exam, scope(exam), 'B')
  assert.equal(scope(exam).session.answers[eid], 'A')

  const cards = initialQuiz()
  cards.course = 'xigai'
  cards.file = 'cards'
  assert.match(view(cards), /闪卡|知识点|简答/)

  const py = initialQuiz()
  answerQuestion(py, scope(py), 'A')
  assert.equal(scope(py).session.answers['1-1'], 'A')
})

test('块做完后显示结果页：正确率、整组/整卷重练、只练错题；回看时顶部保留结果与重练', () => {
  const state = { ...initialQuiz(), course: 'xigai', file: 'lectures', chapter: '3' }
  const ids = scope(state).selected
  assert.equal(blockDone(scope(state)), false)
  assert.doesNotMatch(view(state), /quiz-block-result/)
  ids.forEach((id, i) => {
    moveTo(state, scope(state), i)
    const answer = quizItem(scope(state).course, id).answer
    answerQuestion(state, scope(state), i === 2 ? 'ABCD'.replace(answer, '')[0] : answer)
  })
  const done = scope(state)
  assert.equal(blockDone(done), true)
  assert.equal(blockIsPart(done), true)
  const html = view(state)
  assert.match(html, /quiz-block-result/)
  assert.match(html, new RegExp(`<strong[^>]*>${Math.round(100 * (ids.length - 1) / ids.length)}<small>%</small>`))
  assert.match(html, /data-action="quiz-reset">.*整组重练/)
  assert.match(html, /data-action="quiz-reset-file">整卷重练/)
  assert.match(html, /只练错题<\/button>/)
  assert.match(html, /查看题目/)
  assert.doesNotMatch(html, /quiz-block-kicker|重练会清空|进度保存在当前浏览器|未答|全部答对|按文件保留原题顺序/)
  assert.doesNotMatch(html, /整组重练 ·|整卷重练 ·/)
  assert.doesNotMatch(html.slice(html.indexOf('quiz-block-wrong')), /坚持党的全面领导/)
  assert.doesNotMatch(html, /class="quiz-card quiz-question"/)
  assert.deepEqual(beginBlockRetry(done).ids, [ids[2]])
  const review = quizView(catalog, done, false, false, blockKey(done))
  assert.match(review, /quiz-block-bar/)
  assert.match(review, /class="quiz-card quiz-question"/)
  assert.match(review, /data-quiz-type="single">单选题/)
  assert.match(review, /返回结果/)
  assert.match(review, /quiz-reset-file/)
  // Another block's review flag does not open this block for review.
  assert.match(quizView(catalog, done, false, false, 'xigai/lectures/4'), /quiz-block-result/)

  // 整组重练 only clears this lecture; 整卷重练 clears the file and returns to all lectures.
  state.chapter = '4'
  answerQuestion(state, scope(state), quizItem(scope(state).course, scope(state).id).answer)
  state.chapter = '3'
  resetPractice(state, scope(state))
  assert.equal(summarize(scope(state)).answered, 0)
  assert.ok(state.practice['xigai/lectures'].answers[scope({ ...state, chapter: '4' }).selected[0]])
  state.chapter = '4'
  resetFilePractice(state, scope(state))
  assert.equal(state.chapter, '')
  assert.equal(state.practice['xigai/lectures'], undefined)
})

test('整份文件或试卷做完只给一个重练按钮，多选仍按全对判定', () => {
  const state = { ...initialQuiz(), course: 'psychology', file: 'b' }
  for (const id of scope(state).selected) {
    answerQuestion(state, scope(state), quizItem(scope(state).course, id).answer)
    moveTo(state, scope(state), scope(state).session.index + 1)
  }
  const html = view(state)
  assert.match(html, /quiz-block-result/)
  assert.match(html, /data-action="quiz-reset">.*整卷重练<\/button>/)
  assert.doesNotMatch(html, /只练错题/)
  assert.doesNotMatch(html, /quiz-reset-file/)

  const multi = { ...initialQuiz(), course: 'xigai', file: 'multi', chapter: '2' }
  const ids = scope(multi).selected
  ids.forEach((id, i) => {
    moveTo(multi, scope(multi), i)
    const answer = normalizeAnswer(quizItem(scope(multi).course, id).answer)
    const pick = i === 0 && answer.length > 1 ? answer.slice(0, -1) : answer
    for (const letter of pick) answerQuestion(multi, scope(multi), letter)
    answerQuestion(multi, scope(multi), 'submit')
  })
  const mhtml = view(multi)
  assert.match(mhtml, /quiz-block-result/)
  assert.equal(summarize(scope(multi)).correct, ids.length - (normalizeAnswer(quizItem(scope(multi).course, ids[0]).answer).length > 1 ? 1 : 0))
})

test('简洁结果页：全对时不显示只练错题和错题列表，普通整份文件只给整组重练，回看条不含多余信息', () => {
  const state = { ...initialQuiz(), course: 'xigai', file: 'lectures', chapter: '14' }
  for (const [i, id] of scope(state).selected.entries()) {
    moveTo(state, scope(state), i)
    answerQuestion(state, scope(state), quizItem(scope(state).course, id).answer)
  }
  const html = view(state)
  assert.match(html, /quiz-block-result/)
  assert.match(html, /100<small>%/)
  assert.doesNotMatch(html, /只练错题|<h3>错题<\/h3>|全部答对/)
  assert.match(html, /quiz-reset-file/)
  const review = quizView(catalog, scope(state), false, false, blockKey(scope(state)))
  assert.doesNotMatch(review, /回看本组题目|quiz-block-kicker/)

  const whole = { ...initialQuiz(), course: 'xigai', file: 'multi' }
  for (const [i, id] of scope(whole).selected.entries()) {
    moveTo(whole, scope(whole), i)
    const item = quizItem(scope(whole).course, id)
    if (item.kind === 'multi' || item.answer.length > 1) {
      for (const letter of normalizeAnswer(item.answer)) answerQuestion(whole, scope(whole), letter)
      answerQuestion(whole, scope(whole), 'submit')
    } else answerQuestion(whole, scope(whole), item.answer)
  }
  const whtml = view(whole)
  assert.match(whtml, /quiz-block-result/)
  assert.match(whtml, /data-action="quiz-reset">.*整组重练<\/button>/)
  assert.doesNotMatch(whtml, /quiz-reset-file/)
})

test('答对后可手动加入错题本，重复移出与撤销后仍进入错题重练和只练错题', () => {
  const state = { ...initialQuiz(), course: 'xigai', file: 'lectures', chapter: '1' }
  const ids = scope(state).selected
  const first = ids[0]
  const answer = quizItem(scope(state).course, first).answer
  assert.match(view(state), /data-action="quiz-add"[^>]*>加入错题本/)
  assert.doesNotMatch(view(state), /保存在当前浏览器|只保存在这台设备/)

  answerQuestion(state, scope(state), answer)
  assert.equal(summarize(scope(state)).correct, 1)
  assert.equal(scope(state).mistake, undefined)
  const afterCorrect = view(state)
  assert.match(afterCorrect, /答对了/)
  assert.match(afterCorrect, /quiz-mistake--add/)
  assert.match(afterCorrect, /data-action="quiz-add"[^>]*>加入错题本/)
  assert.doesNotMatch(afterCorrect, /quiz-mark/)
  assert.doesNotMatch(afterCorrect, /移出错题本/)

  markMistake(state, scope(state).course, first)
  assert.equal(scope(state).mistake, true)
  assert.deepEqual(scope(state).wrong, [first])
  const added = view(state)
  assert.match(added, /已记入错题本/)
  assert.match(added, /data-action="quiz-remove"[^>]*>移出错题本/)
  assert.doesNotMatch(added, /quiz-mistake--add/)
  assert.match(quizView(catalog, scope({ ...state, chapter: '' }), false), /错题重练 <span>1<\/span>/)

  const previous = scope(state).mistake
  unmarkMistake(state, scope(state).course, first)
  assert.equal(scope(state).mistake, undefined)
  assert.deepEqual(scope(state).wrong, [])
  assert.match(view(state), /data-action="quiz-add"[^>]*>加入错题本/)
  state.mistakes.xigai[first] = previous
  assert.equal(scope(state).mistake, true)
  assert.deepEqual(scope(state).wrong, [first])

  ids.slice(1).forEach((id, i) => {
    moveTo(state, scope(state), i + 1)
    answerQuestion(state, scope(state), quizItem(scope(state).course, id).answer)
  })
  const done = scope(state)
  assert.equal(blockDone(done), true)
  assert.equal(summarize(done).correct, ids.length)
  assert.deepEqual(wrongInBlock(done), [])
  assert.deepEqual(blockRetryIds(done), [first])
  assert.deepEqual(beginBlockRetry(done).ids, [first])
  const result = view(state)
  assert.match(result, /100<small>%/)
  assert.match(result, /只练错题<\/button>/)
  assert.doesNotMatch(result, /<h3>错题<\/h3>/)
  const picker = quizView(catalog, scope({ ...state, chapter: '1' }), false)
  assert.match(picker, /错题重练 <span>1<\/span>/)

  const exam = { ...initialQuiz(), file: 'p' }
  exam.run = beginRun(scope(exam), 'exam', 10, 1000)
  assert.doesNotMatch(view(exam), /加入错题本|移出错题本|quiz-mark/)
})

function actionLabels(html) {
  const block = html.match(/<div class="quiz-actions">([\s\S]*?)<\/div>/)?.[1] || ''
  return [...block.matchAll(/<(?:button|strong)\b[^>]*>([\s\S]*?)<\/(?:button|strong)>/g)]
    .map(match => match[1].replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim())
}

function confirmDraft(state, id) {
  const item = quizItem(scope(state).course, id)
  for (const letter of normalizeAnswer(item.answer)) answerQuestion(state, scope(state), letter)
  answerQuestion(state, scope(state), 'submit')
}

test('多选题从第 1 题到最后一题确认答案都在同一侧，最后一题确认后保留解析直到主动查看结果', () => {
  const state = { ...initialQuiz(), course: 'xigai', file: 'multi', chapter: '12' }
  const ids = scope(state).selected
  assert.equal(ids.length, 20)
  const first = view(state)
  assert.deepEqual(actionLabels(first), ['上一题', '下一题', '确认答案'])
  assert.match(first, /data-value="submit"/)

  for (const [index, id] of ids.slice(0, -1).entries()) {
    moveTo(state, scope(state), index)
    const html = view(state)
    assert.deepEqual(actionLabels(html), ['上一题', '下一题', '确认答案'])
    confirmDraft(state, id)
  }

  moveTo(state, scope(state), ids.length - 1)
  const last = view(state)
  assert.equal(scope(state).session.index, 19)
  assert.deepEqual(actionLabels(last), ['上一题', '确认答案'])
  assert.equal(actionLabels(last).at(-1), '确认答案')
  assert.doesNotMatch(last, /交卷|quiz-finish|本组已完成/)

  const lastId = ids.at(-1)
  const lastAnswer = normalizeAnswer(quizItem(scope(state).course, lastId).answer)
  const wrongPick = lastAnswer.length > 1 ? lastAnswer.slice(0, -1) : 'A'
  for (const letter of wrongPick) answerQuestion(state, scope(state), letter)
  answerQuestion(state, scope(state), 'submit')
  assert.equal(scope(state).session.answers[lastId], wrongPick)
  assert.equal(state.mistakes.xigai[lastId], true)
  assert.equal(summarize(scope(state)).missed.includes(lastId), true)
  assert.equal(blockDone(scope(state)), true)
  const reviewKey=reviewAfterPracticeAnswer(scope(state),'quiz-answer')
  const review = quizView(catalog,scope(state),false,false,reviewKey)
  assert.match(review, /class="quiz-card quiz-question"/)
  assert.doesNotMatch(review,/quiz-block-result/)
  assert.match(review,/data-action="quiz-show-result">查看本组结果/)
  assert.match(review, /quiz-reason is-wrong/)
  const result=quizView(catalog,scope(state),false,false,'')
  assert.match(result,/quiz-block-result/)
  assert.match(review, new RegExp(`正确答案 ${quizItem(scope(state).course, lastId).answer}`))
  assert.doesNotMatch(review, /你选了/)
  assert.match(review, /quiz-mistake--add|加入错题本|已记入错题本/)
})

test('最后一题确认时若前面还有未答题，先判分并留在本题，可去未答题', () => {
  const state = { ...initialQuiz(), course: 'xigai', file: 'multi', chapter: '12' }
  const ids = scope(state).selected
  moveTo(state, scope(state), ids.length - 1)
  const before = view(state)
  assert.deepEqual(actionLabels(before), ['上一题', '去未答题', '确认答案'])
  confirmDraft(state, ids.at(-1))
  assert.equal(blockDone(scope(state)), false)
  const after = view(state)
  assert.match(after, /class="quiz-card quiz-question"/)
  assert.doesNotMatch(after, /quiz-block-result/)
  assert.match(after, /答对了 · 正确答案/)
  assert.deepEqual(actionLabels(after), ['上一题', '去未答题'])
})

test('模拟考试最后一题仍是交卷，不出现确认答案，也不因作答自动交卷', () => {
  const state = { ...initialQuiz(), course: 'xigai', file: 'multi', chapter: '12' }
  state.run = beginRun(scope(state), 'exam', 20, 1000)
  const ids = scope(state).order
  const first = view(state)
  assert.deepEqual(actionLabels(first), ['上一题', '下一题', '交卷'])
  assert.doesNotMatch(first, /确认答案/)
  moveTo(state, scope(state), ids.length - 1)
  answerQuestion(state, scope(state), 'A')
  const last = view(state)
  assert.equal(scope(state).session.finished, false)
  assert.match(last, /data-action="quiz-finish">交卷/)
  assert.doesNotMatch(last, /确认答案|答案解析|quiz-block-result/)
  assert.ok(actionLabels(last).includes('交卷'))
  finishRun(state, scope(state))
  const finished = view(state)
  assert.match(finished, /quiz-results|正确率/)
})

test('答错解析改为红色卡片，标题只保留正确答案，单选多选、回看和模拟交卷后一致', () => {
  const css = readFileSync(new URL('../styles.css', import.meta.url), 'utf8')
  assert.match(css, /\.quiz-reason\.is-wrong\s*\{[^}]*--danger/)
  assert.match(css, /\.quiz-reason\.is-wrong h3/)

  const single = { ...initialQuiz(), file: 'o' }
  const singleId = scope(single).id
  const singleAnswer = quizItem(scope(single).course, singleId).answer
  const wrongLetter = 'ABCD'.replace(singleAnswer, '')[0]
  answerQuestion(single, scope(single), wrongLetter)
  const singleHtml = view(single)
  assert.match(singleHtml, /<section class="quiz-reason is-wrong"/)
  assert.match(singleHtml, new RegExp(`正确答案 ${singleAnswer}`))
  assert.doesNotMatch(singleHtml, /你选了|答对了/)
  assert.match(singleHtml, /答案解析/)

  const multi = { ...initialQuiz(), course: 'xigai', file: 'multi', chapter: '1' }
  const multiId = scope(multi).id
  const multiAnswer = normalizeAnswer(quizItem(scope(multi).course, multiId).answer)
  answerQuestion(multi, scope(multi), multiAnswer[0])
  answerQuestion(multi, scope(multi), 'submit')
  const multiHtml = view(multi)
  assert.match(multiHtml, /<section class="quiz-reason is-wrong"/)
  assert.match(multiHtml, new RegExp(`正确答案 ${quizItem(scope(multi).course, multiId).answer}`))
  assert.doesNotMatch(multiHtml, /你选了/)

  const right = { ...initialQuiz(), file: 'o' }
  answerQuestion(right, scope(right), quizItem(scope(right).course, scope(right).id).answer)
  const rightHtml = view(right)
  assert.match(rightHtml, /<section class="quiz-reason is-right"/)
  assert.doesNotMatch(rightHtml, /quiz-reason is-wrong/)
  assert.match(rightHtml, /答对了 · 正确答案/)

  const exam = { ...initialQuiz(), file: 'p' }
  exam.run = beginRun(scope(exam), 'exam', 5, 1000)
  answerQuestion(exam, scope(exam), 'B')
  finishRun(exam, scope(exam), 2000)
  const examHtml = view(exam)
  assert.match(examHtml, /quiz-reason is-wrong|未作答 · 正确答案/)
  assert.doesNotMatch(examHtml, /你选了/)

  const retry = { ...initialQuiz(), course: 'xigai', file: 'multi', chapter: '12', mistakes: { xigai: { '12-m1': true, '12-m20': true } } }
  retry.run = beginRun(scope(retry), 'retry')
  answerQuestion(retry, scope(retry), 'A')
  answerQuestion(retry, scope(retry), 'submit')
  const retryHtml = view(retry)
  if (!sameAnswer('A', quizItem(scope(retry).course, '12-m1').answer)) {
    assert.match(retryHtml, /quiz-reason is-wrong/)
    assert.doesNotMatch(retryHtml, /你选了/)
    assert.match(retryHtml, /正确答案 /)
  }
  moveTo(retry, scope(retry), scope(retry).order.length - 1)
  const retryLast = view(retry)
  assert.equal(actionLabels(retryLast).at(-1), '确认答案')
  assert.ok(actionLabels(retryLast).includes('查看结果'))
})

test('纲要题库按文件去重，判断题单击判分并显示判断题，章节名与错题解析完整', () => {
  const gangyao = catalog.find(c => c.id === 'gangyao')
  assert.deepEqual(gangyao.chapters, [
    '反对外国侵略的斗争', '对国家出路的早期探索', '辛亥革命与君主专制制度的终结', '开天辟地的大事变',
    '中国革命的新道路', '中华民族的抗日战争', '为新中国而奋斗', '社会主义基本制度在中国的确立',
    '社会主义建设在探索中曲折发展', '中国特色社会主义的开创与接续发展', '中国特色社会主义进入新时代'
  ])
  assert.deepEqual(gangyao.files.map(file => [file.id, file.ids.length]), [
    ['class-single', 175], ['class-multi', 137], ['review-single', 161], ['review-judge', 70]
  ])

  const all = { ...initialQuiz(), course: 'gangyao' }
  assert.equal(scope(all).selected.length, 500)
  const picker = view(all)
  assert.match(picker, /近代史纲要/)
  assert.match(picker, /全部文件 · 去重 500 题/)
  assert.doesNotMatch(picker, /《纲要》练习题|往年/)
  assert.doesNotMatch(picker, /<select/)
  assert.match(picker, /aria-label="题目文件"/)
  assert.match(picker, /data-action="quiz-file" data-value="class-single"/)
  for (const file of gangyao.files) assert.match(picker, new RegExp(file.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')))
  assert.match(picker, /反对外国侵略的斗争/)
  assert.match(picker, /中国特色社会主义进入新时代/)
  assert.match(picker, /<span>01<\/span><span class="quiz-chapter-name">反对外国侵略的斗争<\/span>/)
  assert.match(picker, /<span>11<\/span><span class="quiz-chapter-name">中国特色社会主义进入新时代<\/span>/)

  const chapter = { ...initialQuiz(), course: 'gangyao', file: 'class-single', chapter: '1' }
  const chapterHtml = view(chapter)
  assert.match(chapterHtml, /第 1 章 · 原资料题号 1-7/)
  assert.match(chapterHtml, /data-quiz-type="single">单选题/)
  assert.doesNotMatch(chapterHtml, /data-quiz-type="judge"|data-quiz-type="multi"/)
  const chapterIds = scope(chapter).selected
  chapterIds.forEach((id, i) => {
    moveTo(chapter, scope(chapter), i)
    answerQuestion(chapter, scope(chapter), quizItem(scope(chapter).course, id).answer)
  })
  assert.match(view(chapter), /第 1 章 · 反对外国侵略的斗争/)

  const multi = { ...initialQuiz(), course: 'gangyao', file: 'class-multi', chapter: '1' }
  assert.match(view(multi), /data-quiz-type="multi">多选题/)
  const multiIds = scope(multi).selected
  multiIds.slice(0, -1).forEach((id, i) => {
    moveTo(multi, scope(multi), i)
    for (const letter of normalizeAnswer(quizItem(scope(multi).course, id).answer)) answerQuestion(multi, scope(multi), letter)
    answerQuestion(multi, scope(multi), 'submit')
  })
  moveTo(multi, scope(multi), multiIds.length - 1)
  const lastMulti = view(multi)
  assert.deepEqual(actionLabels(lastMulti), ['上一题', '确认答案'])
  const lastId = multiIds.at(-1)
  for (const letter of normalizeAnswer(quizItem(scope(multi).course, lastId).answer)) answerQuestion(multi, scope(multi), letter)
  answerQuestion(multi, scope(multi), 'submit')
  assert.equal(blockDone(scope(multi)), true)
  assert.match(view(multi), /quiz-block-result/)

  const judge = { ...initialQuiz(), course: 'gangyao', file: 'review-judge' }
  const judgeId = scope(judge).id
  const judgeItem = quizItem(scope(judge).course, judgeId)
  assert.equal(isJudge(judgeItem), true)
  assert.deepEqual(judgeItem.options, ['正确', '错误'])
  const judgeHtml = view(judge)
  assert.match(judgeHtml, /data-quiz-type="judge">判断题/)
  assert.doesNotMatch(judgeHtml, /data-quiz-type="single"|data-quiz-type="multi"|确认答案/)
  assert.match(judgeHtml, /aria-label="判断题"/)
  assert.match(judgeHtml, /加入错题本/)
  const wrong = judgeItem.answer === 'A' ? 'B' : 'A'
  answerQuestion(judge, scope(judge), wrong)
  assert.equal(scope(judge).session.answers[judgeId], wrong)
  const wrongHtml = view(judge)
  assert.match(wrongHtml, /<section class="quiz-reason is-wrong"/)
  assert.match(wrongHtml, new RegExp(`正确答案 ${judgeItem.answer}`))
  assert.doesNotMatch(wrongHtml, /你选了|R-013/)
  markMistake(judge, scope(judge).course, judgeId)
  assert.equal(scope(judge).mistake, true)

  const right = { ...initialQuiz(), course: 'gangyao', file: 'review-judge' }
  answerQuestion(right, scope(right), quizItem(scope(right).course, scope(right).id).answer)
  assert.match(view(right), /答对了 · 正确答案/)
  assert.match(view(right), /data-action="quiz-add"[^>]*>加入错题本/)

  const alias = { ...initialQuiz(), course: 'gangyao', file: 'review-single' }
  const same = Object.entries(gangyao.questions).find(([, item]) => item.sameAs)
  assert.ok(same)
  const [aliasId, slot] = same
  alias.mistakes = { gangyao: { [slot.sameAs]: true } }
  assert.ok(scope(alias).selected.includes(slot.sameAs))
  assert.equal(scope(alias).selected.includes(aliasId), false)
  assert.ok(scope(alias).wrong.includes(aliasId) || scope(alias).wrong.includes(slot.sameAs))
  const deduped = { ...initialQuiz(), course: 'gangyao' }
  assert.equal(scope(deduped).selected.includes(aliasId), false)
  assert.equal(scope(deduped).selected.includes(slot.sameAs), true)

  const exam = { ...initialQuiz(), course: 'gangyao' }
  const run = beginRun(scope(exam), 'exam', 20)
  assert.equal(run.ids.length, 20)
  assert.equal(new Set(run.ids.map(id => quizItem(gangyao, id).stem)).size, 20)

  const empty = { ...initialQuiz(), course: 'gangyao', file: 'class-single', chapter: '8' }
  assert.equal(scope(empty).order.length, 0)
  assert.match(view(empty), /这一范围暂时没有题目/)
  assert.doesNotMatch(view({ ...initialQuiz(), course: 'gangyao', file: 'class-single' }), /社会主义基本制度在中国的确立/)
  assert.match(view({ ...initialQuiz(), course: 'gangyao' }), /社会主义基本制度在中国的确立/)
})

test('解析标注先转义再渲染重点与下划线，Python 语法保持原样', () => {
  assert.equal(formatAnnotated('<img src=x onerror=alert(1)>'), '&lt;img src=x onerror=alert(1)&gt;')
  assert.equal(formatAnnotated('⟦<script>alert(1)</script>⟧'), '<mark class="quiz-hl">&lt;script&gt;alert(1)&lt;/script&gt;</mark>')
  assert.equal(formatAnnotated('⟪"quoted" & more⟫'), '<span class="quiz-ul">&quot;quoted&quot; &amp; more</span>')
  assert.equal(formatAnnotated('记住⟦詹姆斯⟧与⟪构造主义⟫'), '记住<mark class="quiz-hl">詹姆斯</mark>与<span class="quiz-ul">构造主义</span>')
  assert.equal(formatAnnotated('a == b and x != y'), 'a == b and x != y')
  assert.equal(formatAnnotated('def __init__(self):'), 'def __init__(self):')
  assert.equal(formatAnnotated('2 ** 3 and **kwargs'), '2 ** 3 and **kwargs')
  assert.equal(formatAnnotated('keep == __init__ ** marks'), 'keep == __init__ ** marks')
  assert.doesNotMatch(formatAnnotated('a == b'), /quiz-hl|quiz-ul|<mark|<span/)
  assert.doesNotMatch(formatAnnotated('__init__'), /quiz-hl|quiz-ul|<mark|<span/)
  assert.doesNotMatch(formatAnnotated('x ** 2'), /quiz-hl|quiz-ul|<mark|<span/)

  const css = readFileSync(new URL('../styles.css', import.meta.url), 'utf8')
  assert.match(css, /\.quiz-why-topic,\s*\.quiz-why-p\s*\{[^}]*margin:\s*0\.45em 0 0;[^}]*line-height:\s*1\.72;/)
  assert.match(css, /\.quiz-hl\s*\{[^}]*rgba\(250,\s*204,\s*21,\s*0\.28\)/)
  assert.match(css, /\.quiz-ul\s*\{[^}]*text-decoration:\s*underline/)
  assert.match(css, /\.quiz-reason\.is-wrong \.quiz-ul\s*\{[^}]*--danger/)
})

test('心理学多段解析单独成段并高亮 tip，Python 分步解析仍转义代码符号', () => {
  const psych = { ...initialQuiz(), course: 'psychology', file: 'b' }
  const item = quizItem(scope(psych).course, scope(psych).id)
  assert.equal(scope(psych).id, '1')
  assert.ok(item.why.includes('\n'))
  assert.match(item.why, /⟦/)
  assert.match(item.why, /⟪/)
  assert.match(item.tip, /⟦/)
  answerQuestion(psych, scope(psych), item.answer)
  const right = view(psych)
  assert.match(right, /<section class="quiz-reason is-right"/)
  assert.doesNotMatch(right, /quiz-reason is-wrong/)
  assert.match(right, /<p class="quiz-why-topic"><strong>机能主义心理学：詹姆斯与意识的适应功能<\/strong><\/p>/)
  assert.equal((right.match(/class="quiz-why-p"/g) || []).length, item.why.split('\n').length)
  assert.match(right, /<mark class="quiz-hl">机能主义心理学<\/mark>/)
  assert.match(right, /<span class="quiz-ul">构造主义<\/span>/)
  assert.match(right, /<p class="quiz-tip"><strong>记忆要点<\/strong>　<mark class="quiz-hl">詹姆斯—机能主义<\/mark>/)
  assert.doesNotMatch(right, /⟦|⟧|⟪|⟫/)
  assert.doesNotMatch(right, /<strong>机能主义心理学：詹姆斯与意识的适应功能<\/strong>　/)

  const wrong = { ...initialQuiz(), course: 'psychology', file: 'b' }
  answerQuestion(wrong, scope(wrong), 'A')
  const wrongHtml = view(wrong)
  assert.match(wrongHtml, /<section class="quiz-reason is-wrong"/)
  assert.match(wrongHtml, /<p class="quiz-why-topic">/)
  assert.match(wrongHtml, /<mark class="quiz-hl">詹姆斯<\/mark>/)
  assert.match(wrongHtml, /<span class="quiz-ul">行为主义<\/span>/)
  assert.match(wrongHtml, /记忆要点<\/strong>　<mark class="quiz-hl">/)

  const python = catalog.find(course => course.id === 'python')
  const coded = Object.entries(python.questions).find(([, question]) => question.code && /==|__|\*\*/.test(`${question.why}\n${question.tip}\n${question.basic}\n${question.code}`))
  assert.ok(coded)
  const [pythonId, pythonItem] = coded
  const py = { ...initialQuiz(), file: python.files.find(file => file.ids.includes(pythonId)).id }
  moveTo(py, scope(py), scope(py).order.indexOf(pythonId))
  answerQuestion(py, scope(py), pythonItem.answer)
  const pyHtml = view(py)
  assert.match(pyHtml, /quiz-basic/)
  if (pythonItem.why.includes('\n')) assert.match(pyHtml, /quiz-steps/)
  assert.doesNotMatch(pyHtml, /quiz-why-topic|quiz-why-p/)
  if (pythonItem.code.includes('<')) assert.ok(pyHtml.includes('&lt;'))
  const rendered = `${pythonItem.why}\n${pythonItem.tip}\n${pythonItem.basic}`
  if (rendered.includes('==')) assert.ok(pyHtml.includes('=='))
  if (rendered.includes('__')) assert.ok(pyHtml.includes('__'))
  if (rendered.includes('**')) assert.ok(pyHtml.includes('**'))
})

// Every original question and its aliases must retain the pre-existing emphasis.
test('四科所有题目和别名均保留原解析高亮，不泄漏原始标记', () => {
  for (const course of catalog) {
    if (course.openPractice) continue
    for (const id of Object.keys(course.questions)) {
      const item = quizItem(course, id)
      const html = formatAnnotated(item.why)
      assert.match(html, /<mark class="quiz-hl">[^<]+<\/mark>/, `${course.id}/${id}`)
      assert.doesNotMatch(html, /⟦|⟧|⟪|⟫/, `${course.id}/${id}`)
      assert.doesNotMatch(formatAnnotated(item.tip), /⟦|⟧|⟪|⟫/, `${course.id}/${id} tip`)
    }
  }
})

test('背题模式覆盖四科、单选多选判断与原彩色解析，不修改练习答案和错题状态', () => {
  for (const course of catalog) {
    if (course.openPractice) continue
    const state = { ...initialQuiz(), course: course.id, memorize: true }
    const ids = scope(state).order
    const indexes = [0, ids.findIndex(id => isMulti(quizItem(course, id))), ids.findIndex(id => isJudge(quizItem(course, id))), ids.length - 1].filter(i => i >= 0)
    for (const index of new Set(indexes)) {
      moveTo(state, scope(state), index)
      const current = scope(state)
      const item = quizItem(course, current.id)
      const html = view(state)
      assert.equal(current.memorize, true)
      assert.equal(current.id, ids[index])
      assert.match(html, /选择题背题/)
      assert.match(html, /data-action="quiz-memorize" aria-pressed="true"/)
      assert.match(html, new RegExp('答对了 · 正确答案 ' + item.answer))
      assert.match(html, /class="quiz-reason is-right"/)
      assert.match(html, /<mark class="quiz-hl">/)
      assert.doesNotMatch(html, /未作答 · 正确答案|quiz-reason is-wrong|去未答题|确认答案/)
      for (const [, letter, pressed] of html.matchAll(/data-action="quiz-answer" data-value="([A-O])" aria-pressed="(true|false)"/g)) {
        assert.equal(pressed === 'true', normalizeAnswer(item.answer).includes(letter), `${course.id}/${current.id}/${letter}`)
      }
      const practiceState = { ...initialQuiz(), course: course.id }
      const practiceScope = scope(practiceState)
      moveTo(practiceState, practiceScope, index)
      if (isMulti(item)) {
        for (const letter of normalizeAnswer(item.answer)) answerQuestion(practiceState, scope(practiceState), letter)
        answerQuestion(practiceState, scope(practiceState), 'submit')
      } else answerQuestion(practiceState, scope(practiceState), item.answer)
      const correctHtml = view(practiceState)
      const panel = (page, name) => page.match(new RegExp('<(?:div|section) class="' + name + '(?: [^"]*)?"[^>]*>[\\s\\S]*?</(?:div|section)>'))?.[0]
      assert.ok(panel(html, 'quiz-options'))
      assert.equal(panel(html, 'quiz-options'), panel(correctHtml, 'quiz-options'))
      assert.ok(panel(html, 'quiz-reason'))
      assert.equal(panel(html, 'quiz-reason'), panel(correctHtml, 'quiz-reason'))
      assert.equal((html.match(/quiz-option is-right/g) || []).length, normalizeAnswer(item.answer).length)
      assert.equal((html.match(/data-action="quiz-answer"[^>]*disabled/g) || []).length, item.options.length)
      const before = JSON.stringify(state)
      answerQuestion(state, current, item.answer)
      assert.equal(JSON.stringify(state), before)
      assert.equal(summarize(current).answered, 0)
      assert.equal(blockDone(current), false)
      if (index === ids.length - 1) assert.match(html, /data-action="quiz-next" disabled/)
      assert.match(html, /题目导航/)
    }
    assert.deepEqual(state.practice, {})
    assert.deepEqual(state.mistakes, {})
  }
})

test('背题按科目文件章节保存独立位置，重新打开保留；切回答题恢复原进度与多选草稿', () => {
  const state = { ...initialQuiz(), course: 'python', chapter: '2' }
  const initial = scope(state)
  moveTo(state, initial, 3)
  answerQuestion(state, scope(state), quizItem(initial.course, scope(state).id).answer)
  markMistake(state, initial.course, scope(state).id)
  const practice = JSON.stringify(state.practice)
  const mistakes = JSON.stringify(state.mistakes)
  state.memorize = true
  assert.equal(scope(state).session.index, 3)
  moveTo(state, scope(state), 5)
  state.chapter = '3'
  assert.equal(scope(state).session.index, 0)
  moveTo(state, scope(state), 2)
  state.chapter = '2'
  assert.equal(scope(state).session.index, 5)
  const persisted = JSON.parse(JSON.stringify(state))
  assert.equal(scope(persisted).session.index, 5)
  persisted.memorize = false
  assert.equal(scope(persisted).session.index, 3)
  assert.equal(JSON.stringify(persisted.practice), practice)
  assert.equal(JSON.stringify(persisted.mistakes), mistakes)
  persisted.memorize = true
  assert.equal(scope(persisted).session.index, 5)
  const multi = { ...initialQuiz(), course: 'xigai', file: 'multi' }
  const m = scope(multi)
  const idx = m.order.findIndex(id => isMulti(quizItem(m.course, id)))
  moveTo(multi, m, idx)
  answerQuestion(multi, scope(multi), 'A')
  const draft = JSON.stringify(scope(multi).session.drafts)
  multi.memorize = true
  assert.deepEqual(scope(multi).session.drafts, {})
  multi.memorize = false
  assert.equal(JSON.stringify(scope(multi).session.drafts), draft)
})

test('已经做完的一组仍可进入背题；模拟考试不泄漏答案，即使保留旧背题标记', () => {
  const state = { ...initialQuiz(), course: 'python', chapter: '1' }
  answerQuestion(state, scope(state), 'D')
  assert.equal(blockDone(scope(state)), true)
  state.memorize = true
  assert.match(view(state), /正确答案 D/)
  assert.doesNotMatch(view(state), /quiz-block-result/)
  state.run = beginRun(scope(state), 'exam', 20)
  const exam = scope(state)
  assert.equal(exam.memorize, false)
  assert.doesNotMatch(view(state), /quiz-reason|quiz-memorize/)
})

test('大学英语原题四类共129题，参考答案独立核对，题库来源和阅读材料完整', () => {
 const english = catalog.find(c => c.id === 'english')
 assert.deepEqual(english.files.map(f => [f.id,f.ids.length,f.ids.map(id=>english.questions[id].answer).join('')]), [
 ['listening',29,'CBCBCDADBBCADCADACBACBADACCDD'],
 ['cloze',40,'IHBDOFNEAJFNKDBLJIGOEGNBMCHAFIBHLNFJECKA'],
 ['matching',30,'FCAHBDEIGJCBIEAGHDJFBDIGECAHFD'],
 ['reading',30,'BBCADDBABCBADBCDBCABBCBADBABCD']])
 for (const item of Object.values(english.questions)) {
  assert.ok(english.passages[item.passage].paragraphs.length)
  assert.match(item.ref,/第[1-6]次作业/)
  assert.doesNotMatch(item.stem,/（[A-O]）|【[A-O]】/)
  if (item.questionType==='cloze') assert.doesNotMatch(english.passages[item.passage].paragraphs.join(' '), /【[A-O]】/)
 }
})
test('英语选择支持A至O、越界无效、原文不提前泄露听力答案', () => {
 const state={...initialQuiz(),course:'english',file:'cloze'}
 let current=scope(state)
 assert.match(view(state),/\[1\] ______/)
 assert.match(view(state),/data-value="O"/)
 assert.doesNotMatch(view(state),/quiz-reason/)
 answerQuestion(state,current,'Z')
 assert.equal(summarize(scope(state)).answered,0)
 answerQuestion(state,current,'I')
 assert.equal(summarize(scope(state)).correct,1)
 assert.match(view(state),/正确答案 I/)
 state.file='matching'
 current=scope(state)
 answerQuestion(state,current,'O')
 assert.equal(summarize(scope(state)).answered,0)
 answerQuestion(state,current,'F')
 assert.equal(summarize(scope(state)).correct,1)
 assert.match(view(state),/quiz-evidence-paragraph/)
 state.file='listening'
 assert.doesNotMatch(view(state),/become fully effective/)
 answerQuestion(state,scope(state),'C')
 assert.match(view(state),/become fully effective/)
 assert.match(view(state),/听力原文/)
})

test('英语细化解析有原文定位、题意、因果推理和具体干扰项，所有证据对应真实段落', () => {
 const english = catalog.find(x=>x.id==='english')
 for (const [id,q] of Object.entries(english.questions)) {
  assert.ok(q.study.translation.length>=8,id)
  assert.ok(q.study.reason.length>=22,id)
  assert.ok(q.study.evidence.length,id)
  const paragraphs=english.passages[q.passage].paragraphs
  for (const ev of q.study.evidence) {
   assert.ok(paragraphs[ev.index],id)
   assert.match(ev.quote,/⟦[^⟧]+⟧/,id)
   for (const term of ev.terms) assert.ok(paragraphs[ev.index].toLowerCase().includes(term.toLowerCase()),id)
  }
  if (q.questionType==='reading'||q.questionType==='listening') {
   assert.equal(q.study.wrong.length,3,id)
   assert.deepEqual(q.study.wrong.map(x=>x.letter),[...'ABCD'].filter(l=>l!==q.answer),id)
   assert.ok(q.study.wrong.every(x=>x.reason.length>4),id)
  }
  if(q.questionType==='matching') assert.ok(q.study.evidence.every(x=>x.index===q.answer.charCodeAt(0)-65),id)
  assert.doesNotMatch([q.stem,...q.options].join(' '),/theUSandChinafor|toFrancesoon|isSouth|inJapan|ofChina|inChina/,id)
 }
})
test('英语题型导航不重复数量或暴露内部编号，听力全文分段高亮且答前不泄漏，填空显示原句', () => {
 const state={...initialQuiz(),course:'english',file:'listening'}
 let html=view(state)
 assert.match(html,/english-type-picker/)
 assert.doesNotMatch(html,/听力理解（29题|news1-1|become fully effective|class="english-study"/)
 assert.match(html,/data-action="quiz-file" data-value="matching"/)
 answerQuestion(state,scope(state),'C')
 html=view(state)
 assert.match(html,/原文定位/)
 assert.match(html,/讲解/); assert.match(html,/come into effect/)
 assert.doesNotMatch(html,/为什么不选其他项|题意 \/ 句意|english-distractors|记忆线索/)
 assert.match(html,/完整听力原文/)
 assert.match(html,/english-paragraph-tag/)
 assert.match(html,/quiz-evidence-paragraph/)
 assert.match(html,/quiz-hl">become fully effective/)
 assert.match(html,/the US and China for world peace/)
 state.file='cloze';html=view(state)
 assert.match(html,/english-context/)
 assert.match(html,/quiz-current-blank/)
 assert.doesNotMatch(html,/influence【I】|class="english-compact"/)
 answerQuestion(state,scope(state),'I')
 assert.match(view(state),/want to \+ 动词原形/)
 assert.match(view(state),/原文定位/)
})

test('129道英语题各有单条记忆推理，无多余栏目，保留短原文真实定位',()=>{
 const english=catalog.find(c=>c.id==='english')
 for(const [id,q] of Object.entries(english.questions)){
   assert.ok(q.study.bridge.length>=18 && q.study.bridge.length<=140,id)
   assert.match(q.study.bridge,/⟦[^⟧]+⟧/,id)
   assert.ok(q.study.focus.every(x=>x.quote.includes('⟦') && x.index<english.passages[q.passage].paragraphs.length),id)
 }
 const state={...initialQuiz(),course:'english',file:'listening',memorize:true}
 const html=view(state)
 assert.match(html,/class="english-compact"/)
 assert.match(html,/原文定位/)
 assert.match(html,/major steps forward/)
 assert.match(html,/become fully effective/)
 assert.match(html,/come into effect/)
 assert.doesNotMatch(html,/english-study-section|为什么不选其他项|english-memory/)
})

test('习概第十三讲多选第3题：网络安全三项原文表述，排除最普遍', () => {
  const course = catalog.find(c => c.id === 'xigai')
  const item = quizItem(course, '13-m3')
  assert.deepEqual(item.options, ['最普遍', '最复杂', '最现实', '最严峻'])
  assert.equal(item.answer, 'BCD')
  assert.equal(sameAnswer('BCD', item.answer), true)
  assert.equal(sameAnswer('ABCD', item.answer), false)
  assert.match(item.why, /最复杂、最现实、最严峻/)
  assert.match(item.why, /最普遍.*不在/)
})

test('闪卡中途重练，恢复原顺序、清空自评与翻卡位置，不影响其他主题和错题本', () => {
  const state = { ...initialQuiz(), course: 'psychology', file: 'cards' }
  const act = (action, value) => studyCards(state, scope(state).cards, 'card-' + action, value)
  const original = [...scope(state).cards.ids]
  assert.match(view(state), /aria-keyshortcuts="Shift\+R"[^>]*data-action="card-restart"/)
  act('chapter', '2')
  act('grade', 'known')
  const chapterRecord = JSON.stringify(state.decks['psychology/2'])
  act('chapter', '')
  act('grade', 'missed')
  act('shuffle')
  act('next')
  act('restart')
  const reset = scope(JSON.parse(JSON.stringify(state))).cards
  assert.equal(reset.deck.index, 0)
  assert.equal(reset.count, 0)
  assert.deepEqual(reset.deck.order, original)
  assert.equal(JSON.stringify(state.decks['psychology/2']), chapterRecord)
  assert.deepEqual(state.mistakes, {})
})

test('全部科目选择题未做完可重练，背题回到第一题而不覆盖顺序练习或模拟考试', () => {
  for (const course of catalog) {
    if (course.openPractice) continue
    const state = {...initialQuiz(), course: course.id, file: course.files[0].id}
    assert.match(view(state), /aria-keyshortcuts="Shift\+R"[^>]*data-action="quiz-reset"/)
    const first = scope(state)
    const q = quizItem(course, first.id)
    if (isMulti(q)) {
      for (const letter of q.answer) answerQuestion(state, scope(state), letter)
      answerQuestion(state, scope(state), 'submit')
    } else answerQuestion(state, scope(state), q.answer)
    moveTo(state, scope(state), 1)
    state.memorize = true
    assert.match(view(state), /data-action="quiz-memorize-restart"/)
    moveTo(state, scope(state), 0)
    assert.equal(scope(state).session.index, 0)
    state.memorize = false
    assert.equal(scope(state).session.index, 1)
    assert.equal(summarize(scope(state)).answered, 1)
    resetPractice(state, scope(state))
    assert.equal(scope(state).session.index, 0)
    assert.equal(summarize(scope(state)).answered, 0)
    assert.doesNotMatch(quizView(catalog, scope(state), true), /aria-keyshortcuts="Shift\+R"/)
    state.run = beginRun(scope(state), 'exam', 10)
    assert.doesNotMatch(view(state), /aria-keyshortcuts="Shift\+R"/)
  }
})

test('答对、通过与正确率使用翡翠绿，答错使用珊瑚红，品牌蓝只留给交互', () => {
  const css = readFileSync(new URL('../styles.css', import.meta.url), 'utf8')
  assert.match(css, /--tone-green:\s*var\(--success\)/)
  assert.match(css, /--tone-green-soft:\s*var\(--hue-green-soft\)/)
  assert.match(css, /--success:\s*#188038/)
  assert.match(css, /--hue-green-soft:\s*#e6f4ea/)
  assert.match(css, /\.quiz-option\.is-right, \.quiz-grid \[data-result="正确"\] \{[^}]*--tone-green/)
  assert.match(css, /\.quiz-option\.is-right \.quiz-letter \{[^}]*--tone-green/)
  assert.match(css, /\.quiz-reason\.is-right \{[^}]*--tone-green-soft/)
  assert.match(css, /\.quiz-reason\.is-right h3/)
  assert.match(css, /\.quiz-results h2 \{[^}]*--tone-green/)
  assert.match(css, /\.quiz-block-score strong \{[^}]*--tone-green/)
  assert.match(css, /\.quiz-block-counts b\.is-right \{[^}]*--tone-green/)
  assert.match(css, /\.py-diag\.is-pass \{[^}]*--tone-green-soft/)
  assert.match(css, /\.py-nav-item\.is-pass span \{[^}]*--tone-green/)
  assert.match(css, /\.check\[aria-pressed="true"\]::before \{[^}]*--success/)
  assert.match(css, /\.quiz \.quiz-option\.is-wrong, \.quiz-grid \[data-result="错误"\] \{[^}]*--danger/)
  assert.doesNotMatch(css, /\.quiz-reason\.is-right \{[^}]*--brand/)
  assert.doesNotMatch(css, /\.py-diag\.is-pass \{[^}]*--brand/)

  const right = { ...initialQuiz(), file: 'o' }
  answerQuestion(right, scope(right), quizItem(scope(right).course, scope(right).id).answer)
  const rightHtml = view(right)
  assert.match(rightHtml, /<section class="quiz-reason is-right"/)
  assert.match(rightHtml, /quiz-option is-right/)
  assert.match(rightHtml, /quiz-tally-right/)
  assert.doesNotMatch(rightHtml, /quiz-reason is-wrong/)

  const wrong = { ...initialQuiz(), file: 'o' }
  const answer = quizItem(scope(wrong).course, scope(wrong).id).answer
  answerQuestion(wrong, scope(wrong), 'ABCD'.replace(answer, '')[0])
  const wrongHtml = view(wrong)
  assert.match(wrongHtml, /<section class="quiz-reason is-wrong"/)
  assert.match(wrongHtml, /quiz-option is-wrong/)
  assert.match(wrongHtml, /quiz-option is-right/)
})

test('历史题库保留543个原始题位，42个语义重复题位合并；不同考法不误删',()=>{
 const g=catalog.find(c=>c.id==='gangyao')
 const pairs=Object.entries(g.questions).filter(([,q])=>q.duplicateOf)
 assert.equal(pairs.length,42)
 assert.equal(new Set(pairs.map(([,q])=>q.duplicateOf)).size,39)
 for(const [id,item] of pairs) {
  const original=g.questions[item.duplicateOf]
  assert.ok(original && !original.duplicateOf && !original.sameAs,id)
  assert.equal(isMulti(item),isMulti(original),id)
  assert.equal(isJudge(item),false,id)
  assert.ok(item.stem && item.options && item.why && item.answer,id)
 }
 assert.equal(g.questions['1-43'].duplicateOf,'1-15')
 assert.equal(g.questions['1-43'].answer,'D')
 assert.equal(g.questions['1-15'].answer,'A')
 assert.equal(g.questions['3-35'].duplicateOf,undefined) // same stem but different correct answer
 assert.equal(g.questions['1-13'].duplicateOf,undefined) // two main contradictions vs single most important
 assert.equal(g.questions['1-23'].duplicateOf,undefined) // same treaty, different fact
 assert.equal(g.questions['1-24'].duplicateOf,undefined)
 for(const file of [null,...g.files]) {
  const s=scope({...initialQuiz(),course:'gangyao',file:file?.id||''})
  assert.equal(new Set(s.selected.map(id=>g.questions[id].duplicateOf||g.questions[id].sameAs||id)).size,s.selected.length)
  if(file) assert.equal(s.selected.length,practiceFileCount(g,file))
 }
})

test('历史去重迁移保留原题作答与顺序位置、合并错题且不更改在考试卷',()=>{
 const g=catalog.find(c=>c.id==='gangyao')
 const old=Object.keys(g.questions).filter(id=>!g.questions[id].sameAs)
 const answers={'1-43':'D','1-10':'A','1-20':'D','1-36':'A','7-m12':'ABC'}
 const state={...initialQuiz(),course:'gangyao',practice:{
   'gangyao/all':{answers:{...answers},drafts:{'5-m15':'AB'},positions:{'||':old.indexOf('1-43'),'1||':old.filter(id=>id.startsWith('1-')).indexOf('1-43')}},
   'gangyao/review-single':{answers:{'2-38':'A'},drafts:{},positions:{'||':g.files.find(f=>f.id==='review-single').ids.indexOf('2-38')}},
   'python/all':{answers:{'1-1':'C'},positions:{'':9}}
 },mistakes:{gangyao:{'1-43':true,'1-20':true,'7-m12':true},python:{'1-1':true}},memorizePositions:{'gangyao/all//':old.indexOf('1-43')},run:{ids:['1-43','1-15'],answers:{'1-43':'D'},index:1,mode:'exam'}}
 const run=structuredClone(state.run)
 assert.equal(migrateHistoryQuiz(catalog,state),true)
 assert.deepEqual(state.run,run)
 assert.deepEqual(state.practice['gangyao/all'].answers,answers)
 assert.deepEqual(state.practice['gangyao/all'].drafts,{'5-m15':'AB'})
 assert.deepEqual(state.practice['python/all'],{answers:{'1-1':'C'},positions:{'':9}})
 assert.deepEqual(state.mistakes,{gangyao:{'1-15':true,'1-10':true,'6-m15':true},python:{'1-1':true}})
 state.run=null
 let sc=scope(state)
 assert.equal(sc.id,'1-43')
 assert.equal(sc.canonicalId,'1-15')
 assert.equal(sc.session.answers[sc.id],'D')
 assert.equal(quizItem(g,sc.id).answer,'D')
 assert.equal(sc.wrong.includes('1-43'),true)
 assert.equal(sc.selected.includes('1-15'),false)
 assert.equal(summarize(sc).answered,4)
 assert.equal(migrateHistoryQuiz(catalog,state),false)
 state.memorize=true
 assert.equal(scope(state).id,'1-43')
 state.memorize=false
 state.file='review-single'
 assert.equal(scope(state).id,'2-38')
 assert.equal(scope(state).session.answers['2-38'],'A')
 state.file=''
 state.chapter='1'
 assert.equal(scope(state).id,'1-43')
 unmarkMistake(state,g,'1-43')
 assert.equal(scope(state).mistake,undefined)
 resetPractice(state,scope(state))
 assert.equal(state.practice['gangyao/all'].answers['1-43'],undefined)
 assert.equal(state.practice['gangyao/all'].answers['1-20'],undefined)
 assert.equal(state.practice['gangyao/all'].answers['7-m12'],'ABC')
})

test('旧重复题笔记合并到代表题：所有文字保留，其他科目不变，写入失败不会丢失', async()=>{
 const {migrateHistoryNotes,readNotes,NOTE_KEY}=await import('../notes.js')
 const g=catalog.find(c=>c.id==='gangyao')
 const note=(title,text)=>({title,text,subject:g.subject,updated:1})
 const old={'quiz:gangyao:1-15':note('林则徐','记住林则徐'),'quiz:gangyao:1-43':note('近代第一人','注意选项顺序改变'),'quiz:python:1-1':{title:'Python',text:'原样',subject:'Python',updated:2}}
 const storage=new Map([[NOTE_KEY,JSON.stringify(old)]])
 const store={getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v)}
 assert.equal(migrateHistoryNotes(g,store),true)
 const after=readNotes(store)
 assert.match(after['quiz:gangyao:1-15'].text,/记住林则徐[\s\S]*注意选项顺序改变/)
 assert.equal(after['quiz:gangyao:1-15'].mergedNotes[0].key,'quiz:gangyao:1-43')
 assert.deepEqual(after['quiz:python:1-1'],old['quiz:python:1-1'])
 assert.equal(after['quiz:gangyao:1-43'],undefined)
 assert.equal(migrateHistoryNotes(g,store),false)
 const fail={getItem:()=>JSON.stringify(old),setItem:()=>{throw new Error('full')}}
 assert.equal(migrateHistoryNotes(g,fail),false)
 assert.deepEqual(readNotes(fail),old)
})

test('魏源海国图志和师夷长技三个独立题回归第一章，第二章对比题保留，题号与总数不变',()=>{
 const g=catalog.find(c=>c.id==='gangyao')
 const a=scope({...initialQuiz(),course:'gangyao',chapter:'1'})
 const b=scope({...initialQuiz(),course:'gangyao',chapter:'2'})
 assert.equal(a.selected.length,69)
 assert.equal(b.selected.length,55)
 assert.equal(scope({...initialQuiz(),course:'gangyao'}).selected.length,500)
 for(const id of ['2-24','2-37','2-51']) {
  assert.ok(a.selected.includes(id),id)
  assert.ok(!b.selected.includes(id),id)
  assert.equal(historyChapterOf(g,id),'1')
 }
 assert.equal(historyChapterOf(g,'2-38'),'1')
 for(const id of ['2-25','2-m6','2-16']) {
  assert.equal(historyChapterOf(g,id),'2',id)
  assert.ok(b.selected.includes(id),id)
 }
 const s={...initialQuiz(),course:'gangyao',file:'review-single',chapter:'1',memorize:true}
 const x=scope(s)
 moveTo(s,x,x.order.indexOf('2-24'))
 const html=view(s)
 assert.match(html,/第 1 章 · 原资料题号 2-24/)
 assert.match(html,/海国图志/)
 assert.doesNotMatch(html,/第 2 章 · 第 24 题/)
})

test('章节变更后已答状态、错题和背题当前位置按原题ID安全迁移',()=>{
 const g=catalog.find(c=>c.id==='gangyao')
 const allOld={...structuredClone(g)}
 for(const q of Object.values(allOld.questions)) delete q.reviewChapter
 delete allOld.historyReviewOrder
 const oldCatalog=catalog.map(c=>c.id==='gangyao'?allOld:c)
 const state={...initialQuiz(),course:'gangyao',historyDedupeVersion:1,practice:{'gangyao/all':{answers:{'2-24':'B','2-37':'A','2-51':'B','2-25':'B'},drafts:{},positions:{}}},mistakes:{gangyao:{'2-24':true}},memorizePositions:{}}
 const oldAll=quizScope(oldCatalog,state).order
 const oldCh2=quizScope(oldCatalog,{...state,chapter:'2'}).order
 state.practice['gangyao/all'].positions['||']=oldAll.indexOf('2-24')
 state.practice['gangyao/all'].positions['2||']=oldCh2.indexOf('2-24')
 state.memorizePositions['gangyao/all//']=oldAll.indexOf('2-24')
 state.memorizePositions['gangyao/all/2/']=oldCh2.indexOf('2-24')
 state.run={mode:'exam',ids:['2-24','2-51'],answers:{'2-24':'B'},index:0}
 const oldRun=structuredClone(state.run)
 assert.equal(migrateHistoryChapters(catalog,state),true)
 assert.deepEqual(state.run,oldRun)
 state.run=null
 assert.equal(scope(state).id,'2-24')
 assert.equal(scope({...state,memorize:true}).id,'2-24')
 assert.equal(scope({...state,chapter:'2'}).id,'2-25')
 assert.equal(scope({...state,chapter:'2',memorize:true}).id,'2-25')
 assert.deepEqual(state.practice['gangyao/all'].answers,{'2-24':'B','2-37':'A','2-51':'B','2-25':'B'})
 assert.deepEqual(state.mistakes,{gangyao:{'2-24':true}})
 assert.ok(scope({...state,chapter:'1'}).wrong.includes('2-24'))
 assert.equal(migrateHistoryChapters(catalog,state),false)
})

test('近代史全部500题按题型、章节、知识点顺序排列，各文件共享同一学习脉络',()=>{
 const g=catalog.find(c=>c.id==='gangyao')
 assert.equal(g.historyReviewOrder.length,500)
 assert.deepEqual(new Set(g.historyReviewOrder),new Set(allQuestions(g)))
 const type=id=>isJudge(quizItem(g,id))?2:isMulti(quizItem(g,id))?1:0
 for(const file of ['',...g.files.map(f=>f.id)]) for(const chapter of ['',...g.chapters.map((_,i)=>String(i+1))]) {
  const s=scope({...initialQuiz(),course:'gangyao',file,chapter})
  for(let i=1;i<s.order.length;i++) {
   const a=s.order[i-1],b=s.order[i]
   assert.ok(type(a)<=type(b),[file,chapter,a,b].join('/'))
   if(type(a)===type(b)) assert.ok(Number(historyChapterOf(g,a))<=Number(historyChapterOf(g,b)))
  }
 }
 const one=scope({...initialQuiz(),course:'gangyao',chapter:'1'}).order
 assert.ok(one.indexOf('1-15')<one.indexOf('2-24'))
 assert.equal(one.indexOf('2-37'),one.indexOf('2-24')+1)
 const two=scope({...initialQuiz(),course:'gangyao',chapter:'2'}).order
 assert.ok(two.indexOf('2-2')<two.indexOf('2-5'))
 assert.ok(two.indexOf('2-5')<two.indexOf('2-11'))
 assert.ok(two.indexOf('2-11')<two.indexOf('2-17'))
 assert.ok(two.indexOf('2-m1')>two.indexOf('2-21'))
})

test('旧版历史顺序迁移保持正在学习的题目、答题记录、草稿、错题、考试和其他科目',()=>{
 const g=catalog.find(c=>c.id==='gangyao'),oldG=structuredClone(g)
 delete oldG.historyReviewOrder
 const oldCatalog=catalog.map(c=>c.id==='gangyao'?oldG:c)
 const state={...initialQuiz(),course:'gangyao',historyDedupeVersion:1,historyChapterVersion:1,practice:{
  'gangyao/all':{positions:{},answers:{'1-43':'D','2-38':'A'},drafts:{'1-m1':'AB'}},
  'gangyao/review-single':{positions:{},answers:{'2-38':'A'}},
  'psychology/all':{positions:{'||':3},answers:{'1-1':'A'}}
 },memorizePositions:{},mistakes:{gangyao:{'1-15':true}}}
 const old=quizScope(oldCatalog,state).order
 const oldChapter=quizScope(oldCatalog,{...state,chapter:'1'}).order
 state.practice['gangyao/all'].positions['||']=old.indexOf('1-43')
 state.practice['gangyao/all'].positions['1||']=oldChapter.indexOf('1-43')
 state.memorizePositions['gangyao/all/1/']=oldChapter.indexOf('1-43')
 const rev=quizScope(oldCatalog,{...state,file:'review-single',chapter:'1'}).order
 state.practice['gangyao/review-single'].positions['1||']=rev.indexOf('2-38')
 state.run={mode:'exam',ids:['1-43','2-24'],index:0,answers:{'1-43':'A'}}
 const before=structuredClone(state)
 assert.equal(migrateHistoryReviewOrder(catalog,state),true)
 assert.deepEqual(state.run,before.run)
 for(const k of Object.keys(before.practice)) {
  assert.deepEqual(state.practice[k].answers,before.practice[k].answers)
  assert.deepEqual(state.practice[k].drafts,before.practice[k].drafts)
 }
 assert.deepEqual(state.practice['psychology/all'],before.practice['psychology/all'])
 assert.deepEqual(state.mistakes,before.mistakes)
 state.run=null
 assert.equal(scope(state).id,'1-43')
 assert.equal(scope({...state,chapter:'1'}).id,'1-43')
 assert.equal(scope({...state,chapter:'1',memorize:true}).id,'1-43')
 assert.equal(scope({...state,file:'review-single',chapter:'1'}).id,'2-38')
 assert.equal(migrateHistoryReviewOrder(catalog,state),false)
})
