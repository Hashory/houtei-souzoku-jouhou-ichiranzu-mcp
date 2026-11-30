#!/usr/bin/env python3
"""Compare two npm package directories file by file (stdlib only).

usage: compare.py <reference_dir> <candidate_dir> [<label_ref> <label_cand>]

Prints sha256 of every file on both sides, a per-file verdict, and for files
that differ: sizes, a section-level breakdown for .wasm (with per-function /
per-segment counts for the code and data sections), and a truncated unified
diff for text files. Exit status 0 if every file in the reference exists in
the candidate with identical bytes and no extra files exist; 1 otherwise.
"""
import difflib
import hashlib
import os
import sys

SECTION_NAMES = {
    0: "custom", 1: "type", 2: "import", 3: "function", 4: "table",
    5: "memory", 6: "global", 7: "export", 8: "start", 9: "element",
    10: "code", 11: "data", 12: "datacount", 13: "tag",
}


def sha256(b):
    return hashlib.sha256(b).hexdigest()


def files_of(root):
    out = {}
    for dp, dns, fns in os.walk(root):
        dns.sort()
        for fn in sorted(fns):
            p = os.path.join(dp, fn)
            out[os.path.relpath(p, root)] = p
    return out


def uleb(buf, pos):
    result = shift = 0
    while True:
        b = buf[pos]
        pos += 1
        result |= (b & 0x7F) << shift
        shift += 7
        if not b & 0x80:
            return result, pos


def wasm_sections(buf):
    if buf[:4] != b"\0asm":
        raise ValueError("not a wasm module")
    pos = 8
    secs = []
    while pos < len(buf):
        sid = buf[pos]
        size, p = uleb(buf, pos + 1)
        payload = buf[p:p + size]
        name = SECTION_NAMES.get(sid, "id%d" % sid)
        if sid == 0:
            nlen, q = uleb(payload, 0)
            name = "custom:" + payload[q:q + nlen].decode("utf-8", "replace")
        secs.append((name, payload))
        pos = p + size
    return secs


def split_vec_entries(payload, kind):
    """Return list of raw entries for the code (function bodies) section."""
    count, pos = uleb(payload, 0)
    entries = []
    if kind == "code":
        for _ in range(count):
            size, p = uleb(payload, pos)
            entries.append(payload[p:p + size])
            pos = p + size
    return entries


def describe_wasm(a, b):
    sa, sb = wasm_sections(a), wasm_sections(b)
    print("    wasm sections (reference vs candidate):")
    keyed_a = {}
    keyed_b = {}
    for i, (n, p) in enumerate(sa):
        keyed_a.setdefault(n, []).append(p)
    for i, (n, p) in enumerate(sb):
        keyed_b.setdefault(n, []).append(p)
    order = [n for n, _ in sa] + [n for n, _ in sb if n not in keyed_a]
    seen = set()
    for n in order:
        if n in seen:
            continue
        seen.add(n)
        pa = keyed_a.get(n, [])
        pb = keyed_b.get(n, [])
        for k in range(max(len(pa), len(pb))):
            xa = pa[k] if k < len(pa) else None
            xb = pb[k] if k < len(pb) else None
            la = "-" if xa is None else str(len(xa))
            lb = "-" if xb is None else str(len(xb))
            same = xa is not None and xb is not None and xa == xb
            print("      %-28s %10s %10s  %s" % (n, la, lb, "same" if same else "DIFFERENT"))
            if not same and xa is not None and xb is not None and n == "code":
                fa = split_vec_entries(xa, "code")
                fb = split_vec_entries(xb, "code")
                print("        function bodies: %d vs %d" % (len(fa), len(fb)))
                if len(fa) == len(fb):
                    diff_idx = [i for i in range(len(fa)) if fa[i] != fb[i]]
                    print("        differing bodies: %d (first: %s)" % (len(diff_idx), diff_idx[:20]))
            if not same and xa is not None and xb is not None and n == "data":
                # report first differing byte offset inside the section
                m = min(len(xa), len(xb))
                first = next((i for i in range(m) if xa[i] != xb[i]), m)
                print("        first differing byte offset in data section: %d" % first)
                ctx = slice(max(0, first - 48), first + 80)
                print("        ref : %r" % xa[ctx])
                print("        cand: %r" % xb[ctx])
            if n.startswith("custom:") and n != "custom:name" and xa is not None and xb is not None and not same:
                print("        ref : %r" % xa[:400])
                print("        cand: %r" % xb[:400])


def main():
    ref, cand = sys.argv[1], sys.argv[2]
    la = sys.argv[3] if len(sys.argv) > 3 else "reference"
    lb = sys.argv[4] if len(sys.argv) > 4 else "candidate"
    fa, fb = files_of(ref), files_of(cand)
    names = sorted(set(fa) | set(fb))
    ok = True
    print("%-22s %-16s %-16s %s" % ("file", la[:16], lb[:16], "verdict"))
    details = []
    for n in names:
        a = open(fa[n], "rb").read() if n in fa else None
        b = open(fb[n], "rb").read() if n in fb else None
        ha = sha256(a)[:16] if a is not None else "(missing)"
        hb = sha256(b)[:16] if b is not None else "(missing)"
        if a is None or b is None:
            verdict = "ONLY-IN-" + (la if b is None else lb)
            ok = False
        elif a == b:
            verdict = "IDENTICAL"
        else:
            verdict = "DIFFERENT"
            ok = False
            details.append((n, a, b))
        print("%-22s %-16s %-16s %s" % (n, ha, hb, verdict))
    print()
    print("full sha256:")
    for n in names:
        for lab, m in ((la, fa), (lb, fb)):
            if n in m:
                print("  %s  %s:%s  (%d bytes)" % (sha256(open(m[n], "rb").read()), lab, n, os.path.getsize(m[n])))
    for n, a, b in details:
        print()
        print("=== %s differs: %d bytes (%s) vs %d bytes (%s), delta %+d" % (n, len(a), la, len(b), lb, len(b) - len(a)))
        if n.endswith(".wasm"):
            try:
                describe_wasm(a, b)
            except Exception as e:  # noqa: BLE001
                print("    wasm parse failed: %s" % e)
        else:
            try:
                ta = a.decode("utf-8").splitlines(keepends=True)
                tb = b.decode("utf-8").splitlines(keepends=True)
                d = list(difflib.unified_diff(ta, tb, la + "/" + n, lb + "/" + n, n=2))
                for line in d[:150]:
                    sys.stdout.write(line if line.endswith("\n") else line + "\n")
                if len(d) > 150:
                    print("    ... (%d more diff lines)" % (len(d) - 150))
            except UnicodeDecodeError:
                print("    binary file, no text diff")
    print()
    print("OVERALL: %s" % ("ALL FILES IDENTICAL" if ok else "DIFFERENCES FOUND"))
    return 0 if ok else 1


if __name__ == "__main__":
    sys.exit(main())
