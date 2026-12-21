#!/usr/bin/env python3
"""Compare deux passages du banc de test (captures + styles calculés).
Usage : python3 tests/compare.py <dossier de référence> <dossier à vérifier>
Sortie : pour chaque écran, nombre de pixels différents et de propriétés de style différentes.
Les images de différences (en rouge) sont écrites dans <dossier à vérifier>/diff/."""
import json, os, sys
from PIL import Image, ImageChops

a, b = sys.argv[1], sys.argv[2]
os.makedirs(os.path.join(b, "diff"), exist_ok=True)
total = 0
for f in sorted(os.listdir(a)):
    if not f.endswith(".png") or f.startswith("_"):
        continue
    nom = f[:-4]
    if not os.path.exists(os.path.join(b, f)):
        print(f"{nom:20} ABSENT"); total += 1; continue
    ia, ib = Image.open(os.path.join(a, f)).convert("RGB"), Image.open(os.path.join(b, f)).convert("RGB")
    px = -1
    if ia.size == ib.size:
        d = ImageChops.difference(ia, ib).convert("L").point(lambda v: 255 if v > 8 else 0)
        px = sum(d.histogram()[1:])
        if px:
            m = ib.copy(); m.paste((255, 0, 0), mask=d); m.save(os.path.join(b, "diff", f))
    sa, sb = json.load(open(os.path.join(a, nom + ".json"))), json.load(open(os.path.join(b, nom + ".json")))
    for x in (sa, sb):
        for v in x.values():
            if isinstance(v, dict): v.pop("@style", None)
    diffs = []
    for k in sorted(set(sa) | set(sb)):
        if k == "__dom" or "toast" in k:
            continue
        if k not in sa or k not in sb:
            diffs.append((k, "(élément " + ("en plus" if k in sb else "disparu") + ")", "", "")); continue
        for p in sorted(set(sa[k]) | set(sb[k])):
            if p.startswith("--") and p not in sa[k]: continue  # nouvelle variable CSS : seul son effet compte
            if sa[k].get(p) != sb[k].get(p):
                diffs.append((k, p, sa[k].get(p), sb[k].get(p)))
    total += (px != 0) + len(diffs)
    print(f"{nom:20} pixels : {px if px >= 0 else 'taille différente'} · styles : {len(diffs)}")
    for k, p, va, vb in diffs[:12]:
        print(f"    {k[-90:]} | {p} : {va} → {vb}")
    if len(diffs) > 12:
        print(f"    … {len(diffs) - 12} autres")
print("IDENTIQUE" if total == 0 else "DIFFÉRENCES")
sys.exit(1 if total else 0)
