import { shanghaiDate } from './domain.js?v=20270101-15'

const WEEKDAYS = ['日', '一', '二', '三', '四', '五', '六']
const EXAM_SHORT = {
  '大学语文随堂考（开卷）': '语文',
  'Python语言程序设计': 'Python',
  '大学英语（三）': '英语',
  '习近平新时代中国特色社会主义思想概论': '习概',
  心理学: '心理',
  中国近现代史纲要: '纲要',
  概率论与数理统计: '概率论',
  数学分析Ⅲ: '数分Ⅲ',
  数学分析三: '数分Ⅲ'
}

const pad = value => String(value).padStart(2, '0')
const ymd = (year, month, day) => `${year}-${pad(month)}-${pad(day)}`

export function addDays(iso, days) {
  const [year, month, day] = String(iso).split('-').map(Number)
  const next = new Date(Date.UTC(year, month - 1, day + days))
  return ymd(next.getUTCFullYear(), next.getUTCMonth() + 1, next.getUTCDate())
}

export function weekdayLabel(iso) {
  const [year, month, day] = String(iso).split('-').map(Number)
  return `周${WEEKDAYS[new Date(Date.UTC(year, month - 1, day)).getUTCDay()]}`
}

export function mondayOf(iso) {
  const [year, month, day] = String(iso).split('-').map(Number)
  const dow = new Date(Date.UTC(year, month - 1, day)).getUTCDay()
  return addDays(iso, dow === 0 ? -6 : 1 - dow)
}

export function examShortName(subject = '') {
  return EXAM_SHORT[subject] || subject
}

const EXAM_TONES = {
  中国近现代史纲要: 'coral',
  概率论与数理统计: 'blue',
  数学分析Ⅲ: 'indigo',
  数学分析三: 'indigo',
  Python语言程序设计: 'green',
  '大学英语（三）': 'teal',
  心理学: 'teal',
  习近平新时代中国特色社会主义思想概论: 'amber',
  '大学语文随堂考（开卷）': 'amber'
}

export function examTone(subject = '') {
  return EXAM_TONES[subject] || 'blue'
}

export function parseExamClock(time = '') {
  const match = /^(\d{1,2}):(\d{2})\s*[-–—~]\s*(\d{1,2}):(\d{2})$/.exec(String(time).trim())
  if (!match) return null
  return { start: `${pad(match[1])}:${match[2]}`, end: `${pad(match[3])}:${match[4]}` }
}

export function examIsoDate(item, now = new Date()) {
  if (/^\d{4}-\d{2}-\d{2}$/.test(item?.isoDate || '')) return item.isoDate
  if (/^\d{4}-\d{2}-\d{2}$/.test(item?.date || '')) return item.date
  const match = /^(\d{1,2})月(\d{1,2})日$/.exec(String(item?.date || '').trim())
  if (!match) return ''
  const month = Number(match[1])
  const day = Number(match[2])
  if (month < 1 || month > 12 || day < 1 || day > 31) return ''
  const today = shanghaiDate(now)
  const yearNow = Number(today.slice(0, 4))
  const anchor = Date.parse(`${today}T00:00:00+08:00`)
  let best = ''
  let bestDist = Infinity
  for (const year of [yearNow - 1, yearNow, yearNow + 1]) {
    const iso = ymd(year, month, day)
    const stamp = Date.parse(`${iso}T00:00:00+08:00`)
    if (Number.isNaN(stamp)) continue
    const dist = Math.abs(stamp - anchor)
    if (dist < bestDist) {
      bestDist = dist
      best = iso
    }
  }
  return best
}

export function examBounds(item, now = new Date()) {
  const date = examIsoDate(item, now)
  if (!date) return null
  const clock = parseExamClock(item?.time)
  if (!clock) {
    return {
      date,
      allDay: true,
      start: new Date(`${date}T00:00:00+08:00`),
      end: new Date(`${addDays(date, 1)}T00:00:00+08:00`)
    }
  }
  return {
    date,
    allDay: false,
    start: new Date(`${date}T${clock.start}:00+08:00`),
    end: new Date(`${date}T${clock.end}:00+08:00`)
  }
}

export function examFinished(item, now = new Date()) {
  const bounds = examBounds(item, now)
  if (!bounds) return false
  if (bounds.allDay) return shanghaiDate(now) > bounds.date
  return now.getTime() >= bounds.end.getTime()
}

export function examPhase(item, now = new Date()) {
  const bounds = examBounds(item, now)
  if (!bounds) return 'unknown'
  if (examFinished(item, now)) return 'done'
  if (!bounds.allDay && now.getTime() >= bounds.start.getTime()) return 'live'
  if (shanghaiDate(now) === bounds.date) return 'today'
  return 'upcoming'
}

export function daysUntilExam(item, now = new Date()) {
  const date = examIsoDate(item, now)
  if (!date) return null
  const today = shanghaiDate(now)
  return Math.round((Date.parse(`${date}T00:00:00+08:00`) - Date.parse(`${today}T00:00:00+08:00`)) / 86400000)
}

export function examCountdownLabel(item, now = new Date()) {
  const phase = examPhase(item, now)
  if (phase === 'done') return '已考'
  if (phase === 'live') return '进行中'
  if (phase === 'today') return '今天'
  const days = daysUntilExam(item, now)
  if (days === 1) return '明天'
  if (days > 1) return `还有 ${days} 天`
  return ''
}

export function scheduleItems(schedule) {
  return schedule && Array.isArray(schedule.items) ? schedule.items : []
}

export function remainingExamItems(schedule, now = new Date()) {
  return scheduleItems(schedule).filter(item => !examFinished(item, now))
}

export function examItemsForView(schedule, { archive = false, now = new Date() } = {}) {
  return archive ? scheduleItems(schedule) : remainingExamItems(schedule, now)
}

export function nextExamItem(schedule, now = new Date()) {
  return remainingExamItems(schedule, now)[0] || null
}

export function examWeeks(items, now = new Date()) {
  const dates = [...new Set(items.map(item => examIsoDate(item, now)).filter(Boolean))].sort()
  if (!dates.length) return []
  const weeks = []
  let cursor = mondayOf(dates[0])
  const last = mondayOf(dates[dates.length - 1])
  while (cursor <= last) {
    const days = Array.from({ length: 7 }, (_, index) => addDays(cursor, index))
    if (days.some(day => dates.includes(day))) weeks.push(days)
    cursor = addDays(cursor, 7)
  }
  return weeks
}

function icsEscape(value = '') {
  return String(value).replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/,/g, '\\,').replace(/;/g, '\\;')
}

function icsStamp(date) {
  return date.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z')
}

export function examIcs(items, now = new Date()) {
  const stamp = icsStamp(now)
  const events = items.map((item, index) => {
    const bounds = examBounds(item, now)
    if (!bounds) return ''
    const uid = `${bounds.date}-${index}-${icsEscape(item.subject || 'exam')}@xueshiban`
    const lines = [
      'BEGIN:VEVENT',
      `UID:${uid}`,
      `DTSTAMP:${stamp}`,
      bounds.allDay ? `DTSTART;VALUE=DATE:${bounds.date.replaceAll('-', '')}` : `DTSTART:${icsStamp(bounds.start)}`,
      bounds.allDay ? `DTEND;VALUE=DATE:${addDays(bounds.date, 1).replaceAll('-', '')}` : `DTEND:${icsStamp(bounds.end)}`,
      `SUMMARY:${icsEscape(item.subject || '考试')}`,
      item.place ? `LOCATION:${icsEscape(item.place)}` : '',
      `DESCRIPTION:${icsEscape([item.time, item.place, item.note].filter(Boolean).join(' · '))}`,
      'BEGIN:VALARM',
      'ACTION:DISPLAY',
      `DESCRIPTION:${icsEscape(`明天考试：${item.subject || '考试'}`)}`,
      'TRIGGER:-P1D',
      'END:VALARM',
      'END:VEVENT'
    ]
    return lines.filter(Boolean).join('\r\n')
  }).filter(Boolean)
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//xueshiban//exam-calendar//CN', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', ...events, 'END:VCALENDAR', ''].join('\r\n')
}
