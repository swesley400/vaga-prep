import { requestJson } from './ai.js'

const text = { type: 'string' }
export const letterSchema = {
  type: 'object',
  properties: { recipient: text, greeting: text, body: text, closing: text, note: text },
  required: ['recipient', 'greeting', 'body', 'closing', 'note'],
  additionalProperties: false
}

export const TONES = {
  formal: 'formal e respeitoso, frases completas, sem gírias',
  direto: 'direto e objetivo, frases curtas, foco em resultados e no que a pessoa entrega',
  storytelling: 'narrativo: abre com uma situação real do histórico do candidato que conecta com o problema da vaga, depois mostra a trajetória',
  entusiasmado: 'caloroso e entusiasmado, mostrando motivação genuína pela empresa e pela vaga, sem exageros'
}

const LETTER_SYSTEM = `Você escreve cartas de apresentação para uma vaga específica.
Fontes de fatos sobre o candidato: o CURRÍCULO ORIGINAL e o HISTÓRICO, o PERFIL e a ANÁLISE DA VAGA (pontos fortes com evidência, lacunas).
Regra absoluta: nunca invente experiência, empresa, número, tecnologia, formação ou resultado. Use só fatos das fontes. Não prometa o que o candidato não comprova; uma lacuna importante pode ser tratada com honestidade e disposição concreta de aprender, citando algo real que ele já fez de parecido.
Não invente nada sobre a empresa além do que está na vaga.

Formato:
- recipient: destinatário em uma linha, ex.: "Equipe de Recrutamento · Empresa" (use a empresa da vaga; se não houver, "Equipe de Recrutamento").
- greeting: saudação curta, ex.: "Olá, equipe da Empresa," ou "Prezados,".
- body: de 3 a 4 parágrafos separados por uma linha em branco, no total entre 170 e 260 palavras. Primeiro parágrafo: a vaga e por que ele é um bom encaixe. Meio: 2 ou 3 realizações reais ligadas ao que a vaga pede. Final: disponibilidade e convite para conversar.
- closing: despedida curta, ex.: "Atenciosamente,".
- note: uma frase para o candidato (não vai para a carta) dizendo o que foi destacado ou o que ele deveria conferir.
Escreva no idioma da vaga. Texto simples, sem markdown, sem marcadores.`

export function writeLetter({ provider, apiKey, model, tone, request, current, analysis, profile, sourceText, jobDescription, company, signal, fetch }) {
  const fit = analysis ? { jobTitle: analysis.jobTitle, companyName: analysis.companyName, verdict: analysis.fit?.verdict, strengths: analysis.fit?.strengths, gaps: analysis.fit?.gaps } : {}
  const revision = current?.body ? `\n\n<carta_atual>\n${current.greeting}\n\n${current.body}\n\n${current.closing}\n</carta_atual>\n\nReescreva a carta atual aplicando o pedido: ${request || 'faça uma versão diferente, com outra abertura e outros exemplos reais.'}` : `\n\nEscreva a carta.${request ? ` Observação do candidato: ${request}` : ''}`
  return requestJson({
    provider, apiKey, model, signal, fetch, schema: letterSchema, schemaName: 'carta', system: LETTER_SYSTEM,
    content: `<tom>${TONES[tone] ?? TONES.formal}</tom>\n\n<analise_da_vaga>\n${JSON.stringify(fit, null, 2)}\n</analise_da_vaga>\n\n<curriculo_original_e_historico>\n${sourceText || '(indisponível)'}\n</curriculo_original_e_historico>\n\n<perfil>\n${JSON.stringify(profile ?? {}, null, 2)}\n</perfil>\n\n<empresa>${company || analysis?.companyName || 'não informada'}</empresa>\n\n<vaga>\n${jobDescription}\n</vaga>${revision}`
  })
}
