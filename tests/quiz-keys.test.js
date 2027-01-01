import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { initialQuiz, quizScope } from '../quiz.js'
import { quizView } from '../student-view.js'
import { quizNavBlocked, quizNavSelector, quizTypingTarget } from '../quiz-keys.js'

const catalog = JSON.parse(readFileSync(new URL('../quiz-data.json', import.meta.url), 'utf8'))
const open = { section: 'quiz', dialogOpen: false, menuOpen: false, typing: false }
const key = (partial) => ({ key: '', code: '', isComposing: false, ctrlKey: false, metaKey: false, altKey: false, shiftKey: false, ...partial })

test('刷题页方向键和小键盘 4、6 对应上一题和下一题', () => {
  assert.match(quizNavSelector(key({ key: 'ArrowRight', code: 'ArrowRight' })), /quiz-next/)
  assert.match(quizNavSelector(key({ key: 'ArrowRight', code: 'Numpad6' })), /card-next/)
  assert.match(quizNavSelector(key({ key: '6', code: 'Numpad6' })), /quiz-next/)
  assert.match(quizNavSelector(key({ key: 'ArrowLeft', code: 'ArrowLeft' })), /quiz-prev/)
  assert.match(quizNavSelector(key({ key: 'ArrowLeft', code: 'Numpad4' })), /card-prev/)
  assert.match(quizNavSelector(key({ key: '4', code: 'Numpad4' })), /quiz-prev/)
  assert.equal(quizNavSelector(key({ key: '6', code: 'Digit6' })), '')
  assert.equal(quizNavSelector(key({ key: '4', code: 'Digit4' })), '')
  assert.equal(quizNavBlocked(key({ key: 'ArrowRight' }), open), false)
})

test('输入框、弹窗、下拉菜单和修饰键下不拦截方向键', () => {
  const right = key({ key: 'ArrowRight', code: 'ArrowRight' })
  assert.equal(quizNavBlocked(right, { ...open, section: 'materials' }), true)
  assert.equal(quizNavBlocked(right, { ...open, typing: true }), true)
  assert.equal(quizNavBlocked(right, { ...open, dialogOpen: true }), true)
  assert.equal(quizNavBlocked(right, { ...open, menuOpen: true }), true)
  assert.equal(quizNavBlocked(key({ key: 'ArrowRight', isComposing: true }), open), true)
  assert.equal(quizNavBlocked(key({ key: 'ArrowRight', ctrlKey: true }), open), true)
  assert.equal(quizNavBlocked(key({ key: 'ArrowRight', metaKey: true }), open), true)
  assert.equal(quizNavBlocked(key({ key: 'ArrowRight', altKey: true }), open), true)
  assert.equal(quizNavBlocked(key({ key: 'ArrowRight', shiftKey: true }), open), true)
  assert.equal(quizTypingTarget({ tagName: 'INPUT' }), true)
  assert.equal(quizTypingTarget({ tagName: 'TEXTAREA' }), true)
  assert.equal(quizTypingTarget({ tagName: 'SELECT' }), true)
  assert.equal(quizTypingTarget({ tagName: 'DIV', isContentEditable: true }), true)
  assert.equal(quizTypingTarget({ tagName: 'BUTTON' }), false)
})

test('上一题和下一题按钮标出左右方向键，闪卡按钮同样标出', () => {
  const state = { ...initialQuiz(), course: 'probability', file: 'must' }
  const html = quizView(catalog, quizScope(catalog, state), false, false, '', { archive: true })
  assert.match(html, /data-action="quiz-prev"[^>]*aria-keyshortcuts="ArrowLeft"[^>]*title="快捷键 ←"/)
  assert.match(html, /data-action="quiz-next"[^>]*aria-keyshortcuts="ArrowRight"[^>]*title="快捷键 →"/)
  const cards = { ...initialQuiz(), course: 'psychology', file: 'cards' }
  const cardHtml = quizView(catalog, quizScope(catalog, cards), false, false, '', { archive: true })
  assert.match(cardHtml, /data-action="card-prev"[^>]*aria-keyshortcuts="ArrowLeft"[^>]*title="快捷键 ←"/)
  assert.match(cardHtml, /data-action="card-next"[^>]*aria-keyshortcuts="ArrowRight"[^>]*title="快捷键 →"/)
})

test('同一快捷键规则覆盖每个具有上一题下一题的学习模块', async () => {
  const {historyView,historyState}=await import('../history-recite.js')
  const {translationStudyView,validTranslationStudy}=await import('../translation.js')
  const {pythonQuestion}=await import('../python-view.js')
  const bank=JSON.parse(readFileSync(new URL('../python-data.json',import.meta.url),'utf8'))
  for(const section of ['quiz','history-recite','translation','code']) {
    assert.equal(quizNavBlocked(key({key:'ArrowRight'}),{...open,section}),false)
    assert.equal(quizNavBlocked(key({key:'ArrowLeft'}),{...open,section,typing:true}),true)
    assert.equal(quizNavBlocked(key({key:'ArrowLeft'}),{...open,section,menuOpen:true}),true)
  }
  const right=quizNavSelector(key({key:'ArrowRight'})),left=quizNavSelector(key({key:'ArrowLeft'}))
  for(const action of ['quiz-next','card-next','history-next','translation-next','data-study-nav="next"'])assert.ok(right.includes(action))
  for(const action of ['quiz-prev','card-prev','history-prev','translation-prev','data-study-nav="prev"'])assert.ok(left.includes(action))
  const h=historyView(historyState(null))
  assert.match(h,/data-action="history-next"[^>]*aria-keyshortcuts="ArrowRight"/)
  assert.match(h,/data-action="history-prev"[^>]*aria-keyshortcuts="ArrowLeft"/)
  const tr=translationStudyView(validTranslationStudy(null),null)
  assert.match(tr,/data-action="translation-next"[^>]*aria-keyshortcuts="ArrowRight"/)
  assert.match(tr,/data-action="translation-prev"[^>]*aria-keyshortcuts="ArrowLeft"/)
  for(const memorize of [false,true]){
    const html=pythonQuestion(bank,bank.questions[1],{memorize,code:'',passed:{}})
    assert.match(html,/data-study-nav="next"[^>]*aria-keyshortcuts="ArrowRight"/)
    assert.match(html,/data-study-nav="prev"[^>]*aria-keyshortcuts="ArrowLeft"/)
  }
})
