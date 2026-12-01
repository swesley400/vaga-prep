import * as sdk from './vendor/forma-pdf/forma-pdf.js'
import { applyIssue, issueIsOpen, keywordCoverage } from './review.js'
import { emptyLetter, letterDate, letterValues, letterWordCount } from './letter.js'
import { thumbnail } from './thumbnails.js'
import { valuesForTemplate } from './photo-style.js'
import { buildValues, composeResume, getPath, resumeFromProfile, setPath, suggestedFileName } from './resume.js'

const api = window.vagaPrep
const FIELD_LABELS = { 'person.headline': 'título profissional', summary: 'resumo', skills: 'competências', education: 'formação', languages: 'idiomas', extras: 'certificações e projetos', ...Object.fromEntries([1, 2, 3, 4].flatMap(n => [[`exp${n}.title`, `experiência ${n} (cargo)`], [`exp${n}.period`, `experiência ${n} (período)`], [`exp${n}.details`, `experiência ${n} (realizações)`]])) }
const FILLABLE = ['person.headline', 'summary', ...[1, 2, 3, 4].flatMap(n => [`exp${n}.title`, `exp${n}.period`, `exp${n}.details`]), 'skills', 'skillsList', 'education', 'languages', 'extras']
const FIELD_ORDER = ['person.name', 'person.headline', 'person.contact', 'person.contactLines', 'summary', 'exp1', 'exp2', 'exp3', 'exp4', 'skills', 'skillsList', 'education', 'languages', 'extras']
const SINGLE_LINE =/(^person\.(name|headline|contact)$)|(\.title$)|(\.period$)|(^labels\.)/

const state = {
  view: 'job',
  settings: null,
  profile: null,
  profileDraft: null,
  photo: { dataUrl: '', include: false },
  templates: {},
  templateOrder: [],
  history: [],
  job: null,
  jobTab: 'fit',
  jobDraft: { company: '', description: '' },
  editor: null,
  fill: { busy: new Set(), questions: {}, answers: {} },
  busy: {}
}

function h(tag, attrs = {}, ...children) {
  const element = document.createElement(tag)
  for (const [key, value] of Object.entries(attrs ?? {})) {
    if (value === undefined || value === null || value === false) continue
    if (key.startsWith('on')) element.addEventListener(key.slice(2).toLowerCase(), value)
    else if (key === 'class') element.className = value
    else if (key === 'value') element.value = value
    else if (key === 'checked') element.checked = Boolean(value)
    else element.setAttribute(key, value === true ? '' : value)
  }
  for (const child of children.flat(Infinity)) {
    if (child === null || child === undefined || child === false) continue
    element.append(child instanceof Node ? child : document.createTextNode(String(child)))
  }
  return element
}

let toastTimer
function toast(message, kind = 'info') {
  const element = document.getElementById('toast')
  element.textContent = message
  element.className = `show ${kind}`
  clearTimeout(toastTimer)
  toastTimer = setTimeout(() => { element.className = '' }, kind === 'error' ? 9000 : 3500)
}

async function guard(key, task) {
  if (state.busy[key]) return
  state.busy[key] = true
  render()
  try { return await task() } catch (error) { toast(error.message, 'error') } finally { state.busy[key] = false; render() }
}

function go(view) {
  state.view = view
  render()
}

function render() {
  document.querySelectorAll('.nav-item').forEach(button => button.classList.toggle('active', button.dataset.view === state.view))
  renderHistory()
  const views = { settings: settingsView, profile: profileView, job: jobView, result: resultView, profileResume: profileResumeView }
  const main = document.getElementById('main')
  const scroll = main.scrollTop
  const keepEditor = state.editor && main.querySelector('.resume-editor') && (state.view === 'result' && state.jobTab === 'resume' || state.view === 'profileResume')
  if (keepEditor) { refreshEditorChrome(); return }
  main.replaceChildren(views[state.view]())
  if (state.view === 'result' && state.jobTab === 'letter') refreshLetterChrome(true)
  main.scrollTop = scroll
}

function card(title, ...children) {
  return h('section', { class: 'card' }, title ? h('h2', {}, title) : null, ...children)
}

function settingsView() {
  const s = state.settings
  const id = s.provider
  const info = s.providers[id]
  const keyInput = h('input', { type: 'password', placeholder: s.keys[id] ? 'Chave salva. Digite outra para trocar.' : info.keyHint, autocomplete: 'off', spellcheck: 'false' })
  const modelInput = h('input', { list: 'models', value: s.models[id] })
  return h('div', { class: 'page' },
    h('header', { class: 'page-header' }, h('h1', {}, 'Configurações'), h('p', {}, 'Tudo fica neste computador. Não há servidor nem conta.')),
    card('Provedor de IA',
      h('p', { class: 'muted' }, 'Escolha qual IA faz a leitura do currículo e a análise das vagas. Cada provedor tem a própria chave e o próprio modelo.'),
      h('div', { class: 'layouts' }, Object.entries(s.providers).map(([key, provider]) => h('label', { class: `layout-option ${key === id ? 'active' : ''}` },
        h('input', { type: 'radio', name: 'provider', checked: key === id, onChange: () => guard('provider', async () => { state.settings = await api.saveSettings({ provider: key }) }) }),
        h('strong', {}, provider.label),
        h('span', {}, s.keys[key] ? `Chave salva · modelo ${s.models[key]}` : 'Sem chave salva'))))),
    card(`Chave da API · ${info.label}`,
      h('p', { class: 'muted' }, s.keys[id] ? 'Uma chave está salva, criptografada pelo sistema operacional.' : `Nenhuma chave salva. Crie uma em ${info.console} e cole aqui.`),
      !s.encrypted ? h('p', { class: 'warning' }, 'A criptografia do sistema não está disponível; não será possível salvar a chave.') : null,
      h('div', { class: 'row' }, keyInput,
        h('button', { class: 'primary', onClick: () => guard('key', async () => { state.settings = await api.saveKey(id, keyInput.value); keyInput.value = ''; toast('Chave salva.') }) }, 'Salvar chave'),
        s.keys[id] ? h('button', { class: 'ghost', onClick: () => guard('key', async () => { state.settings = await api.saveKey(id, ''); toast('Chave removida.') }) }, 'Remover') : null),
      h('p', { class: 'hint' }, `A chave só é enviada para ${info.host}, a partir do processo principal do app. Cada análise é cobrada na sua conta do provedor.`)),
    card(`Modelo · ${info.label}`,
      h('p', { class: 'muted' }, `Padrão: ${info.defaultModel}. Você pode digitar qualquer modelo disponível para a sua chave.`),
      h('datalist', { id: 'models' }, info.models.map(model => h('option', { value: model }))),
      h('div', { class: 'row' }, modelInput,
        h('button', { class: 'primary', onClick: () => guard('model', async () => { state.settings = await api.saveSettings({ provider: id, model: modelInput.value }); toast('Modelo salvo.') }) }, 'Salvar modelo'))),
    card('Dados locais',
      h('p', { class: 'muted' }, 'Perfil, foto, vagas analisadas e as chaves criptografadas ficam na pasta de dados do app.'),
      h('button', { onClick: () => api.openDataFolder() }, 'Abrir pasta de dados')))
}

function profileSummary(profile) {
  return h('div', { class: 'profile-summary' },
    h('div', {}, h('strong', { class: 'big' }, profile.name || 'Sem nome'), h('div', { class: 'muted' }, profile.headline)),
    h('ul', { class: 'stats' },
      h('li', {}, h('b', {}, profile.experiences?.length ?? 0), ' experiências'),
      h('li', {}, h('b', {}, profile.education?.length ?? 0), ' formações'),
      h('li', {}, h('b', {}, profile.skills?.length ?? 0), ' competências'),
      h('li', {}, h('b', {}, profile.languages?.length ?? 0), ' idiomas')),
    profile.experiences?.length ? h('ol', { class: 'timeline' }, profile.experiences.map(item => h('li', {}, h('strong', {}, [item.role, item.company].filter(Boolean).join(' · ')), h('span', { class: 'muted' }, ` ${[item.start, item.end].filter(Boolean).join(' – ')}`)))) : null)
}

function profileView() {
  const draft = state.profileDraft
  const current = draft?.profile ?? state.profile
  const editor = current ? h('textarea', { class: 'json', spellcheck: 'false', rows: 18, value: JSON.stringify(current, null, 2) }) : null
  const saveProfile = () => guard('saveProfile', async () => {
    let parsed
    try { parsed = JSON.parse(editor.value) } catch { throw new Error('O JSON do perfil tem um erro de sintaxe.') }
    state.profile = await api.saveProfile(parsed)
    state.profileDraft = null
    toast('Perfil salvo.')
  })
  return h('div', { class: 'page' },
    h('header', { class: 'page-header' }, h('h1', {}, 'Meu perfil'), h('p', {}, 'Configure uma vez. Cada vaga usa este perfil como fonte única de verdade.')),
    card('Currículo base',
      h('p', { class: 'muted' }, 'Envie seu currículo em PDF. O texto é extraído no computador e a IA o organiza em um perfil estruturado, sem inventar nada.'),
      h('div', { class: 'row' },
        h('button', { class: 'primary', disabled: state.busy.import, onClick: () => guard('import', async () => {
          if (!state.settings.hasKey) throw new Error(`Cadastre a chave do ${state.settings.providers[state.settings.provider].label} em Configurações.`)
          const result = await api.importProfile()
          if (result) { state.profileDraft = result; toast('Perfil extraído. Revise e salve.') }
        }) }, state.busy.import ? 'Lendo e estruturando…' : current ? 'Importar outro PDF' : 'Importar currículo (PDF)'),
        state.busy.import ? h('button', { class: 'ghost', onClick: () => api.cancel('profile') }, 'Cancelar') : null),
      draft ? h('p', { class: 'notice' }, `Extraído de um PDF com ${draft.pages} página(s) usando ${draft.model}. Este perfil ainda não foi salvo.`) : null,
      current ? profileSummary(current) : null,
      current ? h('details', { open: Boolean(draft) }, h('summary', {}, 'Revisar e editar o perfil (JSON)'), editor, h('p', { class: 'hint' }, 'Corrija o que a extração errou. O currículo de cada vaga só pode usar o que estiver aqui.')) : null,
      current ? h('div', { class: 'row' },
        h('button', { class: 'primary', onClick: saveProfile }, draft ? 'Salvar perfil' : 'Salvar alterações'),
        draft ? h('button', { class: 'ghost', onClick: () => { state.profileDraft = null; render() } }, 'Descartar') : null,
        state.profile && !draft ? h('button', { onClick: () => openProfileResume() }, 'Gerar currículo geral') : null) : null),
    workLogCard(),
    photoCard())
}

async function fillWithAI(paths) {
  const editor = state.editor
  if (!editor || paths.some(path => state.fill.busy.has(path))) return
  paths.forEach(path => state.fill.busy.add(path))
  rerenderEditorView()
  try {
    const answers = Object.fromEntries(paths.map(path => [path, state.fill.answers[path] ?? '']).filter(([, value]) => value.trim()))
    const items = await api.fillResume({ jobId: state.view === 'result' ? state.job?.id : null, values: { ...structuredClone(editor.values), photo: '' }, fields: paths, answers })
    let applied = 0
    let asked = 0
    let next = editor.values
    for (const item of items) {
      if (item.action === 'apply' && item.newValue.trim()) {
        next = setPath(next, item.field, item.newValue)
        delete state.fill.questions[item.field]
        delete state.fill.answers[item.field]
        applied++
      } else if (item.action === 'ask') {
        state.fill.questions[item.field] = item.question || 'Qual informação devo usar aqui?'
        asked++
      }
    }
    if (applied) { commitValues(next); editorChanged(0) }
    toast([applied ? `${applied} campo(s) preenchido(s)` : '', asked ? `${asked} pergunta(s) para você responder` : ''].filter(Boolean).join(' e ') || 'A IA não sugeriu mudanças.')
  } catch (error) {
    toast(error.message, 'error')
  } finally {
    paths.forEach(path => state.fill.busy.delete(path))
    rerenderEditorView()
  }
}

let visualEditor = null

function solidPngDataUrl(widthMm, heightMm, color) {
  const scale = Math.min(4, 800 / Math.max(widthMm, heightMm))
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(widthMm * scale))
  canvas.height = Math.max(1, Math.round(heightMm * scale))
  const context = canvas.getContext('2d')
  context.fillStyle = color
  context.fillRect(0, 0, canvas.width, canvas.height)
  return canvas.toDataURL('image/png')
}

function closeTemplateEditor() {
  try { visualEditor?.instance.destroy() } catch {}
  visualEditor?.overlay.remove()
  visualEditor = null
}

async function openTemplateEditor() {
  const editor = state.editor
  if (!editor) return
  const template = state.templates[editor.layoutId]
  closeTemplateEditor()
  const host = h('div', { class: 'vp-forma-host' })
  const save = h('button', { class: 'primary', onClick: async () => {
    save.disabled = true
    try {
      const layout = visualEditor.instance.getEstruct()
      layout.name = template.layout.name
      const blocks = template.blocks ?? {}
      for (const field of layout.pages[0].fields) if (blocks[field.id]) field.source = solidPngDataUrl(field.width, field.height, blocks[field.id])
      const saved = await api.saveEditedTemplate({ baseId: template.id, layout, blocks })
      await loadTemplates()
      editor.layoutId = saved.id
      closeTemplateEditor()
      editorChanged(0)
      rerenderEditorView()
      toast(saved.id === template.id ? `Modelo “${saved.name}” salvo.` : `Salvo como “${saved.name}”. O modelo original continua na lista.`)
    } catch (error) {
      save.disabled = false
      toast(error.message, 'error')
    }
  } }, 'Salvar modelo')
  const overlay = h('div', { class: 'vp-forma-overlay' },
    h('div', { class: 'vp-forma-bar' },
      h('div', {}, h('strong', {}, `Editando: ${template.name}`), h('span', { class: 'hint' }, ' Arraste os campos, ajuste medidas e estilo no painel da direita. Os textos você edita no formulário do app.')),
      h('div', { class: 'row' }, h('button', { onClick: () => { if (confirm('Sair sem salvar as mudanças?')) closeTemplateEditor() } }, 'Cancelar'), save)),
    host)
  document.body.append(overlay)
  const values = await valuesForTemplate(template, { ...structuredClone(editor.values), photo: editor.includePhoto ? state.photo.dataUrl : '' })
  const instance = sdk.createEditor(host, { layout: structuredClone(template.layout), values, locale: 'pt-BR' })
  visualEditor = { instance, overlay }
}

function rerenderEditorView() {
  const main = document.getElementById('main')
  const scroll = main.scrollTop
  main.replaceChildren(state.view === 'result' ? resultView() : profileResumeView())
  main.scrollTop = scroll
  refreshEditorChrome(true)
}

async function rasterizeArt(art = []) {
  const images = {}
  for (const item of art) {
    try {
      const width = Math.max(1, Number(item.width) || 1)
      const height = Math.max(0.5, Number(item.height) || 1)
      const scale = width * height > 1500 ? 4 : 10
      const image = new Image()
      image.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(String(item.svg || ''))
      await image.decode()
      const canvas = document.createElement('canvas')
      canvas.width = Math.max(2, Math.round(width * scale))
      canvas.height = Math.max(2, Math.round(height * scale))
      canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height)
      images[item.id] = canvas.toDataURL('image/png')
    } catch {}
  }
  return images
}

let templateChat = null

function closeTemplateChat() {
  if (!templateChat) return
  for (const version of templateChat.versions) if (version.pdfUrl) URL.revokeObjectURL(version.pdfUrl)
  templateChat.overlay.remove()
  templateChat = null
}

async function openTemplateChat({ baseId = null } = {}) {
  const editor = state.editor
  if (!editor) return
  closeTemplateChat()
  templateChat = { id: `ia-${Date.now()}`, history: [], versions: [], index: -1, busy: false, overlay: null, baseName: '' }
  if (baseId) {
    try {
      const { spec, editable } = await api.templateSpec(baseId)
      if (editable) templateChat.id = baseId
      templateChat.copyOf = editable ? '' : state.templates[baseId]?.name ?? ''
      templateChat.baseName = state.templates[baseId]?.name ?? ''
      templateChat.history.push({ role: 'assistant', text: `Carreguei o modelo “${templateChat.baseName}”. Peça os ajustes que quiser.${editable ? '' : ' Ao salvar, ele vira um modelo novo seu; o original continua na lista.'}` })
      await addTemplateVersion(spec, [])
    } catch (error) {
      toast(error.message, 'error')
    }
  }
  templateChat.overlay = h('div', { class: 'tc-overlay' })
  document.body.append(templateChat.overlay)
  renderTemplateChat()
}

async function addTemplateVersion(spec, previousProblems) {
  const chat = templateChat
  const images = await rasterizeArt(spec.art)
  const { template, problems } = await api.compileTemplate({ spec, images, id: chat.id })
  let pdfUrl = ''
  let pages = 0
  if (!problems.some(problem => problem.startsWith('Falta um campo'))) {
    try {
      const values = await valuesForTemplate(template, structuredClone(state.editor.values))
      const composed = await composeResume(sdk, template, values, { includePhoto: state.editor.includePhoto || Boolean(state.photo.dataUrl) })
      pages = composed.pages
      if (pages > 1) problems.push(`Com os seus dados o modelo ocupou ${pages} páginas; precisa caber em uma.`)
      if (composed.overflows.length) problems.push(`Texto cortado em: ${composed.overflows.map(item => item.label).join(', ')}. Aumente esses campos ou reduza a fonte.`)
      pdfUrl = URL.createObjectURL(await sdk.generatePDF(composed.layout, values))
    } catch (error) {
      problems.push(error.message)
    }
  }
  chat.versions = chat.versions.slice(0, chat.index + 1)
  chat.versions.push({ spec, template, problems, pdfUrl, pages })
  chat.index = chat.versions.length - 1
  return { template, problems }
}

async function sendTemplateChat(text, previousErrors = '') {
  const chat = templateChat
  const message = text.trim()
  if (!chat || chat.busy || (!message && !previousErrors)) return
  const current = chat.versions[chat.index]
  chat.history.push({ role: 'user', text: message || 'Corrija os problemas apontados.' })
  chat.busy = true
  renderTemplateChat()
  try {
    const result = await api.designTemplate({ request: message || 'Corrija os problemas da última versão.', currentSpec: current?.spec ?? null, history: chat.history.slice(0, -1), previousErrors })
    const { problems } = await addTemplateVersion(result.spec, previousErrors)
    chat.history.push({ role: 'assistant', text: result.spec.description || 'Pronto, veja a prévia.', problems })
  } catch (error) {
    chat.history.push({ role: 'assistant', text: `Não consegui: ${error.message}`, error: true })
  } finally {
    chat.busy = false
    renderTemplateChat()
  }
}

async function saveTemplateChat() {
  const chat = templateChat
  const current = chat?.versions[chat.index]
  if (!current) return
  if (current.problems.length && !confirm(`Esta versão tem problemas:\n\n${current.problems.join('\n')}\n\nSalvar mesmo assim?`)) return
  try {
    const request = chat.history.filter(turn => turn.role === 'user').map(turn => turn.text).join(' | ')
    const name = chat.copyOf && current.template.name === chat.copyOf ? `${chat.copyOf} (personalizado)` : current.template.name
    const saved = await api.saveTemplate({ ...current.template, name, origin: 'ai', request })
    await loadTemplates()
    if (state.editor) { state.editor.layoutId = saved.id; editorChanged(0) }
    closeTemplateChat()
    rerenderEditorView()
    toast(`Modelo “${saved.name}” salvo e aplicado.`)
  } catch (error) {
    toast(error.message, 'error')
  }
}

function renderTemplateChat() {
  const chat = templateChat
  if (!chat) return
  const current = chat.versions[chat.index]
  const suggestions = ['Premium em azul-marinho, foto redonda à esquerda numa coluna em degradê, ícones nas seções', 'Minimalista elegante, uma coluna, cabeçalho em onda verde e títulos em pílula', 'Moderno com arte orgânica no canto, coluna lateral em cartão arredondado, tons terrosos']
  const input = h('textarea', { rows: 3, placeholder: chat.versions.length ? 'Peça um ajuste: "foto à esquerda", "mais verde", "nome maior", "tire os ícones"…' : 'Descreva o modelo que você quer…', onKeydown: event => { if (event.key === 'Enter' && !event.shiftKey) { event.preventDefault(); sendTemplateChat(input.value) } } })
  const log = h('div', { class: 'chat-log' },
    chat.history.length ? chat.history.map(turn => h('div', { class: `bubble ${turn.role} ${turn.error ? 'error' : ''}` }, h('p', {}, turn.text),
      turn.problems?.length ? h('div', { class: 'bubble-problems' }, h('strong', {}, 'Problemas encontrados:'), h('ul', {}, turn.problems.map(problem => h('li', {}, problem))),
        h('button', { class: 'small', disabled: chat.busy, onClick: () => sendTemplateChat('', turn.problems.join('\n')) }, 'Pedir correção à IA')) : null))
      : h('div', { class: 'chat-empty' }, h('strong', {}, 'Crie o seu modelo conversando'), h('p', { class: 'muted' }, 'Descreva o estilo. A IA desenha um modelo premium com arte, foto redonda e tipografia caprichada, e a prévia aparece ao lado com os seus dados. Depois peça ajustes até ficar do seu jeito. Cada mensagem é uma chamada paga.'),
        h('div', { class: 'chips' }, suggestions.map(text => h('button', { class: 'chip-button', onClick: () => sendTemplateChat(text) }, text)))),
    chat.busy ? h('div', { class: 'bubble assistant typing' }, h('p', {}, 'Desenhando o modelo…')) : null)
  chat.overlay.replaceChildren(
    h('div', { class: 'tc-bar' },
      h('div', {}, h('strong', {}, chat.baseName ? `Ajustar com IA: ${chat.baseName}` : 'Criar modelo com IA'), h('span', { class: 'hint' }, current ? ` · versão ${chat.index + 1} de ${chat.versions.length}${current.pages ? ` · ${current.pages} página(s)` : ''}` : '')),
      h('div', { class: 'row' },
        h('button', { class: 'icon', title: 'Versão anterior', disabled: chat.index <= 0, onClick: () => { chat.index--; renderTemplateChat() } }, '↶'),
        h('button', { class: 'icon', title: 'Próxima versão', disabled: chat.index >= chat.versions.length - 1, onClick: () => { chat.index++; renderTemplateChat() } }, '↷'),
        h('button', { onClick: () => { if (!chat.versions.length || confirm('Fechar sem salvar este modelo?')) closeTemplateChat() } }, 'Fechar'),
        h('button', { class: 'primary', disabled: !current || chat.busy, onClick: saveTemplateChat }, 'Salvar modelo'))),
    h('div', { class: 'tc-body' },
      h('aside', { class: 'tc-chat' }, log,
        h('div', { class: 'chat-input' }, input, h('button', { class: 'primary', disabled: chat.busy, onClick: () => sendTemplateChat(input.value) }, chat.versions.length ? 'Ajustar' : 'Criar'))),
      h('main', { class: 'tc-preview' },
        current?.pdfUrl ? h('iframe', { class: 'preview', title: 'Prévia do modelo', src: `${current.pdfUrl}#toolbar=0&navpanes=0&view=FitH` })
          : h('div', { class: 'letter-empty' }, h('strong', {}, current ? 'Sem prévia para esta versão' : 'A prévia aparece aqui'), h('p', { class: 'muted' }, current ? 'Veja os problemas no chat e peça a correção.' : 'Ela usa o seu currículo de verdade, então você já vê como vai ficar.')))))
  const logNode = chat.overlay.querySelector('.chat-log')
  logNode.scrollTop = logNode.scrollHeight
  if (!chat.busy) chat.overlay.querySelector('.chat-input textarea')?.focus()
}

function aiTemplateCard() {
  const editor = state.editor
  const current = editor ? state.templates[editor.layoutId] : null
  return h('div', { class: 'side-section ai-template-entry' },
    h('p', { class: 'hint' }, 'Converse com a IA para criar um modelo premium: arte com degradês, ondas e ícones, foto redonda e tipografia caprichada. A prévia usa os seus dados e você ajusta até ficar do seu jeito.'),
    h('div', { class: 'row' },
      h('button', { class: 'primary', onClick: () => openTemplateChat() }, 'Abrir chat de criação'),
      current ? h('button', { onClick: () => openTemplateChat({ baseId: current.id }) }, `Ajustar “${current.name}” com IA`) : null))
}

const WORKLOG_PLACEHOLDER = [
  'Escreva aqui tudo o que você já fez, sem se preocupar com tamanho ou formato. A IA escolhe o que importa para cada vaga.',
  '',
  'Exemplos do que vale colocar:',
  '- Empresas e cargos, com período e o que você fazia no dia a dia',
  '- Projetos (do trabalho, freelas, pessoais, faculdade): problema, o que você construiu, tecnologias, resultado',
  '- Números: usuários, tempo economizado, performance, receita, tamanho do time',
  '- Tecnologias e ferramentas que já usou de verdade, e onde',
  '- Cursos, certificações, faculdade, idiomas e nível',
  '- Premiações, palestras, open source, voluntariado'
].join('\n')

let workLogTimer
function workLogCard() {
  const status = h('span', { class: 'hint' }, state.workLog ? `${state.workLog.length.toLocaleString('pt-BR')} caracteres salvos` : 'Nada salvo ainda')
  const save = async text => {
    try { state.workLog = await api.saveWorkLog(text); status.textContent = `Salvo · ${state.workLog.length.toLocaleString('pt-BR')} caracteres` } catch (error) { toast(error.message, 'error') }
  }
  const area = h('textarea', { class: 'worklog', rows: 16, placeholder: WORKLOG_PLACEHOLDER, value: state.workLog ?? '', onInput: event => {
    status.textContent = 'Salvando…'
    clearTimeout(workLogTimer)
    const text = event.target.value
    workLogTimer = setTimeout(() => save(text), 900)
  } })
  return card('Tudo o que já fiz',
    h('p', { class: 'muted' }, 'Seu banco completo de experiências, projetos, tecnologias, resultados, cursos e idiomas. Pode ser bem maior que o currículo. A IA usa este texto como fonte de fatos ao refazer o currículo para cada vaga, ao rodar o teste e ao preencher campos; ela escolhe o que é relevante e não inventa nada além disso.'),
    area,
    h('div', { class: 'row' }, status, h('span', { class: 'hint' }, 'Salva sozinho enquanto você digita. Fica só neste computador.')))
}

function photoCard() {
  const input = h('input', { type: 'file', accept: 'image/png,image/jpeg,image/webp', hidden: true, onChange: event => {
    const file = event.target.files?.[0]
    if (file) guard('photo', async () => { state.photo = await api.savePhoto({ dataUrl: await squareJpeg(file), include: true }); toast('Foto salva.') })
  } })
  return card('Foto de perfil',
    h('div', { class: 'photo-row' },
      state.photo.dataUrl ? h('img', { class: 'photo', src: state.photo.dataUrl, alt: 'Foto de perfil' }) : h('div', { class: 'photo placeholder' }, 'Sem foto'),
      h('div', {},
        h('div', { class: 'row' }, input,
          h('button', { onClick: () => input.click() }, state.photo.dataUrl ? 'Trocar foto' : 'Escolher foto'),
          state.photo.dataUrl ? h('button', { class: 'ghost', onClick: () => guard('photo', async () => { state.photo = await api.savePhoto({ dataUrl: '', include: false }) }) }, 'Remover') : null),
        h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: state.photo.include, disabled: !state.photo.dataUrl, onChange: event => guard('photo', async () => { state.photo = await api.savePhoto({ ...state.photo, include: event.target.checked }) }) }), 'Incluir a foto no PDF por padrão'),
        h('p', { class: 'hint' }, 'A imagem é recortada em quadrado e convertida para JPEG. Você ainda pode ligar ou desligar a foto em cada currículo.'))))
}

async function squareJpeg(file) {
  const url = URL.createObjectURL(file)
  try {
    const image = await new Promise((resolve, reject) => { const img = new Image(); img.onload = () => resolve(img); img.onerror = () => reject(new Error('Não foi possível ler esta imagem.')); img.src = url })
    const side = Math.min(image.naturalWidth, image.naturalHeight)
    const size = Math.min(600, side)
    const canvas = document.createElement('canvas')
    canvas.width = size
    canvas.height = size
    const context = canvas.getContext('2d')
    context.fillStyle = '#ffffff'
    context.fillRect(0, 0, size, size)
    context.drawImage(image, (image.naturalWidth - side) / 2, (image.naturalHeight - side) / 2, side, side, 0, 0, size, size)
    return canvas.toDataURL('image/jpeg', 0.88)
  } finally {
    URL.revokeObjectURL(url)
  }
}

function jobView() {
  const company = h('input', { placeholder: 'Empresa (opcional)', value: state.jobDraft.company, onInput: event => { state.jobDraft.company = event.target.value } })
  const description = h('textarea', { rows: 18, placeholder: 'Cole aqui a descrição completa da vaga: responsabilidades, requisitos, diferenciais…', value: state.jobDraft.description, onInput: event => { state.jobDraft.description = event.target.value } })
  const blocked = !state.settings.hasKey ? `Cadastre a chave do ${state.settings.providers[state.settings.provider].label} em Configurações.` : !state.profile ? 'Configure seu perfil antes de analisar vagas.' : ''
  return h('div', { class: 'page' },
    h('header', { class: 'page-header' }, h('h1', {}, 'Nova vaga'), h('p', {}, 'A IA pega o seu currículo atual, analisa contra esta vaga e o refaz sob medida, sem inventar nada. Você também recebe a aderência e a preparação para a entrevista.')),
    blocked ? h('p', { class: 'warning' }, blocked, ' ', h('a', { href: '#', onClick: event => { event.preventDefault(); go(!state.settings.hasKey ? 'settings' : 'profile') } }, 'Ir agora')) : null,
    card(null, company, description,
      h('div', { class: 'row' },
        h('button', { class: 'primary', disabled: Boolean(blocked) || state.busy.analyze, onClick: () => guard('analyze', async () => {
          const record = await api.analyzeJob({ jobDescription: state.jobDraft.description, company: state.jobDraft.company })
          state.history = await api.listJobs()
          state.jobDraft = { company: '', description: '' }
          showJob(record)
        }) }, state.busy.analyze ? 'Analisando… (pode levar alguns minutos)' : 'Analisar vaga'),
        state.busy.analyze ? h('button', { class: 'ghost', onClick: () => api.cancel('job') }, 'Cancelar') : null,
        h('span', { class: 'hint' }, `${state.settings.providers[state.settings.provider].label} · ${state.settings.model}`))))
}

async function openJob(id) {
  await guard('openJob', async () => showJob(await api.getJob(id)))
}

function showJob(record) {
  state.job = record
  state.letter = null
  state.jobTab = 'fit'
  state.editor = null
  state.view = 'result'
}

function scoreClass(score) {
  return score >= 75 ? 'good' : score >= 50 ? 'mid' : 'low'
}

function resultView() {
  const { analysis } = state.job
  const tabs = [['fit', 'Aderência'], ['resume', 'Currículo para esta vaga'], ['letter', 'Carta de apresentação'], ['interview', 'Entrevista']]
  const body = { fit: fitTab, resume: jobResumeTab, letter: letterTab, interview: interviewTab }[state.jobTab]()
  return h('div', { class: ['resume', 'letter'].includes(state.jobTab) ? 'page studio-page' : 'page result-page' },
    h('header', { class: 'page-header result-header' },
      h('div', {}, h('h1', {}, analysis.jobTitle || 'Vaga'), h('p', {}, [analysis.companyName || state.job.company, new Date(state.job.createdAt).toLocaleString('pt-BR'), state.job.model].filter(Boolean).join(' · '))),
      h('div', { class: `score ${scoreClass(analysis.fit.score)}` }, h('b', {}, `${analysis.fit.score}%`), h('span', {}, 'aderência'))),
    h('div', { class: 'tabs' }, tabs.map(([id, label]) => h('button', { class: state.jobTab === id ? 'active' : '', onClick: () => { state.jobTab = id; state.editor = id === 'resume' ? state.editor : null; document.getElementById('main').replaceChildren(resultView()); if (id === 'letter') refreshLetterChrome(true) } }, label)),
      h('button', { class: 'ghost small', onClick: () => { state.jobDraft = { company: state.job.company, description: state.job.jobDescription }; go('job') } }, 'Refazer análise')),
    body)
}

function groupedHistory() {
  const groups = new Map()
  for (const item of state.history) {
    const key = `${(item.title || '').trim().toLowerCase()}|${(item.company || '').trim().toLowerCase()}`
    if (!groups.has(key)) groups.set(key, { ...item, ids: [item.id] })
    else groups.get(key).ids.push(item.id)
  }
  return [...groups.values()]
}

async function deleteJobs(ids, label) {
  if (!confirm(ids.length > 1 ? `Apagar as ${ids.length} análises de “${label}”?` : `Apagar a análise de “${label}”?`)) return
  await guard('deleteJob', async () => {
    for (const id of ids) await api.deleteJob(id)
    state.history = await api.listJobs()
    if (state.job && ids.includes(state.job.id)) { state.job = null; state.editor = null; state.view = 'job' }
    toast('Análise apagada.')
  })
}

function renderHistory() {
  const list = document.getElementById('history')
  const groups = groupedHistory()
  list.replaceChildren(...(groups.length ? groups.map(item => {
    const active = state.view === 'result' && item.ids.includes(state.job?.id)
    const title = item.title || 'Vaga'
    return h('li', { class: `history-item ${active ? 'active' : ''}`, title: `${title}${item.company ? ` · ${item.company}` : ''}` },
      h('button', { class: 'history-open', onClick: () => openJob(item.ids[0]) },
        h('span', { class: 'history-text' }, h('strong', {}, title), h('span', {}, item.company || 'Empresa não informada', item.ids.length > 1 ? ` · ${item.ids.length} análises` : '')),
        item.score !== null ? h('span', { class: `history-score ${scoreClass(item.score)}` }, `${item.score}%`) : null),
      h('button', { class: 'history-delete', title: item.ids.length > 1 ? 'Apagar análises desta vaga' : 'Apagar análise', onClick: event => { event.stopPropagation(); deleteJobs(item.ids, title) } }, '×'))
  }) : [h('li', { class: 'empty' }, 'Nenhuma vaga ainda.')]))
}

function fitTab() {
  const { fit, currentResume } = state.job.analysis
  const order = { alta: 0, 'média': 1, baixa: 2 }
  const gaps = [...fit.gaps].sort((a, b) => (order[a.severity] ?? 3) - (order[b.severity] ?? 3))
  const counts = gaps.reduce((total, gap) => ({ ...total, [gap.severity]: (total[gap.severity] ?? 0) + 1 }), {})
  const severityClass = severity => (severity === 'alta' ? 'low' : severity === 'média' ? 'mid' : 'good')
  const keywords = state.job.review?.keywords ?? []
  const present = keywords.length ? keywordCoverage(state.job.resumeState?.values ?? {}, keywords).items.filter(item => item.present).map(item => item.term) : []
  return h('div', { class: 'fit' },
    h('section', { class: 'fit-hero' },
      h('div', { class: `fit-ring ${scoreClass(fit.score)}`, style: `--value:${Math.max(0, Math.min(100, fit.score))}` }, h('b', {}, `${fit.score}%`), h('span', {}, 'aderência')),
      h('div', { class: 'fit-summary' },
        h('p', { class: 'fit-verdict' }, fit.verdict),
        h('div', { class: 'fit-stats' },
          h('span', { class: 'stat good' }, h('b', {}, fit.strengths.length), ' pontos fortes'),
          counts.alta ? h('span', { class: 'stat low' }, h('b', {}, counts.alta), ' lacunas críticas') : null,
          counts['média'] ? h('span', { class: 'stat mid' }, h('b', {}, counts['média']), ' lacunas médias') : null,
          counts.baixa ? h('span', { class: 'stat good' }, h('b', {}, counts.baixa), ' lacunas leves') : null,
          currentResume ? h('span', { class: 'stat' }, 'currículo original ', h('b', {}, `${currentResume.score}/100`)) : null),
        h('div', { class: 'row' },
          h('button', { class: 'primary', onClick: () => { state.jobTab = 'resume'; document.getElementById('main').replaceChildren(resultView()) } }, 'Abrir currículo para esta vaga'),
          h('button', { onClick: () => { state.jobTab = 'interview'; state.editor = null; document.getElementById('main').replaceChildren(resultView()) } }, 'Preparar entrevista')))),
    fit.missingKeywords.length || present.length ? h('section', { class: 'fit-keywords' },
      h('h3', {}, 'Palavras-chave da vaga'),
      h('div', { class: 'chips' },
        present.map(term => h('span', { class: 'chip kw present' }, '✓ ', term)),
        fit.missingKeywords.map(term => h('span', { class: 'chip kw missing' }, '+ ', term))),
      h('p', { class: 'hint' }, present.length ? 'Verde: já está no currículo para esta vaga. Tracejado: a vaga pede e o seu perfil não mostra.' : 'Termos que a vaga pede e o seu perfil não mostra. Rode a Revisão no currículo para ver também os que já estão presentes.')) : null,
    h('div', { class: 'fit-columns' },
      h('section', { class: 'fit-panel' },
        h('header', {}, h('h2', {}, 'Pontos fortes'), h('span', { class: 'count good' }, fit.strengths.length)),
        h('ul', { class: 'fit-list' }, fit.strengths.map(item => h('li', {}, h('details', {}, h('summary', {}, h('span', { class: 'dot good' }), h('strong', {}, item.point)), h('p', {}, item.evidence)))))),
      h('section', { class: 'fit-panel' },
        h('header', {}, h('h2', {}, 'Lacunas'), h('span', { class: 'count low' }, gaps.length), h('span', { class: 'hint' }, 'ordenadas por prioridade')),
        h('ul', { class: 'fit-list' }, gaps.map((item, index) => h('li', {}, h('details', { open: index === 0 && item.severity === 'alta' }, h('summary', {}, h('span', { class: `tag ${severityClass(item.severity)}` }, item.severity), h('strong', {}, item.gap)), h('p', {}, h('b', {}, 'Como mitigar: '), item.mitigation))))))))
}

function interviewText() {
  const { interview, jobTitle } = state.job.analysis
  return [
    `# Preparação: ${jobTitle}`, '', '## Perguntas prováveis',
    ...interview.questions.flatMap((item, index) => [`${index + 1}. ${item.question}`, `   Por que perguntam: ${item.why}`, `   Como responder: ${item.answer}`, '']),
    '## Temas para estudar', ...interview.studyTopics.map(item => `- ${item.topic}: ${item.why} Como estudar: ${item.howToStudy}`), '',
    `## Projeto rápido: ${interview.quickProject.title}`, interview.quickProject.goal, ...interview.quickProject.steps.map((step, index) => `${index + 1}. ${step}`), `Entrega: ${interview.quickProject.deliverable}`, '',
    '## Perguntas para fazer ao entrevistador', ...interview.questionsToAsk.map(item => `- ${item}`)
  ].join('\n')
}

function interviewTab() {
  const { interview } = state.job.analysis
  const project = interview.quickProject
  return h('div', { class: 'stack' },
    h('div', { class: 'row end' }, h('button', { onClick: async () => { await navigator.clipboard.writeText(interviewText()); toast('Preparação copiada.') } }, 'Copiar tudo como texto')),
    card('Perguntas prováveis', h('div', { class: 'questions' }, interview.questions.map((item, index) => h('details', {},
      h('summary', {}, h('span', { class: 'number' }, index + 1), item.question),
      h('p', { class: 'muted' }, h('b', {}, 'Por que perguntam: '), item.why),
      h('div', { class: 'answer' }, item.answer))))),
    h('div', { class: 'grid-2' },
      card('Temas para estudar', h('ul', { class: 'items' }, interview.studyTopics.map(item => h('li', {}, h('strong', {}, item.topic), h('p', { class: 'muted' }, item.why), h('p', {}, item.howToStudy))))),
      card(`Projeto rápido: ${project.title}`, h('p', {}, project.goal),
        project.coversGaps.length ? h('div', { class: 'chips' }, project.coversGaps.map(gap => h('span', { class: 'chip' }, gap))) : null,
        h('ol', { class: 'steps' }, project.steps.map(step => h('li', {}, step))),
        h('p', {}, h('b', {}, 'Entrega: '), project.deliverable))),
    card('Perguntas para você fazer', h('ul', { class: 'items' }, interview.questionsToAsk.map(item => h('li', {}, item)))))
}

function openProfileResume() {
  state.editor = null
  state.view = 'profileResume'
  render()
}

function profileResumeView() {
  return h('div', { class: 'page studio-page' },
    h('header', { class: 'page-header' }, h('h1', {}, 'Currículo geral'), h('p', {}, 'Montado direto do perfil, sem IA. Para o currículo refeito sob medida, analise uma vaga em Nova vaga.')),
    resumeEditor({ key: 'profile', resume: resumeFromProfile(state.profile), language: 'pt', saved: null, jobTitle: '' }))
}

function commitValues(next) {
  const editor = state.editor
  if (!editor) return
  editor.undo.push(structuredClone(editor.values))
  if (editor.undo.length > 100) editor.undo.shift()
  editor.redo = []
  editor.values = next
}

function undoValues() {
  const editor = state.editor
  if (!editor?.undo.length) return
  editor.redo.push(structuredClone(editor.values))
  editor.values = editor.undo.pop()
  editorChanged(0)
  rerenderEditorView()
}

function redoValues() {
  const editor = state.editor
  if (!editor?.redo.length) return
  editor.undo.push(structuredClone(editor.values))
  editor.values = editor.redo.pop()
  editorChanged(0)
  rerenderEditorView()
}

function markSuggestionDone(testIndex, index) {
  const retests = structuredClone(state.job.retests ?? [])
  retests[testIndex].suggestions[index].done = true
  state.job = { ...state.job, retests }
}

function applySuggestion(testIndex, index, value) {
  const editor = state.editor
  const item = state.job.retests[testIndex].suggestions[index]
  if (!editor || !item.field) return
  commitValues(setPath(editor.values, item.field, value))
  markSuggestionDone(testIndex, index)
  editorChanged(0)
  rerenderEditorView()
  toast('Mudança aplicada no currículo. Refaça o teste para ver a nota nova.')
}

async function runRetest() {
  if (state.busy.retest || !state.editor) return
  state.busy.retest = true
  rerenderEditorView()
  try {
    const values = { ...structuredClone(state.editor.values), photo: '' }
    const updated = await api.retestJob({ id: state.job.id, values })
    state.job = { ...state.job, retests: updated.retests, resumeState: { layoutId: state.editor.layoutId, includePhoto: state.editor.includePhoto, values } }
    await api.saveJob(state.job)
    toast(`Nota nova: ${updated.retests.at(-1).score} de 100.`)
  } catch (error) {
    toast(error.message, 'error')
  } finally {
    state.busy.retest = false
    rerenderEditorView()
  }
}

function suggestionItem(item, testIndex, index) {
  const label = FIELD_LABELS[item.field] ?? item.field
  if (item.action === 'apply') return h('li', { class: `suggestion ${item.done ? 'done' : ''}` },
    h('div', { class: 'suggestion-head' }, h('div', {}, h('strong', {}, item.issue), h('p', { class: 'muted' }, item.fix)),
      h('button', { class: item.done ? 'small' : 'primary small', disabled: item.done, onClick: () => applySuggestion(testIndex, index, item.newValue) }, item.done ? 'Aplicado' : 'Aplicar')),
    h('details', {}, h('summary', {}, `Ver novo texto de ${label}`), h('div', { class: 'answer' }, item.newValue)))
  if (item.action === 'ask') {
    const input = h('textarea', { rows: 2, placeholder: 'Sua resposta' })
    return h('li', { class: `suggestion ${item.done ? 'done' : ''}` },
      h('strong', {}, item.issue), h('p', { class: 'muted' }, item.fix),
      item.done ? h('p', { class: 'hint' }, 'Adicionado ao currículo.') : h('div', { class: 'ask' }, h('label', {}, item.question), input,
        h('button', { class: 'primary small', onClick: () => {
          const answer = input.value.trim()
          if (!answer) { toast('Escreva a resposta antes de adicionar.', 'error'); return }
          const current = String(getPath(state.editor?.values ?? {}, item.field) ?? '').trim()
          applySuggestion(testIndex, index, current ? `${current}\n${answer}` : answer)
        } }, `Adicionar em ${label}`)))
  }
  return h('li', { class: 'suggestion' }, h('strong', {}, item.issue), h('p', { class: 'muted' }, item.fix))
}

function testPanel() {
  const current = state.job.analysis.currentResume
  const tests = state.job.retests ?? []
  const latest = tests.at(-1)
  const testIndex = tests.length - 1
  const pending = latest ? latest.suggestions.filter(item => item.action !== 'info' && !item.done).length : 0
  const applied = latest ? latest.suggestions.filter(item => item.done).length : 0
  const steps = [...(current ? [{ score: current.score, label: 'original' }] : []), ...tests.map((test, index) => ({ score: test.score, label: `teste ${index + 1}` }))]
  const list = items => h('ul', { class: 'items' }, items.map(item => h('li', {}, h('strong', {}, item.issue), h('p', { class: 'muted' }, item.fix))))
  return h('div', { class: 'side-section' },
    h('p', { class: 'muted' }, 'A IA dá a nota do currículo como está agora contra esta vaga e diz o que mudar, com um botão para aplicar cada mudança.'),
    steps.length ? h('div', { class: 'score-trail' }, steps.map((step, index) => [index ? h('span', { class: 'arrow' }, '→') : null, h('div', { class: `score ${scoreClass(step.score)}` }, h('b', {}, step.score), h('span', {}, step.label))])) : null,
    h('p', {}, latest ? latest.verdict : current ? current.verdict : ''),
    h('div', { class: 'row' },
      h('button', { class: !latest || applied ? 'primary' : '', disabled: state.busy.retest, onClick: runRetest }, state.busy.retest ? 'Testando…' : latest ? 'Refazer o teste' : 'Testar contra a vaga'),
      state.busy.retest ? h('button', { class: 'ghost', onClick: () => api.cancel('retest') }, 'Cancelar') : null,
      latest ? h('span', { class: 'hint' }, `${applied} aplicada(s), ${pending} pendente(s)`) : null),
    latest ? h('ul', { class: 'items suggestions' }, latest.suggestions.map((item, index) => suggestionItem(item, testIndex, index))) : null,
    current?.changes?.length || current?.atsIssues?.length ? h('details', {}, h('summary', {}, `Já mudado na versão refeita (${(current.changes?.length ?? 0) + (current.atsIssues?.length ?? 0)})`), list([...(current.changes ?? []), ...(current.atsIssues ?? [])])) : null)
}

function jobResumeTab() {
  const { analysis } = state.job
  return resumeEditor({ key: state.job.id, resume: analysis.resume, language: analysis.language, saved: state.job.resumeState ?? null, jobTitle: analysis.jobTitle, hasJob: true })
}

function ensureEditor(source) {
  if (state.editor?.key === source.key) return state.editor
  state.fill = { busy: new Set(), questions: {}, answers: {} }
  const saved = source.saved
  const base = buildValues({ profile: state.profile, resume: source.resume, language: source.language, photo: state.photo.dataUrl })
  state.editor = {
    key: source.key,
    hasJob: Boolean(source.hasJob),
    jobTitle: source.jobTitle,
    layoutId: saved?.layoutId && state.templates[saved.layoutId] ? saved.layoutId : state.templates.classico ? 'classico' : state.templateOrder[0],
    includePhoto: saved?.includePhoto ?? state.photo.include,
    values: saved?.values ? { ...structuredClone(saved.values), photo: state.photo.dataUrl } : base,
    review: source.hasJob ? state.job.review ?? null : null,
    chat: source.hasJob ? state.job.chat ?? [] : [],
    side: source.hasJob && !(state.job.chat ?? []).length ? 'assistant' : 'content',
    undo: [],
    redo: [],
    typing: null,
    pdfUrl: '',
    result: null,
    error: '',
    generating: false,
    pending: false
  }
  queuePreview(0)
  return state.editor
}

let previewTimer
function queuePreview(delay = 700) {
  clearTimeout(previewTimer)
  previewTimer = setTimeout(() => updatePreview(), delay)
}

async function compose(editor) {
  const template = state.templates[editor.layoutId]
  const values = await valuesForTemplate(template, structuredClone(editor.values))
  const composed = await composeResume(sdk, template, values, { includePhoto: editor.includePhoto })
  const blob = await sdk.generatePDF(composed.layout, values)
  return { ...composed, blob }
}

async function updatePreview() {
  const editor = state.editor
  if (!editor) return
  if (editor.generating) { editor.pending = true; return }
  editor.generating = true
  editor.pending = false
  refreshEditorChrome()
  try {
    const result = await compose(editor)
    if (state.editor !== editor) return
    if (editor.pdfUrl) URL.revokeObjectURL(editor.pdfUrl)
    editor.pdfUrl = URL.createObjectURL(result.blob)
    editor.result = { pages: result.pages, overflows: result.overflows }
    editor.error = ''
  } catch (error) {
    editor.error = error.message
  } finally {
    editor.generating = false
    if (state.editor === editor) {
      refreshEditorChrome(true)
      if (editor.pending) queuePreview(0)
    }
  }
}

let persistTimer
function persistEditor() {
  const editor = state.editor
  if (!editor || !state.job || editor.key !== state.job.id) return
  clearTimeout(persistTimer)
  persistTimer = setTimeout(async () => {
    const values = { ...structuredClone(editor.values), photo: '' }
    state.job = { ...state.job, resumeState: { layoutId: editor.layoutId, includePhoto: editor.includePhoto, values }, review: editor.review, chat: editor.chat.slice(-40) }
    try { await api.saveJob(state.job) } catch (error) { toast(error.message, 'error') }
  }, 800)
}

function editorChanged(previewDelay) {
  persistEditor()
  queuePreview(previewDelay)
  refreshEditorChrome()
}

function openIssues(editor) {
  return (editor.review?.issues ?? []).map((issue, index) => ({ ...issue, index })).filter(issue => issueIsOpen(editor.values, issue))
}

function coverage(editor) {
  return keywordCoverage(editor.values, editor.review?.keywords ?? [])
}

async function runProofread() {
  const editor = state.editor
  if (!editor || state.busy.proofread) return
  state.busy.proofread = true
  editor.side = 'review'
  rerenderEditorView()
  try {
    const result = await api.proofreadResume({ jobId: editor.hasJob ? state.job.id : null, values: { ...structuredClone(editor.values), photo: '' } })
    editor.review = { ...result, issues: result.issues.map(issue => ({ ...issue, done: false })) }
    persistEditor()
    const open = openIssues(editor).length
    toast(open ? `${open} ponto(s) para corrigir.` : 'Nenhum erro encontrado.')
  } catch (error) {
    toast(error.message, 'error')
  } finally {
    state.busy.proofread = false
    rerenderEditorView()
  }
}

function applyReviewIssue(index) {
  const editor = state.editor
  const issue = editor.review.issues[index]
  const result = applyIssue(editor.values, issue)
  if (!result.ok) { toast('Esse trecho já foi alterado. Rode a revisão de novo.', 'error'); return false }
  commitValues(result.values)
  editor.review.issues[index] = { ...issue, done: true }
  return true
}

function dismissReviewIssue(index) {
  const editor = state.editor
  editor.review.issues[index] = { ...editor.review.issues[index], done: true }
  persistEditor()
  rerenderEditorView()
}

function reviewPanel() {
  const editor = state.editor
  const open = openIssues(editor)
  const keywordState = coverage(editor)
  const kindClass = { ortografia: 'low', 'gramática': 'low', 'pontuação': 'mid', datas: 'mid', verbo: 'mid', 'repetição': 'mid', 'bullet fraco': 'accent', 'consistência': 'accent', clareza: 'accent' }
  return h('div', { class: 'side-section' },
    h('div', { class: 'row' },
      h('button', { class: editor.review ? '' : 'primary', disabled: state.busy.proofread, onClick: runProofread }, state.busy.proofread ? 'Revisando…' : editor.review ? 'Revisar de novo' : 'Revisar currículo'),
      state.busy.proofread ? h('button', { class: 'ghost', onClick: () => api.cancel('proofread') }, 'Cancelar') : null,
      open.length > 1 ? h('button', { onClick: () => { let applied = 0; for (const issue of open) if (applyReviewIssue(issue.index)) applied++; editorChanged(0); rerenderEditorView(); toast(`${applied} correção(ões) aplicada(s).`) } }, `Aplicar todas (${open.length})`) : null),
    !editor.review ? h('p', { class: 'muted' }, 'A IA procura erros de ortografia, gramática, datas, verbos, repetições e bullets fracos, e lista as palavras-chave da vaga para medir a aderência ATS. Nada muda sem você clicar em aplicar.') : null,
    editor.review && editor.hasJob ? h('div', { class: 'ats-box' },
      h('div', { class: 'ats-head' }, h('div', { class: `score ${scoreClass(keywordState.score ?? 0)}` }, h('b', {}, `${keywordState.score ?? 0}%`), h('span', {}, 'ATS')), h('p', { class: 'muted' }, 'Peso das palavras-chave da vaga que aparecem no currículo. Atualiza enquanto você edita.')),
      h('div', { class: 'chips' }, keywordState.items.map(item => h('span', { class: `chip kw ${item.present ? 'present' : 'missing'} imp-${item.importance}`, title: item.present ? 'Presente no currículo' : 'Faltando no currículo' }, item.present ? '✓ ' : '+ ', item.term))),
      keywordState.items.some(item => !item.present) ? h('p', { class: 'hint' }, 'Para incluir uma palavra que falta, peça ao Assistente, por exemplo: "inclua Docker nas competências se eu tiver experiência". Ele não inventa.') : null) : null,
    editor.review ? h('div', {}, h('h3', {}, open.length ? `Correções (${open.length})` : 'Sem correções pendentes'),
      h('ul', { class: 'issues' }, open.map(issue => h('li', { class: 'issue' },
        h('div', { class: 'issue-head' }, h('span', { class: `tag ${kindClass[issue.kind] ?? 'accent'}` }, issue.kind), h('span', { class: 'hint' }, FIELD_LABELS[issue.field] ?? issue.field)),
        h('p', { class: 'diff' }, h('del', {}, issue.original), ' → ', h('ins', {}, issue.replacement)),
        issue.explanation ? h('p', { class: 'hint' }, issue.explanation) : null,
        h('div', { class: 'row' },
          h('button', { class: 'primary small', onClick: () => { if (applyReviewIssue(issue.index)) { editorChanged(0); rerenderEditorView() } } }, 'Aplicar'),
          h('button', { class: 'ghost small', onClick: () => dismissReviewIssue(issue.index) }, 'Ignorar')))))) : null)
}

async function sendAssistant(text) {
  const editor = state.editor
  const message = text.trim()
  if (!editor || !message || state.busy.assistant) return
  editor.chat = [...editor.chat, { role: 'user', text: message }]
  state.busy.assistant = true
  editor.side = 'assistant'
  rerenderEditorView()
  try {
    const result = await api.assistantResume({ jobId: editor.hasJob ? state.job.id : null, values: { ...structuredClone(editor.values), photo: '' }, history: editor.chat.slice(0, -1), message })
    const edits = result.edits.filter(edit => FILLABLE.includes(edit.field) && edit.newValue.trim())
    if (edits.length) {
      let next = editor.values
      for (const edit of edits) next = setPath(next, edit.field, edit.newValue)
      commitValues(next)
      editorChanged(0)
    }
    editor.chat = [...editor.chat, { role: 'assistant', text: result.reply, fields: edits.map(edit => edit.field) }]
    persistEditor()
  } catch (error) {
    editor.chat = [...editor.chat, { role: 'assistant', text: `Não consegui: ${error.message}`, error: true }]
  } finally {
    state.busy.assistant = false
    rerenderEditorView()
    document.querySelector('.chat-input textarea')?.focus()
  }
}

function assistantPanel() {
  const editor = state.editor
  const suggestions = editor.hasJob
    ? ['Encurte o resumo e foque no que a vaga pede', 'Deixe os bullets com verbo de ação e resultado', 'Inclua as palavras-chave da vaga que eu comprovo', 'Reordene as competências pela importância para a vaga']
    : ['Encurte o resumo', 'Deixe os bullets com verbo de ação e resultado', 'Corrija o português do currículo inteiro']
  const input = h('textarea', { rows: 3, placeholder: 'Peça uma mudança. Ex.: "deixe o resumo em 3 linhas" ou "destaque minha experiência com AWS"', onKeydown: event => { if (event.key === 'Enter' && !event.shiftKey) { event.preventDefault(); sendAssistant(input.value) } } })
  return h('div', { class: 'side-section chat' },
    h('div', { class: 'chat-log' },
      editor.chat.length ? editor.chat.map(turn => h('div', { class: `bubble ${turn.role} ${turn.error ? 'error' : ''}` }, h('p', {}, turn.text),
        turn.fields?.length ? h('p', { class: 'bubble-meta' }, 'Alterado: ', turn.fields.map(field => FIELD_LABELS[field] ?? field).join(', '), ' · ', h('button', { class: 'link', onClick: undoValues }, 'desfazer')) : null))
        : h('div', { class: 'chat-empty' }, h('strong', {}, 'Assistente do currículo'), h('p', { class: 'muted' }, 'Peça mudanças em linguagem natural. Ele edita os campos usando só o que está no seu currículo, histórico e perfil, e você pode desfazer qualquer mudança.'),
          h('div', { class: 'chips' }, suggestions.map(text => h('button', { class: 'chip-button', onClick: () => sendAssistant(text) }, text)))),
      state.busy.assistant ? h('div', { class: 'bubble assistant typing' }, h('p', {}, 'Pensando…')) : null),
    h('div', { class: 'chat-input' }, input,
      h('button', { class: 'primary', disabled: state.busy.assistant, onClick: () => sendAssistant(input.value) }, 'Enviar')))
}

function contentPanel(source) {
  const editor = state.editor
  const template = state.templates[editor.layoutId]
  const rank = field => { const index = FIELD_ORDER.findIndex(prefix => field.path === prefix || field.path.startsWith(`${prefix}.`)); return index === -1 ? FIELD_ORDER.length : index }
  const fields = sdk.describeData(template.layout, editor.values).fields.filter(field => field.type === 'text').sort((a, b) => rank(a) - rank(b))
  const issuesByField = openIssues(editor).reduce((map, issue) => map.set(issue.field, (map.get(issue.field) ?? 0) + 1), new Map())
  const control = field => {
    const value = getPath(editor.values, field.path) ?? ''
    const onInput = event => {
      if (!editor.typing) { editor.undo.push(structuredClone(editor.values)); editor.redo = [] }
      clearTimeout(editor.typing)
      editor.typing = setTimeout(() => { editor.typing = null }, 1200)
      editor.values = setPath(editor.values, field.path, event.target.value)
      editorChanged(900)
    }
    const input = SINGLE_LINE.test(field.path)
      ? h('input', { value, 'data-path': field.path, onInput })
      : h('textarea', { value, 'data-path': field.path, rows: Math.min(8, Math.max(2, String(value).split('\n').length + 1)), onInput })
    const fillable = FILLABLE.includes(field.path)
    const busy = state.fill.busy.has(field.path)
    const question = state.fill.questions[field.path]
    const answer = question ? h('textarea', { rows: 2, placeholder: 'Sua resposta', value: state.fill.answers[field.path] ?? '', onInput: event => { state.fill.answers[field.path] = event.target.value } }) : null
    const issues = issuesByField.get(field.path)
    return h('div', { class: `field ${issues ? 'has-issues' : ''}`, 'data-path': field.path },
      h('span', {}, h('span', {}, field.label, h('em', { class: 'overflow-flag' }, 'não coube'), issues ? h('button', { class: 'issue-flag', onClick: () => { editor.side = 'review'; rerenderEditorView() } }, `${issues} ${issues > 1 ? 'erros' : 'erro'}`) : null),
        fillable ? h('button', { class: 'ai-fill', disabled: busy, title: 'A IA preenche ou melhora este campo com base no seu currículo, no perfil e na vaga', onClick: () => fillWithAI([field.path]) }, busy ? 'IA…' : 'IA preencher') : null),
      input,
      question ? h('div', { class: 'ask' }, h('label', {}, question), answer,
        h('button', { class: 'primary small', disabled: busy, onClick: () => {
          if (!String(state.fill.answers[field.path] ?? '').trim()) { toast('Escreva a resposta primeiro.', 'error'); return }
          fillWithAI([field.path])
        } }, 'Enviar para a IA')) : null)
  }
  const isLabel = field => field.path.startsWith('labels.')
  return h('div', { class: 'side-section' },
    h('div', { class: 'row' },
      h('button', { class: 'small', disabled: state.fill.busy.size > 0, onClick: () => {
        const empty = FILLABLE.filter(path => fields.some(field => field.path === path) && !String(getPath(editor.values, path) ?? '').trim())
        if (!empty.length) { toast('Nenhum campo vazio para preencher.'); return }
        fillWithAI(empty)
      } }, state.fill.busy.size ? 'IA preenchendo…' : 'Preencher vazios com IA'),
      h('button', { class: 'ghost small', onClick: () => { if (!confirm('Voltar ao texto sugerido originalmente? Dá para desfazer.')) return; commitValues(buildValues({ profile: state.profile, resume: source.resume, language: source.language, photo: state.photo.dataUrl })); editorChanged(0); rerenderEditorView() } }, 'Restaurar original')),
    h('div', { class: 'fields' },
      fields.filter(field => !isLabel(field)).map(control),
      h('details', { class: 'labels' }, h('summary', {}, 'Títulos das seções'), h('div', { class: 'fields' }, fields.filter(isLabel).map(control)))))
}

function valuesKey(editor) {
  const text = JSON.stringify({ ...editor.values, photo: editor.includePhoto ? state.photo.dataUrl.length : 0 })
  let hash = 0
  for (let index = 0; index < text.length; index++) hash = (hash * 31 + text.charCodeAt(index)) | 0
  return `${editor.key}|${hash}`
}

function templateThumb(editor, id) {
  const image = h('img', { class: 'template-thumb', alt: '' })
  const holder = h('div', { class: 'template-thumb-holder loading' }, image)
  thumbnail(`${valuesKey(editor)}|${id}`, async () => {
    const values = await valuesForTemplate(state.templates[id], structuredClone(editor.values))
    const composed = await composeResume(sdk, state.templates[id], values, { includePhoto: editor.includePhoto })
    return sdk.generatePDF(composed.layout, values)
  }).then(url => { if (url) { image.src = url; holder.classList.remove('loading') } else holder.classList.add('failed') })
  return holder
}

function designPanel() {
  const editor = state.editor
  const kinds = { flow: 'Uma coluna', fixed: 'Página fixa' }
  return h('div', { class: 'side-section' },
    h('div', { class: 'new-template' }, h('strong', {}, '＋ Novo modelo com IA'), aiTemplateCard()),
    h('div', { class: 'row' },
      h('button', { class: 'primary small', onClick: () => openTemplateEditor() }, 'Editar design do modelo atual'),
      h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: editor.includePhoto && Boolean(state.photo.dataUrl), disabled: !state.photo.dataUrl, onChange: event => { editor.includePhoto = event.target.checked; editorChanged(0); rerenderEditorView() } }), state.photo.dataUrl ? 'Com foto' : 'Sem foto no perfil')),
    h('div', { class: 'template-gallery' }, state.templateOrder.map(id => {
      const template = state.templates[id]
      const custom = ['ai', 'edited'].includes(template.origin)
      return h('div', { class: `template-tile ${id === editor.layoutId ? 'active' : ''}`, title: template.description, onClick: () => { if (editor.layoutId === id) return; editor.layoutId = id; editorChanged(0); rerenderEditorView() } },
        templateThumb(editor, id),
        h('div', { class: 'template-tile-name' }, h('strong', {}, template.name), custom ? h('em', { class: 'badge' }, template.origin === 'ai' ? 'IA' : 'editado') : template.premium ? h('em', { class: 'premium' }, 'Premium') : h('span', { class: 'hint' }, kinds[template.fit] ?? '')),
        custom ? h('button', { class: 'ghost small remove', onClick: event => { event.stopPropagation(); guard('deleteTemplate', async () => {
          if (!confirm(`Apagar o modelo “${template.name}”?`)) return
          await api.deleteTemplate(id)
          await loadTemplates()
          if (editor.layoutId === id) editor.layoutId = state.templateOrder[0]
          editorChanged(0)
          rerenderEditorView()
        }) } }, 'Apagar') : null)
    })),
    h('p', { class: 'hint' }, 'As miniaturas usam os seus dados. Modelos de uma coluna são os mais seguros para ATS; nos de duas colunas o PDF é lido na ordem cabeçalho, coluna principal e depois coluna lateral.'))
}

function resumeEditor(source) {
  const editor = ensureEditor(source)
  const tabs = [['assistant', 'Assistente'], ['content', 'Conteúdo'], ['review', 'Revisão'], ...(editor.hasJob ? [['test', 'Teste da vaga']] : []), ['design', 'Modelos']]
  if (!tabs.some(([id]) => id === editor.side)) editor.side = 'content'
  const body = { assistant: assistantPanel, content: () => contentPanel(source), review: reviewPanel, test: testPanel, design: designPanel }[editor.side]()
  return h('div', { class: 'resume-editor studio' },
    h('div', { class: 'studio-bar' },
      h('div', { class: 'studio-actions' },
        h('button', { class: 'bar-pill errors', onClick: () => { if (editor.review) { editor.side = 'review'; rerenderEditorView() } else runProofread() } }, h('span', { class: 'pill-count' }), 'Corrigir erros'),
        editor.hasJob ? h('button', { class: 'bar-pill ats', onClick: () => { if (editor.review) { editor.side = 'review'; rerenderEditorView() } else runProofread() } }, h('span', { class: 'pill-score' }), 'ATS') : null,
        editor.hasJob ? h('button', { class: 'bar-pill', onClick: () => { editor.side = 'test'; rerenderEditorView() } }, 'Teste da vaga') : null,
        h('span', { class: 'bar-sep' }),
        h('label', { class: 'bar-select' }, 'Modelo', h('select', { onChange: event => { editor.layoutId = event.target.value; editorChanged(0); rerenderEditorView() } }, state.templateOrder.map(id => h('option', { value: id, selected: id === editor.layoutId ? 'selected' : null }, state.templates[id].name)))),
        h('button', { onClick: () => openTemplateChat() }, '＋ Novo modelo'),
        h('button', { onClick: () => openTemplateEditor() }, 'Design'),
        h('span', { class: 'bar-sep' }),
        h('button', { class: 'icon', title: 'Desfazer', disabled: !editor.undo.length, onClick: undoValues }, '↶'),
        h('button', { class: 'icon', title: 'Refazer', disabled: !editor.redo.length, onClick: redoValues }, '↷')),
      h('div', { class: 'studio-actions' }, h('span', { class: 'preview-status' }), h('button', { class: 'primary', onClick: () => savePdf() }, 'Baixar PDF'))),
    h('div', { class: 'studio-body' },
      h('aside', { class: 'studio-side' },
        h('nav', { class: 'side-tabs' }, tabs.map(([id, label]) => h('button', { class: editor.side === id ? 'active' : '', onClick: () => { editor.side = id; rerenderEditorView() } }, label, id === 'review' ? h('span', { class: 'tab-count' }) : null))),
        h('div', { class: 'side-body' }, body)),
      h('main', { class: 'studio-canvas' },
        h('div', { class: 'preview-messages' }),
        h('iframe', { class: 'preview', title: 'Prévia do currículo' }))))
}

function refreshEditorChrome(reloadFrame = false) {
  const editor = state.editor
  const root = document.querySelector('.resume-editor')
  if (!editor || !root) return
  const status = root.querySelector('.preview-status')
  status.textContent = editor.generating ? 'Gerando prévia…' : editor.result ? `${editor.result.pages} página(s)` : ''
  const open = openIssues(editor).length
  const keywordState = coverage(editor)
  const count = root.querySelector('.pill-count')
  if (count) { count.textContent = editor.review ? String(open) : '?'; count.className = `pill-count ${editor.review ? (open ? 'warn' : 'ok') : ''}` }
  const score = root.querySelector('.pill-score')
  if (score) { score.textContent = keywordState.score === null ? '?' : `${keywordState.score}%`; score.className = `pill-score ${keywordState.score === null ? '' : scoreClass(keywordState.score)}` }
  const tabCount = root.querySelector('.tab-count')
  if (tabCount) tabCount.textContent = editor.review && open ? String(open) : ''
  const [undoButton, redoButton] = root.querySelectorAll('.studio-bar .icon')
  if (undoButton) undoButton.disabled = !editor.undo.length
  if (redoButton) redoButton.disabled = !editor.redo.length
  const messages = root.querySelector('.preview-messages')
  const items = []
  if (editor.error) items.push(h('p', { class: 'warning' }, editor.error))
  if (editor.result?.pages > 1) items.push(h('p', { class: 'warning' }, `O currículo passou de uma página (${editor.result.pages} páginas). Encurte os textos ou peça ao Assistente para resumir.`))
  if (editor.result?.overflows.length) items.push(h('p', { class: 'warning' }, 'Texto cortado em: ', editor.result.overflows.map(item => item.label).join(', '), '. Encurte esses campos ou troque de modelo.'))
  messages.replaceChildren(...items)
  const overflowPaths = new Set((editor.result?.overflows ?? []).map(item => item.binding))
  root.querySelectorAll('.field').forEach(field => field.classList.toggle('overflow', overflowPaths.has(field.dataset.path)))
  const frame = root.querySelector('iframe')
  if (reloadFrame && editor.pdfUrl) frame.src = `${editor.pdfUrl}#toolbar=0&navpanes=0&view=FitH`
}

async function savePdf() {
  await guard('savePdf', async () => {
    const editor = state.editor
    const result = await compose(editor)
    if (result.overflows.length && !confirm(`Alguns campos não couberam e vão sair cortados (${result.overflows.map(item => item.label).join(', ')}). Salvar mesmo assim?`)) return
    const bytes = new Uint8Array(await result.blob.arrayBuffer())
    const path = await api.savePdf(bytes, suggestedFileName(state.profile?.name, editor.jobTitle))
    if (path) toast(`PDF salvo em ${path}`)
  })
}

const TONE_OPTIONS = [['formal', 'Formal'], ['direto', 'Direto'], ['storytelling', 'Storytelling'], ['entusiasmado', 'Entusiasmado']]
const LETTER_MATCH = { classico: 'classica', faixa: 'faixa', executivo: 'executivo' }
const LETTER_FIELDS = [['date', 'Data', 'input'], ['recipient', 'Destinatário', 'input'], ['greeting', 'Saudação', 'input'], ['body', 'Corpo da carta', 'textarea'], ['closing', 'Despedida', 'input'], ['signature', 'Assinatura', 'input']]

function ensureLetter() {
  if (state.letter?.key === state.job.id) return state.letter
  const saved = state.job.letter ?? null
  const resumeLayout = state.job.resumeState?.layoutId
  state.letter = {
    key: state.job.id,
    tone: saved?.tone ?? 'formal',
    layoutId: saved?.layoutId && state.letterTemplates[saved.layoutId] ? saved.layoutId : LETTER_MATCH[resumeLayout] ?? state.letterOrder[0],
    values: saved?.values ? { ...emptyLetter(), ...saved.values } : { ...emptyLetter(), date: letterDate(state.job.analysis.language, new Date(), state.profile?.location?.split(',')[0] ?? '') },
    note: saved?.note ?? '',
    request: '',
    undo: [],
    redo: [],
    typing: null,
    pdfUrl: '',
    pages: 0,
    error: '',
    generating: false,
    pending: false
  }
  if (state.letter.values.body) queueLetterPreview(0)
  return state.letter
}

let letterTimer
function queueLetterPreview(delay = 600) {
  clearTimeout(letterTimer)
  letterTimer = setTimeout(updateLetterPreview, delay)
}

function letterDocument(letter) {
  const values = letterValues({ profile: state.profile, headline: state.job.resumeState?.values?.person?.headline ?? state.job.analysis.resume?.headline, letter: letter.values })
  return { layout: state.letterTemplates[letter.layoutId].layout, values }
}

async function updateLetterPreview() {
  const letter = state.letter
  if (!letter || !letter.values.body.trim()) return
  if (letter.generating) { letter.pending = true; return }
  letter.generating = true
  letter.pending = false
  refreshLetterChrome()
  try {
    const { layout, values } = letterDocument(letter)
    const resolved = await sdk.resolveDocument(layout, values)
    const blob = await sdk.generatePDF(layout, values)
    if (state.letter !== letter) return
    if (letter.pdfUrl) URL.revokeObjectURL(letter.pdfUrl)
    letter.pdfUrl = URL.createObjectURL(blob)
    letter.pages = resolved.pages.length
    letter.error = ''
  } catch (error) {
    letter.error = error.message
  } finally {
    letter.generating = false
    if (state.letter === letter) { refreshLetterChrome(true); if (letter.pending) queueLetterPreview(0) }
  }
}

let letterPersistTimer
function persistLetter() {
  const letter = state.letter
  if (!letter || !state.job || letter.key !== state.job.id) return
  clearTimeout(letterPersistTimer)
  letterPersistTimer = setTimeout(async () => {
    state.job = { ...state.job, letter: { tone: letter.tone, layoutId: letter.layoutId, values: { ...letter.values }, note: letter.note } }
    try { await api.saveJob(state.job) } catch (error) { toast(error.message, 'error') }
  }, 700)
}

function letterChanged(delay = 600) {
  persistLetter()
  queueLetterPreview(delay)
  refreshLetterChrome()
}

function commitLetter(next) {
  const letter = state.letter
  letter.undo.push({ ...letter.values })
  if (letter.undo.length > 60) letter.undo.shift()
  letter.redo = []
  letter.values = next
}

function rerenderLetter() {
  const main = document.getElementById('main')
  main.replaceChildren(resultView())
  refreshLetterChrome(true)
}

async function generateLetter(mode) {
  const letter = state.letter
  if (state.busy.letter) return
  state.busy.letter = true
  rerenderLetter()
  try {
    const current = mode === 'new' ? null : letter.values
    const result = await api.writeLetter({ jobId: state.job.id, tone: letter.tone, request: mode === 'adjust' ? letter.request : mode === 'variation' ? '' : letter.request, current: mode === 'new' ? null : current })
    commitLetter({ ...letter.values, recipient: result.recipient, greeting: result.greeting, body: result.body, closing: result.closing })
    letter.note = result.note
    if (mode === 'adjust') letter.request = ''
    letterChanged(0)
  } catch (error) {
    toast(error.message, 'error')
  } finally {
    state.busy.letter = false
    rerenderLetter()
  }
}

function letterTab() {
  const letter = ensureLetter()
  const hasBody = Boolean(letter.values.body.trim())
  const field = ([key, label, kind]) => {
    const onInput = event => {
      if (!letter.typing) { letter.undo.push({ ...letter.values }); letter.redo = [] }
      clearTimeout(letter.typing)
      letter.typing = setTimeout(() => { letter.typing = null }, 1200)
      letter.values = { ...letter.values, [key]: event.target.value }
      if (key === 'body') { const counter = document.querySelector('.letter-words'); if (counter) counter.textContent = `${letterWordCount(event.target.value)} palavras` }
      letterChanged(900)
    }
    return h('div', { class: 'field' }, h('span', {}, h('span', {}, label), key === 'body' ? h('em', { class: 'letter-words hint' }, `${letterWordCount(letter.values.body)} palavras`) : null),
      kind === 'textarea' ? h('textarea', { rows: 14, value: letter.values[key], onInput }) : h('input', { value: letter.values[key], placeholder: key === 'signature' ? state.profile?.name ?? '' : '', onInput }))
  }
  return h('div', { class: 'studio letter-studio' },
    h('div', { class: 'studio-bar' },
      h('div', { class: 'studio-actions' },
        h('label', { class: 'bar-select' }, 'Modelo', h('select', { onChange: event => { letter.layoutId = event.target.value; letterChanged(0) } }, state.letterOrder.map(id => h('option', { value: id, selected: id === letter.layoutId ? 'selected' : null }, state.letterTemplates[id].name)))),
        h('span', { class: 'bar-sep' }),
        h('button', { class: 'icon', title: 'Desfazer', disabled: !letter.undo.length, onClick: () => { if (!letter.undo.length) return; letter.redo.push({ ...letter.values }); letter.values = letter.undo.pop(); letterChanged(0); rerenderLetter() } }, '↶'),
        h('button', { class: 'icon', title: 'Refazer', disabled: !letter.redo.length, onClick: () => { if (!letter.redo.length) return; letter.undo.push({ ...letter.values }); letter.values = letter.redo.pop(); letterChanged(0); rerenderLetter() } }, '↷')),
      h('div', { class: 'studio-actions' }, h('span', { class: 'preview-status letter-status' }), h('button', { class: 'primary', disabled: !hasBody, onClick: saveLetterPdf }, 'Baixar PDF'))),
    h('div', { class: 'studio-body' },
      h('aside', { class: 'studio-side' },
        h('nav', { class: 'side-tabs' }, h('button', { class: 'active' }, 'Carta de apresentação')),
        h('div', { class: 'side-body' }, h('div', { class: 'side-section' },
          h('h3', {}, 'Tom'),
          h('div', { class: 'tone-options' }, TONE_OPTIONS.map(([id, label]) => h('button', { class: `tone ${letter.tone === id ? 'active' : ''}`, onClick: () => { letter.tone = id; persistLetter(); rerenderLetter() } }, label))),
          h('div', { class: 'row' },
            h('button', { class: 'primary', disabled: state.busy.letter, onClick: () => generateLetter(hasBody ? 'variation' : 'new') }, state.busy.letter ? 'Escrevendo…' : hasBody ? 'Gerar outra versão' : 'Escrever carta'),
            state.busy.letter ? h('button', { class: 'ghost', onClick: () => api.cancel('letter') }, 'Cancelar') : null),
          h('p', { class: 'hint' }, 'A IA usa a análise desta vaga, o seu currículo, o histórico "Tudo o que já fiz" e o perfil. Ela não inventa experiência nem resultado. Cada versão é uma chamada paga.'),
          letter.note ? h('p', { class: 'notice' }, letter.note) : null,
          hasBody ? h('div', { class: 'ask' }, h('label', {}, 'Pedir ajuste'),
            h('textarea', { rows: 2, placeholder: 'Ex.: "mais curta", "cite o projeto do portal de exames", "tire a parte de Java"', value: letter.request, onInput: event => { letter.request = event.target.value }, onKeydown: event => { if (event.key === 'Enter' && !event.shiftKey) { event.preventDefault(); if (letter.request.trim()) generateLetter('adjust') } } }),
            h('button', { class: 'small', disabled: state.busy.letter, onClick: () => { if (!letter.request.trim()) { toast('Escreva o ajuste que você quer.', 'error'); return } generateLetter('adjust') } }, 'Aplicar ajuste')) : null,
          h('h3', {}, 'Texto da carta'),
          h('div', { class: 'fields' }, LETTER_FIELDS.map(field))))),
      h('main', { class: 'studio-canvas' },
        h('div', { class: 'preview-messages letter-messages' }),
        hasBody ? h('iframe', { class: 'preview letter-frame', title: 'Prévia da carta' }) : h('div', { class: 'letter-empty' }, h('strong', {}, 'Nenhuma carta ainda'), h('p', { class: 'muted' }, 'Escolha o tom e clique em Escrever carta. Você pode editar tudo depois, pedir ajustes ou gerar outra versão.')))))
}

function refreshLetterChrome(reloadFrame = false) {
  const letter = state.letter
  const root = document.querySelector('.letter-studio')
  if (!letter || !root) return
  const status = root.querySelector('.letter-status')
  if (status) status.textContent = letter.generating ? 'Gerando prévia…' : letter.pages ? `${letter.pages} página(s)` : ''
  const messages = root.querySelector('.letter-messages')
  const items = []
  if (letter.error) items.push(h('p', { class: 'warning' }, letter.error))
  if (letter.pages > 1) items.push(h('p', { class: 'warning' }, `A carta passou de uma página (${letter.pages}). Peça um ajuste "mais curta" ou encurte o corpo.`))
  messages?.replaceChildren(...items)
  const frame = root.querySelector('.letter-frame')
  if (frame && reloadFrame && letter.pdfUrl) frame.src = `${letter.pdfUrl}#toolbar=0&navpanes=0&view=FitH`
  else if (frame && !frame.src && letter.pdfUrl) frame.src = `${letter.pdfUrl}#toolbar=0&navpanes=0&view=FitH`
}

async function saveLetterPdf() {
  await guard('letterPdf', async () => {
    const { layout, values } = letterDocument(state.letter)
    const blob = await sdk.generatePDF(layout, values)
    const bytes = new Uint8Array(await blob.arrayBuffer())
    const path = await api.savePdf(bytes, suggestedFileName(state.profile?.name, state.job.analysis.jobTitle).replace(/^curriculo/, 'carta'))
    if (path) toast(`PDF salvo em ${path}`)
  })
}

async function loadLetterTemplates() {
  const order = await (await fetch('letters/index.json')).json()
  const templates = {}
  for (const id of order) templates[id] = await (await fetch(`letters/${id}.json`)).json()
  state.letterTemplates = templates
  state.letterOrder = order
}

async function loadTemplates() {
  const order = await (await fetch('layouts/index.json')).json()
  const templates = {}
  for (const id of order) templates[id] = await (await fetch(`layouts/${id}.json`)).json()
  for (const template of await api.listTemplates()) { templates[template.id] = template; order.push(template.id) }
  state.templates = templates
  state.templateOrder = order
}

async function init() {
  document.querySelectorAll('.nav-item').forEach(button => button.addEventListener('click', () => { closeTemplateEditor(); state.editor = null; go(button.dataset.view) }))
  const [settings, profile, photo, history, workLog] = await Promise.all([api.getSettings(), api.getProfile(), api.getPhoto(), api.listJobs(), api.getWorkLog(), loadTemplates(), loadLetterTemplates()])
  Object.assign(state, { settings, profile, photo, history, workLog })
  state.view = !settings.hasKey ? 'settings' : !profile ? 'profile' : 'job'
  render()
}

init().catch(error => toast(error.message, 'error'))
