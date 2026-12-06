import gzip, json, os, ssl, urllib.request, sys, time, concurrent.futures
sys.stdout.reconfigure(encoding='utf-8')

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ctx = ssl._create_unverified_context()
BASE = 'https://promilia.wiki'


def get(url):
    last = None
    for attempt in range(4):
        try:
            req = urllib.request.Request(url, headers={'User-Agent': 'Mozilla/5.0'})
            return urllib.request.urlopen(req, context=ctx, timeout=90).read()
        except Exception as e:
            last = e
            time.sleep(1 + attempt * 2)
    raise last


def catalog(name):
    p = os.path.join(ROOT, '_research', f'catalogs-{name}.gz')
    return json.loads(gzip.decompress(open(p, 'rb').read()))['items']


def fetch(url, out):
    if os.path.exists(out) and os.path.getsize(out) > 100:
        return 'cached'
    data = get(BASE + url)
    os.makedirs(os.path.dirname(out), exist_ok=True)
    open(out, 'wb').write(data)
    return len(data)


jobs = []
for h in catalog('hero'):
    ext = os.path.splitext(h['image']['url'])[1] or '.webp'
    jobs.append((h['image']['url'], os.path.join(ROOT, 'public', 'avatars', h['id'] + ext)))
for s in catalog('soulessence'):
    if not any(tag in ('4星', '5星') for tag in (s.get('tags') or [])):
        continue
    ext = os.path.splitext(s['image']['url'])[1] or '.webp'
    jobs.append((s['image']['url'], os.path.join(ROOT, 'public', 'souls', s['id'] + ext)))
for e in catalog('equipment'):
    if '5星' not in e.get('subtitle', ''):
        continue
    ext = os.path.splitext(e['image']['url'])[1] or '.webp'
    jobs.append((e['image']['url'], os.path.join(ROOT, 'public', 'equipment', e['id'] + ext)))

print('jobs', len(jobs))
with concurrent.futures.ThreadPoolExecutor(max_workers=6) as ex:
    for (url, out), res in zip(jobs, ex.map(lambda j: fetch(*j), jobs)):
        print(out.split('public')[-1], res)
