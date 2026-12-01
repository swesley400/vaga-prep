import { cpSync, existsSync, mkdirSync, readdirSync, rmSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const sibling = join(root, '..', 'forma-pdf', 'dist')
const source = resolve(process.env.FORMA_PDF_DIST || (existsSync(join(sibling, 'forma-pdf.js')) ? sibling : join(root, 'sdk', 'forma-pdf')))
const target = join(root, 'src', 'renderer', 'vendor', 'forma-pdf')

const pdfjs = join(root, 'node_modules', 'pdfjs-dist', 'build')
const pdfjsTarget = join(root, 'src', 'renderer', 'vendor', 'pdfjs')
if (existsSync(join(pdfjs, 'pdf.min.mjs'))) {
  rmSync(pdfjsTarget, { recursive: true, force: true })
  mkdirSync(pdfjsTarget, { recursive: true })
  for (const name of ['pdf.min.mjs', 'pdf.worker.min.mjs']) cpSync(join(pdfjs, name), join(pdfjsTarget, name))
}

if (!existsSync(join(source, 'forma-pdf.js'))) {
  console.warn(`SDK do Forma PDF não encontrado em ${source}. Coloque o build licenciado em sdk/forma-pdf ou aponte FORMA_PDF_DIST e rode npm run sync-sdk. Licença: https://formapdf.wvstech.com`)
  process.exit(process.argv.includes('--strict') ? 1 : 0)
}

rmSync(target, { recursive: true, force: true })
mkdirSync(target, { recursive: true })
for (const name of readdirSync(source)) {
  if ((name.endsWith('.js') && name !== 'forma-pdf.global.js') || name.endsWith('.css')) cpSync(join(source, name), join(target, name))
}
console.log(`SDK do Forma PDF copiado de ${source}`)
