import { existsSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { autoUnits, photoPatch } from '../src/main/templates.js'
import { artColor, assets as artDefinitions } from './premium-art.mjs'

const artSvg = Object.fromEntries(artDefinitions.map(asset => [asset.name, asset.svg]))
let registry = {}

const assetsFile = fileURLToPath(new URL('./premium-assets.json', import.meta.url))
const assets = existsSync(assetsFile) ? JSON.parse(readFileSync(assetsFile, 'utf8')) : null

const t = (id, label, x, y, width, height, binding, fontSize, color, opts = {}) => ({
  id, type: 'text', label, x, y, width, height, binding, text: '',
  style: { fontSize, color, bold: opts.bold ?? false, align: opts.align ?? 'left' },
  overflow: opts.overflow ?? 'clip'
})
const art = (id, label, name, x, y, width, height) => { registry[id] = name; return { id, type: 'image', label, x, y, width, height, source: assets[name] } }
const photo = (x, y, side) => ({ id: 'photo', type: 'image', label: 'Foto', x, y, width: side, height: side, binding: 'photo', source: '' })
const page = (name, fields, flow, background = '#ffffff') => ({ schemaVersion: 1, name, page: { size: 'A4', orientation: 'portrait', automaticPageBreaks: flow }, pages: [{ id: 'page-1', background, fields }] })

function premium({ id, name, description, fit, fields, shrink = [], photoStyle, photoCollapse = false, background }) {
  const artMeta = Object.fromEntries(fields.filter(field => registry[field.id]).map(field => [field.id, { svg: artSvg[registry[field.id]], color: artColor(registry[field.id]) }]))
  registry = {}
  return { id, name, description, fit, origin: 'builtin', premium: true, photoStyle, art: artMeta, photo: { fields: ['photo'], collapse: photoCollapse, patch: photoCollapse ? {} : photoPatch(fields) }, units: autoUnits(fields), shrink, layout: page(name, fields, fit === 'flow', background) }
}

function aurora() {
  const navy = '#14274a', blue = '#2a5d9c', body = '#3a4658', side = '#d6e3f3'
  const fields = [
    art('sidebar-bg', 'Fundo da coluna lateral', 'aurora-sidebar', 0, 0, 72, 297),
    photo(17, 16, 38)
  ]
  const sideSections = [['contact', 'Contato', 'labels.contact', 'person.contactLines', 26], ['skills', 'Competências', 'labels.skills', 'skillsList', 58], ['languages', 'Idiomas', 'labels.languages', 'languages', 16], ['education', 'Formação', 'labels.education', 'education', 30], ['extras', 'Certificações e projetos', 'labels.extrasShort', 'extras', 26]]
  const main = [t('name', 'Nome', 82, 17, 114, 13, 'person.name', 26, navy, { bold: true }), t('headline', 'Título profissional', 82, 31.5, 114, 6.5, 'person.headline', 11.5, blue)]
  main.push(art('summary-badge', 'Ícone: resumo', 'aurora-user', 82, 44, 7, 7), t('summary-title', 'Título: resumo', 91.5, 45, 104.5, 6, 'labels.summary', 10.5, navy, { bold: true }), t('summary', 'Resumo', 82, 54, 114, 28, 'summary', 9.2, body))
  main.push(art('experience-badge', 'Ícone: experiência', 'aurora-briefcase', 82, 87, 7, 7), t('experience-title', 'Título: experiência', 91.5, 88, 104.5, 6, 'labels.experience', 10.5, navy, { bold: true }))
  ;[1, 2, 3, 4].forEach((n, index) => {
    const y = 98 + index * 46
    main.push(
      t(`exp${n}-title`, `Experiência ${n}: cargo e empresa`, 82, y, 80, 5.5, `exp${n}.title`, 10, navy, { bold: true }),
      t(`exp${n}-period`, `Experiência ${n}: período`, 162, y + 0.4, 34, 5, `exp${n}.period`, 8.4, blue, { align: 'right' }),
      t(`exp${n}-details`, `Experiência ${n}: realizações`, 82, y + 6, 114, 34, `exp${n}.details`, 8.8, body)
    )
  })
  let y = 62
  const sideFields = []
  for (const [key, label, labelBinding, binding, height] of sideSections) {
    sideFields.push(t(`${key}-title`, `Título: ${label.toLowerCase()}`, 12, y, 50, 5.5, labelBinding, 9.6, '#ffffff', { bold: true }), art(`${key}-divider`, `Detalhe: ${label.toLowerCase()}`, 'aurora-divider', 12, y + 6.2, 46, 1.2), t(key, label, 12, y + 9, 50, height, binding, key === 'extras' ? 7.8 : 8.4, side))
    y += 9 + height + 6
  }
  return premium({
    id: 'aurora', name: 'Aurora', fit: 'fixed', photoStyle: { shape: 'circle', ring: '#ffffff', ring2: '#4f8fd6' }, photoCollapse: true,
    description: 'Coluna lateral em degradê azul com foto redonda, ícones nas seções e nome em destaque. Visual de designer, texto real por cima.',
    fields: [...fields, ...main, ...sideFields],
    shrink: ['summary', 'exp1-details', 'exp2-details', 'exp3-details', 'exp4-details', ...sideSections.map(([key]) => key)]
  })
}

function elegance() {
  const deep = '#0b5c55', teal = '#14897d', ink = '#10302c', body = '#33413f'
  const fields = [
    art('header-bg', 'Fundo do cabeçalho', 'elegance-header', 0, 0, 210, 70),
    photo(18, 11, 38),
    t('name', 'Nome', 64, 14, 128, 13, 'person.name', 26, '#ffffff', { bold: true, overflow: 'auto' }),
    t('headline', 'Título profissional', 64, 28.5, 128, 6.5, 'person.headline', 11.5, '#d2f1ec', { overflow: 'auto' }),
    t('contact', 'Contato', 64, 37, 128, 5, 'person.contact', 8.6, '#e6f6f3', { overflow: 'auto' })
  ]
  let y = 76
  const section = (key, label, binding) => {
    fields.push(art(`${key}-pill`, `Detalhe: ${label.toLowerCase()}`, 'elegance-pill', 18, y, 72, 7.4), t(`${key}-title`, `Título: ${label.toLowerCase()}`, 24.5, y + 0.95, 64, 5.5, binding, 9.6, deep, { bold: true, overflow: 'auto' }))
    y += 11
  }
  section('summary', 'Resumo', 'labels.summary')
  fields.push(t('summary', 'Resumo', 18, y, 174, 4, 'summary', 9.6, body, { overflow: 'auto' })); y += 11
  section('experience', 'Experiência', 'labels.experience')
  for (const n of [1, 2, 3, 4]) {
    fields.push(
      t(`exp${n}-title`, `Experiência ${n}: cargo e empresa`, 18, y, 130, 5.5, `exp${n}.title`, 10.5, ink, { bold: true, overflow: 'auto' }),
      t(`exp${n}-period`, `Experiência ${n}: período`, 148, y + 0.3, 44, 5, `exp${n}.period`, 8.8, teal, { align: 'right', overflow: 'auto' }),
      t(`exp${n}-details`, `Experiência ${n}: realizações`, 18, y + 6, 174, 4, `exp${n}.details`, 9.2, body, { overflow: 'auto' })
    )
    y += 15.5
  }
  for (const [key, label, binding] of [['skills', 'Competências', 'labels.skills'], ['education', 'Formação', 'labels.education'], ['languages', 'Idiomas', 'labels.languages'], ['extras', 'Certificações e projetos', 'labels.extras']]) {
    section(key, label, binding)
    fields.push(t(key, label, 18, y, 174, 4, key, 9.4, body, { overflow: 'auto' })); y += 9.5
  }
  return premium({
    id: 'elegance', name: 'Elegance', fit: 'flow', photoStyle: { shape: 'circle', ring: '#ffffff' },
    description: 'Cabeçalho em onda verde-petróleo com foto redonda, títulos de seção em pílula e uma coluna só. Bonito e o mais seguro para ATS.',
    fields
  })
}

function coral() {
  const charcoal = '#2d3142', coralTone = '#d9452f', body = '#474b5c'
  const fields = [
    art('corner-art', 'Arte do canto', 'coral-corner', 90, 0, 120, 82),
    art('side-card', 'Cartão da coluna lateral', 'coral-column', 138, 56, 64, 236),
    photo(158, 13, 36),
    t('name', 'Nome', 18, 17, 128, 14, 'person.name', 27, charcoal, { bold: true }),
    t('headline', 'Título profissional', 18, 32.5, 128, 6.5, 'person.headline', 12, coralTone),
    t('contact', 'Contato', 18, 41, 128, 5, 'person.contact', 8.6, '#5c6070'),
    art('summary-badge', 'Ícone: resumo', 'coral-user', 18, 58, 7, 7), t('summary-title', 'Título: resumo', 27.5, 59, 102.5, 6, 'labels.summary', 10.5, charcoal, { bold: true }), t('summary', 'Resumo', 18, 68, 112, 26, 'summary', 9, body),
    art('experience-badge', 'Ícone: experiência', 'coral-briefcase', 18, 99, 7, 7), t('experience-title', 'Título: experiência', 27.5, 100, 102.5, 6, 'labels.experience', 10.5, charcoal, { bold: true })
  ]
  ;[1, 2, 3, 4].forEach((n, index) => {
    const y = 110 + index * 43
    fields.push(
      t(`exp${n}-title`, `Experiência ${n}: cargo e empresa`, 18, y, 80, 5.5, `exp${n}.title`, 9.8, charcoal, { bold: true }),
      t(`exp${n}-period`, `Experiência ${n}: período`, 98, y + 0.4, 32, 5, `exp${n}.period`, 8.2, coralTone, { align: 'right' }),
      t(`exp${n}-details`, `Experiência ${n}: realizações`, 18, y + 6, 112, 32, `exp${n}.details`, 8.7, body)
    )
  })
  let y = 64
  const sideSections = [['skills', 'Competências', 'labels.skills', 'skillsList', 64], ['education', 'Formação', 'labels.education', 'education', 32], ['languages', 'Idiomas', 'labels.languages', 'languages', 16], ['extras', 'Certificações e projetos', 'labels.extrasShort', 'extras', 34]]
  for (const [key, label, labelBinding, binding, height] of sideSections) {
    fields.push(t(`${key}-title`, `Título: ${label.toLowerCase()}`, 145, y, 50, 5.5, labelBinding, 9.6, coralTone, { bold: true }), art(`${key}-underline`, `Detalhe: ${label.toLowerCase()}`, 'coral-underline', 145, y + 6.2, 14, 1.6), t(key, label, 145, y + 9.5, 50, height, binding, key === 'extras' ? 7.8 : 8.5, body))
    y += 9.5 + height + 6
  }
  return premium({
    id: 'coral', name: 'Coral', fit: 'fixed', photoStyle: { shape: 'circle', ring: '#ffffff', ring2: '#f2a395' },
    description: 'Arte orgânica coral no canto com foto redonda, ícones nas seções e coluna lateral em cartão arredondado.',
    fields,
    shrink: ['summary', 'exp1-details', 'exp2-details', 'exp3-details', 'exp4-details', ...sideSections.map(([key]) => key)]
  })
}

export function premiumTemplates() {
  if (!assets) return []
  return [aurora(), elegance(), coral()]
}
