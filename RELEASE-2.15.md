# MEP Workbench 2.15 — release notes

Built October 24, 2026 from GitHub baseline commit `95286b9e2fb6cec4876d1db673e64cc30318d252`.

The initial review build was delivered without a push or deployment. On October 24, 2026 the owner explicitly authorized publishing this update to the existing GitHub repository and public Pages site. The private preview is not part of that publication.

## Try it without publishing

Open `MEP-Workbench-v2.15-preview.html` in a modern browser. It bundles the app and styling in one file and needs no server or account. This is a review copy, not a code-compliance certification. Browser policies can restrict storage/downloads for local files; for standard web-origin behavior, run `python3 -m http.server 8000 --directory dist` from this folder and open http://localhost:8000.

The preview does not read or modify the public site's browser storage. Each browser/origin has separate saved calculations. Do not clear existing site data. This build's JSON backup transfers named saved calculations, projects and trash; it does not transfer unsaved current inputs, theme preferences or favorites.

## Implemented request checklist

1. Motor circuits: supported exact NEC full-load table rows, branch-conductor ampacity, initial short-circuit/ground-fault device limit and separate nameplate-based overload limit.
2. Available fault current: source-fault-current or transformer kVA/%Z input, one conductor segment, Eaton point-to-point C factors, parallel sets and explicit study limitations.
3. Grounding and bonding: distinct EGC Table 250.122, GEC Table 250.66 and main/system/supply-side bonding Table 250.102(C)(1) paths. Includes bounded proportional EGC upsizing and large-jumper 12.5% rule.
4. Commercial load calculation: office/bank, retail and storage-warehouse schedule, lighting minimum/demand, eligible receptacle demand, continuous loads, motor allowance and HVAC scenarios. Transfers unrounded sizing current to service sizing without adding another 125% factor.
6. Export all / Import JSON: versioned backup, preview then cancel/merge, duplicate skipping, conflict copies, strict input validation and atomic storage writes. Existing data is never overwritten by import.
7. Conduit fill: EMT, IMC, RMC, PVC-40 and PVC-80; THHN/THWN-2 and XHHW-2, including per-row insulation overrides and tabulated one/two/multiple-conductor allowances.
8. Reverse voltage drop: minimum supported size or maximum one-way distance at a target percentage. Table 9 and MV size searches; project R/X supports distance but cannot infer a wire-size library.
9. Conductor sizing from load: optional preadjusted sizing amps suggests the next standard OCPD, then uses the existing conductor engine. Factors must already be included in the entered load.
10. Mixed-size box fill: separate wire-size rows, grounds, yokes, terminal blocks and internal-only pigtails; largest-conductor bases for clamps/support fittings.
11. Menu consolidation: six power conversions in Watts / VA / Amps; one Transformers menu entry with currents-only and currents-plus-protection modes. Old saved records, links and favorites remain usable.
12. Project PDF: one downloadable multi-page PDF containing each active saved project calculation's original inputs, results, version, assumptions and sources. Trash is excluded.

## Important supported-scope limits

- NEC 2023 reference baseline. The new Article 220 tool is not a complete all-occupancy NEC load calculator. It does not automatically apply dwelling, healthcare, hotel, mixed-use, kitchen, elevator, EVSE, welder, existing-demand or energy-code special methods. Enter applicable separately calculated loads exactly once.
- Motors: normal-speed/normal-torque continuous duty, above 1 hp. Single-phase 1.5–10 hp at 115/208/230 V; three-phase squirrel-cage induction 1.5–100 hp at 208/230/460/575 V. No VFD, fire-pump, hermetic-compressor, motor-feeder or starting-difficulty exceptions. Table FLC and actual nameplate overload current remain distinct.
- Fault current: preliminary RMS symmetrical estimate, one segment, ≤600 V; single-phase line-to-line or balanced three-phase. No line-neutral/ground-fault, arc-flash, asymmetrical peak, coordination or interrupting-rating certification. Transformer source mode assumes infinite primary source; utility data, impedance tolerance and motor contribution need final-study review.
- Grounding: a conductor-size result does not design the electrode system, neutral, piping bonding or fault-clearing path. Large mixed-metal bonding beyond table limits is rejected rather than guessed.
- Conduit: newly added non-EMT 53%/31% cells and XHHW-2 dimensions have documented publisher/manufacturer sources, but were not freshly verified through the final NEC 2023 viewer. Review adopted-edition and actual product data. Do not infer a final-2023 verified stamp from older project source checks.
- Reverse voltage-drop size is a voltage-drop result only, not an ampacity/OCPD/grounding selection. Existing MV-90/MV-105 families through 34.5 kV and manual R/X scope are preserved.
- Saved calculations are local plaintext. Keep JSON backups securely. Merge-only import has a 20 MiB file limit and retains the existing 100-record limit including trash. There is no silent replacement or deletion to make space.

## Verification

The final aggregate command is `npm test` (51 suites). It covers the original 46 regression suites plus new engine, fault-current, backup/PDF, motor/grounding/load and full-DOM UI suites. New focused checks include 2,005 engine-expansion checks, 945 fault-current checks, 189 new-code-calculator checks and 70 full-DOM integration checks, in addition to the backup/security/PDF checks.

Combined PDFs were parsed with Poppler, including a 100-calculation multi-page project, and sample pages rendered. The standalone HTML was bundled and tested for startup, all 12 visible tools, and no external script/style dependency. Source syntax and whitespace checks pass.

Not performed: actual rendered-browser/mobile visual QA. The executor could not launch Chromium because its IPC socket was restricted; the supported cloud browser could not reach executor localhost and rejects file URLs. Full DOM interactions and responsive CSS checks do not substitute for visual browser QA. Browser-specific local-file storage/download behavior remains a manual review item.

## Reproduce

- Install Node.js 20.19+ or 22.12+ (24 LTS used for verification).
- Run `npm ci`, then `npm test`.
- Run `npm run build:preview` to rebuild the single-file HTML.
- Serve `dist` locally for normal browser-origin behavior.

Detailed source records: `EXPANSION-SOURCES.md`, `ENGINE-EXPANSION-SOURCES.md`, `FAULT-CURRENT-SOURCES.md`, and `BACKUPS-PROJECT-REPORTS.md`. Historical source records and all existing tests are included. See `INDEPENDENT-REVIEW.md` for source-grounded numerical examples and review corrections.
