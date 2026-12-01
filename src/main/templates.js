import { luminance, solidPng } from './png.js'
import { TEMPLATE_BINDINGS } from './schemas.js'

const PAGE = { width: 210, height: 297 }
const HEX = /^#[0-9a-f]{6}$/i
const REQUIRED = [['person.name'], ['person.headline'], ['person.contact', 'person.contactLines'], ['summary'], ['skills', 'skillsList'], ['education'], ['languages'], ['extras'],
  ...[1, 2, 3, 4].flatMap(n => [[`exp${n}.title`], [`exp${n}.period`], [`exp${n}.details`]])]
const GROUPS = [
  ['summary', ['summary', 'labels.summary']],
  ['person.contactLines', ['person.contactLines', 'labels.contact']],
  ['skills', ['skills', 'skillsList', 'labels.skills']],
  ['education', ['education', 'labels.education']],
  ['languages', ['languages', 'labels.languages']],
  ['extras', ['extras', 'labels.extras', 'labels.extrasShort']],
  ...[1, 2, 3, 4].map(n => [`exp${n}.title`, [`exp${n}.title`, `exp${n}.period`, `exp${n}.details`]])
]

const round = value => Math.round(value * 100) / 100
const clamp = (value, min, max, fallback) => (Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : fallback)
const overlapsX = (a, b) => a.x < b.x + b.width && b.x < a.x + a.width
const isDecoration = field => field.type === 'line' || (field.type === 'image' && field.binding !== 'photo')

export function photoPatch(fields) {
  const photo = fields.find(field => field.binding === 'photo')
  const patch = {}
  if (!photo) return patch
  for (const field of fields) {
    if (field === photo || field.type !== 'text' || field.y >= photo.y + photo.height || field.y + field.height <= photo.y) continue
    if (field.x >= photo.x + photo.width - 0.01) patch[field.id] = { x: photo.x, width: round(field.width + field.x - photo.x) }
    else if (field.x + field.width <= photo.x + 0.01) patch[field.id] = { x: field.x, width: round(photo.x + photo.width - field.x) }
  }
  return patch
}

export function applyEditedLayout(base, layout, id) {
  const fields = layout.pages[0].fields
  const ids = new Set(fields.map(field => field.id))
  const photo = fields.find(field => field.binding === 'photo')
  const edited = base.origin === 'ai' || base.origin === 'edited'
  return {
    ...base,
    id: edited ? base.id : id,
    name: edited ? base.name : `${base.name} (editado)`,
    origin: edited ? base.origin : 'edited',
    blocks: Object.fromEntries(Object.entries(base.blocks ?? {}).filter(([key]) => ids.has(key))),
    photo: { fields: photo ? [photo.id] : [], collapse: base.photo?.collapse ?? false, patch: base.fit === 'fixed' ? base.photo?.patch ?? {} : photoPatch(fields) },
    units: base.fit === 'flow' ? autoUnits(fields) : base.units.map(unit => ({ ...unit, fields: unit.fields.filter(key => ids.has(key)) })).filter(unit => unit.fields.length),
    shrink: base.shrink?.filter(key => ids.has(key)),
    layout
  }
}

export function pruneTrailingDecorations(fields) {
  const lastText = Math.max(0, ...fields.filter(field => field.type === 'text' && field.binding).map(field => field.y))
  return fields.filter(field => !isDecoration(field) || field.y <= lastText + 0.01)
}

export function autoUnits(fields) {
  const bound = new Set(fields.map(field => field.binding).filter(Boolean))
  const units = GROUPS.map(([when, paths]) => ({
    when: paths.find(path => bound.has(path) && !path.startsWith('labels.')) ?? when,
    fields: fields.filter(field => paths.includes(field.binding)).map(field => field.id),
    collapse: true
  })).filter(unit => unit.fields.length)
  const taken = new Set()
  for (const decoration of fields.filter(isDecoration)) {
    const center = decoration.y + (decoration.type === 'line' ? 0 : decoration.height / 2)
    let best = null
    for (const unit of units) {
      const heading = fields.find(field => unit.fields.includes(field.id) && field.binding?.startsWith('labels.'))
      if (!heading || !overlapsX(decoration, heading) && !overlapsX(decoration, { x: 0, width: PAGE.width })) continue
      if (center < heading.y - 3 || center > heading.y + heading.height + 3) continue
      const distance = Math.abs(center - (heading.y + heading.height / 2))
      if (!best || distance < best.distance) best = { unit, distance }
    }
    if (best && !taken.has(decoration.id)) { best.unit.fields.push(decoration.id); taken.add(decoration.id) }
  }
  return units
}

export function layoutToSpec(template) {
  const blocks = template.blocks ?? {}
  const art = template.art ?? {}
  const style = template.photoStyle
  return {
    name: template.name,
    description: template.description,
    layoutType: template.fit === 'fixed' ? 'duas-colunas' : 'uma-coluna',
    pageBackground: template.layout.pages[0].background,
    photoStyle: { shape: style?.shape === 'circle' ? 'redonda' : 'quadrada', ring: style?.ring ?? '', ring2: style?.ring2 ?? '' },
    art: template.layout.pages[0].fields.filter(field => art[field.id]).map(field => ({ id: field.id, label: field.label, x: field.x, y: field.y, width: field.width, height: field.height, color: art[field.id].color, svg: art[field.id].svg })),
    fields: template.layout.pages[0].fields.filter(field => field.type !== 'image' || field.binding === 'photo' || blocks[field.id]).map(field => ({
      kind: field.type === 'image' && blocks[field.id] ? 'block' : field.type, id: field.id, label: field.label, x: field.x, y: field.y, width: field.width, height: field.height,
      binding: field.binding ?? '', text: field.type === 'text' ? field.text : '',
      fontSize: field.type === 'text' ? field.style.fontSize : 0,
      color: field.type === 'text' ? field.style.color : field.type === 'line' ? field.color : blocks[field.id] ?? '#000000',
      bold: field.type === 'text' ? field.style.bold : false, align: field.type === 'text' ? field.style.align : 'left', thickness: field.type === 'line' ? field.thickness : 0
    }))
  }
}

export function compileTemplate(spec, id, images = {}) {
  const problems = []
  const ids = new Set()
  const behind = []
  const fields = []
  const blocks = {}
  const art = {}
  const twoColumns = spec.layoutType === 'duas-colunas'
  const uniqueId = (raw, fallback) => {
    let value = String(raw || fallback).toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || fallback
    while (ids.has(value)) value += '-2'
    ids.add(value)
    return value
  }
  for (const [index, raw] of (spec.art ?? []).entries()) {
    const sourceId = String(raw.id ?? '')
    const fieldId = uniqueId(raw.id, `arte-${index + 1}`)
    const x = clamp(raw.x, 0, PAGE.width - 1, 0)
    const y = clamp(raw.y, 0, PAGE.height - 1, 0)
    const width = round(clamp(raw.width, 1, PAGE.width - x, 20))
    const height = round(clamp(raw.height, 0.5, PAGE.height - y, 10))
    const source = images[sourceId] ?? images[fieldId]
    if (!source) { problems.push(`A arte ${sourceId || fieldId} não pôde ser desenhada; confira o SVG.`); continue }
    behind.push({ id: fieldId, type: 'image', label: String(raw.label || 'Arte').slice(0, 120), x: round(x), y: round(y), width, height, source })
    art[fieldId] = { svg: String(raw.svg ?? ''), color: HEX.test(raw.color ?? '') ? raw.color.toLowerCase() : '#ffffff' }
  }
  for (const raw of spec.fields ?? []) {
    const kind = raw.kind
    const binding = Object.hasOwn(TEMPLATE_BINDINGS, raw.binding) ? raw.binding : ''
    if (kind === 'image' && binding !== 'photo') continue
    const fieldId = uniqueId(raw.id, `${kind}-${fields.length + 1}`)
    const x = clamp(raw.x, 0, PAGE.width - 1, 18)
    const y = clamp(raw.y, 0, PAGE.height - 1, 18)
    const width = round(clamp(raw.width, 1, PAGE.width - x, PAGE.width - x - 18))
    const base = { id: fieldId, label: String(raw.label || fieldId).slice(0, 120), x: round(x), y: round(y), width }
    const color = HEX.test(raw.color ?? '') ? raw.color.toLowerCase() : '#1f2933'
    if (kind === 'line') {
      fields.push({ ...base, type: 'line', height: 1, color, thickness: round(clamp(raw.thickness, 0.2, 5, 0.3)) })
    } else if (kind === 'block') {
      const height = round(clamp(raw.height, 0.5, PAGE.height - y, 4))
      behind.push({ ...base, type: 'image', height, source: solidPng(width, height, color) })
      blocks[fieldId] = color
    } else if (kind === 'image') {
      const side = round(clamp(Math.min(raw.width, raw.height), 10, 60, 30))
      fields.push({ ...base, type: 'image', width: Math.min(side, round(PAGE.width - x)), height: Math.min(side, round(PAGE.height - y)), binding: 'photo', source: '' })
    } else if (kind === 'text') {
      const height = round(clamp(raw.height, 1, PAGE.height - y, 5))
      fields.push({ ...base, type: 'text', height, ...(binding ? { binding } : {}), text: String(raw.text ?? ''), style: { fontSize: round(clamp(raw.fontSize, 6, 80, 9)), color, bold: Boolean(raw.bold), align: ['left', 'center', 'right'].includes(raw.align) ? raw.align : 'left' }, overflow: twoColumns ? 'clip' : 'auto' })
    }
  }
  const all = twoColumns ? [...behind, ...fields] : pruneTrailingDecorations([...behind, ...fields])
  const bound = new Set(all.map(field => field.binding).filter(Boolean))
  for (const options of REQUIRED) if (!options.some(path => bound.has(path))) problems.push(`Falta um campo com binding ${options.join(' ou ')}.`)
  const firstSection = Math.min(...all.filter(field => (field.binding?.startsWith('labels.') && field.binding !== 'labels.contact') || field.binding === 'summary').map(field => field.y), PAGE.height)
  if (!twoColumns) for (const block of behind) if (block.height > 14 && block.y + block.height > firstSection + 0.5) problems.push(`O bloco ${block.id} tem ${block.height} mm de altura e entra no corpo; blocos altos só podem ficar no cabeçalho (acima de y=${round(firstSection)}). No corpo use blocos de até 14 mm, junto dos títulos de seção.`)
  const photo = all.find(field => field.binding === 'photo')
  const patch = photoPatch(all)
  const background = HEX.test(spec.pageBackground ?? '') && luminance(spec.pageBackground) > 0.85 ? spec.pageBackground.toLowerCase() : '#ffffff'
  const template = {
    id,
    name: String(spec.name || 'Modelo criado pela IA').slice(0, 60),
    description: String(spec.description || 'Criado pela IA a partir do formato do Forma PDF.').slice(0, 220),
    fit: twoColumns ? 'fixed' : 'flow',
    origin: 'ai',
    blocks,
    art,
    photoStyle: spec.photoStyle?.shape === 'redonda' ? { shape: 'circle', ring: HEX.test(spec.photoStyle.ring ?? '') ? spec.photoStyle.ring : '', ring2: HEX.test(spec.photoStyle.ring2 ?? '') ? spec.photoStyle.ring2 : '' } : null,
    photo: { fields: photo ? [photo.id] : [], collapse: false, patch },
    units: autoUnits(all),
    ...(twoColumns ? { shrink: all.filter(field => field.type === 'text' && field.binding && !field.binding.startsWith('person.') && !field.binding.startsWith('labels.') && !/.(title|period)$/.test(field.binding)).map(field => field.id) } : {}),
    layout: { schemaVersion: 1, name: String(spec.name || 'Modelo criado pela IA').slice(0, 120), page: { size: 'A4', orientation: 'portrait', automaticPageBreaks: !twoColumns }, pages: [{ id: 'page-1', background, fields: all }] }
  }
  return { template, problems }
}

export function readingOrderProblems(template) {
  const body = template.layout.pages[0].fields.filter(field => field.type === 'text' && field.binding && !field.binding.startsWith('person.') && !field.binding.endsWith('.period') && !field.binding.startsWith('labels.'))
  const problems = []
  for (const a of body) for (const b of body) {
    if (a === b || a.id > b.id) continue
    const sameBand = a.y < b.y + b.height && b.y < a.y + a.height
    if (sameBand) problems.push(`Os campos ${a.id} e ${b.id} estão lado a lado no corpo; o corpo precisa ser uma coluna só.`)
  }
  return problems
}

export function contrastProblems(template) {
  const fields = template.layout.pages[0].fields
  const blocks = template.blocks ?? {}
  const problems = []
  for (const text of fields.filter(field => field.type === 'text')) {
    const tone = field => blocks[field.id] ?? template.art?.[field.id]?.color
    const under = fields.filter(field => tone(field) && overlapsX(field, text) && field.y <= text.y + 0.5 && field.y + field.height >= text.y + Math.min(text.height, 4) && field.x <= text.x + 0.5 && field.x + field.width >= text.x + Math.min(text.width, 10))
    const backdrop = under.length ? tone(under.at(-1)) : template.layout.pages[0].background
    const [light, dark] = [luminance(text.style.color), luminance(backdrop)].sort((a, b) => b - a)
    if ((light + 0.05) / (dark + 0.05) < 3) problems.push(`O texto ${text.id} (${text.style.color}) tem pouco contraste com o fundo ${backdrop}.`)
  }
  return problems
}

export async function buildTemplate(spec, id, { sdk, composeResume, values }) {
  const { template, problems } = compileTemplate(spec, id)
  problems.push(...readingOrderProblems(template), ...contrastProblems(template))
  let pages = 0
  if (!problems.length) {
    try {
      const composed = await composeResume(sdk, template, values, { includePhoto: true })
      pages = composed.pages
      if (pages > 1) problems.push(`Com os dados reais o modelo ocupou ${pages} páginas; ele precisa caber em uma. Reduza espaçamentos, alturas e tamanhos de fonte.`)
    } catch (error) {
      problems.push(error instanceof Error ? error.message : String(error))
    }
  }
  return { template, problems, pages }
}
