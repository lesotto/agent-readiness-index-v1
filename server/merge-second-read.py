#!/usr/bin/env python3
"""Merge second reads (through an AI assistant's page-fetching service) into data/results.
Own-scanner originals are kept in data/_cache/results-own/. Safe to re-run."""
import json, os, statistics, glob
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
def r1(x): return round(x, 1)
for f in sorted(glob.glob(f'{ROOT}/data/_cache/results-own/*.json')):
    d = json.load(open(f)); cat = d['category']; rows = []
    for s in d['sites']:
        cdir = f"{ROOT}/data/_cache/second/{cat}/{s['domain']}"
        if s['status'] == 'complete' or not os.path.exists(cdir + '/manifest.json'):
            rows.append(s); continue
        man = json.load(open(cdir + '/manifest.json')); home = man.get(s['url'], {})
        own = {'status': s['status'], 'score': s['score'], 'refusal': s.get('refusal'), 'scannedAt': s.get('scannedAt'),
               'layers': s.get('layers'), 'errors': (s.get('errors') or [])[:3]}
        res = cdir + '/result.json'
        if home.get('status') == 200 and os.path.exists(res):
            n = json.load(open(res))
            if n.get('score') is not None:
                for k in ('name', 'owner', 'segment'): n[k] = s.get(k, n.get(k))
                n['url'] = s['url']; n['ownScan'] = own; n.pop('requests', None)
                rows.append(n); continue
        code = home.get('status')
        s = dict(s); s['secondRead'] = {'status': 'refused' if code in (401, 402, 403, 429) else 'unavailable', 'httpStatus': code,
            'note': 'A second read through a commercial AI assistant\'s page-fetching service was also ' + ('refused.' if code in (401, 402, 403, 429) else 'unsuccessful (the site did not answer).')}
        rows.append(s)
    d['sites'] = rows
    scored = [s for s in rows if s['score'] is not None]
    readable = [s for s in rows if s['status'] == 'complete']
    own_ok = [s for s in readable if s.get('vantage') != 'assistant-fetch']
    second = [s for s in readable if s.get('vantage') == 'assistant-fetch']
    blocked = [s for s in rows if s['status'] == 'blocked']
    d['summary'] = {
        'n': len(rows), 'scored': len(scored), 'readable': len(readable),
        'readOwnScanner': len(own_ok), 'readSecondOnly': len(second),
        'notReadByOwnScanner': sum(1 for s in rows if s.get('vantage') == 'assistant-fetch' or s['status'] != 'complete'),
        'refusedOwnScanner': sum(1 for s in rows if (s.get('ownScan') or {}).get('status') == 'blocked' or s['status'] == 'blocked'),
        'blocked': len(blocked), 'refusedBoth': sum(1 for s in blocked if (s.get('secondRead') or {}).get('status') == 'refused'),
        'unreachable': sum(1 for s in rows if s['status'] in ('unreachable', 'error')),
        'avgAll': r1(statistics.mean(s['score'] for s in scored)) if scored else None,
        'avgReadable': r1(statistics.mean(s['score'] for s in readable)) if readable else None,
        'avgOwnScannerReadable': r1(statistics.mean(s['score'] for s in own_ok)) if own_ok else None,
        'median': statistics.median(s['score'] for s in scored) if scored else None,
        'medianReadable': statistics.median(s['score'] for s in readable) if readable else None,
        'note': 'readable = read by our scanner or, where it was refused, by a second read through a commercial AI assistant\'s page-fetching service (vantage "assistant-fetch"). blocked = refused on both reads, or second read unavailable; those keep the partial score from files our scanner could reach.'}
    d['secondReadAt'] = '2026-12-31'
    json.dump(d, open(f'{ROOT}/data/results/{cat}.json', 'w'), indent=1, ensure_ascii=False)
    print(cat, {k: v for k, v in d['summary'].items() if k != 'note'})
