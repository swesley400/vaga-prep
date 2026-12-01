import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join, sep } from 'node:path'

const fontsDir = join(dirname(createRequire(import.meta.url).resolve('pdfjs-dist/package.json')), 'standard_fonts').split(sep).join('/') + '/'

const MAX_PAGES = 10

export async function extractPdfText(path) {
  const { getDocument } = await import('pdfjs-dist/legacy/build/pdf.mjs')
  const data = new Uint8Array(readFileSync(path))
  const task = getDocument({ data, isEvalSupported: false, disableFontFace: true, useSystemFonts: false, standardFontDataUrl: fontsDir })
  try {
    const pdf = await task.promise
    const pages = []
    for (let number = 1; number <= Math.min(pdf.numPages, MAX_PAGES); number++) {
      const page = await pdf.getPage(number)
      const content = await page.getTextContent()
      let text = ''
      for (const item of content.items) {
        if (!('str' in item)) continue
        text += item.str
        text += item.hasEOL ? '\n' : ''
      }
      pages.push(text.replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim())
    }
    const text = pages.join('\n\n').trim()
    if (text.length < 80) throw new Error('Quase nenhum texto foi encontrado no PDF. Se ele for uma imagem escaneada, exporte uma versão com texto selecionável.')
    return { text, pages: pdf.numPages }
  } finally {
    await task.destroy()
  }
}
