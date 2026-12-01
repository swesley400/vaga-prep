export const LABELS = {
  pt: { summary: 'RESUMO', experience: 'EXPERIÊNCIA', skills: 'COMPETÊNCIAS', education: 'FORMAÇÃO', languages: 'IDIOMAS', extras: 'CERTIFICAÇÕES E PROJETOS', extrasShort: 'EXTRAS', contact: 'CONTATO' },
  en: { summary: 'SUMMARY', experience: 'EXPERIENCE', skills: 'SKILLS', education: 'EDUCATION', languages: 'LANGUAGES', extras: 'CERTIFICATIONS AND PROJECTS', extrasShort: 'EXTRAS', contact: 'CONTACT' },
  es: { summary: 'RESUMEN', experience: 'EXPERIENCIA', skills: 'COMPETENCIAS', education: 'FORMACIÓN', languages: 'IDIOMAS', extras: 'CERTIFICACIONES Y PROYECTOS', extrasShort: 'EXTRAS', contact: 'CONTACTO' }
}

export const MAX_EXPERIENCES = 4
const str = value => (typeof value === 'string' ? value : value == null ? '' : String(value)).trim()
const list = value => (Array.isArray(value) ? value.map(str).filter(Boolean) : [])
const period = (start, end) => [str(start), str(end)].filter(Boolean).join(' – ')

export function contactItems(profile) {
  return [profile?.email, profile?.phone, profile?.location, ...list(profile?.links)].map(str).filter(Boolean)
}

export function resumeFromProfile(profile) {
  const experiences = (profile?.experiences ?? []).slice(0, MAX_EXPERIENCES).map(item => ({
    title: [str(item.role), str(item.company)].filter(Boolean).join(' · '),
    period: period(item.start, item.end),
    details: list(item.highlights).slice(0, 3).map(line => `• ${line}`).join('\n')
  }))
  return {
    headline: str(profile?.headline),
    summary: str(profile?.summary),
    experiences,
    skills: list(profile?.skills).join(' · '),
    education: (profile?.education ?? []).map(item => [str(item.degree), str(item.institution), period(item.start, item.end)].filter(Boolean).join(' · ')).filter(Boolean).join('\n'),
    languages: (profile?.languages ?? []).map(item => [str(item.language), str(item.level)].filter(Boolean).join(' – ')).filter(Boolean).join(' · '),
    extras: [...list(profile?.certifications), ...(profile?.projects ?? []).map(item => str(item.name))].filter(Boolean).join(' · ')
  }
}

export function buildValues({ profile, resume, language = 'pt', photo = '' }) {
  const contact = contactItems(profile)
  const values = {
    person: { name: str(profile?.name), headline: str(resume?.headline), contact: contact.join(' · '), contactLines: contact.join('\n') },
    photo: typeof photo === 'string' ? photo : '',
    labels: { ...(LABELS[language] ?? LABELS.pt) },
    summary: str(resume?.summary),
    skills: str(resume?.skills),
    skillsList: str(resume?.skills).split(/\s*[·•|]\s*|\n+/).map(str).filter(Boolean).join('\n'),
    education: str(resume?.education),
    languages: str(resume?.languages),
    extras: str(resume?.extras)
  }
  for (let index = 0; index < MAX_EXPERIENCES; index++) {
    const item = resume?.experiences?.[index]
    values[`exp${index + 1}`] = { title: str(item?.title), period: str(item?.period), details: str(item?.details) }
  }
  return values
}

export function getPath(values, path) {
  let current = values
  for (const key of path.split('.')) {
    if (current === null || typeof current !== 'object' || !Object.hasOwn(current, key)) return undefined
    current = current[key]
  }
  return current
}

export function setPath(values, path, value) {
  const keys = path.split('.')
  const copy = structuredClone(values)
  let current = copy
  for (const key of keys.slice(0, -1)) {
    if (current[key] === null || typeof current[key] !== 'object') current[key] = {}
    current = current[key]
  }
  current[keys.at(-1)] = value
  return copy
}

const filled = value => (typeof value === 'string' ? value.trim() !== '' : value !== undefined && value !== null)
const overlapsX = (a, b) => a.x < b.x + b.width && b.x < a.x + a.width

function removeUnit(fields, ids, collapse) {
  const unit = fields.filter(field => ids.includes(field.id))
  if (!unit.length) return fields
  const rest = fields.filter(field => !ids.includes(field.id))
  if (!collapse) return rest
  const box = {
    x: Math.min(...unit.map(field => field.x)),
    width: Math.max(...unit.map(field => field.x + field.width)) - Math.min(...unit.map(field => field.x)),
    top: Math.min(...unit.map(field => field.y)),
    bottom: Math.max(...unit.map(field => field.y + field.height))
  }
  const below = rest.filter(field => overlapsX(field, box) && field.y >= box.bottom - 0.01)
  if (!below.length) return rest
  const shift = Math.min(...below.map(field => field.y)) - box.top
  return rest.map(field => (below.includes(field) ? { ...field, y: Math.round((field.y - shift) * 100) / 100 } : field))
}

export function prepareLayout(template, values, { includePhoto }) {
  const page = template.layout.pages[0]
  let fields = structuredClone(page.fields)
  const removals = template.units.filter(unit => !filled(getPath(values, unit.when))).map(unit => ({ ids: unit.fields, collapse: unit.collapse }))
  if (!includePhoto || !filled(values.photo)) {
    removals.push({ ids: template.photo.fields, collapse: template.photo.collapse })
    fields = fields.map(field => (template.photo.patch[field.id] ? { ...field, ...template.photo.patch[field.id] } : field))
  }
  const top = ids => Math.min(...fields.filter(field => ids.includes(field.id)).map(field => field.y))
  for (const removal of removals.sort((a, b) => top(b.ids) - top(a.ids))) fields = removeUnit(fields, removal.ids, removal.collapse)
  return { ...structuredClone(template.layout), pages: [{ ...structuredClone(page), fields }, ...structuredClone(template.layout.pages.slice(1))] }
}

export function measurementLayout(layout) {
  const textFields = layout.pages.flatMap(page => page.fields).filter(field => field.type === 'text')
  return {
    schemaVersion: 1,
    name: `${layout.name} (medição)`,
    page: { size: layout.page.size, orientation: layout.page.orientation, automaticPageBreaks: true },
    pages: textFields.map(field => ({ id: `m-${field.id}`, background: '#ffffff', fields: [{ ...field, y: 18, overflow: 'auto' }] }))
  }
}

export function measuredHeights(resolved) {
  const heights = new Map()
  for (const page of resolved.pages) for (const item of page.fields) {
    if (!item.lines || !item.lineHeight) continue
    heights.set(item.sourceFieldId, (heights.get(item.sourceFieldId) ?? 0) + item.lines.length * item.lineHeight)
  }
  return heights
}

export function findOverflows(layout, heights) {
  return layout.pages.flatMap(page => page.fields).filter(field => field.type === 'text' && (heights.get(field.id) ?? 0) > field.height + 0.05).map(field => ({ id: field.id, label: field.label, binding: field.binding }))
}

export function tightenLayout(layout, heights, shrinkable = []) {
  const page = layout.pages[0]
  let fields = structuredClone(page.fields)
  for (const id of [...shrinkable].sort((a, b) => (fields.find(f => f.id === a)?.y ?? 0) - (fields.find(f => f.id === b)?.y ?? 0))) {
    const field = fields.find(item => item.id === id)
    const needed = heights.get(id)
    if (!field || needed === undefined) continue
    const height = Math.max(needed + 0.6, 4)
    const delta = field.height - height
    if (delta < 1) continue
    const bottom = field.y + field.height
    fields = fields.map(item => {
      if (item.id === id) return { ...item, height: Math.round(height * 100) / 100 }
      if (overlapsX(item, field) && item.y >= bottom - 0.01) return { ...item, y: Math.round((item.y - delta) * 100) / 100 }
      return item
    })
  }
  return { ...layout, pages: [{ ...page, fields }, ...layout.pages.slice(1)] }
}

export async function composeResume(sdk, template, values, { includePhoto, fillPage }) {
  const prepared = prepareLayout(template, values, { includePhoto })
  const checked = sdk.validateDocumentData(prepared, values)
  if (!checked.valid) throw new Error(checked.errors.map(item => `${item.path}: ${item.message}`).join('\n'))
  const heights = measuredHeights(await sdk.resolveDocument(measurementLayout(prepared), values))
  if (template.fit === 'fixed') {
    const layout = tightenLayout(prepared, heights, template.shrink)
    return { layout, pages: 1, overflows: findOverflows(layout, heights) }
  }
  const resolved = await sdk.resolveDocument(prepared, values)
  if (resolved.pages.length > 1 || fillPage === false) return { layout: prepared, pages: resolved.pages.length, overflows: [] }
  const fits = async layout => {
    const result = await sdk.resolveDocument(layout, values)
    return result.pages.length === 1 && contentBottom(result) <= PAGE_BOTTOM
  }
  let low = 0
  let high = MAX_SPREAD
  if (await fits(spreadLayout(prepared, high))) low = high
  else for (let step = 0; step < 6; step++) {
    const middle = (low + high) / 2
    if (await fits(spreadLayout(prepared, middle))) low = middle
    else high = middle
  }
  return { layout: low > 0.2 ? spreadLayout(prepared, low) : prepared, pages: 1, overflows: [] }
}

const PAGE_BOTTOM = 279
const MAX_SPREAD = 5

function contentBottom(resolved) {
  return Math.max(0, ...resolved.pages[0].fields.filter(item => item.field.type === 'text').map(item => item.field.y + (item.lines && item.lineHeight ? item.lines.length * item.lineHeight : item.field.height)))
}

export function spreadLayout(layout, spacing) {
  const page = layout.pages[0]
  const sectionStarts = page.fields.filter(field => field.binding?.startsWith('labels.') && field.binding !== 'labels.contact').map(field => field.y).sort((a, b) => a - b)
  const first = sectionStarts[0]
  if (first === undefined || spacing <= 0) return layout
  const slotStarts = page.fields.filter(field => /^exp[2-9]\.title$/.test(field.binding ?? '')).map(field => field.y)
  const boundaries = [...sectionStarts.slice(1).map(y => ({ y, weight: 1 })), ...slotStarts.map(y => ({ y, weight: 0.45 }))]
  const texts = page.fields.filter(field => field.type === 'text')
  const anchorY = field => {
    if (field.type === 'text') return field.y
    const center = field.y + (field.type === 'line' ? 0 : field.height / 2)
    const near = texts.filter(text => Math.abs(text.y + text.height / 2 - center) <= 6).sort((a, b) => Math.abs(a.y + a.height / 2 - center) - Math.abs(b.y + b.height / 2 - center))[0]
    return near ? near.y : field.y
  }
  const fields = page.fields.map(field => {
    const anchor = anchorY(field)
    if (anchor < first - 0.01) return field
    const shift = boundaries.filter(boundary => boundary.y <= anchor + 0.01).reduce((total, boundary) => total + boundary.weight * spacing, 0)
    return shift ? { ...field, y: Math.round((field.y + shift) * 100) / 100 } : field
  }).map(field => (field.y + field.height > 297 ? { ...field, y: Math.max(0, 297 - field.height) } : field))
  return { ...layout, pages: [{ ...page, fields }, ...layout.pages.slice(1)] }
}

export function suggestedFileName(name, jobTitle) {
  const slug = value => str(value).normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^\w]+/g, '-').replace(/^-|-$/g, '').toLowerCase()
  return ['curriculo', slug(name), slug(jobTitle)].filter(Boolean).join('-').slice(0, 80) + '.pdf'
}
