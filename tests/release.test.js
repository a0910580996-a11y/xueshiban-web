import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync, existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { ICON_NAMES } from '../icons.js'

const root = fileURLToPath(new URL('../', import.meta.url))
const read = name => readFileSync(root + name, 'utf8')
const modules = readdirSync(root).filter(name => name.endsWith('.js') && name !== 'serve.js')

test('所有静态资源使用同一个缓存版本号，避免新旧模块混用', () => {
  const tokens = new Set()
  for (const name of ['index.html', ...modules]) for (const [, token] of read(name).matchAll(/\?v=([\w-]+)/g)) tokens.add(token)
  assert.equal(tokens.size, 1, `发现多个版本号：${[...tokens].join(', ')}。请运行 npm run version:bump`)
  const version = JSON.parse(read('version.json')).version
  const appVersion = read('freshness.js').match(/export const APP_VERSION = '([\w-]+)'/)[1]
  assert.equal(version, [...tokens][0], 'version.json 必须与静态资源版本号一致')
  assert.equal(appVersion, version, 'APP_VERSION 必须与 version.json 一致')
})

test('页面、模块与样式引用的本地文件都存在', () => {
  const refs = [...read('index.html').matchAll(/(?:href|src)="\.\/([^"?#]+)/g)].map(m => m[1])
  for (const name of modules) refs.push(...[...read(name).matchAll(/from '\.\/([^'?]+)/g)].map(m => m[1]))
  refs.push(...[...read('styles.css').matchAll(/url\("\.\/([^"]+)"\)/g)].map(m => m[1]))
  assert.ok(refs.length > 10)
  for (const ref of refs) assert.ok(existsSync(root + ref), `缺少文件：${ref}`)
})

test('深色主题的两处令牌保持一致', () => {
  const css = read('styles.css')
  const tokens = selector => {
    const start = css.indexOf(`${selector} {`)
    assert.notEqual(start, -1, `缺少 ${selector}`)
    return Object.fromEntries([...css.slice(start, css.indexOf('}', start)).matchAll(/(--[\w-]+):\s*([^;]+);/g)].map(m => [m[1], m[2].trim()]))
  }
  const manual = tokens(':root[data-theme="dark"]')
  assert.ok(Object.keys(manual).length > 20)
  assert.deepEqual(tokens(':root:not([data-theme="light"])'), manual)
})

test('入学弹窗只有右上角关闭，入口分别去刷题、资料库和通知', () => {
  const html = read('index.html')
  const app = read('app.js')
  assert.match(html, /id="gate"/)
  assert.match(html, /aria-label="关闭"/)
  assert.match(html, /href="#quiz" data-gate="quiz"/)
  assert.match(html, /href="#quiz" data-nav="quiz"/)
  assert.match(html, /href="#materials"/)
  assert.match(html, /href="#notices"/)
  assert.match(html, /备考资料/)
  assert.match(html, /考试通知/)
  assert.doesNotMatch(html, /先看作业/)
  assert.doesNotMatch(app, /先看作业/)
  assert.match(app, /gateDismissed/)
  assert.doesNotMatch(app, /localStorage\.setItem\('xueshiban:gate/)
  assert.doesNotMatch(html, /<script(?![^>]*\ssrc=)[^>]*>/)
})

test('CSP 不放宽，页面不含内联脚本、内联样式或未定义图标', () => {
  const html = read('index.html')
  const csp = html.match(/Content-Security-Policy" content="([^"]+)"/)[1]
  assert.doesNotMatch(csp, /unsafe-inline/)
  assert.doesNotMatch(csp, /(?<!wasm-)unsafe-eval/)
  assert.match(csp, /script-src 'self' 'wasm-unsafe-eval'/)
  assert.doesNotMatch(html, /<script(?![^>]*\ssrc=)[^>]*>/)
  assert.doesNotMatch(html, /\sstyle=/)
  for (const [, name] of html.matchAll(/data-icon="([\w-]+)"/g)) assert.ok(ICON_NAMES.includes(name), `未定义的图标：${name}`)
})

test('亮色画布使用一眼可见的冰蓝与淡紫雾气，而不是隐形浅灰', () => {
  const css = read('styles.css')
  assert.match(css, /--paper:\s*#ffffff/)
  assert.match(css, /#cfe4ff/)
  assert.match(css, /#dcebff/)
  assert.match(css, /#e6e2ff/)
  assert.match(css, /#daf4f0/)
  assert.match(css, /--card:\s*rgba\(255, 255, 255, 0\.92\)/)
  assert.match(css, /\.exam-focus\[data-exam-tone="coral"\] \{[^}]*--exam:\s*var\(--hue-coral\)/)
  assert.match(css, /\.exam-focus\[data-exam-tone="coral"\] \{[^}]*#fff7f5/)
  assert.match(css, /\.exam-focus\[data-exam-tone="coral"\] \{[^}]*#ffeae5/)
  assert.doesNotMatch(css, /\.exam-focus \{[^}]*#1d4ed8/)
})

test('手机端底栏相对视口固定，顶栏毛玻璃不创建 containing block', () => {
  const html = read('index.html')
  const css = read('styles.css')
  assert.match(html, /<header class="app-header">[\s\S]*<nav class="tabs"/)
  const headerRule = css.match(/\.app-header \{[^}]+\}/)[0]
  const headerGlass = css.match(/\.app-header::before \{[^}]+\}/)[0]
  const tabsRule = css.match(/\.tabs \{[^}]+\}/)[0]
  assert.match(headerRule, /position:\s*sticky/)
  assert.doesNotMatch(headerRule, /backdrop-filter|transform:|filter:|perspective:|will-change:/)
  assert.match(headerGlass, /position:\s*absolute/)
  assert.match(headerGlass, /backdrop-filter:\s*saturate\(1\.45\) blur\(var\(--blur\)\)/)
  assert.match(tabsRule, /position:\s*fixed/)
  assert.match(tabsRule, /bottom:\s*0/)
  assert.match(css, /@media \(min-width: 760px\) \{[\s\S]*?\.tabs \{[\s\S]*?position:\s*relative/)
  assert.doesNotMatch(css, /@media \(min-width: 760px\) \{[\s\S]*?\.tabs \{[\s\S]*?position:\s*fixed/)
})

test('导航与刷题模式激活项是纯白悬浮胶囊，不再使用四色渐变边框', () => {
  const css = read('styles.css')
  const html = read('index.html')
  assert.match(html, /class="slide-pill slide-pill--nav"/)
  assert.match(css, /--float:\s*#ffffff/)
  assert.match(css, /--float-shadow:\s*0 2px 10px rgba\(26, 115, 232, 0\.12\), 0 1px 2px rgba\(15, 23, 42, 0\.06\)/)
  assert.match(css, /\.tab\.is-active \{[^}]*color:\s*var\(--float-ink\)/)
  assert.match(css, /\.quiz-modes \[aria-pressed="true"\] \{[^}]*background:\s*var\(--float\)/)
  assert.doesNotMatch(css, /\.tab\.is-active \{[^}]*--iri/)
  assert.doesNotMatch(css, /\.tab\.is-active \.tab-icon \{[^}]*--iri/)
  assert.doesNotMatch(css, /\.quiz-modes \[aria-pressed="true"\] \{[^}]*--iri/)
  assert.match(css, /\.quiz-subjects \[aria-pressed="true"\]\[data-value="gangyao"\] \{[^}]*#fff6f4/)
  assert.match(css, /\.quiz-subjects \[aria-pressed="true"\]\[data-value="gangyao"\] \{[^}]*#ffe3dd/)
  assert.match(css, /\.seal \{[\s\S]*?#3b82f6[\s\S]*?#06b6d4[\s\S]*?#8b5cf6/)
})

test('画布光雾只做一次入场呼吸，减弱动态时关闭且不用 infinite', () => {
  const css = read('styles.css')
  const html = read('index.html')
  const app = read('app.js')
  assert.match(html, /class="canvas-mist is-breathing"/)
  assert.doesNotMatch(html, /\sstyle=/)
  assert.match(css, /\.canvas-mist\.is-breathing \{[^}]*animation:\s*mist-breathe 1\.1s [^;]* 1 forwards/)
  assert.match(css, /@keyframes mist-breathe \{[\s\S]*?transform:\s*translate3d/)
  assert.match(css, /@keyframes mist-breathe \{[\s\S]*?opacity:/)
  assert.doesNotMatch(css, /\.canvas-mist[^{]*\{[^}]*infinite/)
  assert.doesNotMatch(css, /mist-breathe[^;]*infinite/)
  assert.match(css, /@media \(prefers-reduced-motion: reduce\) \{[\s\S]*?\.canvas-mist[\s\S]*?animation:\s*none/)
  assert.match(app, /pulseCanvasMist/)
  assert.match(app, /prefers-reduced-motion|motionOff/)
})

test('51.LA 统计用同源脚本初始化，CSP 只放行 SDK 与上报主机', () => {
  const html = read('index.html')
  const analytics = read('analytics.js')
  const csp = html.match(/Content-Security-Policy" content="([^"]+)"/)[1]
  assert.match(html, /<script charset="UTF-8" id="LA_COLLECT" src="https:\/\/sdk\.51\.la\/js-sdk-pro\.min\.js"><\/script>\s*<script src="\.\/analytics\.js\?v=[\w-]+"><\/script>/)
  assert.match(csp, /script-src 'self' 'wasm-unsafe-eval' https:\/\/sdk\.51\.la;/)
  assert.match(csp, /connect-src 'self' https:\/\/api\.github\.com https:\/\/collect-v6\.51\.la;/)
  assert.doesNotMatch(csp, /unsafe-inline|(?<!wasm-)unsafe-eval|\*/)
  assert.match(analytics, /LA\.init\(\{\s*id:\s*'3SFGglkgzisRIjg8',\s*ck:\s*'3SFGglkgzisRIjg8',\s*hashMode:\s*true\s*\}\)/)
  assert.doesNotMatch(analytics, /screenRecord\s*:|autoTrack\s*:|accessKey|secretKey/)
  assert.doesNotMatch(html, /LA\.init\(|accessKey|secretKey/)
  assert.doesNotMatch(html, /<script(?![^>]*\ssrc=)[^>]*>/)
})
