// Fetches the European Central Bank's daily euro reference rates and writes
// data/fx.json as units of each currency per 1 US dollar.
// Run: node scripts/update-fx.mjs   (Node 18+)
import { writeFile, readFile } from 'node:fs/promises';

const URL_ECB = 'https://www.ecb.europa.eu/stats/eurofxref/eurofxref-daily.xml';
const OUT = new URL('../data/fx.json', import.meta.url);

const round = x => Number(x.toPrecision(6));

async function main() {
  const res = await fetch(URL_ECB, { headers: { 'User-Agent': 'buffettcalc-fx-updater' } });
  if (!res.ok) throw new Error(`ECB: HTTP ${res.status}`);
  const xml = await res.text();
  const date = (xml.match(/time=['"](\d{4}-\d{2}-\d{2})['"]/) || [])[1];
  const perEur = { EUR: 1 };
  for (const m of xml.matchAll(/currency=['"]([A-Z]{3})['"]\s+rate=['"]([\d.]+)['"]/g)) perEur[m[1]] = Number(m[2]);
  if (!date || !perEur.USD) throw new Error('ECB: could not read the date or the USD rate.');

  // Units of currency per 1 USD = (currency per EUR) / (USD per EUR)
  const rates = {};
  for (const [cur, v] of Object.entries(perEur)) if (cur !== 'USD') rates[cur] = round(v / perEur.USD);
  const data = {
    asOf: date,
    base: 'USD',
    rates: Object.fromEntries(Object.entries(rates).sort()),
    source: 'European Central Bank euro foreign exchange reference rates, converted to per US dollar',
    sourceUrl: URL_ECB
  };

  let old = null;
  try { old = JSON.parse(await readFile(OUT, 'utf8')); } catch {}
  if (old && JSON.stringify(old.rates) === JSON.stringify(data.rates) && old.asOf === data.asOf) {
    console.log('Unchanged:', data.asOf);
    return;
  }
  await writeFile(OUT, JSON.stringify(data, null, 2) + '\n');
  console.log('Wrote', data.asOf, Object.keys(data.rates).length, 'currencies');
}

main().catch(e => { console.error(e); process.exit(1); });
