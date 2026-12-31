"""Retrospective one-week TESTARE forecasts using only past measurements.
Inputs are the TESTARE export from import_field_testare.py. No weather forecast
or interpolation. A week starts on Monday and uses local logger timestamps.
"""
from collections import defaultdict
from datetime import date, timedelta
from pathlib import Path
from statistics import median
import gzip, json

folder = Path(__file__).resolve().parents[1] / 'public' / 'expanded'
def read(file):
    return json.loads(gzip.decompress((folder/file).read_bytes()))

days = defaultdict(lambda: defaultdict(list))
for record in read('outdoor.json.gz'):
    series = read(record['chunk'])[record['id']]
    power = next(r for r in series if r['label']=='Pmax · all logged scans')
    assert power['y']=='Peak power (W)'
    initial = date.fromisoformat(record['info']['Day zero'])
    for t,watts in power['points']:
        delta, second = divmod(round(3600*t),86400)
        if 11*3600 <= second < 14*3600:
            days[record['info']['Module']][initial+timedelta(days=delta)].append(watts*1000)

def mae(rs,k):
    return round(sum(abs(row[k]-row['observed']) for row in rs)/len(rs),4)

results=[]
for module, data in sorted(days.items()):
    weeks=defaultdict(list)
    for day,values in data.items():
        if len(values)>=3:
            weeks[day-timedelta(days=day.weekday())].append(median(values))
    target={k:median(v) for k,v in weeks.items() if len(v)>=4}
    history=[]
    for monday,observed in sorted(target.items()):
        previous=[target.get(monday-timedelta(weeks=j)) for j in (1,2,3)]
        if None in previous:
            continue
        history.append(dict(week=monday.isoformat(),observed=round(observed,6),
            predicted=round(median(previous),6),last=round(previous[0],6)))
    if not history:
        continue
    results.append(dict(module=module, n=len(history),mae=mae(history,'predicted'),
       lastMae=mae(history,'last'),history=history))
rows=[r for m in results for r in m['history']]
payload=dict(modules=results,n=len(rows),mae=mae(rows,'predicted'),lastMae=mae(rows,'last'),
    source='Paraskeva et al. · 10.5281/zenodo.20923161 · CC BY 4.0 · Atlas weekly medians and forecasts in mW')
(folder/'outdoor-model.json').write_text(json.dumps(payload,allow_nan=False,separators=(',',':'))+'\n')
print({m['module']:m['n'] for m in results},payload['mae'],payload['lastMae'])
