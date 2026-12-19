# Buffett Valuation Calculator

A static web calculator that values a business using only the process in
[docs/buffett-valuation-process.md](docs/buffett-valuation-process.md): owner
earnings, discounted at the long-term US Treasury rate with no risk premium,
plus excess cash; a margin of safety; and the implied return the price delivers.

## Use

Open `index.html` in a browser, or serve the repo with GitHub Pages
(Settings → Pages → Deploy from branch → `main`, `/ (root)`). No build step.
Inputs are saved in your browser's local storage.

## How the page maps to the method

| Step | Page section | Calculation (`valuation.js`) |
|---|---|---|
| 1 Circle of competence | checkbox; unchecked greys out the result | — |
| 2 Owner earnings | net income − one-time gains + one-time charges + D&A + other non-cash − maintenance capex − extra working capital. No stock-comp add-back. | `ownerEarnings` |
| 3 Estimate the coupons | explicit growth for N years, then long-run growth g (both marked *Convention*) | `projectCoupons` |
| 4 Discount rate | long-term Treasury yield, no risk premium | `presentValue` |
| 5 Excess cash | added; debt not subtracted | `intrinsicValue` |
| 6 Margin of safety | your own %; buy at or below IV × (1 − MoS) | `maxBuyPrice` |
| 7 Implied return | rate k where PV of the coupons = price − excess cash; compared with the Treasury yield and a ~10% floor (editable) | `impliedReturn` |
| 8 Balance sheet | high returns on capital, little debt (checklist) | — |
| Beyond the arithmetic | moat, management, retained-earnings test ($1 kept → ≥ $1 market value) | `retainedEarningsTest` |

The sensitivity grid illustrates "roughly right rather than precisely wrong":
value per share across ±1 pt of Treasury yield and ±4 pts of explicit growth.

## Growth capital (app addition)

The method document's owner earnings deduct only the capital that keeps the
business at its current size, so on their own they treat growth as free.
Entering the cost of growth as a fixed "additional working capital" amount is
also wrong: it charges for the explicit growth rate forever, even though growth
drops to the long-run rate after year N. A business earning well above the
discount rate would then look *less* valuable the faster it grows.

Step 3 has an optional **Book equity that must grow with the business**
(E₀). With ROE = owner earnings ÷ E₀, held constant:

    OE_t     = OE_0 (1 + g)^t (1 − g / ROE)          t = 1..N
    OE_(N+1) = OE_0 (1 + g)^N (1 + g_LR) (1 − g_LR / ROE)
    terminal value = OE_(N+1) / (r − g_LR)

so each period pays for the growth it actually gets. A year with negative growth is
charged nothing (the charge is never negative), so shrinking is not treated
as capital released back to owners. Growth then adds value
when ROE is above the discount rate and lowers it when ROE is below. The
implied return, the sensitivity grid and the coupon schedule all use the same
cash flows. Left blank, nothing is charged and results are exactly as before,
so older saved valuations don't change. "Additional working capital" in step
2 is now for non-growth needs only.

## Growth fade (app addition, on by default)

The method uses a single explicit growth rate for N years, then the long-run
rate. Growth rarely stops that abruptly, so by default the calculator holds
the explicit rate for **H years** (default 5), then moves it in equal steps to
the long-run rate, reaching it in year N:

    g_t = g                                  t = 1..H
    g_t = g + (g_LR − g) (t − H) / (N − H)   t = H+1..N

Each year's growth capital is charged at that year's rate (g_t / ROE of
earnings), so there is no jump in owner earnings after year N. The coupon
schedule shows the growth rate for every year. Untick **Fade growth** (or hold
for the whole period) for the method's single explicit rate. Saved valuations
store both settings; ones saved before the fade existed load with it off, so
their figures don't change.

## Saved valuations

Enter a symbol (and optionally the company name) in the **Company** section,
then press **Save valuation** in the Result panel. Each save records the date
and time it was run, every input and setting used, the pass/fail result of
each step, and all the numerical results including the coupon schedule.

Each save gets a number within its symbol (**KO #1**, **KO #2**, ...) so
saves of the same company can't be confused. Numbers are never reused, even
after a save is deleted; saves made before numbering existed are numbered
oldest first.

**Save changes vs Save as new.** After a save, or after loading one from the
Saved tab, the calculator remembers which valuation you are editing (even
across a page reload). **Save changes** updates that valuation in place: same
number, new date, and the record keeps the date it was first saved. **Save
as new** keeps it and adds another with the next number. Changing the symbol,
pressing **Clear** or loading the example starts a new valuation.

The **Saved valuations** tab lists every save, newest first, with its date and
headline figures (value per share, price, cost of $1, implied return and the
margin-of-safety result). The search box filters by symbol, save number (e.g. `KO #2`) or company
name as you type. Click a row to see the full record, **Load into calculator** to put
its inputs back (automatic rates are switched off so the saved rates are
used), **Delete this valuation**, or **Delete all** valuations for that
symbol. Valuations saved more than 3 months ago are marked **Stale**.

Saved valuations are kept only in this browser's local storage
(`buffettcalc:saved:v1`); nothing is sent anywhere. Clearing site data, or
using another browser or device, means they won't be there.

## Data: export and import

The **Data** tab downloads every saved valuation as a JSON file
(`buffettcalc-valuations-YYYY-MM-DD.json`) and loads one back in.

- **Overwrite** replaces all saved valuations with the file (asks first).
- **Append** adds the file's valuations. Exact copies of ones already saved are
  skipped. If a symbol is both saved and in the file, you choose per symbol:
  **keep existing**, **keep imported** (replaces the saved ones for that
  symbol), or **keep both**, which adds the imported ones under a numbered
  symbol such as `KO-2`. "Set all to" applies one choice to every symbol.

Entries in a file that aren't saved valuations from this calculator are
skipped and counted.

## Currencies

Pick the company's **reporting currency** in the Company section (US dollar by
default). Enter every amount and the share price in that currency. All results
are shown in it, so exchange-rate moves don't change the valuation, and a
**US dollar** conversion (intrinsic value, per share, buy-at-or-below price
and current price) appears underneath.

For a non-dollar currency, the exchange rate (units per 1 USD) can update
automatically from the European Central Bank's daily reference rates, or be
typed by hand. Currencies the ECB doesn't publish (e.g. TWD, SAR, AED, CLP)
need the rate entered by hand. Saved valuations keep the currency and rate
used, show the currency on each row, and include the dollar figures.

## ADRs

Tick **Buying through an ADR** in the Company section and enter how many
ordinary shares one ADR represents (e.g. 0.5 or 2), then the ADR's US dollar
price in step 6. The valuation per ordinary share is unchanged. The ADR price
is converted to a price per ordinary share in the company's currency
(ADR price × exchange rate ÷ shares per ADR), and that price drives the
margin-of-safety check, cost of 1 and the implied return. A **Per ADR** block
shows intrinsic value and the buy-at-or-below price per ADR in US dollars.
Saved valuations keep the ADR ratio and price, mark the row **ADR**, and show
its value and price per ADR.

## Live rates

Two settings, both on by default, can be ticked off to type figures by hand:

- **Step 4:** use the latest **30-year Treasury yield** as the discount rate.
- **Step 3:** tie **long-run growth** to inflation using **30-year breakeven
  inflation** = 30-year Treasury yield − 30-year TIPS (real) yield.

Both come from `data/rates.json`, which the `Update Treasury and exchange
rates` GitHub Action (`.github/workflows/update-rates.yml`) refreshes each
weekday from the U.S. Treasury's daily par yield curve and par real yield
curve. The same Action writes `data/fx.json` from the ECB reference rates
(`scripts/update-fx.mjs`). The Treasury
site doesn't let browsers read its data from other sites, so the page reads
this copy instead. To refresh by hand, use **Actions → Update Treasury and exchange rates →
Run workflow**, or run `node scripts/update-rates.mjs` and
`node scripts/update-fx.mjs` locally.

**App choice:** for the implied return, the excess cash is netted from the
price, because the price buys the cash as well as the coupons.

## Tests

    node --test test/*.test.js

Not investment advice.
