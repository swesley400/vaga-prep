import { requestJson, RESUME_RULES } from './ai.js'
import { assistantSchema, FILLABLE_PATHS, proofreadSchema } from './schemas.js'

const fieldsOf = values => Object.fromEntries(FILLABLE_PATHS.map(path => [path, path.split('.').reduce((value, key) => value?.[key], values) ?? '']))

const PROOFREAD_SYSTEM = `Você é revisor de currículos e especialista em ATS. Revise o CURRÍCULO EM EDIÇÃO (JSON com os campos que vão para o PDF).

1. issues: cada problema concreto encontrado, um por item:
- field: o campo onde está.
- kind: ortografia, gramática, pontuação, datas (formatos misturados, períodos impossíveis ou sobrepostos), verbo (tempo verbal inconsistente, falta de verbo de ação no início do bullet), repetição (mesma palavra ou ideia repetida perto), bullet fraco (vago, sem resultado ou escopo; só aponte se der para reescrever usando o próprio texto), consistência (maiúsculas, nomes de tecnologia escritos de jeitos diferentes, separadores) ou clareza.
- original: o trecho EXATO como está no campo, copiado caractere por caractere, curto (de uma palavra até uma linha).
- replacement: o trecho corrigido que substitui original. Nunca invente fatos, números ou tecnologias.
- explanation: o motivo, curto.
Não aponte o que está correto. Se não houver problemas, lista vazia. Escreva no idioma do currículo.

2. keywords: os termos que um ATS procuraria para a VAGA (tecnologias, ferramentas, competências, certificações, idiomas, senioridade), de 8 a 25, com importance e variants (grafias equivalentes, ex.: "Node.js" com variants ["NodeJS", "Node"]). Se não houver vaga, lista vazia.`

const ASSISTANT_SYSTEM = `Você é o assistente de currículo dentro de um app. O candidato pede mudanças em linguagem natural e você edita os campos do currículo.

Fontes de fatos: o CURRÍCULO EM EDIÇÃO, o CURRÍCULO ORIGINAL e histórico do candidato, o PERFIL. A VAGA serve para escolher ênfase e vocabulário.
Regra absoluta: nunca invente experiência, número, tecnologia ou resultado. Se o pedido exigir um dado que não existe nas fontes, não edite; pergunte em reply.

Responda com:
- reply: resposta curta e direta em português, dizendo o que mudou ou o que precisa saber.
- edits: os campos alterados, cada um com o TEXTO COMPLETO novo do campo (não só o trecho). Lista vazia se for só conversa.
Formatos: realizações com "• " no início de cada linha; competências separadas por " · ".
Limites de tamanho:
${RESUME_RULES}`

export function proofreadResume({ provider, apiKey, model, values, jobDescription, signal, fetch }) {
  return requestJson({
    provider, apiKey, model, signal, fetch, schema: proofreadSchema, schemaName: 'revisao', system: PROOFREAD_SYSTEM,
    content: `<curriculo_em_edicao>\n${JSON.stringify(fieldsOf(values), null, 2)}\n</curriculo_em_edicao>\n\n<vaga>\n${jobDescription || '(sem vaga: deixe keywords vazio)'}\n</vaga>\n\nRevise o currículo.`
  })
}

export function assistantTurn({ provider, apiKey, model, values, history, message, profile, sourceText, jobDescription, signal, fetch }) {
  const conversation = (history ?? []).slice(-8).map(turn => `${turn.role === 'user' ? 'CANDIDATO' : 'ASSISTENTE'}: ${turn.text}`).join('\n')
  return requestJson({
    provider, apiKey, model, signal, fetch, schema: assistantSchema, schemaName: 'assistente', system: ASSISTANT_SYSTEM,
    content: `<curriculo_em_edicao>\n${JSON.stringify(fieldsOf(values), null, 2)}\n</curriculo_em_edicao>\n\n<curriculo_original>\n${sourceText || '(indisponível)'}\n</curriculo_original>\n\n<perfil>\n${JSON.stringify(profile ?? {}, null, 2)}\n</perfil>\n\n<vaga>\n${jobDescription || '(currículo geral)'}\n</vaga>\n\n<conversa_anterior>\n${conversation || '(início)'}\n</conversa_anterior>\n\nPedido do candidato: ${message}`
  })
}
