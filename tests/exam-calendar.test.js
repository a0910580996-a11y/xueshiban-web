import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import {
  examFinished, examIcs, examIsoDate, examItemsForView, examWeeks,
  remainingExamItems, examShortName, examTone, mondayOf
} from '../exam-calendar.js'
import { studentView } from '../student-view.js'

const content = JSON.parse(readFileSync(new URL('../content.json', import.meta.url), 'utf8'))
const schedule = content.examSchedule
const state = { classId: 'all', query: '', filter: 'all', subject: 'all', sort: 'deadline-asc', format: 'all', limit: 24, done: [], read: [] }
const notices = { homeworks: [], notices: [], materials: [], examSchedule: schedule }
const at = value => new Date(value)
const subjects = items => items.map(item => item.subject)

test('跨年日期优先使用 ISO 字段，缺省时也不会把 1 月误判成上一年', () => {
  const now = at('2026-12-31T12:45:00+08:00')
  assert.equal(examIsoDate({ date: '1月4日', isoDate: '2027-01-04' }, now), '2027-01-04')
  assert.equal(examIsoDate({ date: '1月4日' }, now), '2027-01-04')
  assert.equal(examIsoDate({ date: '12月22日' }, now), '2026-12-22')
  assert.equal(examIsoDate({ date: '12月22日' }, at('2027-01-04T11:05:00+08:00')), '2026-12-22')
})

test('按北京时间隐藏已考场次，原始安排仍保留全部科目', () => {
  assert.equal(schedule.items.length, 8)
  const noon = at('2026-12-31T12:45:00+08:00')
  assert.deepEqual(subjects(remainingExamItems(schedule, noon)), ['中国近现代史纲要', '概率论与数理统计', '数学分析Ⅲ'])
  assert.equal(examFinished(schedule.items[0], noon), true)
  assert.equal(examFinished(schedule.items[4], noon), true)
  assert.equal(examFinished(schedule.items[5], noon), false)
  const afterGangyao = at('2027-01-04T11:05:00+08:00')
  assert.deepEqual(subjects(remainingExamItems(schedule, afterGangyao)), ['概率论与数理统计', '数学分析Ⅲ'])
  const afterLast = at('2027-01-08T12:00:00+08:00')
  assert.deepEqual(remainingExamItems(schedule, afterLast), [])
  assert.equal(examFinished({ date: '12月22日', time: '上课时间', isoDate: '2026-12-22' }, at('2026-12-22T23:59:00+08:00')), false)
  assert.equal(examFinished({ date: '12月22日', time: '上课时间', isoDate: '2026-12-22' }, at('2026-12-23T00:00:00+08:00')), true)
  assert.equal(examFinished({ date: '12月31日', time: '09:00-11:00', isoDate: '2026-12-31' }, at('2026-12-31T10:59:00+08:00')), false)
  assert.equal(examFinished({ date: '12月31日', time: '09:00-11:00', isoDate: '2026-12-31' }, at('2026-12-31T11:00:00+08:00')), true)
})

test('通知页默认只显示未考场次，全部考完后不渲染空卡片', () => {
  const noon = at('2026-12-31T12:45:00+08:00')
  const html = studentView(notices, state, 'notices', noon)
  assert.match(html, /exam-board/)
  assert.match(html, /中国近现代史纲要/)
  assert.match(html, /概率论与数理统计/)
  assert.match(html, /数学分析Ⅲ/)
  assert.match(html, /天后/)
  assert.match(html, /剩余 3 场考试/)
  assert.match(html, /下一场考试 · 1月4日 周一/)
  assert.match(html, /<div class="exam-focus" data-phase="[^"]+" data-exam-tone="coral">/)
  assert.match(html, /加入手机日历/)
  assert.match(html, /田师100/)
  assert.doesNotMatch(html, /大学语文随堂考/)
  assert.doesNotMatch(html, /Python语言程序设计/)
  assert.doesNotMatch(html, /大学英语（三）/)
  assert.doesNotMatch(html, /习近平新时代中国特色社会主义思想概论/)
  assert.doesNotMatch(html, /心理学/)
  assert.doesNotMatch(html, /已隐藏|archive=1|已考完/)
  assert.doesNotMatch(html, /全部通知|暂时没有通知|class="empty"/)
  const later = studentView(notices, state, 'notices', at('2027-01-04T11:05:00+08:00'))
  assert.match(later, /概率论与数理统计/)
  assert.match(later, /数学分析Ⅲ/)
  assert.doesNotMatch(later, /中国近现代史纲要/)
  assert.doesNotMatch(studentView(notices, state, 'notices', at('2027-01-08T12:00:00+08:00')), /exam-board/)
})

test('archive=1 显示全部场次，已考科目置灰并标记已考', () => {
  const html = studentView(notices, { ...state, archive: true }, 'notices', at('2026-12-31T12:45:00+08:00'))
  for (const item of schedule.items) assert.match(html, new RegExp(item.subject.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')))
  assert.match(html, /is-done/)
  assert.match(html, />已考</)
  assert.equal(examItemsForView(schedule, { archive: true, now: at('2026-12-31T12:45:00+08:00') }).length, 8)
  assert.doesNotMatch(html, /已隐藏|archive=1/)
})

test('考试周历只覆盖含考试的完整自然周，短名可放进日期格', () => {
  const noon = at('2026-12-31T12:45:00+08:00')
  const remain = remainingExamItems(schedule, noon)
  const weeks = examWeeks(remain, noon)
  assert.equal(mondayOf('2027-01-04'), '2027-01-04')
  assert.deepEqual(weeks, [['2027-01-04', '2027-01-05', '2027-01-06', '2027-01-07', '2027-01-08', '2027-01-09', '2027-01-10']])
  const archiveWeeks = examWeeks(schedule.items, noon)
  assert.equal(archiveWeeks.length, 3)
  assert.equal(archiveWeeks[0][0], '2026-12-21')
  assert.equal(archiveWeeks[2][6], '2027-01-10')
  assert.equal(examShortName('中国近现代史纲要'), '纲要')
  assert.equal(examShortName('概率论与数理统计'), '概率论')
  assert.equal(examShortName('数学分析Ⅲ'), '数分Ⅲ')
  assert.equal(examTone('中国近现代史纲要'), 'coral')
  assert.equal(examTone('概率论与数理统计'), 'blue')
  assert.equal(examTone('数学分析Ⅲ'), 'indigo')
  const html = studentView(notices, state, 'notices', noon)
  assert.match(html, /exam-cal-grid/)
  assert.match(html, /纲要/)
  assert.match(html, /概率论/)
  assert.match(html, /数分Ⅲ/)
  assert.match(html, /data-action="exam-day" data-value="2027-01-04" data-exam-tone="coral"/)
  assert.match(html, /data-exam-tone="blue"/)
  assert.match(html, /data-exam-tone="indigo"/)
})

test('ics 仅包含未考场次，写入北京时间对应的 UTC 起止和提前一天提醒', () => {
  const noon = at('2026-12-31T12:45:00+08:00')
  const ics = examIcs(remainingExamItems(schedule, noon), noon)
  assert.match(ics, /BEGIN:VCALENDAR/)
  assert.equal((ics.match(/BEGIN:VEVENT/g) || []).length, 3)
  assert.match(ics, /SUMMARY:中国近现代史纲要/)
  assert.match(ics, /LOCATION:田师100/)
  assert.match(ics, /DTSTART:20270104T010000Z/)
  assert.match(ics, /DTEND:20270104T030000Z/)
  assert.match(ics, /TRIGGER:-P1D/)
  assert.doesNotMatch(ics, /心理学|Python语言程序设计|大学语文/)
  const html = studentView(notices, state, 'notices', noon)
  assert.doesNotMatch(html, /\sstyle=/)
})
