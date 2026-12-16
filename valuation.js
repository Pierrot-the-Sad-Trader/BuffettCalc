/*
 * Calculation core for the Buffett valuation calculator.
 * Every formula here comes from docs/buffett-valuation-process.md
 * ("Formula summary" section). Nothing else is modelled.
 *
 * All rates are decimals (0.045 = 4.5%). Money figures are whole-business
 * amounts in any one unit (e.g. millions); per-share figures divide by shares.
 */
(function (root) {
  'use strict';

  /**
   * Step 2 - Owner earnings (1986 letter):
   *   reported earnings
   *   + D&A and other non-cash charges
   *   - maintenance capex
   *   - additional working capital needed
   * One-time items are removed so the figure reflects normal earning power.
   * Stock-based compensation is a real expense and is NOT added back, so
   * there is deliberately no input for it.
   */
  function ownerEarnings(i) {
    const normalizedEarnings =
      i.netIncome - i.oneTimeGains + i.oneTimeCharges;
    return (
      normalizedEarnings +
      i.depreciationAmortization +
      i.otherNonCash -
      i.maintenanceCapex -
      i.extraWorkingCapital
    );
  }

  /**
   * Step 3 - Estimate the coupons: OE_1..OE_N, growing from today's owner
   * earnings at the explicit growth rate.
   */
  function projectCoupons(oe0, growth, years) {
    const out = [];
    let oe = oe0;
    for (let t = 1; t <= years; t++) {
      oe = oe * (1 + growth);
      out.push(oe);
    }
    return out;
  }

  /**
   * Present value of the coupons at discount rate r:
   *   sum_{t=1..N} OE_t / (1+r)^t  +  [OE_N (1+g) / (r-g)] / (1+r)^N
   * Returns the pieces so the UI can show them. Requires r > g.
   */
  function presentValue(coupons, r, g) {
    if (!(r > g)) {
      return { valid: false, reason: 'Discount rate must be above long-run growth (r > g).' };
    }
    const N = coupons.length;
    let pvExplicit = 0;
    const rows = coupons.map(function (oe, idx) {
      const t = idx + 1;
      const df = 1 / Math.pow(1 + r, t);
      pvExplicit += oe * df;
      return { year: t, ownerEarnings: oe, discountFactor: df, presentValue: oe * df };
    });
    const oeN = N > 0 ? coupons[N - 1] : 0;
    const terminalValue = (oeN * (1 + g)) / (r - g);
    const pvTerminal = terminalValue / Math.pow(1 + r, N);
    return {
      valid: true,
      rows: rows,
      pvExplicit: pvExplicit,
      terminalValue: terminalValue,
      pvTerminal: pvTerminal,
      total: pvExplicit + pvTerminal
    };
  }

  /**
   * Steps 4-5 - Intrinsic value = PV of owner earnings (at the long-term
   * Treasury rate, no risk premium) + excess cash. Debt is not subtracted.
   */
  function intrinsicValue(oe0, growth, years, r, g, excessCash) {
    const coupons = projectCoupons(oe0, growth, years);
    const pv = presentValue(coupons, r, g);
    if (!pv.valid) return pv;
    return Object.assign({}, pv, {
      excessCash: excessCash,
      intrinsicValue: pv.total + excessCash
    });
  }

  /**
   * Step 6 - buy only if price <= intrinsic value * (1 - margin of safety).
   */
  function maxBuyPrice(intrinsic, marginOfSafety) {
    return intrinsic * (1 - marginOfSafety);
  }

  /**
   * Step 7 - Implied return k: the rate at which the same projected cash
   * flows have a present value equal to today's price.
   *
   * The price of the whole business also buys the excess cash, so the cash
   * is netted from the price: PV(coupons at k) = price - excess cash.
   * PV falls steadily as k rises (for positive coupons), so bisection finds k.
   * Returns null if no rate fits (e.g. non-positive owner earnings or price
   * at or below the excess cash).
   */
  function impliedReturn(oe0, growth, years, g, price, excessCash) {
    const target = price - excessCash;
    if (!(target > 0) || !(oe0 > 0)) return null;
    const coupons = projectCoupons(oe0, growth, years);
    const pvAt = function (k) { return presentValue(coupons, k, g).total; };

    let lo = g + 1e-9;
    let hi = Math.max(g + 0.01, 1);
    // Widen the upper bound until PV(hi) is below the target.
    let guard = 0;
    while (pvAt(hi) > target && guard < 60) { hi *= 2; guard++; }
    if (pvAt(hi) > target) return null;
    if (pvAt(lo) < target) return null;

    for (let i = 0; i < 200; i++) {
      const mid = (lo + hi) / 2;
      if (pvAt(mid) > target) lo = mid; else hi = mid;
      if (hi - lo < 1e-10) break;
    }
    return (lo + hi) / 2;
  }

  /**
   * Retained-earnings test: each dollar kept in the business should create
   * at least a dollar of market value over time.
   */
  function retainedEarningsTest(retained, marketValueStart, marketValueEnd) {
    if (!(retained > 0)) return null;
    const created = marketValueEnd - marketValueStart;
    return { created: created, perDollar: created / retained, passes: created >= retained };
  }

  /**
   * ADRs (American Depositary Receipts) trade in US dollars and may represent
   * a fraction or a multiple of one ordinary share.
   *   sharesPerAdr: ordinary shares represented by one ADR (e.g. 0.5 or 2)
   *   fxPerUsd:     units of the company's currency per 1 US dollar (1 for USD)
   */
  // ADR price in USD -> equivalent price per ordinary share in local currency.
  function adrToLocalPrice(adrPriceUsd, fxPerUsd, sharesPerAdr) {
    if (!(sharesPerAdr > 0) || !(fxPerUsd > 0) || adrPriceUsd === null || adrPriceUsd === undefined) return null;
    return adrPriceUsd * fxPerUsd / sharesPerAdr;
  }
  // Local amount per ordinary share -> USD amount per ADR.
  function perShareToAdrUsd(localPerShare, fxPerUsd, sharesPerAdr) {
    if (!(sharesPerAdr > 0) || !(fxPerUsd > 0) || localPerShare === null || localPerShare === undefined) return null;
    return localPerShare * sharesPerAdr / fxPerUsd;
  }

  const api = {
    adrToLocalPrice: adrToLocalPrice,
    perShareToAdrUsd: perShareToAdrUsd,
    ownerEarnings: ownerEarnings,
    projectCoupons: projectCoupons,
    presentValue: presentValue,
    intrinsicValue: intrinsicValue,
    maxBuyPrice: maxBuyPrice,
    impliedReturn: impliedReturn,
    retainedEarningsTest: retainedEarningsTest
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Valuation = api;
})(typeof self !== 'undefined' ? self : this);
