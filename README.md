<h1 align="center"><a href="https://tmm-group.github.io/Perovskite-Atlas/"><img src="public/crystal.svg" width="46" height="46" alt="Perovskite Atlas crystal logo" align="absmiddle"></a> Perovskite Atlas</h1>

<p align="center"><strong>Experimental data and prediction tools for perovskite solar cells</strong></p>

[![Overview, Devices, Curves, Models, and Sources and Credits — a guide to Perovskite Atlas](assets/platform-map.svg)](https://tmm-group.github.io/Perovskite-Atlas/)

<p align="center">
  <a href="https://tmm-group.github.io/Perovskite-Atlas/"><strong>Open Atlas ↗</strong></a> ·
  <a href="https://tmm-group.github.io/Perovskite-Atlas/#explorer">Devices</a> ·
  <a href="https://tmm-group.github.io/Perovskite-Atlas/#curves">Curves</a> ·
  <a href="https://tmm-group.github.io/Perovskite-Atlas/#design">Models</a> ·
  <a href="https://tmm-group.github.io/Perovskite-Atlas/#sources">Sources &amp; Credits</a>
</p>

Perovskite Atlas is an open-source website for exploring perovskite solar cell data. Compare published devices side by side, read photovoltaic parameters directly from experimental curves and test design choices with machine learning. Predictions run in your browser, so your uploaded measurements stay on your device.

**v1.7.0 · TMM Group**　|　**43,315 literature records**　|　**8,195 lab records**　|　**30,441 experimental series**

## Explore the collections

| Collection | What you can inspect |
| --- | --- |
| [EQE and IPCE](https://tmm-group.github.io/Perovskite-Atlas/#curves/eqe) | Browse 25 measured spectra. Select a source and a sample to see the wavelength grid, quality notes, file coordinates and reuse terms. |
| [SolarChemDX](https://tmm-group.github.io/Perovskite-Atlas/#solar) | Recipes and performance summaries for 8,195 public records from 11 groups, including films and modules. [Browse 16,608 J–V scans](https://tmm-group.github.io/Perovskite-Atlas/#curves/solar) from 358 selected records. |
| [HZB](https://tmm-group.github.io/Perovskite-Atlas/#curves/field) | Explore 10,215 [ageing and reference scans](https://tmm-group.github.io/Perovskite-Atlas/#curves/hzb-jv), along with indoor and outdoor power, irradiance and temperature histories. |
| [Hartono accelerated ageing](https://tmm-group.github.io/Perovskite-Atlas/#curves/accelerated) | Inspect 290 cyclic MPPT traces at 25–65 °C. [Estimate cycle 10 retention](https://tmm-group.github.io/Perovskite-Atlas/#ageing) from three early light segments. |
| [Oxford PVData](https://tmm-group.github.io/Perovskite-Atlas/#tandems) | Rotate a 3D perovskite/silicon diagram, switch between stacked and exploded views and export SVG. The layer labels come directly from the authors’ CSV. The reviewed version contained 1,057 rows from 274 reference URLs, with 18 stability results. |
| [SUSTech](https://tmm-group.github.io/Perovskite-Atlas/#endpoints) | Inspect 438 T₈₀ observations from 127 papers. Filter by test protocol or observation type, then [estimate T₈₀ survival](https://tmm-group.github.io/Perovskite-Atlas/#survival) for an observed test profile. |
| [TESTARE](https://tmm-group.github.io/Perovskite-Atlas/#curves/outdoor) | Browse power and irradiance from 105,147 intermittent outdoor measurements, 754 selected I–V loops and [one-week power forecasts](https://tmm-group.github.io/Perovskite-Atlas/#ageing/outdoor) for four logger IDs. |

Atlas counts records and scans separately. The 30,441 series include 26,826 J–V entries, 25 EQE/IPCE spectra, 2,535 MPPT traces and 1,055 other series, including module I–V loops and derived trends. Repeated tests on a sample remain linked to their source. A count of series does not imply the same number of independent devices.

## Website features

| Feature | What you can do |
| --- | --- |
| [Interactive device guide](https://tmm-group.github.io/Perovskite-Atlas/#overview) | Compare regular (n-i-p) and inverted (p-i-n) stacks. See where the absorber and transport layers sit and how to read a solar cell’s performance metrics. |
| [Device search](https://tmm-group.github.io/Perovskite-Atlas/#explorer) and [materials](https://tmm-group.github.io/Perovskite-Atlas/#materials) | Search by composition, DOI or device ID. Filter by architecture and illumination, compare up to four devices and explore how efficiency, voltage and bandgap vary across materials. |
| [Stability analysis](https://tmm-group.github.io/Perovskite-Atlas/#stability) | Check the protocol, illumination, load and atmosphere before comparing T₈₀ or T₉₅. Of 1,834 measured records with a reported T₈₀, 1,277 describe dark storage. |
| Experimental curves | Locate the maximum power point on a [J–V scan](https://tmm-group.github.io/Perovskite-Atlas/#curves/jv), inspect an [EQE spectrum](https://tmm-group.github.io/Perovskite-Atlas/#curves/eqe), or follow changes over time in [MPPT traces](https://tmm-group.github.io/Perovskite-Atlas/#curves/mppt/402) and [daily measurements](https://tmm-group.github.io/Perovskite-Atlas/#curves/lifetime). Export data as CSV and plots as SVG. |
| [Device PCE](https://tmm-group.github.io/Perovskite-Atlas/#design) and [design screening](https://tmm-group.github.io/Perovskite-Atlas/#screening) | Estimate power conversion efficiency (PCE) from the layer stack and fabrication settings. Rank 665 published stacks by estimated PCE, measured PCE or the number of supporting papers. |
| [150 h retention](https://tmm-group.github.io/Perovskite-Atlas/#retention) | Use the first 24 hours of maximum power point tracking (MPPT) to estimate how much of the first hour’s mean PCE remains at 150 hours. Try a published trace or load a CSV. This forecast does not determine long-term T₈₀. |
| [Sources & Credits](https://tmm-group.github.io/Perovskite-Atlas/#sources) | Search 12 collections by source, material, author or DOI. Export BibTeX, copy a citation or acknowledgment, and download device selections, curves and model files. The footer on every page links to [data sources and licenses](https://tmm-group.github.io/Perovskite-Atlas/#sources) and the [Atlas acknowledgement](https://tmm-group.github.io/Perovskite-Atlas/#sources/cite). |

Each **Models** tab has an **Experimental data** link. **Device PCE** opens the [34,011 measured devices from 6,153 papers](https://tmm-group.github.io/Perovskite-Atlas/#explorer/pce). **Design screening** opens the [records supporting 665 stacks](https://tmm-group.github.io/Perovskite-Atlas/#explorer/screening). **150 h retention** follows the selected [MPPT trace](https://tmm-group.github.io/Perovskite-Atlas/#curves/mppt/402). Of 2,245 traces, 2,209 met the 1% minimum for first-hour mean PCE. All traces remain available in Curves.

**Ageing & field** and **T₈₀ survival** link to the [temperature cycles](https://tmm-group.github.io/Perovskite-Atlas/#curves/accelerated), [outdoor records](https://tmm-group.github.io/Perovskite-Atlas/#curves/outdoor) or [T₈₀ evidence](https://tmm-group.github.io/Perovskite-Atlas/#endpoints).

### Comparing predictions

Use **ML Model** to change algorithms while keeping the inputs fixed. The star marks the lowest validation MAE. The model guide explains each algorithm, its inputs and its references. The PCE models use the Perovskite Database Project archive. The 150 h retention models use the 2023 ageing dataset.

- **[Cycle 10 retention](https://tmm-group.github.io/Perovskite-Atlas/#ageing)** compares Ridge Regression, CatBoost, XGBoost, Random Forest and LightGBM on the same 290 traces in eight device groups. Ridge has the lowest MAE at 4.24 percentage points. Repeating cycle 3 gives 9.58. At 65 °C all five models have negative R².
- **[Validation](https://tmm-group.github.io/Perovskite-Atlas/#ageing/H1-25C-D2-P1)** shows a held-out prediction alongside its measurement and signed error. Select a point on either the parity or residual plot to load its inputs. Custom values use a full fit and have no measured result. Open [Curves](https://tmm-group.github.io/Perovskite-Atlas/#curves/accelerated) for the underlying measurements.
- **[T₈₀ survival](https://tmm-group.github.io/Perovskite-Atlas/#survival)** estimates a median crossing time and the probability of remaining above 80% efficiency. A Weibull accelerated failure time model uses exact and censored reports. On 72 observations from 26 independent papers the simpler baseline had lower loss. Treat the estimates as exploratory comparisons of test conditions.
- **[Outdoor power](https://tmm-group.github.io/Perovskite-Atlas/#ageing/outdoor)** uses the median of three preceding weeks as a statistical baseline. Weather and irradiance affect power.

[Sources & Credits](https://tmm-group.github.io/Perovskite-Atlas/#sources/collections) provides individual source archives, model files, checksums, references and licenses. PVData is read from the authors’ CSV.

## Data sources and acknowledgements

[Sources & Credits](https://tmm-group.github.io/Perovskite-Atlas/#sources) indexes 7,586 distinct DOIs across data deposits, related articles and original studies. DOIs shared across collections count once. The BibTeX export includes the platform, SolarChemDX and the full DOI index. Some papers have partial metadata. Resolve the DOI for full bibliographic details. Run `python scripts/build_source_index.py` after updating the packaged collections.

We thank the researchers who published the measurements and the teams who curated and shared the following collections.

| Source | Contribution to Atlas | Credit and terms |
| --- | --- | --- |
| Perovskite Database Project (PDP) | 42,443 archived records and 676 supplementary records from [NOMAD](https://nomad-lab.eu/prod/v1/gui/search/perovskite-solar-cells-database) | [T. J. Jacobsson et al.](https://doi.org/10.1038/s41560-021-00941-3) · [Archive v1.0.1](https://doi.org/10.5281/zenodo.5837035) · [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) |
| PERLA Extract | 196 additional device records, 60 matches retained under PDP, 208 separate stability checkpoints and two daily series | [S. Shabih et al.](https://doi.org/10.48550/arXiv.2601.17807) · [PERLA reference subset](https://github.com/lamalab-org/perla-extract/tree/f4302f916cd66ea8bfdba3427bcab340ff4696f6/data/study_extraction/ground_truth/v2) · [Source notices](public/notices.txt) |
| University of Cambridge, Apollo | 3 J–V scans and 9 EQE spectra | [D. Kim et al.](https://doi.org/10.1021/acsenergylett.5c02004) · [Dataset](https://doi.org/10.17863/CAM.120938) · [CC BY-NC 4.0](https://creativecommons.org/licenses/by-nc/4.0/), **noncommercial use only** |
| University of Bath | 5 EQE spectra | [Pering et al.](https://doi.org/10.15125/BATH-00432) · [Poli et al.](https://doi.org/10.15125/BATH-00530) · [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) |
| Zenodo · EQE and IPCE | 11 spectra from three deposits, including two flagged series | [Matteocci](https://doi.org/10.5281/zenodo.10932475) · [Shin et al.](https://doi.org/10.5281/zenodo.21960974) · [Armadorou et al.](https://doi.org/10.5281/zenodo.14834415) · [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) |
| Perovskite Solar Cells Ageing Dataset | 2,245 MPPT ageing traces | [N. T. P. Hartono et al.](https://doi.org/10.1038/s41467-023-40585-3) · [Zenodo v1.0](https://doi.org/10.5281/zenodo.8185883) · [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) · [Companion notice](public/curves/age/NOTICE.txt) |
| KRICT SolarChemDX and contributing groups | Public recipes, best-cell metrics, selected J–V measurements | [Explore](https://solar.chemdx.org/explore) · [Group credits and processing](public/expanded/solar-notice.json) · [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) |
| Helmholtz-Zentrum Berlin | Indoor ageing and outdoor monitoring | [Farias-Basulto et al.](https://doi.org/10.5442/ND000012) · [Chakar et al.](https://doi.org/10.5442/ND000013) · [Erdil et al.](https://doi.org/10.5442/ND000015) · [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) |
| Hartono et al. | Temperature-dependent cycling and MPPT | [v1](https://doi.org/10.5281/zenodo.10902908) · [v2](https://doi.org/10.5281/zenodo.21242242) · [Credit and processing](public/expanded/life-mppt-notice.json) · [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) |
| University of Oxford, PVData | Live tandem table for research | [O’Sullivan et al.](https://doi.org/10.1038/s42254-026-00938-5) · [Source terms and CSV](https://johnosullivan887.github.io/pvdata/) |
| SUSTech | T₈₀ reports, bounds and censoring | [Peng and Kyaw, v2.1.0](https://doi.org/10.5281/zenodo.22158454) · [Processing](public/expanded/life-t80-notice.json) · [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) |
| TESTARE | Outdoor power and irradiance, selected loops | [Paraskeva et al.](https://doi.org/10.5281/zenodo.20923161) · [Study](https://doi.org/10.1021/acsenergylett.4c01943) · [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) |

The [collection manifest](public/expanded/manifest.json) lists the additional source files and checksums. The [device snapshot](public/data/manifest.json) is dated **30 December 2026**. Publication coverage spans 2009–2025 and is uneven, especially after 2020. Atlas counts device records and experimental series separately. A shared publication or material name alone cannot establish that a curve belongs to a particular device.

Please cite the relevant dataset, original papers and Atlas. Retain source notices and license links, and describe any changes when sharing data or figures. The [MIT license](LICENSE) covers the Atlas software. Each dataset retains its original terms.

For questions, data corrections or feedback about Perovskite Atlas, contact Gang Tang at [gtang@bit.edu.cn](mailto:gtang@bit.edu.cn) or visit the [TMM Group website](https://tmm-group.github.io/).

[Model benchmarks](METHODS.md#comparing-models) · [Sources and processing](METHODS.md#data-sources-and-credit) · [Field definitions and Python access](METHODS.md#fields-and-access) · [Build and reproduce](METHODS.md#development)
