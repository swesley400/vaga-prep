import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { letterDate, letterValues, letterWordCount } from '../src/renderer/letter.js'
import { writeLetter } from '../src/main/ai-letter.js'

const sdk = await import('../src/renderer/vendor/forma-pdf/forma-pdf.js')
const profile = { name: 'Ana Fictícia Souza', headline: 'Desenvolvedora Full Stack', email: 'ana@example.com', phone: '(11) 90000-0000', location: 'São Paulo, SP', links: [] }
const letter = {
  date: letterDate('pt', new Date(2026, 10, 27), 'São Paulo'),
  recipient: 'Equipe de Recrutamento · Empresa Exemplo',
  greeting: 'Olá, equipe da Empresa Exemplo,',
  body: Array.from({ length: 4 }, (_, index) => `Parágrafo fictício ${index + 1}. ` + 'Texto de exemplo para testar o fluxo da carta em várias linhas. '.repeat(4)).join('\n\n'),
  closing: 'Atenciosamente,'
}

test('valores da carta preenchem todos os vínculos e cabem em uma página', async () => {
  mkdirSync(new URL('../out/', import.meta.url), { recursive: true })
  const values = letterValues({ profile, letter })
  assert.equal(values.letter.signature, 'Ana Fictícia Souza')
  assert.match(values.letter.date, /^São Paulo, 27 de novembro de 2026$/)
  assert.ok(letterWordCount(letter.body) > 100)
  for (const id of JSON.parse(readFileSync(new URL('../src/renderer/letters/index.json', import.meta.url), 'utf8'))) {
    const template = JSON.parse(readFileSync(new URL(`../src/renderer/letters/${id}.json`, import.meta.url), 'utf8'))
    const checked = sdk.validateDocumentData(template.layout, values)
    assert.equal(checked.valid, true, JSON.stringify(checked.errors))
    const resolved = await sdk.resolveDocument(template.layout, values)
    assert.equal(resolved.pages.length, 1, id)
    const blob = await sdk.generatePDF(template.layout, values)
    writeFileSync(new URL(`../out/carta-${id}.pdf`, import.meta.url), Buffer.from(await blob.arrayBuffer()))
  }
})

test('pedido de carta leva tom, análise e carta atual para revisão', async () => {
  let body
  const fetch = async (url, init) => {
    body = JSON.parse(init.body)
    return new Response(JSON.stringify({ id: 'r', object: 'response', status: 'completed', model: 'gpt-5', output: [{ type: 'message', role: 'assistant', content: [{ type: 'output_text', text: JSON.stringify({ ...letter, note: 'ok' }), annotations: [] }] }] }), { status: 200, headers: { 'content-type': 'application/json' } })
  }
  const result = await writeLetter({ provider: 'openai', apiKey: 'k', model: 'gpt-5', tone: 'direto', request: 'mais curta', current: letter, analysis: { jobTitle: 'Dev', fit: { verdict: 'ok', strengths: [], gaps: [] } }, profile, sourceText: '', jobDescription: 'Vaga fictícia', company: 'Empresa Exemplo', fetch })
  assert.match(body.input, /frases curtas/)
  assert.match(body.input, /<carta_atual>/)
  assert.match(body.input, /mais curta/)
  assert.equal(body.text.format.strict, true)
  assert.equal(result.data.closing, 'Atenciosamente,')
})
