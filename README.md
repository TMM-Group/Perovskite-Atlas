# Perovskite Atlas

[Overview](https://tmm-group.github.io/Perovskite-Atlas/) · [Device Explorer](https://tmm-group.github.io/Perovskite-Atlas/#explorer) · [Curves](https://tmm-group.github.io/Perovskite-Atlas/#curves) · [PCE prediction](https://tmm-group.github.io/Perovskite-Atlas/#design) · [Retention prediction](https://tmm-group.github.io/Perovskite-Atlas/#retention) · [Design screening](https://tmm-group.github.io/Perovskite-Atlas/#screening) · [Stability](https://tmm-group.github.io/Perovskite-Atlas/#stability) · [Download and cite](https://tmm-group.github.io/Perovskite-Atlas/#download) · [Snapshot metadata](public/data/manifest.json)

A browser-based explorer for perovskite photovoltaic device records from TMM Group. The static v1.1 snapshot covers **43,315 records, 7,450 distinct publication DOIs and 49 fields**. Its publication years span 2009–2025. Coverage is uneven, especially after 2020. The snapshot date is 30 December 2026.

## Atlas 1.4.2

The **Devices** tab groups Explorer, Materials and Stability. **Curves** holds 2,259 experimental series, identified by their original collections. **Models** displays the training source for each prediction. The device count and the curve count measure different things. A shared publication or material name alone does not link a curve to a device.

## Experimental curves

The [Overview](https://tmm-group.github.io/Perovskite-Atlas/#overview) illustrates regular and inverted device stacks, carrier-selective layers and performance metrics. The diagrams use schematic layer examples informed by [Sharif et al., Fig. 4](https://doi.org/10.1039/D3NA00319A). They do not assign those stacks to other sources. Curve IDs are local to each collection. No counts have been added to the 43,315 device rows.

- [J–V](https://tmm-group.github.io/Perovskite-Atlas/#curves/jv) and [EQE](https://tmm-group.github.io/Perovskite-Atlas/#curves/eqe). D. Kim et al. (2025), [research data for Molecular Dipole Buffer Layer Enabling Compact Interfaces in Perovskite Solar Cells](https://doi.org/10.17863/CAM.120938), Apollo, University of Cambridge. [Article](https://doi.org/10.1021/acsenergylett.5c02004). **[CC BY-NC 4.0](https://creativecommons.org/licenses/by-nc/4.0/), noncommercial use only under this license.** Atlas decoded 3 J–V and 9 EQE worksheet series into [JSON](public/curves/cambridge.json). It retains authors, units, source column references and values, including negative signals. Only 3 EQE columns have an unambiguous legend group. Identical group labels do not establish identical devices. Jsc is the magnitude of the signed density at zero bias. Voc uses linear interpolation across zero current. Maximum power is the largest measured −VJ in the generating quadrant. FF divides that maximum by Voc × |Jsc| and PCE divides by the incident 100 mW/cm². See [fill factor](https://www.pveducation.org/pvcdrom/solar-cell-operation/fill-factor), [efficiency](https://www.pveducation.org/pvcdrom/solar-cell-operation/solar-cell-efficiency) and [quantum efficiency](https://www.pveducation.org/pvcdrom/solar-cell-operation/quantum-efficiency).
- [MPPT](https://tmm-group.github.io/Perovskite-Atlas/#curves/mppt/402). N. T. P. Hartono, H. Köbler, P. Graniero, M. Khenkin, R. Schlatmann, C. Ulbrich and A. Abate (2023), [Perovskite Solar Cells Ageing Dataset v1.0](https://doi.org/10.5281/zenodo.8185883), Zenodo, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). [Study](https://doi.org/10.1038/s41467-023-40585-3). Atlas preserves all 2,245 published series of 900 PCE readings in 45 gzip JSON files. The authors cleaned the data, resampled and interpolated gaps. Sample i is i/6 hours from the first retained reading, 0 ≤ i < 900. The nominal 150-hour window spans 149 h 50 min between the first and last retained readings. No calendar timestamps are published in the interface. For trace n, load the zero-padded block floor(n/50) and select array n mod 50. The [index](public/curves/age/index.json) includes summary data checked against the authors’ [PvkSOM](https://github.com/noortitan/PvkSOM/tree/0fa4045fdeda2fc8d012aa0d40291ac182ded0f8) CSV. Keep its [BSD-2-Clause notice](public/curves/age/NOTICE.txt). The defined peak for final loss is the mean of the three highest readings.
- MPPT **first crossings** use the first reading for normalization. Fields m80 and m95 are elapsed minutes to the first sample at or below 80% or 95%. Null means the threshold was never reached in the observed window. 1,303 traces crossed 80%, including 166 that ended above it. These are descriptive thresholds on processed data. They cannot establish irreversible failure, a particular mechanism or source-reported T80. Experimental conditions vary.
- [Degradation](https://tmm-group.github.io/Perovskite-Atlas/#curves/lifetime). Atlas selected two explicitly device-linked PERLA series of daily checkpoints in air from [one paper](https://doi.org/10.1021/acsaem.9b01928). PCE, Voc, Jsc and FF are shown relative to day 1. Daily readings are distinct from continuous tracking. Consult the original measurements for mechanism studies.

Credit the relevant source and authors, retain license links and state changes when redistributing data or graphs. The MIT software license does not apply to third-party data. No Cambridge data enter either model or the main device exports.

## Comparing models

The [PCE](https://tmm-group.github.io/Perovskite-Atlas/#design) and [retention](https://tmm-group.github.io/Perovskite-Atlas/#retention) pages each offer five choices. Use the **ML model** dropdown beside the prediction heading to switch models. At the bottom of each prediction, screening and MPPT page, the model guide explains the selected method, its validation and its limits. **Copy references** includes the active model, relevant papers and training dataset. The expandable methods section includes training code and validation files. The same choice follows you into design screening or the MPPT forecast. A fresh visit selects the lowest five-fold mean absolute error (MAE). Changing models preserves the current inputs. The download buttons export the selected model name with the result or validation plot. Inference runs locally in the browser. The page needs neither a model API nor a GPU.

### Device efficiency

| Model | MAE (pp) | RMSE (pp) | R² |
| --- | ---: | ---: | ---: |
| Tree ensemble | 2.962 | 3.96 | 0.412 |
| CatBoost | 2.982 | 3.96 | 0.410 |
| LightGBM | 2.983 | 4.00 | 0.399 |
| Ridge + process | 3.146 | 4.09 | 0.372 |
| Ridge, stack only | 3.488 | 4.44 | 0.258 |

[Model catalog](public/curves/pce-index.json) · [Input definitions and device examples](public/curves/pce-inputs.json) · [Training script](scripts/build_pce_models.py)

Choose an architecture, absorber, electron transport layer and hole transport layer. **Edit** opens the 14 additional inputs for the process models. These include area, band gap, absorber thickness, final annealing temperature and time, substrate, contact, deposition, solvent, atmosphere, quenching medium and additives in three layers. For the 665 stacks reported in at least two papers, the example settings come from a single real PDP device chosen for field coverage and common values, without using PCE. Each example links to its paper. Blank fields indicate missing or unsupported values. The browser offers common process labels only. Custom values persist across changes in the stack until reset.

The models use the same 34,011 eligible rigid, opaque single cells from 6,153 papers in the PDP v1.0.1 archive, measured under AM 1.5 at 100 mW/cm². Input fields were joined by PDP record ID. Each DOI belongs to just one of five folds. Per-fold encoding uses training records only. The enhanced models use indicators of common labels and fragments of material names, along with numerical variables. Numeric blanks use a missing code and unrepresented categories have no active category indicator. The original ridge model uses the four stack fields and pair interactions. The ensemble averages the predictions of CatBoost and LightGBM equally. None of the predictors uses paper identity, publication year or measured current, voltage or fill factor. The gain over the original model includes the contribution of additional inputs.

The [screening table](https://tmm-group.github.io/Perovskite-Atlas/#screening) averages held-out estimates for the actual devices within each paper, then gives papers equal weight. Measured PCE is the median of paper medians. **Use design** transfers a stack into a full-cohort predictor. A single example or edited process can produce a different estimate. The measured median covers all process settings for that stack. An unseen stack needs five or more records per material and two previously observed material pairs in the same architecture. Nonphysical live PCE estimates are withheld. Parity plots preserve all held-out predictions.

### Retention after a nominal 150 hours

| Model | MAE (pp) | RMSE (pp) | R² |
| --- | ---: | ---: | ---: |
| TabDPT distillation | 10.63 | 18.71 | 0.908 |
| TabICL distillation | 10.66 | 18.71 | 0.908 |
| CatBoost | 10.71 | 18.18 | 0.914 |
| LightGBM | 10.73 | 18.73 | 0.908 |
| Original histogram gradient boosting | 10.95 | 19.06 | 0.905 |

[Model catalog and teacher scores](public/curves/ret-index.json) · [Example CSV](public/curves/early-mppt-402.csv) · [Training script](scripts/build_retention_models.py)

Import a CSV with a pce_percent column and optional elapsed_h. Supply at least 144 ten-minute readings in percent. Only the first 144 are used. The target is the 900th reading relative to the mean of the first six readings. A first-hour average below 1% is excluded. Five consecutive blocks of trace IDs were held out in turn across 2,209 eligible MPPT traces. Carrying the last early reading forward gives an MAE of 18.15 pp. Built-in samples use held-out predictions. Uploaded files use the full-cohort fit, so reimporting the example can give a different value.

The two pretrained teachers ran offline using 14 early features and a single estimator each. Their direct MAEs were 11.49 pp for [TabDPT v1.3](https://huggingface.co/Layer6/TabDPT) and 11.80 pp for [TabICLv2](https://huggingface.co/jingang/TabICL). Each distilled model uses 80 histogram-boosted trees with 65 early features. Targets mix 70% cross-fitted teacher predictions and 30% measured outcomes. For each outer validation split, teacher training also excludes the inner block receiving predictions. An otherwise matched student trained exclusively on measurements gave 10.85 pp. The website serves only student parameters for these options. Pretrained checkpoints and teacher inputs stay off the site.

### Limits

The plots put measured values on the horizontal axis and predictions on the vertical axis. The diagonal indicates agreement. MAE and RMSE use percentage points (pp). Every validation observation contributes to the metrics, including retention ratios outside the initial plot range. Large gains strongly affect R². These are internal results on the same folds used to compare models. Small differences may change on new experiments. Shared experimental batches and interpolation of the original traces can introduce dependence. The models support screening and short-term forecasting only. They cannot establish causality, validate new materials or predict long-term T80.

## Explore

- Search by formula, device ID, DOI, author, journal or transport material. A complete DOI groups devices from the same article.
- Filter by source, architecture, efficiency, year, bandgap, device flags and test conditions. Select the AM 1.5 and 100 mW/cm² filter for a narrower illumination comparison.
- Plot PCE against Voc, Jsc, year, bandgap, T80 or T95. Select a point to inspect the record, including overlapping points. The initial view may focus on the dense region. The displayed outside count switches to the full range. Only paired values are plotted. Expand the chart to export PNG.
- Compare up to four devices across result pages. Download all 49 fields in CSV or JSON for a selection, or take the full Parquet snapshot. The Materials directory groups exact displayed labels. Median summaries drop missing values per metric and show valid sample counts.
- Open Overview for record counts and medians by year. These summarize this snapshot and should not be interpreted as publication volume or certified efficiency records.

## Stability and lifetime

[Stability](https://tmm-group.github.io/Perovskite-Atlas/#stability) opens on the **1,834** PDP records with a measured flag and a reported T80, covering 963 publication DOIs. There are 7,425 records marked as tested, 7,390 with total exposure and 223 with T95. These sets overlap. Six supplementary records are marked as tested without a usable duration or threshold. Use the protocol, light, load and atmosphere filters for comparable subsets. In particular, 1,277 of the T80 entries represent dark storage. The exposure duration alone cannot establish a lifetime or censoring status.

- T80 and T95 are times to 80% and 95% of the initial efficiency, respectively. The table keeps post-burn-in Ts80 and extrapolated Te80 as separate optional columns. See the [stability reporting consensus](https://doi.org/10.1038/s41560-019-0529-5).
- Two measured T80 values are zero and 15 exceed the recorded exposure time. They retain their reported value and an explanatory flag. Excluding these leaves 1,817 rows. PDP-42461 has a T80 but its measured flag is false. Its conflicting fields are preserved for audit in the full export and excluded from the measured views. Select `stability == True` when analyzing these fields in the device file.
- The [PERLA study checkpoints](public/data/perla-stability.csv) file includes 208 checkpoints from 107 tests in 23 papers, including two organic control checkpoints. These rows are separate from the device table. All nine explicit T80 values pertain to families, four are approximate. Paper-scoped source IDs and link_status identify the subject. Use (doi, test_id, checkpoint_id) as the unique key. A time can indicate an interval, endpoint, or threshold. Consult time_kind, retention_reference, retention_kind and all qualifiers before comparing values. The gt, lt and approx qualifiers mean greater than, less than and approximate. Empty cells indicate unavailable or unnormalized values. No traces have been interpolated.

## Data sources and credit

| Source | Contribution | Provenance and terms |
| --- | ---: | --- |
| [Perovskite Database Project](https://www.perovskitedatabase.com/how-to-cite/) | 42,443 | T. J. Jacobsson et al., [Nature Energy 7, 107–115 (2022)](https://doi.org/10.1038/s41560-021-00941-3), [archive v1.0.1](https://doi.org/10.5281/zenodo.5837035), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) |
| [NOMAD supplementary PDP entries](https://nomad-lab.eu/prod/v1/gui/search/perovskite-solar-cells-database) | 676 | 660 entries in upload 2hXmBxK1QdmA13yJCYLxmg and 16 later IDs in upload FT8UX98FS5KtDbNBw-dU3A. All licenses checked individually for CC BY 4.0. |
| [PERLA Extract public-v2-2026-10-23](https://github.com/lamalab-org/perla-extract/tree/f4302f916cd66ea8bfdba3427bcab340ff4696f6/data/study_extraction/ground_truth/v2) | 196 additional, 60 linked | S. Shabih et al., [An autonomous living database for perovskite photovoltaics](https://doi.org/10.48550/arXiv.2601.17807), perla-extract authors. Structured facts from model-assisted, expert-reviewed development references. See the [repository notice](public/notices.txt) and individual paper DOIs. |

Please cite the source archive, relevant publications and this derivative. The Atlas software uses the [MIT license](LICENSE). Original data terms and credits remain separate. No paper PDFs, figures, evidence excerpts or private reviews are distributed. DOI metadata for the PERLA subset was obtained from Crossref.

**Scope.** The public NOMAD query for the named PERLA Seed and PERLA Bot uploads returned no records at preparation time. This release uses the verifiable PERLA Extract reference subset. It is neither a mirror of the entire PERLA feed nor a held-out benchmark. The PDP data combine an independently versioned archive with supplementary records, so counts may differ from current NOMAD queries. No automatic refresh runs in v1.

## Record selection and transformations

PDP IDs are preserved with a PDP- prefix. Numeric values, units, formula display, DOI case and nulls are normalized. Scalar bandgaps from 0.01 to 10 eV are used. Multiple gap values and unusable fields remain null. The database contains estimates based on composition as well as measurements. Unavailable fields in a source are not imputed. FF outside the PDP fraction interval [0,1] is omitted. Nominal light intensity alone does not establish a spectrum.

The 30-paper PERLA release has 340 individual device entries. Four had no assigned family, six were standalone silicon or organic controls, and 74 further entries lacked eligible numeric photovoltaic metrics. The pipeline selects a single reported observation per eligible device. Preference goes to observations with PCE, then J–V scans, reverse direction and more available metrics, using source order to break ties. Cohort averages and unrelated traces are excluded. Explicit mV and fractional FF values are converted. Several chemically descriptive labels and incomplete stoichiometries remain as supplied.

A PERLA candidate is linked to a PDP device when its normalized DOI, PCE, Voc, Jsc and FF match a unique PDP record within 0.000001, its reported architecture is compatible, and the record has not already been linked. The PDP record is kept and its linked field preserves the second identifier. For compatibility with previous releases, the link rule treats unspecified polarity and other designs as compatible. The display and downloads distinguish the two categories. This heuristic can miss near-duplicates or conflate distinct devices with identical values. Reported record count is not a guarantee of unique physical samples.

## Fields and access

- id, source, dataset, source_id, sample, linked, license identify record origin, sample or observation and matched PERLA IDs. The source field uses PDP and PERLA. The dataset field distinguishes the two PDP inputs. Linked matches stay in PDP.
- composition, short, architecture, design, etl, htl, stack, additives, flexible, semitransparent, lead_free and module describe the absorber and stack. Unspecified identifies 406 entries without a reported architecture. Other comprises 33 back contacted, 7 front contacted, 5 Schottky, 3 tandem, 1 pn heterojunction and 2 labeled other.
- composition_raw retains the original absorber label when available. composition_note identifies nominal compositions, shorthand and missing ratios. For 31 records in an ABX3 series we normalized the reported MA/FA and Br/I solution ratios to site fractions, without claiming measured film stoichiometry. Another formula follows explicit ion coefficients with FPEAI kept separate. Of the remaining 47 missing labels, 44 were placeholder-only PDP strings and 3 lacked a device-specific absorber in PERLA. Thirty partial strings omit missing ion placeholders and are flagged. Full stoichiometry cannot be inferred from species lists. An individual mixed halide subscript need not be 3.
- stability is the source's test flag. t80, t95, ts80, te80 and duration use hours. t80_note records potential inconsistencies. protocol, light, bias, atmosphere, temperature (°C, single value or range with ? for unknown bounds) and humidity (relative humidity in percent) describe stability tests independently of JV conditions.
- pce and ff are percentages. voc uses V, jsc uses mA/cm², gap uses eV, area uses cm², intensity uses mW/cm², and t80 uses hours. Also provided are gap_basis, scan, certified and spectra. T80 covers a subset and does not normalize stability protocols.
- year, doi, author and journal identify publications when available. Records without DOIs are excluded from distinct DOI counts.

The static data endpoint requires no API key. Use the Parquet file for typed values. JSON uses the same field names. CSV adds unit suffixes and neutralizes possible spreadsheet formulas in strings.

```python
import pandas as pd
url = "https://tmm-group.github.io/Perovskite-Atlas/data/atlas-v1.parquet"
devices = pd.read_parquet(url)
sample = devices.query('architecture == "p-i-n" and pce >= 20')
print(sample[["id", "composition", "pce", "doi"]].head())
```

## Development

Use Node 24 and npm. The browser reads Snappy-compressed Parquet with hyparquet and verifies the snapshot checksum on HTTPS. React, TypeScript, ECharts, Inter and the dataset are served from the same origin. No remote database calls are needed for an interactive session.

```sh
npm ci
npm test
npm run dev
npm run build
```

For the curve collections and optional model refresh, run the following from the repository root. The source archive branch contains the attributed, checksum-verified Zenodo v1.0 file. The importer reads only numeric buffers and never executes pickle instructions. Replace --archive-mirror with --download to fetch directly from Zenodo.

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

For a model refresh, first populate the private input cache using the source commands below. The PCE build uses the pinned historical data from that cache. Existing exports are sufficient to build the frontend without any training.

To reproduce the two retention teachers, obtain [TabICLv2 regression](https://huggingface.co/jingang/TabICL/tree/main) (tabicl-regressor-v2-20260212.ckpt, BSD-3-Clause) and [TabDPT](https://huggingface.co/Layer6/TabDPT/tree/main) (tabdpt1_3.safetensors, Apache-2.0). Keep checkpoints and intermediate arrays outside the project. Teacher scripts verify file checksums. CPU tests used PyTorch 2.8.0, tabicl 2.2.1 and tabdpt 1.3.2 in a separate local environment with the project dependencies.

```sh
python scripts/build_tabicl_teacher.py --checkpoint ../tabicl.ckpt --out ../tabicl.npz
python scripts/build_tabdpt_teacher.py --checkpoint ../tabdpt1_3.safetensors --out ../tabdpt.npz
python scripts/compare_students.py ../tabicl.npz ../tabdpt.npz
python scripts/build_retention_models.py --teacher ../tabicl.npz --tabdpt ../tabdpt.npz
npm test
npm run build
```

The production build is in docs/. GitHub Pages publishes main, folder /docs. Commit rebuilt output and source together. To reproduce the selected fields from upstream, use Python 3.12 in an isolated environment and run the following from this repository. The download cache must remain outside the published directory and must never be committed.

```sh
python -m pip install -r requirements.txt
python scripts/fetch_sources.py ../atlas-cache
python scripts/build_data.py ../atlas-cache
python scripts/fetch_sources.py --check-perla
npm test
npm run build
```

The fetcher verifies pinned archive hashes and supplemental identifier rosters. NOMAD and Crossref metadata may change independently. Use the committed version and its SHA-256 for exact reproducibility. Review any change to counts, units, licensing or field coverage before publishing a revised snapshot.
