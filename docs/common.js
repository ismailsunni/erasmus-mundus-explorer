export const FIELD_NAMES = {
  AI: 'Artificial Intelligence', ARCH: 'Architecture', ELECTR: 'Electronics', ENER: 'Energy', FOOD: 'Food',
  MATER: 'Materials', MECH: 'Mechanical Engineering', NUCL: 'Nuclear', QUANTIC: 'Quantum', SOUND: 'Sound & Acoustics',
  SPACE: 'Space', WATER: 'Water', 'Agro (AGR)': 'Agriculture', 'Geo (GEO)': 'Geography', 'Med (MED)': 'Medicine & Health',
  'Psycology (PSY)': 'Psychology',
};
export const SMALL = new Set(['of', 'de', 'di', 'da', 'del', 'della', 'des', 'du', 'la', 'le', 'and', 'en', 'for', 'the', 'i', 'y', 'e', 'et', 'zu', 'van', 'der', 'in', 'am', 'an', 'na', 'w', 'v']);
export const TODAY = new Date().toISOString().slice(0, 10);
export const $ = (s, el = document) => el.querySelector(s);
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);

export const fieldName = f => FIELD_NAMES[f] || f.replace(/\s*\([A-Z]+\)$/, '');
export const titleCase = s => s.toLowerCase().replace(/[\p{L}']+/gu, (w, i) =>
  i && SMALL.has(w) ? w : w[0].toUpperCase() + w.slice(1)).replace(/\b(Ab|Sr|Gmbh|Oy|Crl|Kth|Ku|Ucl|Eth|Ntnu)\b/g, m => m.toUpperCase());
export const eur = n => n == null ? '' : n === 0 ? 'Free' : '€' + Math.round(n).toLocaleString('en');
export const fmtDate = d => d ? new Date(d + 'T00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '';
export const daysUntil = d => Math.round((new Date(d) - new Date(TODAY)) / 864e5);

export function prepare(p) {
  const d = p.details || {};
  p.fields = p.fields.map(fieldName);
  p.universities = p.universities.map(titleCase);
  p.languages = (d.languages || []).map(l => l.trim().replace(/^\w/, c => c.toUpperCase())).filter(Boolean);
  p.deadline = d.deadline_scholarship || d.deadline_self_funded || null;
  p.tuition = d.tuition_non_eu_eur_year ?? null;
  p.year = Math.max(0, ...p.years.map(Number));
  p.hay = [p.title, p.acronym, d.summary, ...p.fields, ...p.universities, ...p.countries, ...(d.mobility || []), ...(d.specialisations || [])].join(' ').toLowerCase();
  return p;
}

export async function load() {
  const data = await (await fetch('data/programmes.json')).json();
  return { generated: data.generated, programmes: data.programmes.map(prepare) };
}

const ICONS = {
  search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  moon: '<path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z"/>',
  auto: '<rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8M12 16v4"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/>',
  pin: '<path d="M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/>',
  star: '<path d="m12 3 2.8 5.7 6.2.9-4.5 4.4 1 6.2L12 17.3l-5.5 2.9 1-6.2L3 9.6l6.2-.9z"/>',
  grid: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
  list: '<path d="M8 6h13M8 12h13M8 18h13M3.5 6h.01M3.5 12h.01M3.5 18h.01"/>',
  sliders: '<path d="M4 6h9M17 6h3M4 12h3M11 12h9M4 18h11M19 18h1"/><circle cx="15" cy="6" r="2"/><circle cx="9" cy="12" r="2"/><circle cx="17" cy="18" r="2"/>',
  download: '<path d="M12 4v11M7 10l5 5 5-5M5 20h14"/>',
  x: '<path d="M6 6l12 12M18 6 6 18"/>',
  external: '<path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/>',
  calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>',
  cap: '<path d="m2 9 10-5 10 5-10 5z"/><path d="M6 11v5c3 2.5 9 2.5 12 0v-5M22 9v5"/>',
};
export const icon = n => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${ICONS[n]}</svg>`;

const THEMES = { '': ['auto', 'Theme: auto'], light: ['sun', 'Theme: light'], dark: ['moon', 'Theme: dark'] };
export function initPage() {
  document.querySelectorAll('[data-icon]').forEach(el => el.insertAdjacentHTML('afterbegin', icon(el.dataset.icon)));
  const btn = $('#theme'), html = document.documentElement;
  const show = () => { const [i, label] = THEMES[html.dataset.theme || '']; btn.innerHTML = icon(i); btn.title = label; btn.setAttribute('aria-label', label); };
  btn.onclick = () => {
    const keys = Object.keys(THEMES), next = keys[(keys.indexOf(html.dataset.theme || '') + 1) % keys.length];
    html.dataset.theme = next;
    localStorage.setItem('em-theme', next);
    show();
  };
  show();
}
