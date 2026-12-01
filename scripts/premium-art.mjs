const icon = (paths, color = '#ffffff') => `<g fill="none" stroke="${color}" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${paths}</g>`
const GLYPHS = {
  user: '<circle cx="12" cy="8.5" r="3.6"/><path d="M5.5 19c1.2-3.6 3.8-5.4 6.5-5.4s5.3 1.8 6.5 5.4"/>',
  briefcase: '<rect x="4" y="8" width="16" height="11" rx="2"/><path d="M9 8V6.5A1.5 1.5 0 0 1 10.5 5h3A1.5 1.5 0 0 1 15 6.5V8"/><path d="M4 13h16"/>',
  star: '<path d="M12 4.5l2.3 4.7 5.2.8-3.8 3.7.9 5.2-4.6-2.4-4.6 2.4.9-5.2-3.8-3.7 5.2-.8z"/>',
  cap: '<path d="M3.5 9.5L12 5.5l8.5 4-8.5 4z"/><path d="M7 11.3v4c1.4 1.4 3.2 2.1 5 2.1s3.6-.7 5-2.1v-4"/>',
  globe: '<circle cx="12" cy="12" r="7.5"/><path d="M4.5 12h15"/><path d="M12 4.5c2.2 2.2 3.2 4.7 3.2 7.5s-1 5.3-3.2 7.5c-2.2-2.2-3.2-4.7-3.2-7.5s1-5.3 3.2-7.5z"/>',
  bolt: '<path d="M13 3.5L6 13.5h5.5L10.5 20.5 18 10.5h-5.5z"/>',
  contact: '<rect x="4" y="6" width="16" height="12" rx="2"/><path d="M4.5 7l7.5 6 7.5-6"/>'
}

function badge(name, fill, glyph = '#ffffff') {
  return { name, width: 7, height: 7, svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><circle cx="12" cy="12" r="12" fill="${fill}"/>${icon(GLYPHS[name.split('-')[1]], glyph)}</svg>` }
}

export const ART_COLORS = { 'aurora-sidebar': '#1d3d6e', 'aurora-divider': '#7fb2ea', 'elegance-header': '#0f6f66', 'elegance-pill': '#dcf3ee', 'elegance-rule': '#14897d', 'coral-corner': '#fde4de', 'coral-column': '#fff4f1', 'coral-underline': '#e85d4a' }

export const assets = [
  { name: 'aurora-sidebar', width: 72, height: 297, svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 72 297" preserveAspectRatio="none"><defs><linearGradient id="g" x1="0" y1="0" x2="0.35" y2="1"><stop offset="0" stop-color="#14274a"/><stop offset="0.55" stop-color="#1d3d6e"/><stop offset="1" stop-color="#2a5d9c"/></linearGradient><radialGradient id="r" cx="0.85" cy="0.05" r="0.6"><stop offset="0" stop-color="#4f8fd6" stop-opacity="0.55"/><stop offset="1" stop-color="#4f8fd6" stop-opacity="0"/></radialGradient></defs><rect width="72" height="297" fill="url(#g)"/><rect width="72" height="297" fill="url(#r)"/><circle cx="68" cy="286" r="26" fill="#ffffff" fill-opacity="0.05"/><circle cx="8" cy="250" r="14" fill="#ffffff" fill-opacity="0.04"/></svg>` },
  { name: 'aurora-divider', width: 46, height: 1.2, svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 46 1.2" preserveAspectRatio="none"><defs><linearGradient id="d"><stop offset="0" stop-color="#7fb2ea"/><stop offset="1" stop-color="#7fb2ea" stop-opacity="0"/></linearGradient></defs><rect width="46" height="1.2" rx="0.6" fill="url(#d)"/></svg>` },
  ...['user', 'briefcase', 'star', 'cap', 'globe', 'bolt', 'contact'].map(name => badge(`aurora-${name}`, '#2a5d9c')),
  { name: 'elegance-header', width: 210, height: 70, svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 210 70" preserveAspectRatio="none"><defs><linearGradient id="h" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#0b5c55"/><stop offset="1" stop-color="#14897d"/></linearGradient></defs><path d="M0 0H210V52C170 66 120 70 70 62C40 57 18 58 0 62Z" fill="url(#h)"/><circle cx="196" cy="6" r="30" fill="#ffffff" fill-opacity="0.06"/><circle cx="150" cy="-8" r="22" fill="#ffffff" fill-opacity="0.05"/></svg>` },
  { name: 'elegance-pill', width: 72, height: 7.4, svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 72 7.4"><rect width="72" height="7.4" rx="3.7" fill="#dcf3ee"/><circle cx="3.9" cy="3.7" r="1.4" fill="#14897d"/></svg>` },
  { name: 'elegance-rule', width: 174, height: 0.8, svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 174 0.8" preserveAspectRatio="none"><defs><linearGradient id="l"><stop offset="0" stop-color="#14897d" stop-opacity="0.55"/><stop offset="1" stop-color="#14897d" stop-opacity="0"/></linearGradient></defs><rect width="174" height="0.8" rx="0.4" fill="url(#l)"/></svg>` },
  { name: 'coral-corner', width: 120, height: 82, svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 82"><circle cx="104" cy="22" r="56" fill="#fde4de"/><circle cx="112" cy="8" r="34" fill="#f9c6bb" fill-opacity="0.75"/><circle cx="60" cy="74" r="6" fill="#e85d4a" fill-opacity="0.18"/></svg>` },
  { name: 'coral-column', width: 64, height: 236, svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 236" preserveAspectRatio="none"><rect width="64" height="236" rx="6" fill="#fff4f1"/></svg>` },
  { name: 'coral-underline', width: 14, height: 1.6, svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 14 1.6"><rect width="14" height="1.6" rx="0.8" fill="#e85d4a"/></svg>` },
  ...['user', 'briefcase', 'star', 'cap', 'globe', 'bolt', 'contact'].map(name => badge(`coral-${name}`, '#fde4de', '#d9452f'))
]


export function artColor(name) {
  if (ART_COLORS[name]) return ART_COLORS[name]
  return name.startsWith('aurora-') ? '#2a5d9c' : '#fde4de'
}
