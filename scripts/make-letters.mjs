import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { solidPng } from '../src/main/png.js'

const out = process.argv[2] ?? fileURLToPath(new URL('../src/renderer/letters/', import.meta.url))
mkdirSync(out, { recursive: true })

const t = (id, label, x, y, width, height, binding, fontSize, color, bold = false, align = 'left') => ({ id, type: 'text', label, x, y, width, height, binding, text: '', style: { fontSize, color, bold, align }, overflow: 'auto' })
const line = (id, label, x, y, width, color, thickness) => ({ id, type: 'line', label, x, y, width, height: 1, color, thickness })
const block = (id, label, x, y, width, height, color) => ({ id, type: 'image', label, x, y, width, height, source: solidPng(width, height, color) })

function body(start, ink, accent) {
  return [
    t('date', 'Data', 18, start, 174, 5, 'letter.date', 9.5, '#5b6675', false, 'right'),
    t('recipient', 'Destinatário', 18, start + 9, 174, 5, 'letter.recipient', 10.5, accent, true),
    t('greeting', 'Saudação', 18, start + 21, 174, 5, 'letter.greeting', 10.5, ink),
    t('body', 'Corpo da carta', 18, start + 30, 174, 5, 'letter.body', 10.5, ink),
    t('closing', 'Despedida', 18, start + 41, 174, 5, 'letter.closing', 10.5, ink),
    t('signature', 'Assinatura', 18, start + 48, 174, 6, 'letter.signature', 11, ink, true),
    t('signature-contact', 'Contato da assinatura', 18, start + 55, 174, 5, 'person.contact', 8.5, '#5b6675')
  ]
}

const page = (fields, background = '#ffffff') => ({ schemaVersion: 1, name: 'Carta de apresentação', page: { size: 'A4', orientation: 'portrait', automaticPageBreaks: true }, pages: [{ id: 'page-1', background, fields }] })

const letters = [
  {
    id: 'classica',
    name: 'Clássica',
    description: 'Combina com o currículo Clássico: cabeçalho limpo com nome, título e contato, régua fina.',
    layout: page([
      t('name', 'Nome', 18, 20, 174, 10, 'person.name', 20, '#1f2933', true),
      t('headline', 'Título profissional', 18, 31, 174, 6, 'person.headline', 11, '#1f4e79'),
      t('contact', 'Contato', 18, 38, 174, 5, 'person.contact', 8.5, '#5b6675'),
      line('rule', 'Separador', 18, 47, 174, '#c9d3df', 0.3),
      ...body(56, '#1f2933', '#1f4e79')
    ])
  },
  {
    id: 'faixa',
    name: 'Faixa superior',
    description: 'Combina com o currículo Faixa superior: faixa de cor no topo com o nome em branco.',
    layout: page([
      block('faixa', 'Faixa do cabeçalho', 0, 0, 210, 42, '#1e3a5f'),
      t('name', 'Nome', 18, 11, 174, 10, 'person.name', 22, '#ffffff', true),
      t('headline', 'Título profissional', 18, 23, 174, 6, 'person.headline', 11.5, '#bcd4ee'),
      t('contact', 'Contato', 18, 31, 174, 5, 'person.contact', 8.5, '#e6eef7'),
      ...body(54, '#2b3440', '#1e3a5f')
    ])
  },
  {
    id: 'executivo',
    name: 'Executivo',
    description: 'Combina com o currículo Executivo: cabeçalho centralizado e filete duplo dourado.',
    layout: page([
      t('name', 'Nome', 18, 18, 174, 11, 'person.name', 24, '#1f1f1f', true, 'center'),
      t('headline', 'Título profissional', 18, 31, 174, 6, 'person.headline', 11.5, '#8a6a2f', false, 'center'),
      t('contact', 'Contato', 18, 38.5, 174, 5, 'person.contact', 8.6, '#555555', false, 'center'),
      line('rule-top', 'Filete grosso', 18, 47, 174, '#8a6a2f', 0.9),
      line('rule-bottom', 'Filete fino', 18, 48.6, 174, '#8a6a2f', 0.3),
      ...body(58, '#2a2a2a', '#8a6a2f')
    ], '#fdfcf9')
  }
]

for (const letter of letters) writeFileSync(join(out, `${letter.id}.json`), JSON.stringify(letter, null, 2) + '\n')
writeFileSync(join(out, 'index.json'), JSON.stringify(letters.map(letter => letter.id), null, 2) + '\n')
