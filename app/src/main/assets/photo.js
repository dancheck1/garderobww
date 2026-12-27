// Flood only similar colours connected to the border. Preserve the original preview.
export async function readPhoto(file) {
  if (!file?.type.startsWith('image/') || file.size > 32 * 1024 * 1024) throw Error('Выберите фото до 32 МБ')
  const im = await createImageBitmap(file)
  const canvas = document.createElement('canvas'),
    ctx = canvas.getContext('2d', { willReadFrequently: true })
  const ratio = Math.min(1, 1000 / Math.max(im.width, im.height))
  const w = (canvas.width = Math.max(1, Math.round(im.width * ratio))),
    h = (canvas.height = Math.max(1, Math.round(im.height * ratio)))
  ctx.fillStyle = '#fff'
  ctx.fillRect(0, 0, w, h)
  ctx.drawImage(im, 0, 0, w, h)
  im.close()
  const photo = canvas.toDataURL('image/jpeg', 0.84)
  const pixels = ctx.getImageData(0, 0, w, h),
    p = pixels.data
  const q = new Int32Array(w * h),
    bg = [p[0], p[1], p[2]]
  let count = 0
  function visit(k) {
    const j = k * 4
    if (!p[j + 3] || Math.hypot(p[j] - bg[0], p[j + 1] - bg[1], p[j + 2] - bg[2]) > 54) return
    p[j + 3] = 0
    q[count++] = k
  }
  for (let x = 0; x < w; x++) {
    visit(x)
    visit(w * (h - 1) + x)
  }
  for (let y = 0; y < h; y++) {
    visit(w * y)
    visit(w * y + w - 1)
  }
  for (let i = 0; i < count; i++) {
    let k = q[i]
    if (k % w) visit(k - 1)
    if (k % w !== w - 1) visit(k + 1)
    if (k >= w) visit(k - w)
    if (k < w * (h - 1)) visit(k + w)
  }
  let cut = ''
  if (count > w * h * 0.1 && count < w * h * 0.96) {
    ctx.putImageData(pixels, 0, 0)
    const small = document.createElement('canvas')
    let left = w,
      right = 0,
      top = h,
      bottom = 0
    for (let k = 0; k < w * h; k++) {
      if (!p[k * 4 + 3]) continue
      const x = k % w,
        y = Math.floor(k / w)
      left = Math.min(left, x)
      right = Math.max(right, x)
      top = Math.min(top, y)
      bottom = Math.max(bottom, y)
    }
    const width = right - left + 1,
      height = bottom - top + 1
    const scale = Math.min(1, 560 / Math.max(width, height))
    small.width = Math.max(1, Math.round(width * scale))
    small.height = Math.max(1, Math.round(height * scale))
    small.getContext('2d').drawImage(canvas, left, top, width, height, 0, 0, small.width, small.height)
    cut = small.toDataURL('image/webp', 0.87)
  }
  return { photo, cut, view: cut ? 'cut' : 'photo' }
}
