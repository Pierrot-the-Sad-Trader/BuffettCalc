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
    'retained', 'mvStart', 'mvEnd', 'fxRate', 'adrRatio', 'adrPrice', 'growthEquity', 'fadeHold'
  ];
  const checkFields = ['competence', 'highReturns', 'littleDebt', 'moat', 'management', 'adr'];
  const textFields = ['symbol', 'companyName', 'currency'];
  // Settings: kept when loading the example or clearing.
  const settingFields = ['autoTreasury', 'autoInflation', 'autoFx', 'fadeGrowth'];

  // Reporting currencies. Rates for the ones marked ecb update automatically;
  // the rest need the exchange rate entered by hand.
  const CURRENCIES = [
    ['USD', 'US dollar'], ['EUR', 'Euro'], ['GBP', 'British pound'], ['JPY', 'Japanese yen'],
    ['CHF', 'Swiss franc'], ['CAD', 'Canadian dollar'], ['AUD', 'Australian dollar'], ['NZD', 'New Zealand dollar'],
    ['CNY', 'Chinese yuan'], ['HKD', 'Hong Kong dollar'], ['TWD', 'Taiwan dollar'], ['KRW', 'South Korean won'],
    ['SGD', 'Singapore dollar'], ['INR', 'Indian rupee'], ['IDR', 'Indonesian rupiah'], ['MYR', 'Malaysian ringgit'],
    ['PHP', 'Philippine peso'], ['THB', 'Thai baht'], ['ILS', 'Israeli shekel'], ['TRY', 'Turkish lira'],
    ['SAR', 'Saudi riyal'], ['AED', 'UAE dirham'], ['ZAR', 'South African rand'], ['BRL', 'Brazilian real'],
    ['MXN', 'Mexican peso'], ['CLP', 'Chilean peso'], ['SEK', 'Swedish krona'], ['NOK', 'Norwegian krone'],
    ['DKK', 'Danish krone'], ['ISK', 'Icelandic króna'], ['PLN', 'Polish złoty'], ['CZK', 'Czech koruna'],
    ['HUF', 'Hungarian forint'], ['RON', 'Romanian leu']
  ];

  // Latest exchange rates from data/fx.json (units of currency per 1 USD).
  let fx = null;
  let fxError = false;

  // Currency shown in results: the reporting currency selected in the Company section.
  let CUR = 'USD';
  const symCache = {};
  function curInfo(cur) {
    cur = cur || 'USD';
    if (!symCache[cur]) {
      try {
        const f = new Intl.NumberFormat('en-US', { style: 'currency', currency: cur });
        const part = f.formatToParts(0).filter(function (p) { return p.type === 'currency'; })[0];
        let sym = part ? part.value : cur;
        if (/^[A-Z]{3}$/.test(sym)) sym += '\u00a0';
        symCache[cur] = { sym: sym, dp: f.resolvedOptions().maximumFractionDigits };
      } catch (e) { symCache[cur] = { sym: cur + '\u00a0', dp: 2 }; }
    }
    return symCache[cur];
  }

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

  function fxText(cur, perUsd) {
    const fmt = function (n) { return Number(n.toPrecision(5)).toLocaleString(undefined, { maximumFractionDigits: 6 }); };
    return '1 USD = ' + fmt(perUsd) + ' ' + cur + ' · 1 ' + cur + ' = ' + fmt(1 / perUsd) + ' USD';
  }

  // Show the exchange-rate fields for non-dollar currencies and fill the rate when automatic.
  function applyCurrency() {
    CUR = $('currency').value || 'USD';
    const foreign = CUR !== 'USD';
    $('fxField').hidden = !foreign;
    $('fxOptions').hidden = !foreign;
    $('fxNote').hidden = !foreign;
    $('priceCur').textContent = foreign ? CUR : '$';
    $('rRatioLabel').textContent = 'Cost of ' + curInfo(CUR).sym + '1';
    $('fxLabel').textContent = CUR + ' per 1 US dollar';
    const input = $('fxRate');
    const live = $('fxLive');
    live.classList.remove('bad');
    if (!foreign) { input.disabled = false; return; }
    if (!$('autoFx').checked) {
      input.disabled = false;
      const v = read('fxRate');
      live.hidden = !(v > 0);
      if (v > 0) live.textContent = fxText(CUR, v) + ' (entered by hand).';
      return;
    }
    live.hidden = false;
    if (fx && fx.rates[CUR]) {
      input.value = fx.rates[CUR];
      input.disabled = true;
      live.textContent = fxText(CUR, fx.rates[CUR]) + '. As of ' + fmtDate(fx.asOf) + ', European Central Bank.';
    } else {
      input.disabled = false;
      if (fx || fxError) {
        live.classList.add('bad');
        live.textContent = fx ? 'No automatic rate is published for ' + CUR + '. Enter the rate by hand.'
          : 'Could not load the latest exchange rates. Enter the rate by hand.';
      } else {
        live.textContent = 'Loading latest exchange rates…';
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
    symbol: 'EXAMPLE', companyName: 'Illustrative example (made-up figures)',
    unit: 'M', currency: 'USD',
    netIncome: 1000, oneTimeGains: 60, oneTimeCharges: 0,
    depreciationAmortization: 300, otherNonCash: 20,
    maintenanceCapex: 260, extraWorkingCapital: 30,
    growth: 5, years: 10, terminalGrowth: 2.5, treasury: 4.75, fadeHold: 5,
    excessCash: 500, shares: 200, mos: 25, price: 180, floor: 10,
    retained: 4000, mvStart: 20000, mvEnd: 27000,
    competence: true, highReturns: true, littleDebt: true, moat: true, management: true,
    adr: false, adrRatio: '', adrPrice: ''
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
  // Business-wide amount, e.g. "€1,234M". cur and unit default to the current settings.
  function money(x, cur, unit) {
    if (x === null || x === undefined || !Number.isFinite(x)) return '–';
    const sign = x < 0 ? '-' : '';
    const abs = Math.abs(x);
    const digits = abs >= 100 ? 0 : abs >= 1 ? 1 : 2;
    return sign + curInfo(cur || CUR).sym + abs.toLocaleString(undefined, { maximumFractionDigits: digits, minimumFractionDigits: digits }) +
      (unit === undefined ? unitLabel() : unit);
  }
  // Per-share amount, e.g. "€203.53" (no decimals for currencies such as JPY).
  function perShare(x, cur) {
    if (x === null || x === undefined || !Number.isFinite(x)) return '–';
    const info = curInfo(cur || CUR);
    const dp = Math.max(info.dp, Math.abs(x) < 1 && info.dp === 0 ? 2 : 0);
    return (x < 0 ? '-' : '') + info.sym + Math.abs(x).toLocaleString(undefined, { minimumFractionDigits: dp, maximumFractionDigits: dp });
  }
  // Cost of 1 unit of value is a plain ratio; show it with the currency symbol.
  function ratio(x, cur) {
    if (x === null || x === undefined || !Number.isFinite(x)) return '–';
    return curInfo(cur || CUR).sym + x.toFixed(2);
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

  // Snapshot of the latest complete valuation, used by "Save valuation".
  let last = null;

  function compute() {
    updateSaveButtons();
    last = null;
    applyCurrency();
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
      ? ratio(ret.perDollar) + (ret.passes ? '  ✓ at least ' : '  ✗ below ') + ratio(1)
      : '–';

    // Steps 3-5
    const growth = pct(read('growth'));
    const years = read('years');
    const g = pct(read('terminalGrowth'));
    const r = pct(read('treasury'));
    const excessCash = or0(read('excessCash'));
    const shares = read('shares');
    const mos = pct(read('mos'));
    const floor = pct(read('floor'));

    // Exchange rate: units of the company's currency per 1 US dollar.
    const fxRate = CUR === 'USD' ? 1 : read('fxRate');
    const fxOk = fxRate !== null && fxRate > 0;

    // ADR: the price paid is the ADR's dollar price, converted to a price per ordinary share.
    const adrOn = $('adr').checked;
    const sharesPerAdr = read('adrRatio');
    const adrPrice = read('adrPrice');
    $('adrFields').hidden = !adrOn;
    $('adrPriceField').hidden = !adrOn;
    $('priceField').hidden = adrOn;
    $('rPriceLabel').textContent = adrOn ? 'ADR price per share' : 'Current price';
    $('uPriceLabel').textContent = adrOn ? 'ADR price per share' : 'Current price';
    const price = adrOn ? V.adrToLocalPrice(adrPrice, fxRate, sharesPerAdr) : read('price');

    $('yearsWarn').hidden = years === null || (years >= 5 && years <= 10);

    // Growth capital (app addition): book equity that must grow with the business.
    const equityIn = read('growthEquity');
    const equity = equityIn !== null && equityIn > 0 ? equityIn : null;
    // Growth fade (app addition): hold the explicit rate, then move to the long-run rate.
    const fadeOn = $('fadeGrowth').checked;
    const holdIn = read('fadeHold');
    $('fadeFields').hidden = !fadeOn;
    const holdOk = holdIn !== null && holdIn >= 0 && Number.isInteger(holdIn);
    const fade = fadeOn && holdOk ? holdIn : null;
    showFade(fadeOn, fade, holdOk, growth, years, g);
    showGrowthCapital(oe0, equity, growth, g, r, years, fade);

    const missing = [];
    if (!oeReady) missing.push('net income, D&A and maintenance capex (step 2)');
    if (growth === null) missing.push('explicit growth rate (step 3)');
    if (years === null || years < 1 || !Number.isInteger(years)) missing.push('a whole number of years (step 3)');
    if (g === null) missing.push('long-run growth (step 3)');
    if (r === null) missing.push('Treasury yield (step 4)');
    if (fadeOn && !holdOk) missing.push('a whole number of years to hold the explicit growth rate (step 3), or turn the fade off');

    const err = $('errMsg');
    clearResults();
    if (missing.length) {
      err.hidden = false;
      err.textContent = 'To value the business, enter ' + missing.join('; ') + '.';
      return;
    }
    const iv = V.intrinsicValue(oe0, growth, years, r, g, excessCash, equity, fade);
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
    let priceMissing = '–';
    if (adrOn) {
      if (!(sharesPerAdr > 0)) priceMissing = 'enter ADR ratio';
      else if (adrPrice === null) priceMissing = 'enter ADR price';
      else if (!fxOk) priceMissing = 'enter exchange rate';
    }
    $('rPrice').textContent = price !== null ? perShare(price) : priceMissing;
    // Cost of $1 of intrinsic value at today's price.
    $('rRatio').textContent = hasShares && price !== null && ivPS > 0 ? ratio(price / ivPS) : '–';

    // US dollar conversion (does not affect the valuation itself).
    const toUsd = function (v) { return fxOk && v !== null ? v / fxRate : null; };
    const usd = CUR === 'USD' ? null : {
      fxRate: fxOk ? fxRate : null,
      intrinsicValue: toUsd(iv.intrinsicValue),
      intrinsicValuePerShare: toUsd(ivPS),
      buyAtOrBelow: toUsd(buyPS),
      price: toUsd(price)
    };
    $('usdBlock').hidden = CUR === 'USD';
    if (usd) {
      $('usdRateNote').textContent = fxOk ? '(1 USD = ' + Number(fxRate.toPrecision(5)) + ' ' + CUR + ')' : '— enter the exchange rate';
      $('uIV').textContent = money(usd.intrinsicValue, 'USD');
      $('uIVps').textContent = perShare(usd.intrinsicValuePerShare, 'USD');
      $('uBuy').textContent = perShare(usd.buyAtOrBelow, 'USD');
      $('uPrice').textContent = perShare(usd.price, 'USD');
    }

    // Per-ADR figures, in US dollars.
    const toAdr = function (v) { return adrOn ? V.perShareToAdrUsd(v, fxRate, sharesPerAdr) : null; };
    const adr = adrOn ? {
      sharesPerAdr: sharesPerAdr > 0 ? sharesPerAdr : null,
      adrPrice: adrPrice,
      intrinsicValuePerAdr: toAdr(ivPS),
      buyAtOrBelowPerAdr: toAdr(buyPS)
    } : null;
    $('adrBlock').hidden = !adrOn;
    if (adr) {
      $('adrHeadNote').textContent = sharesPerAdr > 0
        ? '(1 ADR = ' + sharesPerAdr + ' share' + (sharesPerAdr === 1 ? '' : 's') + (CUR === 'USD' ? '' : ', in US $') + ')'
        : '— enter the ADR ratio';
      $('aIV').textContent = perShare(adr.intrinsicValuePerAdr, 'USD');
      $('aBuy').textContent = perShare(adr.buyAtOrBelowPerAdr, 'USD');
      $('aPrice').textContent = perShare(adrPrice, 'USD');
    }

    // Step 7
    let k = null;
    if (hasShares && price !== null) {
      k = V.impliedReturn(oe0, growth, years, g, price * shares, excessCash, equity, fade);
      $('rK').textContent = k === null ? 'no rate fits' : rate(k);
    }

    // Verdicts
    const list = $('verdicts');
    if (!competent) verdict(list, false, 'Step 1: outside the circle of competence. Put it in the "too hard" pile.');
    if (oe0 <= 0) verdict(list, false, 'Step 2: owner earnings are not positive. There are no coupons to value.');
    if (hasShares && price !== null && buyPS !== null) {
      verdict(list, price <= buyPS, adrOn
        ? 'Step 6: ADR price ' + perShare(adrPrice, 'USD') + (price <= buyPS ? ' is at or below ' : ' is above ') +
          'the margin-of-safety price of ' + perShare(adr.buyAtOrBelowPerAdr, 'USD') + ' per ADR (' + perShare(price) +
          ' vs ' + perShare(buyPS) + ' per share).'
        : 'Step 6: price ' + perShare(price) + (price <= buyPS ? ' is at or below ' : ' is above ') +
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
      verdict(list, ret.passes, 'Retained-earnings test: ' + ratio(ret.perDollar) + ' of market value per ' + ratio(1) + ' retained.');
    }
    if (iv.roe !== null && iv.roe !== undefined) {
      if (growth >= iv.roe) verdict(list, false, 'Step 3: explicit growth of ' + rate(growth, 1) + ' is at or above the return on equity (' +
        rate(iv.roe, 1) + '), so growth uses up all the owner earnings.');
      else if (iv.roe < r) verdict(list, null, 'Step 3: return on equity (' + rate(iv.roe, 1) + ') is below the Treasury yield, so faster growth lowers the value.');
    }
    if (iv.pvTerminal / iv.total > 0.75) {
      verdict(list, null, 'Over three quarters of the value comes after year ' + years +
        '. Small changes in the Treasury rate or long-run growth move it a lot.');
    }

    renderSchedule(iv);
    renderSensitivity(oe0, growth, years, r, g, excessCash, shares, price, equity, fade);

    const retReady = ret && read('mvStart') !== null && read('mvEnd') !== null;
    last = {
      results: {
        ownerEarnings: oe0,
        pvExplicit: iv.pvExplicit,
        terminalValue: iv.terminalValue,
        pvTerminal: iv.pvTerminal,
        excessCash: excessCash,
        intrinsicValue: iv.intrinsicValue,
        intrinsicValuePerShare: ivPS,
        buyAtOrBelow: buyPS,
        price: price,
        costOfDollar: hasShares && price !== null && ivPS > 0 ? price / ivPS : null,
        impliedReturn: k,
        retainedPerDollar: retReady ? ret.perDollar : null,
        currency: CUR,
        usd: usd,
        adr: adr,
        returnOnEquity: iv.roe,
        schedule: iv.rows.map(function (row) {
          return { year: row.year, growth: row.growth, beforeGrowthCapital: row.beforeGrowthCapital, growthCapital: row.growthCapital,
            ownerEarnings: row.ownerEarnings, presentValue: row.presentValue };
        })
      },
      checks: buildChecks({
        competent: competent, oe0: oe0, price: price, buyPS: buyPS, k: k, r: r, floor: floor,
        ret: retReady ? ret : null
      })
    };
  }

  // Pass / fail for each step, for the saved record. status: pass | fail | na
  function buildChecks(c) {
    const yes = function (b) { return b ? 'pass' : 'fail'; };
    const box = function (id) { return $(id).checked ? 'pass' : 'fail'; };
    return [
      { step: '1', label: 'Inside the circle of competence', status: yes(c.competent) },
      { step: '2', label: 'Owner earnings are positive', status: yes(c.oe0 > 0) },
      { step: '6', label: 'Price at or below margin-of-safety price', status: c.buyPS !== null && c.price !== null ? yes(c.price <= c.buyPS) : 'na' },
      { step: '7', label: 'Implied return beats the Treasury yield', status: c.k !== null ? yes(c.k > c.r) : 'na' },
      { step: '7', label: 'Implied return meets the floor', status: c.k !== null && c.floor !== null ? yes(c.k >= c.floor) : 'na' },
      { step: '8', label: 'Earns high returns on capital', status: box('highReturns') },
      { step: '8', label: 'Carries little debt', status: box('littleDebt') },
      { step: '+', label: 'Durable competitive advantage (moat)', status: box('moat') },
      { step: '+', label: 'Able, honest, rational management', status: box('management') },
      { step: '+', label: 'Retained-earnings test (each unit kept creates at least one of value)', status: c.ret ? yes(c.ret.passes) : 'na' }
    ];
  }

  function clearResults() {
    ['rPVx', 'rPVt', 'rCash', 'rIV', 'rIVps', 'rBuy', 'rPrice', 'rRatio', 'rK', 'uIV', 'uIVps', 'uBuy', 'uPrice', 'aIV', 'aBuy', 'aPrice'].forEach(function (id) { $(id).textContent = '–'; });
    $('verdicts').innerHTML = '';
    document.querySelector('#schedule tbody').innerHTML = '';
    document.querySelector('#schedule tfoot').innerHTML = '';
    $('sens').innerHTML = '';
  }

  function renderSchedule(iv) {
    const withCap = iv.roe !== null && iv.roe !== undefined;
    document.querySelector('#schedule thead').innerHTML = '<tr><th>Year</th><th>Growth</th>' +
      (withCap ? '<th>Before growth capital</th><th>Growth capital</th>' : '') +
      '<th>Owner earnings</th><th>Discount factor</th><th>Present value</th></tr>';
    const body = document.querySelector('#schedule tbody');
    iv.rows.forEach(function (row) {
      const tr = document.createElement('tr');
      tr.innerHTML = '<td>' + row.year + '</td><td>' + rate(row.growth, 2) + '</td>' +
        (withCap ? '<td>' + money(row.beforeGrowthCapital) + '</td><td>' + money(-row.growthCapital) + '</td>' : '') +
        '<td>' + money(row.ownerEarnings) + '</td><td>' + row.discountFactor.toFixed(4) + '</td><td>' + money(row.presentValue) + '</td>';
      body.appendChild(tr);
    });
    const span = withCap ? 6 : 4;
    const N = iv.rows.length;
    document.querySelector('#schedule tfoot').innerHTML =
      '<tr><td colspan="' + span + '">Value after year ' + N + ' (' + money(iv.terminalValue) + ' at year ' + N +
        (withCap ? '; year ' + (N + 1) + ' owner earnings ' + money(iv.terminalCoupon) + ' after ' + money(iv.terminalGrowthCapital) + ' growth capital' : '') +
        ')</td><td>' + money(iv.pvTerminal) + '</td></tr>' +
      '<tr><td colspan="' + span + '">Excess cash</td><td>' + money(iv.excessCash) + '</td></tr>' +
      '<tr class="total"><td colspan="' + span + '">Intrinsic value</td><td>' + money(iv.intrinsicValue) + '</td></tr>';
  }

  // Step 3 readout for growth capital: return on equity and what growth costs.
  // Step 3 readout for the growth fade: the yearly growth rates it produces.
  function showFade(on, hold, holdOk, growth, years, gLR) {
    const out = $('fadeOut');
    const warn = $('fadeWarn');
    out.hidden = true;
    warn.hidden = true;
    if (!on) return;
    if (!holdOk) {
      warn.hidden = false;
      warn.textContent = 'Enter a whole number of years (0 or more) to hold the explicit rate.';
      return;
    }
    if (growth === null || gLR === null || !(years >= 1) || !Number.isInteger(years)) return;
    if (hold >= years) {
      warn.hidden = false;
      warn.textContent = 'The hold covers the whole ' + years + '-year explicit period, so growth does not fade.';
      return;
    }
    const path = V.growthPath(growth, years, gLR, hold);
    const steps = path.slice(hold).map(function (x) { return rate(x, 2); }).join(' → ');
    out.textContent = 'Growth by year: ' + (hold > 0 ? rate(growth, 2) + ' in years 1–' + hold + ', then ' : '') +
      steps + ' in years ' + (hold + 1) + '–' + years + ', then ' + rate(gLR, 2) + ' after year ' + years + '.';
    out.hidden = false;
  }

  function showGrowthCapital(oe0, equity, growth, gLR, r, years, fade) {
    const out = $('growthCapOut');
    const warn = $('growthWarn');
    $('growthFreeNote').hidden = equity !== null;
    out.hidden = true;
    warn.hidden = true;
    if (equity === null) return;
    if (!(oe0 > 0)) {
      warn.hidden = false;
      warn.textContent = 'Owner earnings must be positive to measure the return on equity, so no growth capital is charged.';
      return;
    }
    const roe = oe0 / equity;
    const rows = [['Return on equity (owner earnings ÷ equity)', rate(roe)]];
    if (growth !== null && gLR !== null && years >= 1 && Number.isInteger(years)) {
      const cf = V.cashFlows(oe0, growth, years, gLR, equity, fade);
      const g1 = cf.growthRates[0];
      rows.push(['Year 1 growth capital (' + rate(g1, 1) + ' growth)', money(cf.growthCapital[0]) +
        ' (' + rate(Math.max(g1, 0) / roe, 0) + ' of earnings)']);
      rows.push(['Growth capital after year ' + years + ' (' + rate(gLR, 2) + ' growth)', money(cf.terminalGrowthCapital) +
        ' (' + rate(Math.max(gLR, 0) / roe, 0) + ' of earnings)']);
    }
    out.innerHTML = rows.map(function (x) { return '<div><span>' + x[0] + '</span><b>' + x[1] + '</b></div>'; }).join('');
    out.hidden = false;
    const msgs = [];
    if ((growth !== null && growth < 0) || (gLR !== null && gLR < 0)) msgs.push('Growth is negative in some years. No growth capital is charged for those years: shrinking is not treated as releasing capital to owners.');
    if (growth !== null && growth >= roe) msgs.push('Explicit growth is at or above the return on equity: growth at this rate uses up all the owner earnings and destroys value.');
    if (gLR !== null && gLR >= roe) msgs.push('Long-run growth is at or above the return on equity, so the value after year ' + years + ' is zero or negative.');
    if (r !== null && roe < r && !msgs.length) msgs.push('Return on equity is below the Treasury yield, so faster growth lowers the value.');
    if (msgs.length) { warn.hidden = false; warn.textContent = msgs.join(' '); }
  }

  function renderSensitivity(oe0, growth, years, r, g, cash, shares, price, equity, fade) {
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
        const res = V.intrinsicValue(oe0, growth + dg, years, rr, g, cash, equity, fade);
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
    numberFields.concat(textFields).forEach(function (id) { data[id] = $(id).value; });
    checkFields.concat(settingFields).forEach(function (id) { data[id] = $(id).checked; });
    try { localStorage.setItem(STORE, JSON.stringify(data)); } catch (e) { /* storage unavailable */ }
  }

  function load(data) {
    if (!data) return;
    if (data.unit !== undefined) $('unit').value = data.unit;
    numberFields.concat(textFields).forEach(function (id) { if (data[id] !== undefined) $(id).value = data[id]; });
    checkFields.concat(settingFields).forEach(function (id) { if (data[id] !== undefined) $(id).checked = !!data[id]; });
  }

  function loadFx() {
    fetch('data/fx.json', { cache: 'no-cache' })
      .then(function (res) { if (!res.ok) throw new Error('HTTP ' + res.status); return res.json(); })
      .then(function (data) { if (!data || !data.rates) throw new Error('bad data'); fx = data; })
      .catch(function () { fxError = true; })
      .then(compute);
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

  /* ---------- Saved valuations (stored only in this browser) ---------- */

  const SAVED = 'buffettcalc:saved:v1';

  const INPUT_LABELS = [
    ['netIncome', 'Reported net income', 'money'],
    ['oneTimeGains', 'One-time gains removed', 'money'],
    ['oneTimeCharges', 'One-time charges added back', 'money'],
    ['depreciationAmortization', 'Depreciation, depletion & amortization', 'money'],
    ['otherNonCash', 'Other non-cash charges', 'money'],
    ['maintenanceCapex', 'Maintenance capex', 'money'],
    ['extraWorkingCapital', 'Additional working capital', 'money'],
    ['growth', 'Explicit growth rate', 'pct'],
    ['years', 'Explicit growth period', 'years'],
    ['terminalGrowth', 'Long-run growth', 'pct'],
    ['growthEquity', 'Book equity that must grow', 'money'],
    ['treasury', 'Treasury yield (discount rate)', 'pct'],
    ['excessCash', 'Excess cash', 'money'],
    ['shares', 'Shares outstanding', 'count'],
    ['mos', 'Margin of safety', 'pct'],
    ['price', 'Share price', 'price'],
    ['floor', 'Minimum acceptable return', 'pct'],
    ['retained', 'Earnings retained', 'money'],
    ['mvStart', 'Market value at start', 'money'],
    ['mvEnd', 'Market value at end', 'money']
  ];

  // Every save carries a number that is unique within its symbol (KO #1, KO #2, ...),
  // so two saves of the same company can always be told apart.
  const SEQ = 'buffettcalc:seq:v1';   // highest number ever issued per symbol, so deleted numbers aren't reused

  function readCounters() {
    try { return JSON.parse(localStorage.getItem(SEQ)) || {}; } catch (e) { return {}; }
  }

  // Give any save without a valid, unique number the next free one, oldest first.
  function numberRecords(list) {
    const counters = readCounters();
    const bySym = {};
    list.forEach(function (r) { (bySym[r.symbol] = bySym[r.symbol] || []).push(r); });
    let changed = false;
    Object.keys(bySym).forEach(function (sym) {
      const recs = bySym[sym].slice().sort(function (a, b) {
        return a.savedAt < b.savedAt ? -1 : a.savedAt > b.savedAt ? 1 : String(a.id) < String(b.id) ? -1 : 1;
      });
      const used = {};
      const needs = [];
      recs.forEach(function (r) {
        if (Number.isInteger(r.seq) && r.seq > 0 && !used[r.seq]) used[r.seq] = true;
        else needs.push(r);
      });
      let next = Math.max(counters[sym] || 0, Math.max.apply(null, [0].concat(Object.keys(used).map(Number)))) + 1;
      needs.forEach(function (r) { r.seq = next++; changed = true; });
      const top = next - 1;
      if ((counters[sym] || 0) < top) { counters[sym] = top; changed = true; }
    });
    return { list: list, counters: counters, changed: changed };
  }

  function readSaved() {
    let list;
    try { list = JSON.parse(localStorage.getItem(SAVED)); } catch (e) { list = null; }
    if (!Array.isArray(list)) return [];
    const res = numberRecords(list);
    if (res.changed) writeSaved(res.list);   // one-time numbering of older saves
    return res.list;
  }
  function writeSaved(list) {
    const res = numberRecords(list);
    try {
      localStorage.setItem(SAVED, JSON.stringify(res.list));
      localStorage.setItem(SEQ, JSON.stringify(res.counters));
      return true;
    } catch (e) { return false; }
  }

  // "KO #2": the symbol plus the save's number.
  function recLabel(rec) { return rec.symbol + ' #' + rec.seq; }

  function snapshotInputs() {
    const data = { unit: $('unit').value };
    numberFields.concat(textFields).forEach(function (id) { data[id] = $(id).value; });
    checkFields.concat(settingFields).forEach(function (id) { data[id] = $(id).checked; });
    if (rates && ($('autoTreasury').checked || $('autoInflation').checked)) {
      data.ratesAsOf = rates.asOf;
    }
    if (data.currency !== 'USD' && data.autoFx && fx && fx.rates[data.currency]) data.fxAsOf = fx.asOf;
    if (data.currency === 'USD') data.fxRate = '';
    return data;
  }

  // The saved valuation being edited: "Save" updates it, "Save as new" adds another.
  const CURRENT = 'buffettcalc:current:v1';
  let currentId = null;
  try { currentId = localStorage.getItem(CURRENT); } catch (e) { currentId = null; }
  function setCurrent(id) {
    currentId = id || null;
    try { if (currentId) localStorage.setItem(CURRENT, currentId); else localStorage.removeItem(CURRENT); } catch (e) { /* storage unavailable */ }
    updateSaveButtons();
  }
  // The record "Save" would update: the current one, if it still exists and the symbol is unchanged.
  function saveTarget() {
    if (!currentId) return null;
    const rec = readSaved().filter(function (x) { return x.id === currentId; })[0];
    if (!rec) return null;
    return rec.symbol === $('symbol').value.trim().toUpperCase() ? rec : null;
  }
  function updateSaveButtons() {
    const rec = saveTarget();
    const note = $('saveTarget');
    $('saveBtn').textContent = rec ? 'Save changes' : 'Save valuation';
    $('saveAsBtn').hidden = !rec;
    let text = '';
    if (rec) text = 'Editing ' + recLabel(rec) + '. "Save changes" updates it; "Save as new" keeps it and adds another.';
    else if (currentId && readSaved().some(function (x) { return x.id === currentId; })) {
      text = 'The symbol changed, so this will be saved as a new valuation.';
    }
    note.textContent = text;
  }

  function saveValuation(asNew) {
    const msg = $('saveMsg');
    msg.className = 'save-msg';
    const symbol = $('symbol').value.trim().toUpperCase();
    if (!symbol) {
      msg.classList.add('bad');
      msg.textContent = 'Enter a symbol in the Company section first.';
      $('symbol').focus();
      return;
    }
    if (!last) {
      msg.classList.add('bad');
      msg.textContent = 'Fill in the required inputs first, so there is a result to save.';
      return;
    }
    $('symbol').value = symbol;
    const now = new Date().toISOString();
    const target = asNew ? null : saveTarget();
    const record = {
      id: target ? target.id : Date.now().toString(36) + Math.random().toString(36).slice(2, 7),
      symbol: symbol,
      name: $('companyName').value.trim(),
      createdAt: target ? (target.createdAt || target.savedAt) : now,
      savedAt: now,
      unit: $('unit').value,
      currency: CUR,
      inputs: snapshotInputs(),
      checks: last.checks,
      results: last.results
    };
    let list = readSaved();
    if (target) {
      record.seq = target.seq;
      list = list.filter(function (r) { return r.id !== target.id; });
    } else {
      const counters = readCounters();
      record.seq = Math.max.apply(null, [counters[symbol] || 0].concat(
        list.filter(function (r) { return r.symbol === symbol; }).map(function (r) { return r.seq || 0; }))) + 1;
    }
    list.unshift(record);
    if (!writeSaved(list)) {
      msg.classList.add('bad');
      msg.textContent = 'Could not save: this browser is not allowing local storage.';
      return;
    }
    $('loadedBanner').hidden = true;
    setCurrent(record.id);
    msg.textContent = (target ? 'Updated ' : 'Saved as ') + recLabel(record) + ' on ' + new Date(record.savedAt).toLocaleString() + '.';
    renderSaved();
  }

  function fmtWith(unit, kind, v, cur) {
    if (v === null || v === undefined || v === '' || !Number.isFinite(Number(v))) return '–';
    const n = Number(v);
    if (kind === 'pct') return n + '%';
    if (kind === 'years') return n + (n === 1 ? ' year' : ' years');
    if (kind === 'price') return perShare(n, cur);
    if (kind === 'count') return n.toLocaleString() + unit;
    if (kind === 'fx') return n + ' ' + cur + ' per USD';
    if (kind === 'num') return String(n);
    return money(n, cur, unit);
  }

  function esc(t) {
    return String(t).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function fmtDateTime(iso) {
    return new Date(iso).toLocaleString(undefined, { year: 'numeric', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
  }

  function mosStatus(rec) {
    const c = rec.checks.filter(function (x) { return x.step === '6'; })[0];
    return c ? c.status : 'na';
  }

  const STATUS_TEXT = { pass: 'Pass', fail: 'Fail', na: 'n/a' };

  // A valuation is stale once it is more than 3 months old.
  function isStale(iso, now) {
    const cutoff = new Date(iso);
    cutoff.setMonth(cutoff.getMonth() + 3);
    return (now || new Date()) > cutoff;
  }
  const STALE_TAG = '<span class="stale" title="Saved more than 3 months ago. Inputs, price and rates may be out of date.">Stale</span>';

  function recCurrency(rec) {
    return rec.currency || (rec.results && rec.results.currency) || (rec.inputs && rec.inputs.currency) || 'USD';
  }

  function renderRecord(rec, symbolCount) {
    const stale = isStale(rec.savedAt);
    const R = rec.results;
    const u = rec.unit;
    const cur = recCurrency(rec);
    const foreign = cur !== 'USD';
    const money_ = function (v) { return money(v, cur, u); };
    const ps = function (v) { return perShare(v, cur); };
    const mos = mosStatus(rec);

    const inputsRows =
      '<tr><th>Reporting currency</th><td>' + esc(cur) + '</td></tr>' +
      (foreign ? '<tr><th>Exchange rate</th><td>' + esc(fmtWith(u, 'fx', rec.inputs.fxRate, cur)) + '</td></tr>' +
        '<tr><th>Exchange rate auto-filled</th><td>' + (rec.inputs.autoFx ? 'Yes' : 'No') +
        (rec.inputs.fxAsOf ? ' (ECB, ' + esc(fmtDate(rec.inputs.fxAsOf)) + ')' : '') + '</td></tr>' : '') +
      '<tr><th>Bought through an ADR</th><td>' + (rec.inputs.adr ? 'Yes' : 'No') + '</td></tr>' +
      (rec.inputs.adr ? '<tr><th>Ordinary shares per ADR</th><td>' + esc(fmtWith(u, 'num', rec.inputs.adrRatio)) + '</td></tr>' +
        '<tr><th>ADR price</th><td>' + esc(fmtWith(u, 'price', rec.inputs.adrPrice, 'USD')) + '</td></tr>' : '') +
      INPUT_LABELS.filter(function (f) { return !(rec.inputs.adr && f[0] === 'price'); }).map(function (f) {
        return '<tr><th>' + esc(f[1]) + '</th><td>' + esc(fmtWith(u, f[2], rec.inputs[f[0]], cur)) + '</td></tr>';
      }).join('');
    const settings =
      '<tr><th>30-year Treasury yield auto-filled</th><td>' + (rec.inputs.autoTreasury ? 'Yes' : 'No') + '</td></tr>' +
      '<tr><th>Long-run growth from breakeven inflation</th><td>' + (rec.inputs.autoInflation ? 'Yes' : 'No') + '</td></tr>' +
      '<tr><th>Growth fades to the long-run rate</th><td>' + (rec.inputs.fadeGrowth
        ? 'Yes, explicit rate held ' + esc(String(rec.inputs.fadeHold)) + ' year' + (Number(rec.inputs.fadeHold) === 1 ? '' : 's')
        : 'No') + '</td></tr>' +
      (rec.inputs.ratesAsOf ? '<tr><th>Treasury rates as of</th><td>' + esc(fmtDate(rec.inputs.ratesAsOf)) + '</td></tr>' : '') +
      '<tr><th>Money unit</th><td>' + esc({ M: 'millions', B: 'billions', K: 'thousands', '': 'units' }[u] || u) + '</td></tr>';

    const checks = rec.checks.map(function (c) {
      return '<li class="' + c.status + '"><span class="step-tag">' + (c.step === '+' ? 'Extra' : 'Step ' + c.step) + '</span>' +
        esc(c.label) + '<b>' + STATUS_TEXT[c.status] + '</b></li>';
    }).join('');

    const results = [
      ['Owner earnings today', money_(R.ownerEarnings)],
      ['Return on equity (growth capital)', R.returnOnEquity ? rate(R.returnOnEquity) : 'not used (growth free)'],
      ['PV of years 1–N', money_(R.pvExplicit)],
      ['Value after year N (at year N)', money_(R.terminalValue)],
      ['PV after year N', money_(R.pvTerminal)],
      ['Excess cash', money_(R.excessCash)],
      ['Intrinsic value', money_(R.intrinsicValue)],
      ['Intrinsic value per share', ps(R.intrinsicValuePerShare)],
      ['Buy at or below', ps(R.buyAtOrBelow)],
      [R.adr ? 'ADR price per share' : 'Share price', ps(R.price)],
      ['Cost of 1 of value', ratio(R.costOfDollar, cur)],
      ['Implied return', R.impliedReturn === null ? '–' : rate(R.impliedReturn)],
      ['Market value per 1 retained', R.retainedPerDollar === null ? '–' : ratio(R.retainedPerDollar, cur)]
    ].map(function (x) { return '<tr><th>' + esc(x[0]) + '</th><td>' + esc(x[1]) + '</td></tr>'; }).join('');

    const A = R.adr;
    const adrRows = A ? [
      ['Shares per ADR', A.sharesPerAdr === null ? 'not entered' : String(A.sharesPerAdr)],
      ['Intrinsic value per ADR', perShare(A.intrinsicValuePerAdr, 'USD')],
      ['Buy at or below', perShare(A.buyAtOrBelowPerAdr, 'USD')],
      ['ADR price', perShare(A.adrPrice, 'USD')]
    ].map(function (x) { return '<tr><th>' + esc(x[0]) + '</th><td>' + esc(x[1]) + '</td></tr>'; }).join('') : '';

    const U = R.usd;
    const usdRows = foreign && U ? [
      ['Exchange rate', U.fxRate ? '1 USD = ' + U.fxRate + ' ' + cur : 'not entered'],
      ['Intrinsic value', money(U.intrinsicValue, 'USD', u)],
      ['Intrinsic value per share', perShare(U.intrinsicValuePerShare, 'USD')],
      ['Buy at or below', perShare(U.buyAtOrBelow, 'USD')],
      [A ? 'ADR price per share' : 'Share price', perShare(U.price, 'USD')]
    ].map(function (x) { return '<tr><th>' + esc(x[0]) + '</th><td>' + esc(x[1]) + '</td></tr>'; }).join('') : '';

    const capCol = (R.schedule || []).some(function (row) { return row.growthCapital > 0; });
    const growthCol = (R.schedule || []).some(function (row) { return typeof row.growth === 'number'; });
    const schedule = (R.schedule || []).map(function (row) {
      return '<tr><td>' + row.year + '</td>' + (growthCol ? '<td>' + (typeof row.growth === 'number' ? rate(row.growth, 2) : '–') + '</td>' : '') + (capCol ? '<td>' + esc(money_(-row.growthCapital)) + '</td>' : '') +
        '<td>' + esc(money_(row.ownerEarnings)) + '</td><td>' + esc(money_(row.presentValue)) + '</td></tr>';
    }).join('');

    return '<details class="saved-item' + (stale ? ' is-stale' : '') + '" data-id="' + esc(rec.id) + '">' +
      '<summary>' +
        '<span class="sym">' + esc(rec.symbol) + '<span class="seq" title="Save number ' + rec.seq + ' for ' + esc(rec.symbol) + '">#' + rec.seq + '</span>' +
          '<span class="cur" title="Reporting currency">' + esc(curInfo(cur).sym.trim()) + '</span>' +
          (A ? '<span class="cur adr" title="Bought through an ADR; value and price are per ADR in US dollars">ADR</span>' : '') + '</span>' +
        '<span class="co">' + esc(rec.name || '—') + '</span>' +
        '<span class="dt" data-label="Date">' + esc(fmtDateTime(rec.savedAt)) + (stale ? ' ' + STALE_TAG : '') + '</span>' +
        (A
          ? '<span class="n" data-label="Value / ADR" title="Per ADR">' + esc(perShare(A.intrinsicValuePerAdr, 'USD')) + '<small>/ADR</small></span>' +
            '<span class="n" data-label="ADR price" title="ADR price">' + esc(perShare(A.adrPrice, 'USD')) + '<small>/ADR</small></span>'
          : '<span class="n" data-label="Value / share">' + esc(ps(R.intrinsicValuePerShare)) + '</span>' +
            '<span class="n" data-label="Price">' + esc(ps(R.price)) + '</span>') +
        '<span class="n" data-label="Cost of 1">' + esc(ratio(R.costOfDollar, cur)) + '</span>' +
        '<span class="n" data-label="Implied return">' + esc(R.impliedReturn === null ? '–' : rate(R.impliedReturn)) + '</span>' +
        '<span class="pill ' + mos + '" data-label="Margin of safety">' + STATUS_TEXT[mos] + '</span>' +
      '</summary>' +
      '<div class="detail">' +
        '<div class="detail-actions">' +
          '<button type="button" class="primary" data-act="load">Load into calculator</button>' +
          '<button type="button" class="ghost danger" data-act="delete">Delete this valuation</button>' +
          '<button type="button" class="ghost danger" data-act="deleteCompany">Delete all ' + esc(rec.symbol) +
            ' valuations (' + symbolCount + ')</button>' +
          '<span class="ran"><b>' + esc(recLabel(rec)) + '</b> · Run on ' + esc(fmtDateTime(rec.savedAt)) +
            (rec.createdAt && rec.createdAt !== rec.savedAt ? ' (first saved ' + esc(fmtDateTime(rec.createdAt)) + ')' : '') +
            (stale ? ' ' + STALE_TAG + ' More than 3 months old: rerun with current figures.' : '') + '</span>' +
        '</div>' +
        '<div class="detail-grid">' +
          '<section><h3>Inputs used</h3><table class="kv">' + inputsRows + settings + '</table></section>' +
          '<section><h3>Pass / fail</h3><ul class="checks">' + checks + '</ul>' +
            '<h3>Results' + (foreign ? ' (' + esc(cur) + ')' : '') + '</h3><table class="kv">' + results + '</table>' +
            (adrRows ? '<h3>Per ADR (US $)</h3><table class="kv">' + adrRows + '</table>' : '') +
            (usdRows ? '<h3>In US dollars</h3><table class="kv">' + usdRows + '</table>' : '') + '</section>' +
          '<section><h3>Coupon schedule</h3><table class="kv sched"><thead><tr><th>Year</th>' + (growthCol ? '<th>Growth</th>' : '') + (capCol ? '<th>Growth capital</th>' : '') + '<th>Owner earnings</th><th>Present value</th></tr></thead><tbody>' + schedule + '</tbody></table></section>' +
        '</div>' +
      '</div>' +
    '</details>';
  }

  function renderSaved() {
    updateSaveButtons();
    const all = readSaved().sort(function (a, b) { return b.savedAt < a.savedAt ? -1 : b.savedAt > a.savedAt ? 1 : 0; });
    $('savedCount').textContent = all.length ? String(all.length) : '';
    const q = $('savedSearch').value.trim().toLowerCase();
    const shown = q ? all.filter(function (rec) {
      return recLabel(rec).toLowerCase().indexOf(q) !== -1 || (rec.name || '').toLowerCase().indexOf(q) !== -1;
    }) : all;
    // Keep any open rows open across re-renders.
    const open = {};
    document.querySelectorAll('#savedList details[open]').forEach(function (d) { open[d.dataset.id] = true; });
    const counts = {};
    all.forEach(function (rec) { counts[rec.symbol] = (counts[rec.symbol] || 0) + 1; });
    $('savedList').innerHTML = shown.map(function (rec) { return renderRecord(rec, counts[rec.symbol]); }).join('');
    document.querySelectorAll('#savedList details').forEach(function (d) { if (open[d.dataset.id]) d.open = true; });
    const empty = $('savedEmpty');
    empty.hidden = shown.length > 0;
    empty.textContent = all.length ? 'No saved valuations match "' + $('savedSearch').value.trim() + '".' :
      'No saved valuations yet. Run one on the Calculator tab and press "Save valuation".';
    document.querySelector('.saved-cols').hidden = shown.length === 0;
  }

  function loadValuation(id) {
    const rec = readSaved().filter(function (x) { return x.id === id; })[0];
    if (!rec) return;
    load(rec.inputs);
    $('currency').value = recCurrency(rec);
    if (!$('currency').value) $('currency').value = 'USD';
    $('autoFx').checked = false;
    // Use the saved rates, not today's: turn the auto-update settings off.
    $('autoTreasury').checked = false;
    $('autoInflation').checked = false;
    // Saves made before the fade existed used one explicit growth rate.
    if (rec.inputs.fadeGrowth === undefined) $('fadeGrowth').checked = false;
    const banner = $('loadedBanner');
    banner.hidden = false;
    banner.textContent = 'Loaded ' + recLabel(rec) + (rec.name ? ' (' + rec.name + ')' : '') + ', saved ' + fmtDateTime(rec.savedAt) +
      '. Automatic rates are off so the saved figures are used; tick them again for today’s rates. "Save changes" now updates this valuation; "Save as new" adds another.';
    $('saveMsg').textContent = '';
    setCurrent(rec.id);
    compute();
    showTab('calc');
    window.scrollTo(0, 0);
  }

  function deleteCompany(symbol) {
    const list = readSaved();
    const n = list.filter(function (x) { return x.symbol === symbol; }).length;
    if (!n || !window.confirm('Delete all ' + n + ' saved ' + symbol + ' valuation' + (n === 1 ? '' : 's') + '? This cannot be undone.')) return;
    writeSaved(list.filter(function (x) { return x.symbol !== symbol; }));
    renderSaved();
  }

  function deleteValuation(id) {
    const list = readSaved();
    const rec = list.filter(function (x) { return x.id === id; })[0];
    if (!rec || !window.confirm('Delete ' + recLabel(rec) + ', saved ' + fmtDateTime(rec.savedAt) + '?')) return;
    writeSaved(list.filter(function (x) { return x.id !== id; }));
    renderSaved();
  }

  const TABS = { calc: 'tabCalc', saved: 'tabSaved', data: 'tabData' };
  function tabFromHash() { return location.hash === '#saved' ? 'saved' : location.hash === '#data' ? 'data' : 'calc'; }

  function showTab(tab) {
    const calc = tab === 'calc';
    $('calcView').hidden = !calc;
    $('calcToolbar').hidden = !calc;
    $('calcHint').hidden = !calc;
    $('savedView').hidden = tab !== 'saved';
    $('dataView').hidden = tab !== 'data';
    Object.keys(TABS).forEach(function (t) { $(TABS[t]).setAttribute('aria-selected', String(t === tab)); });
    if (tab === 'saved') renderSaved();
    if (tab === 'data') renderDataTab();
    const hash = calc ? '' : '#' + tab;
    if (location.hash !== hash) history.replaceState(null, '', hash || location.pathname + location.search);
  }

  /* ---------- Data: export and import JSON ---------- */

  let pendingImport = null;   // { records, invalid, fileName }
  let pendingAppend = null;   // { existing, additions, conflicts, duplicates }

  function plural(n, word) { return n + ' ' + word + (n === 1 ? '' : 's'); }

  function renderDataTab() {
    const n = readSaved().length;
    $('exportBtn').textContent = n ? 'Download JSON (' + plural(n, 'valuation') + ')' : 'Download JSON';
    $('exportBtn').disabled = n === 0;
    if (!n) { $('exportMsg').className = 'data-msg'; $('exportMsg').textContent = 'There are no saved valuations to export yet.'; }
    else if ($('exportMsg').textContent.indexOf('no saved') !== -1) $('exportMsg').textContent = '';
  }

  function setMsg(id, text, bad) {
    const el = $(id);
    el.className = 'data-msg' + (bad ? ' bad' : text ? ' good' : '');
    el.textContent = text;
  }

  function exportJson() {
    const list = readSaved();
    if (!list.length) return;
    const data = { app: 'buffettcalc', format: 1, exportedAt: new Date().toISOString(), count: list.length, valuations: list };
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'buffettcalc-valuations-' + new Date().toISOString().slice(0, 10) + '.json';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
    setMsg('exportMsg', 'Downloaded ' + plural(list.length, 'valuation') + ' as ' + a.download + '.');
  }

  // Keep only records that look like saved valuations from this app.
  function cleanRecord(r) {
    if (!r || typeof r !== 'object') return null;
    if (typeof r.symbol !== 'string' || !r.symbol.trim()) return null;
    if (typeof r.savedAt !== 'string' || isNaN(Date.parse(r.savedAt))) return null;
    if (!r.results || typeof r.results !== 'object' || !r.inputs || typeof r.inputs !== 'object' || !Array.isArray(r.checks)) return null;
    const out = JSON.parse(JSON.stringify(r));
    out.symbol = r.symbol.trim().toUpperCase().slice(0, 16);
    out.name = typeof r.name === 'string' ? r.name : '';
    out.id = typeof r.id === 'string' && r.id ? r.id : newId();
    return out;
  }
  function newId() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }

  function readImportFile(file) {
    pendingImport = null;
    hideConflicts();
    $('importBtn').disabled = true;
    $('importModeBox').disabled = true;
    $('importFileName').textContent = file ? file.name : 'No file chosen';
    if (!file) { setMsg('importInfo', ''); return; }
    const reader = new FileReader();
    reader.onload = function () {
      let data;
      try { data = JSON.parse(reader.result); }
      catch (e) { setMsg('importInfo', 'This file is not valid JSON.', true); return; }
      const list = Array.isArray(data) ? data : data && Array.isArray(data.valuations) ? data.valuations : null;
      if (!list) { setMsg('importInfo', 'This file does not contain saved valuations from this calculator.', true); return; }
      const records = list.map(cleanRecord).filter(Boolean);
      const invalid = list.length - records.length;
      if (!records.length) { setMsg('importInfo', 'No usable valuations were found in this file.', true); return; }
      const symbols = {};
      records.forEach(function (r) { symbols[r.symbol] = true; });
      pendingImport = { records: records, invalid: invalid, fileName: file.name };
      setMsg('importInfo', 'Found ' + plural(records.length, 'valuation') + ' for ' + plural(Object.keys(symbols).length, 'symbol') +
        (invalid ? ' (' + plural(invalid, 'entry') + ' skipped because ' + (invalid === 1 ? 'it isn\u2019t' : 'they aren\u2019t') + ' a saved valuation)' : '') + '.');
      $('importBtn').disabled = false;
      $('importModeBox').disabled = false;
    };
    reader.onerror = function () { setMsg('importInfo', 'Could not read this file.', true); };
    reader.readAsText(file);
  }

  function finishImport(list, summary) {
    if (!writeSaved(list)) { setMsg('importInfo', 'Could not save: this browser is not allowing local storage.', true); return; }
    pendingImport = null;
    pendingAppend = null;
    hideConflicts();
    $('importFile').value = '';
    $('importFileName').textContent = 'No file chosen';
    $('importBtn').disabled = true;
    $('importModeBox').disabled = true;
    setMsg('importInfo', summary);
    renderSaved();
    renderDataTab();
  }

  function runImport() {
    if (!pendingImport) return;
    const mode = document.querySelector('input[name=importMode]:checked').value;
    const incoming = pendingImport.records;
    const existing = readSaved();

    if (mode === 'overwrite') {
      if (existing.length && !window.confirm('Replace all ' + plural(existing.length, 'saved valuation') + ' with ' +
          plural(incoming.length, 'valuation') + ' from ' + pendingImport.fileName + '? This cannot be undone.')) return;
      finishImport(incoming.slice(), 'Replaced saved valuations with ' + plural(incoming.length, 'valuation') + ' from ' + pendingImport.fileName + '.');
      return;
    }

    // Append. Exact copies of a saved valuation (same id and content) are skipped.
    // Compare content without the save number, which older exports don't have.
    const sig = function (r) { const c = Object.assign({}, r); delete c.seq; return JSON.stringify(c); };
    const byId = {};
    existing.forEach(function (r) { byId[r.id] = sig(r); });
    let duplicates = 0;
    const fresh = [];
    incoming.forEach(function (r) {
      if (byId[r.id] !== undefined) {
        if (byId[r.id] === sig(r)) { duplicates++; return; }
        r = Object.assign({}, r, { id: newId() });
      }
      fresh.push(r);
    });

    const savedSymbols = {};
    existing.forEach(function (r) { savedSymbols[r.symbol] = true; });
    const conflicts = {};
    const additions = [];
    fresh.forEach(function (r) {
      if (savedSymbols[r.symbol]) (conflicts[r.symbol] = conflicts[r.symbol] || []).push(r);
      else additions.push(r);
    });

    pendingAppend = { existing: existing, additions: additions, conflicts: conflicts, duplicates: duplicates };
    if (!Object.keys(conflicts).length) { applyAppend({}); return; }
    renderConflicts();
  }

  function latest(list) {
    return list.slice().sort(function (a, b) { return a.savedAt < b.savedAt ? 1 : -1; })[0];
  }
  function headline(rec) {
    const R = rec.results;
    if (R.adr) return perShare(R.adr.intrinsicValuePerAdr, 'USD') + ' per ADR';
    return perShare(R.intrinsicValuePerShare, recCurrency(rec)) + ' per share';
  }
  function sideSummary(list) {
    const l = latest(list);
    return '<b>' + plural(list.length, 'valuation') + '</b><br><span class="muted">Latest #' + (l.seq || '?') + ', ' + esc(fmtDateTime(l.savedAt)) +
      '<br>' + esc(headline(l)) + (l.name ? '<br>' + esc(l.name) : '') + '</span>';
  }

  function renderConflicts() {
    const P = pendingAppend;
    const symbols = Object.keys(P.conflicts).sort();
    let html = '<thead><tr><th>Symbol</th><th>Saved now</th><th>In the file</th><th>Keep</th></tr></thead><tbody>';
    symbols.forEach(function (sym, i) {
      const mine = P.existing.filter(function (r) { return r.symbol === sym; });
      html += '<tr><th class="sym">' + esc(sym) + '</th><td>' + sideSummary(mine) + '</td><td>' + sideSummary(P.conflicts[sym]) + '</td><td class="choice">' +
        ['existing', 'imported', 'both'].map(function (v) {
          const label = { existing: 'Keep existing', imported: 'Keep imported', both: 'Keep both (as ' + uniqueSymbol(sym, P) + ')' }[v];
          return '<label class="check"><input type="radio" name="c' + i + '" value="' + v + '" data-sym="' + esc(sym) + '"' + (v === 'both' ? ' checked' : '') + '><span>' + esc(label) + '</span></label>';
        }).join('') + '</td></tr>';
    });
    $('conflictTable').innerHTML = html + '</tbody>';
    $('conflicts').hidden = false;
    setMsg('importInfo', plural(symbols.length, 'symbol') + ' in the file ' + (symbols.length === 1 ? 'is' : 'are') + ' already saved. Choose what to keep below.');
    $('conflicts').scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  // First free name SYMBOL-2, SYMBOL-3, ... not used by saved, incoming or already-chosen symbols.
  function uniqueSymbol(sym, P, taken) {
    const used = {};
    P.existing.concat(P.additions).forEach(function (r) { used[r.symbol] = true; });
    Object.keys(P.conflicts).forEach(function (s2) { used[s2] = true; });
    Object.keys(taken || {}).forEach(function (s2) { used[s2] = true; });
    let n = 2;
    while (used[sym + '-' + n]) n++;
    return sym + '-' + n;
  }

  function hideConflicts() { $('conflicts').hidden = true; $('conflictTable').innerHTML = ''; }

  function applyAppend(choices) {
    const P = pendingAppend;
    let kept = P.existing.slice();
    let added = P.additions.slice();
    let renamed = 0, replaced = 0, skipped = 0;
    const taken = {};
    Object.keys(P.conflicts).forEach(function (sym) {
      const imp = P.conflicts[sym];
      const choice = choices[sym] || 'both';
      if (choice === 'existing') { skipped += imp.length; return; }
      if (choice === 'imported') {
        replaced += kept.filter(function (r) { return r.symbol === sym; }).length;
        kept = kept.filter(function (r) { return r.symbol !== sym; });
        added = added.concat(imp);
        return;
      }
      const name = uniqueSymbol(sym, P, taken);
      taken[name] = true;
      renamed += imp.length;
      added = added.concat(imp.map(function (r) { return Object.assign({}, r, { symbol: name }); }));
    });
    const parts = ['Added ' + plural(added.length, 'valuation') + ' from ' + pendingImport.fileName];
    if (renamed) parts.push(plural(renamed, 'valuation') + ' kept under a numbered symbol');
    if (replaced) parts.push(plural(replaced, 'saved valuation') + ' replaced');
    if (skipped) parts.push(plural(skipped, 'imported valuation') + ' not added (kept existing)');
    if (P.duplicates) parts.push((P.duplicates === 1 ? '1 exact copy' : P.duplicates + ' exact copies') + ' of saved valuations skipped');
    finishImport(kept.concat(added), parts.join('; ') + '.');
  }

  function initData() {
    $('exportBtn').addEventListener('click', exportJson);
    $('importFile').addEventListener('change', function () { readImportFile(this.files[0]); });
    $('importBtn').addEventListener('click', runImport);
    $('conflictCancel').addEventListener('click', function () {
      pendingAppend = null; hideConflicts(); setMsg('importInfo', 'Import cancelled. Nothing was changed.');
    });
    $('conflictApply').addEventListener('click', function () {
      const choices = {};
      document.querySelectorAll('#conflictTable input[type=radio]:checked').forEach(function (r) { choices[r.dataset.sym] = r.value; });
      applyAppend(choices);
    });
    document.querySelectorAll('#conflicts [data-bulk]').forEach(function (b) {
      b.addEventListener('click', function () {
        document.querySelectorAll('#conflictTable input[value="' + b.dataset.bulk + '"]').forEach(function (r) { r.checked = true; });
      });
    });
  }

  function initSaved() {
    $('saveBtn').addEventListener('click', function () { saveValuation(false); });
    $('saveAsBtn').addEventListener('click', function () { saveValuation(true); });
    $('symbol').addEventListener('blur', function () { $('symbol').value = $('symbol').value.trim().toUpperCase(); save(); });
    $('savedSearch').addEventListener('input', renderSaved);
    $('calc').addEventListener('input', function () { $('saveMsg').textContent = ''; });
    $('tabCalc').addEventListener('click', function () { showTab('calc'); });
    $('tabSaved').addEventListener('click', function () { showTab('saved'); });
    $('tabData').addEventListener('click', function () { showTab('data'); });
    initData();
    $('savedList').addEventListener('click', function (e) {
      const btn = e.target.closest('button[data-act]');
      if (!btn) return;
      const id = btn.closest('details').dataset.id;
      if (btn.dataset.act === 'load') loadValuation(id);
      else if (btn.dataset.act === 'delete') deleteValuation(id);
      else if (btn.dataset.act === 'deleteCompany') {
        const rec = readSaved().filter(function (x) { return x.id === id; })[0];
        if (rec) deleteCompany(rec.symbol);
      }
    });
    window.addEventListener('hashchange', function () { showTab(tabFromHash()); });
    renderSaved();
    showTab(tabFromHash());
  }

  function init() {
    $('currency').innerHTML = CURRENCIES.map(function (c) {
      return '<option value="' + c[0] + '">' + c[0] + ' — ' + c[1] + '</option>';
    }).join('');
    let stored = null;
    try { stored = JSON.parse(localStorage.getItem(STORE)); } catch (e) { stored = null; }
    load(stored || EXAMPLE);

    $('calc').addEventListener('input', compute);
    $('calc').addEventListener('change', compute);
    $('unit').addEventListener('change', compute);
    // A rate belongs to one currency: clear it when the currency changes.
    $('currency').addEventListener('change', function () { $('fxRate').value = ''; compute(); });
    $('loadExample').addEventListener('click', function () { load(EXAMPLE); $('loadedBanner').hidden = true; setCurrent(null); compute(); });
    $('clearAll').addEventListener('click', function () {
      numberFields.concat(textFields).forEach(function (id) { $(id).value = ''; });
      $('currency').value = 'USD';
      $('loadedBanner').hidden = true;
      setCurrent(null);
      checkFields.forEach(function (id) { $(id).checked = false; });
      $('years').value = 10;
      $('fadeHold').value = 5;
      $('floor').value = 10;
      compute();
    });
    if (!$('currency').value) $('currency').value = 'USD';
    compute();
    loadRates();
    loadFx();
    initSaved();
  }

  init();
})();
