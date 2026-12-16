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

const THEMES = { '': ['◐', 'Theme: auto'], light: ['☀', 'Theme: light'], dark: ['☾', 'Theme: dark'] };
export function initTheme() {
  const btn = $('#theme'), html = document.documentElement;
  const show = () => { const [icon, label] = THEMES[html.dataset.theme || '']; btn.textContent = icon; btn.title = label; btn.setAttribute('aria-label', label); };
  btn.onclick = () => {
    const keys = Object.keys(THEMES), next = keys[(keys.indexOf(html.dataset.theme || '') + 1) % keys.length];
    html.dataset.theme = next;
    localStorage.setItem('em-theme', next);
    show();
  };
  show();
}
