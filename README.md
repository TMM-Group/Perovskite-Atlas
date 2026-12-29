# Perovskite Atlas

[Open the device explorer](https://tmm-group.github.io/Perovskite-Atlas/) · [Stability](https://tmm-group.github.io/Perovskite-Atlas/#stability) · [Download and cite](https://tmm-group.github.io/Perovskite-Atlas/#download) · [Snapshot metadata](public/data/manifest.json)

A browser-based explorer for perovskite photovoltaic device records from TMM Group. The static v1.1 snapshot covers **43,315 records, 7,450 distinct publication DOIs and 49 fields**. Its publication years span 2009–2025. Coverage is uneven, especially after 2020. The snapshot date is 30 December 2026.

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
