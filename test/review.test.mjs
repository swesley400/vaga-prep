import { test } from 'node:test'
import assert from 'node:assert/strict'
import { applyIssue, containsTerm, issueIsOpen, keywordCoverage } from '../src/renderer/review.js'

const values = { person: { headline: 'Desenvolvedora Full Stack' }, summary: 'Experiencia com NodeJS e React em produçao.', skills: 'React · TypeScript · SQL', exp1: { title: 'Dev · Empresa Exemplo', details: '• Fez APIs REST' } }

test('palavras-chave aceitam variantes, acentos e não casam pedaço de palavra', () => {
  assert.equal(containsTerm(values.summary, 'Experiência'), true)
  assert.equal(containsTerm('JavaScript', 'Java'), false)
  const coverage = keywordCoverage(values, [
    { term: 'Node.js', importance: 'alta', variants: ['NodeJS'] },
    { term: 'Docker', importance: 'alta', variants: [] },
    { term: 'SQL', importance: 'média', variants: [] },
    { term: 'Kanban', importance: 'baixa', variants: [] }
  ])
  assert.deepEqual(coverage.items.map(item => item.present), [true, false, true, false])
  assert.equal(coverage.score, Math.round((5 / 9) * 100))
})

test('aplicar correção troca só o trecho e detecta trecho que mudou', () => {
  const issue = { field: 'summary', original: 'produçao', replacement: 'produção' }
  const result = applyIssue(values, issue)
  assert.equal(result.ok, true)
  assert.equal(result.values.summary, 'Experiencia com NodeJS e React em produção.')
  assert.equal(values.summary.includes('produçao'), true)
  assert.equal(issueIsOpen(result.values, issue), false)
  assert.equal(applyIssue(values, { field: 'summary', original: 'inexistente', replacement: 'x' }).ok, false)
})
