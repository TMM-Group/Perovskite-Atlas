"""Compute build-time site totals and the public checksum inventory for new collections."""
import hashlib, json, gzip
from pathlib import Path

base = Path(__file__).resolve().parents[1]
folder = base / 'public' / 'expanded'
def get(name):
    path = folder / (name + '.json.gz')
    return json.loads(gzip.decompress(path.read_bytes())) if path.exists() else []

solar, field, age, endpoint, outdoor = map(get, ['solar','field','life-mppt','life-t80','outdoor'])
assert len(solar)==8195 and len(field)==96
spectra = json.loads((folder/'eqe.json').read_text())
assert len(spectra)==len({r['id'] for r in spectra}) and all(r['kind']=='eqe' for r in spectra)
counts = dict(openEQE=len(spectra), eqePoints=sum(len(r['x']) for r in spectra), solar=len(solar), solarSubset=sum(bool(r['count']) for r in solar),
              solarScans=sum(r['count'] for r in solar), hzbScans=sum(r['ivCount'] for r in field),
              hzbSeries=sum(r['count'] for r in field), age=len(age),
              v1=sum(r['version']=='v1' for r in age), t80=len(endpoint),
              outdoorSeries=sum(r['count'] for r in outdoor))
assert counts['hzbScans']==10215 and counts['solarScans']>0
(base/'src'/'collectionCounts.json').write_text(json.dumps(counts,indent=2)+'\n')
inventory = [{'path':p.relative_to(folder).as_posix(),'bytes':p.stat().st_size,
              'sha256':hashlib.sha256(p.read_bytes()).hexdigest(),
              **({'rawSha256':hashlib.sha256(gzip.decompress(p.read_bytes())).hexdigest()}
                 if p.suffix == '.gz' else {})}
             for p in sorted(folder.rglob('*')) if p.is_file() and p.name!='manifest.json']
manifest = {'snapshot':'2027-01-01','counts':counts,
            'documentation':'https://github.com/TMM-Group/Perovskite-Atlas/blob/main/METHODS.md',
            'terms':'../notices.txt','dataFiles':inventory,
            'live':{'PVData':'https://johnosullivan887.github.io/pvdata/data/tandem.csv'}}
(folder/'manifest.json').write_text(json.dumps(manifest,indent=2)+'\n')
print(counts)
