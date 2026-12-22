# Model limitations

Synthetic borrower relationships and default labels are generated assumptions. Historical card results cannot validate mortgage predictions. Local CSV quality depends on the supplied definitions, complete observation windows and consistent dates.

The macro coefficients are hypothetical. The portfolio PD calibration overrides the average model probability with an assumed annual rate. The Gaussian copula has constant asset correlation and may understate joint extreme events. Recovery uncertainty is bounded and independent of default dependence. Extreme percentiles have substantial sampling uncertainty.

The monthly waterfall uses expected balances and constant annual hazard, with simplified fees, triggers, reserve and priority rules. It omits detailed servicing, delinquency transitions, legal deal terms and market valuation. Static principal allocation and projected unpaid debt are distinct measures. Reverse searches use a finite grid and cannot prove global monotonicity. This project provides no official rating or investment recommendation.

The exponential survival model assumes a constant hazard and right-censors nondefaults at 12 months. Imported prepayments require particular care because the CSV schema lacks a prepayment event date. Gradient boosting uses fixed shallow trees and a fixed learning rate. Neither model is independently calibrated on real mortgage observations by default.
