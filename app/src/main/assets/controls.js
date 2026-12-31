import { icons } from './icons.js'

export const esc = (x) =>
  String(x ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;')
export const icon = (k, w = 22) =>
  `<svg width="${w}" height="${w}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[k]}</svg>`
export const btn = (a, html, cls = '', label = '') =>
  `<button type="button" class="${cls}" data-a="${a}" ${label ? 'aria-label="' + esc(label) + '"' : ''}>${html}</button>`
export const round = (a, k, title, cls = '') => btn(a, icon(k), 'round ' + cls, title)
export const action = (a, k, t, cls = 'primary') => btn(a, icon(k, 19) + t, cls)
export const input = (label, k, value = '', extra = '') =>
  `<label>${label}<input name="${k}" value="${esc(value)}" maxlength="160" ${extra}></label>`
export const select = (label, k, options, v) =>
  `<label>${label}<select name="${k}">${Object.entries(options)
    .map(([key, t]) => `<option value="${key}" ${v === key ? 'selected' : ''}>${t}</option>`)
    .join('')}</select></label>`
export const opts = (xs) => Object.fromEntries(xs.map((s) => [s, s]))
export const seg = (a, labels, v) =>
  `<div class="seg">${labels.map((t, k) => btn(a + ':' + k, t, k === v ? 'on' : '')).join('')}</div>`
export const empty = (title, desc, button = '') =>
  `<div class="empty">${icon('hanger', 42)}<h3>${title}</h3><p>${desc}</p>${button}</div>`
