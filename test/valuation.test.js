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
