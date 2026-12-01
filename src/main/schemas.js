const text = { type: 'string' }
const texts = { type: 'array', items: text }
const object = properties => ({ type: 'object', properties, required: Object.keys(properties), additionalProperties: false })

export const profileSchema = object({
  name: text,
  headline: text,
  email: text,
  phone: text,
  location: text,
  links: texts,
  summary: text,
  experiences: { type: 'array', items: object({ role: text, company: text, location: text, start: text, end: text, highlights: texts, technologies: texts }) },
  education: { type: 'array', items: object({ degree: text, institution: text, start: text, end: text, notes: text }) },
  skills: texts,
  languages: { type: 'array', items: object({ language: text, level: text }) },
  certifications: texts,
  projects: { type: 'array', items: object({ name: text, description: text, technologies: texts }) },
  other: texts
})

export const RESUME_LIMITS = {
  headline: 70,
  summary: 420,
  experienceTitle: 70,
  experiencePeriod: 24,
  experienceDetails: 360,
  experiences: 4,
  skills: 260,
  education: 220,
  languages: 120,
  extras: 220
}

export const analysisSchema = object({
  jobTitle: text,
  companyName: text,
  language: { type: 'string', enum: ['pt', 'en', 'es'] },
  fit: object({
    score: { type: 'integer' },
    verdict: text,
    strengths: { type: 'array', items: object({ point: text, evidence: text }) },
    gaps: { type: 'array', items: object({ gap: text, severity: { type: 'string', enum: ['alta', 'média', 'baixa'] }, mitigation: text }) },
    missingKeywords: texts
  }),
  currentResume: object({
    score: { type: 'integer' },
    verdict: text,
    atsIssues: { type: 'array', items: object({ issue: text, fix: text }) },
    changes: { type: 'array', items: object({ issue: text, fix: text }) }
  }),
  resume: object({
    headline: text,
    summary: text,
    experiences: { type: 'array', items: object({ title: text, period: text, details: text }) },
    skills: text,
    education: text,
    languages: text,
    extras: text
  }),
  interview: object({
    questions: { type: 'array', items: object({ question: text, why: text, answer: text }) },
    studyTopics: { type: 'array', items: object({ topic: text, why: text, howToStudy: text }) },
    quickProject: object({ title: text, goal: text, coversGaps: texts, steps: texts, deliverable: text }),
    questionsToAsk: texts
  })
})

export const TEMPLATE_BINDINGS = {
  'person.name': 'nome completo',
  'person.headline': 'título profissional, uma linha',
  'person.contact': 'contatos numa linha separados por " · "',
  'person.contactLines': 'contatos, um por linha',
  photo: 'foto quadrada (único campo de imagem permitido)',
  summary: 'resumo profissional, 3 a 5 linhas',
  'exp1.title': 'experiência 1: "Cargo · Empresa"',
  'exp1.period': 'experiência 1: período curto',
  'exp1.details': 'experiência 1: 2 a 3 linhas com "• "',
  'exp2.title': 'experiência 2: cargo e empresa', 'exp2.period': 'experiência 2: período', 'exp2.details': 'experiência 2: realizações',
  'exp3.title': 'experiência 3: cargo e empresa', 'exp3.period': 'experiência 3: período', 'exp3.details': 'experiência 3: realizações',
  'exp4.title': 'experiência 4: cargo e empresa', 'exp4.period': 'experiência 4: período', 'exp4.details': 'experiência 4: realizações',
  skills: 'competências numa linha separadas por " · "',
  skillsList: 'competências, uma por linha',
  education: 'formação, uma por linha',
  languages: 'idiomas',
  extras: 'certificações e projetos',
  'labels.summary': 'título da seção de resumo', 'labels.experience': 'título da seção de experiência', 'labels.skills': 'título da seção de competências',
  'labels.education': 'título da seção de formação', 'labels.languages': 'título da seção de idiomas', 'labels.extras': 'título da seção de certificações e projetos', 'labels.contact': 'título da seção de contato'
}

export const templateSchema = object({
  name: text,
  description: text,
  layoutType: { type: 'string', enum: ['uma-coluna', 'duas-colunas'] },
  pageBackground: text,
  photoStyle: object({ shape: { type: 'string', enum: ['quadrada', 'redonda'] }, ring: text, ring2: text }),
  art: { type: 'array', items: object({ id: text, label: text, x: { type: 'number' }, y: { type: 'number' }, width: { type: 'number' }, height: { type: 'number' }, color: text, svg: text }) },
  fields: {
    type: 'array',
    items: object({
      kind: { type: 'string', enum: ['text', 'line', 'block', 'image'] },
      id: text,
      label: text,
      x: { type: 'number' },
      y: { type: 'number' },
      width: { type: 'number' },
      height: { type: 'number' },
      binding: { type: 'string', enum: ['', ...Object.keys(TEMPLATE_BINDINGS)] },
      text: text,
      fontSize: { type: 'number' },
      color: text,
      bold: { type: 'boolean' },
      align: { type: 'string', enum: ['left', 'center', 'right'] },
      thickness: { type: 'number' }
    })
  }
})

export const EDITABLE_PATHS = ['person.headline', 'summary', 'skills', 'education', 'languages', 'extras', ...[1, 2, 3, 4].flatMap(n => [`exp${n}.title`, `exp${n}.period`, `exp${n}.details`])]

export const retestSchema = object({
  score: { type: 'integer' },
  verdict: text,
  suggestions: {
    type: 'array',
    items: object({
      issue: text,
      fix: text,
      action: { type: 'string', enum: ['apply', 'ask', 'info'] },
      field: { type: 'string', enum: ['', ...EDITABLE_PATHS] },
      newValue: text,
      question: text
    })
  }
})

export const FILLABLE_PATHS = [...EDITABLE_PATHS, 'skillsList']

export const fillSchema = object({
  items: {
    type: 'array',
    items: object({
      field: { type: 'string', enum: FILLABLE_PATHS },
      action: { type: 'string', enum: ['apply', 'ask'] },
      newValue: text,
      question: text
    })
  }
})

export const proofreadSchema = object({
  keywords: { type: 'array', items: object({ term: text, importance: { type: 'string', enum: ['alta', 'média', 'baixa'] }, variants: texts }) },
  issues: {
    type: 'array',
    items: object({
      field: { type: 'string', enum: FILLABLE_PATHS },
      kind: { type: 'string', enum: ['ortografia', 'gramática', 'pontuação', 'datas', 'verbo', 'repetição', 'bullet fraco', 'consistência', 'clareza'] },
      original: text,
      replacement: text,
      explanation: text
    })
  }
})

export const assistantSchema = object({
  reply: text,
  edits: { type: 'array', items: object({ field: { type: 'string', enum: FILLABLE_PATHS }, newValue: text }) }
})
