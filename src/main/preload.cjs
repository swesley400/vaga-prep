const { contextBridge, ipcRenderer } = require('electron')

const call = async (channel, ...args) => {
  const result = await ipcRenderer.invoke(channel, ...args)
  if (!result.ok) throw new Error(result.error)
  return result.value
}

contextBridge.exposeInMainWorld('vagaPrep', {
  getSettings: () => call('settings:get'),
  saveSettings: settings => call('settings:save', settings),
  saveKey: (provider, key) => call('key:save', provider, key),
  getProfile: () => call('profile:get'),
  saveProfile: profile => call('profile:save', profile),
  importProfile: () => call('profile:import'),
  getPhoto: () => call('photo:get'),
  savePhoto: photo => call('photo:save', photo),
  listTemplates: () => call('templates:list'),
  saveEditedTemplate: input => call('templates:saveEdited', input),
  deleteTemplate: id => call('templates:delete', id),
  designTemplate: input => call('templates:design', input),
  compileTemplate: input => call('templates:compile', input),
  saveTemplate: template => call('templates:save', template),
  templateSpec: id => call('templates:spec', id),
  retestJob: input => call('job:retest', input),
  fillResume: input => call('resume:fill', input),
  getWorkLog: () => call('worklog:get'),
  saveWorkLog: text => call('worklog:save', text),
  proofreadResume: input => call('resume:proofread', input),
  assistantResume: input => call('resume:assistant', input),
  writeLetter: input => call('letter:write', input),
  analyzeJob: input => call('job:analyze', input),
  listJobs: () => call('job:list'),
  getJob: id => call('job:get', id),
  deleteJob: id => call('job:delete', id),
  saveJob: job => call('job:save', job),
  cancel: id => call('ai:cancel', id),
  savePdf: (bytes, suggestedName) => call('pdf:save', { bytes, suggestedName }),
  openDataFolder: () => call('data:open')
})
