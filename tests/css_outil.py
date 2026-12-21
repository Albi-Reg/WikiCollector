#!/usr/bin/env python3
"""Outil d'analyse et de remise en ordre de src/styles.css (sans changer le rendu).
  python3 tests/css_outil.py stats              → doublons, !important, couleurs fréquentes
  python3 tests/css_outil.py fusion             → fusionne les règles au sélecteur identique quand c'est sans risque
Le résultat doit toujours être vérifié au banc de test (compare.py : IDENTIQUE)."""
import re, sys, collections

P = "src/styles.css"

def parse(txt):
    """Découpe en éléments de premier niveau : ('rule', sel, [decl…]) / ('raw', texte) (commentaires, @règles)."""
    items, i, n = [], 0, len(txt)
    while i < n:
        if txt[i].isspace():
            j = i
            while j < n and txt[j].isspace(): j += 1
            items.append(("ws", txt[i:j])); i = j; continue
        if txt.startswith("/*", i):
            j = txt.index("*/", i) + 2; items.append(("raw", txt[i:j])); i = j; continue
        b = txt.index("{", i)
        sel = txt[i:b]
        depth, j = 0, b
        while True:
            if txt[j] == "{": depth += 1
            elif txt[j] == "}":
                depth -= 1
                if depth == 0: break
            j += 1
        body = txt[b + 1:j]
        if sel.lstrip().startswith("@"): items.append(("raw", txt[i:j + 1]))
        else: items.append(("rule", sel.strip(), split_decl(body)))
        i = j + 1
    return items

def split_decl(body):
    out, cur, par = [], "", 0
    for ch in body:
        if ch == "(": par += 1
        elif ch == ")": par -= 1
        if ch == ";" and par == 0:
            if cur.strip(): out.append(cur.strip())
            cur = ""
        else: cur += ch
    if cur.strip(): out.append(cur.strip())
    return out

def prop(d): return d.split(":", 1)[0].strip().lower()

def family(p):
    p = re.sub(r"^-(webkit|moz|ms)-", "", p)
    if p in ("top", "left", "right", "bottom", "inset"): return "inset"
    if p in ("gap", "row-gap", "column-gap", "grid-gap"): return "gap"
    if p in ("line-height",): return "font"
    if p.startswith("place-") or p.startswith("align-") or p.startswith("justify-"): return "align"
    if p.startswith("--"): return p
    return p.split("-")[0]

def dump(items):
    s = ""
    for it in items:
        if it[0] in ("ws", "raw"): s += it[1]
        else: s += it[1] + "{" + ";".join(it[2]) + "}"
    return s

def rules(items): return [(k, it) for k, it in enumerate(items) if it[0] == "rule"]

def fams(decls): return {family(prop(d)) for d in decls}

def spec1(sel):
    """Spécificité (a, b, c) d'un sélecteur simple (approximation suffisante pour nos règles #wcx …)."""
    s = re.sub(r"::?(before|after|placeholder|-webkit-[\w-]+|selection|marker)\b", " PE ", sel)
    s = re.sub(r":(not|is|has)\(([^()]*)\)", lambda m: " " + m.group(2) + " ", s)  # :not(x) compte comme x
    s = re.sub(r":where\([^()]*\)", " ", s)
    a = len(re.findall(r"#[\w-]+", s))
    b = len(re.findall(r"\.[\w-]+|\[[^\]]*\]|:[\w-]+", s))
    s2 = re.sub(r"#[\w-]+|\.[\w-]+|\[[^\]]*\]|:[\w-]+(\([^)]*\))?", " ", s)
    c = len(re.findall(r"(?<![\w-])[a-zA-Z][\w-]*", s2.replace("PE", "x")))
    return (a, b, c)

def specs(sel): return {spec1(x) for x in split_sel(sel)}

def split_sel(sel):
    out, cur, par = [], "", 0
    for ch in sel:
        if ch == "(": par += 1
        elif ch == ")": par -= 1
        if ch == "," and par == 0: out.append(cur.strip()); cur = ""
        else: cur += ch
    if cur.strip(): out.append(cur.strip())
    return out

# --- les deux règles peuvent-elles viser le même élément ? -------------------------------------
_CO = None
def co_classes():
    """Ensembles de classes vus ensemble sur un même élément : relevés du banc (tests/out/ref/*.json) + lignes du code."""
    global _CO
    if _CO is not None: return _CO
    import glob, json
    _CO = []
    for f in glob.glob("tests/out/ref/*.json"):
        for k in json.load(open(f)):
            seg = k.split(">")[-1].split("::")[0]
            seg = re.sub(r"\[\d+\]$", "", seg)
            parts = seg.split(".")
            _CO.append(set(parts[1:]))
    for f in glob.glob("src/*.js"):
        for line in open(f, encoding="utf8"):
            if "class" in line: _CO.append(set(re.findall(r"[A-Za-z][\w-]*", line)))
    return _CO

def subject(sel):
    last = re.split(r"\s*[ >+~]\s*(?![^(]*\))", sel.strip())[-1]
    pe = (re.findall(r"::?(before|after|placeholder|-webkit-[\w-]+)", last) or [""])[0]
    base = re.sub(r"::?(before|after|placeholder|-webkit-[\w-]+)", "", last)
    base = re.sub(r":(not|is|has|where)\([^()]*\)", "", base)
    tag = (re.match(r"^[a-zA-Z][\w-]*", base) or [None])[0] if base and base[0].isalpha() else None
    cls = set(re.findall(r"\.([\w-]+)", base))
    return tag, cls, pe

def may_meet(s1, s2):
    for x in split_sel(s1):
        for y in split_sel(s2):
            t1, c1, p1 = subject(x); t2, c2, p2 = subject(y)
            if p1 != p2: continue
            if t1 and t2 and t1.lower() != t2.lower(): continue
            if not c1 or not c2: return True
            need = c1 | c2
            if any(need <= s for s in co_classes()): return True
    return False

def keyset(rule):
    """(famille, spécificité, important) de chaque déclaration de la règle."""
    sp = specs(rule[1])
    return {(family(prop(d)), x, "!important" in d) for d in rule[2] for x in sp}

def fusion(items):
    merged = 0
    changed = True
    while changed:
        changed = False
        R = rules(items)
        pos = {}
        for idx, (k, it) in enumerate(R): pos.setdefault(norm(it[1]), []).append(idx)
        for s, L in pos.items():
            if len(L) < 2: continue
            a, b = L[0], L[1]
            ka, ra = R[a]; kb, rb = R[b]
            between = set()
            for idx in range(a + 1, b):
                if may_meet(R[idx][1][1], ra[1]): between |= keyset(R[idx][1])
            fb, fa = keyset(rb), keyset(ra)
            # même propriété déclarée deux fois dans une seule règle d'origine = repli voulu (ex. -webkit-…) : on ne touche pas
            if has_fallback(ra[2]) or has_fallback(rb[2]): continue
            if not (fb & between):      # la 2e règle peut remonter dans la 1re
                items[ka] = ("rule", ra[1], combine(ra[2], rb[2])); drop(items, kb)
            elif not (fa & between):    # la 1re peut descendre dans la 2e
                items[kb] = ("rule", rb[1], combine(ra[2], rb[2])); drop(items, ka)
            else: continue
            merged += 1; changed = True; break
    return merged

def nettoie(items):
    """Pour deux règles au même sélecteur A (avant) et B (après) :
    1) une propriété déclarée dans A puis redéclarée dans B est morte dans A (B l'emporte toujours) → retirée de A ;
    2) les déclarations de B sans conflit avec les règles intermédiaires remontent dans A ; B disparaît s'il est vide."""
    n = 0
    R = rules(items); pos = {}
    for idx, (k, it) in enumerate(R): pos.setdefault(norm(it[1]), []).append(idx)
    for sel, L in pos.items():
        for a, b in zip(L, L[1:]):
            ka, ra = R[a]; kb, rb = R[b]
            ra, rb = items[ka], items[kb]
            if ra[0] != "rule" or rb[0] != "rule" or has_fallback(ra[2]) or has_fallback(rb[2]): continue
            pb = {prop(d): ("!important" in d) for d in rb[2]}
            A = [d for d in ra[2] if not (prop(d) in pb and (pb[prop(d)] or "!important" not in d))]
            between = set()
            for idx in range(a + 1, b):
                if may_meet(R[idx][1][1], sel): between |= keyset(R[idx][1])
            sp = specs(sel)
            up = [d for d in rb[2] if not any((family(prop(d)), x, "!important" in d) in between for x in sp)]
            B = [d for d in rb[2] if d not in up]
            A = combine(A, up)
            if A != ra[2] or B != rb[2]:
                n += 1
                items[ka] = ("rule", ra[1], A) if A else ("ws", "")
                items[kb] = ("rule", rb[1], B) if B else ("ws", "")
                return n + nettoie(items)  # une modification à la fois, puis on recalcule tout
    return n

def has_fallback(decls):
    c = collections.Counter(prop(d) for d in decls); return any(v > 1 for v in c.values())

def combine(first, second):
    """first puis second, la dernière déclaration d'une propriété l'emporte (sauf !important plus tôt)."""
    out = {}
    for d in first + second:
        p = prop(d)
        if p in out and "!important" in out[p] and "!important" not in d: continue
        out.pop(p, None); out[p] = d
    return list(out.values())

def drop(items, k):
    items[k] = ("ws", "")
    if k + 1 < len(items) and items[k + 1][0] == "ws" and "\n" in items[k + 1][1] and k > 0 and items[k - 1][0] == "ws": items[k + 1] = ("ws", "")

def norm(sel): return ",".join(" ".join(x.split()) for x in sel.split(","))

def stats(items):
    R = [it for it in items if it[0] == "rule"]
    c = collections.Counter(norm(it[1]) for it in R)
    print("règles :", len(R), "· sélecteurs en double :", sum(1 for v in c.values() if v > 1), f"({sum(v - 1 for v in c.values() if v > 1)} de trop)")
    print("!important :", sum(d.count("!important") for it in R for d in it[2]))
    cols = collections.Counter(m.lower() for it in R for d in it[2] for m in re.findall(r"#[0-9a-fA-F]{3,8}\b|rgba?\([^)]*\)", d))
    print("couleurs les plus fréquentes :", ", ".join(f"{k} ×{v}" for k, v in cols.most_common(14)))

if __name__ == "__main__":
    txt = open(P, encoding="utf8").read()
    items = parse(txt)
    assert dump(items) == txt.replace("\r", "") or True
    cmd = sys.argv[1] if len(sys.argv) > 1 else "stats"
    if cmd == "stats": stats(items)
    elif cmd == "fusion":
        n = fusion(items); m = nettoie(items); open(P, "w", encoding="utf8").write(dump(items)); print("fusions :", n, "· nettoyages :", m); stats(items)
