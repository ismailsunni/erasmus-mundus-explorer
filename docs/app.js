import { $, esc, eur, fmtDate, daysUntil, TODAY, load, initPage, icon } from './common.js';

initPage();

const FACETS = ['fields', 'duration', 'countries', 'universities', 'languages', 'years'];
let all = [];
const state = { q: '', sel: Object.fromEntries(FACETS.map(f => [f, new Set()])), matchAll: new Set(), upcoming: false, scholarship: false, shortlist: false, deadlineBefore: '', tuition: 30000, sort: 'deadline', desc: false, view: 'cards' };
const shortlist = new Set(JSON.parse(localStorage.getItem('em-shortlist') || '[]'));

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
    const ok = state.matchAll.has(f) ? [...sel].every(v => p[f].includes(v)) : p[f].some(v => sel.has(v));
    if (!ok) return false;
  }
  return true;
}

const SORTS = {
  title: p => p.title.toLowerCase(),
  deadline: p => rankDeadline(p),
  duration: p => parseInt(p.duration[0]) || null,
  scholarship: p => p.details?.scholarship_monthly_eur ?? null,
  tuition: p => p.tuition,
  tuitionEu: p => p.details?.tuition_eu_eur_year ?? null,
  countries: p => p.countries.length || null,
  fields: p => p.fields[0]?.toLowerCase() ?? null,
  year: p => p.year || null,
  partners: p => p.universities.length || null,
};
const DESC_FIRST = new Set(['year', 'partners', 'countries', 'scholarship']);
function comparator(key, desc) {
  const f = SORTS[key], dir = desc ? -1 : 1;
  return (a, b) => {
    const x = f(a), y = f(b);
    if (x == null || y == null) return (x == null) - (y == null);
    return (x < y ? -1 : x > y ? 1 : 0) * dir || a.title.localeCompare(b.title);
  };
}
function rankDeadline(p) {
  if (!p.deadline) return 5e12;
  const t = new Date(p.deadline).getTime();
  return p.deadline >= TODAY ? t : 1e13 - t;
}

function deadlineInfo(p) {
  if (!p.deadline) return { cls: 'muted', date: '', note: '' };
  const n = daysUntil(p.deadline), date = fmtDate(p.deadline);
  if (n < 0) return { cls: 'closed', date, note: 'Closed ' + p.deadline.slice(0, 4) };
  return { cls: n <= 14 ? 'urgent' : n <= 60 ? 'soon' : 'open', date, note: n === 0 ? 'Today' : n === 1 ? 'Tomorrow' : `${n} days left` };
}
function stats(p, extra = '') {
  const d = p.details || {}, dl = deadlineInfo(p), dash = '<span class="muted">—</span>';
  return `<dl class="stats">
    <div title="${esc(fmtDate(p.deadline))}"><dt>Deadline</dt><dd>${dl.date || dash}${dl.note ? `<small class="st ${dl.cls}">${dl.note}</small>` : ''}</dd></div>
    <div><dt>Scholarship</dt><dd>${d.scholarship_monthly_eur ? `${eur(d.scholarship_monthly_eur)}<small>per month</small>` : d.scholarship_available ? 'Yes<small>see website</small>' : dash}</dd></div>
    <div title="Non‑EU tuition per year"><dt>Tuition</dt><dd>${p.tuition != null ? `${eur(p.tuition)}${p.tuition ? '<small>/yr, non‑EU</small>' : ''}` : dash}</dd></div>${extra}
  </dl>`;
}

const star = p => `<button class="star ${shortlist.has(p.id) ? 'on' : ''}" data-star="${esc(p.id)}" title="Add to shortlist" aria-label="Shortlist" aria-pressed="${shortlist.has(p.id)}">${icon('star')}</button>`;
const more = (a, n) => a.slice(0, n).join(' · ') + (a.length > n ? ` +${a.length - n}` : '');
const regions = new Intl.DisplayNames('en', { type: 'region' }), ISO = { 'Cabo Verde': 'CV', 'Bosnia and Herzegovina': 'BA', Germany: 'DE', Serbia: 'RS', 'United Kingdom': 'GB' };
for (let i = 0; i < 676; i++) { const c = String.fromCharCode(65 + i / 26, 65 + i % 26), n = regions.of(c); if (n !== c) ISO[n] ??= c; }

function card(p) {
  const d = p.details || {};
  const meta = [
    p.duration[0] && `<span>${icon('clock')}${esc(p.duration[0].split(' / ')[0])}</span>`,
    p.languages.length && `<span>${icon('globe')}${esc(p.languages.join(', '))}</span>`,
    p.countries.length && `<span class="where" title="${esc((d.mobility?.length ? d.mobility : p.countries).join(' → '))}">${icon('pin')}${esc(more(p.countries, 3))}</span>`,
  ].filter(Boolean).join('');
  return `<article class="card" data-id="${esc(p.id)}" tabindex="0">
    <div class="card-top"><span class="acr">${esc(p.acronym)}</span>${star(p)}</div>
    <h2>${esc(p.title)}</h2>
    ${d.summary ? `<p class="summary">${esc(d.summary)}</p>` : ''}
    ${stats(p)}
    <div class="meta">${meta}</div>
  </article>`;
}

function table(list) {
  const th = (key, label, cls = '') => `<th class="sortable ${cls} ${state.sort === key ? 'on' : ''}" data-sort="${key}" aria-sort="${state.sort === key ? (state.desc ? 'descending' : 'ascending') : 'none'}"><button>${label}<i>${state.sort === key ? (state.desc ? '▼' : '▲') : '↕'}</i></button></th>`;
  return `<div class="table-wrap"><table><thead><tr><th></th>${th('title', 'Programme')}${th('deadline', 'Deadline')}${th('duration', 'Duration', 'hide-sm')}${th('scholarship', 'Scholarship', 'hide-sm')}${th('tuition', 'Tuition non‑EU')}${th('tuitionEu', 'Tuition EU', 'hide-sm')}${th('countries', 'Countries', 'hide-sm')}${th('fields', 'Fields', 'hide-sm')}</tr></thead><tbody>${list.map(p => {
    const d = p.details || {};
    return `<tr data-id="${esc(p.id)}"><td>${star(p)}</td><td class="prog"><strong>${esc(p.acronym)}</strong><span class="muted">${esc(p.title)}</span></td>
      <td class="nowrap">${p.deadline ? `<span class="dot ${deadlineInfo(p).cls}"></span>${fmtDate(p.deadline)}` : '<span class="muted">–</span>'}</td>
      <td class="nowrap hide-sm">${esc(p.duration[0]?.split(' / ')[0] || '')}</td>
      <td class="hide-sm">${d.scholarship_monthly_eur ? eur(d.scholarship_monthly_eur) + '/mo' : d.scholarship_available ? 'Yes' : '<span class="muted">–</span>'}</td>
      <td>${eur(p.tuition) || '<span class="muted">–</span>'}</td><td class="hide-sm">${eur(d.tuition_eu_eur_year) || '<span class="muted">–</span>'}</td>
      <td class="hide-sm nowrap" title="${esc(p.countries.join(', '))}">${esc(more(p.countries.map(c => ISO[c] || c), 4))}</td><td class="hide-sm fields" title="${esc(p.fields.join(', '))}">${esc(more(p.fields, 1))}</td></tr>`;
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
    $('.clr', sec).hidden = !sel.size;
    if (sel.size) sec.open = true;
  }
  const app = [state.upcoming, state.scholarship, state.shortlist, state.deadlineBefore, state.tuition < 30000].filter(Boolean).length;
  $('[data-n="app"]').textContent = app || '';
  $('[data-clear="app"]').hidden = !app;
  $('#apply-filters').textContent = `Show ${current.length} programme${current.length === 1 ? '' : 's'}`;
}

function renderChips() {
  const chips = [];
  for (const f of FACETS) for (const v of state.sel[f]) chips.push(`<button class="chip" data-chip-f="${f}" data-v="${esc(v)}">${esc(v)} ${icon('x')}</button>`);
  if (state.upcoming) chips.push(`<button class="chip" data-chip="upcoming">Upcoming deadline ${icon('x')}</button>`);
  if (state.scholarship) chips.push(`<button class="chip" data-chip="scholarship">Scholarship ${icon('x')}</button>`);
  if (state.shortlist) chips.push(`<button class="chip" data-chip="shortlist">Shortlist ${icon('x')}</button>`);
  if (state.deadlineBefore) chips.push(`<button class="chip" data-chip="deadlineBefore">Before ${fmtDate(state.deadlineBefore)} ${icon('x')}</button>`);
  if (state.tuition < 30000) chips.push(`<button class="chip" data-chip="tuition">≤ ${eur(state.tuition)} ${icon('x')}</button>`);
  $('#chips').innerHTML = chips.join('') + (chips.length > 1 ? '<button class="link" data-chip="all">Clear all</button>' : '');
  $('#active-count').textContent = chips.length || '';
}

let current = [];
function render() {
  current = all.filter(p => matches(p)).sort(comparator(state.sort, state.desc));
  $('#results').className = state.view;
  $('#results').innerHTML = state.view === 'cards' ? current.map(card).join('') : table(current);
  $('#empty').hidden = current.length > 0;
  $('#result-count').innerHTML = `<b>${current.length}</b> ${current.length === 1 ? 'programme' : 'programmes'}${current.length < all.length ? ` <span class="muted">of ${all.length}</span>` : ''}`;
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
  $('#f-deadline-before').value = state.deadlineBefore.split('-').reverse().join('/');
  $('#f-deadline-before').removeAttribute('aria-invalid');
  $('#f-tuition').value = state.tuition;
  $('#o-tuition').textContent = state.tuition < 30000 ? eur(state.tuition) : 'any';
  $('#sort').value = $(`#sort option[value=${state.sort}]`) ? state.sort : '';
  document.querySelectorAll('[data-view]').forEach(b => b.classList.toggle('on', b.dataset.view === state.view));
  $('.sort').hidden = state.view === 'table';
  document.querySelectorAll('[data-mode]').forEach(r => r.checked = state.matchAll.has(r.dataset.mode) === (r.value === 'all'));
}

function writeHash() {
  const h = new URLSearchParams();
  if (state.q) h.set('q', state.q);
  for (const f of FACETS) if (state.sel[f].size) h.set(f, [...state.sel[f]].join('|'));
  for (const k of ['upcoming', 'scholarship', 'shortlist']) if (state[k]) h.set(k, '1');
  if (state.matchAll.size) h.set('all', [...state.matchAll].join('|'));
  if (state.deadlineBefore) h.set('before', state.deadlineBefore);
  if (state.tuition < 30000) h.set('tuition', state.tuition);
  if (state.sort !== 'deadline') h.set('sort', state.sort);
  if (state.desc !== DESC_FIRST.has(state.sort)) h.set('dir', state.desc ? 'desc' : 'asc');
  if (state.view !== 'cards') h.set('view', state.view);
  if (openId) h.set('p', openId);
  history.replaceState(null, '', h.toString() ? '#' + h : location.pathname);
}

function readHash() {
  const h = new URLSearchParams(location.hash.slice(1));
  state.q = (h.get('q') || '').toLowerCase();
  for (const f of FACETS) state.sel[f] = new Set(h.get(f)?.split('|').filter(Boolean) || []);
  for (const k of ['upcoming', 'scholarship', 'shortlist']) state[k] = h.get(k) === '1';
  state.matchAll = new Set(h.get('all')?.split('|').filter(f => FACETS.includes(f)) || []);
  state.deadlineBefore = h.get('before') || '';
  state.tuition = +h.get('tuition') || 30000;
  state.sort = SORTS[h.get('sort')] ? h.get('sort') : 'deadline';
  state.desc = h.has('dir') ? h.get('dir') === 'desc' : DESC_FIRST.has(state.sort);
  state.view = h.get('view') === 'table' ? 'table' : 'cards';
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
  const section = (title, rows) => rows.trim() ? `<section><h3>${title}</h3><dl class="kv">${rows}</dl></section>` : '';
  const dlg = $('#detail');
  dlg.innerHTML = `<div class="dlg-head"><span class="acr">${esc(p.acronym)}</span><span class="spacer"></span>${star(p)}<button class="icon-btn" data-close aria-label="Close">${icon('x')}</button></div>
    <div class="dlg-body">
    <h2 tabindex="-1" autofocus>${esc(p.title)}</h2>
    ${d.summary ? `<p class="lead">${esc(d.summary)}</p>` : '<p class="muted">No details could be extracted from the programme website — check it directly.</p>'}
    <div class="actions">
      <a class="btn primary" href="${esc(p.url)}" target="_blank" rel="noopener">Programme website ${icon('external')}</a>
      ${d.apply_url ? `<a class="btn" href="${esc(d.apply_url)}" target="_blank" rel="noopener">Apply ${icon('external')}</a>` : ''}
      ${p.project_url ? `<a class="btn" href="${esc(p.project_url)}" target="_blank" rel="noopener">EU project page ${icon('external')}</a>` : ''}
    </div>
    ${stats(p, `<div><dt>Duration</dt><dd>${esc(p.duration[0]?.split(' / ')[0] || '—')}${p.duration[0]?.includes(' / ') ? `<small>${esc(p.duration[0].split(' / ')[1])}</small>` : ''}</dd></div>`)}
    ${section('Application', row('Scholarship deadline', d.deadline_scholarship && fmtDate(d.deadline_scholarship)) + row('Self‑funded deadline', d.deadline_self_funded && fmtDate(d.deadline_self_funded)) + row('Applications open', d.application_opens && fmtDate(d.application_opens)) + row('Deadline note', esc(d.deadline_note)) + row('Intake', esc(d.intake)) + row('Application fee', d.application_fee_eur != null && eur(d.application_fee_eur)))}
    ${section('Costs & funding', row('Scholarship', [d.scholarship_monthly_eur && eur(d.scholarship_monthly_eur) + ' / month', esc(d.scholarship_note)].filter(Boolean).join('<br>')) + row('Tuition (non‑EU)', d.tuition_non_eu_eur_year != null && eur(d.tuition_non_eu_eur_year) + ' / year') + row('Tuition (EU)', d.tuition_eu_eur_year != null && eur(d.tuition_eu_eur_year) + ' / year') + row('Tuition note', esc(d.tuition_note)))}
    ${section('Requirements', row('Languages', esc(p.languages.join(', '))) + row('English', esc(d.english_requirement)) + row('Entry requirements', esc(d.entry_requirements)))}
    ${section('Programme', row('Degree', esc(d.degree)) + row('Duration', esc(p.duration.join(', '))) + row('Mobility', d.mobility?.length && esc(d.mobility.join(' → '))) + row('Specialisations', list(d.specialisations)) + row('Fields', esc(p.fields.join(', '))) + row('Selected in', esc(p.years.join(', '))) + row('Contact', d.contact_email && `<a href="mailto:${esc(d.contact_email)}">${esc(d.contact_email)}</a>`))}
    <section><h3>Universities & partners <span class="muted">${p.universities.length}</span></h3>${list(p.universities)}</section>
    <section><h3>Countries</h3><p>${esc(p.countries.join(', '))}</p></section>
    </div>`;
  if (!dlg.open) dlg.showModal();
  writeHash();
}

function toggleStar(id) {
  shortlist.has(id) ? shortlist.delete(id) : shortlist.add(id);
  localStorage.setItem('em-shortlist', JSON.stringify([...shortlist]));
  document.querySelectorAll(`[data-star="${CSS.escape(id)}"]`).forEach(b => { b.classList.toggle('on', shortlist.has(id)); b.setAttribute('aria-pressed', shortlist.has(id)); });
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
    else if (el.dataset.mode) el.value === 'all' ? state.matchAll.add(el.dataset.mode) : state.matchAll.delete(el.dataset.mode);
    else if (el.id === 'f-upcoming') state.upcoming = el.checked;
    else if (el.id === 'f-scholarship') state.scholarship = el.checked;
    else if (el.id === 'f-shortlist') state.shortlist = el.checked;
    else if (el.id === 'f-deadline-picker') state.deadlineBefore = el.value;
    else if (el.id === 'f-deadline-before') {
      const m = el.value.trim().match(/^(\d{1,2})\D(\d{1,2})\D(\d{4})$/), iso = m && `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
      if (el.value.trim() && !(iso && !isNaN(new Date(iso)))) return el.setAttribute('aria-invalid', 'true');
      state.deadlineBefore = iso || '';
    }
    else return;
    render();
  });
  $('#f-tuition').addEventListener('input', e => { state.tuition = +e.target.value; render(); });
  document.querySelectorAll('.opt-search').forEach(i => i.addEventListener('input', renderFacets));
  const APP_RESET = { upcoming: false, scholarship: false, shortlist: false, deadlineBefore: '', tuition: 30000 };
  $('#clear').onclick = () => { for (const f of FACETS) state.sel[f].clear(); Object.assign(state, APP_RESET, { q: '', matchAll: new Set() }); $('#q').value = ''; render(); };
  $('#filters').addEventListener('click', e => {
    const f = e.target.dataset.clear;
    if (!f) return;
    e.preventDefault();
    f === 'app' ? Object.assign(state, APP_RESET) : state.sel[f].clear();
    render();
  });
  const setSort = (key, desc) => { state.sort = key; state.desc = desc; render(); };
  $('#sort').onchange = e => setSort(e.target.value, DESC_FIRST.has(e.target.value));
  $('#results').addEventListener('click', e => {
    const th = e.target.closest('[data-sort]');
    if (th) setSort(th.dataset.sort, state.sort === th.dataset.sort ? !state.desc : DESC_FIRST.has(th.dataset.sort));
  });
  document.querySelectorAll('[data-view]').forEach(b => b.onclick = () => { state.view = b.dataset.view; render(); });
  $('#export').onclick = exportCsv;
  $('#pick-date').onclick = () => { $('#f-deadline-picker').value = state.deadlineBefore; $('#f-deadline-picker').showPicker(); };
  const sheet = open => document.body.classList.toggle('show-filters', open);
  $('#open-filters').onclick = () => sheet(true);
  $('#close-filters').onclick = $('#apply-filters').onclick = $('#backdrop').onclick = () => sheet(false);
  $('#filters').addEventListener('click', e => {
    const m = e.target.closest('[data-more]');
    if (m) { expanded.has(m.dataset.more) ? expanded.delete(m.dataset.more) : expanded.add(m.dataset.more); renderFacets(); }
  });
  $('#chips').onclick = e => {
    const c = e.target.closest('.chip');
    if (e.target.closest('[data-chip="all"]')) return $('#clear').click();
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

const data = await load();
all = data.programmes;
$('#count-total').textContent = all.length;
$('#generated').textContent = data.generated ? ` · updated ${fmtDate(data.generated)}` : '';
const initial = readHash();
bind();
render();
if (initial) openDetail(initial);
