/* UI wiring for the Buffett valuation calculator. Math lives in valuation.js. */
(function () {
  'use strict';
  const V = window.Valuation;
  const $ = function (id) { return document.getElementById(id); };
  const STORE = 'buffettcalc:v1';

  const numberFields = [
    'netIncome', 'oneTimeGains', 'oneTimeCharges', 'depreciationAmortization',
    'otherNonCash', 'maintenanceCapex', 'extraWorkingCapital',
    'growth', 'years', 'terminalGrowth', 'treasury',
    'excessCash', 'shares', 'mos', 'price', 'floor',
    'retained', 'mvStart', 'mvEnd'
  ];
  const checkFields = ['competence', 'highReturns', 'littleDebt', 'moat', 'management'];
  // Settings: kept when loading the example or clearing.
  const settingFields = ['autoTreasury', 'autoInflation'];

  // Latest rates from data/rates.json, refreshed each weekday by a GitHub Action.
  let rates = null;
  let ratesError = false;

  function fmtDate(iso) {
    const d = new Date(iso + 'T12:00:00Z');
    return d.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric', timeZone: 'UTC' });
  }

  // Fill an input from the live rates when its toggle is on; otherwise leave it editable.
  function applyAuto(toggleId, inputId, liveId, value, describe) {
    const on = $(toggleId).checked;
    const input = $(inputId);
    const live = $(liveId);
    live.classList.remove('bad');
    if (!on) { input.disabled = false; live.hidden = true; return; }
    live.hidden = false;
    if (rates) {
      input.value = value;
      input.disabled = true;
      live.textContent = describe + ' As of ' + fmtDate(rates.asOf) + ', U.S. Treasury.';
    } else {
      input.disabled = false;
      if (ratesError) {
        live.classList.add('bad');
        live.textContent = 'Could not load the latest rates. Enter the figure by hand.';
      } else {
        live.textContent = 'Loading latest rates…';
      }
    }
  }

  function applyAutoRates() {
    applyAuto('autoTreasury', 'treasury', 'treasuryLive', rates && rates.nominal30y,
      '30-year Treasury yield: ' + (rates ? rates.nominal30y.toFixed(2) + '%.' : ''));
    applyAuto('autoInflation', 'terminalGrowth', 'inflationLive', rates && rates.breakeven30y,
      rates ? '30-year breakeven inflation: ' + rates.nominal30y.toFixed(2) + '% nominal − ' +
        rates.real30y.toFixed(2) + '% TIPS = ' + rates.breakeven30y.toFixed(2) + '%.' : '');
  }

  // Illustrative only: made-up figures to show how the calculator works.
  const EXAMPLE = {
    unit: 'M',
    netIncome: 1000, oneTimeGains: 60, oneTimeCharges: 0,
    depreciationAmortization: 300, otherNonCash: 20,
    maintenanceCapex: 260, extraWorkingCapital: 30,
    growth: 5, years: 10, terminalGrowth: 2.5, treasury: 4.75,
    excessCash: 500, shares: 200, mos: 25, price: 180, floor: 10,
    retained: 4000, mvStart: 20000, mvEnd: 27000,
    competence: true, highReturns: true, littleDebt: true, moat: true, management: true
  };

  function read(id) {
    const v = $(id).value.trim();
    if (v === '') return null;
    const n = Number(v);
    return Number.isFinite(n) ? n : null;
  }
  const or0 = function (x) { return x === null ? 0 : x; };
  const pct = function (x) { return x === null ? null : x / 100; };

  function unitLabel() { return $('unit').value; }
  function money(x) {
    if (x === null || !Number.isFinite(x)) return '–';
    const sign = x < 0 ? '-' : '';
    const abs = Math.abs(x);
    const digits = abs >= 100 ? 0 : abs >= 1 ? 1 : 2;
    return sign + '$' + abs.toLocaleString(undefined, { maximumFractionDigits: digits, minimumFractionDigits: digits }) + unitLabel();
  }
  function perShare(x) {
    if (x === null || !Number.isFinite(x)) return '–';
    return (x < 0 ? '-$' : '$') + Math.abs(x).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }
  function rate(x, dp) {
    if (x === null || !Number.isFinite(x)) return '–';
    return (x * 100).toFixed(dp === undefined ? 2 : dp) + '%';
  }

  function verdict(list, ok, text) {
    const li = document.createElement('li');
    li.className = ok === null ? 'info' : ok ? 'pass' : 'fail';
    li.textContent = text;
    list.appendChild(li);
  }

  function compute() {
    applyAutoRates();
    save();
    const competent = $('competence').checked;
    $('gateMsg').hidden = competent;
    $('resultsPanel').classList.toggle('dim', !competent);

    // Step 2
    const oeInputs = {
      netIncome: read('netIncome'),
      oneTimeGains: or0(read('oneTimeGains')),
      oneTimeCharges: or0(read('oneTimeCharges')),
      depreciationAmortization: read('depreciationAmortization'),
      otherNonCash: or0(read('otherNonCash')),
      maintenanceCapex: read('maintenanceCapex'),
      extraWorkingCapital: or0(read('extraWorkingCapital'))
    };
    const oeReady = oeInputs.netIncome !== null && oeInputs.depreciationAmortization !== null && oeInputs.maintenanceCapex !== null;
    const oe0 = oeReady ? V.ownerEarnings(oeInputs) : null;
    $('oeOut').textContent = money(oe0);
    $('rOE').textContent = money(oe0);

    // Retained-earnings test (independent of the rest)
    const ret = V.retainedEarningsTest(read('retained'), or0(read('mvStart')), or0(read('mvEnd')));
    $('retOut').textContent = ret && read('mvStart') !== null && read('mvEnd') !== null
      ? '$' + ret.perDollar.toFixed(2) + (ret.passes ? '  ✓ at least $1' : '  ✗ below $1')
      : '–';

    // Steps 3-5
    const growth = pct(read('growth'));
    const years = read('years');
    const g = pct(read('terminalGrowth'));
    const r = pct(read('treasury'));
    const excessCash = or0(read('excessCash'));
    const shares = read('shares');
    const mos = pct(read('mos'));
    const price = read('price');
    const floor = pct(read('floor'));

    $('yearsWarn').hidden = years === null || (years >= 5 && years <= 10);

    const missing = [];
    if (!oeReady) missing.push('net income, D&A and maintenance capex (step 2)');
    if (growth === null) missing.push('explicit growth rate (step 3)');
    if (years === null || years < 1 || !Number.isInteger(years)) missing.push('a whole number of years (step 3)');
    if (g === null) missing.push('long-run growth (step 3)');
    if (r === null) missing.push('Treasury yield (step 4)');

    const err = $('errMsg');
    clearResults();
    if (missing.length) {
      err.hidden = false;
      err.textContent = 'To value the business, enter ' + missing.join('; ') + '.';
      return;
    }
    const iv = V.intrinsicValue(oe0, growth, years, r, g, excessCash);
    if (!iv.valid) {
      err.hidden = false;
      err.textContent = iv.reason + ' A long-run rate at or above the Treasury yield implies infinite value.';
      return;
    }
    err.hidden = true;

    const hasShares = shares !== null && shares > 0;
    const ivPS = hasShares ? iv.intrinsicValue / shares : null;
    const buyPS = hasShares && mos !== null ? V.maxBuyPrice(ivPS, mos) : null;

    $('rPVx').textContent = money(iv.pvExplicit);
    $('rPVt').textContent = money(iv.pvTerminal);
    $('rCash').textContent = money(excessCash);
    $('rIV').textContent = money(iv.intrinsicValue);
    $('rIVps').textContent = hasShares ? perShare(ivPS) : 'enter shares';
    $('rBuy').textContent = buyPS !== null ? perShare(buyPS) : (hasShares ? 'enter margin' : '–');
    $('rPrice').textContent = price !== null ? perShare(price) : '–';
    // Cost of $1 of intrinsic value at today's price.
    $('rRatio').textContent = hasShares && price !== null && ivPS > 0 ? perShare(price / ivPS) : '–';

    // Step 7
    let k = null;
    if (hasShares && price !== null) {
      k = V.impliedReturn(oe0, growth, years, g, price * shares, excessCash);
      $('rK').textContent = k === null ? 'no rate fits' : rate(k);
    }

    // Verdicts
    const list = $('verdicts');
    if (!competent) verdict(list, false, 'Step 1: outside the circle of competence. Put it in the "too hard" pile.');
    if (oe0 <= 0) verdict(list, false, 'Step 2: owner earnings are not positive. There are no coupons to value.');
    if (hasShares && price !== null && buyPS !== null) {
      verdict(list, price <= buyPS,
        'Step 6: price ' + perShare(price) + (price <= buyPS ? ' is at or below ' : ' is above ') +
        'the margin-of-safety price of ' + perShare(buyPS) + '.');
    }
    if (k !== null) {
      verdict(list, k > r, 'Step 7: implied return ' + rate(k) + (k > r ? ' beats' : ' does not beat') +
        ' the Treasury yield of ' + rate(r) + ' (' + (k - r >= 0 ? '+' : '') + ((k - r) * 100).toFixed(2) + ' pts).');
      if (floor !== null) {
        verdict(list, k >= floor, 'Step 7: implied return ' + (k >= floor ? 'meets' : 'falls short of') +
          ' the ' + rate(floor, 1) + ' floor.');
      }
    }
    verdict(list, $('highReturns').checked && $('littleDebt').checked ? true : null,
      $('highReturns').checked && $('littleDebt').checked
        ? 'Step 8: high returns on capital with little debt.'
        : 'Step 8: confirm high returns on capital and little debt.');
    if (!$('moat').checked) verdict(list, null, 'Confirm a durable competitive advantage.');
    if (!$('management').checked) verdict(list, null, 'Confirm able, honest, rational management.');
    if (ret && read('mvStart') !== null && read('mvEnd') !== null) {
      verdict(list, ret.passes, 'Retained-earnings test: $' + ret.perDollar.toFixed(2) + ' of market value per retained dollar.');
    }
    if (iv.pvTerminal / iv.total > 0.75) {
      verdict(list, null, 'Over three quarters of the value comes after year ' + years +
        '. Small changes in the Treasury rate or long-run growth move it a lot.');
    }

    renderSchedule(iv);
    renderSensitivity(oe0, growth, years, r, g, excessCash, shares, price);
  }

  function clearResults() {
    ['rPVx', 'rPVt', 'rCash', 'rIV', 'rIVps', 'rBuy', 'rPrice', 'rRatio', 'rK'].forEach(function (id) { $(id).textContent = '–'; });
    $('verdicts').innerHTML = '';
    document.querySelector('#schedule tbody').innerHTML = '';
    document.querySelector('#schedule tfoot').innerHTML = '';
    $('sens').innerHTML = '';
  }

  function renderSchedule(iv) {
    const body = document.querySelector('#schedule tbody');
    iv.rows.forEach(function (row) {
      const tr = document.createElement('tr');
      tr.innerHTML = '<td>' + row.year + '</td><td>' + money(row.ownerEarnings) + '</td><td>' +
        row.discountFactor.toFixed(4) + '</td><td>' + money(row.presentValue) + '</td>';
      body.appendChild(tr);
    });
    document.querySelector('#schedule tfoot').innerHTML =
      '<tr><td colspan="3">Value after year ' + iv.rows.length + ' (' + money(iv.terminalValue) + ' at year ' + iv.rows.length + ')</td><td>' + money(iv.pvTerminal) + '</td></tr>' +
      '<tr><td colspan="3">Excess cash</td><td>' + money(iv.excessCash) + '</td></tr>' +
      '<tr class="total"><td colspan="3">Intrinsic value</td><td>' + money(iv.intrinsicValue) + '</td></tr>';
  }

  function renderSensitivity(oe0, growth, years, r, g, cash, shares, price) {
    const table = $('sens');
    const perShareMode = shares !== null && shares > 0;
    const rSteps = [-0.01, -0.005, 0, 0.005, 0.01];
    const gSteps = [-0.04, -0.02, 0, 0.02, 0.04];
    let html = '<thead><tr><th>Treasury ↓ / growth →</th>';
    gSteps.forEach(function (d) { html += '<th' + (d === 0 ? ' class="base"' : '') + '>' + rate(growth + d, 1) + '</th>'; });
    html += '</tr></thead><tbody>';
    rSteps.forEach(function (dr) {
      const rr = r + dr;
      html += '<tr><th' + (dr === 0 ? ' class="base"' : '') + '>' + rate(rr, 2) + '</th>';
      gSteps.forEach(function (dg) {
        const res = V.intrinsicValue(oe0, growth + dg, years, rr, g, cash);
        let cell = 'n/a';
        let cls = '';
        if (res.valid) {
          const val = perShareMode ? res.intrinsicValue / shares : res.intrinsicValue;
          cell = perShareMode ? perShare(val) : money(val);
          if (perShareMode && price !== null) cls = val >= price ? 'above' : 'below';
        }
        if (dr === 0 && dg === 0) cls += ' base';
        html += '<td class="' + cls.trim() + '">' + cell + '</td>';
      });
      html += '</tr>';
    });
    html += '</tbody>';
    table.innerHTML = html;
  }

  function save() {
    const data = { unit: $('unit').value };
    numberFields.forEach(function (id) { data[id] = $(id).value; });
    checkFields.concat(settingFields).forEach(function (id) { data[id] = $(id).checked; });
    try { localStorage.setItem(STORE, JSON.stringify(data)); } catch (e) { /* storage unavailable */ }
  }

  function load(data) {
    if (!data) return;
    if (data.unit !== undefined) $('unit').value = data.unit;
    numberFields.forEach(function (id) { if (data[id] !== undefined) $(id).value = data[id]; });
    checkFields.concat(settingFields).forEach(function (id) { if (data[id] !== undefined) $(id).checked = !!data[id]; });
  }

  function loadRates() {
    fetch('data/rates.json', { cache: 'no-cache' })
      .then(function (res) { if (!res.ok) throw new Error('HTTP ' + res.status); return res.json(); })
      .then(function (data) {
        if (!Number.isFinite(data.nominal30y) || !Number.isFinite(data.real30y)) throw new Error('bad data');
        if (!Number.isFinite(data.breakeven30y)) data.breakeven30y = Math.round((data.nominal30y - data.real30y) * 100) / 100;
        rates = data;
      })
      .catch(function () { ratesError = true; })
      .then(compute);
  }

  function init() {
    let stored = null;
    try { stored = JSON.parse(localStorage.getItem(STORE)); } catch (e) { stored = null; }
    load(stored || EXAMPLE);

    $('calc').addEventListener('input', compute);
    $('calc').addEventListener('change', compute);
    $('unit').addEventListener('change', compute);
    $('loadExample').addEventListener('click', function () { load(EXAMPLE); compute(); });
    $('clearAll').addEventListener('click', function () {
      numberFields.forEach(function (id) { $(id).value = ''; });
      checkFields.forEach(function (id) { $(id).checked = false; });
      $('years').value = 10;
      $('floor').value = 10;
      compute();
    });
    compute();
    loadRates();
  }

  init();
})();
