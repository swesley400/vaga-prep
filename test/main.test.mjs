import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { AIError, structureProfile } from '../src/main/ai.js'
import { extractPdfText } from '../src/main/pdf-text.js'
import { analysisSchema, profileSchema } from '../src/main/schemas.js'

test('sem chave a IA não é chamada', async () => {
  await assert.rejects(structureProfile({ apiKey: '', model: 'claude-sonnet-5-5', resumeText: 'Currículo fictício' }), AIError)
})

test('esquemas fecham todos os objetos para saída estruturada', () => {
  const walk = schema => {
    if (schema.type === 'object') {
      assert.equal(schema.additionalProperties, false)
      assert.deepEqual(schema.required, Object.keys(schema.properties))
      Object.values(schema.properties).forEach(walk)
    }
    if (schema.type === 'array') walk(schema.items)
  }
  walk(profileSchema)
  walk(analysisSchema)
})

test('extrai texto de um PDF gerado pelo app', { skip: !existsSync(new URL('../out/teste-classico.pdf', import.meta.url)) }, async () => {
  const { text } = await extractPdfText(fileURLToPath(new URL('../out/teste-classico.pdf', import.meta.url)))
  assert.match(text, /Ana Fictícia Souza/)
  assert.match(text, /EXPERIÊNCIA/)
})

const jsonResponse = body => new Response(JSON.stringify(body), { status: 200, headers: { 'content-type': 'application/json' } })

test('OpenAI recebe esquema estrito e devolve o perfil', async () => {
  let sent
  const fetch = async (url, init) => {
    sent = { url: String(url), body: JSON.parse(init.body) }
    return jsonResponse({ id: 'resp_teste', object: 'response', status: 'completed', model: 'gpt-5', output: [{ type: 'message', role: 'assistant', content: [{ type: 'output_text', text: JSON.stringify({ name: 'Ana Fictícia' }), annotations: [] }] }], usage: { input_tokens: 10, output_tokens: 5 } })
  }
  const result = await structureProfile({ provider: 'openai', apiKey: 'chave-de-teste', model: 'gpt-5', resumeText: 'Currículo fictício', fetch })
  assert.match(sent.url, /\/responses$/)
  assert.equal(sent.body.model, 'gpt-5')
  assert.equal(sent.body.store, false)
  assert.equal(sent.body.text.format.type, 'json_schema')
  assert.equal(sent.body.text.format.strict, true)
  assert.equal(result.data.name, 'Ana Fictícia')
})

test('OpenAI com chave inválida mostra erro claro', async () => {
  const fetch = async () => new Response(JSON.stringify({ error: { message: 'Incorrect API key', type: 'invalid_request_error' } }), { status: 401, headers: { 'content-type': 'application/json' } })
  await assert.rejects(structureProfile({ provider: 'openai', apiKey: 'chave-errada', model: 'gpt-5', resumeText: 'x', fetch }), /Chave da OpenAI inválida/)
})

test('OpenAI recusando ou cortando vira erro', async () => {
  const refusal = async () => jsonResponse({ id: 'r', object: 'response', status: 'completed', model: 'gpt-5', output: [{ type: 'message', role: 'assistant', content: [{ type: 'refusal', refusal: 'não' }] }] })
  await assert.rejects(structureProfile({ provider: 'openai', apiKey: 'k', model: 'gpt-5', resumeText: 'x', fetch: refusal }), /recusou/)
  const cut = async () => jsonResponse({ id: 'r', object: 'response', status: 'incomplete', incomplete_details: { reason: 'max_output_tokens' }, model: 'gpt-5', output: [] })
  await assert.rejects(structureProfile({ provider: 'openai', apiKey: 'k', model: 'gpt-5', resumeText: 'x', fetch: cut }), /cortada/)
})

test('análise da vaga envia o currículo atual junto com a vaga', async () => {
  const { analyzeJob } = await import('../src/main/ai.js')
  let body
  const fetch = async (url, init) => {
    body = JSON.parse(init.body)
    return jsonResponse({ id: 'r', object: 'response', status: 'completed', model: 'gpt-5', output: [{ type: 'message', role: 'assistant', content: [{ type: 'output_text', text: '{"ok":true}', annotations: [] }] }] })
  }
  await analyzeJob({ provider: 'openai', apiKey: 'k', model: 'gpt-5', profile: { name: 'Ana Fictícia' }, sourceText: 'TEXTO DO PDF FICTÍCIO', jobDescription: 'Vaga fictícia de front-end', company: 'Empresa Exemplo', fetch })
  assert.match(body.input, /<curriculo_atual>\nTEXTO DO PDF FICTÍCIO/)
  assert.match(body.instructions, /refazê-lo sob medida/)
  assert.ok(body.text.format.schema.properties.currentResume)
})

test('teste do currículo envia o currículo em edição e pede sugestões acionáveis', async () => {
  const { retestResume } = await import('../src/main/ai.js')
  let body
  const fetch = async (url, init) => {
    body = JSON.parse(init.body)
    return jsonResponse({ id: 'r', object: 'response', status: 'completed', model: 'gpt-5', output: [{ type: 'message', role: 'assistant', content: [{ type: 'output_text', text: '{"score":80,"verdict":"ok","suggestions":[]}', annotations: [] }] }] })
  }
  const result = await retestResume({ provider: 'openai', apiKey: 'k', model: 'gpt-5', profile: {}, sourceText: 'PDF FICTÍCIO', values: { person: { name: 'Ana', headline: 'Dev' }, summary: 'RESUMO EM EDIÇÃO', exp1: { title: 'Dev · Empresa Exemplo', period: '2022', details: '• fez' } }, jobDescription: 'Vaga fictícia', company: '', fetch })
  assert.match(body.input, /RESUMO EM EDIÇÃO/)
  assert.match(body.input, /"exp1.title": "Dev · Empresa Exemplo"/)
  assert.deepEqual(body.text.format.schema.properties.suggestions.items.properties.action.enum, ['apply', 'ask', 'info'])
  assert.equal(result.data.score, 80)
})

test('preencher campos manda as respostas do candidato e os campos pedidos', async () => {
  const { fillFields } = await import('../src/main/ai.js')
  let body
  const fetch = async (url, init) => {
    body = JSON.parse(init.body)
    return jsonResponse({ id: 'r', object: 'response', status: 'completed', model: 'gpt-5', output: [{ type: 'message', role: 'assistant', content: [{ type: 'output_text', text: '{"items":[{"field":"languages","action":"apply","newValue":"Inglês – intermediário","question":""}]}', annotations: [] }] }] })
  }
  const result = await fillFields({ provider: 'openai', apiKey: 'k', model: 'gpt-5', profile: {}, sourceText: '', values: { languages: '' }, fields: ['languages'], answers: { languages: 'ingles intermediario' }, jobDescription: 'Vaga fictícia', company: '', fetch })
  assert.match(body.input, /<campos_pedidos>languages<\/campos_pedidos>/)
  assert.match(body.input, /languages: ingles intermediario/)
  assert.match(body.instructions, /nunca invente nada/)
  assert.equal(result.data.items[0].newValue, 'Inglês – intermediário')
})

test('revisão e assistente mandam o currículo em edição e usam esquema estrito', async () => {
  const { proofreadResume, assistantTurn } = await import('../src/main/ai-review.js')
  const bodies = []
  const fetch = async (url, init) => {
    bodies.push(JSON.parse(init.body))
    const text = bodies.length === 1 ? '{"keywords":[],"issues":[]}' : '{"reply":"ok","edits":[]}'
    return jsonResponse({ id: 'r', object: 'response', status: 'completed', model: 'gpt-5', output: [{ type: 'message', role: 'assistant', content: [{ type: 'output_text', text, annotations: [] }] }] })
  }
  const values = { summary: 'RESUMO FICTÍCIO', exp1: { details: '• fez algo' } }
  await proofreadResume({ provider: 'openai', apiKey: 'k', model: 'gpt-5', values, jobDescription: 'Vaga fictícia', fetch })
  await assistantTurn({ provider: 'openai', apiKey: 'k', model: 'gpt-5', values, history: [{ role: 'user', text: 'oi' }], message: 'encurte o resumo', profile: {}, sourceText: '', jobDescription: '', fetch })
  assert.match(bodies[0].input, /RESUMO FICTÍCIO/)
  assert.equal(bodies[0].text.format.strict, true)
  assert.match(bodies[1].input, /Pedido do candidato: encurte o resumo/)
  assert.match(bodies[1].input, /CANDIDATO: oi/)
})
