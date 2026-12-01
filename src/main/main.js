import { app, BrowserWindow, dialog, ipcMain, net, protocol, shell } from 'electron'
import { readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, normalize, sep } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { analyzeJob, designTemplate, fillFields, retestResume, structureProfile } from './ai.js'
import { applyEditedLayout, autoUnits, compileTemplate, contrastProblems, layoutToSpec, pruneTrailingDecorations, readingOrderProblems } from './templates.js'
import { assistantTurn, proofreadResume } from './ai-review.js'
import { writeLetter } from './ai-letter.js'
import { extractPdfText } from './pdf-text.js'
import * as store from './store.js'

const here = dirname(fileURLToPath(import.meta.url))
const rendererRoot = normalize(join(here, '..', 'renderer'))
const running = new Map()
const loadSdk = () => import(pathToFileURL(join(rendererRoot, 'vendor', 'forma-pdf', 'forma-pdf.js')).toString())
const loadResume = () => import(pathToFileURL(join(rendererRoot, 'resume.js')).toString())
const factsText = () => {
  const log = store.getWorkLog().trim()
  const pdf = store.getSourceText().trim()
  return [pdf, log ? `=== HISTÓRICO COMPLETO ESCRITO PELO CANDIDATO (também é fonte de fatos; escolha o que for relevante) ===\n${log}` : ''].filter(Boolean).join('\n\n')
}
const aiSettings = () => { const settings = store.getSettings(); return { provider: settings.provider, apiKey: store.readKey(settings.provider), model: settings.model } }

if (app.isPackaged) app.setPath('userData', join(app.getPath('appData'), 'vaga-prep'))
protocol.registerSchemesAsPrivileged([{ scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true } }])

function serveRenderer() {
  protocol.handle('app', request => {
    const { pathname } = new URL(request.url)
    const target = normalize(join(rendererRoot, decodeURIComponent(pathname)))
    if (target !== rendererRoot && !target.startsWith(rendererRoot + sep)) return new Response('Não encontrado', { status: 404 })
    return net.fetch(pathToFileURL(target).toString())
  })
}

function createWindow() {
  const window = new BrowserWindow({
    width: 1360,
    height: 900,
    minWidth: 1000,
    minHeight: 680,
    title: 'Vaga Prep',
    backgroundColor: '#f6f7f9',
    webPreferences: { preload: join(here, 'preload.cjs'), contextIsolation: true, sandbox: true, nodeIntegration: false, plugins: true }
  })
  window.removeMenu()
  window.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('https://')) shell.openExternal(url)
    return { action: 'deny' }
  })
  window.webContents.on('will-navigate', event => event.preventDefault())
  window.loadURL('app://local/index.html')
}

async function withAbort(id, task) {
  const controller = new AbortController()
  running.get(id)?.abort()
  running.set(id, controller)
  try { return await task(controller.signal) } finally { if (running.get(id) === controller) running.delete(id) }
}

const handle = (channel, fn) => ipcMain.handle(channel, async (_event, ...args) => {
  try { return { ok: true, value: await fn(...args) } } catch (error) { return { ok: false, error: error instanceof Error ? error.message : String(error) } }
})

handle('settings:get', () => store.getSettings())
handle('settings:save', settings => store.saveSettings(settings))
handle('key:save', (provider, key) => store.saveKey(provider, key))

handle('profile:get', () => store.getProfile())
handle('profile:save', profile => store.saveProfile(profile))
handle('photo:get', () => store.getPhoto())
handle('photo:save', photo => store.savePhoto(photo))

handle('profile:import', async () => {
  const result = await dialog.showOpenDialog({ title: 'Escolha seu currículo em PDF', filters: [{ name: 'PDF', extensions: ['pdf'] }], properties: ['openFile'] })
  if (result.canceled || !result.filePaths[0]) return null
  const { text, pages } = await extractPdfText(result.filePaths[0])
  const response = await withAbort('profile', signal => structureProfile({ ...aiSettings(), resumeText: text, signal }))
  store.saveSourceText(text)
  return { profile: response.data, sourceText: text, pages, model: response.model, usage: response.usage }
})

handle('job:analyze', async ({ jobDescription, company }) => {
  const profile = store.getProfile()
  if (!profile) throw new Error('Configure seu perfil antes de analisar uma vaga.')
  if (String(jobDescription ?? '').trim().length < 80) throw new Error('Cole a descrição completa da vaga.')
  const response = await withAbort('job', signal => analyzeJob({ ...aiSettings(), profile, sourceText: factsText(), jobDescription, company, signal }))
  return store.saveJob({ jobDescription, company, analysis: response.data, model: response.model, usage: response.usage, createdAt: new Date().toISOString() })
})
handle('templates:list', () => store.listTemplates().map(template => {
  if (template.origin !== 'ai') return template
  const fields = template.fit === 'flow' ? pruneTrailingDecorations(template.layout.pages[0].fields) : template.layout.pages[0].fields
  return { ...template, units: autoUnits(fields), layout: { ...template.layout, pages: [{ ...template.layout.pages[0], fields }, ...template.layout.pages.slice(1)] } }
}))
handle('templates:saveEdited', async ({ baseId, layout, blocks }) => {
  const sdk = await loadSdk()
  const parsed = sdk.parseLayout(layout)
  const builtin = JSON.parse(readFileSync(join(rendererRoot, 'layouts', 'index.json'), 'utf8')).includes(baseId)
  const base = builtin ? JSON.parse(readFileSync(join(rendererRoot, 'layouts', `${baseId}.json`), 'utf8')) : store.listTemplates().find(template => template.id === baseId)
  if (!base) throw new Error('Modelo original não encontrado.')
  return store.saveTemplate(applyEditedLayout({ ...base, blocks: blocks ?? base.blocks }, parsed, `edit-${Date.now()}`))
})
handle('templates:delete', id => store.deleteTemplate(id))
handle('templates:design', async ({ request, currentSpec, history, previousErrors }) => {
  const examples = ['aurora', 'elegance', 'coral'].map(id => layoutToSpec(JSON.parse(readFileSync(join(rendererRoot, 'layouts', `${id}.json`), 'utf8'))))
  const response = await withAbort('template', signal => designTemplate({ ...aiSettings(), request, examples, currentSpec, history, previousErrors, signal }))
  return { spec: response.data, model: response.model, usage: response.usage }
})
handle('templates:compile', ({ spec, images, id }) => {
  const { template, problems } = compileTemplate(spec, id || `ia-${Date.now()}`, images)
  if (template.fit === 'flow') problems.push(...readingOrderProblems(template))
  problems.push(...contrastProblems(template))
  return { template, problems }
})
handle('templates:save', template => store.saveTemplate(template))
handle('templates:spec', id => {
  const builtin = JSON.parse(readFileSync(join(rendererRoot, 'layouts', 'index.json'), 'utf8')).includes(id)
  const template = builtin ? JSON.parse(readFileSync(join(rendererRoot, 'layouts', `${id}.json`), 'utf8')) : store.listTemplates().find(item => item.id === id)
  if (!template) throw new Error('Modelo não encontrado.')
  return { spec: layoutToSpec(template), editable: !builtin }
})
handle('job:retest', async ({ id, values }) => {
  const job = store.getJob(id)
  const profile = store.getProfile()
  const response = await withAbort('retest', signal => retestResume({ ...aiSettings(), profile, sourceText: factsText(), values, jobDescription: job.jobDescription, company: job.company, signal }))
  const test = { ...response.data, suggestions: response.data.suggestions.map(item => ({ ...item, done: false })), model: response.model, createdAt: new Date().toISOString() }
  const latest = store.getJob(id)
  return store.saveJob({ ...latest, retests: [...(latest.retests ?? []), test] })
})
handle('resume:fill', async ({ jobId, values, fields, answers }) => {
  const job = jobId ? store.getJob(jobId) : null
  const response = await withAbort('fill', signal => fillFields({ ...aiSettings(), profile: store.getProfile(), sourceText: factsText(), values, fields, answers, jobDescription: job?.jobDescription ?? '', company: job?.company ?? '', signal }))
  return response.data.items.filter(item => fields.includes(item.field))
})
handle('worklog:get', () => store.getWorkLog())
handle('worklog:save', text => store.saveWorkLog(text))
handle('resume:proofread', async ({ jobId, values }) => {
  const job = jobId ? store.getJob(jobId) : null
  const response = await withAbort('proofread', signal => proofreadResume({ ...aiSettings(), values, jobDescription: job?.jobDescription ?? '', signal }))
  return { ...response.data, model: response.model, createdAt: new Date().toISOString() }
})
handle('resume:assistant', async ({ jobId, values, history, message }) => {
  const job = jobId ? store.getJob(jobId) : null
  const response = await withAbort('assistant', signal => assistantTurn({ ...aiSettings(), values, history, message, profile: store.getProfile(), sourceText: factsText(), jobDescription: job?.jobDescription ?? '', signal }))
  return response.data
})
handle('letter:write', async ({ jobId, tone, request, current }) => {
  const job = store.getJob(jobId)
  const response = await withAbort('letter', signal => writeLetter({ ...aiSettings(), tone, request, current, analysis: job.analysis, profile: store.getProfile(), sourceText: factsText(), jobDescription: job.jobDescription, company: job.company, signal }))
  return { ...response.data, model: response.model }
})
handle('job:list', () => store.listJobs())
handle('job:get', id => store.getJob(id))
handle('job:delete', id => store.deleteJob(id))
handle('job:save', job => store.saveJob(job))
handle('ai:cancel', id => { running.get(id)?.abort(); return true })

handle('pdf:save', async ({ bytes, suggestedName }) => {
  const result = await dialog.showSaveDialog({ title: 'Salvar currículo', defaultPath: join(app.getPath('documents'), suggestedName || 'curriculo.pdf'), filters: [{ name: 'PDF', extensions: ['pdf'] }] })
  if (result.canceled || !result.filePath) return null
  writeFileSync(result.filePath, Buffer.from(bytes))
  return result.filePath
})
handle('data:open', () => shell.openPath(store.dataDir()))

app.whenReady().then(() => {
  serveRenderer()
  createWindow()
  app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow() })
})
app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit() })
