# Financial assumptions

The default hypothetical portfolio contains 2,500 loans and totals $500 million. The generator uses a 6.5% average rate, 240-month remaining term, 3% annual default assumption, 60% recovery, six-month recovery lag and 8% annual prepayment.

| Tranche | Principal | Coupon |
|---|---:|---:|
| Senior A | $350M | 4.5% |
| Mezzanine B | $75M | 6.5% |
| Junior C | $50M | 9% |
| Equity | $25M | Residual |

Senior static attachment is $150M. The default reserve is $10M, servicing fee 0.5% annual, OC threshold 1.05 and IC threshold 1.10. The default deal is hypothetical and unrated. Scenario assumptions can be edited in the workspace. The scenario table and coefficients are defined in frontend/lib/credit-transmission.ts.
