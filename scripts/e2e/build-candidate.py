#!/usr/bin/env python3
"""Build the exact candidate the acceptance harness verifies: a ZIP of every tracked file
plus a {path: sha256} manifest. Usage: build-candidate.py <out-dir>. Prints KEY=VALUE lines."""
import hashlib, json, os, subprocess, sys, zipfile

out = os.path.abspath(sys.argv[1])
os.makedirs(out, exist_ok=True)
listing = subprocess.run(['git', 'ls-files', '-z'], check=True, capture_output=True).stdout.decode()
names = [n for n in listing.split('\0') if n]
manifest = {}
for n in names:
    if os.path.islink(n) or not os.path.isfile(n):
        sys.exit('refusing non-regular tracked file: ' + n)
    with open(n, 'rb') as f:
        manifest[n] = hashlib.sha256(f.read()).hexdigest()
zpath, mpath = os.path.join(out, 'candidate.zip'), os.path.join(out, 'manifest.json')
with zipfile.ZipFile(zpath, 'w', zipfile.ZIP_DEFLATED) as z:
    for n in sorted(manifest):
        z.write(n, n)
with open(mpath, 'w') as f:
    json.dump(manifest, f, sort_keys=True)
with open(zpath, 'rb') as f:
    digest = hashlib.sha256(f.read()).hexdigest()
print('WKYS_ACCEPTANCE_SOURCE_ZIP=' + zpath)
print('WKYS_ACCEPTANCE_SOURCE_MANIFEST=' + mpath)
print('WKYS_ACCEPTANCE_SOURCE_SHA256=' + digest)
