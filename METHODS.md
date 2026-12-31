# Perovskite Atlas methods and reproducibility

[Project overview and acknowledgements](README.md) · [Open the website](https://tmm-group.github.io/Perovskite-Atlas/) · [Snapshot manifest](public/data/manifest.json)

[Model comparison](#comparing-models) · [Data sources](#data-sources-and-credit) · [Record selection](#record-selection-and-transformations) · [Field definitions](#fields-and-access) · [Python access](#python-access) · [Development](#development)

## Comparing models

Each point on a validation plot pairs a measurement on the horizontal axis with a held-out prediction on the vertical axis. MAE and root mean squared error (RMSE) use percentage points (pp). A predicted PCE of 18% for a measured 20% misses by 2 pp. R² compares the squared errors with those from always predicting the measured mean. A perfect fit scores 1.

These are internal results. Ranking uses the same five folds as evaluation. Small differences may change on new experiments. Models can help prioritize experiments. They cannot establish causality or validate new materials.

### Device efficiency

| Model | MAE (pp) | RMSE (pp) | R² |
| --- | ---: | ---: | ---: |
| Tree ensemble | 2.962 | 3.96 | 0.412 |
| CatBoost | 2.982 | 3.96 | 0.410 |
| LightGBM | 2.983 | 4.00 | 0.399 |
| Ridge + process | 3.146 | 4.09 | 0.372 |
| Ridge, stack only | 3.488 | 4.44 | 0.258 |

[Model catalog](public/curves/pce-index.json) · [Input definitions and device examples](public/curves/pce-inputs.json) · [Training script](scripts/build_pce_models.py)

The four models with process inputs use area, bandgap, absorber thickness, final annealing temperature and time, substrate, contact, deposition, solvent, atmosphere, quenching medium and additives in three layers. For each published stack, Atlas selects one PDP device with well-populated fields and common values, independently of PCE, and links to its paper. Blank fields indicate missing or unsupported values. The menu offers common process labels. Custom settings persist across stack changes until reset.

All five models use the same 34,011 eligible rigid, opaque single cells from 6,153 papers in the PDP v1.0.1 archive, measured under AM 1.5 at 100 mW/cm². Input fields were joined by PDP record ID. Each DOI belongs to just one of five folds. Per-fold encoding uses training records only. The enhanced models use indicators of common labels and fragments of material names, along with numerical variables. Numeric blanks use a missing code and unrepresented categories have no active category indicator. The original ridge model uses architecture, absorber, electron transport layer and hole transport layer, plus pair interactions. The ensemble averages the predictions of CatBoost and LightGBM equally. None of the predictors uses paper identity, publication year or measured current, voltage or fill factor. The gain over the original model includes the contribution of additional inputs.

The [screening table](https://tmm-group.github.io/Perovskite-Atlas/#screening) includes stacks reported by at least two papers. It averages held-out estimates for the actual devices within each paper, then gives papers equal weight. Measured PCE is the median of paper medians. **Use design** transfers a stack into a full-cohort predictor. A single example or edited process can produce a different estimate. The measured median covers all process settings for that stack. An unseen stack needs five or more records per material and two previously observed material pairs in the same architecture. Nonphysical live PCE estimates are withheld. Parity plots preserve all held-out predictions.

### Retention after a nominal 150 hours

| Model | MAE (pp) | RMSE (pp) | R² |
| --- | ---: | ---: | ---: |
| TabDPT distillation | 10.63 | 18.71 | 0.908 |
| TabICL distillation | 10.66 | 18.71 | 0.908 |
| CatBoost | 10.71 | 18.18 | 0.914 |
| LightGBM | 10.73 | 18.73 | 0.908 |
| Histogram gradient boosting | 10.95 | 19.06 | 0.905 |

[Model catalog and teacher scores](public/curves/ret-index.json) · [Example CSV](public/curves/early-mppt-402.csv) · [Training script](scripts/build_retention_models.py)

Use a [CSV](public/curves/early-mppt-402.csv) with a `pce_percent` column and optional `elapsed_h` column in hours. Enter 18.5 for 18.5% efficiency. Supply at least 144 consecutive ten-minute measurements. Only the first 144 are used. Files stay in the browser.

The target is the 900th reading relative to the mean of the first six readings. Atlas excludes traces with a first-hour mean PCE below 1%. Five consecutive blocks of trace IDs were held out in turn across 2,209 eligible MPPT traces. Carrying the last early reading forward gives an MAE of 18.15 pp. Built-in samples use held-out predictions. Imported files use the full-cohort fit, so reimporting the example can give a different value.

All validation observations contribute to the scores, including retention ratios outside the initial plot range. Large gains strongly affect R². ID blocks may share experimental batches, and interpolation of the original traces may use later readings. The model estimates retention at one time point. It cannot predict long-term T₈₀.

The two pretrained teachers ran offline using 14 early features and a single estimator each. Their direct MAEs were 11.49 pp for [TabDPT v1.3](https://huggingface.co/Layer6/TabDPT) and 11.80 pp for [TabICLv2](https://huggingface.co/jingang/TabICL). Each distilled model uses 80 histogram-boosted trees with 65 early features. Targets mix 70% cross-fitted teacher predictions and 30% measured outcomes. For each outer validation split, teacher training also excludes the inner block receiving predictions. An otherwise matched student trained exclusively on measurements gave 10.85 pp. The website serves only student parameters for these options. Pretrained checkpoints and teacher inputs stay off the site.

## Data sources and credit

### Device records

The [snapshot](public/data/manifest.json) contains 43,315 records, 7,450 distinct publication DOIs and 49 fields. It was compiled on 30 December 2026 and covers publication years 2009–2025. Coverage is uneven, especially after 2020. Annual medians include all illumination conditions. The chart cannot establish publication volume or certified efficiency records. Each metric excludes missing values independently. The Materials directory groups exact displayed labels.

To compare efficiencies in [Explorer](https://tmm-group.github.io/Perovskite-Atlas/#explorer), try filtering to AM 1.5 at 100 mW/cm². Plot PCE against voltage, current density, year, bandgap, T₈₀ or T₉₅. The chart plots paired values only. Select a point to inspect a record, including overlapping points. Use the outside count to reveal the full range, or expand the chart to export a PNG.

| Source | Contribution | Provenance and terms |
| --- | ---: | --- |
| [Perovskite Database Project](https://www.perovskitedatabase.com/how-to-cite/) | 42,443 | T. J. Jacobsson et al., [Nature Energy 7, 107–115 (2022)](https://doi.org/10.1038/s41560-021-00941-3), [archive v1.0.1](https://doi.org/10.5281/zenodo.5837035), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) |
| [NOMAD supplementary PDP entries](https://nomad-lab.eu/prod/v1/gui/search/perovskite-solar-cells-database) | 676 | 660 entries in upload 2hXmBxK1QdmA13yJCYLxmg and 16 later IDs in upload FT8UX98FS5KtDbNBw-dU3A. All licenses checked individually for CC BY 4.0. |
| [PERLA Extract public-v2-2026-10-23](https://github.com/lamalab-org/perla-extract/tree/f4302f916cd66ea8bfdba3427bcab340ff4696f6/data/study_extraction/ground_truth/v2) | 196 additional, 60 linked | S. Shabih et al., [An autonomous living database for perovskite photovoltaics](https://doi.org/10.48550/arXiv.2601.17807), perla-extract authors. Structured facts from model-assisted, expert-reviewed development references. See the [repository notice](public/notices.txt) and individual paper DOIs. |

The Overview diagrams use schematic layer examples informed by [Sharif et al., Fig. 4](https://doi.org/10.1039/D3NA00319A). The schematic examples are independent of the curve collections.

No paper PDFs, figures, evidence excerpts or private reviews are distributed. DOI metadata for the PERLA subset was obtained from Crossref.

**Scope.** The public NOMAD query for the named PERLA Seed and PERLA Bot uploads returned no records at preparation time. This release uses the verifiable PERLA Extract reference subset. These development references cover part of PERLA. They cannot serve as an independent benchmark. The PDP data combine an independently versioned archive with supplementary records, so counts may differ from current NOMAD queries. Snapshot v1.1.0 is static.

### J–V and EQE

D. Kim et al. (2025), [research data for Molecular Dipole Buffer Layer Enabling Compact Interfaces in Perovskite Solar Cells](https://doi.org/10.17863/CAM.120938), Apollo, University of Cambridge. [Article](https://doi.org/10.1021/acsenergylett.5c02004). The [CC BY-NC 4.0](https://creativecommons.org/licenses/by-nc/4.0/) terms apply. Cambridge data are excluded from the main device exports and both modeling tasks.

Atlas decoded 3 J–V and 9 EQE worksheet series into [JSON](public/curves/cambridge.json). It retains authors, units, source column references and values, including negative signals. Only 3 EQE columns have an unambiguous legend group. Identical group labels do not establish identical devices.

J<sub>sc</sub> is the magnitude of the signed density at zero bias. V<sub>oc</sub> uses linear interpolation across zero current. Maximum power is the largest measured −VJ in the generating quadrant. Fill factor (FF) divides that maximum by V<sub>oc</sub> × |J<sub>sc</sub>| and PCE divides by the incident 100 mW/cm². See [fill factor](https://www.pveducation.org/pvcdrom/solar-cell-operation/fill-factor), [efficiency](https://www.pveducation.org/pvcdrom/solar-cell-operation/solar-cell-efficiency) and [quantum efficiency](https://www.pveducation.org/pvcdrom/solar-cell-operation/quantum-efficiency).

### MPPT ageing

N. T. P. Hartono, H. Köbler, P. Graniero, M. Khenkin, R. Schlatmann, C. Ulbrich and A. Abate (2023), [Perovskite Solar Cells Ageing Dataset v1.0](https://doi.org/10.5281/zenodo.8185883), Zenodo, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). [Study](https://doi.org/10.1038/s41467-023-40585-3).

Atlas preserves all 2,245 published series of 900 PCE readings in 45 gzip JSON files. The authors cleaned the data, resampled and interpolated gaps. Sample i is i/6 hours from the first retained reading, 0 ≤ i < 900. The nominal 150-hour window spans 149 h 50 min between the first and last retained readings. No calendar timestamps are published in the interface. For trace `n`, load the zero-padded block `floor(n/50)` and select array `n mod 50`. The [index](public/curves/age/index.json) includes summary data checked against the authors’ [PvkSOM](https://github.com/noortitan/PvkSOM/tree/0fa4045fdeda2fc8d012aa0d40291ac182ded0f8) CSV. Keep its [BSD-2-Clause notice](public/curves/age/NOTICE.txt). The peak used to calculate final loss is the mean of the three highest readings.

The index fields `m80` and `m95` give elapsed minutes to the first sample at or below 80% or 95% of the first reading. Null means the threshold was never reached within the observed window. Of the 1,303 traces that reached 80% or lower, 166 ended above 80%. Experimental conditions vary. A first crossing alone cannot establish irreversible failure, a specific mechanism or a reported T₈₀.

### Daily degradation

Atlas selected two explicitly device-linked PERLA series of daily checkpoints in air from [one paper](https://doi.org/10.1021/acsaem.9b01928). Daily readings are distinct from continuous tracking. Consult the original measurements for mechanism studies.

### Stability checks

The measured PDP subset contains 7,425 records marked as tested, 7,390 with total exposure, 1,834 with T₈₀ and 223 with T₉₅. These sets overlap. The T₈₀ records span 963 publication DOIs and include 1,277 dark storage tests. Filter by protocol, light, load and atmosphere before comparing values. Exposure duration alone cannot establish lifetime or censoring status. Six supplementary records are marked as tested without a usable duration or threshold. Atlas keeps post-burn-in Ts80 and extrapolated Te80 as separate optional columns. See the [stability reporting consensus](https://doi.org/10.1038/s41560-019-0529-5).

- Two measured T₈₀ values are zero and 15 exceed the recorded exposure time. They retain their reported value and an explanatory flag. Excluding these leaves 1,817 rows. PDP-42461 has a T₈₀ but its measured flag is false. Its conflicting fields are preserved for audit in the full export and excluded from the measured views. Select `stability == True` when analyzing these fields in the device file.
- The [PERLA stability file](public/data/perla-stability.csv) includes 208 checkpoints from 107 tests in 23 papers, including two organic control checkpoints. These rows are separate from the device table. All nine explicit T₈₀ values pertain to families. Four are approximate. Paper-scoped source IDs and `link_status` identify the subject. Use `(doi, test_id, checkpoint_id)` as the unique key. A time can indicate an interval, endpoint, or threshold. Consult `time_kind`, `retention_reference`, `retention_kind` and all qualifiers before comparing values. The `gt`, `lt` and `approx` qualifiers mean greater than, less than and approximate. Empty cells indicate unavailable or unnormalized values. Atlas did not interpolate these checkpoints.

## Record selection and transformations

PDP IDs are preserved with a PDP- prefix. Numeric values, units, formula display, DOI case and nulls are normalized. Scalar bandgaps from 0.01 to 10 eV are used. Multiple gap values and unusable fields remain null. The database contains estimates based on composition as well as measurements. Unavailable fields in a source are not imputed. FF outside the PDP fraction interval [0,1] is omitted. Nominal light intensity alone does not establish a spectrum.

The 30-paper PERLA release has 340 individual device entries. Four had no assigned family, six were standalone silicon or organic controls, and 74 further entries lacked eligible numeric photovoltaic metrics. The pipeline selects a single reported observation per eligible device. Preference goes to observations with PCE, then J–V scans, reverse direction and more available metrics, using source order to break ties. Cohort averages and unrelated traces are excluded. Explicit mV and fractional FF values are converted. Several chemically descriptive labels and incomplete stoichiometries remain as supplied.

Atlas links a PERLA candidate to a unique, previously unlinked PDP record if the normalized DOI matches, the architecture is compatible, and PCE, V<sub>oc</sub>, J<sub>sc</sub> and FF each agree within 0.000001. The PDP record is kept and its `linked` field preserves the second identifier. For compatibility with previous releases, the link rule treats unspecified polarity and other designs as compatible. The display and downloads distinguish the two categories. This heuristic can miss near-duplicates or conflate distinct devices with identical values. Reported record count is not a guarantee of unique physical samples.

## Fields and access

- `id`, `source`, `dataset`, `source_id`, `sample`, `linked`, `license` identify record origin, sample or observation and matched PERLA IDs. The `source` field uses PDP and PERLA. The `dataset` field distinguishes the two PDP inputs. Linked matches stay in PDP.
- `composition`, `short`, `architecture`, `design`, `etl`, `htl`, `stack`, `additives`, `flexible`, `semitransparent`, `lead_free` and `module` describe the absorber and stack. Unspecified identifies 406 entries without a reported architecture. Other comprises 33 back contacted, 7 front contacted, 5 Schottky, 3 tandem, 1 pn heterojunction and 2 labeled other.
- `composition_raw` retains the original absorber label when available. `composition_note` identifies nominal compositions, shorthand and missing ratios. For 31 records in an ABX3 series we normalized the reported MA/FA and Br/I solution ratios to site fractions, without claiming measured film stoichiometry. Another formula follows explicit ion coefficients with FPEAI kept separate. Of the 47 missing labels, 44 were placeholder-only PDP strings and 3 lacked a device-specific absorber in PERLA. Thirty partial strings omit missing ion placeholders and are flagged. Full stoichiometry cannot be inferred from species lists. An individual mixed halide subscript need not be 3.
- `stability` is the source's test flag. `t80`, `t95`, `ts80`, `te80` and `duration` use hours. `t80_note` records potential inconsistencies. The `protocol`, `light`, `bias`, `atmosphere`, `temperature` (°C, single value or range with `?` for unknown bounds) and `humidity` (relative humidity in percent) fields describe stability tests independently of J–V conditions.
- `pce` and `ff` are percentages. The remaining units are V for `voc`, mA/cm² for `jsc`, eV for `gap`, cm² for `area` and mW/cm² for `intensity`. The table also includes `gap_basis`, `scan`, `certified` and `spectra`. T₈₀ covers a subset with varying test protocols.
- `year`, `doi`, `author` and `journal` identify publications when available. Records without DOIs are excluded from distinct DOI counts.

### Python access

The static data endpoint requires no API key. Use the Parquet file for typed values. JSON uses the same field names. CSV adds unit suffixes and neutralizes possible spreadsheet formulas in strings.

```python
import pandas as pd
url = "https://tmm-group.github.io/Perovskite-Atlas/data/atlas-v1.parquet"
devices = pd.read_parquet(url)
sample = devices.query('architecture == "p-i-n" and pce >= 20')
print(sample[["id", "composition", "pce", "doi"]].head())
```

## Development

Use Node 24 and npm. The browser reads Snappy-compressed Parquet with hyparquet and verifies the snapshot checksum on HTTPS. React, TypeScript, ECharts, Inter and the dataset are served from the same origin. Interactive sessions run in the browser without a remote database, model API or GPU. The committed data and model files are enough to build the site.

```sh
npm ci
npm test
npm run dev
npm run build
```

The production build is in `docs/`. GitHub Pages publishes `main` from `/docs`. Commit rebuilt output and source together.

### Rebuild the device snapshot

To reproduce the selected fields from upstream, use Python 3.12 in an isolated environment and run the following from the repository root. The download cache must remain outside the published directory and must never be committed.

```sh
python -m pip install -r requirements.txt
python scripts/fetch_sources.py ../atlas-cache
python scripts/build_data.py ../atlas-cache
python scripts/fetch_sources.py --check-perla
npm test
npm run build
```

The fetcher verifies pinned archive hashes and supplemental identifier rosters. NOMAD and Crossref metadata may change independently. Use the committed version and its SHA-256 for exact reproducibility. Review any change to counts, units, licensing or field coverage before publishing a revised snapshot.

### Rebuild curves and models

Populate the input cache above before refreshing the models. The PCE build reads the pinned historical data from that cache. The source archive branch contains the attributed, checksum-verified Zenodo v1.0 file. The importer reads only numeric buffers and never executes pickle instructions. Replace `--archive-mirror` with `--download` to fetch directly from Zenodo.

```sh
python -m pip install -r requirements.txt
python scripts/build_cam.py -o public/curves/cambridge.json
python scripts/build_age.py --archive-mirror --out public/curves/age
python scripts/build_checkpoints.py
python scripts/build_forecast.py
python scripts/build_retention.py
python scripts/build_design.py
python scripts/build_pce_models.py ../atlas-cache/historical/raw.csv
npm test
npm run build
```

To reproduce the two retention teachers, obtain [TabICLv2 regression](https://huggingface.co/jingang/TabICL/tree/main) (tabicl-regressor-v2-20260212.ckpt, BSD-3-Clause) and [TabDPT](https://huggingface.co/Layer6/TabDPT/tree/main) (tabdpt1_3.safetensors, Apache-2.0). Keep checkpoints and intermediate arrays outside the project. Teacher scripts verify file checksums. CPU tests used PyTorch 2.8.0, tabicl 2.2.1 and tabdpt 1.3.2 in a separate local environment with the project dependencies.

```sh
python scripts/build_tabicl_teacher.py --checkpoint ../tabicl.ckpt --out ../tabicl.npz
python scripts/build_tabdpt_teacher.py --checkpoint ../tabdpt1_3.safetensors --out ../tabdpt.npz
python scripts/compare_students.py ../tabicl.npz ../tabdpt.npz
python scripts/build_retention_models.py --teacher ../tabicl.npz --tabdpt ../tabdpt.npz
npm test
npm run build
```

## Experimental collections in v1.6.0

Use [the file inventory and SHA-256 checksums](public/expanded/manifest.json) for this snapshot. Each index lives beside its own data blocks. Load a row's `chunk` relative to `public/expanded/` and select by the complete ID. The original PDP and PERLA snapshot, its split and the 150 h prediction task are unchanged. Atlas keeps these source namespaces separate. Shared papers, stack names, numbers and pixel IDs alone cannot establish sample identity. The additions are not appended to the PDP training set.

### What is counted

| Source | Records and selection | Interpretation |
| --- | --- | --- |
| [SolarChemDX](https://solar.chemdx.org/explore) | 8,195 public rows from 11 contributing groups. 7,521 carry a J–V label. 7,507 report best PCE. | The public index includes cells, films and modules. Full scans cover 358 records selected by group, architecture and device type, prioritizing high cell counts and best PCE. This selection is enriched for prolific and efficient records. |
| [SolarChemDX scans](public/expanded/solar-notice.json) | 16,608 scan entries with 1,820,374 points. 16,532 distinct numeric sequences. | Published repeat entries stay with their parent records. Preserve reported direction and signed current, converting A/cm² to mA/cm². A best-cell summary need not describe the scan currently on screen. |
| [HZB ND000012](https://doi.org/10.5442/ND000012), [ND000013](https://doi.org/10.5442/ND000013), [ND000015](https://doi.org/10.5442/ND000015) | 18 CSVs, 96 groups, 10,215 scans (10, 9,989 and 216 respectively) plus 200 monitoring and derived series. 72 scans are dark. | Includes repeated exposures and shared weather records. MPPT summaries use outdoor daily peaks with corresponding voltage and current, and indoor hourly medians. Some voltage, current and power units for ND000012 and ND000013 are inferred from scale and consistency with power. Metadata mark those records. Spatial PL image cubes remain at HZB. |
| [Hartono accelerated ageing](public/expanded/life-mppt-notice.json) | 146 v1 and 144 v2 cyclic MPPT traces at five temperatures, 3,309,758 valid readings before plot selection. | H1 and H2 disambiguate local filenames. The plots and curve CSVs use measured samples selected within light segments, retaining segment boundaries and extrema. The model uses full-resolution observations. |
| [Oxford PVData](https://johnosullivan887.github.io/pvdata/) | On review, 1,057 rows, 274 distinct reference URLs, 18 non-empty stability results. | The browser requests the live source CSV, with [the verified author revision](https://github.com/johnosullivan887/pvdata/blob/e67cd3a00fdb45235dd257d93516e04ba7c9717a/data/tandem.csv) as fallback. Both had SHA-256 d152501e2139359b6bb4bedc61e2624c168d931aa0c2738b05e539569d2124c2. The parser checks the layout, preserves duplicate column names by position and keeps control and scan labels. PV IDs describe row order. No copy of this table is distributed with Atlas. |
| [SUSTech](public/expanded/life-t80-notice.json) | Development, renewal and external cohorts contribute 366, 57 and 15 observations from 127 papers. | Keep 26 exact times, 78 intervals, 93 left-censored and 241 right-censored observations. The 8 missing reference DOIs were recovered by paper ID or exact title. Excludes repeated analysis subsets and organic photovoltaic controls. |
| [TESTARE](https://doi.org/10.5281/zenodo.20923161) | 105,147 paired Pmax and irradiance readings for four logger IDs in 11 logger-years. 754 full I–V loops and 99 monitoring series. | The archive spans 22 July 2021 to 8 October 2025. The published study covers a shorter window. Some archive folders contain multiple device IDs. Dates follow the recorded clock, with no assumed UTC offset. Keep zero values. Intermittent power observations differ from continuous tracking. |

Each TESTARE loop preserves the full forward and reverse arrays in acquisition order. For each logger-year Atlas selects the first and last scan and the scans nearest 09:00 and 15:00 on the observed day nearest Wednesday in each ISO week, preferring earlier ties. This is a browsing sample. The time series and power benchmark use the full measurements.

### Interpreting ageing measurements

For a given HZB group, compare the earliest and latest illuminated scans in the same direction. Obtain short-circuit current density and open-circuit voltage by linear interpolation between measurements bracketing each intercept. The sign of short-circuit current determines the generation convention for this calculation only. Compute peak power density from the highest sampled generating power between zero voltage and open circuit. Divide by the product of open-circuit voltage and absolute short-circuit current density to obtain fill factor. Omit comparisons for unusable intercepts and nonphysical power or fill factor. Relative changes can guide investigation. They do not identify a unique microscopic degradation mechanism.

At time t the SUSTech explorer counts each row whose lower bound exceeds t as above the threshold, and each row whose finite upper bound is at most t as having crossed it. Unresolved rows give the width of the displayed range. The range describes the filtered observations. It carries no population-level confidence or extrapolation guarantee.

### Measured EQE and IPCE spectra

[Six files from five CC BY 4.0 deposits](public/expanded/eqe-notice.json) contribute 16 additional spectra with 1,967 wavelength–response pairs. [The data](public/expanded/eqe.json) identify the source file, worksheet or column pair, dataset DOI, reuse license, authors and processing. The nine Cambridge spectra remain in their separate CC BY-NC 4.0 file. Counts refer to spectral series, which may include multiple measurements of a device.

[The importer](scripts/import_eqe.py) verifies file digests and selects published numerical columns without interpolation, smoothing or clipping. It drops 268 trailing rows without a wavelength in the semitransparent-cell file. The paired Shin columns keep their original column IDs because the file does not identify which lab measured each pair. Two Fig. S30 IPCE traces have explicit warnings. The PDA series reaches −364.3% and should be excluded from quantitative analysis. The NDI series reaches −9.519%. Confirm sign and calibration with the depositors before using flagged series. The browser preserves all source signs, including smaller negative readings near the noise floor.

### Ageing and field forecasts

The [cycle 10 model comparison](public/expanded/cycle-models.json.gz) uses the same 290 examples and seven inputs for each estimator. Divide segment 10 median light-period PCE by segment 1 median PCE and multiply by 100. Predict this percentage from temperature, initial PCE, relative segment 2 and 3 retention, two hole-contact indicators and archive version. Hold out one device number and its pixels across both versions and all temperatures in each of eight folds. This tests transfer across the assigned groups. Light duration and temperature vary together. All five models have negative R² at 65 °C.

| Estimator | Principle | MAE (pp) | RMSE (pp) | R² |
| --- | --- | ---: | ---: | ---: |
| [Ridge Regression](https://doi.org/10.1080/00401706.1970.10488634) | Training-fold scaling and an L2 penalty of 1 on the linear coefficients | 4.24 | 6.40 | 0.852 |
| [CatBoost](https://proceedings.neurips.cc/paper/2018/hash/14491b756b3a51daac41c24863285549-Abstract.html) | Sequential corrections with 120 symmetric trees | 4.62 | 7.25 | 0.811 |
| [XGBoost](https://doi.org/10.1145/2939672.2939785) | 100 gradient-boosted trees with depth at most three | 4.83 | 7.72 | 0.786 |
| [Random Forest](https://doi.org/10.1023/A:1010933404324) | Average predictions of 100 trees fitted on bootstrap samples | 4.91 | 7.90 | 0.775 |
| [LightGBM](https://proceedings.neurips.cc/paper/2017/hash/6449f44a102fde848669bdd9eb6b76fa-Abstract.html) | Histogram-based, leaf-wise boosting with 80 trees | 5.34 | 8.39 | 0.747 |
| Persistence | Repeat segment 3 retention | 9.58 | 14.13 | 0.282 |

The browser displays out-of-fold predictions for published examples. Prediction error is predicted minus measured. The conventional residual has the opposite sign. The plots and CSV use all validation pairs. Custom inputs use a separate estimator fitted on all 290 traces and must fall within the observed marginal ranges for that protocol. No outcome is assigned to edited inputs. These ranges do not establish support for every combination. The default model was selected on these folds, so this comparison is internal.

* **One-week outdoor power.** In each logger's time series, take daily medians of peak power between 11:00 inclusive and 14:00 exclusive, requiring at least three scans. A Monday–Sunday week needs four eligible days. Estimate the week's median of daily medians using the median of its three preceding consecutive eligible weekly values. Compare with repeating the last eligible week on the same 288 targets. MAEs are 2.042 and 2.112 mW respectively. The three-week baseline improves two of four logger histories. Variable irradiance, weather and sampling frequency affect power. The benchmark relies on past measurements only and does not estimate T₈₀.

### Survival analysis of SUSTech T₈₀ reports

The [Weibull accelerated failure time estimator](scripts/build_survival.py) uses 438 original perovskite outcomes across 127 publications. The [input records](public/expanded/life-t80.json.gz) retain all reported time bounds in hours. The [model and validation file](public/expanded/survival-model.json) includes fitted parameters, the allowed profiles and per-record losses.

Let the scale be a = exp(xβ) and the common shape be k > 0. The probability of remaining above the threshold after t hours is S(t) = exp(−(t/a)ᵏ). The predicted median is a (ln 2)^(1/k). The objective sums negative log likelihoods with a fixed L2 penalty of 4 on the slopes. The intercept and shape remain unpenalized.

| Observation | Count | Contribution to the likelihood |
| --- | ---: | --- |
| Exact event at t | 26 | Probability density f(t) per hour |
| Interval (L, U] | 78 | S(L) − S(U) |
| Left-censored at U | 93 | 1 − S(U) |
| Right-censored at L | 241 | S(L) |

Only pre-test descriptors enter the fit. Test mode and electrical bias determine the protocol group. Further inputs are atmosphere, encapsulation and temperature. Temperature ranges use their midpoint. A missing temperature has its own indicator. Neither the end of follow-up nor the measured retention enters the predictors. The calculator offers the 96 settings observed in the development sample. The model assumes a common shape and conditionally non-informative censoring. Heterogeneous reporting, materials and protocols limit transfer to new devices.

Five DOI-disjoint folds cover 366 development observations from 101 papers. The conditional model and the intercept-only Weibull baseline give mean losses of 1.647 and 1.656 respectively. The calculator uses the entire development cohort. Independent evaluation covers 57 renewal and 15 external observations from 26 other papers. The conditional model scores 1.871 against 1.847 for the baseline. Lower is better. These exploratory predictions describe groups of tests, with no demonstrated gain over the baseline on new papers.

### Rebuild the additions

Use Python 3.11 or newer and install the project requirements. Download the four [TESTARE ZIP files](https://doi.org/10.5281/zenodo.20923161) into a local directory. The Hartono and SUSTech importers accept local ZIPs as an alternative to downloading. The SolarChemDX source is live and an updated listing may change the sample. Use the verified snapshot when reproducing the published numbers.

```sh
python scripts/import_solar.py --cache ../solar --fetch --per-group 16
python scripts/import_field.py ../hzb --download
python scripts/import_field_testare.py ../testare
python scripts/import_life.py --download
python scripts/import_life_model.py --download
python scripts/import_life_t80.py --download
python scripts/outdoor_baseline.py
python -m pip install -r scripts/requirements-cycle.txt openpyxl==3.1.5 py7zr==1.1.5
python scripts/build_cycle_models.py --download
python scripts/build_survival.py
python scripts/import_eqe.py --input ../eqe --download
python scripts/expanded_manifest.py
npm test
npm run build
```

The importers read data files only. See [the notices](public/notices.txt) for credits, licensing and changes to each dataset.
