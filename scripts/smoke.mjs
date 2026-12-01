import { app } from 'electron'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const output = process.env.VAGA_PREP_SMOKE_OUT || join(root, 'out')
const userData = mkdtempSync(join(tmpdir(), 'vaga-prep-smoke-'))
app.setPath('userData', userData)
mkdirSync(join(userData, 'dados', 'vagas'), { recursive: true })
mkdirSync(output, { recursive: true })

const profile = {
  name: 'Ana Fictícia Souza', headline: 'Desenvolvedora Full Stack', email: 'ana@example.com', phone: '(11) 90000-0000', location: 'São Paulo, SP', links: ['github.com/ana-ficticia'],
  summary: 'Desenvolvedora com 6 anos de experiência em aplicações web com React e Node.js.',
  experiences: [{ role: 'Desenvolvedora Sênior', company: 'Empresa Exemplo', location: 'Remoto', start: '2022', end: 'atual', highlights: ['Liderou a migração para React 18, reduzindo o carregamento em 35%.'], technologies: ['React'] }],
  education: [{ degree: 'Bacharelado em Ciência da Computação', institution: 'Universidade Exemplo', start: '2014', end: '2018', notes: '' }],
  skills: ['React', 'Node.js', 'TypeScript'], languages: [{ language: 'Inglês', level: 'avançado' }], certifications: [], projects: [], other: []
}
const analysis = {
  jobTitle: 'Desenvolvedora Front-end Sênior', companyName: 'Companhia Fictícia', language: 'pt',
  fit: { score: 78, verdict: 'Boa aderência em React e liderança técnica. Falta experiência comprovada com GraphQL.', strengths: [{ point: 'React avançado', evidence: 'Migração para React 18 com ganho de 35%.' }], gaps: [{ gap: 'GraphQL', severity: 'média', mitigation: 'Construir um projeto pequeno com Apollo.' }], missingKeywords: ['GraphQL', 'Design System'] },
  currentResume: { score: 58, verdict: 'O currículo atual não destaca performance, que a vaga pede.', atsIssues: [{ issue: 'Duas colunas embaralham a leitura', fix: 'Versão refeita em uma coluna' }], changes: [{ issue: 'Resumo genérico', fix: 'Resumo reescrito com foco em React e performance' }] },
  resume: { headline: 'Desenvolvedora Front-end Sênior', summary: 'Desenvolvedora com 6 anos em aplicações web, especialista em React e performance.', experiences: [{ title: 'Desenvolvedora Sênior · Empresa Exemplo', period: '2022 – atual', details: '• Liderou a migração para React 18, reduzindo o carregamento em 35%.' }], skills: 'React · TypeScript · Node.js', education: 'Bacharelado em Ciência da Computação · Universidade Exemplo · 2014 – 2018', languages: 'Inglês – avançado', extras: '' },
  interview: { questions: [{ question: 'Conte sobre uma melhoria de performance.', why: 'A vaga cita performance.', answer: 'Situação: carregamento lento. Ação: migração para React 18. Resultado: 35% mais rápido.' }], studyTopics: [{ topic: 'GraphQL', why: 'Lacuna principal.', howToStudy: 'Documentação oficial e um projeto pequeno.' }], quickProject: { title: 'Catálogo com GraphQL', goal: 'Mostrar GraphQL na prática.', coversGaps: ['GraphQL'], steps: ['Criar API', 'Criar front-end'], deliverable: 'Repositório com README.' }, questionsToAsk: ['Como o time mede performance?'] }
}
writeFileSync(join(userData, 'dados', 'profile.json'), JSON.stringify(profile))
writeFileSync(join(userData, 'dados', 'vagas', 'smoke-1.json'), JSON.stringify({ id: 'smoke-1', company: 'Companhia Fictícia', jobDescription: 'Vaga fictícia '.repeat(10), analysis, model: 'teste-sem-ia', createdAt: new Date().toISOString(), retests: [{ score: 70, verdict: 'Melhorou, mas falta formação e números.', model: 'teste-sem-ia', createdAt: new Date().toISOString(), suggestions: [{ issue: 'Resumo sem a palavra performance', fix: 'Citar performance', action: 'apply', field: 'summary', newValue: 'RESUMO NOVO DE TESTE com performance.', question: '', done: false }, { issue: 'Formação vazia', fix: 'Informar formação', action: 'ask', field: 'extras', newValue: '', question: 'Você tem alguma certificação?', done: false }, { issue: 'Pós-graduação pedida', fix: 'Abordar na entrevista', action: 'info', field: '', newValue: '', question: '', done: false }] }] }))
writeFileSync(join(userData, 'dados', 'photo.json'), JSON.stringify({ dataUrl: 'data:image/png;base64,' + readFileSync(join(root, 'test', 'fixtures', 'photo.b64'), 'utf8').trim(), include: true }))

const { compileTemplate, layoutToSpec } = await import('../src/main/templates.js')
const aiSpec = { ...layoutToSpec(JSON.parse(readFileSync(join(root, 'src', 'renderer', 'layouts', 'classico.json'), 'utf8'))), name: 'Modelo IA de teste' }
mkdirSync(join(userData, 'dados', 'modelos'), { recursive: true })
writeFileSync(join(userData, 'dados', 'modelos', 'ia-1.json'), JSON.stringify(compileTemplate(aiSpec, 'ia-1').template))

const wait = ms => new Promise(resolve => setTimeout(resolve, ms))
app.on('browser-window-created', (_event, window) => {
  window.webContents.on('console-message', (_e, level, message) => { if (level >= 2) console.log('[renderer]', message) })
  window.webContents.on('render-process-gone', (_e, details) => console.log('[processo do renderer caiu]', details.reason))
  window.webContents.on('did-start-navigation', (event) => { if (event.isMainFrame) console.log('[navegação]', event.url) })
  window.webContents.once('did-finish-load', async () => {
    const run = code => window.webContents.executeJavaScript(code)
    const shot = async name => { try { writeFileSync(join(output, `${name}.png`), (await window.webContents.capturePage(undefined, { stayHidden: true })).toPNG()) } catch (error) { console.log('captura falhou:', name, error.message) } }
    try {
      await wait(1200)
      await shot('01-inicio')
      await run(`document.querySelectorAll('input[name=provider]')[1].click()`)
      await wait(600)
      console.log('provedor:', await run(`[...document.querySelectorAll('.card h2')].map(e => e.textContent).join(' | ')`))
      await run(`document.querySelectorAll('input[name=provider]')[0].click()`)
      await wait(600)
      await run(`document.querySelector('.history button').click()`)
      await wait(800)
      await shot('02-aderencia')
      await run(`[...document.querySelectorAll('.tabs button')].find(b => b.textContent === 'Entrevista').click()`)
      await wait(500)
      await shot('03-entrevista')
      await run(`[...document.querySelectorAll('.tabs button')].find(b => b.textContent === 'Currículo para esta vaga').click()`)
      await wait(3500)
      await shot('04-curriculo-classico')
      const status = await run(`document.querySelector('.preview-status').textContent + ' | ' + document.querySelector('.preview-messages').textContent + ' | frame=' + Boolean(document.querySelector('iframe').src)`)
      console.log('trilha:', await run(`[...document.querySelectorAll('.score-trail .score b')].map(e => e.textContent).join(' -> ')`))
      await run(`[...document.querySelectorAll('.side-tabs button')].find(b => b.textContent.startsWith('Teste')).click()`); await wait(300); 
      await run(`[...document.querySelectorAll('.suggestion button')].find(b => b.textContent === 'Aplicar').click()`)
      await wait(400)
      await run(`(() => { const t = document.querySelector('.ask textarea'); t.value = 'Certificação fictícia XYZ'; [...document.querySelectorAll('.ask button')][0].click() })()`)
      await wait(1500)
      await run(`[...document.querySelectorAll('.side-tabs button')].find(b => b.textContent.startsWith('Conte')).click()`); await wait(300); console.log('aplicado:', await run(`document.querySelector('textarea[data-path=summary]').value + ' | extras=' + document.querySelector('textarea[data-path=extras]')?.value + ' | feitos=' + document.querySelectorAll('.suggestion.done').length + ' | botão=' + [...document.querySelectorAll('.card button')].find(b => b.textContent.includes('teste'))?.textContent`))
      await run(`[...document.querySelectorAll('.side-tabs button')].find(b => b.textContent.startsWith('Conte')).click()`); await wait(300); 
      console.log('botões IA:', await run(`document.querySelectorAll('.ai-fill').length + ' | vazio=' + Boolean([...document.querySelectorAll('button')].find(b => b.textContent === 'Preencher vazios com IA'))`))
      await run(`document.querySelector('.field[data-path=languages] .ai-fill').click()`)
      await wait(1500)
      console.log('ida e volta IA:', await run(`document.getElementById('toast').textContent`))
      console.log('status classico:', status, '| análise atual:', await run(`document.querySelector('.score-trail .score b')?.textContent`))
      await run(`(() => { const s = document.querySelector('.bar-select select'); s.value = 'lateral'; s.dispatchEvent(new Event('change')) })()`)
      await wait(3500)
      await shot('05-curriculo-lateral')
      console.log('status lateral:', await run(`document.querySelector('.preview-status').textContent + ' | ' + document.querySelector('.preview-messages').textContent`))
      await run(`[...document.querySelectorAll('.side-tabs button')].find(b => b.textContent.startsWith('Conte')).click()`); await wait(300); 
      await run(`(() => { const el = document.querySelector('textarea[data-path=summary]'); el.value = 'Texto fictício longo. '.repeat(80); el.dispatchEvent(new Event('input')) })()`)
      await wait(4000)
      await shot('06-curriculo-estourado')
      console.log('status estouro:', await run(`document.querySelector('.preview-messages').textContent + ' | campos marcados=' + document.querySelectorAll('.field.overflow').length`))
      await wait(1200)
      const saved = JSON.parse(readFileSync(join(userData, 'dados', 'vagas', 'smoke-1.json'), 'utf8'))
      console.log('sugestões salvas:', saved.retests?.[0]?.suggestions.map(item => item.done).join(','))
      console.log('edição persistida:', saved.resumeState?.layoutId, saved.resumeState?.values?.summary?.length > 100, 'foto removida do registro:', saved.resumeState?.values?.photo === '')
      const sample = join(output, 'teste-classico.pdf')
      if (existsSync(sample)) {
        const { extractPdfText } = await import('../src/main/pdf-text.js')
        console.log('extração de PDF no Electron:', (await extractPdfText(sample)).text.includes('Ana Fictícia Souza'))
      }
      await run(`(() => { const s = document.querySelector('.bar-select select'); s.value = 'ia-1'; s.dispatchEvent(new Event('change')) })()`); await wait(300); await run(`[...document.querySelectorAll('.side-tabs button')].find(b => b.textContent.startsWith('Modelos')).click()`); await wait(300); 
      await wait(3500)
      for (let i = 0; i < 6; i++) { await wait(4000); console.log('miniaturas', (i + 1) * 4 + 's:', await run(`[...document.querySelectorAll('.template-thumb')].filter(i => i.src).length + ' prontas, ' + document.querySelectorAll('.template-thumb-holder.failed').length + ' falharam'`)) }
      console.log('miniaturas:', await run(`document.querySelectorAll('.template-tile').length + ' modelos, ' + [...document.querySelectorAll('.template-thumb')].filter(i => i.src).length + ' com miniatura, ' + document.querySelectorAll('.template-thumb-holder.failed').length + ' falharam'`))
      await run(`(() => { const s = document.querySelector('.bar-select select'); s.value = 'aurora'; s.dispatchEvent(new Event('change')) })()`)
      await wait(1500)
      await run(`[...document.querySelectorAll('.ai-template-entry button')].find(b => b.textContent.startsWith('Ajustar')).click()`)
      await wait(5000)
      console.log('chat de modelos:', await run(`document.querySelector('.tc-bar')?.textContent + ' | prévia=' + Boolean(document.querySelector('.tc-preview iframe')?.src) + ' | bolhas=' + document.querySelectorAll('.tc-chat .bubble').length`))
      await run(`[...document.querySelectorAll('.tc-bar button')].find(b => b.textContent === 'Salvar modelo').click()`)
      await wait(2500)
      console.log('salvo do chat:', await run(`document.getElementById('toast').textContent + ' | overlay=' + Boolean(document.querySelector('.tc-overlay'))`))
      await run(`(() => { const s = document.querySelector('.bar-select select'); s.value = 'ia-1'; s.dispatchEvent(new Event('change')) })()`)
      await wait(1500)
      console.log('modelo IA:', await run(`document.querySelector('.preview-status').textContent + ' | ' + document.querySelector('.preview-messages').textContent + ' | card IA=' + Boolean([...document.querySelectorAll('.card h2')].find(e => e.textContent === 'Criar modelo com IA'))`))
      await run(`[...document.querySelectorAll('.studio-bar button')].find(b => b.textContent === 'Design').click()`)
      await wait(2500)
      console.log('editor visual:', await run(`document.querySelectorAll('.vp-forma-host .forma-layers button').length + ' campos | json visível=' + (getComputedStyle(document.querySelector('.vp-forma-host [data-command=json]')).display !== 'none')`))
      console.log('arrasto no editor:', await run(`(async () => {
        const node = [...document.querySelectorAll('.vp-forma-host [data-field]')].find(e => e.textContent.includes('Ana'))
        const r = node.getBoundingClientRect()
        const opts = { bubbles: true, pointerId: 1, button: 0, isPrimary: true }
        node.dispatchEvent(new PointerEvent('pointerdown', { ...opts, clientX: r.x + 10, clientY: r.y + 5 }))
        for (let i = 1; i <= 10; i++) { window.dispatchEvent(new PointerEvent('pointermove', { ...opts, clientX: r.x + 10 + i * 8, clientY: r.y + 5 + i * 4 })); await new Promise(f => requestAnimationFrame(f)) }
        window.dispatchEvent(new PointerEvent('pointerup', { ...opts, clientX: r.x + 90, clientY: r.y + 45 }))
        await new Promise(f => setTimeout(f, 400))
        return 'x=' + document.querySelector('.forma-properties input[data-property=x]')?.value + ' y=' + document.querySelector('.forma-properties input[data-property=y]')?.value + ' | quebra visível=' + (getComputedStyle(document.querySelector('.vp-forma-host .forma-pagination-control')).display !== 'none')
      })()`))
      await run(`[...document.querySelectorAll('.vp-forma-bar button')].find(b => b.textContent === 'Salvar modelo').click()`)
      await wait(2500)
      console.log('salvo do editor:', await run(`document.getElementById('toast').textContent + ' | overlay=' + Boolean(document.querySelector('.vp-forma-overlay')) + ' | ' + document.querySelector('.preview-status')?.textContent`))
      await run(`document.querySelector('[data-view=profile]').click()`)
      await wait(600)
      await run(`(() => { const t = document.querySelector('textarea.worklog'); t.value = 'Projeto fictício: painel de vendas em React para 200 lojas.'; t.dispatchEvent(new Event('input')) })()`)
      await wait(1800)
      console.log('histórico salvo:', existsSync(join(userData, 'dados', 'historico.txt')) && readFileSync(join(userData, 'dados', 'historico.txt'), 'utf8').includes('200 lojas'))
      console.log('SMOKE OK')
    } catch (error) {
      console.log('SMOKE FALHOU', error)
    } finally {
      app.quit()
    }
  })
})

await import('../src/main/main.js')
