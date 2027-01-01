const NEXT = '[data-action="quiz-next"]:not(:disabled), [data-action="card-next"]:not(:disabled), [data-action="history-next"]:not(:disabled), [data-action="translation-next"]:not(:disabled), [data-study-nav="next"]'
const PREV = '[data-action="quiz-prev"]:not(:disabled), [data-action="card-prev"]:not(:disabled), [data-action="history-prev"]:not(:disabled), [data-action="translation-prev"]:not(:disabled), [data-study-nav="prev"]'

export function quizNavSelector(event) {
  if (event.key === 'ArrowRight' || event.code === 'Numpad6') return NEXT
  if (event.key === 'ArrowLeft' || event.code === 'Numpad4') return PREV
  return ''
}

export function quizTypingTarget(node) {
  if (!node || typeof node !== 'object') return false
  const tag = node.tagName
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || Boolean(node.isContentEditable)
}

export function quizNavBlocked(event, context) {
  if (!['quiz','history-recite','translation','code'].includes(context.section)) return true
  if (event.isComposing || context.dialogOpen || context.menuOpen || context.typing) return true
  if (event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return true
  return false
}
