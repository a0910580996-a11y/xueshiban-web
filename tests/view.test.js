import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { groupHomeworks, formatDate, dueGroup, validateContent } from '../domain.js'
import { shortCourse, courseTone, courseRank, TONE_COUNT } from '../courses.js'
import { homeworkRow, noticeRow, detailView, navCounts, studentView, submissionLink } from '../student-view.js'
import { icon } from '../icons.js'

const now = new Date('2026-10-07T04:00:00Z')
const hw = (id, deadline, extra = {}) => ({ id, title: id, subject: '数学分析三', deadline, targetClasses: ['all'], attachments: [], status: 'published', ...extra })
const baseState = { classId: 'all', query: '', filter: 'all', subject: 'all', sort: 'deadline-asc', format: 'all', limit: 24, done: [], read: [] }

test('作业按截止时间分组：今天、明天、7 天内、更晚、已截止、已完成', () => {
  const items = [hw('later', '2026-10-20'), hw('today', '2026-10-07'), hw('week', '2026-10-12'), hw('tomorrow', '2026-10-08'), hw('expired', '2026-10-01'), hw('done', '2026-10-07')]
  const groups = groupHomeworks(items, { done: ['done'], now })
  assert.deepEqual(groups.map(g => g.key), ['today', 'tomorrow', 'week', 'later', 'expired', 'done'])
  assert.deepEqual(groups.map(g => g.items.map(i => i.id)), [['today'], ['tomorrow'], ['week'], ['later'], ['expired'], ['done']])
  assert.deepEqual(groupHomeworks(items, { done: ['done'], sort: 'deadline-desc', now }).map(g => g.key), ['later', 'week', 'tomorrow', 'today', 'expired', 'done'])
  assert.deepEqual(groupHomeworks([hw('a', '2026-10-09', { subject: '概率论' }), hw('b', '2026-10-09')], { sort: 'subject', now }).map(g => g.key), ['概率论与数理统计', '数学分析三'])
  assert.equal(dueGroup(hw('x', '2026-10-14'), [], now), 'week')
  assert.equal(dueGroup(hw('x', '2026-10-15'), [], now), 'later')
})

test('日期按上海时区显示，跨年才显示年份', () => {
  assert.equal(formatDate('2026-10-12', { weekday: true, now }), '10月12日 周一')
  assert.equal(formatDate('2027-01-03', { now }), '2027年1月3日')
  assert.equal(formatDate('2026-10-06T17:30:00Z', { now }), '10月7日')
  assert.equal(formatDate('not a date', { now }), '')
  assert.equal(formatDate(undefined, { now }), '')
})

test('课程简称与配色稳定，未知课程也有固定配色和排序位置', () => {
  assert.equal(shortCourse('习近平新时代中国特色社会主义思想概论'), '习概')
  assert.equal(shortCourse('毛概'), '毛概')
  assert.equal(shortCourse('python'), 'Python')
  assert.equal(courseTone('数学分析三'), courseTone('数学分析Ⅲ'))
  const tone = courseTone('某门新课')
  assert.ok(tone >= 0 && tone < TONE_COUNT)
  assert.equal(courseTone('某门新课'), tone)
  assert.ok(courseRank('常微分方程') < courseRank('某门新课'))
})

test('作业行显示截止提醒、提交平台与完成状态，内容全部转义', () => {
  const item = hw('<x>', '2026-10-07', { title: '<img src=x onerror=alert(1)>', submissionPlatform: 'chaoxing' })
  const html = homeworkRow(item, { done: [] }, now)
  assert.ok(!html.includes('<img'))
  assert.match(html, /data-due="today"/)
  assert.match(html, /class="due-badge">今天</)
  assert.match(html, /学习通提交/)
  assert.match(html, /aria-pressed="false"/)
  assert.match(homeworkRow(item, { done: ['<x>'] }, now), /is-done[\s\S]*aria-pressed="true"/)
})

test('通知未读标记与详情信息', () => {
  const notice = { id: 'n', title: '考试安排', category: 'exam', description: '第一行\n第二行', targetClasses: ['class_2'], attachments: [], status: 'published', updatedAt: '2026-10-06T02:00:00Z' }
  assert.match(noticeRow(notice, { read: [] }, now), /is-unread/)
  assert.doesNotMatch(noticeRow(notice, { read: ['n'] }, now), /is-unread/)
  const detail = detailView(notice, 'notices', {}, now)
  assert.match(detail, /考试通知/)
  assert.match(detail, /2班/)
  assert.match(detail, /10月6日/)
})

test('详情只为站内文件提供下载，危险链接不渲染', () => {
  const item = { id: 'm', title: '资料', subject: '数学分析三', category: 'review', targetClasses: ['all'], status: 'published', attachments: [{ name: 'a.pdf', url: 'files/a.pdf', size: 10 }, { name: 'b.docx', url: 'https://example.com/b.docx' }, { name: 'c.pdf', url: 'javascript:alert(1)' }] }
  const html = detailView(item, 'materials', {}, now)
  assert.equal((html.match(/download=/g) || []).length, 1)
  assert.ok(!html.includes('javascript:'))
  assert.match(html, /target="_blank" rel="noopener noreferrer"/)
})

test('作业详情包含平台提交入口与可切换的完成按钮', () => {
  const html = detailView(hw('h', '2026-10-08', { submissionPlatform: 'ketangpai' }), 'homeworks', { done: ['h'] }, now)
  assert.ok(html.includes(submissionLink('ketangpai', true)))
  assert.match(html, /data-action="toggle-done" data-id="h" aria-pressed="true"/)
  assert.match(html, /明天截止/)
})

test('导航徽标按班级统计待完成作业与未读通知', () => {
  const data = { homeworks: [hw('a', '2026-10-09'), hw('b', '2026-10-09', { targetClasses: ['class_2'] }), hw('c', '2026-10-01')], notices: [{ id: 'n', title: 'n', category: 'course', targetClasses: ['all'], attachments: [], status: 'published' }], materials: [] }
  assert.deepEqual(navCounts(data, { classId: 'class_1', done: [], read: [] }, now), { homeworks: 1, notices: 1 })
  assert.deepEqual(navCounts(data, { classId: 'all', done: ['a'], read: ['n'] }, now), { homeworks: 1, notices: 0 })
})

test('通知页顶部直接列出期末考试安排，不必点进通知', () => {
  const schedule = {
    title: '期末考试安排',
    note: '按考试时间从早到晚 · 以学校最终通知为准',
    items: [
      { date: '12月22日', weekday: '周二', time: '上课时间', subject: '大学语文随堂考（开卷）', place: '百年纪念大楼219', note: '时长 100 分钟' },
      { date: '12月30日', weekday: '周三', time: '09:00–11:00', subject: '大学英语（三）', place: '田师416' }
    ]
  }
  const notice = { id: 'n', title: '【考试通知】数学2503班期末考试安排', category: 'exam', description: '点进去才看得到的正文', targetClasses: ['all'], attachments: [], status: 'published', updatedAt: '2026-12-09T08:55:06.815Z' }
  const data = { homeworks: [], notices: [notice], materials: [], examSchedule: schedule }
  const html = studentView(data, baseState, 'notices', now)
  const board = html.indexOf('class="exam-board"')
  const row = html.indexOf('class="row notice-row')
  assert.ok(board >= 0 && board < row)
  assert.match(html, /期末考试安排/)
  assert.match(html, /按考试时间从早到晚 · 以学校最终通知为准/)
  assert.match(html, /上课时间/)
  assert.match(html, /百年纪念大楼219/)
  assert.match(html, /时长 100 分钟/)
  const boardHtml = html.slice(board, row)
  assert.match(boardHtml, /上课时间/)
  assert.match(boardHtml, /百年纪念大楼219/)
  assert.doesNotMatch(boardHtml, /10:00/)
  assert.doesNotMatch(boardHtml, /Python/i)
  assert.doesNotMatch(boardHtml, /监考/)
  assert.doesNotMatch(boardHtml, /点进去才看得到的正文/)
  assert.doesNotMatch(studentView(data, baseState, 'homeworks', now), /exam-board/)
  assert.doesNotMatch(studentView(data, baseState, 'materials', now), /exam-board/)
  assert.doesNotMatch(studentView({ ...data, examSchedule: { title: '期末考试安排', items: [] } }, baseState, 'notices', now), /exam-board/)
  const escaped = studentView({ ...data, examSchedule: { title: '<script>', note: '"注意"', items: [{ date: '<b>', weekday: '', time: '', subject: '', place: '' }] } }, baseState, 'notices', now)
  assert.ok(!escaped.includes('<script>') && !escaped.includes('<b>'))
  assert.match(escaped, /&lt;script&gt;/)
  assert.match(escaped, /&lt;b&gt;/)
  assert.match(escaped, /&quot;注意&quot;/)
})

test('已发布期末考试安排按时间排列，大学语文不写未确认钟点', () => {
  const before = JSON.parse(readFileSync(new URL('../content.json', import.meta.url), 'utf8'))
  const data = validateContent(before)
  const items = data.examSchedule.items
  assert.equal(data.examSchedule.title, '期末考试安排')
  assert.equal(data.examSchedule.note, '按考试时间从早到晚 · 以学校最终通知为准')
  assert.deepEqual(items.map(item => [item.date, item.isoDate, item.weekday, item.time, item.subject, item.place, item.note || '']), [
    ['12月22日', '2026-12-22', '周二', '上课时间', '大学语文随堂考（开卷）', '百年纪念大楼219', '时长 100 分钟'],
    ['12月29日', '2026-12-29', '周二', '14:30–16:00', 'Python语言程序设计', '锡科315', '江北校区'],
    ['12月30日', '2026-12-30', '周三', '09:00–11:00', '大学英语（三）', '田师416', ''],
    ['12月30日', '2026-12-30', '周三', '14:30–16:30', '习近平新时代中国特色社会主义思想概论', '田师416', ''],
    ['12月31日', '2026-12-31', '周四', '09:00–11:00', '心理学', '田师415', ''],
    ['1月4日', '2027-01-04', '周一', '09:00–11:00', '中国近现代史纲要', '田师100', ''],
    ['1月6日', '2027-01-06', '周三', '09:00–11:00', '概率论与数理统计', '田师416', ''],
    ['1月8日', '2027-01-08', '周五', '09:00–11:00', '数学分析Ⅲ', '田师601', '']
  ])
  const scheduleText = JSON.stringify(data.examSchedule)
  assert.equal(items.filter(item => /python/i.test(item.subject)).length, 1)
  assert.equal(scheduleText.includes('10:00'), false)
  assert.equal(scheduleText.includes('监考'), false)
  const preserved = ['homeworks', 'notices', 'materials']
  assert.deepEqual(preserved.map(key => data[key]), preserved.map(key => before[key]))
  assert.equal(data.notices.some(item => item.id === 'a7711344-5138-4d07-a211-b170bcfbb59d'), false)
  assert.equal(data.materials.filter(item => item.title.includes('作业题目汇编')).length, 4)
})

test('概率统计视频作业已发布，习概四份里只有练习题标往年', () => {
  const data = validateContent(JSON.parse(readFileSync(new URL('../content.json', import.meta.url), 'utf8')))
  assert.equal(data.updatedAt, '2026-12-24T03:09:18.766659Z')
  assert.equal(data.homeworks.length, 5)
  assert.equal(data.homeworks.every(item => item.archived === true), true)
  assert.equal(data.materials.length, 61)
  assert.equal(data.materials.filter(item => item.archived).length, 39)
  assert.equal(data.materials.filter(item => !item.archived).length, 22)
  const titles = ['第六章习题', '模拟课堂教学视频作业', 'P234 第 1 题 (1)(3)', 'P234 第 5 题', '2026概率统计_视频作业']
  assert.deepEqual(data.homeworks.map(item => item.title), titles)
  const video = data.homeworks.at(-1)
  assert.equal(video.id, 'c818f778-c2bd-486e-a7a4-e5252dde2184')
  assert.equal(video.subject, '概率论与数理统计')
  assert.equal(video.deadline, '2026-12-26')
  assert.equal(video.submissionPlatform, 'chaoxing')
  assert.equal(video.status, 'published')
  assert.equal(video.updatedAt, '2026-12-13T08:31:22.810Z')
  assert.equal(video.description, '学习通视频作业。开始时间 2026-12-01 20:42，截止时间 2026-12-26 21:41。')
  assert.deepEqual(video.targetClasses, ['all'])
  assert.deepEqual(video.attachments, [])
  const xigai = data.materials.filter(item => item.subject === '习近平新时代中国特色社会主义思想概论')
  assert.deepEqual(xigai.map(item => [item.id, item.title, item.period]), [
    ['material-ef95b77ae9138f35', '习近平新时代中国特色社会主义思想概论作业练习题', 'past'],
    ['material-9400b9538560b1f1', '本学期｜习概考试重点', 'current'],
    ['material-98c624ea860cecd0', '本学期｜习概重点题目-参考', 'current'],
    ['material-f83df9c6f39dd8dc', '本学期｜习概背诵', 'current'],
    ['material-313c9fdc15c8f8e2', '习概 1–16 讲知识点及练习题', 'past']
  ])
  for (const item of xigai.slice(1, 4)) assert.match(item.description, /老师指定的复习重点/)
  assert.match(xigai[4].description, /往年/)
  assert.doesNotMatch(xigai[4].description, /20\d{2}/)
  assert.match(xigai[0].description, /往年/)
  assert.doesNotMatch(xigai[0].description, /20\d{2}/)
  assert.equal(data.materials.filter(item => item.period === 'past').length, 2)
  assert.equal(data.materials.filter(item => item.period === 'current').length, 20)
  assert.equal(data.materials.filter(item => /作业题目汇编/.test(item.title)).length, 4)
  assert.equal(data.notices.length, 0)
})

test('页面摘要说明最近的截止时间，模板不输出内联样式（CSP 会拦截）', () => {
  const data = { homeworks: [hw('a', '2026-10-08'), hw('b', '2026-10-20')], notices: [], materials: [] }
  assert.match(studentView(data, baseState, 'homeworks', now), /还有 <strong[^>]*>2<\/strong> 项待完成，最近一项<em data-due="tomorrow">明天<\/em>截止/)
  assert.match(studentView(data, { ...baseState, done: ['a', 'b'] }, 'homeworks', now), /作业都已完成或截止/)
  for (const kind of ['homeworks', 'notices', 'materials']) assert.doesNotMatch(studentView(data, baseState, kind, now), /\sstyle=/)
  assert.doesNotMatch(icon('check'), /style=/)
  assert.equal(icon('not-an-icon'), '')
})
