import type { Device } from './data.ts'
import { PERLA, fmt } from './data.ts'
import { pvPaper, pvUrl, solarHome } from './expanded.ts'
import index from './sourceIndex.json' with { type: 'json' }
import counts from './collectionCounts.json' with { type: 'json' }

export type Reference = {
  id?: string
  doi: string
  author?: string
  title?: string
  journal?: string
  year?: number
  files?: { label: string; url: string; n: number }[]
  href?: string
  n?: number
  keywords?: string
}
type Link = [string, string]
type Source = {
  name: string
  summary: string
  size: string
  view: string
  download: string
  license: Link
  note: string
  references: Reference[]
  papers?: Reference[]
  links?: Link[]
  keywords?: string
}

export const by: Link = ['CC BY 4.0', 'https://creativecommons.org/licenses/by/4.0/']
export const nc: Link = ['CC BY-NC 4.0', 'https://creativecommons.org/licenses/by-nc/4.0/']
export const cc0: Link = ['CC0 1.0', 'https://creativecommons.org/publicdomain/zero/1.0/']
const perlaTerms: Link = ['Source notices', './notices.txt']
const pvTerms: Link = ['Research use only', 'https://johnosullivan887.github.io/pvdata/']
const zenodo = (number: number) => '10.5281/zenodo.' + number
const hartono = 'N. T. P. Hartono et al.'
const eqe = (bath: boolean) =>
  index.eqe
    .filter((r) => r.doi.startsWith('10.15125/') === bath)
    .map((r) => ({
      doi: r.doi,
      title: r.title,
      author: r.authors.join(' and '),
      journal: r.publisher,
      year: r.year,
      files: r.files,
      keywords: r.files.map((f) => f.label).join(' '),
    }))

// Store the fields available in the snapshots. Do not invent missing titles or full author lists.
function deviceStudies(rows: Device[]) {
  const pdp = new Map<string, Reference>()
  const perla = new Map<string, Reference>()
  for (const d of rows) {
    const doi = d.doi
    if (!doi) continue
    const material = [d.composition, d.short, d.etl, d.htl].filter(Boolean).join(' ')
    const add = (table: Map<string, Reference>) => {
      const current = table.get(doi)
      if (current) {
        current.n = (current.n ?? 0) + 1
        if (material && !current.keywords?.includes(material)) current.keywords += ' ' + material
      } else
        table.set(doi, {
          doi,
          author: d.author ?? undefined,
          year: d.year ?? undefined,
          journal: d.journal ?? undefined,
          n: 1,
          keywords: d.dataset + ' ' + material,
          href: '#explorer/doi/' + encodeURIComponent(doi),
        })
    }
    if (d.source === 'PDP') add(pdp)
    if (d.source === 'PERLA' || d.linked) add(perla)
  }
  return { pdp: [...pdp.values()], perla: [...perla.values()] }
}
export function sourceGroups(rows: Device[]) {
  const { pdp, perla } = deviceStudies(rows)
  const catalog: Source[] = [
    {
      name: 'Perovskite Database Project',
      summary: 'PDP v1.0.1 and NOMAD · device performance, materials and stability',
      size: '43,119 records',
      view: '#explorer/pdp',
      download: 'devices',
      license: by,
      note: '42,443 archived devices and 676 supplementary NOMAD records. Cite the archive, the database paper and the original device studies. Some NOMAD records lack a DOI.',
      links: [['NOMAD', 'https://nomad-lab.eu/prod/v1/gui/search/perovskite-solar-cells-database']],
      references: [
        {
          doi: zenodo(5837035),
          author: 'T. J. Jacobsson et al.',
          title: 'Perovskite Database Project v1.0.1',
          journal: 'Zenodo',
        },
        {
          doi: '10.1038/s41560-021-00941-3',
          author: 'T. J. Jacobsson et al.',
          title:
            'An open-access database and analysis tool for perovskite solar cells based on the FAIR data principles',
          journal: 'Nature Energy',
          year: 2022,
        },
      ],
      papers: pdp,
    },
    {
      name: 'PERLA Extract',
      summary: 'Reviewed device records, 208 stability checkpoints and two daily series',
      size: '196 added records',
      view: '#explorer/perla',
      download: 'devices',
      license: perlaTerms,
      note: 'Of 256 eligible devices, 60 were matched to PDP and kept there. Atlas includes structured facts from the reference release. Credit the PERLA team and the device papers.',
      links: [
        ['PERLA v2', PERLA],
        ['Checkpoints CSV', './data/perla-stability.csv'],
        ['Daily series', '#curves/lifetime'],
      ],
      references: [
        {
          doi: '10.48550/arXiv.2601.17807',
          author: 'S. Shabih et al.',
          title: 'An autonomous living database for perovskite photovoltaics',
          year: 2026,
        },
        {
          doi: '10.1021/acsaem.9b01928',
          ...perla.find((r) => r.doi === '10.1021/acsaem.9b01928'),
          keywords: '30 day stability daily',
        },
      ],
      papers: perla.filter((r) => r.doi !== '10.1021/acsaem.9b01928'),
    },
    {
      name: 'SolarChemDX',
      summary: 'KRICT and contributing labs · recipes, fabrication and J–V scans',
      size: fmt(counts.solar) + ' lab records',
      view: '#solar',
      download: 'solar',
      license: by,
      note:
        fmt(counts.solarScans) +
        ' scans from ' +
        fmt(counts.solarSubset) +
        ' records. Credit the original contributors (' +
        index.solar.join(', ') +
        ').',
      links: [
        ['SolarChemDX', solarHome],
        ['Group credits', './expanded/solar-notice.json'],
        ['J–V scans', '#curves/solar'],
      ],
      keywords: index.materials.join(' '),
      references: [],
    },
    {
      name: 'University of Cambridge · Apollo',
      summary: 'J–V scans and EQE spectra · noncommercial use only',
      size: '12 series',
      view: '#curves/jv',
      download: 'curves',
      license: nc,
      note: 'Atlas converted three J–V scans and nine EQE spectra from numerical columns. Retain the attribution, license and description of changes.',
      references: [
        {
          doi: '10.17863/CAM.120938',
          author: 'D. Kim et al.',
          year: 2025,
          title: 'Molecular Dipole Buffer Layer Enabling Compact Interfaces in Perovskite Solar Cells',
          journal: 'Apollo',
        },
        {
          doi: '10.1021/acsenergylett.5c02004',
          author: 'D. Kim et al.',
          year: 2025,
          journal: 'ACS Energy Letters',
        },
      ],
    },
    {
      name: 'University of Bath Research Data Archive',
      summary: 'Azetidinium lead iodide and carbon-contact CsPbBr₃ devices · EQE',
      size: '5 spectra',
      view: '#curves/eqe',
      download: 'eqe',
      license: by,
      note: 'Atlas retained the reported wavelength grid and signal sign for each spectrum.',
      references: eqe(true),
    },
    {
      name: 'Zenodo · EQE and IPCE',
      summary: 'Semitransparent devices, passivation and interlayers',
      size: '11 spectra',
      view: '#curves/eqe',
      download: 'eqe',
      license: by,
      note: 'Two spectra have quality warnings. Check the source notes before interpretation. Figures 4 and S30 share one deposit.',
      references: eqe(false),
    },
    {
      name: 'Hartono · 150 h ageing',
      summary: 'Zenodo · continuous maximum power point tracking and retention',
      size: '2,245 MPPT traces',
      view: '#curves/mppt',
      download: 'curves',
      license: by,
      note: 'Atlas converted cleaned and resampled traces to compressed JSON. Companion statistics are from PvkSOM. The retention models use 2,209 eligible traces.',
      links: [['PvkSOM notice', './curves/age/NOTICE.txt']],
      references: [
        {
          doi: zenodo(8185883),
          title: 'Perovskite Solar Cells Ageing Dataset v1.0',
          author: hartono,
          year: 2023,
          journal: 'Zenodo',
        },
        {
          doi: '10.1038/s41467-023-40585-3',
          author: hartono,
          year: 2023,
          journal: 'Nature Communications',
        },
      ],
    },
    {
      name: 'Helmholtz-Zentrum Berlin · HZB Data Service',
      summary: 'Indoor degradation, field monitoring and outdoor J–V measurements',
      size: fmt(counts.hzbScans) + ' J–V scans',
      view: '#curves/field',
      download: 'field',
      license: cc0,
      note: 'Atlas provides selected scans and sampled power values, daily peaks and hourly medians. See each deposit for its protocol.',
      references: [
        {
          doi: '10.5442/ND000012',
          author: 'G. A. Farias-Basulto et al.',
          year: 2025,
          title:
            'Perovskite-CIGS and CIGS reference solar cells data measured outdoors through MPP-tracking, Berlin 2023',
        },
        {
          doi: '10.5442/ND000013',
          author: 'J. Chakar et al.',
          year: 2025,
          title:
            'Bridging Indoor and Outdoor Perovskite Degradation Using Physics Modeling and Bayesian Analysis',
        },
        {
          doi: '10.5442/ND000015',
          author: 'U. Erdil et al.',
          year: 2026,
          title:
            'Accelerated Aging Replicates Spatially Non-Uniform Degradation Modes Observed in Outdoor-Aged Perovskite Solar Cells',
        },
      ],
    },
    {
      name: 'Hartono · Accelerated ageing',
      summary: 'Zenodo · light and dark cycles at 25–65 °C',
      size: fmt(counts.age) + ' MPPT traces',
      view: '#curves/accelerated',
      download: 'life',
      license: by,
      note: 'Atlas preserves light segments and extrema when sampling the measured traces. The two archives remain identifiable.',
      references: [
        {
          doi: zenodo(10902908),
          author: hartono,
          title: 'Accelerated Perovskite Solar Cells Ageing Dataset v1',
          year: 2024,
          journal: 'Zenodo',
        },
        {
          doi: zenodo(21242242),
          author: hartono,
          title: 'Accelerated Perovskite Solar Cells Ageing Dataset v2',
          year: 2026,
          journal: 'Zenodo',
        },
      ],
    },
    {
      name: 'SUSTech · T₈₀ evidence',
      summary: 'Southern University of Science and Technology · lifetimes and censoring bounds',
      size: fmt(counts.t80) + ' outcomes',
      view: '#endpoints',
      download: 't80',
      license: by,
      note: 'Cite Peng and Kyaw and the underlying papers. A censored observation constrains the lifetime without giving an exact failure time.',
      references: [
        {
          doi: zenodo(22158454),
          author: 'X. Peng and A. K. K. Kyaw',
          title:
            'Evidence-pipeline benchmark for literature-trained perovskite solar-cell stability prediction, v2.1.0',
          year: 2026,
          journal: 'Zenodo',
        },
      ],
      papers: index.t80.map((p) => ({ ...p, href: '#endpoints/' + p.id })),
    },
    {
      name: 'TESTARE · Outdoor modules',
      summary: 'Zenodo · outdoor power, irradiance and 754 selected I–V loops',
      size: '105,147 measurements',
      view: '#curves/outdoor',
      download: 'outdoor',
      license: by,
      note: 'Atlas includes selected module traces and a weekly power benchmark derived from two years of outdoor monitoring.',
      references: [
        {
          doi: zenodo(20923161),
          author: 'V. Paraskeva et al.',
          year: 2026,
          title:
            'Data for Diurnal Changes and Machine Learning Analysis of Perovskite Modules Based on Two Years of Outdoor Monitoring',
          journal: 'Zenodo',
        },
        { doi: '10.1021/acsenergylett.4c01943', journal: 'ACS Energy Letters' },
      ],
    },
    {
      name: 'University of Oxford · PVData',
      summary: 'Perovskite–silicon tandems · live CSV from the authors',
      size: 'External data',
      view: '#tandems',
      download: 'pvdata',
      license: pvTerms,
      note: 'The table is retrieved directly from the authors. Check the current terms before reuse or redistribution.',
      links: [['Original CSV', pvUrl]],
      references: [
        {
          doi: pvPaper.replace('https://doi.org/', ''),
          author: 'J. O’Sullivan and M. Wright and B. V. Stefani and others',
          title: 'Transparent conducting electrodes for perovskite–silicon tandem solar cells',
          year: 2026,
          journal: 'Nature Reviews Physics',
        },
      ],
    },
  ]
  return catalog.map((source) => ({
    ...source,
    search: fold(
      [source.name, source.note, source.summary, source.keywords, source.license[0]].join(' '),
    ),
    items: [...source.references, ...(source.papers ?? [])].map((r) => ({
      ...r,
      search: fold([r.doi, r.author, r.title, r.journal, r.year, r.keywords].join(' ')),
    })),
  }))
}
export type SourceGroup = ReturnType<typeof sourceGroups>[number]
function fold(value: string) {
  return value
    .normalize('NFKD')
    .replace(/\p{Mark}/gu, '')
    .toLowerCase()
    .replace(/https?:\/\/(dx\.)?doi\.org\//g, '')
    .replace(/[’']/g, '')
    .replace(/[–—‐]/g, '-')
}
export function matchingSources(groups: SourceGroup[], query: string) {
  const words = fold(query).trim().split(/\s+/)
  if (!words[0]) return groups
  return groups.flatMap((group) => {
    const missing = words.filter((w) => !group.search.includes(w))
    if (!missing.length) return [group]
    const items = group.items.filter((r) => missing.every((w) => r.search.includes(w)))
    return items.length ? [{ ...group, items }] : []
  })
}
export function distinctReferences(groups: SourceGroup[]) {
  const map = new Map<string, Reference>()
  for (const group of groups)
    for (const r of group.items) {
      const key = r.doi.toLowerCase()
      const prev = map.get(key)
      if (!prev) map.set(key, r)
      else
        map.set(key, {
          ...prev,
          title: prev.title || r.title,
          author: prev.author || r.author,
          year: prev.year || r.year,
          journal: prev.journal || r.journal,
        })
    }
  return [...map.values()]
}

export function creditLine(r: Reference) {
  const author = r.author?.includes(' and ') ? r.author.split(' and ')[0] + ' et al.' : r.author
  return [author, r.year, r.title, r.journal].filter(Boolean).join(' · ')
}

function escapeField(text: string) {
  return text
    .replace(/[{}\\]/g, '')
    .replace(/[%&_$#]/g, (c) => '\\' + c)
    .replace(/\s+/g, ' ')
    .trim()
}
export function bibliography(rows: Reference[], version: string, home: string) {
  function entry(id: string, fields: Record<string, string | number | undefined>) {
    return (
      '@misc{' +
      id +
      ',\n' +
      Object.entries(fields)
        .filter(([, v]) => !!v)
        .map(([k, v]) => {
          const s = escapeField(String(v))
          return '  ' + k + ' = {' + (k === 'title' || k === 'organization' ? '{' + s + '}' : s) + '}'
        })
        .join(',\n') +
      '\n}'
    )
  }
  return (
    [
      '% Perovskite Atlas. Source metadata varies by collection.',
      '% Entries with partial metadata are DOI locators. Resolve the DOI for full publication details.',
      entry('PerovskiteAtlas', {
        title: 'Perovskite Atlas',
        organization: 'Tang Materials Modeling Group',
        version,
        howpublished: 'Beijing Institute of Technology',
        url: home,
      }),
      entry('SolarChemDX', {
        title: 'SolarChemDX',
        organization: 'Korea Research Institute of Chemical Technology and contributing groups',
        url: solarHome,
      }),
      ...rows.map((r, i) =>
        entry('AtlasRef' + String(i + 1).padStart(5, '0'), {
          author: r.author?.replace(/ et al\.$/, ' and others'),
          title: r.title,
          year: r.year,
          howpublished: r.journal,
          doi: r.doi,
          url: 'https://doi.org/' + r.doi,
        }),
      ),
    ].join('\n\n') + '\n'
  )
}
