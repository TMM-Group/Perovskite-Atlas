"""Select the two device-linked, daily PERLA sequences for the interactive guide."""
import csv
import json
from pathlib import Path

root = Path(__file__).resolve().parents[1] / 'public'
doi = '10.1021/acsaem.9b01928'
with (root/'data/perla-stability.csv').open(encoding='utf-8-sig') as f:
    rows = [r for r in csv.DictReader(f) if r['doi']==doi]
groups = []
for key in ['control','modified']:
    test = 'stability-' + key + '-month'
    subset = sorted([r for r in rows if r['test_id']==test], key=lambda r: float(r['time_h']))
    assert len(subset)==30 and len({r['source_device_id'] for r in subset})==1
    assert all(r['link_status']=='explicit_device_link' and r['atmosphere']=='air' and
               r['encapsulated']=='no' and float(r['time_h'])==24*i and
               r['time_qualifier']=='reported' for i,r in enumerate(subset,1))
    d = dict(id=test,device=subset[0]['source_device_id'],label=key.title(),doi=doi,url=subset[0]['source_url'])
    for label,field in zip(['day','pce','voc','jsc','ff'],['time_h','pce_pct','voc_V','jsc_mA_cm2','ff_pct']):
        d[label] = [float(r[field])/(24 if label=='day' else 1) for r in subset]
    groups.append(d)
(root/'curves').mkdir(exist_ok=True)
(root/'curves/perla.json').write_text(json.dumps(groups,separators=(',',':'))+'\n')
