# Expanded conduit, reverse drop, load-start and mixed box engines

Implementation date: 2026-10-24. Project reference baseline remains NEC 2023. This is bounded calculation assistance, not an installation approval. No GitHub publication or deployment is part of this change.

## Source register and qualification

1. Existing project checks: `VERIFICATION-STATUS.md`, `raceway-table-fixture.json`, and `published-nec-tests.mjs` record authenticated final NEC 2023 checks of modeled ampacity, standard OCPD ratings, THHN areas, all five raceway total/40% columns, EMT 53%/31% columns, voltage-drop coefficients, and box provisions. These existing numeric inputs and their verification metadata are retained.
2. NFPA, *National Electrical Code*, published 2008 edition, Chapter 9 Table 4, printed pp. 673–675 (PDF pp. 677–679): [publisher-authored text reproduced by Power and Cables](https://www.powerandcables.com/wp-content/uploads/2020/01/2008-National-Electrical-Code-NFPA-70.pdf#page=677). Readable numeric source for the added non-EMT single/two-conductor allowance columns. It is not represented as a fresh final-2023 verification. All modeled total/40% cells agree with this project's previously verified 2023 fixture. The new 53%/31% columns must still be confirmed against the project-adopted edition before final design.
3. NFPA 2023-cycle development record, IMC Table 4: [second-draft statement](https://www.nfpa.org/api/files?path=%2Ffiles%2FAboutTheCodes%2F70%2F70_A2022_NEC_P08_SD_SRStatements.pdf). Independent publisher-hosted cross-check of modeled 1/2–4 in. IMC 53%/31% numeric cells. Development material is not final adopted code; proposed larger sizes are not modeled.
4. nVent HOFFMAN, *Industrial/Commercial Specifier's Guide*, Chapter 13, printed p.47 (PDF p.48), XHHW/ZW/XHHW-2/XHH conductor-area column: [manufacturer reference](https://www.nvent.com/sites/default/files/acquiadam/assets/Cat-00059_Chapter13.pdf#page=48). Supports the 21 standard noncompact XHHW-2 area entries, 14 AWG–750 kcmil. Only conductor areas are used, not the document's wireway capacity or 20% limits. Product-specific compact construction is excluded.
5. Schneider Electric, [Calculation of voltage drop in steady load conditions](https://www.electrical-installation.org/enwiki/Calculation_of_voltage_drop_in_steady_load_conditions). Supports the series R/X equation and phase factors. Inversion is algebra of the existing equation, not a different impedance or ampacity model.
6. NFPA [Article 314](https://link.nfpa.org/publications/70/2023/chapters/3/articles/314), existing final-text project verification, plus [publisher development text, PDF pp.60–61](https://docinfofiles.nfpa.org/files/AboutTheCodes/70/70_A2022_NEC_P08_FD_PIReport_rev_1008.pdf#page=60), corroborates per-size box accounting and the distinct largest-conductor bases for devices, clamps/supports and grounds. [CMP-9 terminal-block development response](https://docinfofiles.nfpa.org/files/AboutTheCodes/70/70_A2022_NEC_P09_FD_PIResponses.pdf) explains the single allowance and largest-terminated-conductor basis. The existing final NEC 2023 project check establishes the adopted terminal-block-assembly wording.

The final NFPA LiNK pages were not retrievable through this task's research tool. New table entries do not borrow the previous task's final-text verification date. The engine's non-EMT fill results explicitly disclose that qualification and link the numerical source. Public reposts that redirect, fail, or contain different rounded numbers are not used as numerical authority.

## Conduit fill API

`conduit({racewayType, insulation, trade, rows})` retains existing inputs/default behavior, with:

- `racewayType`: `emt` (default), `imc`, `rmc`, `pvc40`, `pvc80`.
- `insulation`: `thhn` (default) or `xhhw2`.
- `trade`: `auto` or modeled trade size, 1/2 through 4 in.
- Each row: `size`, whole `count` 0–1000; optional `insulation` overrides the global family.

Insulated EGCs and neutrals count physically. Conductor-area sums use integer 0.0001 in² units. One conductor uses 53%, two use 31%, and three or more use 40%; the actual comparison is to the separately tabulated allowance, not rounded total area times percentage. Equality passes. No cable, bare-ground, compact-conductor, nipple or jam-clearance exception is inferred.

`conduitInsulations` exposes labels and per-size areas. `minimumConduitRaceway(type, area, count)` finds the first passing published allowance, or returns undefined for invalid inputs or overflow. The older `minimumConductorRaceway(type, area)` continues to mean 40% fill and is unchanged.

Notable printed values that must not be regenerated from rounded totals: IMC 1-1/4 in. 31% = 0.510 in²; RMC 4 in. 53% = 6.828 and 31% = 3.994 in²; PVC40 1-1/2 in. 53% = 1.052 in². See source qualification above.

## Reverse voltage-drop API

`reverseDrop({...existingDropInputs, mode, target})`:

- `mode: 'size'`: positive actual current and positive one-way length. Searches available sizes in ascending physical size within Table 9 or the selected MV family. Missing rows are not interpolated. Table 9 limits, 1/0 parallel floor, material/raceway data, MV temperature/arrangement/phase limits, and custom-voltage validation remain intact. A manual R/X pair cannot supply a size library and is rejected in this mode.
- `mode: 'distance'`: selected size/model and positive actual current. Solves maximum one-way distance, ignoring any old length input. Works with Table 9, MV presets and project R/X. A zero effective drop coefficient cannot establish a finite distance.
- `target`: percentage strictly greater than zero and below 100.

Equation: VD = phase factor × (total current / sets) × one-way length / 1000 × (R PF + X sqrt(1 − PF²)). Phase factor is 2 for single phase and exact sqrt(3) for balanced three phase. Size selection checks the existing forward engine's unrounded percentage. Maximum distance solves this same equation and is conservatively rounded down to 0.001 ft for display; forward results evaluate the displayed distance. Full precision is retained as `rawValue`. An additional downward step is used only if floating-point roundoff would put the displayed distance above the target.

This selects a voltage-drop-only size or distance. It does not size ampacity, OCPD, grounding or equipment, and it does not replace a complete MV cable-system model. Existing source/assumption warnings and manufacturer citations are retained; no change is made to the manual/MV forward model.

## Load-start conductor API

`conductorFromLoad({...existingConductorInputs, sizingLoad})` uses a positive preadjusted sizing load through 4000 A, finds the first modeled standard OCPD rating at least as large as the unrounded load, then runs the existing conservative conductor engine. No new 125% multiplier, demand/diversity factor or next-size-up exception is introduced. `ocpd` passed by the caller does not override the suggestion in this explicitly load-start mode.

The entered sizing load already includes all applicable continuous, demand, motor and other load factors. Separate actual operating current is still required for optional voltage-drop sizing and cannot exceed the sizing load. Results say “Suggested standard OCPD”; equipment MCA/MOCP, special circuit rules, ratings and protection design remain separate. The existing explicit-OCPD function is unchanged.

## Mixed-size box API

`boxMixed({rows, volume, clamps, studs})` supports 14, 12, 10, 8 and 6 AWG:

- Rows: `size`, `conductors`, `grounds`, `yokes`, `terminalBlocks`, `pigtails`. Missing row counts default to zero; counts must be whole numbers 0–1000.
- `conductors` is the required insulated-conductor allowance count. A qualifying long unbroken loop is entered as two; internal-only pigtails are not added here.
- `pigtails` contributes no conductor allowance, but includes larger wholly internal conductors in the largest-present basis for clamps and supports.
- Assign each standard single-gang yoke to the row of its largest connected conductor and count twice that row's volume.
- Assign each terminal-block assembly to the row of its largest terminated conductor and count one volume.
- Sum all entering EGC/bonding-jumper counts; the first 1–4 require one allowance and each additional requires one quarter, all at the largest entering ground's size.
- `clamps` is a boolean, default false. One or more internal clamps together require one largest-present-conductor volume.
- `studs` defaults to zero and is 0–2 fitting types, not number of individual fittings: luminaire stud, hickey, or both. Each type requires one largest-present volume.
- `volume` is marked usable box/extension volume, not outside dimensions. The sum is compared unrounded, so exact equality passes.

Wider devices, compartment barriers, luminaire exceptions and special clamp assemblies are outside this bounded model. The legacy uniform-size `box()` remains unchanged.

## Validation

- `node engine-expansion-tests.mjs`: 2,005 source-cell, inverse-equation, unrounded-boundary, load-start, mixed-size and invalid-input checks.
- `node fault-current-tests.mjs`: 945 independent fault-current checks; see `FAULT-CURRENT-SOURCES.md`.
- `node tests.mjs`: existing calculation smoke tests, with expected public export list extended for the new APIs.
- Existing `extended-conductor-tests.mjs`: 5,137 passing numerical/boundary checks after preserving the original first-step total-area presentation.

The parent integration runs the complete aggregate suite and UI/report tests. These engine tests do not claim real-browser visual or installation verification.
