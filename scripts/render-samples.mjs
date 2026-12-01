import { app, BrowserWindow, net, protocol } from 'electron'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, normalize, sep } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const renderer = normalize(join(root, 'src', 'renderer'))
const output = join(root, 'out')
const ids = process.argv.slice(2).filter(arg => !arg.startsWith('-') && !arg.endsWith('.mjs'))
mkdirSync(output, { recursive: true })

protocol.registerSchemesAsPrivileged([{ scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true } }])

const photo = 'data:image/png;base64,' + readFileSync(join(root, 'test', 'fixtures', 'photo.b64'), 'utf8').trim()
const sample = {
  profile: { name: 'Ana Fictícia Souza', email: 'ana@example.com', phone: '(11) 90000-0000', location: 'São Paulo, SP', links: ['linkedin.com/in/ana-ficticia'] },
  resume: {
    headline: 'Desenvolvedora Full Stack Pleno · React, Node.js e SQL',
    summary: 'Desenvolvedora full stack com 5 anos de experiência em aplicações web, APIs REST com Node.js e interfaces em React. Atuação em produtos em produção, integração front/back, bancos relacionais e infraestrutura AWS, com foco em qualidade e colaboração com produto e design.',
    experiences: [
      { title: 'Desenvolvedora Pleno · Empresa Exemplo', period: '10/2025 – atual', details: '• Interfaces em React com hooks e Redux para 40 mil usuários.\n• Integração front/back em Node.js, reduzindo o tempo de resposta em 30%.\n• Revisão de código e manutenção de APIs REST.' },
      { title: 'Desenvolvedora Pleno · Loja Fictícia', period: '07/2024 – 11/2025', details: '• APIs RESTful e otimização de consultas em PostgreSQL.\n• Infraestrutura AWS (EC2, S3, RDS).' },
      { title: 'Desenvolvedora Júnior · Loja Fictícia', period: '01/2024 – 07/2024', details: '• Telas em React consumindo APIs NestJS.\n• Otimizações SQL e suporte à infraestrutura AWS.' },
      { title: 'Analista de Suporte · Empresa Exemplo', period: '09/2021 – 04/2023', details: '• Suporte a usuários e manutenção de dados em MySQL.' }
    ],
    skills: 'JavaScript · TypeScript · React · Redux · Node.js · NestJS · APIs REST · SQL · PostgreSQL · AWS · Docker · Git',
    education: 'Análise e Desenvolvimento de Sistemas · Universidade Exemplo · cursando',
    languages: 'Inglês – intermediário · Espanhol – básico',
    extras: 'Projeto: portal de exames online · Integração com sistemas de gestão'
  }
}

app.whenReady().then(async () => {
  protocol.handle('app', request => {
    const { pathname } = new URL(request.url)
    if (pathname === '/__samples.html') return new Response('<!doctype html><meta charset="utf-8"><body></body>', { headers: { 'content-type': 'text/html' } })
    const target = normalize(join(renderer, decodeURIComponent(pathname)))
    if (!target.startsWith(renderer + sep)) return new Response('', { status: 404 })
    return net.fetch(pathToFileURL(target).toString())
  })
  const window = new BrowserWindow({ show: false })
  await window.loadURL('app://local/__samples.html')
  const list = ids.length ? ids : JSON.parse(readFileSync(join(renderer, 'layouts', 'index.json'), 'utf8'))
  for (const id of list) {
    const result = await window.webContents.executeJavaScript(`(async () => {
      const sdk = await import('app://local/vendor/forma-pdf/forma-pdf.js')
      const { buildValues, composeResume } = await import('app://local/resume.js')
      const { valuesForTemplate } = await import('app://local/photo-style.js')
      const template = await (await fetch('app://local/layouts/${id}.json')).json()
      const sample = ${JSON.stringify(sample)}
      const values = await valuesForTemplate(template, buildValues({ profile: sample.profile, resume: sample.resume, photo: ${JSON.stringify(photo)} }))
      const composed = await composeResume(sdk, template, values, { includePhoto: true })
      const blob = await sdk.generatePDF(composed.layout, values)
      const bytes = new Uint8Array(await blob.arrayBuffer())
      let binary = ''
      for (let index = 0; index < bytes.length; index += 0x8000) binary += String.fromCharCode(...bytes.subarray(index, index + 0x8000))
      return { pages: composed.pages, overflows: composed.overflows.map(item => item.id), pdf: btoa(binary) }
    })()`)
    writeFileSync(join(output, `modelo-${id}.pdf`), Buffer.from(result.pdf, 'base64'))
    console.log(id, 'páginas', result.pages, 'cortes', result.overflows.join(',') || 'nenhum')
  }
  app.quit()
})
