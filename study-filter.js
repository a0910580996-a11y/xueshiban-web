import { escapeHtml as e } from './domain.js?v=20270101-11'
import { icon } from './icons.js?v=20270101-11'

// A real, temporarily opened menu. The list is never in the document flow;
// the same disclosure works with tap, mouse and native keyboard activation.
export function filterOption({action,value='',label,count='',selected=false,symbol='',extra=''}) {
  return `<button type="button" class="study-filter-option" data-action="${e(action)}" data-value="${e(value)}" aria-pressed="${selected}" ${extra}>${symbol?icon(symbol):''}<span class="study-filter-option-label">${e(label)}</span>${count!==''?`<small>${e(count)}</small>`:''}${selected?icon('check','filter-check'):'<span class="filter-check-slot"></span>'}</button>`
}
export function filterGroup({label,symbol,current='',body,kind=''}) {
  return `<details class="study-filter-group ${e(kind)}" name="study-filter-group"><summary>${icon(symbol)}<span>${e(label)}</span>${current?`<small>${e(current)}</small>`:''}${icon('chevron-right','filter-chevron')}</summary><div class="study-filter-options" role="group" aria-label="${e(label)}">${body}</div></details>`
}
export function filterSubgroup({label,count='',body,selected=false}) {
  return `<details class="study-filter-subgroup" name="study-filter-subgroup"><summary><span>${e(label)}</span><small>${e(count)}</small>${selected?icon('check'):''}${icon('chevron-right','filter-chevron')}</summary><div class="study-filter-options">${body}</div></details>`
}
export function studyFilter({chips=[],count='',groups,resetAction,shortcuts=''}) {
  return `<section class="study-filter-bar" aria-label="当前练习范围">
    <div class="study-filter-status">${chips.filter(Boolean).map((x,i)=>`<span class="study-filter-chip ${i===0?'study-filter-course':''}" title="${e(x)}">${e(x)}</span>`).join('')}<span class="study-filter-count">${e(count)}</span></div>
    <div class="study-filter-tools">${shortcuts}
      <details class="study-filter" data-study-filter><summary class="study-filter-trigger" aria-label="筛选练习范围">${icon('filter')}<span>筛选</span>${icon('chevron-down','filter-chevron')}</summary>
        <div class="study-filter-popover"><div class="study-filter-head"><strong>筛选范围</strong><small>${e(count)}</small></div><div class="study-filter-scroll">${groups}</div><button type="button" class="study-filter-reset" data-action="${e(resetAction)}">${icon('refresh')}清除全部筛选</button></div>
      </details>
    </div>
  </section>`
}
