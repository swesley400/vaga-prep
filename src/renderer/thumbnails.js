let pdfjs = null
const cache = new Map()
let queue = Promise.resolve()

async function loadPdfjs() {
  if (!pdfjs) {
    pdfjs = await import('./vendor/pdfjs/pdf.min.mjs')
    pdfjs.GlobalWorkerOptions.workerSrc = new URL('./vendor/pdfjs/pdf.worker.min.mjs', import.meta.url).href
  }
  return pdfjs
}

async function rasterize(blob, width) {
  const lib = await loadPdfjs()
  const task = lib.getDocument({ data: new Uint8Array(await blob.arrayBuffer()), isEvalSupported: false })
  try {
    const document = await task.promise
    const page = await document.getPage(1)
    const base = page.getViewport({ scale: 1 })
    const viewport = page.getViewport({ scale: (width * 2) / base.width })
    const canvas = window.document.createElement('canvas')
    canvas.width = Math.round(viewport.width)
    canvas.height = Math.round(viewport.height)
    await page.render({ canvas, canvasContext: canvas.getContext('2d'), viewport }).promise
    return canvas.toDataURL('image/png')
  } finally {
    await task.destroy()
  }
}

export function thumbnail(key, makeBlob, width = 150) {
  if (cache.has(key)) return cache.get(key)
  const job = queue.then(async () => rasterize(await makeBlob(), width))
  queue = job.catch(() => {})
  const result = job.catch(() => '')
  cache.set(key, result)
  return result
}

export function forgetThumbnails(prefix = '') {
  for (const key of [...cache.keys()]) if (key.startsWith(prefix)) cache.delete(key)
}
