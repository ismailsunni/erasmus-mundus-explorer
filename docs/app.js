const FIELD_NAMES = {
  AI: 'Artificial Intelligence', ARCH: 'Architecture', ELECTR: 'Electronics', ENER: 'Energy', FOOD: 'Food',
  MATER: 'Materials', MECH: 'Mechanical Engineering', NUCL: 'Nuclear', QUANTIC: 'Quantum', SOUND: 'Sound & Acoustics',
  SPACE: 'Space', WATER: 'Water', 'Agro (AGR)': 'Agriculture', 'Geo (GEO)': 'Geography', 'Med (MED)': 'Medicine & Health',
  'Psycology (PSY)': 'Psychology',
};
const FACETS = ['fields', 'duration', 'countries', 'universities', 'languages', 'years'];
const SMALL = new Set(['of', 'de', 'di', 'da', 'del', 'della', 'des', 'du', 'la', 'le', 'and', 'en', 'for', 'the', 'i', 'y', 'e', 'et', 'zu', 'van', 'der', 'in', 'am', 'an', 'na', 'w', 'v']);
const TODAY = new Date().toISOString().slice(0, 10);
const $ = (s, el = document) => el.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);

const fieldName = f => FIELD_NAMES[f] || f.replace(/\s*\([A-Z]+\)$/, '');
const titleCase = s => s.toLowerCase().replace(/[\p{L}']+/gu, (w, i) =>
  i && SMALL.has(w) ? w : w[0].toUpperCase() + w.slice(1)).replace(/\b(Ab|Sr|Gmbh|Oy|Crl|Kth|Ku|Ucl|Eth|Ntnu)\b/g, m => m.toUpperCase());
const eur = n => n == null ? '' : n === 0 ? 'Free' : '€' + Math.round(n).toLocaleString('en');
const fmtDate = d => d ? new Date(d + 'T00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '';
const daysUntil = d => Math.round((new Date(d) - new Date(TODAY)) / 864e5);

let all = [];
const state = { q: '', sel: Object.fromEntries(FACETS.map(f => [f, new Set()])), cmode: 'any', upcoming: false, scholarship: false, shortlist: false, deadlineBefore: '', tuition: 30000, sort: 'deadline', view: 'cards' };
const shortlist = new Set(JSON.parse(localStorage.getItem('em-shortlist') || '[]'));

function prepare(p) {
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

function matches(p, skip) {
  if (state.q && !state.q.split(/\s+/).every(t => p.hay.includes(t))) return false;
  if (state.upcoming && !(p.deadline && p.deadline >= TODAY)) return false;
  if (state.scholarship && p.details?.scholarship_available === false) return false;
  if (state.shortlist && !shortlist.has(p.id)) return false;
  if (state.deadlineBefore && !(p.deadline && p.deadline <= state.deadlineBefore)) return false;
  if (state.tuition < 30000 && !(p.tuition != null && p.tuition <= state.tuition)) return false;
  for (const f of FACETS) {
    const sel = state.sel[f];
    if (f === skip || !sel.size) continue;
    const ok = f === 'countries' && state.cmode === 'all' ? [...sel].every(v => p[f].includes(v)) : p[f].some(v => sel.has(v));
    if (!ok) return false;
  }
  return true;
}

const SORTS = {
  title: (a, b) => a.title.localeCompare(b.title),
  deadline: (a, b) => rankDeadline(a) - rankDeadline(b) || a.title.localeCompare(b.title),
  tuition: (a, b) => (a.tuition ?? 1e9) - (b.tuition ?? 1e9),
  year: (a, b) => b.year - a.year || a.title.localeCompare(b.title),
  partners: (a, b) => b.universities.length - a.universities.length,
};
function rankDeadline(p) {
  if (!p.deadline) return 5e12;
  const t = new Date(p.deadline).getTime();
  return p.deadline >= TODAY ? t : 1e13 - t;
}

function deadlineBadge(p) {
  if (!p.deadline) return p.details?.deadline_note ? `<span class="badge muted" title="${esc(p.details.deadline_note)}">Deadline: see site</span>` : '';
  const n = daysUntil(p.deadline);
  if (n < 0) return `<span class="badge closed">Closed ${fmtDate(p.deadline)}</span>`;
  const cls = n <= 14 ? 'urgent' : n <= 60 ? 'soon' : 'open';
  return `<span class="badge ${cls}">Deadline ${fmtDate(p.deadline)} · ${n === 0 ? 'today' : n === 1 ? 'tomorrow' : n + ' days'}</span>`;
}

const star = p => `<button class="star ${shortlist.has(p.id) ? 'on' : ''}" data-star="${esc(p.id)}" title="Add to shortlist" aria-label="Shortlist">${shortlist.has(p.id) ? '★' : '☆'}</button>`;

function card(p) {
  const d = p.details || {};
  const facts = [
    p.duration[0] && `<span>⏱ ${esc(p.duration[0].replace(' / ', ' · '))}</span>`,
    d.scholarship_monthly_eur && `<span>💶 ${eur(d.scholarship_monthly_eur)}/month</span>`,
    p.tuition != null && `<span>🎓 ${eur(p.tuition)}/yr non‑EU</span>`,
    p.languages.length && `<span>🗣 ${esc(p.languages.join(', '))}</span>`,
  ].filter(Boolean).join('');
  const route = d.mobility?.length ? d.mobility.join(' → ') : p.countries.join(' · ');
  return `<article class="card" data-id="${esc(p.id)}" tabindex="0">
    <div class="card-top"><span class="acr">${esc(p.acronym)}</span>${star(p)}</div>
    <h2>${esc(p.title)}</h2>
    <div class="badges">${deadlineBadge(p)}</div>
    <p class="summary">${esc(d.summary || '')}</p>
    <div class="facts">${facts}</div>
    ${route ? `<p class="route" title="${esc(route)}">📍 ${esc(route)}</p>` : ''}
    <div class="tags">${p.fields.map(f => `<span class="tag">${esc(f)}</span>`).join('')}</div>
  </article>`;
}

function table(list) {
  return `<div class="table-wrap"><table><thead><tr><th></th><th>Programme</th><th>Deadline</th><th>Duration</th><th>Scholarship</th><th>Tuition non‑EU</th><th>Tuition EU</th><th>Countries</th><th>Fields</th></tr></thead><tbody>${list.map(p => {
    const d = p.details || {};
    return `<tr data-id="${esc(p.id)}"><td>${star(p)}</td><td><strong>${esc(p.acronym)}</strong><br><span class="muted">${esc(p.title)}</span></td>
      <td class="nowrap">${p.deadline ? `<span class="${p.deadline < TODAY ? 'muted' : ''}">${fmtDate(p.deadline)}</span>` : '<span class="muted">–</span>'}</td>
      <td class="nowrap">${esc(p.duration[0]?.split(' / ')[0] || '')}</td>
      <td>${d.scholarship_monthly_eur ? eur(d.scholarship_monthly_eur) + '/mo' : d.scholarship_available ? 'Yes' : '<span class="muted">–</span>'}</td>
      <td>${eur(p.tuition) || '<span class="muted">–</span>'}</td><td>${eur(d.tuition_eu_eur_year) || '<span class="muted">–</span>'}</td>
      <td>${esc(p.countries.join(', '))}</td><td>${esc(p.fields.join(', '))}</td></tr>`;
  }).join('')}</tbody></table></div>`;
}

const expanded = new Set();
function renderFacets() {
  for (const f of FACETS) {
    const sec = $(`[data-facet="${f}"]`), box = $('.opts', sec), sel = state.sel[f];
    const counts = new Map();
    for (const p of all) if (matches(p, f)) for (const v of new Set(p[f])) counts.set(v, (counts.get(v) || 0) + 1);
    const values = [...new Set(all.flatMap(p => p[f]))];
    values.sort(f === 'years' ? (a, b) => b - a : f === 'duration' ? undefined : (a, b) => (counts.get(b) || 0) - (counts.get(a) || 0) || a.localeCompare(b));
    const filter = $('.opt-search', sec)?.value.toLowerCase() || '';
    let shown = values.filter(v => !filter || v.toLowerCase().includes(filter) || sel.has(v));
    const limit = +sec.dataset.limit, hidden = limit && !filter && !expanded.has(f) ? Math.max(0, shown.length - limit) : 0;
    if (hidden) shown = [...shown.slice(0, limit), ...shown.slice(limit).filter(v => sel.has(v))];
    const pills = sec.dataset.style === 'pills';
    box.className = pills ? 'opts pills' : 'opts';
    box.innerHTML = shown.map(v => {
      const n = counts.get(v) || 0, on = sel.has(v), label = f === 'duration' ? v.split(' / ')[0] : v;
      return `<label class="opt ${!n && !on ? 'zero' : ''}" title="${esc(v)}"><input type="checkbox" data-f="${f}" value="${esc(v)}" ${on ? 'checked' : ''}>${pills ? `<span>${esc(label)} <small>${n}</small></span>` : `<span>${esc(label)}</span><em>${n}</em>`}</label>`;
    }).join('') + (hidden ? `<button class="link more" data-more="${f}">Show all ${values.length}</button>` : limit && expanded.has(f) && !filter ? `<button class="link more" data-more="${f}">Show less</button>` : '');
    $('.n', sec).textContent = sel.size || '';
    if (sel.size) sec.open = true;
  }
  const app = [state.upcoming, state.scholarship, state.shortlist, state.deadlineBefore, state.tuition < 30000].filter(Boolean).length;
  $('[data-n="app"]').textContent = app || '';
  $('#apply-filters').textContent = `Show ${current.length} programme${current.length === 1 ? '' : 's'}`;
}

function renderChips() {
  const chips = [];
  for (const f of FACETS) for (const v of state.sel[f]) chips.push(`<button class="chip" data-chip-f="${f}" data-v="${esc(v)}">${esc(v)} ✕</button>`);
  if (state.upcoming) chips.push(`<button class="chip" data-chip="upcoming">Upcoming deadline ✕</button>`);
  if (state.scholarship) chips.push(`<button class="chip" data-chip="scholarship">Scholarship ✕</button>`);
  if (state.shortlist) chips.push(`<button class="chip" data-chip="shortlist">Shortlist ✕</button>`);
  if (state.deadlineBefore) chips.push(`<button class="chip" data-chip="deadlineBefore">Before ${fmtDate(state.deadlineBefore)} ✕</button>`);
  if (state.tuition < 30000) chips.push(`<button class="chip" data-chip="tuition">≤ ${eur(state.tuition)} ✕</button>`);
  $('#chips').innerHTML = chips.join('');
  $('#active-count').textContent = chips.length || '';
}

let current = [];
function render() {
  current = all.filter(p => matches(p)).sort(SORTS[state.sort]);
  $('#results').className = state.view;
  $('#results').innerHTML = state.view === 'cards' ? current.map(card).join('') : table(current);
  $('#empty').hidden = current.length > 0;
  $('#result-count').textContent = `${current.length} of ${all.length}`;
  $('#shortlist-count').textContent = shortlist.size;
  renderFacets();
  renderChips();
  syncControls();
  writeHash();
}

function syncControls() {
  $('#q').value !== state.q && document.activeElement !== $('#q') && ($('#q').value = state.q);
  $('#f-upcoming').checked = state.upcoming;
  $('#f-scholarship').checked = state.scholarship;
  $('#f-shortlist').checked = state.shortlist;
  $('#f-deadline-before').value = state.deadlineBefore;
  $('#f-tuition').value = state.tuition;
  $('#o-tuition').textContent = state.tuition < 30000 ? eur(state.tuition) : 'any';
  $('#sort').value = state.sort;
  document.querySelectorAll('[data-view]').forEach(b => b.classList.toggle('on', b.dataset.view === state.view));
  document.querySelector(`[name=cmode][value=${state.cmode}]`).checked = true;
}

function writeHash() {
  const h = new URLSearchParams();
  if (state.q) h.set('q', state.q);
  for (const f of FACETS) if (state.sel[f].size) h.set(f, [...state.sel[f]].join('|'));
  for (const k of ['upcoming', 'scholarship', 'shortlist']) if (state[k]) h.set(k, '1');
  if (state.cmode === 'all') h.set('cmode', 'all');
  if (state.deadlineBefore) h.set('before', state.deadlineBefore);
  if (state.tuition < 30000) h.set('tuition', state.tuition);
  if (state.sort !== 'deadline') h.set('sort', state.sort);
  if (state.view !== 'cards') h.set('view', state.view);
  if (openId) h.set('p', openId);
  history.replaceState(null, '', h.toString() ? '#' + h : location.pathname);
}

function readHash() {
  const h = new URLSearchParams(location.hash.slice(1));
  state.q = h.get('q') || '';
  for (const f of FACETS) state.sel[f] = new Set(h.get(f)?.split('|').filter(Boolean) || []);
  for (const k of ['upcoming', 'scholarship', 'shortlist']) state[k] = h.get(k) === '1';
  state.cmode = h.get('cmode') === 'all' ? 'all' : 'any';
  state.deadlineBefore = h.get('before') || '';
  state.tuition = +h.get('tuition') || 30000;
  state.sort = SORTS[h.get('sort')] ? h.get('sort') : 'deadline';
  state.view = h.get('view') === 'table' && innerWidth > 900 ? 'table' : 'cards';
  return h.get('p');
}

let openId = null;
function openDetail(id) {
  const p = all.find(x => x.id === id);
  if (!p) return;
  openId = id;
  const d = p.details || {};
  const row = (k, v) => v ? `<dt>${k}</dt><dd>${v}</dd>` : '';
  const list = a => a?.length ? `<ul>${a.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : '';
  const dlg = $('#detail');
  dlg.innerHTML = `<div class="dlg-head"><div><span class="acr">${esc(p.acronym)}</span>${star(p)}</div><button class="icon" data-close aria-label="Close" autofocus>✕</button></div>
    <h2>${esc(p.title)}</h2>
    <div class="badges">${deadlineBadge(p)}</div>
    ${d.summary ? `<p>${esc(d.summary)}</p>` : '<p class="muted">No details could be extracted from the programme website — check it directly.</p>'}
    <div class="actions">
      <a class="btn primary" href="${esc(p.url)}" target="_blank" rel="noopener">Programme website ↗</a>
      ${d.apply_url ? `<a class="btn" href="${esc(d.apply_url)}" target="_blank" rel="noopener">Apply ↗</a>` : ''}
      ${p.project_url ? `<a class="btn" href="${esc(p.project_url)}" target="_blank" rel="noopener">EU project page ↗</a>` : ''}
    </div>
    <dl>
      ${row('Scholarship deadline', d.deadline_scholarship && fmtDate(d.deadline_scholarship))}
      ${row('Self‑funded deadline', d.deadline_self_funded && fmtDate(d.deadline_self_funded))}
      ${row('Applications open', d.application_opens && fmtDate(d.application_opens))}
      ${row('Deadline note', esc(d.deadline_note))}
      ${row('Intake', esc(d.intake))}
      ${row('Duration', esc(p.duration.join(', ')))}
      ${row('Degree', esc(d.degree))}
      ${row('Scholarship', [d.scholarship_monthly_eur && eur(d.scholarship_monthly_eur) + ' / month', esc(d.scholarship_note)].filter(Boolean).join('<br>'))}
      ${row('Tuition (non‑EU)', d.tuition_non_eu_eur_year != null && eur(d.tuition_non_eu_eur_year) + ' / year')}
      ${row('Tuition (EU)', d.tuition_eu_eur_year != null && eur(d.tuition_eu_eur_year) + ' / year')}
      ${row('Tuition note', esc(d.tuition_note))}
      ${row('Application fee', d.application_fee_eur != null && eur(d.application_fee_eur))}
      ${row('Languages', esc(p.languages.join(', ')))}
      ${row('English', esc(d.english_requirement))}
      ${row('Entry requirements', esc(d.entry_requirements))}
      ${row('Mobility', d.mobility?.length && esc(d.mobility.join(' → ')))}
      ${row('Specialisations', list(d.specialisations))}
      ${row('Fields', esc(p.fields.join(', ')))}
      ${row('Selected in', esc(p.years.join(', ')))}
      ${row('Contact', d.contact_email && `<a href="mailto:${esc(d.contact_email)}">${esc(d.contact_email)}</a>`)}
    </dl>
    <h3>Universities & partners (${p.universities.length})</h3>${list(p.universities)}
    <h3>Countries</h3><p>${esc(p.countries.join(', '))}</p>`;
  if (!dlg.open) dlg.showModal();
  writeHash();
}

function toggleStar(id) {
  shortlist.has(id) ? shortlist.delete(id) : shortlist.add(id);
  localStorage.setItem('em-shortlist', JSON.stringify([...shortlist]));
  document.querySelectorAll(`[data-star="${CSS.escape(id)}"]`).forEach(b => { b.classList.toggle('on'); b.textContent = shortlist.has(id) ? '★' : '☆'; });
  $('#shortlist-count').textContent = shortlist.size;
  if (state.shortlist) render();
}

function exportCsv() {
  const cols = ['acronym', 'title', 'url', 'deadline', 'duration', 'scholarship_monthly_eur', 'tuition_non_eu_eur_year', 'tuition_eu_eur_year', 'languages', 'countries', 'fields', 'universities'];
  const val = (p, c) => { const v = p[c] ?? p.details?.[c]; return Array.isArray(v) ? v.join('; ') : v ?? ''; };
  const csv = [cols.join(','), ...current.map(p => cols.map(c => `"${String(val(p, c)).replace(/"/g, '""')}"`).join(','))].join('\n');
  const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(new Blob([csv], { type: 'text/csv' })), download: 'erasmus-mundus.csv' });
  a.click();
}

function bind() {
  let t;
  $('#q').addEventListener('input', e => { clearTimeout(t); t = setTimeout(() => { state.q = e.target.value.trim().toLowerCase(); render(); }, 120); });
  document.addEventListener('keydown', e => { if (e.key === '/' && document.activeElement.tagName !== 'INPUT') { e.preventDefault(); $('#q').focus(); } });
  $('#filters').addEventListener('change', e => {
    const el = e.target;
    if (el.dataset.f) el.checked ? state.sel[el.dataset.f].add(el.value) : state.sel[el.dataset.f].delete(el.value);
    else if (el.name === 'cmode') state.cmode = el.value;
    else if (el.id === 'f-upcoming') state.upcoming = el.checked;
    else if (el.id === 'f-scholarship') state.scholarship = el.checked;
    else if (el.id === 'f-shortlist') state.shortlist = el.checked;
    else if (el.id === 'f-deadline-before') state.deadlineBefore = el.value;
    else return;
    render();
  });
  $('#f-tuition').addEventListener('input', e => { state.tuition = +e.target.value; render(); });
  document.querySelectorAll('.opt-search').forEach(i => i.addEventListener('input', renderFacets));
  $('#clear').onclick = () => { for (const f of FACETS) state.sel[f].clear(); Object.assign(state, { q: '', upcoming: false, scholarship: false, shortlist: false, deadlineBefore: '', tuition: 30000, cmode: 'any' }); $('#q').value = ''; render(); };
  $('#sort').onchange = e => { state.sort = e.target.value; render(); };
  document.querySelectorAll('[data-view]').forEach(b => b.onclick = () => { state.view = b.dataset.view; render(); });
  $('#export').onclick = exportCsv;
  const sheet = open => document.body.classList.toggle('show-filters', open);
  $('#open-filters').onclick = () => sheet(true);
  $('#close-filters').onclick = $('#apply-filters').onclick = $('#backdrop').onclick = () => sheet(false);
  $('#filters').addEventListener('click', e => {
    const m = e.target.closest('[data-more]');
    if (m) { expanded.has(m.dataset.more) ? expanded.delete(m.dataset.more) : expanded.add(m.dataset.more); renderFacets(); }
  });
  $('#chips').onclick = e => {
    const c = e.target.closest('.chip');
    if (!c) return;
    if (c.dataset.chipF) state.sel[c.dataset.chipF].delete(c.dataset.v);
    else state[c.dataset.chip] = c.dataset.chip === 'tuition' ? 30000 : c.dataset.chip === 'deadlineBefore' ? '' : false;
    render();
  };
  document.addEventListener('click', e => {
    const s = e.target.closest('[data-star]');
    if (s) return toggleStar(s.dataset.star);
    if (e.target.closest('[data-close]') || e.target === $('#detail')) return $('#detail').close();
    const item = e.target.closest('#results [data-id]');
    if (item && !e.target.closest('a')) openDetail(item.dataset.id);
  });
  $('#results').addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.dataset.id) openDetail(e.target.dataset.id); });
  $('#detail').addEventListener('close', () => { openId = null; writeHash(); });
}

const res = await fetch('data/programmes.json');
const data = await res.json();
all = data.programmes.map(prepare);
$('#count-total').textContent = all.length;
$('#generated').textContent = data.generated ? ` · updated ${fmtDate(data.generated)}` : '';
const initial = readHash();
bind();
render();
if (initial) openDetail(initial);
