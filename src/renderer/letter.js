import { contactItems } from './resume.js'

const LOCALES = { pt: 'pt-BR', en: 'en-US', es: 'es-ES' }

export function letterDate(language = 'pt', date = new Date(), city = '') {
  const formatted = date.toLocaleDateString(LOCALES[language] ?? 'pt-BR', { day: 'numeric', month: 'long', year: 'numeric' })
  return city ? `${city}, ${formatted}` : formatted
}

export function emptyLetter() {
  return { date: '', recipient: '', greeting: '', body: '', closing: '', signature: '' }
}

export function letterValues({ profile, headline, letter }) {
  const contact = contactItems(profile)
  return {
    person: { name: String(profile?.name ?? '').trim(), headline: String(headline ?? profile?.headline ?? '').trim(), contact: contact.join(' · '), contactLines: contact.join('\n') },
    letter: { ...emptyLetter(), ...letter, signature: String(letter?.signature || profile?.name || '').trim() }
  }
}

export function letterWordCount(body) {
  return String(body ?? '').split(/\s+/).filter(Boolean).length
}
