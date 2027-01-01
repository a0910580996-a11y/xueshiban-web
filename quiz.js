// Practice records are independent per selection. Mistakes follow the question across files.

export const OPTION_LETTERS = 'ABCDEFGHIJKLMNO'

export function normalizeAnswer(value) {
  return [...new Set(String(value || '').toUpperCase())].filter(ch => OPTION_LETTERS.includes(ch)).sort().join('')
}

export function isMulti(item) {
  return item?.kind === 'multi' || normalizeAnswer(item?.answer).length > 1
}

export function isJudge(item) {
  return !isMulti(item) && item?.options?.length === 2 && item.options[0] === '正确' && item.options[1] === '错误'
}

export function isOpen(item) {
  return item?.kind === 'open'
}

export const isFill = item => isOpen(item) && /^填空(?:题)?$/.test(item.qtype || '')
export const fillRating = answer => answer === 'fill-right' ? 'mastered' : answer === 'fill-wrong' ? 'missed' : ''
export function practiceRight(item, answer) {
  return isFill(item) ? answer === 'fill-right' : isOpen(item) ? Boolean(answer) : sameAnswer(answer,item.answer)
}
export function sameAnswer(picked, expected) {
  if (expected === 'revealed') return picked === 'revealed'
  return Boolean(picked) && normalizeAnswer(picked) === normalizeAnswer(expected)
}

function toggleLetters(current, letter) {
  const set = new Set(normalizeAnswer(current))
  if (set.has(letter)) set.delete(letter)
  else set.add(letter)
  return [...set].sort().join('')
}

export const initialQuiz = () => ({ course: '', file: '', chapter: '', qtype: '', variants: '', expanded: null, practice: {}, mistakes: {}, run: null, hiddenOpen: {} })

const hiddenOpenKey = (courseId, id) => `${courseId}/${id}`

export function openAnswerHidden(state, courseId, id) {
  return Boolean(id && state?.hiddenOpen?.[hiddenOpenKey(courseId, id)])
}

function setOpenAnswerHidden(state, courseId, id, hidden) {
  if (!id) return
  const map = state.hiddenOpen ??= {}
  const key = hiddenOpenKey(courseId, id)
  if (hidden) map[key] = true
  else delete map[key]
}

export function variantIds(course) {
  return new Set(Object.values(course?.variants || {}).flat())
}

export function variantsOf(course, id) {
  return course?.variants?.[id] || []
}

export function mainlineOnly(course, ids) {
  if (!course?.variants) return ids
  const variants = variantIds(course)
  return ids.filter(id => !variants.has(id))
}

const questionId = (course, id) => course.questions[id].duplicateOf || course.questions[id].sameAs || id
export function quizItem(course, id) {
  const slot = course.questions[id]
  return slot.sameAs ? { ...course.questions[slot.sameAs], ...slot } : slot
}

// Preserve the first occurrence in the chosen file, including its original number.
function distinct(course, ids) {
  const seen = new Set()
  return ids.filter(id => {
    const key = questionId(course, id)
    if (seen.has(key)) return false
    seen.add(key)
    return true
  })
}

export const allQuestions = course => Object.keys(course.questions).filter(id => !course.questions[id].sameAs && !course.questions[id].duplicateOf)

// Only the history bank has semantic duplicates. Keep every original ID, option order and
// response. If an earlier slot was answered, show that exact slot rather than reinterpret
// its option letter against another wording. Cross-file practice remains independent.
function historyDistinct(course, ids, answers = {}, drafts = {}) {
  const chosen = new Map()
  const rank = id => answers[id] ? 2 : drafts[id] ? 1 : 0
  for (const id of ids) {
    const key = questionId(course, id)
    const prev = chosen.get(key)
    if (!prev || rank(id) > rank(prev) || (rank(id) === rank(prev) && id === key)) chosen.set(key, id)
  }
  return [...chosen.values()]
}

export const practiceFileCount = (course, file) => course.id === 'gangyao'
  ? historyDistinct(course, file.ids).length : file.ids.length

function historySource(course, file) {
  return file ? file.ids : Object.keys(course.questions).filter(id => !course.questions[id].sameAs)
}

// Chapter placement follows the textbook, not the immutable source question ID.
export const historyChapterOf = (course, id) => String(course.questions[id]?.reviewChapter || id.split('-')[0])

function historyChapterSource(course, file) {
  const source = historySource(course,file)
  const moved = source.filter(id => historyChapterOf(course,id) !== id.split('-')[0])
  const stable = source.filter(id => historyChapterOf(course,id) === id.split('-')[0])
  // Move only reclassified slots. Preserve every other slot's relative order.
  for(const chapter of new Set(moved.map(id=>historyChapterOf(course,id)))) {
    const group=moved.filter(id=>historyChapterOf(course,id)===chapter)
    const last=stable.findLastIndex(id=>historyChapterOf(course,id)===chapter)
    const firstLater=stable.findIndex(id=>Number(historyChapterOf(course,id))>Number(chapter))
    stable.splice(last>=0?last+1:firstLater>=0?firstLater:stable.length,0,...group)
  }
  return stable
}

// Order by question type first, then chapter and the editorially curated learning sequence.
// The sequence ranks canonical questions, so preserving an answered alias never changes its
// substantive position within the same chapter.
function historyReviewSort(course, ids) {
  if (!course.historyReviewOrder) return ids
  const ranks = new Map(course.historyReviewOrder.map((id,index)=>[id,index]))
  const type = id => isJudge(quizItem(course,id)) ? 2 : isMulti(quizItem(course,id)) ? 1 : 0
  return [...ids].sort((a,b)=>type(a)-type(b) ||
    Number(historyChapterOf(course,a))-Number(historyChapterOf(course,b)) ||
    (ranks.get(questionId(course,a))??Infinity)-(ranks.get(questionId(course,b))??Infinity))
}

export function migrateHistoryReviewOrder(catalog,state) {
  const course=catalog.find(c=>c.id==='gangyao')
  if(!course?.historyReviewOrder || state.historyReviewOrderVersion===1) return false
  function translate(fileId,chapter,at,answers,drafts) {
    const file=course.files.find(f=>f.id===fileId)
    const raw=historyChapterSource(course,file)
    const old=historyDistinct(course,chapter?raw.filter(id=>historyChapterOf(course,id)===chapter):raw,answers,drafts)
    const id=old[Math.max(0,Math.min(Number.isInteger(at)?at:0,old.length-1))]
    const next=historyReviewSort(course,old)
    return Math.max(0,next.indexOf(id))
  }
  for(const [key,record] of Object.entries(state.practice||{})) {
    if(!key.startsWith('gangyao/')) continue
    const fileId=key.split('/')[1]
    for(const [posKey,value] of Object.entries(record.positions||{})) {
      record.positions[posKey]=translate(fileId,posKey.split('|')[0],value,record.answers,record.drafts)
    }
  }
  for(const [key,value] of Object.entries(state.memorizePositions||{})) {
    if(!key.startsWith('gangyao/')) continue
    const [,fileId,chapter]=key.split('/')
    const record=state.practice?.['gangyao/'+fileId]
    state.memorizePositions[key]=translate(fileId,chapter,value,record?.answers,record?.drafts)
  }
  state.historyReviewOrderVersion=1
  return true
}

// Remap existing chapter/all-file cursors once when a question changes chapter, while
// retaining the original slot answers, drafts, notes, mistakes and any active exam.
export function migrateHistoryChapters(catalog, state) {
  const course = catalog.find(c => c.id === 'gangyao')
  if (!course || state.historyChapterVersion === 1 || !Object.values(course.questions).some(q=>q.reviewChapter)) return false
  function translate(fileId, chapter, at, answers, drafts) {
    const file = course.files.find(f=>f.id===fileId)
    const oldRaw = historySource(course,file)
    const newRaw = historyChapterSource(course,file)
    const old = historyDistinct(course,chapter?oldRaw.filter(id=>id.startsWith(chapter+'-')):oldRaw,answers,drafts)
    const target = historyDistinct(course,chapter?newRaw.filter(id=>historyChapterOf(course,id)===chapter):newRaw,answers,drafts)
    const index = Math.max(0,Math.min(Number.isInteger(at)?at:0,old.length-1))
    // If the old current question moved out of this chapter, resume at the following
    // surviving question, or the nearest prior one. In all-file review keep the same ID.
    const dest = new Map(target.map((id,i)=>[questionId(course,id),i]))
    for(const id of [...old.slice(index),...old.slice(0,index).reverse()]) {
      const nextIndex=dest.get(questionId(course,id))
      if(nextIndex!=null) return nextIndex
    }
    return 0
  }
  for(const [key,record] of Object.entries(state.practice||{})) {
    if(!key.startsWith('gangyao/')) continue
    const fileId=key.split('/')[1]
    for(const [posKey,value] of Object.entries(record.positions||{})) {
      record.positions[posKey]=translate(fileId,posKey.split('|')[0],value,record.answers,record.drafts)
    }
  }
  for(const [key,value] of Object.entries(state.memorizePositions||{})) {
    if(!key.startsWith('gangyao/')) continue
    const [,fileId,chapter]=key.split('/')
    const record=state.practice?.['gangyao/'+fileId]
    state.memorizePositions[key]=translate(fileId,chapter,value,record?.answers,record?.drafts)
  }
  state.historyChapterVersion=1
  return true
}

// On the first load after semantic deduplication, translate stored indices via their old
// question IDs, and combine mistake flags without clearing the practice or run records.
// The option-letter answers are not moved or overwritten, even if their alias is hidden.
export function migrateHistoryQuiz(catalog, state) {
  const course = catalog.find(c => c.id === 'gangyao')
  if (!course || state.historyDedupeVersion === 1 || !Object.values(course.questions).some(q => q.duplicateOf)) return false
  const mistakes = state.mistakes?.gangyao
  if (mistakes) for (const [id, value] of Object.entries(mistakes)) {
    if (!course.questions[id]) continue
    const key = questionId(course, id)
    if (key !== id) {
      if (value) mistakes[key] = true
      delete mistakes[id]
    }
  }
  const range = (fileId, chapter) => {
    const file = course.files.find(f => f.id === fileId)
    const ids = historySource(course, file)
    return chapter ? ids.filter(id => id.startsWith(chapter + '-')) : ids
  }
  // Legacy all-file practice excluded only the pre-existing sameAs alias. File practice used
  // its original file IDs. New semantic duplicates are marked separately from sameAs.
  function translate(fileId, chapter, at, answers, drafts) {
    const oldIds = range(fileId, chapter)
    const id = oldIds[Math.max(0, Math.min(Number(at)||0, oldIds.length-1))]
    if (!id) return 0
    const target = historyDistinct(course, oldIds, answers, drafts)
    return Math.max(0, target.findIndex(v => questionId(course,v) === questionId(course,id)))
  }
  for (const [key, record] of Object.entries(state.practice || {})) {
    if (!key.startsWith('gangyao/')) continue
    const fileId = key.split('/')[1]
    for (const [posKey, at] of Object.entries(record.positions || {})) {
      const chapter = posKey.split('|')[0]
      record.positions[posKey] = translate(fileId, chapter, at, record.answers, record.drafts)
    }
  }
  for (const [key, at] of Object.entries(state.memorizePositions || {})) {
    if (!key.startsWith('gangyao/')) continue
    const [, fileId, chapter] = key.split('/')
    const record = state.practice?.['gangyao/' + fileId]
    state.memorizePositions[key] = translate(fileId, chapter, at, record?.answers, record?.drafts)
  }
  state.historyDedupeVersion = 1
  return true
}

export function selectQuizFile(catalog, state, courseId, fileId) {
  const course = catalog.find(item => item.id === courseId)
  if (state.run || !course) return false
  if (fileId === 'cards' ? !course.flashcards : !course.files.some(item => item.id === fileId)) return false
  Object.assign(state, { course: courseId, file: fileId, chapter: '', qtype: '', expanded: null })
  return true
}

export function courseOutline(course, file) {
  if (file && course?.outlines?.[file.id]) return course.outlines[file.id]
  if (course?.outlines) return Object.values(course.outlines).flat()
  return course?.outline || null
}

export function outlineIds(course, chapter = '', file = null) {
  const outline = courseOutline(course, file)
  if (!outline) return null
  if (!chapter) return outline.flatMap(group => group.types.flatMap(type => type.ids))
  for (const group of outline) {
    if (group.id === chapter) return group.types.flatMap(type => type.ids)
    const type = group.types.find(item => item.id === chapter)
    if (type) return type.ids
  }
  return []
}

export function questionType(item) {
  if (item?.qtype) return item.qtype
  if (isOpen(item)) return '练习'
  if (isJudge(item)) return '判断'
  if (isMulti(item)) return '多选'
  return '选择'
}

export function typeCounts(course, ids) {
  const counts = new Map()
  for (const id of ids) {
    const type = questionType(quizItem(course, id))
    counts.set(type, (counts.get(type) || 0) + 1)
  }
  return [...counts.entries()].map(([type, count]) => ({ type, count }))
}

export function parentChapterId(course, file, chapter) {
  const outline = courseOutline(course, file)
  if (!outline || !chapter) return ''
  for (const group of outline) {
    if (group.id === chapter || group.types.some(type => type.id === chapter)) return group.id
  }
  return ''
}

export function defaultExpanded(course, file, chapter) {
  const parent = parentChapterId(course, file, chapter)
  return parent ? [parent] : []
}

const TYPE_ORDER = ['选择', '填空', '计算', '解答', '证明', '应用', '判断', '多选', '练习']

export function orderedTypes(course, ids) {
  return typeCounts(course, ids).sort((a, b) => {
    const ai = TYPE_ORDER.indexOf(a.type)
    const bi = TYPE_ORDER.indexOf(b.type)
    return (ai < 0 ? 99 : ai) - (bi < 0 ? 99 : bi) || a.type.localeCompare(b.type, 'zh')
  })
}

function shuffleWith(ids, random = Math.random) {
  for (let i = ids.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1))
    ;[ids[i], ids[j]] = [ids[j], ids[i]]
  }
  return ids
}

export function assemblePaper(course, random = Math.random) {
  const spec = course?.paper
  if (!spec?.sections?.length) return null
  const file = course.files.find(item => item.id === 'must') || course.files[0]
  const sections = []
  for (const section of spec.sections) {
    const pool = mainlineOnly(course, file.ids).filter(id => questionType(quizItem(course, id)) === section.qtype && !course.paperDuplicateOf?.[id])
    const ids = shuffleWith([...pool], random).slice(0, Math.min(section.count, pool.length))
    if (!ids.length) continue
    sections.push({
      qtype: section.qtype,
      title: section.title,
      points: section.points,
      ids,
      full: ids.length * section.points
    })
  }
  const ids = sections.flatMap(section => section.ids)
  const max = sections.reduce((sum, section) => sum + section.full, 0)
  return { sections, ids, max, minutes: spec.minutes || 120 }
}

export function paperPoints(run, id) {
  const section = run?.sections?.find(item => item.ids.includes(id))
  return section?.points || 0
}

export function setPaperScore(run, id, value) {
  if (!run?.paper || !run.finished || !run.ids.includes(id)) return false
  const max = paperPoints(run, id)
  const score = Math.max(0, Math.min(max, Number(value)))
  if (!Number.isFinite(score)) return false
  run.scores ??= {}
  run.scores[id] = score
  return true
}

export function paperScore(course, run) {
  const sections = (run?.sections || []).map(section => {
    let got = 0
    let scored = 0
    for (const id of section.ids) {
      const item = quizItem(course, id)
      if (!isOpen(item)) {
        got += sameAnswer(run.answers[id], item.answer) ? section.points : 0
        scored++
      } else if (run.scores?.[id] != null) {
        got += Number(run.scores[id]) || 0
        scored++
      }
    }
    return { title: section.title, qtype: section.qtype, got, full: section.full, scored, total: section.ids.length }
  })
  return {
    total: sections.reduce((sum, section) => sum + section.got, 0),
    max: sections.reduce((sum, section) => sum + section.full, 0),
    sections
  }
}

// Migrate the old hidden-variant cursors by question ID rather than by numeric index.
 // All responses, mistakes, notes and active exam IDs are deliberately left untouched.
export function migrateMathMerged(catalog,state) {
  if(state.mathMergedVersion===1) return false
  const courses=catalog.filter(c=>c.mergedPracticeGroups)
  if(!courses.length) return false
  for(const course of courses) {
    const hidden=new Set(Object.values(course.mergedPracticeGroups).flat())
    function ranges(fileId,chapter,qtype) {
      const file=course.files.find(f=>f.id===fileId)
      const scoped=outlineIds(course,chapter,file)
      const oldSource=file?file.ids:allQuestions(course)
      const newSource=file?file.ids:course.files.flatMap(f=>f.ids)
      const matches=id=>(!scoped||scoped.includes(id))&&(!qtype||questionType(quizItem(course,id))===qtype)
      return {old:oldSource.filter(id=>!hidden.has(id)&&matches(id)),next:newSource.filter(matches)}
    }
    const translate=(fileId,chapter,qtype,at)=>{
      const {old,next}=ranges(fileId,chapter,qtype)
      const id=old[Math.max(0,Math.min(Number.isInteger(at)?at:0,old.length-1))]
      return Math.max(0,next.indexOf(id))
    }
    for(const [key,record] of Object.entries(state.practice||{})) {
      if(!key.startsWith(course.id+'/')) continue
      const fileId=key.split('/')[1]
      for(const [posKey,at] of Object.entries(record.positions||{})) {
        const [chapter,qtype='',variant='']=posKey.split('|')
        if(!variant) record.positions[posKey]=translate(fileId,chapter,qtype,at)
      }
    }
    for(const [key,at] of Object.entries(state.memorizePositions||{})) {
      if(!key.startsWith(course.id+'/')) continue
      const [,fileId,chapter,qtype='']=key.split('/')
      state.memorizePositions[key]=translate(fileId,chapter,qtype,at)
    }
    // A user who was actually viewing a hidden question should land on that same
    // question in the ordinary chapter, even if the old type filter hid it.
    if(state.course===course.id&&state.variants) {
      const variants=course.mergedPracticeGroups[state.variants]||[]
      const fileId=state.file||course.files[0].id
      const key=course.id+'/'+fileId
      const record=state.practice?.[key]
      const posKey=[state.chapter||'',state.qtype||'',state.variants].join('|')
      const at=record?.positions?.[posKey]??0
      const id=variants[Math.max(0,Math.min(Number.isInteger(at)?at:0,variants.length-1))]
      if(id) {
        let chapter=state.chapter||'',qtype=state.qtype||''
        if(!ranges(fileId,chapter,'').next.includes(id)) {
          const group=courseOutline(course,course.files.find(f=>f.id===fileId)).find(g=>g.types.some(t=>t.ids.includes(id)))
          chapter=group?.types.find(t=>t.ids.includes(id))?.id||''
        }
        if(qtype&&questionType(quizItem(course,id))!==qtype) qtype=''
        const next=ranges(fileId,chapter,qtype).next
        const index=next.indexOf(id)
        if(index>=0) {
          state.chapter=chapter;state.qtype=qtype;state.file=fileId;state.expanded=null
          const target=(state.practice??={})[key]??={positions:{},answers:{},drafts:{}}
          ;(target.positions??={})[[chapter,qtype,''].join('|')]=index
          if(state.memorize) (state.memorizePositions??={})[[key,chapter,qtype].join('/')]=index
        }
      }
      state.variants=''
    }
  }
  state.mathMergedVersion=1
  return true
}

export function quizScope(catalog, state) {
  migrateMathMerged(catalog,state)
  const course = catalog.find(item => item.id === state.course) || catalog[0]
  const file = course.files.find(item => item.id === state.file)
  if (state.file === 'cards' && course.flashcards) return { course, cards: cardScope(course, state) }
  const chapter = file?.paper ? '' : state.chapter
  let qtype = file?.paper || course.id === 'english' ? '' : (state.qtype || '')
  const key = [course.id, file?.id || 'all'].join('/')
  if (course.id === 'gangyao') { migrateHistoryQuiz(catalog, state); migrateHistoryChapters(catalog, state); migrateHistoryReviewOrder(catalog,state) }
  const saved = state.practice[key]
  const history = course.id === 'gangyao'
  const source = history ? historyChapterSource(course, file) : file ? file.ids : course.mergedPracticeGroups ? course.files.flatMap(f=>f.ids) : allQuestions(course)
  const reduce = raw => history ? historyReviewSort(course,historyDistinct(course, raw, saved?.answers, saved?.drafts)) : raw
  const ids = reduce(source)
  const scoped = outlineIds(course, chapter, file)
  const chapterIds = reduce(scoped ? source.filter(id => scoped.includes(id)) : chapter ? source.filter(id => history ? historyChapterOf(course,id) === chapter : id.startsWith(chapter + '-')) : source)
  const historyChapterIds = history ? Object.fromEntries(course.chapters.map((_,i)=>[String(i+1),reduce(source.filter(id=>historyChapterOf(course,id)===String(i+1)))])) : null
  const variants = course.variants && state.variants && variantsOf(course, state.variants).length ? state.variants : ''
  const ranged = variants ? variantsOf(course, variants) : mainlineOnly(course, chapterIds)
  // A selected type is compatible with a chapter only if that range has questions of that type.
  if(qtype && !ranged.some(id => questionType(quizItem(course,id)) === qtype) && !state.run) {
    qtype='';state.qtype=''
  }
  const selected = !variants && qtype ? ranged.filter(id => questionType(quizItem(course, id)) === qtype) : ranged
  const posKey = [chapter || '', qtype, variants].join('|')
  const memorize = Boolean(state.memorize && !state.run)
  const memorizeKey = [key, chapter || '', qtype].join('/')
  const studyIndex = state.memorizePositions?.[memorizeKey] ?? saved?.positions[posKey] ?? saved?.positions[chapter] ?? 0
  const rawIndex = state.run ? state.run.index : (memorize ? studyIndex : (saved?.positions[posKey] ?? saved?.positions[chapter] ?? 0))
  const index = Math.max(0, Math.min(Number.isInteger(rawIndex) ? rawIndex : 0, Math.max(0, (state.run?.ids || selected).length - 1)))
  const session = state.run || (memorize
    ? { index, answers: {}, drafts: {} }
    : { index, answers: saved?.answers || {}, drafts: saved?.drafts || {} })
  if (!state.run && !memorize) {
    const record = state.practice[key] ??= { positions: {}, answers: session.answers, drafts: session.drafts }
    record.drafts ??= session.drafts
    session.drafts = record.drafts
  }
  const order = state.run?.ids || selected
  const mistakes = state.mistakes[course.id] || {}
  const wrong = distinct(course, selected.filter(id => mistakes[questionId(course, id)]))
  const id = order[session.index]
  const expanded = Array.isArray(state.expanded) ? state.expanded : defaultExpanded(course, file, chapter)
  const memorizeFill = memorize ? (state.memorizeFillRatings?.[key] || {}) : {}
  const base = { memorizeFill, course, file, chapter, qtype, variants, expanded, key, posKey, ids, chapterIds, historyChapterIds, selected, wrong, order, session, memorize, memorizeKey, practiceAnswers: saved?.answers || session.answers, mistakeIds: mistakes }
  if (!id) return { ...base, id: '', canonicalId: '', mistake: undefined, hiddenOpen: false }
  const canonicalId = questionId(course, id)
  const mistake = mistakes[canonicalId]
  return { ...base, id, canonicalId, mistake, hiddenOpen: openAnswerHidden(state, course.id, id) }
}

export function moveTo(state, scope, index) {
  if (!Number.isInteger(index) || index < 0 || index >= scope.order.length) return
  if (state.run) state.run.index = index
  else if (scope.memorize) {
    const positions = state.memorizePositions ??= {}
    positions[scope.memorizeKey] = index
  } else {
    const saved = state.practice[scope.key] ??= { positions: {}, answers: scope.session.answers }
    saved.positions[scope.posKey || scope.chapter] = index
  }
}

// The current block is the chosen practice range: one chapter/lecture, one file, one paper, or every file.
export function blockDone(scope) {
  const { order, session } = scope
  return !scope.cards && !scope.memorize && !session.mode && order.length > 0 && order.every(id => Boolean(session.answers[id]))
}

// A chapter/lecture inside a file that holds more questions is a part; the whole file is the 卷.
export function blockIsPart(scope) {
  return Boolean(scope.chapter || scope.qtype) && scope.selected.length < scope.ids.length
}

export const blockKey = scope => scope.cards ? '' : [scope.key, scope.chapter, scope.qtype || ''].join('/')

// Finishing a practice set never interrupts the last answer's explanation.
// Only the explicit result button leaves review mode.
export function reviewAfterPracticeAnswer(scope,action,review='') {
  return ['quiz-answer','quiz-reveal','quiz-fill-rate'].includes(action)&&blockDone(scope) ? blockKey(scope) : review
}

export function wrongInBlock(scope) {
  return scope.order.filter(id => {
    const item = quizItem(scope.course, id)
    const picked = scope.session.answers[id]
    if (!picked) return false
    return isFill(item) ? picked === 'fill-wrong' : !isOpen(item) && !sameAnswer(picked, item.answer)
  })
}

// This round's wrong answers, plus questions already in the mistake book (including guessed-correct marks).
export function blockRetryIds(scope) {
  const retry = new Set([...wrongInBlock(scope), ...scope.wrong])
  return scope.order.filter(id => retry.has(id))
}

export function markMistake(state, course, id) {
  if (!id || !course?.questions[id]) return
  const key = questionId(course, id)
  const mistakes = state.mistakes[course.id] ??= {}
  mistakes[key] = true
}

export function unmarkMistake(state, course, id) {
  if (!id || !course?.questions[id]) return
  const key = questionId(course, id)
  const mistakes = state.mistakes[course.id]
  if (mistakes) delete mistakes[key]
}

export function resetPractice(state, scope) {
  if (!scope.chapter && !scope.qtype) delete state.practice[scope.key]
  else {
    const keys = new Set(scope.selected.map(id => questionId(scope.course,id)))
    const resetIds = scope.course.id === 'gangyao'
      ? Object.keys(scope.course.questions).filter(id => keys.has(questionId(scope.course,id)))
      : scope.selected
    for (const id of resetIds) {
      delete scope.session.answers[id]
      if (scope.session.drafts) delete scope.session.drafts[id]
    }
    moveTo(state, scope, 0)
  }
  for (const id of scope.selected) setOpenAnswerHidden(state, scope.course.id, id, false)
}

export function summarize({ course, order, session }) {
  const missed = []
  let correct = 0
  let blank = 0
  for (const id of order) {
    const answer = session.answers[id]
    const item = quizItem(course, id)
    if (practiceRight(item,answer)) correct++
    else if (!answer) blank++
    else if (!isFill(item) || fillRating(answer)) missed.push(id)
  }
  return { correct, blank, missed, answered: order.length - blank }
}

// Clear every answer of the current question file and return to all chapters.
export function resetFilePractice(state, scope) {
  delete state.practice[scope.key]
  state.chapter = '';state.qtype=''
  for (const id of scope.ids || scope.selected || []) setOpenAnswerHidden(state, scope.course.id, id, false)
}

// Practise this block's wrong answers and any questions marked into the mistake book.
export function beginBlockRetry(scope) {
  return { mode: 'retry', ids: blockRetryIds(scope), answers: {}, index: 0, finished: false }
}

export function retryIds({ session, wrong, order, course }) {
  if (!session.finished) return [...wrong]
  const active = new Set(wrong.map(id => questionId(course, id)))
  return distinct(course, order.filter(id => active.has(questionId(course, id)) && !practiceRight(quizItem(course,id),session.answers[id])))
}

function shuffle(ids) {
  for (let i = ids.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[ids[i], ids[j]] = [ids[j], ids[i]]
  }
}

export function beginRun(scope, mode, minutes, now = Date.now()) {
  if (mode === 'exam' && scope.course.paper) {
    const paper = assemblePaper(scope.course)
    const run = { mode, paper: true, ids: paper.ids, sections: paper.sections, answers: {}, scores: {}, index: 0, finished: false }
    run.deadline = now + (Number(minutes) || paper.minutes) * 60000
    return run
  }
  let ids = mode === 'exam' ? [...scope.selected] : retryIds(scope)
  if (mode === 'exam' && !scope.file?.paper && scope.course.files.length > 1) {
    ids = distinct(scope.course, ids)
    shuffle(ids)
    ids.length = Math.min(ids.length, 20)
  }
  const run = { mode, ids, answers: {}, index: 0, finished: false }
  if (mode === 'exam') run.deadline = now + minutes * 60000
  return run
}

function recordOutcome(state, course, id, answer) {
  if (!sameAnswer(answer, quizItem(course, id).answer)) markMistake(state, course, id)
}

export function finishRun(state, scope) {
  const run = state.run
  if (!run || run.finished) return
  run.finished = true
  if (run.mode === 'exam') {
    for (const id of run.ids) {
      const item = quizItem(scope.course, id)
      if (run.paper && isOpen(item)) continue
      recordOutcome(state, scope.course, id, run.answers[id])
    }
  }
  const firstMiss = run.ids.findIndex(id => !practiceRight(quizItem(scope.course,id),run.answers[id]))
  run.index = Math.max(0, firstMiss)
}

export function revealOpen(state, scope) {
  const { id, session, course } = scope
  if (!id) return
  const item = quizItem(course, id)
  if (!isOpen(item)) return
  setOpenAnswerHidden(state, course.id, id, false)
  if (scope.memorize || session.finished || session.answers[id]) return
  session.answers[id] = 'revealed'
  if (!state.run) moveTo(state, scope, session.index)
}

// Self-assessment is per question, never per blank. Older revealed answers retain
// their progress, but are not treated as correct. Memorization has separate ratings.
export function rateFill(state,scope,rating) {
  const {id,session,course,memorize,key}=scope
  if (!id || !isFill(quizItem(course,id)) || !['mastered','missed'].includes(rating) ||
      session.mode === 'exam' || session.finished || scope.hiddenOpen ||
      (!memorize && !session.answers[id])) return false
  const value=rating==='mastered'?'fill-right':'fill-wrong'
  if(memorize) {
    const record=(state.memorizeFillRatings??={})[key]??={}
    record[id]=value
  } else session.answers[id]=value
  if(rating==='missed') markMistake(state,course,id)
  return true
}

export function hideOpen(state, scope) {
  const { id, session, course, memorize } = scope
  if (!id) return
  const item = quizItem(course, id)
  if (!isOpen(item)) return
  const shown = Boolean(memorize || session.answers[id] || session.finished)
  if (!shown) return
  setOpenAnswerHidden(state, course.id, id, true)
}

export function answerQuestion(state, scope, answer) {
  const { id, session, course } = scope
  if (scope.memorize || session.finished || !id) return
  const item = quizItem(course, id)
  if (isOpen(item)) return
  const validOption = typeof answer === 'string' && answer.length === 1 && OPTION_LETTERS.slice(0, item.options.length).includes(answer)
  if (isMulti(item)) {
    if (session.mode === 'exam') {
      if (!validOption) return
      const next = toggleLetters(session.answers[id], answer)
      if (next) session.answers[id] = next
      else delete session.answers[id]
      return
    }
    if (session.answers[id]) return
    const drafts = session.drafts ??= {}
    if (answer === 'submit') {
      const picked = normalizeAnswer(drafts[id])
      if (!picked) return
      session.answers[id] = picked
      recordOutcome(state, course, id, picked)
      delete drafts[id]
      return
    }
    if (!validOption) return
    const next = toggleLetters(drafts[id], answer)
    if (next) drafts[id] = next
    else delete drafts[id]
    return
  }
  if (!validOption) return
  if (session.mode !== 'exam') {
    if (session.answers[id]) return
    recordOutcome(state, course, id, answer)
  }
  session.answers[id] = answer
  if (!state.run) moveTo(state, scope, session.index)
}

export function answerPaperQuestion(state, course, id, answer) {
  const run = state.run
  if (!run?.paper || run.finished || !run.ids.includes(id)) return
  const item = quizItem(course, id)
  if (isOpen(item)) return
  const validOption = typeof answer === 'string' && answer.length === 1 && OPTION_LETTERS.slice(0, item.options.length).includes(answer)
  if (!validOption) return
  run.answers[id] = answer
}

export function timeLeft(deadline, now = Date.now()) {
  const seconds = Math.max(0, Math.ceil((deadline - now) / 1000))
  return Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0')
}

function cardScope(course, state) {
  const chapter = state.cardChapter || ''
  const key = course.id + '/' + (chapter || 'all')
  const items = course.flashcards.flatMap((group, i) => group.cards.map((card, j) =>
    ({ ...card, title: group.title, chapter: String(i + 1), number: j + 1 })))
  const ids = items.map((_, i) => i).filter(i => !chapter || items[i].chapter === chapter)
  const deck = state.decks?.[key] || { order: ids, index: 0, marks: {} }
  const { order, index, marks } = deck
  const missed = order.filter(id => marks[id] === 'missed')
  const count = Object.keys(marks).length
  return { key, chapter, ids, deck, item: items[order[index]], missed, count, done: count === order.length }
}

export function studyCards(state, cards, action, value) {
  const { key, deck, missed, done } = cards
  const decks = state.decks ??= {}
  if (action === 'card-chapter') state.cardChapter = value
  else if (action === 'card-restart') delete decks[key]
  else if (action === 'card-retry' && done && missed.length) decks[key] = { order: missed, index: 0, marks: {} }
  else if (!done) {
    const { order, index, marks } = deck
    if (action === 'card-grade' && ['known', 'missed'].includes(value)) {
      marks[order[index]] = value
      const next = order.findIndex((id, i) => i > index && !marks[id])
      deck.index = next < 0 ? Math.max(0, order.findIndex(id => !marks[id])) : next
    } else if (action === 'card-shuffle') {
      const unread = order.filter(id => !marks[id])
      shuffle(unread)
      deck.order = order.filter(id => marks[id]).concat(unread)
      deck.index = order.length - unread.length
    } else if (action === 'card-prev' && index > 0) deck.index--
    else if (action === 'card-next' && index < order.length - 1) deck.index++
    decks[key] = deck
  }
}
