// Fetches the latest 30-year Treasury yield and 30-year TIPS (real) yield from
// the US Treasury's daily yield-curve data and writes data/rates.json.
// Breakeven inflation = nominal 30-year yield - 30-year TIPS yield.
// Run: node scripts/update-rates.mjs   (Node 18+)
import { writeFile, readFile } from 'node:fs/promises';

const BASE = 'https://home.treasury.gov/resource-center/data-chart-center/interest-rates/daily-treasury-rates.csv';
const OUT = new URL('../data/rates.json', import.meta.url);

async function fetchCurve(type, year) {
  const url = `${BASE}/${year}/all?type=${type}&field_tdr_date_value=${year}&page&_format=csv`;
  const res = await fetch(url, { headers: { 'User-Agent': 'buffettcalc-rates-updater' } });
  if (!res.ok) throw new Error(`${type} ${year}: HTTP ${res.status}`);
  return { url, rows: parseCsv(await res.text()) };
}

function parseCsv(text) {
  const lines = text.trim().split(/\r?\n/);
  const head = lines[0].split(',').map(h => h.replace(/"/g, '').trim().toUpperCase());
  return lines.slice(1).map(line => {
    const cells = line.split(',');
    const row = {};
    head.forEach((h, i) => { row[h] = cells[i]; });
    return row;
  });
}

// "12/15/2026" -> "2026-12-15"
const isoDate = mdY => { const [m, d, y] = mdY.split('/'); return `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`; };

function thirtyYear(rows) {
  const map = new Map();
  for (const r of rows) {
    const v = parseFloat(r['30 YR']);
    if (r.DATE && Number.isFinite(v)) map.set(isoDate(r.DATE), v);
  }
  return map;
}

async function main() {
  const year = new Date().getUTCFullYear();
  let nominal = new Map(), real = new Map(), sources = {};
  // Early January the new year may have no data yet, so also read last year.
  for (const y of [year, year - 1]) {
    const n = await fetchCurve('daily_treasury_yield_curve', y);
    const r = await fetchCurve('daily_treasury_real_yield_curve', y);
    sources.nominal ??= n.url; sources.real ??= r.url;
    for (const [k, v] of thirtyYear(n.rows)) if (!nominal.has(k)) nominal.set(k, v);
    for (const [k, v] of thirtyYear(r.rows)) if (!real.has(k)) real.set(k, v);
    if ([...nominal.keys()].some(d => real.has(d))) break;
  }
  const common = [...nominal.keys()].filter(d => real.has(d)).sort();
  if (!common.length) throw new Error('No date with both a 30-year nominal and TIPS yield.');
  const asOf = common[common.length - 1];
  const nominal30y = nominal.get(asOf);
  const real30y = real.get(asOf);
  const data = {
    asOf,
    nominal30y,
    real30y,
    breakeven30y: Math.round((nominal30y - real30y) * 100) / 100,
    units: 'percent',
    source: 'U.S. Department of the Treasury, Daily Treasury Par Yield Curve and Par Real Yield Curve Rates',
    sourceUrls: sources
  };

  let old = null;
  try { old = JSON.parse(await readFile(OUT, 'utf8')); } catch {}
  if (old && old.asOf === data.asOf && old.nominal30y === data.nominal30y && old.real30y === data.real30y) {
    console.log('Unchanged:', JSON.stringify(data));
    return;
  }
  await writeFile(OUT, JSON.stringify(data, null, 2) + '\n');
  console.log('Wrote', JSON.stringify(data));
}

main().catch(e => { console.error(e); process.exit(1); });
