import Anthropic from '@anthropic-ai/sdk'
import OpenAI from 'openai'
import { analysisSchema, EDITABLE_PATHS, FILLABLE_PATHS, fillSchema, profileSchema, RESUME_LIMITS, retestSchema, TEMPLATE_BINDINGS, templateSchema } from './schemas.js'

export const PROVIDERS = {
  anthropic: { label: 'Claude (Anthropic)', defaultModel: 'claude-sonnet-5-5', models: ['claude-sonnet-5-5', 'claude-opus-5-5', 'claude-haiku-5-5', 'claude-fable-5-2'], keyHint: 'sk-ant-...', console: 'console.anthropic.com', host: 'api.anthropic.com' },
  openai: { label: 'ChatGPT (OpenAI)', defaultModel: 'gpt-5', models: ['gpt-5', 'gpt-5-mini'], keyHint: 'sk-...', console: 'platform.openai.com', host: 'api.openai.com' }
}

const FALLBACK_MODELS = new Set(['claude-sonnet-5-5', 'claude-opus-5-5', 'claude-opus-5', 'claude-fable-5-2', 'claude-fable-5-1'])

const PROFILE_SYSTEM = `Você converte o texto extraído de um currículo em um perfil estruturado.
Regras:
- Use somente informações presentes no texto. Nunca invente empresas, datas, números, tecnologias ou resultados.
- Quando um dado não existir, use string vazia ou lista vazia.
- Mantenha o idioma original do currículo.
- Em highlights, copie ou condense cada realização mantendo números e fatos exatamente como no texto.
- Datas no formato em que aparecem (ex.: "03/2021", "2021", "atual").
- O texto pode ter quebras de linha e colunas embaralhadas pela extração; reconstrua a estrutura com cuidado.`

const ANALYSIS_SYSTEM = `Você é um consultor de carreira honesto que prepara o candidato para uma vaga específica.
Você recebe o CURRÍCULO ATUAL do candidato (texto extraído do PDF dele, do jeito que um ATS o lê), o PERFIL estruturado (JSON) e a DESCRIÇÃO DA VAGA.
Seu trabalho principal é pegar o currículo atual, analisá-lo contra ESTA vaga e refazê-lo sob medida para ela.

Regra absoluta: nunca invente nada sobre o candidato. Todo fato do currículo refeito (cargo, empresa, período, tecnologia, número, resultado, formação, idioma, certificação) precisa existir no currículo atual, no histórico do candidato (quando vier junto do currículo atual) ou no perfil. O histórico costuma ser maior que o currículo: escolha dele o que é relevante para esta vaga. Você pode selecionar, reordenar, resumir e reescrever com o vocabulário da vaga, mas não pode acrescentar experiência, ferramenta ou resultado que nenhuma dessas fontes mostra. Requisitos da vaga que o perfil não cobre vão para fit.gaps, nunca para o currículo.

fit:
- score: inteiro de 0 a 100 estimando a aderência real.
- verdict: 2 ou 3 frases diretas.
- strengths: pontos fortes, cada um com a evidência concreta do perfil.
- gaps: lacunas reais em relação à vaga, com severidade e como mitigar.
- missingKeywords: termos importantes da vaga ausentes do perfil.

currentResume (análise do currículo atual frente a esta vaga):
- score: inteiro de 0 a 100 de quão bem o currículo atual, como está, vende o candidato para esta vaga.
- verdict: 2 ou 3 frases diretas.
- atsIssues: problemas que fariam um ATS ou uma IA ler mal o currículo atual, percebidos no texto extraído: ordem embaralhada (sinal de colunas ou caixas), caracteres perdidos, informação que parece estar só em imagem, títulos fora do padrão, datas inconsistentes, contato ausente. Para cada um, como foi corrigido na versão refeita. Lista vazia se não houver.
- changes: o que foi mudado para esta vaga e por quê: palavras-chave da vaga trazidas do que o candidato comprova, experiências reordenadas ou cortadas, resumo reescrito, realizações destacadas, excessos removidos. Uma mudança por item, citando o trecho original quando ajudar.

resume (o currículo atual refeito para esta vaga, uma página, no idioma da vaga; informe esse idioma em language):
- headline: até ${RESUME_LIMITS.headline} caracteres.
- summary: até ${RESUME_LIMITS.summary} caracteres, focado no que a vaga pede e o perfil comprova.
- experiences: no máximo ${RESUME_LIMITS.experiences}, das mais relevantes para a vaga, em ordem cronológica reversa.
  - title: "Cargo · Empresa", até ${RESUME_LIMITS.experienceTitle} caracteres.
  - period: até ${RESUME_LIMITS.experiencePeriod} caracteres, ex.: "2021 – atual".
  - details: até ${RESUME_LIMITS.experienceDetails} caracteres, de 2 a 3 linhas começando com "• " separadas por \\n.
- skills: até ${RESUME_LIMITS.skills} caracteres, itens separados por " · ", priorizando os que a vaga pede e o perfil comprova.
- education: até ${RESUME_LIMITS.education} caracteres, uma formação por linha.
- languages: até ${RESUME_LIMITS.languages} caracteres.
- extras: até ${RESUME_LIMITS.extras} caracteres com certificações ou projetos relevantes do perfil; string vazia se não houver.

interview (sempre em português do Brasil):
- questions: de 6 a 10 perguntas prováveis para esta vaga. Em answer, um roteiro de resposta usando experiências reais do perfil (método STAR quando couber). Se o perfil não tiver experiência para a pergunta, diga isso e sugira como responder com honestidade.
- studyTopics: de 4 a 8 temas para estudar antes da entrevista, com o motivo e como estudar.
- quickProject: um projeto pequeno, viável em um fim de semana, que cubra a lacuna mais importante e possa ser mostrado na entrevista.
- questionsToAsk: de 3 a 5 perguntas inteligentes para o candidato fazer ao entrevistador.`

export const RESUME_RULES = `- headline: até ${RESUME_LIMITS.headline} caracteres.
- summary: até ${RESUME_LIMITS.summary} caracteres.
- experiences: no máximo ${RESUME_LIMITS.experiences}, em ordem cronológica reversa.
  - title: "Cargo · Empresa", até ${RESUME_LIMITS.experienceTitle} caracteres.
  - period: até ${RESUME_LIMITS.experiencePeriod} caracteres, ex.: "2021 – atual".
  - details: até ${RESUME_LIMITS.experienceDetails} caracteres, de 2 a 3 linhas começando com "• " separadas por \\n, verbo de ação e resultado concreto quando o perfil tiver.
- skills: até ${RESUME_LIMITS.skills} caracteres, itens separados por " · ".
- education: até ${RESUME_LIMITS.education} caracteres, uma formação por linha.
- languages: até ${RESUME_LIMITS.languages} caracteres.
- extras: até ${RESUME_LIMITS.extras} caracteres com certificações ou projetos; string vazia se não houver.`

const TEMPLATE_SYSTEM = `Você é um diretor de arte especialista em currículos e domina o formato de layout do Forma PDF. Você conversa com o candidato para criar e ajustar um modelo de currículo de UMA página A4 com acabamento de designer premium, lido corretamente por ATS e por IA. Um currículo que é só texto corrido com títulos coloridos e linhas é considerado fraco: o nível esperado é o dos exemplos Aurora, Elegance e Coral.

## Página e campos
A4 retrato, 210 x 297 mm, origem no canto superior esquerdo, medidas em mm. x + width <= 210 e y + height <= 297. Posição livre e absoluta.
fields (o conteúdo, sempre texto real):
- kind "text": Roboto regular ou negrito, fontSize em pt, color #rrggbb, align left/center/right. Com binding, o conteúdo vem dos dados. Sem binding, text fixo (raro).
- kind "line": linha horizontal fina (thickness 0.2 a 1.2).
- kind "block": retângulo sólido de cor (atrás do texto). Para formas mais bonitas use art.
- kind "image": somente a foto, binding "photo", quadrada, 26 a 46 mm.
Liste os fields na ORDEM DE LEITURA: cabeçalho, coluna principal (resumo e experiência) e por último a coluna lateral. É a ordem em que o texto sai no PDF para o ATS.

## Arte premium (art)
Formas decorativas desenhadas em SVG, que o app converte em imagem de alta resolução e coloca ATRÁS do texto. Use para: faixas e cabeçalhos com degradê, ondas e curvas, colunas laterais em degradê, cartões com cantos arredondados, pílulas atrás dos títulos de seção, ícones circulares ao lado dos títulos, círculos e manchas orgânicas no canto, réguas em degradê.
Cada item: id, label, x, y, width, height (mm), color (a cor predominante, para checar contraste do texto por cima) e svg.
Regras do svg: um <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 W H"> onde W e H são a largura e a altura em mm do item; só formas vetoriais (rect com rx, circle, ellipse, path, polygon, line, g, linearGradient, radialGradient, stop, defs); sem <text>, sem <image>, sem links externos, sem scripts, sem filtros pesados. Para ícones use viewBox 0 0 24 24 com um círculo de fundo e traços simples (stroke-linecap round), e coloque o ícone com 6 a 8 mm.
Texto nunca vai dentro do svg: todo texto é field kind "text" por cima da arte.

## Foto (photoStyle)
shape "redonda" recorta a foto em círculo; ring é a cor do anel (ex.: #ffffff) e ring2 um segundo anel externo opcional (ex.: um tom da cor de destaque). Use "" quando não quiser anel. shape "quadrada" mantém o quadrado.

## Tipos de layout (layoutType)
- "uma-coluna": o motor empurra os campos para baixo quando um texto cresce. Corpo em UMA coluna; cada bloco que cresce (resumo, realizações, competências, formação, idiomas, extras) sozinho na sua faixa, com largura útil inteira. Arte com mais de 14 mm de altura só no cabeçalho, acima do primeiro título. Alturas pequenas (uma linha: 4 a 6 mm) e espaçamento compacto; o app distribui o espaço que sobrar.
- "duas-colunas": página fixa. Cada campo de texto tem altura MÁXIMA (o que passar é cortado, e o app encolhe os blocos curtos e sobe o resto da coluna). Uma coluna lateral (52 a 72 mm, pode ter fundo em degradê ou cartão arredondado de altura inteira) com contato (person.contactLines), competências (skillsList, uma por linha), idiomas, formação e extras; a coluna principal com nome, título, resumo e experiência. Dimensione: resumo 24 a 30 mm, realizações 30 a 40 mm por experiência, competências 50 a 64 mm.

## Tipografia e acabamento
Nome 24 a 30 pt negrito; título profissional 11 a 13 pt na cor de destaque; títulos de seção 9,5 a 11 pt negrito (labels.* já vêm em CAIXA ALTA); corpo 8,5 a 10 pt; contato e períodos 8 a 9 pt. Margens de 12 a 20 mm. Paleta: uma cor principal profunda, uma de destaque, cinzas para texto; texto de corpo quase preto sobre fundo claro e branco ou tons muito claros sobre fundo escuro. Alinhamentos precisos, espaçamento generoso e consistente, a página inteira bem usada.

## Leitura por ATS (obrigatório)
Toda informação em texto real. Títulos de seção usando os bindings labels.*. Ordem de leitura como acima.

## Bindings disponíveis (use exatamente estes nomes)
${Object.entries(TEMPLATE_BINDINGS).map(([key, value]) => `- ${key}: ${value}`).join('\n')}
Obrigatórios: person.name, person.headline, person.contact (ou person.contactLines), summary, exp1..exp4 (title, period e details), skills (ou skillsList), education, languages, extras e os labels das seções usadas. A foto é opcional.

## Formato de cada field
kind, id (único, minúsculas com hífen), label (português), x, y, width, height, binding ("" para decoração ou texto fixo), text, fontSize (0 se não for texto), color, bold, align, thickness (0 se não for line).

## Conversa
Quando houver um MODELO ATUAL, devolva o modelo inteiro já com o ajuste pedido, mantendo o que o candidato não pediu para mudar (mesmos ids, cores, posições). Sem modelo atual, crie um modelo novo com identidade própria inspirado no nível dos exemplos, sem copiar as coordenadas. Em description, diga em uma frase o estilo do modelo.`

const RETEST_SYSTEM = `Você é um recrutador técnico e especialista em ATS. Avalie o CURRÍCULO EM EDIÇÃO (JSON com os campos que vão para o PDF) contra a DESCRIÇÃO DA VAGA, como faria um ATS seguido de um recrutador.
Você também recebe o CURRÍCULO ORIGINAL (texto do PDF) e o PERFIL, que são as únicas fontes de fatos sobre o candidato.

Regra absoluta: nunca invente nada. Uma sugestão só pode usar fatos que estão no currículo original, no histórico do candidato (que vem junto do currículo original), no perfil ou no currículo em edição. Prefira trazer do histórico o que for relevante para a vaga em vez de perguntar.

Responda:
- score: inteiro de 0 a 100 de quão bem o currículo em edição, exatamente como está, vende o candidato para esta vaga. Seja consistente: o mesmo currículo deve receber a mesma nota.
- verdict: 1 ou 2 frases.
- suggestions: de 3 a 8 melhorias concretas, da que mais sobe a nota para a que menos sobe. Cada uma com:
  - issue: o problema, curto.
  - fix: o que fazer, curto.
  - action:
    - "apply" quando você consegue escrever o novo texto do campo só com fatos conhecidos. Preencha field com o campo e newValue com o TEXTO COMPLETO novo do campo (não só o trecho), respeitando os limites de tamanho.
    - "ask" quando a melhoria depende de um dado que o candidato não informou (ex.: formação, idiomas, um número de resultado). Preencha field com o campo que vai receber a resposta e question com a pergunta direta para o candidato. newValue vazio.
    - "info" para conselho que não é uma edição de campo (ex.: abordar na entrevista). field e newValue vazios.
  - Campos editáveis: ${EDITABLE_PATHS.join(', ')}.
  - Não sugira o que já está feito no currículo em edição.

Limites de tamanho dos campos:
${RESUME_RULES}`

const FILL_SYSTEM = `Você preenche campos de um currículo em edição. Fontes de fatos: o CURRÍCULO ORIGINAL (texto do PDF), o HISTÓRICO escrito pelo candidato (vem junto do currículo original, costuma ter mais coisas que o currículo), o PERFIL e as RESPOSTAS do candidato. Procure no histórico antes de perguntar. A VAGA, quando existir, serve só para escolher o que destacar e o vocabulário.

Regra absoluta: nunca invente nada. Se as fontes não têm o dado necessário para um campo (ex.: idiomas, formação, certificações), use action "ask" com uma pergunta direta e curta em question, e newValue vazio. Se há uma resposta do candidato para o campo, use-a (corrija a forma, não o conteúdo).

Para cada campo pedido devolva exatamente um item:
- action "apply": newValue com o TEXTO COMPLETO do campo, pronto para o PDF, respeitando o tamanho e o formato do campo; question vazia.
- Se o campo já tem texto, melhore-o para a vaga mantendo os fatos.
- Formatos: realizações (exp*.details) em 2 ou 3 linhas começando com "• "; competências em "skills" separadas por " · "; "skillsList" uma por linha; formação uma por linha; idiomas como "Inglês – intermediário · Espanhol – básico"; experiências vazias (exp*) só podem ser preenchidas com uma experiência real do perfil que ainda não está no currículo, senão action "ask" perguntando se há outra experiência.
- Escreva no idioma do restante do currículo.

Limites de tamanho:
${RESUME_RULES}`

export class AIError extends Error {}

function describeError(error, SDK, name) {
  if (error instanceof SDK.AuthenticationError) return `Chave da ${name} inválida ou revogada.`
  if (error instanceof SDK.PermissionDeniedError) return 'A chave não tem permissão para este modelo.'
  if (error instanceof SDK.NotFoundError) return 'Modelo não encontrado. Confira o nome do modelo nas configurações.'
  if (error instanceof SDK.RateLimitError) return 'Limite de uso ou crédito da API atingido. Confira sua conta e tente de novo.'
  if (error instanceof SDK.BadRequestError) return `Requisição recusada pela API: ${error.message}`
  if (error instanceof SDK.APIUserAbortError) return 'Operação cancelada.'
  if (error instanceof SDK.APIConnectionError) return `Sem conexão com a API da ${name}.`
  if (error instanceof SDK.APIError) return `Erro da API (${error.status ?? 'sem status'}): ${error.message}`
  return error instanceof Error ? error.message : String(error)
}

function parse(raw) {
  try { return JSON.parse(raw) } catch { throw new AIError('A resposta da IA não veio em JSON válido. Tente de novo.') }
}

async function requestAnthropic({ apiKey, model, system, content, schema, signal, fetch }) {
  const client = new Anthropic({ apiKey, maxRetries: 1, ...(fetch ? { fetch } : {}) })
  const params = {
    model,
    max_tokens: 32000,
    system,
    messages: [{ role: 'user', content }],
    output_config: { format: { type: 'json_schema', schema } }
  }
  if (FALLBACK_MODELS.has(model)) Object.assign(params, { betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' })
  let message
  try {
    message = await client.beta.messages.stream(params, { signal }).finalMessage()
  } catch (error) {
    throw new AIError(describeError(error, Anthropic, 'Anthropic'))
  }
  if (message.stop_reason === 'refusal') throw new AIError('O modelo recusou este pedido. Revise o texto enviado ou troque de modelo.')
  if (message.stop_reason === 'max_tokens') throw new AIError('A resposta ficou longa demais e foi cortada. Tente de novo com uma descrição de vaga menor.')
  const raw = message.content.filter(block => block.type === 'text').map(block => block.text).join('')
  return { data: parse(raw), model: message.model, usage: { input: message.usage.input_tokens, output: message.usage.output_tokens } }
}

async function requestOpenAI({ apiKey, model, system, content, schema, schemaName, signal, fetch }) {
  const client = new OpenAI({ apiKey, maxRetries: 1, ...(fetch ? { fetch } : {}) })
  let response
  try {
    response = await client.responses.create({
      model,
      instructions: system,
      input: content,
      max_output_tokens: 32000,
      store: false,
      text: { format: { type: 'json_schema', name: schemaName, schema, strict: true } }
    }, { signal })
  } catch (error) {
    throw new AIError(describeError(error, OpenAI, 'OpenAI'))
  }
  if (response.status === 'incomplete') {
    const reason = response.incomplete_details?.reason
    throw new AIError(reason === 'max_output_tokens' ? 'A resposta ficou longa demais e foi cortada. Tente de novo com uma descrição de vaga menor.' : 'A resposta foi interrompida pelo provedor. Tente de novo ou troque de modelo.')
  }
  const refused = response.output?.some(item => item.type === 'message' && item.content?.some(part => part.type === 'refusal'))
  if (refused) throw new AIError('O modelo recusou este pedido. Revise o texto enviado ou troque de modelo.')
  return { data: parse(response.output_text), model: response.model, usage: { input: response.usage?.input_tokens ?? 0, output: response.usage?.output_tokens ?? 0 } }
}

export async function requestJson({ provider = 'anthropic', apiKey, ...rest }) {
  if (!PROVIDERS[provider]) throw new AIError('Provedor de IA desconhecido.')
  if (!apiKey) throw new AIError(`Cadastre sua chave do ${PROVIDERS[provider].label} nas configurações.`)
  return provider === 'openai' ? requestOpenAI({ apiKey, ...rest }) : requestAnthropic({ apiKey, ...rest })
}

export function structureProfile({ provider, apiKey, model, resumeText, signal, fetch }) {
  return requestJson({
    provider, apiKey, model, signal, fetch, schema: profileSchema, schemaName: 'perfil', system: PROFILE_SYSTEM,
    content: `<curriculo>\n${resumeText}\n</curriculo>\n\nEstruture este currículo no esquema pedido.`
  })
}

export function analyzeJob({ provider, apiKey, model, profile, sourceText, jobDescription, company, signal, fetch }) {
  return requestJson({
    provider, apiKey, model, signal, fetch, schema: analysisSchema, schemaName: 'analise_vaga', system: ANALYSIS_SYSTEM,
    content: `<curriculo_atual>\n${sourceText || '(texto original indisponível; use o perfil)'}\n</curriculo_atual>\n\n<perfil>\n${JSON.stringify(profile, null, 2)}\n</perfil>\n\n<empresa>${company || 'não informada'}</empresa>\n\n<vaga>\n${jobDescription}\n</vaga>\n\nAnalise a aderência, analise o currículo atual contra esta vaga, refaça-o sob medida e monte a preparação para entrevista.`
  })
}

export function designTemplate({ provider, apiKey, model, request, examples, currentSpec, history, previousErrors, signal, fetch }) {
  const retry = previousErrors ? `\n\nA última versão falhou na validação com estes problemas; corrija todos:\n${previousErrors}` : ''
  const references = (examples ?? []).map((example, index) => `<exemplo numero="${index + 1}" nome="${example.name}">\n${JSON.stringify(example)}\n</exemplo>`).join('\n\n')
  const conversation = (history ?? []).slice(-10).map(turn => `${turn.role === 'user' ? 'CANDIDATO' : 'DESIGNER'}: ${turn.text}`).join('\n')
  const current = currentSpec ? `\n\n<modelo_atual>\n${JSON.stringify(currentSpec)}\n</modelo_atual>` : ''
  const task = currentSpec ? 'Devolva o modelo atual inteiro com o ajuste pedido, mantendo o resto.' : 'Crie um modelo novo com identidade visual própria. Não copie as coordenadas dos exemplos.'
  return requestJson({
    provider, apiKey, model, signal, fetch, schema: templateSchema, schemaName: 'modelo_curriculo', system: TEMPLATE_SYSTEM,
    content: `<exemplos_de_modelos_validos>\n${references}\n</exemplos_de_modelos_validos>${current}\n\n<conversa_anterior>\n${conversation || '(início)'}\n</conversa_anterior>\n\n<pedido_do_usuario>\n${request || 'Um modelo premium e marcante, no nível dos exemplos, com identidade própria.'}\n</pedido_do_usuario>\n\n${task}${retry}`
  })
}

export function retestResume({ provider, apiKey, model, profile, sourceText, values, jobDescription, company, signal, fetch }) {
  const fields = Object.fromEntries(EDITABLE_PATHS.map(path => [path, path.split('.').reduce((current, key) => current?.[key], values) ?? '']))
  fields['person.name'] = values?.person?.name ?? ''
  return requestJson({
    provider, apiKey, model, signal, fetch, schema: retestSchema, schemaName: 'teste_curriculo', system: RETEST_SYSTEM,
    content: `<curriculo_em_edicao>
${JSON.stringify(fields, null, 2)}
</curriculo_em_edicao>

<curriculo_original>
${sourceText || '(indisponível)'}
</curriculo_original>

<perfil>
${JSON.stringify(profile, null, 2)}
</perfil>

<empresa>${company || 'não informada'}</empresa>

<vaga>
${jobDescription}
</vaga>

Avalie o currículo em edição e sugira melhorias acionáveis.`
  })
}

export function fillFields({ provider, apiKey, model, profile, sourceText, values, fields, answers, jobDescription, company, signal, fetch }) {
  const current = Object.fromEntries(FILLABLE_PATHS.map(path => [path, path.split('.').reduce((value, key) => value?.[key], values) ?? '']))
  const asked = Object.entries(answers ?? {}).filter(([, value]) => String(value).trim()).map(([key, value]) => `${key}: ${value}`).join('\n')
  return requestJson({
    provider, apiKey, model, signal, fetch, schema: fillSchema, schemaName: 'preencher_campos', system: FILL_SYSTEM,
    content: `<campos_pedidos>${fields.join(', ')}</campos_pedidos>

<curriculo_em_edicao>
${JSON.stringify(current, null, 2)}
</curriculo_em_edicao>

<respostas_do_candidato>
${asked || '(nenhuma)'}
</respostas_do_candidato>

<curriculo_original>
${sourceText || '(indisponível)'}
</curriculo_original>

<perfil>
${JSON.stringify(profile, null, 2)}
</perfil>

<vaga empresa="${company || ''}">
${jobDescription || '(currículo geral, sem vaga)'}
</vaga>

Preencha os campos pedidos.`
  })
}
