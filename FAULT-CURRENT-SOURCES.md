# Available fault current: source and scope

Verified on 2026-10-24 from the primary Eaton / Bussmann publication:

https://www.eaton.com/content/dam/eaton/products/electrical-circuit-protection/fuses/solution-center/bus-ele-tech-lib-electrical-formulas.pdf

The PDF is ©2014 Eaton, printed pages 237–246. The engine uses the point-to-point equations on printed page 237 (PDF page 1) and Table 4 on printed page 242 (PDF page 6). The selected columns are **Three Single Conductors / Conduit / Steel / 600 V** and **Three Single Conductors / Conduit / Nonmagnetic / 600 V**, separately for copper and aluminum. No three-conductor-cable, busway, 5 kV, or 15 kV columns are used. C is the reciprocal of impedance per foot, so its unit is ft/Ω.

The transformer calculation uses entered kVA, line-to-line voltage, and percent impedance with an infinite primary-source assumption. Downstream current is source current times 1/(1+f); f uses √3 for balanced three-phase faults and 2 for single-phase line-to-line faults. Exact √3 replaces the source's rounded 1.732. Source notes discuss impedance tolerance, voltage variation, and additional contributions; none is silently applied here. The manufacturer examples on pages 238 and 240 provide three-phase and single-phase regression cases.

## Selected C-factor data

These are numerical reference facts transcribed from Table 4. Each engine table is independently checked against this fixture in the tests. No values are interpolated.

| AWG / kcmil | Cu steel | Cu nonmagnetic | Al steel | Al nonmagnetic |
|---|---:|---:|---:|---:|
| 14 | 389 | 389 | 237 | 237 |
| 12 | 617 | 617 | 376 | 376 |
| 10 | 981 | 982 | 599 | 599 |
| 8 | 1557 | 1559 | 951 | 952 |
| 6 | 2425 | 2430 | 1481 | 1482 |
| 4 | 3806 | 3826 | 2346 | 2350 |
| 3 | 4774 | 4811 | 2952 | 2961 |
| 2 | 5907 | 6044 | 3713 | 3730 |
| 1 | 7293 | 7493 | 4645 | 4678 |
| 1/0 | 8925 | 9317 | 5777 | 5838 |
| 2/0 | 10755 | 11424 | 7187 | 7301 |
| 3/0 | 12844 | 13923 | 8826 | 9110 |
| 4/0 | 15082 | 16673 | 10741 | 11174 |
| 250 | 16483 | 18594 | 12122 | 12862 |
| 300 | 18177 | 20868 | 13910 | 14923 |
| 350 | 19704 | 22737 | 15484 | 16813 |
| 400 | 20566 | 24297 | 16671 | 18506 |
| 500 | 22185 | 26706 | 18756 | 21391 |
| 600 | 22965 | 28033 | 20093 | 23451 |
| 750 | 24137 | 29735 | 21766 | 25976 |
| 1000 | 25278 | 31491 | 23478 | 28779 |

## Engine contract and explicit product boundaries

Export: `faultCurrent(p)` in `dist/fault-current.js`.

Required common inputs:

- `sourceMode`: `transformer` or `known`.
- `voltage`: greater than zero, at most 600 V, line-to-line.
- `phase`: 1 or 3. Single-phase is full-winding L-L only, not an L-L fault on a three-phase source.
- `material`: `copper` or `aluminum`.
- `size`: one of the exact published size strings above, or equivalent integer for ordinary AWG/kcmil sizes.
- `raceway`: `steel` or `nonmagnetic`.
- `length`: nonnegative, one-way feet. Zero means the source terminals.
- `parallelSets`: integer 1–20; parallel sizes below 1/0 AWG are outside this tool's scope. This is a product boundary, not a claim to evaluate every installation exception.

Transformer mode additionally requires positive `kva` and `impedancePercent` greater than 0 and at most 100. Known mode requires positive `sourceFaultCurrent` in A RMS symmetrical. Inactive source inputs are ignored. An optional `faultType`, if supplied, must be `three-phase` for phase 3 or `line-to-line` for phase 1. No other fault type is accepted.

Exports also include `faultCurrentSizes`, `faultCurrentSizeOptions()`, `faultCurrentRaceways`, and `faultCurrentSources`. All calculations preserve unrounded numeric `value` and `rawValue`; `displayValue` is presentation only. Very small positive currents use scientific notation rather than a false displayed zero. Invalid or unrepresentable inputs return the standard empty error result without throwing for ordinary malformed inputs.

The 60 Hz application is an explicit engineering assumption, not a claimed Table 4 frequency label. No temperature, insulation family, or installation verification is inferred from the table. The model does not estimate peak/asymmetrical current, zero-sequence paths, local source contributions, clearing times, arc-flash energy, coordination, conductor ampacity, or equipment compliance. It cannot establish a guaranteed maximum/minimum short-circuit duty.

## Verification

Run `node fault-current-tests.mjs` from `workbench/`. The suite checks all 84 selected C values, both phase equations, transformer/known source isolation, example tolerances, zero-length and monotonic behavior, parallel sets, invalid selectors/types, source/voltage bounds, finite-number behavior, warnings, and source attribution. UI, browser, and full application integration are outside this engine-only suite.
