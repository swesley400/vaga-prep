import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { buildTemplate, compileTemplate, layoutToSpec } from '../src/main/templates.js'
import { buildValues, composeResume, resumeFromProfile } from '../src/renderer/resume.js'
import { designTemplate } from '../src/main/ai.js'

const sdk = await import('../src/renderer/vendor/forma-pdf/forma-pdf.js')
const template = id => JSON.parse(readFileSync(new URL(`../src/renderer/layouts/${id}.json`, import.meta.url), 'utf8'))
const profile = {
  name: 'Bruno Fictício', headline: 'Analista de Dados', email: 'bruno@example.com', phone: '', location: 'Recife, PE', links: [], summary: 'Analista com 4 anos de experiência em SQL e Python.',
  experiences: [{ role: 'Analista de Dados', company: 'Empresa Exemplo', location: '', start: '2021', end: 'atual', highlights: ['Automatizou relatórios semanais em Python.'], technologies: [] }],
  education: [{ degree: 'Estatística', institution: 'Universidade Exemplo', start: '2016', end: '2020', notes: '' }], skills: ['SQL', 'Python'], languages: [], certifications: [], projects: [], other: []
}
const values = buildValues({ profile, resume: resumeFromProfile(profile), photo: '' })

test('modelo escrito no formato da IA vira layout válido do Forma PDF', async () => {
  const spec = layoutToSpec(template('classico'))
  const result = await buildTemplate(spec, 'ia-teste', { sdk, composeResume, values })
  assert.deepEqual(result.problems, [])
  assert.equal(result.pages, 1)
  sdk.parseLayout(result.template.layout)
  assert.ok(result.template.units.some(unit => unit.when === 'exp2.title'))
  assert.ok(result.template.photo.patch.name)
})

test('modelo com corpo em duas colunas é recusado por causa da leitura por ATS', async () => {
  const spec = layoutToSpec(template('lateral'))
  const result = await buildTemplate(spec, 'ia-lateral', { sdk, composeResume, values })
  assert.ok(result.problems.some(problem => problem.includes('uma coluna')))
})

test('campos ausentes e valores fora da página são tratados', () => {
  const { template: compiled, problems } = compileTemplate({ name: 'X', description: '', fields: [
    { kind: 'text', id: 'Nome Grande', label: 'Nome', x: 300, y: -5, width: 500, height: 10, binding: 'person.name', text: '', fontSize: 200, color: 'azul', bold: true, align: 'left', thickness: 0 },
    { kind: 'image', id: 'logo', label: 'Logo', x: 10, y: 10, width: 30, height: 30, binding: '', text: '', fontSize: 0, color: '#000000', bold: false, align: 'left', thickness: 0 }
  ] }, 'ia-x')
  const field = compiled.layout.pages[0].fields[0]
  assert.equal(compiled.layout.pages[0].fields.length, 1)
  assert.equal(field.id, 'nome-grande')
  assert.ok(field.x + field.width <= 210)
  assert.equal(field.style.fontSize, 80)
  assert.match(field.style.color, /^#[0-9a-f]{6}$/i)
  assert.ok(problems.some(problem => problem.includes('summary')))
})

test('pedido de modelo vai com o exemplo e o esquema estrito', async () => {
  let body
  const fetch = async (url, init) => {
    body = JSON.parse(init.body)
    return new Response(JSON.stringify({ id: 'r', object: 'response', status: 'completed', model: 'gpt-5', output: [{ type: 'message', role: 'assistant', content: [{ type: 'output_text', text: JSON.stringify(layoutToSpec(template('classico'))), annotations: [] }] }] }), { status: 200, headers: { 'content-type': 'application/json' } })
  }
  const result = await designTemplate({ provider: 'openai', apiKey: 'k', model: 'gpt-5', request: 'minimalista verde', examples: ['faixa', 'executivo'].map(id => layoutToSpec(template(id))), fetch })
  assert.match(body.input, /minimalista verde/)
  assert.match(body.input, /<exemplo numero="2" nome="Executivo">/)
  assert.match(body.instructions, /"block"/)
  assert.match(body.instructions, /210 x 297 mm/)
  assert.equal(body.text.format.strict, true)
  assert.equal(result.data.fields.length > 10, true)
})

test('modelos de referência com faixa e réguas passam na validação e removem decoração de seção vazia', async () => {
  for (const id of ['faixa', 'executivo']) {
    const spec = layoutToSpec(template(id))
    const result = await buildTemplate(spec, `copia-${id}`, { sdk, composeResume, values })
    assert.deepEqual(result.problems, [], id)
    assert.equal(result.pages, 1)
  }
  const executivo = template('executivo')
  const composed = await composeResume(sdk, executivo, { ...values, languages: '', extras: '' }, { includePhoto: false })
  const ids = composed.layout.pages[0].fields.map(field => field.id)
  assert.ok(!ids.includes('languages-rule'))
  assert.ok(!ids.includes('extras-rule'))
  assert.ok(ids.includes('skills-rule'))
})

test('bloco alto no corpo e texto sem contraste são recusados', async () => {
  const spec = layoutToSpec(template('faixa'))
  spec.fields.push({ kind: 'block', id: 'coluna', label: 'Coluna', x: 0, y: 60, width: 10, height: 200, binding: '', text: '', fontSize: 0, color: '#1e3a5f', bold: false, align: 'left', thickness: 0 })
  spec.fields.find(field => field.id === 'name').color = '#1e3a5f'
  const result = await buildTemplate(spec, 'ruim', { sdk, composeResume, values })
  assert.ok(result.problems.some(problem => problem.includes('blocos altos')))
  assert.ok(result.problems.some(problem => problem.includes('contraste')))
})

test('espaço que sobra na página é distribuído entre as seções', async () => {
  const base = template('executivo')
  const loose = await composeResume(sdk, base, values, { includePhoto: false })
  const tight = await composeResume(sdk, base, values, { includePhoto: false, fillPage: false })
  const y = (layout, id) => layout.pages[0].fields.find(field => field.id === id).y
  assert.ok(y(loose.layout, 'education-title') > y(tight.layout, 'education-title'))
  assert.equal(y(loose.layout, 'name'), y(tight.layout, 'name'))
  assert.equal(loose.pages, 1)
})

test('tarja de título anda junto com o título quando a página é espalhada', async () => {
  const { spreadLayout } = await import('../src/renderer/resume.js')
  const layout = { schemaVersion: 1, name: 't', page: { size: 'A4', orientation: 'portrait' }, pages: [{ id: 'p', background: '#ffffff', fields: [
    { id: 'a', type: 'text', label: 'a', x: 18, y: 50, width: 174, height: 5, binding: 'labels.summary', text: '', style: { fontSize: 10, color: '#000000', bold: true, align: 'left' } },
    { id: 'tarja', type: 'image', label: 'tarja', x: 18, y: 98, width: 174, height: 9, source: '' },
    { id: 'b', type: 'text', label: 'b', x: 22, y: 100, width: 170, height: 5, binding: 'labels.skills', text: '', style: { fontSize: 10, color: '#000000', bold: true, align: 'left' } }
  ] }] }
  const spread = spreadLayout(layout, 4)
  const field = id => spread.pages[0].fields.find(item => item.id === id)
  assert.equal(field('b').y - field('tarja').y, 2)
  assert.equal(field('b').y, 104)
})

test('modelo premium vira especificação com SVG e volta compilado com arte, foto redonda e duas colunas', async () => {
  const aurora = template('aurora')
  const spec = layoutToSpec(aurora)
  assert.equal(spec.layoutType, 'duas-colunas')
  assert.equal(spec.photoStyle.shape, 'redonda')
  assert.ok(spec.art.every(item => item.svg.startsWith('<svg')))
  const pixel = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=='
  const images = Object.fromEntries(spec.art.map(item => [item.id, pixel]))
  const { template: compiled, problems } = compileTemplate(spec, 'ia-aurora', images)
  assert.deepEqual(problems, [])
  assert.equal(compiled.fit, 'fixed')
  assert.equal(compiled.layout.page.automaticPageBreaks, false)
  assert.equal(compiled.photoStyle.shape, 'circle')
  assert.equal(Object.keys(compiled.art).length, spec.art.length)
  assert.ok(compiled.shrink.includes('summary'))
  const composed = await composeResume(sdk, compiled, values, { includePhoto: false })
  assert.equal(composed.pages, 1)
  const missing = compileTemplate(spec, 'ia-sem-arte', {})
  assert.ok(missing.problems.some(problem => problem.includes('não pôde ser desenhada')))
})
