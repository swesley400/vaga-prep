const WEIGHTS = { alta: 3, 'média': 2, baixa: 1 }
const FIELDS = ['person.headline', 'summary', 'exp1.title', 'exp1.details', 'exp2.title', 'exp2.details', 'exp3.title', 'exp3.details', 'exp4.title', 'exp4.details', 'skills', 'skillsList', 'education', 'languages', 'extras']

const read = (values, path) => path.split('.').reduce((current, key) => (current && typeof current === 'object' ? current[key] : undefined), values)
const normalize = text => String(text ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
const escape = text => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

export function resumeText(values) {
  return FIELDS.map(path => read(values, path)).filter(value => typeof value === 'string' && value.trim()).join('\n')
}

export function containsTerm(text, term) {
  const needle = normalize(term).trim()
  if (!needle) return false
  const pattern = new RegExp(`(^|[^a-z0-9])${escape(needle)}($|[^a-z0-9])`)
  return pattern.test(normalize(text))
}

export function keywordCoverage(values, keywords = []) {
  const text = resumeText(values)
  const items = keywords.map(keyword => ({ ...keyword, present: [keyword.term, ...(keyword.variants ?? [])].some(term => containsTerm(text, term)) }))
  const total = items.reduce((sum, item) => sum + (WEIGHTS[item.importance] ?? 1), 0)
  const found = items.filter(item => item.present).reduce((sum, item) => sum + (WEIGHTS[item.importance] ?? 1), 0)
  return { items, score: total ? Math.round((found / total) * 100) : null }
}

export function applyIssue(values, issue) {
  const current = read(values, issue.field)
  if (typeof current !== 'string' || !issue.original || !current.includes(issue.original)) return { values, ok: false }
  const copy = structuredClone(values)
  const keys = issue.field.split('.')
  let target = copy
  for (const key of keys.slice(0, -1)) target = target[key]
  target[keys.at(-1)] = current.replace(issue.original, issue.replacement)
  return { values: copy, ok: true }
}

export function issueIsOpen(values, issue) {
  const current = read(values, issue.field)
  return !issue.done && typeof current === 'string' && Boolean(issue.original) && current.includes(issue.original)
}
