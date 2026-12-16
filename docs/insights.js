import { $, esc, eur, fmtDate, TODAY, load, initPage } from './common.js';

initPage();

const { generated, programmes: all } = await load();
$('#generated').textContent = generated ? ` · updated ${fmtDate(generated)}` : '';
const N = all.length;
const link = params => './#' + new URLSearchParams(params);
const pct = (n, total = N) => Math.round(100 * n / total) + '%';

function tally(list, key, top) {
  const m = new Map();
  for (const p of list) for (const v of new Set([].concat(key(p) ?? []))) m.set(v, (m.get(v) || 0) + 1);
  const rows = [...m].map(([label, value]) => ({ label, value })).sort((a, b) => b.value - a.value || String(a.label).localeCompare(b.label));
  return top ? rows.slice(0, top) : rows;
}
const median = a => { const s = [...a].sort((x, y) => x - y); return s.length ? (s[(s.length - 1) >> 1] + s[s.length >> 1]) / 2 : null; };

// --- headline tiles
const details = all.filter(p => p.details);
const tuitions = all.map(p => p.tuition).filter(t => t != null);
const paid = tuitions.filter(t => t > 0);
const upcoming = all.filter(p => p.deadline && p.deadline >= TODAY);
const monthly = tally(details.filter(p => p.details.scholarship_monthly_eur), p => p.details.scholarship_monthly_eur)[0];
const unis = new Set(all.flatMap(p => p.universities)), countries = new Set(all.flatMap(p => p.countries));
const nonEuMore = details.filter(p => p.details.tuition_non_eu_eur_year > p.details.tuition_eu_eur_year).length;
const tiles = [
  [N, 'joint master programmes', `${details.length} with details from their website`],
  [unis.size, 'universities & partners', `in ${countries.size} countries`],
  [upcoming.length, 'deadlines still ahead', `next: ${upcoming.length ? fmtDate(upcoming.map(p => p.deadline).sort()[0]) : '–'}`, link({ upcoming: 1 })],
  [monthly ? eur(monthly.label) : '–', 'monthly scholarship', monthly ? `stated by ${monthly.value} programmes` : ''],
  [eur(median(paid)), 'median non‑EU tuition / year', `${tuitions.length - paid.length} programmes are tuition‑free`],
  [nonEuMore, 'charge non‑EU students more', `of ${details.filter(p => p.details.tuition_eu_eur_year != null).length} stating both fees`],
];
$('#tiles').innerHTML = tiles.map(([v, l, s, href]) => `<${href ? `a href="${href}"` : 'div'} class="tile"><strong>${esc(v)}</strong><span>${esc(l)}</span><small>${esc(s)}</small></${href ? 'a' : 'div'}>`).join('');

// --- charts
const monthKey = d => d.slice(0, 7);
const monthEnd = k => { const [y, m] = k.split('-').map(Number); return new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10); };
const monthLabel = k => new Date(k + '-01T00:00').toLocaleDateString('en-GB', { month: 'short', year: '2-digit' });
const deadlineRows = tally(upcoming, p => monthKey(p.deadline)).sort((a, b) => a.label.localeCompare(b.label))
  .map(r => ({ ...r, display: monthLabel(r.label), href: link({ upcoming: 1, before: monthEnd(r.label) }) }));

const TUITION = [[0, 0, 'Free'], [1, 3000, '≤ €3k'], [3001, 6000, '€3–6k'], [6001, 9000, '€6–9k'], [9001, 12000, '€9–12k'], [12001, 1e9, '> €12k']];
const tuitionRows = TUITION.map(([lo, hi, display]) => ({ label: display, display, value: tuitions.filter(t => t >= lo && t <= hi).length, href: hi < 1e9 ? link({ tuition: Math.max(hi, 1000), view: 'table', sort: 'tuition' }) : link({ view: 'table', sort: 'tuition', dir: 'desc' }) }));

const partnerRows = tally(all, p => Math.min(p.universities.length, 8)).sort((a, b) => a.label - b.label)
  .map(r => ({ ...r, display: r.label === 8 ? '8+' : String(r.label), href: link({ sort: 'partners' }) }));

const ielts = all.map(p => +(p.details?.english_requirement?.match(/IELTS[^0-9]{0,25}(\d(?:\.\d)?)/i)?.[1])).filter(x => x >= 4 && x <= 9).map(x => Math.round(x * 2) / 2);
const ieltsRows = tally(ielts.map(x => ({ x })), o => o.x).sort((a, b) => a.label - b.label).map(r => ({ ...r, display: r.label.toFixed(1) }));

const facet = (f, top) => tally(all, p => p[f], top).map(r => ({ ...r, href: link({ [f]: r.label }) }));
const busiest = deadlineRows.reduce((a, b) => (b.value > a.value ? b : a), { value: 0 });
const fields = facet('fields');
const topCountry = facet('countries', 1)[0];

const CHARTS = [
  { group: 'Applying', title: 'When are the deadlines?', note: busiest.value ? `${busiest.display} is the busiest month, with ${busiest.value} deadlines.` : '', rows: deadlineRows, type: 'col', n: upcoming.length, unit: 'deadlines' },
  { group: 'Applying', title: 'Non‑EU tuition per year', note: `Most paid programmes charge between €6k and €12k a year.`, rows: tuitionRows, type: 'col', n: tuitions.length },
  { group: 'Applying', title: 'Minimum IELTS score', note: `The most common requirement is IELTS ${tally(ielts.map(x => ({ x })), o => o.x)[0]?.label.toFixed(1)}.`, rows: ieltsRows, type: 'col', n: ielts.length },
  { group: 'Applying', title: 'Programme length', note: `${pct(all.filter(p => p.duration[0]?.startsWith('24')).length)} of programmes last two years.`, rows: facet('duration').sort((a, b) => parseInt(a.label) - parseInt(b.label)).map(r => ({ ...r, display: r.label.split(' / ')[0] })), type: 'col', n: all.filter(p => p.duration.length).length },
  { group: 'Subjects & languages', title: 'Fields of study', note: `${fields[0].label} leads, with ${fields[0].value} programmes.`, rows: fields, n: N, limit: 10 },
  { group: 'Subjects & languages', title: 'Teaching languages', note: `${pct(tally(all, p => p.languages).find(r => r.label === 'English')?.value || 0, all.filter(p => p.languages.length).length)} of programmes stating a language teach in English; some add a second one.`, rows: facet('languages'), n: all.filter(p => p.languages.length).length, limit: 10 },
  { group: 'Countries & universities', title: 'Host countries', note: `${topCountry.label} takes part in ${pct(topCountry.value)} of all programmes.`, rows: facet('countries'), n: N, limit: 12 },
  { group: 'Countries & universities', title: 'Most active universities', note: 'Number of programmes each institution is a partner in.', rows: facet('universities'), n: N, limit: 12 },
  { group: 'Consortia', title: 'Universities per consortium', note: `A typical programme is run by ${median(all.map(p => p.universities.length))} universities.`, rows: partnerRows, type: 'col', n: N },
  { group: 'Consortia', title: 'Selection year', note: 'Year the programme was (re)selected for EU funding.', rows: facet('years').sort((a, b) => a.label - b.label), type: 'col', n: N },
];

const tip = $('#tip');
function chart(c, i) {
  const rows = c.limit && !c.expanded ? c.rows.slice(0, c.limit) : c.rows;
  const max = Math.max(...c.rows.map(r => r.value), 1);
  const bar = r => {
    const attrs = `data-tip="${esc(`${r.display ?? r.label}: ${r.value} ${c.unit || 'programmes'} (${pct(r.value, c.n)})`)}" aria-label="${esc(`${r.display ?? r.label}, ${r.value}`)}"`;
    const tag = r.href ? `a href="${r.href}"` : 'div tabindex="0"';
    return c.type === 'col'
      ? `<${tag} class="col" ${attrs}><span class="track"><span class="v">${r.value}</span><span class="fill" style="height:${100 * r.value / max}%"></span></span><span class="l">${esc(r.display ?? r.label)}</span></${tag.split(' ')[0]}>`
      : `<${tag} class="row" ${attrs}><span class="l">${esc(r.display ?? r.label)}</span><span class="track"><span class="fill" style="width:${100 * r.value / max}%"></span></span><span class="v">${r.value}</span></${tag.split(' ')[0]}>`;
  };
  const table = `<table class="data"><thead><tr><th>${esc(c.title)}</th><th>Programmes</th><th>Share</th></tr></thead><tbody>${c.rows.map(r => `<tr><td>${esc(r.display ?? r.label)}</td><td>${r.value}</td><td>${pct(r.value, c.n)}</td></tr>`).join('')}</tbody></table>`;
  return `<article class="panel ${c.type === 'col' ? '' : 'wide-rows'}" data-i="${i}">
    <header><h2>${esc(c.title)}</h2><button class="link" data-table>${c.table ? 'Chart' : 'Table'}</button></header>
    <p class="note">${esc(c.note)}</p>
    ${c.table ? table : `<div class="${c.type === 'col' ? 'cols' : 'rows'}">${rows.map(bar).join('')}</div>`}
    <footer><span>n = ${c.n}</span>${c.limit && c.rows.length > c.limit && !c.table ? `<button class="link" data-more>${c.expanded ? 'Show top ' + c.limit : 'Show all ' + c.rows.length}</button>` : ''}</footer>
  </article>`;
}
const draw = () => {
  const groups = [...new Set(CHARTS.map(c => c.group))];
  $('#charts').innerHTML = groups.map(g => `<section class="group"><h2>${esc(g)}</h2><div class="grid">${CHARTS.map((c, i) => c.group === g ? chart(c, i) : '').join('')}</div></section>`).join('');
};
draw();

$('#charts').addEventListener('click', e => {
  const btn = e.target.closest('[data-table], [data-more]');
  if (!btn) return;
  const c = CHARTS[btn.closest('[data-i]').dataset.i];
  btn.hasAttribute('data-table') ? c.table = !c.table : c.expanded = !c.expanded;
  draw();
});
const showTip = el => {
  const r = el.getBoundingClientRect();
  tip.textContent = el.dataset.tip;
  tip.hidden = false;
  tip.style.left = Math.min(innerWidth - tip.offsetWidth - 8, Math.max(8, r.left + r.width / 2 - tip.offsetWidth / 2)) + 'px';
  tip.style.top = (r.top + scrollY - tip.offsetHeight - 8) + 'px';
};
for (const ev of ['mouseover', 'focusin']) document.addEventListener(ev, e => { const el = e.target.closest('[data-tip]'); el ? showTip(el) : tip.hidden = true; });
document.addEventListener('scroll', () => { tip.hidden = true; }, { passive: true });
