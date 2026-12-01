import { app, safeStorage } from 'electron'
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { PROVIDERS } from './ai.js'

const dir = () => {
  const path = join(app.getPath('userData'), 'dados')
  mkdirSync(path, { recursive: true })
  return path
}
const file = name => join(dir(), name)

function readJson(name, fallback) {
  try { return JSON.parse(readFileSync(file(name), 'utf8')) } catch { return fallback }
}
function writeJson(name, value) {
  writeFileSync(file(name), JSON.stringify(value, null, 2), 'utf8')
}

const keyFile = provider => file(provider === 'anthropic' && existsSync(file('key.bin')) && !existsSync(file('key-anthropic.bin')) ? 'key.bin' : `key-${provider}.bin`)
const checkProvider = provider => { if (!PROVIDERS[provider]) throw new Error('Provedor de IA desconhecido.'); return provider }

export function getSettings() {
  const saved = readJson('settings.json', {})
  const provider = PROVIDERS[saved.provider] ? saved.provider : 'anthropic'
  const models = {}
  const keys = {}
  for (const [id, info] of Object.entries(PROVIDERS)) {
    const model = id === 'anthropic' && typeof saved.model === 'string' ? saved.model : saved.models?.[id]
    models[id] = typeof model === 'string' && model.trim() ? model.trim() : info.defaultModel
    keys[id] = existsSync(keyFile(id))
  }
  const providers = Object.fromEntries(Object.entries(PROVIDERS).map(([id, info]) => [id, { label: info.label, models: info.models, defaultModel: info.defaultModel, keyHint: info.keyHint, console: info.console, host: info.host }]))
  return { provider, model: models[provider], models, keys, hasKey: keys[provider], providers, encrypted: safeStorage.isEncryptionAvailable() }
}

export function saveSettings({ provider, model }) {
  const current = getSettings()
  const next = { provider: checkProvider(provider ?? current.provider), models: { ...current.models } }
  if (model !== undefined) next.models[next.provider] = String(model || PROVIDERS[next.provider].defaultModel).trim()
  writeJson('settings.json', next)
  return getSettings()
}

export function saveKey(provider, key) {
  checkProvider(provider)
  const value = String(key ?? '').trim()
  if (!value) {
    rmSync(file(`key-${provider}.bin`), { force: true })
    if (provider === 'anthropic') rmSync(file('key.bin'), { force: true })
    return getSettings()
  }
  if (!safeStorage.isEncryptionAvailable()) throw new Error('A criptografia do sistema não está disponível; a chave não foi salva.')
  writeFileSync(file(`key-${provider}.bin`), safeStorage.encryptString(value))
  if (provider === 'anthropic') rmSync(file('key.bin'), { force: true })
  return getSettings()
}

export function readKey(provider) {
  const path = keyFile(checkProvider(provider))
  if (!existsSync(path)) return ''
  return safeStorage.decryptString(readFileSync(path))
}

export const getProfile = () => readJson('profile.json', null)
export const saveProfile = profile => { writeJson('profile.json', profile); return profile }

export const getPhoto = () => readJson('photo.json', { dataUrl: '', include: false })
export function savePhoto({ dataUrl, include }) {
  const value = typeof dataUrl === 'string' && /^data:image\/(png|jpeg);base64,/.test(dataUrl) ? dataUrl : ''
  const photo = { dataUrl: value, include: Boolean(include) && Boolean(value) }
  writeJson('photo.json', photo)
  return photo
}

export function saveJob(job) {
  mkdirSync(file('vagas'), { recursive: true })
  const id = job.id || new Date().toISOString().replace(/[:.]/g, '-')
  const record = { ...job, id }
  writeFileSync(join(file('vagas'), `${id}.json`), JSON.stringify(record, null, 2), 'utf8')
  return record
}

export function listJobs() {
  if (!existsSync(file('vagas'))) return []
  return readdirSync(file('vagas')).filter(name => name.endsWith('.json')).sort().reverse().map(name => {
    try {
      const job = JSON.parse(readFileSync(join(file('vagas'), name), 'utf8'))
      return { id: job.id, title: job.analysis?.jobTitle || 'Vaga', company: job.company || '', score: job.analysis?.fit?.score ?? null }
    } catch { return null }
  }).filter(Boolean)
}

export function deleteJob(id) {
  const safe = String(id).replace(/[^\w-]/g, '')
  rmSync(join(file('vagas'), `${safe}.json`), { force: true })
  return true
}

export function getJob(id) {
  const safe = String(id).replace(/[^\w-]/g, '')
  return JSON.parse(readFileSync(join(file('vagas'), `${safe}.json`), 'utf8'))
}

export const dataDir = dir

export const getSourceText = () => { try { return readFileSync(file('curriculo-original.txt'), 'utf8') } catch { return '' } }
export const saveSourceText = text => writeFileSync(file('curriculo-original.txt'), String(text ?? ''), 'utf8')

const templatesDir = () => { const path = file('modelos'); mkdirSync(path, { recursive: true }); return path }
export function listTemplates() {
  return readdirSync(templatesDir()).filter(name => name.endsWith('.json')).sort().map(name => {
    try { return JSON.parse(readFileSync(join(templatesDir(), name), 'utf8')) } catch { return null }
  }).filter(Boolean)
}
export function saveTemplate(template) {
  const id = String(template.id).replace(/[^\w-]/g, '')
  writeFileSync(join(templatesDir(), `${id}.json`), JSON.stringify({ ...template, id }, null, 2), 'utf8')
  return { ...template, id }
}
export function deleteTemplate(id) {
  rmSync(join(templatesDir(), `${String(id).replace(/[^\w-]/g, '')}.json`), { force: true })
  return true
}

export const getWorkLog = () => { try { return readFileSync(file('historico.txt'), 'utf8') } catch { return '' } }
export const saveWorkLog = text => { writeFileSync(file('historico.txt'), String(text ?? '').slice(0, 200000), 'utf8'); return getWorkLog() }
