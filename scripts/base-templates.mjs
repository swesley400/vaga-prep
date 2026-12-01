import { compileTemplate } from '../src/main/templates.js'
import { solidPng } from '../src/main/png.js'

const t = (id, label, x, y, width, height, binding, fontSize, color, opts = {}) => ({
  id, type: 'text', label, x, y, width, height, binding, text: '',
  style: { fontSize, color, bold: opts.bold ?? false, align: opts.align ?? 'left' },
  overflow: opts.overflow ?? 'clip'
})
const line = (id, label, x, y, width, color, thickness = 0.3) => ({ id, type: 'line', label, x, y, width, height: 1, color, thickness })
const block = (id, label, x, y, width, height, color) => ({ id, type: 'image', label, x, y, width, height, source: solidPng(width, height, color) })
const photo = (x, y, side) => ({ id: 'photo', type: 'image', label: 'Foto', x, y, width: side, height: side, binding: 'photo', source: '' })
const layout = (name, fields, background = '#ffffff') => ({ schemaVersion: 1, name, page: { size: 'A4', orientation: 'portrait', automaticPageBreaks: false }, pages: [{ id: 'page-1', background, fields }] })

const SIDE_LABELS = {
  summary: ['Resumo', 'labels.summary', 'summary'],
  contact: ['Contato', 'labels.contact', 'person.contactLines'],
  skills: ['Competências', 'labels.skills', 'skillsList'],
  languages: ['Idiomas', 'labels.languages', 'languages'],
  education: ['Formação', 'labels.education', 'education'],
  extras: ['Certificações e projetos', 'labels.extrasShort', 'extras']
}

function sideColumn({ x, width, start, sections, heading, textColor, fontSize = 8.4, rule }) {
  const fields = []
  const units = []
  const shrink = []
  let y = start
  for (const [key, height] of sections) {
    const [label, labelBinding, valueBinding] = SIDE_LABELS[key]
    const ids = [`${key}-title`, key]
    fields.push(t(`${key}-title`, `Título: ${label.toLowerCase()}`, x, y, width, 5, labelBinding, 9.5, heading, { bold: true }))
    if (rule) { fields.push(line(`${key}-rule`, `Régua: ${label.toLowerCase()}`, x, y + 6, width, rule)); ids.push(`${key}-rule`) }
    fields.push(t(key, label, x, y + (rule ? 8 : 6.5), width, height, valueBinding, key === 'extras' ? fontSize - 0.6 : fontSize, textColor))
    units.push({ when: valueBinding, fields: ids, collapse: true })
    shrink.push(key)
    y += (rule ? 8 : 6.5) + height + 5
  }
  return { fields, units, shrink, end: y }
}

function experience({ x, width, start, pitch, detailsHeight, ink, accent, period = 'right', heading, rule, summary }) {
  const fields = []
  const units = []
  const shrink = []
  let y = start
  if (summary) {
    fields.push(t('summary-title', 'Título: resumo', x, y, width, 5, 'labels.summary', 9.5, heading, { bold: true }))
    const ids = ['summary-title', 'summary']
    if (rule) { fields.push(line('summary-rule', 'Régua: resumo', x, y + 6, width, rule)); ids.push('summary-rule') }
    fields.push(t('summary', 'Resumo', x, y + (rule ? 8 : 6.5), width, summary, 'summary', 9, ink))
    units.push({ when: 'summary', fields: ids, collapse: true })
    shrink.push('summary')
    y += (rule ? 8 : 6.5) + summary + 5
  }
  fields.push(t('experience-title', 'Título: experiência', x, y, width, 5, 'labels.experience', 9.5, heading, { bold: true }))
  if (rule) fields.push(line('experience-rule', 'Régua: experiência', x, y + 6, width, rule))
  y += rule ? 9 : 7
  for (const n of [1, 2, 3, 4]) {
    const top = y + (n - 1) * pitch
    if (period === 'right') {
      fields.push(
        t(`exp${n}-title`, `Experiência ${n}: cargo e empresa`, x, top, width - 34, 5, `exp${n}.title`, 9.8, ink, { bold: true }),
        t(`exp${n}-period`, `Experiência ${n}: período`, x + width - 34, top, 34, 5, `exp${n}.period`, 8.2, accent, { align: 'right' }),
        t(`exp${n}-details`, `Experiência ${n}: realizações`, x, top + 5.5, width, detailsHeight, `exp${n}.details`, 8.6, ink)
      )
    } else {
      fields.push(
        t(`exp${n}-title`, `Experiência ${n}: cargo e empresa`, x, top, width, 5, `exp${n}.title`, 9.8, ink, { bold: true }),
        t(`exp${n}-period`, `Experiência ${n}: período`, x, top + 5.2, width, 4.5, `exp${n}.period`, 8.2, accent),
        t(`exp${n}-details`, `Experiência ${n}: realizações`, x, top + 10, width, detailsHeight, `exp${n}.details`, 8.6, ink)
      )
    }
    units.push({ when: `exp${n}.title`, fields: [`exp${n}-title`, `exp${n}-period`, `exp${n}-details`], collapse: true })
    shrink.push(`exp${n}-details`)
  }
  return { fields, units, shrink }
}

const fixed = (id, name, description, fields, units, shrink, photoMeta, background) => ({
  id, name, description, fit: 'fixed', origin: 'builtin', photo: photoMeta, units, shrink,
  layout: layout(name, fields, background)
})

export function duasColunas() {
  const ink = '#1d2530', accent = '#2563a8', heading = '#1d2530', rule = '#1d2530'
  const header = [
    t('name', 'Nome', 18, 15, 174, 12, 'person.name', 22, ink, { bold: true }),
    t('headline', 'Título profissional', 18, 27, 174, 6, 'person.headline', 11, accent),
    t('contact', 'Contato', 18, 34, 174, 5, 'person.contact', 8.5, '#555f6d')
  ]
  const main = experience({ x: 18, width: 112, start: 45, pitch: 51, detailsHeight: 36, ink, accent, period: 'below', heading, rule })
  const side = sideColumn({ x: 138, width: 54, start: 45, heading, textColor: ink, rule, sections: [['summary', 44], ['extras', 28], ['skills', 58], ['education', 24], ['languages', 14]] })
  return fixed('duas-colunas', 'Duas colunas', 'Experiência à esquerda; resumo, conquistas e competências à direita, títulos em caixa alta com régua. No PDF o texto sai na ordem cabeçalho, experiência e coluna da direita.',
    [...header, ...main.fields, ...side.fields], [...main.units, ...side.units], [...main.shrink, ...side.shrink], { fields: [], collapse: false, patch: {} })
}

export function lateralEscura() {
  const ink = '#1d2530', accent = '#2f6fb5', dark = '#1f2d3d'
  const columnX = 140
  const main = experience({ x: 18, width: 114, start: 42, pitch: 50, detailsHeight: 40, ink, accent, heading: '#1f2d3d', rule: '#c9d3df', summary: 28 })
  const side = sideColumn({ x: 148, width: 54, start: 70, heading: '#9cc4f0', textColor: '#e8eef6', sections: [['contact', 26], ['skills', 56], ['languages', 16], ['education', 30], ['extras', 22]] })
  const fields = [
    block('sidebar-bg', 'Fundo da coluna lateral', columnX, 0, 70, 297, dark),
    photo(152, 16, 46),
    t('name', 'Nome', 18, 16, 114, 12, 'person.name', 22, ink, { bold: true }),
    t('headline', 'Título profissional', 18, 29, 114, 6, 'person.headline', 11, accent),
    ...main.fields,
    ...side.fields
  ]
  return fixed('lateral-escura', 'Lateral escura', 'Coluna escura à direita com foto, contato e competências; nome e experiência no lado claro. O texto da coluna escura sai depois da experiência na leitura do PDF.',
    fields, [...main.units, ...side.units], [...main.shrink, ...side.shrink], { fields: ['photo'], collapse: true, patch: {} })
}

export function lateralClara() {
  const ink = '#1f2a2e', accent = '#2e8b6e', light = '#eef4f1'
  const main = experience({ x: 76, width: 120, start: 48, pitch: 48, detailsHeight: 37, ink, accent, heading: '#1f2a2e', rule: '#cfe0d8', summary: 26 })
  const markers = main.fields.filter(field => field.binding?.startsWith('labels.')).map(field => {
    field.x += 5
    field.width -= 5
    return block(`${field.id}-marker`, `Marcador: ${field.label.toLowerCase()}`, 76, field.y + 0.6, 3, 3.8, accent)
  })
  for (const unit of main.units) {
    const marker = markers.find(item => unit.fields.includes(item.id.replace('-marker', '')))
    if (marker) unit.fields.push(marker.id)
  }
  const side = sideColumn({ x: 12, width: 46, start: 62, heading: accent, textColor: ink, sections: [['contact', 26], ['skills', 56], ['languages', 16], ['education', 32], ['extras', 30]] })
  const fields = [
    block('sidebar-bg', 'Fundo da coluna lateral', 0, 0, 66, 297, light),
    ...markers,
    block('headline-band', 'Tarja do título profissional', 76, 30, 120, 9, accent),
    photo(13, 14, 40),
    t('name', 'Nome', 76, 15, 120, 13, 'person.name', 25, ink, { bold: true }),
    t('headline', 'Título profissional', 79, 31.6, 114, 6, 'person.headline', 10.5, '#ffffff', { bold: true }),
    ...main.fields,
    ...side.fields
  ]
  return fixed('lateral-clara', 'Lateral clara com tarja', 'Coluna clara à esquerda com foto e contato, nome grande e título profissional em tarja colorida, marcadores nas seções.',
    fields, [...main.units, ...side.units], [...main.shrink, ...side.shrink], { fields: ['photo'], collapse: true, patch: {} })
}

export function modernoFoto() {
  const ink = '#1c2431', accent = '#7c3aed', soft = '#f4f1fb'
  const main = experience({ x: 18, width: 116, start: 50, pitch: 53, detailsHeight: 38, ink, accent, period: 'below', heading: accent, rule: '#ddd6f3' })
  const side = sideColumn({ x: 146, width: 46, start: 54, heading: accent, textColor: ink, sections: [['summary', 50], ['skills', 52], ['education', 30], ['languages', 16], ['extras', 30]] })
  const fields = [
    block('side-bg', 'Fundo da coluna da direita', 141, 47, 56, 243, soft),
    photo(164, 12, 28),
    t('name', 'Nome', 18, 14, 140, 12.5, 'person.name', 23, ink, { bold: true }),
    t('headline', 'Título profissional', 18, 27, 140, 6, 'person.headline', 11, accent),
    t('contact', 'Contato', 18, 34.5, 140, 5, 'person.contact', 8.5, '#566070'),
    ...main.fields,
    ...side.fields
  ]
  return fixed('moderno-foto', 'Moderno com foto', 'Duas colunas com foto no canto superior direito e coluna lateral suave para resumo e competências.',
    fields, [...main.units, ...side.units], [...main.shrink, ...side.shrink], { fields: ['photo'], collapse: false, patch: { name: { x: 18, width: 174 }, headline: { x: 18, width: 174 }, contact: { x: 18, width: 174 } } })
}

export function centralizadoSpec() {
  const ink = '#222222', muted = '#5a5a5a', rule = '#9a9a9a'
  const text = (id, label, x, y, width, height, binding, fontSize, color, bold = false, align = 'left') => ({ kind: 'text', id, label, x, y, width, height, binding, text: '', fontSize, color, bold, align, thickness: 0 })
  const rl = (id, label, y, thickness = 0.3) => ({ kind: 'line', id, label, x: 18, y, width: 174, height: 1, binding: '', text: '', fontSize: 0, color: rule, bold: false, align: 'left', thickness })
  const fields = [
    text('name', 'Nome', 18, 18, 174, 11, 'person.name', 23, ink, true, 'center'),
    text('headline', 'Título profissional', 18, 30.5, 174, 6, 'person.headline', 11, muted, false, 'center'),
    text('contact', 'Contato', 18, 37.5, 174, 5, 'person.contact', 8.6, muted, false, 'center'),
    rl('rule-top', 'Régua do cabeçalho', 46, 0.5)
  ]
  let y = 53
  const section = (key, label, binding) => { fields.push(text(`${key}-title`, `Título: ${label.toLowerCase()}`, 18, y, 174, 5.5, binding, 10.5, ink, true, 'center'), rl(`${key}-rule`, `Régua: ${label.toLowerCase()}`, y + 6.6)); y += 9 }
  section('summary', 'Resumo', 'labels.summary')
  fields.push(text('summary', 'Resumo', 18, y, 174, 4, 'summary', 9.6, ink)); y += 11
  section('experience', 'Experiência', 'labels.experience')
  for (const n of [1, 2, 3, 4]) {
    fields.push(
      text(`exp${n}-title`, `Experiência ${n}: cargo e empresa`, 18, y, 130, 5, `exp${n}.title`, 10.3, ink, true),
      text(`exp${n}-period`, `Experiência ${n}: período`, 148, y, 44, 5, `exp${n}.period`, 8.8, muted, false, 'right'),
      text(`exp${n}-details`, `Experiência ${n}: realizações`, 18, y + 5.8, 174, 4, `exp${n}.details`, 9.2, ink)
    )
    y += 15
  }
  for (const [key, label, binding] of [['skills', 'Competências', 'labels.skills'], ['education', 'Formação', 'labels.education'], ['languages', 'Idiomas', 'labels.languages'], ['extras', 'Certificações e projetos', 'labels.extras']]) {
    section(key, label, binding)
    fields.push(text(key, label, 18, y, 174, 4, key, 9.4, ink)); y += 9
  }
  return { name: 'Clássico centralizado', description: 'Uma coluna, cabeçalho e títulos de seção centralizados com régua, visual tradicional. O mais seguro para ATS.', pageBackground: '#ffffff', fields }
}

export function centralizado() {
  const { template, problems } = compileTemplate(centralizadoSpec(), 'centralizado')
  if (problems.length) throw new Error(problems.join('; '))
  return { ...template, origin: 'builtin' }
}
