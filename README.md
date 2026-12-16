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

**App choice:** for the implied return, the excess cash is netted from the
price, because the price buys the cash as well as the coupons.

## Tests

    node --test test/*.test.js

Not investment advice.
