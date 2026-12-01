const cache = new Map()

async function loadImage(source) {
  const image = new Image()
  image.src = source
  await image.decode()
  return image
}

export async function stylizePhoto(source, style) {
  if (!source || style?.shape !== 'circle') return source
  const key = `${source.length}:${source.slice(-64)}:${JSON.stringify(style)}`
  if (cache.has(key)) return cache.get(key)
  const job = (async () => {
    const image = await loadImage(source)
    const size = 720
    const canvas = document.createElement('canvas')
    canvas.width = size
    canvas.height = size
    const context = canvas.getContext('2d')
    const center = size / 2
    let radius = center
    if (style.ring2) {
      context.beginPath()
      context.arc(center, center, radius, 0, Math.PI * 2)
      context.fillStyle = style.ring2
      context.fill()
      radius -= size * 0.025
    }
    if (style.ring) {
      context.beginPath()
      context.arc(center, center, radius, 0, Math.PI * 2)
      context.fillStyle = style.ring
      context.fill()
      radius -= size * 0.035
    }
    context.save()
    context.beginPath()
    context.arc(center, center, radius, 0, Math.PI * 2)
    context.clip()
    const side = Math.min(image.naturalWidth, image.naturalHeight)
    context.drawImage(image, (image.naturalWidth - side) / 2, (image.naturalHeight - side) / 2, side, side, center - radius, center - radius, radius * 2, radius * 2)
    context.restore()
    return canvas.toDataURL('image/png')
  })()
  cache.set(key, job)
  return job
}

export async function valuesForTemplate(template, values) {
  if (!template?.photoStyle || !values?.photo) return values
  return { ...values, photo: await stylizePhoto(values.photo, template.photoStyle) }
}
