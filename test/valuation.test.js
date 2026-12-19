// Run with: node --test test/
const test = require('node:test');
const assert = require('node:assert/strict');
const V = require('../valuation.js');

const close = (a, b, tol = 1e-6) => assert.ok(Math.abs(a - b) <= tol * Math.max(1, Math.abs(b)), `${a} != ${b}`);

test('owner earnings follows the 1986 definition', () => {
  const oe = V.ownerEarnings({
    netIncome: 1000, oneTimeGains: 60, oneTimeCharges: 10,
    depreciationAmortization: 300, otherNonCash: 20,
    maintenanceCapex: 260, extraWorkingCapital: 30
  });
  // 1000 - 60 + 10 + 300 + 20 - 260 - 30
  assert.equal(oe, 980);
});

test('coupons grow from today\'s owner earnings', () => {
  const c = V.projectCoupons(100, 0.1, 3);
  close(c[0], 110); close(c[1], 121); close(c[2], 133.1);
});

test('intrinsic value matches the formula summary by hand', () => {
  const oe0 = 100, gr = 0.05, N = 3, r = 0.06, g = 0.02, cash = 50;
  let pv = 0, oe = oe0;
  for (let t = 1; t <= N; t++) { oe *= 1 + gr; pv += oe / (1 + r) ** t; }
  const tv = (oe * (1 + g)) / (r - g) / (1 + r) ** N;
  const res = V.intrinsicValue(oe0, gr, N, r, g, cash);
  assert.ok(res.valid);
  close(res.pvExplicit, pv);
  close(res.pvTerminal, tv);
  close(res.intrinsicValue, pv + tv + cash);
});

test('zero growth everywhere reduces to a perpetuity OE / r', () => {
  const res = V.intrinsicValue(100, 0, 10, 0.05, 0, 0);
  close(res.intrinsicValue, 2000);
});

test('r <= g is rejected', () => {
  assert.equal(V.intrinsicValue(100, 0.05, 10, 0.03, 0.03, 0).valid, false);
  assert.equal(V.intrinsicValue(100, 0.05, 10, 0.02, 0.03, 0).valid, false);
});

test('margin of safety price', () => {
  close(V.maxBuyPrice(200, 0.25), 150);
});

test('implied return recovers the discount rate when price = intrinsic value', () => {
  const oe0 = 100, gr = 0.06, N = 10, g = 0.025, cash = 300;
  for (const r of [0.045, 0.08, 0.12, 0.2]) {
    const iv = V.intrinsicValue(oe0, gr, N, r, g, cash).intrinsicValue;
    close(V.impliedReturn(oe0, gr, N, g, iv, cash), r, 1e-7);
  }
});

test('implied return: steady growth gives OE_1 / price + g', () => {
  // When explicit growth equals long-run growth, PV = OE_1 / (k - g).
  const k = V.impliedReturn(100, 0.03, 5, 0.03, 2000, 0);
  close(k, 103 / 2000 + 0.03, 1e-7);
});

test('implied return is null when it cannot exist', () => {
  assert.equal(V.impliedReturn(-5, 0.05, 10, 0.02, 1000, 0), null);
  assert.equal(V.impliedReturn(100, 0.05, 10, 0.02, 100, 200), null);
});

test('retained-earnings test', () => {
  const r = V.retainedEarningsTest(4000, 20000, 27000);
  assert.equal(r.passes, true); close(r.perDollar, 1.75);
  assert.equal(V.retainedEarningsTest(4000, 20000, 22000).passes, false);
});

test('ADR conversions', () => {
  // 1 ADR = 0.5 shares, 0.9 EUR per USD, ADR at $100 -> €180 per share
  close(V.adrToLocalPrice(100, 0.9, 0.5), 180);
  // €180 per share -> $100 per ADR (round trip)
  close(V.perShareToAdrUsd(180, 0.9, 0.5), 100);
  // 1 ADR = 2 shares of a USD reporter: $50 ADR -> $25 per share
  close(V.adrToLocalPrice(50, 1, 2), 25);
  assert.equal(V.adrToLocalPrice(100, 0.9, 0), null);
  assert.equal(V.perShareToAdrUsd(180, null, 0.5), null);
});

/* Growth capital: expected values from the growth-capital fix report
   (r 5.24%, long-run 2.08%, N 10, margin of safety 25%, no excess cash). */
const R_ = 0.0524, GL = 0.0208;
function check(B0, E0, shares, price, rows) {
  for (const [g, y1, ps, buy, k] of rows) {
    const iv = V.intrinsicValue(B0, g, 10, R_, GL, 0, E0);
    close(iv.rows[0].ownerEarnings, y1, 5e-4);
    close(iv.intrinsicValue / shares, ps, 5e-4);
    close(V.maxBuyPrice(iv.intrinsicValue / shares, 0.25), buy, 5e-4);
    close(V.impliedReturn(B0, g, 10, GL, price * shares, 0, E0), k, 5e-3);
  }
}

test('growth capital: AWR expected results', () => {
  check(141.877, 1143, 39.64, 89.48, [
    [0, 141.88, 85.07, 63.80, 0.0507], [0.02, 121.40, 95.78, 71.84, 0.0546], [0.04, 100.00, 108.23, 81.17, 0.0586],
    [0.06, 77.69, 122.67, 92.00, 0.0625], [0.08, 54.47, 139.39, 104.55, 0.0664]]);
});

test('growth capital: ED expected results', () => {
  check(2184, 26295, 371.0, 113.53, [
    [0, 2184.00, 130.46, 97.85, 0.0577], [0.03, 1437.00, 148.42, 111.32, 0.0616], [0.04, 1177.49, 155.22, 116.41, 0.0628]]);
});

test('growth capital: value rises with growth when ROE > r, falls when ROE < r', () => {
  const at = (E0, g) => V.intrinsicValue(100, g, 10, 0.05, 0.02, 0, E0).intrinsicValue;
  // ROE 10% > 5%
  assert.ok(at(1000, 0.02) < at(1000, 0.04) && at(1000, 0.04) < at(1000, 0.06));
  // ROE 4% < 5%
  assert.ok(at(2500, 0.02) > at(2500, 0.04) && at(2500, 0.04) > at(2500, 0.06));
});

test('growth capital: blank equity leaves results unchanged', () => {
  const a = V.intrinsicValue(970, 0.05, 10, 0.0524, 0.0208, 500);
  for (const e of [undefined, null, 0, '']) {
    close(V.intrinsicValue(970, 0.05, 10, 0.0524, 0.0208, 500, e).intrinsicValue, a.intrinsicValue);
  }
  // matches the formula-summary terminal value OE_N (1+g) / (r-g)
  const oeN = a.rows[9].ownerEarnings;
  close(a.terminalValue, oeN * 1.0208 / (0.0524 - 0.0208));
});

test('growth capital: OE_t = B_t (1 - g/ROE) = B_t - E_t * g, with E_t = E_0 (1+g)^t', () => {
  const B0 = 100, E0 = 800, g = 0.05;
  const iv = V.intrinsicValue(B0, g, 3, 0.06, 0.02, 0, E0);
  let E = E0, B = B0;
  for (let t = 0; t < 3; t++) { B *= 1 + g; E *= 1 + g; close(iv.rows[t].ownerEarnings, B - E * g); }
});

test('growth fade: path holds, then steps evenly to the long-run rate by year N', () => {
  const p = V.growthPath(0.06, 10, 0.02, 5);
  for (let t = 0; t < 5; t++) close(p[t], 0.06);
  [0.052, 0.044, 0.036, 0.028, 0.02].forEach((x, i) => close(p[5 + i], x));
  const lin = V.growthPath(0.06, 10, 0.02, 0);
  close(lin[0], 0.056); close(lin[9], 0.02);
  // no fade: hold missing or covering the whole period
  for (const h of [undefined, null, 10, 12]) V.growthPath(0.06, 10, 0.02, h).forEach((x) => close(x, 0.06));
});

test('growth fade: AWR at 6% growth, hold 5 years', () => {
  const shares = 39.64;
  const iv = V.intrinsicValue(141.877, 0.06, 10, 0.0524, 0.0208, 0, 1143, 5);
  close(iv.intrinsicValue / shares, 114.53, 5e-3);
  // flat (no fade) is unchanged
  close(V.intrinsicValue(141.877, 0.06, 10, 0.0524, 0.0208, 0, 1143).intrinsicValue / shares, 122.67, 5e-3);
  // each year is charged at its own growth rate
  const roe = 141.877 / 1143;
  iv.rows.forEach((row) => close(row.growthCapital, row.beforeGrowthCapital * row.growth / roe));
});

test('growth fade: value still rises with growth when ROE > r', () => {
  const at = (g) => V.intrinsicValue(141.877, g, 10, 0.0524, 0.0208, 0, 1143, 5).intrinsicValue;
  assert.ok(at(0.02) < at(0.04) && at(0.04) < at(0.06) && at(0.06) < at(0.08));
});

test('growth fade: implied return uses the faded cash flows', () => {
  const price = 100 * 39.64;
  const k = V.impliedReturn(141.877, 0.06, 10, 0.0208, price, 0, 1143, 5);
  close(V.intrinsicValue(141.877, 0.06, 10, k, 0.0208, 0, 1143, 5).intrinsicValue, price, 1e-3);
});

test('growth capital: negative growth is charged nothing, never added back', () => {
  const iv = V.intrinsicValue(100, -0.03, 10, 0.05, 0.02, 0, 800);
  iv.rows.forEach((row) => { close(row.growthCapital, 0); close(row.ownerEarnings, row.beforeGrowthCapital); });
  // same as treating growth as free while growth is negative
  close(V.intrinsicValue(100, -0.03, 10, 0.05, 0.02, 0, 800).pvExplicit, V.intrinsicValue(100, -0.03, 10, 0.05, 0.02, 0).pvExplicit);
  // negative long-run growth: no charge after year N either
  const t = V.intrinsicValue(100, 0.03, 10, 0.05, -0.01, 0, 800);
  close(t.terminalGrowthCapital, 0);
  // fade crossing zero: only the positive years are charged
  const f = V.intrinsicValue(100, 0.04, 10, 0.05, -0.02, 0, 800, 0);
  f.rows.forEach((row) => assert.ok(row.growthCapital >= 0 && (row.growth > 0 || row.growthCapital === 0)));
});
