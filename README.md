# Perovskite Atlas

[**Open Perovskite Atlas**](https://tmm-group.github.io/Perovskite-Atlas/) · TMM Group · v1.4.5

Perovskite Atlas is an open-source website for exploring perovskite solar cell data. Compare published devices side by side, read photovoltaic parameters directly from experimental curves and test design choices with machine learning. Predictions run in your browser, so your uploaded measurements stay on your device.

**43,315 device records** · **7,450 distinct publication DOIs** · **2,259 experimental series**

## Website features

| Feature | What you can do |
| --- | --- |
| [Interactive device guide](https://tmm-group.github.io/Perovskite-Atlas/#overview) | Compare regular (n-i-p) and inverted (p-i-n) stacks. See where the absorber and transport layers sit and how to read a solar cell’s performance metrics. |
| [Device search](https://tmm-group.github.io/Perovskite-Atlas/#explorer) and [materials](https://tmm-group.github.io/Perovskite-Atlas/#materials) | Search by composition, DOI or device ID. Filter by architecture and illumination, compare up to four devices and explore how efficiency, voltage and bandgap vary across materials. |
| [Stability analysis](https://tmm-group.github.io/Perovskite-Atlas/#stability) | Check the protocol, illumination, load and atmosphere before comparing T₈₀ or T₉₅. Of 1,834 measured records with a reported T₈₀, 1,277 describe dark storage. |
| Experimental curves | Locate the maximum power point on a [J–V scan](https://tmm-group.github.io/Perovskite-Atlas/#curves/jv), inspect an [EQE spectrum](https://tmm-group.github.io/Perovskite-Atlas/#curves/eqe), or follow changes over time in [MPPT traces](https://tmm-group.github.io/Perovskite-Atlas/#curves/mppt/402) and [daily measurements](https://tmm-group.github.io/Perovskite-Atlas/#curves/lifetime). Export data as CSV and plots as SVG. |
| [Efficiency prediction](https://tmm-group.github.io/Perovskite-Atlas/#design) and [design screening](https://tmm-group.github.io/Perovskite-Atlas/#screening) | Estimate power conversion efficiency (PCE) from the layer stack and fabrication settings. Rank 665 published stacks by estimated PCE, measured PCE or the number of supporting papers. |
| [Retention prediction](https://tmm-group.github.io/Perovskite-Atlas/#retention) | Use the first 24 hours of maximum power point tracking (MPPT) to estimate how much of the first hour’s mean PCE remains at 150 hours. Try a published trace or load a CSV. This forecast does not determine long-term T₈₀. |
| [Download & Cite](https://tmm-group.github.io/Perovskite-Atlas/#download) | Save filtered device records as CSV or JSON, use the full Parquet table in Python, or download experimental curves by collection. The footer on every page links to [data sources and licenses](https://tmm-group.github.io/Perovskite-Atlas/#download/sources) and the [Atlas acknowledgement](https://tmm-group.github.io/Perovskite-Atlas/#download/cite). |

**Comparing predictions.** Open **ML model** to compare five models per task by mean absolute error (MAE) and R². The star marks the lowest five-fold MAE. A check mark shows your selection. Switch models without re-entering inputs, inspect measured versus predicted values and open **View model guide & references** to review limitations or copy citations.

The PCE models use the Perovskite Database Project archive. The retention models use the ageing dataset from Hartono et al. Both tools help prioritize experiments.

## Data sources and acknowledgements

We thank the researchers who published the measurements and the teams who curated and shared the following collections.

| Source | Contribution to Atlas | Credit and terms |
| --- | --- | --- |
| Perovskite Database Project (PDP) | 42,443 archived records and 676 supplementary records from [NOMAD](https://nomad-lab.eu/prod/v1/gui/search/perovskite-solar-cells-database) | [T. J. Jacobsson et al.](https://doi.org/10.1038/s41560-021-00941-3) · [Archive v1.0.1](https://doi.org/10.5281/zenodo.5837035) · [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) |
| PERLA Extract | 196 additional device records, 60 matches retained under PDP, 208 separate stability checkpoints and two daily series | [S. Shabih et al.](https://doi.org/10.48550/arXiv.2601.17807) · [PERLA reference subset](https://github.com/lamalab-org/perla-extract/tree/f4302f916cd66ea8bfdba3427bcab340ff4696f6/data/study_extraction/ground_truth/v2) · [Source notices](public/notices.txt) |
| University of Cambridge, Apollo | 3 J–V scans and 9 EQE spectra | [D. Kim et al.](https://doi.org/10.1021/acsenergylett.5c02004) · [Dataset](https://doi.org/10.17863/CAM.120938) · [CC BY-NC 4.0](https://creativecommons.org/licenses/by-nc/4.0/), **noncommercial use only** |
| Perovskite Solar Cells Ageing Dataset | 2,245 MPPT ageing traces | [N. T. P. Hartono et al.](https://doi.org/10.1038/s41467-023-40585-3) · [Zenodo v1.0](https://doi.org/10.5281/zenodo.8185883) · [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) · [Companion notice](public/curves/age/NOTICE.txt) |

The [device snapshot](public/data/manifest.json) is dated **30 December 2026**. Publication coverage spans 2009–2025 and is uneven, especially after 2020. Atlas counts device records and experimental series separately. A shared publication or material name alone cannot establish that a curve belongs to a particular device.

Please cite the relevant dataset, original papers and Atlas. Retain source notices and license links, and describe any changes when sharing data or figures. The [MIT license](LICENSE) covers the Atlas software. Each dataset retains its original terms.

For questions, data corrections or feedback about Perovskite Atlas, contact Gang Tang at [gtang@bit.edu.cn](mailto:gtang@bit.edu.cn) or visit the [TMM Group website](https://tmm-group.github.io/).

[Model benchmarks](METHODS.md#comparing-models) · [Sources and processing](METHODS.md#data-sources-and-credit) · [Field definitions and Python access](METHODS.md#fields-and-access) · [Build and reproduce](METHODS.md#development)
