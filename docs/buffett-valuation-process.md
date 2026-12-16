# Buffett's valuation process

A reference for valuing a business the way Warren Buffett (with Charlie Munger) has described it in Berkshire Hathaway shareholder letters and annual meetings. It covers only his method. Where a step needs a choice he never pinned down, it is marked **Convention** so it can be told apart from what he said.

## Core idea

The value of any business is the cash it will hand its owners from now until judgment day, discounted back to today. A business is a bond whose coupons are not printed on it: the investor has to estimate them, they can grow, and there is no maturity date. (1992 letter; Aesop's "a bird in the hand is worth two in the bush" framing, 2000 letter.)

## The process, in order

1. **Stay inside the circle of competence.**
   Only value a business you understand well enough to estimate its cash flows years ahead. If you can't, move on: "too hard" is an acceptable answer. This step is what keeps the later estimates narrow.

2. **Measure owner earnings** (1986 letter, appendix on the Scott Fetzer purchase):
   - reported earnings
   - plus depreciation, depletion, amortization and certain other non-cash charges
   - less the average annual capital spending the business needs to keep its long-term competitive position and unit volume (maintenance capex)
   - less any additional working capital the business needs for the same purpose

   Notes:
   - Maintenance capex is an estimate; Buffett says so himself. It is not total capex, and it is not automatically equal to depreciation.
   - Strip out one-time gains and charges so the figure reflects normal earning power.
   - Stock-based compensation is a real expense. Do not add it back (Buffett, on stock options: "If options aren't a form of compensation, what are they? If compensation isn't an expense, what is it?" 1992 letter).

3. **Estimate the coupons.**
   Project how owner earnings will grow over the coming years, then at a modest long-run rate afterward. Buffett stresses conservatism: he prefers businesses predictable enough that the estimate falls in a narrow range, and he guesses low rather than high.
   **Convention:** a 5 to 10 year explicit growth period, then growth at roughly the inflation rate forever.

4. **Discount at the long-term US Treasury rate.**
   He uses the risk-free long bond rate and adds no risk premium. He handles risk by refusing to value businesses whose future he can't predict, not by raising the rate.

5. **Add excess cash.**
   Present value of future owner earnings plus cash beyond what the business needs gives intrinsic value. Interest is already deducted in reported earnings, so debt is not subtracted again; leverage is judged separately (see step 8).

6. **Demand a margin of safety.**
   Buy only at a meaningful discount to intrinsic value, because the estimate can be wrong (from Benjamin Graham). Buffett has not fixed a single percentage.

7. **Check the return the price implies.**
   Turn the question around: at today's price, what annual return do the projected owner earnings deliver? That is the business's "yield to maturity", the rate that makes the present value of the coupons equal the price. Compare it with the Treasury yield.
   - When rates are very low, he does not accept a return that only matches them. He has described wanting roughly a 10% return as a floor (around the 2003 meeting), and has said he and Munger want a meaningful margin over the long bond rate.
   - Steps 4 to 6 and step 7 answer the same question from two sides: what the business is worth, and what you earn by paying today's price for it.

8. **Check balance-sheet strength.**
   Prefer businesses that earn high returns on capital with little debt. Heavy borrowing makes the owner-earnings estimate fragile regardless of the discount rate.

## Things he leans on beyond the arithmetic

- **Durable competitive advantage (moat):** the main reason earnings stay predictable.
- **Management:** able, honest, and rational in how it allocates capital.
- **Retained-earnings test:** each dollar kept in the business should create at least a dollar of market value over time.
- **Precision is not the goal:** a line he often quotes, "It is better to be roughly right than precisely wrong." If the value only works with exact inputs, it isn't a bargain.

## Formula summary

    owner earnings (OE) = net income + D&A and other non-cash charges
                          - maintenance capex - extra working capital needed
                          (one-time items removed; stock pay not added back)

    intrinsic value = sum over t = 1..N of OE_t / (1 + r)^t
                    + [OE_N * (1 + g) / (r - g)] / (1 + r)^N
                    + excess cash

    r = long-term US Treasury yield (no risk premium)
    g = long-run growth after year N (about inflation)            [Convention]
    N = explicit growth period, often 10 years                    [Convention]

    buy only if price <= intrinsic value * (1 - margin of safety)

    implied return = the rate k that makes the same cash flows equal today's price;
                     compare k with the Treasury yield and a ~10% floor

## Sources to check

- Berkshire Hathaway shareholder letters: 1986 (owner earnings), 1992 (value as discounted cash, growth and value, stock options), 2000 (Aesop and the bird in the hand).
- Berkshire annual meeting remarks on discount rates and the long bond, and on the ~10% return floor (around 2003).
