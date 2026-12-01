const t = (id, label, x, y, width, height, binding, fontSize, color, bold = false, align = 'left') => ({ kind: 'text', id, label, x, y, width, height, binding, text: '', fontSize, color, bold, align, thickness: 0 })
const block = (id, label, x, y, width, height, color) => ({ kind: 'block', id, label, x, y, width, height, binding: '', text: '', fontSize: 0, color, bold: false, align: 'left', thickness: 0 })
const line = (id, label, x, y, width, color, thickness) => ({ kind: 'line', id, label, x, y, width, height: 1, binding: '', text: '', fontSize: 0, color, bold: false, align: 'left', thickness })
const photo = (x, y, side) => ({ kind: 'image', id: 'photo', label: 'Foto', x, y, width: side, height: side, binding: 'photo', text: '', fontSize: 0, color: '#000000', bold: false, align: 'left', thickness: 0 })

const SECTIONS = [['summary', 'Resumo', 'labels.summary'], ['skills', 'Competências', 'labels.skills'], ['education', 'Formação', 'labels.education'], ['languages', 'Idiomas', 'labels.languages'], ['extras', 'Certificações e projetos', 'labels.extras']]

function body({ start, heading, text, slot, headingStep = 7 }) {
  const fields = []
  let y = start
  const section = (key, label, binding) => { fields.push(...heading(key, label, binding, y)); y += headingStep }
  section('summary', 'Resumo', 'labels.summary')
  fields.push(text('summary', 'Resumo', 'summary', y)); y += 12
  section('experience', 'Experiência', 'labels.experience')
  for (const n of [1, 2, 3, 4]) { fields.push(...slot(n, y)); y += 15 }
  y += 1
  for (const [key, label, binding] of SECTIONS.slice(1)) {
    section(key, label, binding)
    fields.push(text(key, label, key, y)); y += 9
  }
  return fields
}

export function faixaSpec() {
  const navy = '#1e3a5f', blue = '#2f80c8', ink = '#2b3440'
  return {
    name: 'Faixa superior',
    description: 'Cabeçalho em faixa de cor com foto, nome em branco e títulos de seção com marcador. Corpo em uma coluna, amigável a ATS.',
    pageBackground: '#ffffff',
    fields: [
      block('faixa', 'Faixa do cabeçalho', 0, 0, 210, 50, navy),
      photo(18, 11, 28),
      t('name', 'Nome', 54, 12, 138, 10, 'person.name', 22, '#ffffff', true),
      t('headline', 'Título profissional', 54, 24, 138, 6, 'person.headline', 11.5, '#bcd4ee'),
      t('contact', 'Contato', 54, 32, 138, 5, 'person.contact', 8.5, '#e6eef7'),
      ...body({
        start: 60,
        heading: (key, label, binding, y) => [block(`${key}-bar`, `Marcador: ${label.toLowerCase()}`, 18, y + 0.6, 2.4, 4.8, blue), t(`${key}-title`, `Título: ${label.toLowerCase()}`, 23, y, 169, 6, binding, 10.5, navy, true)],
        text: (key, label, binding, y) => t(key, label, 18, y, 174, 4, binding, key === 'summary' ? 9.6 : 9.4, ink),
        slot: (n, y) => [
          t(`exp${n}-title`, `Experiência ${n}: cargo e empresa`, 18, y, 130, 5, `exp${n}.title`, 10.5, '#1e2a38', true),
          t(`exp${n}-period`, `Experiência ${n}: período`, 148, y, 44, 5, `exp${n}.period`, 8.8, blue, false, 'right'),
          t(`exp${n}-details`, `Experiência ${n}: realizações`, 18, y + 5.8, 174, 4, `exp${n}.details`, 9.2, ink)
        ]
      })
    ]
  }
}

export function executivoSpec() {
  const gold = '#8a6a2f', ink = '#2a2a2a'
  return {
    name: 'Executivo',
    description: 'Cabeçalho centralizado com filete duplo dourado e títulos de seção com régua. Sem foto, sóbrio, amigável a ATS.',
    pageBackground: '#fdfcf9',
    fields: [
      t('name', 'Nome', 18, 18, 174, 11, 'person.name', 24, '#1f1f1f', true, 'center'),
      t('headline', 'Título profissional', 18, 31, 174, 6, 'person.headline', 11.5, gold, false, 'center'),
      t('contact', 'Contato', 18, 38.5, 174, 5, 'person.contact', 8.6, '#555555', false, 'center'),
      line('rule-top', 'Filete grosso', 18, 47, 174, gold, 0.9),
      line('rule-bottom', 'Filete fino', 18, 48.6, 174, gold, 0.3),
      ...body({
        start: 56,
        headingStep: 8.5,
        heading: (key, label, binding, y) => [t(`${key}-title`, `Título: ${label.toLowerCase()}`, 18, y, 174, 5.5, binding, 10, gold, true), line(`${key}-rule`, `Régua: ${label.toLowerCase()}`, 18, y + 6.3, 174, '#c9b48a', 0.3)],
        text: (key, label, binding, y) => t(key, label, 18, y, 174, 4, binding, key === 'summary' ? 9.6 : 9.4, ink),
        slot: (n, y) => [
          t(`exp${n}-title`, `Experiência ${n}: cargo e empresa`, 18, y, 128, 5, `exp${n}.title`, 10.5, '#1f1f1f', true),
          t(`exp${n}-period`, `Experiência ${n}: período`, 146, y, 46, 5, `exp${n}.period`, 8.8, '#777777', false, 'right'),
          t(`exp${n}-details`, `Experiência ${n}: realizações`, 18, y + 5.8, 174, 4, `exp${n}.details`, 9.2, ink)
        ]
      })
    ]
  }
}
