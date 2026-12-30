import { loadImage } from './storage.js'

export function picture(row, key, className = '') {
  const source = row[key] === true ? 'data-image="' + row.id + key + '"' : 'src="' + row[key] + '"'
  return '<img loading="lazy" alt="" class="' + className + '" ' + source + '>'
}

export function observePictures() {
  const near = new IntersectionObserver((entries) => {
    for (const { target, isIntersecting } of entries) {
      if (!isIntersecting || !target.isConnected) continue
      near.unobserve(target)
      loadImage(target.dataset.image).then(
        (src) => { if (target.isConnected) target.src = src },
        () => { target.alt = 'Фото недоступно' },
      )
    }
  }, { rootMargin: '160px' })
  const visit = (nodes, subscribe) => {
    for (const node of nodes) {
      if (node.nodeType !== Node.ELEMENT_NODE) continue
      if (node.matches('img[data-image]')) subscribe(node)
      node.querySelectorAll('img[data-image]').forEach(subscribe)
    }
  }
  new MutationObserver((changes) => {
    for (const change of changes) {
      visit(change.removedNodes, (img) => near.unobserve(img))
      visit(change.addedNodes, (img) => { if (!img.hasAttribute('src')) near.observe(img) })
    }
  }).observe(document.body, { childList: true, subtree: true })
}
