// Small formula renderer. Output uses classes only, so the page CSP stays intact.

const SYMBOLS = {
  cdot: '·', times: '×', le: '≤', ge: '≥', ne: '≠', to: '→', infty: '∞',
  pi: 'π', alpha: 'α', beta: 'β', mu: 'μ', sigma: 'σ', lambda: 'λ', chi: 'χ',
  rho: 'ρ', theta: 'θ', Delta: 'Δ', partial: '∂', int: '∫', iint: '∬', iiint: '∭',
  oint: '∮', oiint: '∯', sum: '∑', prod: '∏', lim: 'lim', ln: 'ln', sin: 'sin',
  cos: 'cos', tan: 'tan', exp: 'exp', max: 'max', min: 'min', pm: '±',
  cdots: '⋯', ldots: '…', in: '∈', subset: '⊂', cup: '∪', cap: '∩', empty: '∅',
  sim: '~', approx: '≈', propto: '∝', Omega: 'Ω', Phi: 'Φ', phi: 'φ', varphi: 'φ',
  varnothing: '∅', emptyset: '∅',
  xi: 'ξ', eta: 'η', nabla: '∇', mid: '|', equiv: '≡', leftrightarrow: '↔',
  left: '', right: '', bigl: '', bigr: '', Bigl: '', Bigr: '',
  quad: ' ', qquad: '  ', ',': ' ', ';': ' ', '!': '', ' ': ' ',
  '%': '%', '{': '{', '}': '}', '|': '|'
}

const ACCENTS = { bar: 'math-bar', hat: 'math-hat', tilde: 'math-tilde' }
const FONTS = { mathrm: 'math-upright', mathbf: 'math-bold', text: 'math-upright', mathit: 'math-italic' }

function escapeText(value) {
  return String(value).replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]))
}

function skipSpace(src, i) {
  while (src[i] === ' ') i++
  return i
}

function readGroup(src, i) {
  i = skipSpace(src, i)
  if (src[i] === '{') {
    let depth = 0
    for (let j = i; j < src.length; j++) {
      if (src[j] === '{') depth++
      else if (src[j] === '}') {
        depth--
        if (!depth) return { text: src.slice(i + 1, j), next: j + 1 }
      }
    }
    return { text: src.slice(i + 1), next: src.length }
  }
  if (src[i] === '\\') {
    let j = i + 1
    while (j < src.length && /[A-Za-z]/.test(src[j])) j++
    if (j === i + 1) j++
    return { text: src.slice(i, j), next: j }
  }
  return { text: src[i] || '', next: Math.min(src.length, i + 1) }
}

function renderMath(src) {
  let i = 0
  const parse = stop => {
    let out = ''
    while (i < src.length) {
      const ch = src[i]
      if (stop && ch === stop) { i++; break }
      if (ch === '{') { i++; out += parse('}'); continue }
      if (ch === '^' || ch === '_') {
        const tag = ch === '^' ? 'sup' : 'sub'
        i++
        const group = readGroup(src, i)
        i = group.next
        out += `<${tag} class="math-${tag}">${renderMath(group.text)}</${tag}>`
        continue
      }
      if (ch === '\\') {
        let j = i + 1
        while (j < src.length && /[A-Za-z]/.test(src[j])) j++
        const letter = j > i + 1
        const name = letter ? src.slice(i + 1, j) : (src[i + 1] || '')
        i = letter ? j : Math.min(src.length, i + 2)
        if (['frac', 'dfrac', 'tfrac', 'binom'].includes(name)) {
          const num = readGroup(src, i); i = num.next
          const den = readGroup(src, i); i = den.next
          // Chinese textbook notation: C with the total n below and the chosen k above.
          // Do not reuse math-num: it draws a fraction bar, which is wrong for combinations.
          if (name === 'binom') {
            out += `<span class="math-binom"><span class="math-binom-symbol">C</span><span class="math-binom-indices"><sup class="math-binom-k">${renderMath(den.text)}</sup><sub class="math-binom-n">${renderMath(num.text)}</sub></span></span>`
          } else {
            out += `<span class="math-frac"><span class="math-num">${renderMath(num.text)}</span><span class="math-den">${renderMath(den.text)}</span></span>`
          }
          continue
        }
        if (name === 'sqrt') {
          const group = readGroup(src, i); i = group.next
          out += `<span class="math-sqrt"><span class="math-rad">√</span><span class="math-radicand">${renderMath(group.text)}</span></span>`
          continue
        }
        if (ACCENTS[name] || FONTS[name]) {
          const group = readGroup(src, i); i = group.next
          const cls = ACCENTS[name] || FONTS[name]
          out += `<span class="${cls}">${renderMath(group.text)}</span>`
          continue
        }
        if (name === 'bigl' || name === 'bigr' || name === 'Bigl' || name === 'Bigr' || name === 'left' || name === 'right') {
          if (src[i] === '.') i++
          continue
        }
        out += escapeText(Object.hasOwn(SYMBOLS, name) ? SYMBOLS[name] : name)
        continue
      }
      out += escapeText(ch)
      i++
    }
    return out
  }
  return `<span class="math">${parse('')}</span>`
}

function formatMathText(text) {
  const raw = String(text || '')
  let html = ''
  let last = 0
  for (const match of raw.matchAll(/\$([^$]+)\$/g)) {
    html += escapeText(raw.slice(last, match.index))
    html += renderMath(match[1])
    last = match.index + match[0].length
  }
  return html + escapeText(raw.slice(last))
}

export function formatRich(text) {
  const raw = String(text || '')
  let html = ''
  let last = 0
  for (const match of raw.matchAll(/⟦([^⟦⟧\n]+)⟧|⟪([^⟪⟫\n]+)⟫/g)) {
    html += formatMathText(raw.slice(last, match.index))
    const body = formatMathText(match[1] ?? match[2])
    html += match[1] != null ? `<mark class="quiz-hl">${body}</mark>` : `<span class="quiz-ul">${body}</span>`
    last = match.index + match[0].length
  }
  return html + formatMathText(raw.slice(last))
}
