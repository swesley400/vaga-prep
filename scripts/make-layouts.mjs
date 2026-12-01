import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { compileTemplate } from '../src/main/templates.js'
import { executivoSpec, faixaSpec } from './reference-specs.mjs'
import { centralizado, duasColunas, lateralClara, lateralEscura, modernoFoto } from './base-templates.mjs'
import { premiumTemplates } from './premium-templates.mjs'

import { solidPng as solidPngMm } from '../src/main/png.js'
const solidPng = (width, height, [r, g, b]) => solidPngMm(width, height, '#' + [r, g, b].map(value => value.toString(16).padStart(2, '0')).join(''))

const out = process.argv[2] ?? fileURLToPath(new URL('../src/renderer/layouts/', import.meta.url))
const ink = '#1f2933', muted = '#5b6675', accent = '#1f4e79'

const t = (id, label, x, y, width, height, binding, text, fontSize, opts = {}) => ({
  id, type: 'text', label, x, y, width, height, ...(binding ? { binding } : {}), text,
  style: { fontSize, color: opts.color ?? ink, bold: opts.bold ?? false, align: opts.align ?? 'left' },
  ...(opts.overflow ? { overflow: opts.overflow } : {})
})
const heading = (id, label, x, y, width, binding, text, overflow) => t(id, label, x, y, width, 5, binding, text, 9.5, { color: accent, bold: true, overflow })

function classic() {
  const fields = [
    { id: 'photo', type: 'image', label: 'Foto', x: 18, y: 16, width: 26, height: 26, binding: 'photo', source: '' },
    t('name', 'Nome', 50, 17, 142, 10, 'person.name', '', 20, { bold: true }),
    t('headline', 'Título profissional', 50, 28, 142, 6, 'person.headline', '', 11, { color: accent }),
    t('contact', 'Contato', 50, 35, 142, 5, 'person.contact', '', 8.5, { color: muted }),
    { id: 'rule', type: 'line', label: 'Separador', x: 18, y: 45, width: 174, height: 1, color: '#c9d3df', thickness: 0.3 },
    heading('summary-title', 'Título: resumo', 18, 50, 174, 'labels.summary', 'RESUMO'),
    t('summary', 'Resumo', 18, 56, 174, 5, 'summary', '', 9),
    heading('experience-title', 'Título: experiência', 18, 65, 174, 'labels.experience', 'EXPERIÊNCIA')
  ]
  const units = [{ when: 'summary', fields: ['summary-title', 'summary'], collapse: true }]
  ;[71, 84, 97, 110].forEach((y, index) => {
    const n = index + 1
    fields.push(
      t(`exp${n}-title`, `Experiência ${n}: cargo e empresa`, 18, y, 136, 5, `exp${n}.title`, '', 10, { bold: true }),
      t(`exp${n}-period`, `Experiência ${n}: período`, 154, y, 38, 5, `exp${n}.period`, '', 8.5, { color: muted, align: 'right' }),
      t(`exp${n}-details`, `Experiência ${n}: realizações`, 18, y + 5.5, 174, 4, `exp${n}.details`, '', 8.8)
    )
    units.push({ when: `exp${n}.title`, fields: [`exp${n}-title`, `exp${n}-period`, `exp${n}-details`], collapse: true })
  })
  ;[['skills', 'Competências', 'COMPETÊNCIAS', 124], ['education', 'Formação', 'FORMAÇÃO', 138], ['languages', 'Idiomas', 'IDIOMAS', 152], ['extras', 'Certificações e projetos', 'CERTIFICAÇÕES E PROJETOS', 166]].forEach(([key, label, title, y]) => {
    fields.push(heading(`${key}-title`, `Título: ${label.toLowerCase()}`, 18, y, 174, `labels.${key}`, title), t(key, label, 18, y + 6, 174, 4, key, '', 9))
    units.push({ when: key, fields: [`${key}-title`, key], collapse: true })
  })
  return {
    id: 'classico',
    name: 'Clássico',
    description: 'Amigável a ATS e IA: uma coluna, leitura de cima para baixo. Os blocos crescem com o texto; se passar de uma página, o app avisa.',
    fit: 'flow',
    photo: { fields: ['photo'], collapse: false, patch: { name: { x: 18, width: 174 }, headline: { x: 18, width: 174 }, contact: { x: 18, width: 174 } } },
    units,
    layout: { schemaVersion: 1, name: 'Currículo clássico', page: { size: 'A4', orientation: 'portrait', automaticPageBreaks: true }, pages: [{ id: 'page-1', background: '#ffffff', fields }] }
  }
}

function sidebar() {
  const c = 'clip'
  const fields = [
    { id: 'sidebar-bg', type: 'image', label: 'Fundo da coluna lateral', x: 0, y: 0, width: 66, height: 297, source: solidPng(66, 297, [0xed, 0xf1, 0xf6]) },
    { id: 'photo', type: 'image', label: 'Foto', x: 13, y: 14, width: 40, height: 40, binding: 'photo', source: '' },
    heading('contact-title', 'Título: contato', 10, 60, 46, 'labels.contact', 'CONTATO', c),
    t('contact', 'Contato (uma informação por linha)', 10, 66, 46, 26, 'person.contactLines', '', 8, { overflow: c }),
    heading('skills-title', 'Título: competências', 10, 96, 46, 'labels.skills', 'COMPETÊNCIAS', c),
    t('skills', 'Competências (uma por linha)', 10, 102, 46, 60, 'skillsList', '', 8, { overflow: c }),
    heading('languages-title', 'Título: idiomas', 10, 166, 46, 'labels.languages', 'IDIOMAS', c),
    t('languages', 'Idiomas', 10, 172, 46, 18, 'languages', '', 8, { overflow: c }),
    heading('education-title', 'Título: formação', 10, 194, 46, 'labels.education', 'FORMAÇÃO', c),
    t('education', 'Formação', 10, 200, 46, 40, 'education', '', 8, { overflow: c }),
    heading('extras-title', 'Título: certificações e projetos', 10, 244, 46, 'labels.extrasShort', 'EXTRAS', c),
    t('extras', 'Certificações e projetos', 10, 250, 46, 36, 'extras', '', 7.5, { overflow: c }),
    t('name', 'Nome', 74, 16, 122, 11, 'person.name', '', 22, { bold: true, overflow: c }),
    t('headline', 'Título profissional', 74, 28, 122, 7, 'person.headline', '', 11, { color: accent, overflow: c }),
    { id: 'rule', type: 'line', label: 'Separador', x: 74, y: 38, width: 122, height: 1, color: '#c9d3df', thickness: 0.3 },
    heading('summary-title', 'Título: resumo', 74, 43, 122, 'labels.summary', 'RESUMO', c),
    t('summary', 'Resumo', 74, 49, 122, 26, 'summary', '', 9, { overflow: c }),
    heading('experience-title', 'Título: experiência', 74, 79, 122, 'labels.experience', 'EXPERIÊNCIA', c)
  ]
  const units = [
    { when: 'summary', fields: ['summary-title', 'summary'], collapse: true },
    { when: 'person.contactLines', fields: ['contact-title', 'contact'], collapse: true },
    { when: 'skillsList', fields: ['skills-title', 'skills'], collapse: true },
    { when: 'languages', fields: ['languages-title', 'languages'], collapse: true },
    { when: 'education', fields: ['education-title', 'education'], collapse: true },
    { when: 'extras', fields: ['extras-title', 'extras'], collapse: true }
  ]
  ;[85, 131, 177, 223].forEach((y, index) => {
    const n = index + 1
    fields.push(
      t(`exp${n}-title`, `Experiência ${n}: cargo e empresa`, 74, y, 88, 5, `exp${n}.title`, '', 9.5, { bold: true, overflow: c }),
      t(`exp${n}-period`, `Experiência ${n}: período`, 162, y, 34, 5, `exp${n}.period`, '', 8, { color: muted, align: 'right', overflow: c }),
      t(`exp${n}-details`, `Experiência ${n}: realizações`, 74, y + 5.5, 122, 36, `exp${n}.details`, '', 8.5, { overflow: c })
    )
    units.push({ when: `exp${n}.title`, fields: [`exp${n}-title`, `exp${n}-period`, `exp${n}-details`], collapse: true })
  })
  return {
    id: 'lateral',
    name: 'Coluna lateral',
    description: 'Duas colunas com foto e contato à esquerda. Visual forte, mas alguns ATS leem as colunas fora de ordem. Página fixa: o app avisa o que não coube.',
    fit: 'fixed',
    photo: { fields: ['photo'], collapse: true, patch: {} },
    shrink: ['contact', 'skills', 'languages', 'education', 'extras', 'summary', 'exp1-details', 'exp2-details', 'exp3-details', 'exp4-details'],
    units,
    layout: { schemaVersion: 1, name: 'Currículo com coluna lateral', page: { size: 'A4', orientation: 'portrait', automaticPageBreaks: false }, pages: [{ id: 'page-1', background: '#ffffff', fields }] }
  }
}

const reference = (spec, id) => { const { template, problems } = compileTemplate(spec, id); if (problems.length) throw new Error(`${id}: ${problems.join('; ')}`); return { ...template, origin: 'builtin' } }
const files = [...premiumTemplates(), classic(), centralizado(), reference(faixaSpec(), 'faixa'), reference(executivoSpec(), 'executivo'), duasColunas(), modernoFoto(), sidebar(), lateralClara(), lateralEscura()]
for (const file of files) writeFileSync(join(out, `${file.id}.json`), JSON.stringify(file, null, 2) + '\n')
writeFileSync(join(out, 'index.json'), JSON.stringify(files.map(file => file.id), null, 2) + '\n')
