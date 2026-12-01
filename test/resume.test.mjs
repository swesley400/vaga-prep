import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { buildValues, composeResume, findOverflows, measuredHeights, measurementLayout, prepareLayout, resumeFromProfile, tightenLayout } from '../src/renderer/resume.js'

const sdk = await import('../src/renderer/vendor/forma-pdf/forma-pdf.js')
const template = id => JSON.parse(readFileSync(new URL(`../src/renderer/layouts/${id}.json`, import.meta.url), 'utf8'))
const photo = 'data:image/png;base64,' + readFileSync(new URL('./fixtures/photo.b64', import.meta.url), 'utf8').trim()

const profile = {
  name: 'Ana Fictícia Souza',
  headline: 'Desenvolvedora Full Stack',
  email: 'ana@example.com',
  phone: '(11) 90000-0000',
  location: 'São Paulo, SP',
  links: ['linkedin.com/in/ana-ficticia'],
  summary: 'Desenvolvedora com 6 anos de experiência em aplicações web com React e Node.js, focada em produto e qualidade.',
  experiences: [
    { role: 'Desenvolvedora Sênior', company: 'Empresa Exemplo', location: 'Remoto', start: '2022', end: 'atual', highlights: ['Liderou a migração do front-end para React 18, reduzindo o tempo de carregamento em 35%.', 'Criou testes automatizados que cobriram 80% dos fluxos críticos.'], technologies: ['React', 'Node.js'] },
    { role: 'Desenvolvedora Pleno', company: 'Loja Fictícia', location: 'São Paulo', start: '2019', end: '2022', highlights: ['Implementou checkout com Stripe.'], technologies: ['TypeScript'] }
  ],
  education: [{ degree: 'Bacharelado em Ciência da Computação', institution: 'Universidade Exemplo', start: '2014', end: '2018', notes: '' }],
  skills: ['React', 'Node.js', 'TypeScript', 'PostgreSQL', 'Testes automatizados'],
  languages: [{ language: 'Inglês', level: 'avançado' }],
  certifications: [],
  projects: [],
  other: []
}

test('valores do perfil cobrem todos os vínculos dos dois layouts', () => {
  const values = buildValues({ profile, resume: resumeFromProfile(profile), photo })
  for (const id of ['classico', 'lateral']) {
    const layout = prepareLayout(template(id), values, { includePhoto: true })
    const checked = sdk.validateDocumentData(layout, values)
    assert.equal(checked.valid, true, JSON.stringify(checked.errors))
  }
})

test('blocos vazios saem do layout e o restante sobe', () => {
  const values = buildValues({ profile, resume: resumeFromProfile(profile), photo: '' })
  const layout = prepareLayout(template('classico'), values, { includePhoto: false })
  const ids = layout.pages[0].fields.map(field => field.id)
  assert.ok(!ids.includes('exp3-title'))
  assert.ok(!ids.includes('extras'))
  assert.ok(!ids.includes('photo'))
  const original = template('classico').layout.pages[0].fields.find(field => field.id === 'skills-title')
  const moved = layout.pages[0].fields.find(field => field.id === 'skills-title')
  assert.ok(moved.y < original.y)
  assert.equal(layout.pages[0].fields.find(field => field.id === 'name').x, 18)
  assert.equal(template('classico').layout.pages[0].fields.find(field => field.id === 'name').x, 50)
})

test('coluna lateral sobe apenas a própria coluna quando falta a foto', () => {
  const values = buildValues({ profile, resume: resumeFromProfile(profile), photo: '' })
  const layout = prepareLayout(template('lateral'), values, { includePhoto: false })
  const fields = Object.fromEntries(layout.pages[0].fields.map(field => [field.id, field]))
  assert.ok(fields['contact-title'].y < 60)
  assert.equal(fields.name.y, 16)
  assert.equal(fields['sidebar-bg'].y, 0)
})

test('texto longo demais é detectado na página fixa', async () => {
  const resume = resumeFromProfile(profile)
  resume.summary = 'Texto fictício muito longo. '.repeat(60)
  const values = buildValues({ profile, resume, photo })
  const layout = prepareLayout(template('lateral'), values, { includePhoto: true })
  const resolved = await sdk.resolveDocument(measurementLayout(layout), values)
  const overflows = findOverflows(layout, measuredHeights(resolved))
  assert.deepEqual(overflows.map(item => item.id), ['summary'])
})

test('página fixa encolhe blocos curtos e sobe o restante da coluna', async () => {
  const values = buildValues({ profile, resume: resumeFromProfile(profile), photo })
  const base = template('lateral')
  const layout = prepareLayout(base, values, { includePhoto: true })
  const heights = measuredHeights(await sdk.resolveDocument(measurementLayout(layout), values))
  const tight = tightenLayout(layout, heights, base.shrink)
  const find = (doc, id) => doc.pages[0].fields.find(field => field.id === id)
  assert.ok(find(tight, 'exp2-title').y < find(layout, 'exp2-title').y)
  assert.ok(find(tight, 'skills-title').y < find(layout, 'skills-title').y)
  assert.equal(find(tight, 'exp2-title').y - find(tight, 'exp2-period').y, 0)
  assert.equal(findOverflows(tight, heights).length, 0)
})

test('gera PDF dos dois layouts', async () => {
  mkdirSync(new URL('../out/', import.meta.url), { recursive: true })
  const values = buildValues({ profile, resume: resumeFromProfile(profile), photo })
  for (const id of ['classico', 'lateral']) {
    const composed = await composeResume(sdk, template(id), values, { includePhoto: true })
    assert.equal(composed.pages, 1)
    assert.equal(composed.overflows.length, 0)
    const blob = await sdk.generatePDF(composed.layout, values)
    const bytes = Buffer.from(await blob.arrayBuffer())
    assert.equal(bytes.subarray(0, 4).toString(), '%PDF')
    writeFileSync(new URL(`../out/teste-${id}.pdf`, import.meta.url), bytes)
  }
})
