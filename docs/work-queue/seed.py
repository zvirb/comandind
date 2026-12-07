#!/usr/bin/env python3
"""Parse jobs.md + house-rules.md into tasks.json for the tracker page.

Usage: python3 seed.py            (writes tasks.json next to this file)
"""
import json, re, pathlib

here = pathlib.Path(__file__).resolve().parent
rules = (here / "house-rules.md").read_text(encoding="utf-8").strip()
text = (here / "jobs.md").read_text(encoding="utf-8")

ORDER = ["J01", "J02", "J03", "J18", "J17", "J04", "J05", "J06", "J09", "J07",
         "J08", "J10", "J11", "J13", "J12", "J15", "J16", "J14"]

tasks = []
for block in re.split(r"^## ", text, flags=re.M)[1:]:
    head, _, rest = block.partition("\n")
    jid, _, title = head.partition("|")
    jid, title = jid.strip(), title.strip()
    meta, body = {}, []
    for line in rest.strip().splitlines():
        m = re.match(r"^- (group|area|size|depends|question): (.*)$", line)
        if m and not body:
            meta[m.group(1)] = m.group(2).strip()
        else:
            body.append(line)
    deps = [] if meta.get("depends", "none") == "none" else [d.strip() for d in meta["depends"].split(",")]
    q = meta.get("question", "none")
    tasks.append({
        "id": jid,
        "order": ORDER.index(jid) + 1 if jid in ORDER else 99,
        "title": title,
        "group": meta.get("group", ""),
        "area": meta.get("area", ""),
        "size": meta.get("size", ""),
        "dependsOn": deps,
        "openQuestion": "" if q == "none" else q,
        "prompt": f"## {jid} | {title}\n\n" + "\n".join(body).strip(),
        "status": "Prompt ready",
        "note": "",
    })

tasks.sort(key=lambda t: t["order"])
out = {"rules": rules, "tasks": tasks}
(here / "tasks.json").write_text(json.dumps(out, indent=1, ensure_ascii=False), encoding="utf-8")
print(f"{len(tasks)} tasks written")
