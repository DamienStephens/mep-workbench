# Independent numerical and integration review

Reviewed October 24, 2026, before packaging. This review supplements tests written alongside the implementation; it is not a professional seal or exhaustive NEC compliance review.

## Independent numerical cross-checks

- Motor branch protection uses device-specific standard ratings. A 1.5 hp, 575 V three-phase motor has 2.4 A table FLC. The time-delay fuse percentage gives 4.2 A; the next standard fuse is 6 A, not the 10 A breaker minimum. Corrected during review, with an explicit regression. Overload remains a separate nameplate-current percentage and is not rounded to a standard branch-device rating. Source: [Eaton 2023 NEC changes, 240.6(A)](https://www.eaton.com/content/dam/eaton/products/electrical-circuit-protection/fuses/code-updates/bus-ele-br-11318-2023-NEC-code-changes.pdf).
- NFPA grounding examples: two 500 kcmil copper phase conductors produce a 2/0 copper GEC; five 400 kcmil copper conductors produce a 250 kcmil common supply-side jumper, versus 1/0 for each individual raceway jumper. A 300 A copper EGC with phase conductors increased from 250 to 350 kcmil produces 2 AWG. These were independently reproduced against the [NFPA grounding and bonding fact sheet](https://www.salinas.gov/files/sharedassets/city/v/1/fire-department/documents/grounding-bonding-fact-sheet.pdf).
- Proportional EGC boundary comparison now uses exact integer cross-products, avoiding an unnecessary size increase caused by floating-point roundoff. Regression: 60 A copper EGC, minimum phase #10 to installed 4/0, returns 4/0 rather than 250 kcmil.
- All 84 modeled Eaton fault-current C factors were cross-checked against the publisher's table. Recomputed downstream examples agree with publisher rounding: three-phase 55,138.58/36,761.52 A against published 55,137/36,761 A, and single-phase 20,116.65/7,299.80 A against 20,116/7,300 A. Source: [Eaton/Bussmann short-circuit calculations](https://www.eaton.com/content/dam/eaton/products/electrical-circuit-protection/fuses/solution-center/bus-ele-tech-lib-electrical-formulas.pdf). No X/R, asymmetrical-peak or arc-flash calculation is implied by this scalar point-to-point estimate.
- Fixed resistance heating at 100% plus the largest heating branch-rating floor is the 220.51 feeder/service load contribution, not a missing application of heater branch-circuit sizing. Corroborated by [NFPA 2023-cycle second revision 8098, p. 76](https://www.nfpa.org/api/files?path=%2Ffiles%2FAboutTheCodes%2F70%2F70_A2022_NEC_P02_SD_SRStatements.pdf). New final-viewer verification is not claimed.

## Integration defects corrected before delivery

- Canonicalize old power-tool links after migration so subsequent edits survive reload/navigation.
- Hide prior-size MV coefficients and their manual-edit action during reverse size search; selected-size impedance remains in the calculation results/method.
- Replace stale EMT-only and uniform-box-size scope claims.
- Guard malformed imported row structures so Reset remains available and invalid inputs cannot produce/export a current calculation. Original frozen snapshots are preserved.

## Remaining verification limits

The final NEC viewer was not available to this research workflow. The source register distinguishes existing final-2023 checks from newly cross-checked publisher/manufacturer/development data. Actual equipment, adopted amendments, unmodeled conditions and project data still require qualified engineering review. Actual rendered-browser/mobile QA could not run in this execution environment; full DOM and numerical tests are not a substitute for that visual check.
