import { aesthetics, colorName, styleTags } from './traits.js'
import { btn, icon } from './controls.js'
import { fabricPalette } from './photo.js'
import { attachPicker } from './picker.js'

export function attachInspector(form, item, items, editing) {
  const picker = attachPicker(form, items, icon)
  const type = form.elements.namedItem('style')
  const color = form.elements.namedItem('color')
  let fixedColor = editing, fixedType = !!type.value
  let suggestedType = ''
  const initialColor = item.color
  const host = form.querySelector('#traits')
  const chips = host.querySelector('.tagList')
  const more = host.querySelector('.showTags')
  const reset = host.querySelector('.autoTags')

  function paintTags() {
    const tags = styleTags({
      ...item, style: type.value || suggestedType, color: color.value,
      name: form.elements.namedItem('name').value,
      material: form.elements.material.value, customType: form.elements.customType.value,
    })
    reset.hidden = item.fashion === undefined
    host.querySelector('small').textContent = item.fashion !== undefined
      ? 'Выбрано вручную'
      : tags.length ? 'Подсказка по типу, цветам и описанию' : 'Можно выбрать несколько'
    const expanded = more.getAttribute('aria-expanded') === 'true'
    more.textContent = expanded ? 'Свернуть' : 'Все стили'
    const shown = expanded ? Object.keys(aesthetics) : tags
    chips.innerHTML = shown.map((key) =>
      '<button type="button" data-tag="' + key + '" aria-pressed="' + tags.includes(key) + '">' +
      (tags.includes(key) ? icon('check', 14) : '') + aesthetics[key] + '</button>'
    ).join('')
    chips.onclick = (event) => {
      const key = event.target.closest('[data-tag]')?.dataset.tag
      if (!key) return
      item.fashion = tags.includes(key) ? tags.filter((t) => t !== key) : tags.concat(key)
      more.setAttribute('aria-expanded', 'true')
      paintTags()
      chips.querySelector('[data-tag="' + key + '"]').focus({ preventScroll: true })
    }
  }

  function paintColors() {
    form.querySelector('#colorName').textContent = colorName(color.value)
    form.querySelector('#sample').innerHTML = (item.tones || []).map((tone) =>
      btn('color:' + tone, '<i style="background:' + tone + '"></i>' + colorName(tone),
        'sampleColor' + (color.value === tone ? ' pick' : ''), 'Взять с фото · ' + colorName(tone))
    ).join('')
  }
  more.onclick = () => {
    more.setAttribute('aria-expanded', String(more.getAttribute('aria-expanded') !== 'true'))
    paintTags()
  }
  reset.onclick = () => {
    delete item.fashion
    paintTags()
  }
  form.addEventListener('input', (e) => {
    if (e.target === type && !e.detail?.automatic) fixedType = true
    if (e.target === color) {
      fixedColor = true
      item.color = color.value
      paintColors()
    }
    if (['style', 'color', 'name', 'material', 'customType'].includes(e.target.name)) paintTags()
  })
  paintColors()
  paintTags()
  return {
    photo(layer, initial = false) {
      item.tones = fabricPalette(layer)
      if (!fixedColor) item.color = color.value = item.tones[0] || initialColor
      if (!initial) {
        suggestedType = ''
        if (!fixedType) type.value = ''
        picker([])
      }
      paintColors()
      paintTags()
    },
    guesses(keys, confident) {
      suggestedType = keys[0] || ''
      picker(keys, !fixedType && confident)
      paintTags()
    },
  }
}
