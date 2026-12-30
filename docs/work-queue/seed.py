#!/usr/bin/env python3
"""Build jobs.md, decisions.md and tasks.json from queue_data.py + house-rules.md.

Usage: python3 seed.py
"""
import heapq, json, pathlib, sys

here = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(here))
from queue_data import ANSWERS, CLOSED, FIRST, HOLDS, MECHANICS, NOT_NEEDED, PRIORITY, ROWS, RUN_CHOICES  # noqa: E402

GROUP_RANK = ["Questions", "Foundation", "Design system", "Engine", "Map", "Unit behaviour", "Combat", "Economy",
              "Base building", "Game modes", "Campaign", "Interface", "Fog of war", "AI opponent", "Graphics: shared",
              "Graphics: Faction A units", "Graphics: Faction A buildings", "Graphics: Faction B units",
              "Graphics: Faction B buildings", "Graphics: Faction C units", "Graphics: Faction C buildings",
              "Graphics: Neutral units", "Stats: Faction A units", "Stats: Faction A buildings",
              "Stats: Faction B units", "Stats: Faction B buildings", "Stats: Faction C units",
              "Stats: Faction C buildings", "Stats: Neutral units", "Stats milestone", "Audio", "Performance",
              "Quality", "Ollama advisor", "Unit learning (ML)", "Multiplayer", "2050 expansion", "Release"]

ids = {r["id"]: r for r in ROWS}
assert len(ids) == len(ROWS), "duplicate ids"

# A question row's `blocks` list marks rows as waiting on it: add the question to their deps and decisions.
for q in ROWS:
    if q["kind"] != "question":
        continue
    assert 2 <= len(q["options"]) <= 4, f"{q['id']}: give 2 to 4 options"
    for b in q.get("blocks", []):
        assert b in ids, f"{q['id']} blocks unknown {b}"
        r = ids[b]
        if q["id"] not in r["deps"]:
            r["deps"].append(q["id"])
        if r["kind"] == "job" and q["id"] not in r["decisions"]:
            r["decisions"].append(q["id"])
for r in ROWS:
    for d in r["deps"]:
        assert d in ids, f"{r['id']} depends on unknown {d}"
    assert r["group"] in GROUP_RANK, r["group"]

for q, a in ANSWERS.items():
    assert q in ids and a in ids[q].get("options", []), f"answer to {q} is not one of its options: {a}"
for j in NOT_NEEDED:
    assert ids[j]["kind"] == "job", j
    assert not [r["id"] for r in ROWS if j in r["deps"]], f"{j} is not needed, but other rows depend on it"

for i in CLOSED:
    assert i in ids, f"CLOSED names unknown {i}"
for i, h in HOLDS.items():
    assert i in ids and h.get("reason"), f"HOLDS {i}: unknown row, or no reason"
    assert h.get("until") is None or h["until"] in ids, f"HOLDS {i} waits on unknown {h['until']}"
for c in RUN_CHOICES:
    assert c.get("job") in ids and all(c.get(k) for k in ("date", "question", "chose", "instead_of", "why")), f"RUN_CHOICES entry is incomplete: {c}"
for g in MECHANICS:
    assert g in GROUP_RANK, f"MECHANICS names unknown group {g}"
for i in FIRST:
    assert i in ids, f"FIRST names unknown {i}"
for g in sum(PRIORITY, []):
    assert g == "*" or g in GROUP_RANK, f"PRIORITY names unknown group {g}"

# topological order, preferring earlier groups, then definition order
pos = {r["id"]: i for i, r in enumerate(ROWS)}
indeg = {r["id"]: len(set(r["deps"])) for r in ROWS}
children = {r["id"]: [] for r in ROWS}
for r in ROWS:
    for d in set(r["deps"]):
        children[d].append(r["id"])
key = lambda i: (GROUP_RANK.index(ids[i]["group"]), pos[i], i)
heap = [key(i) for i in ids if indeg[i] == 0]
heapq.heapify(heap)
order = []
while heap:
    *_, i = heapq.heappop(heap)
    order.append(i)
    for c in children[i]:
        indeg[c] -= 1
        if indeg[c] == 0:
            heapq.heappush(heap, key(c))
assert len(order) == len(ROWS), "dependency cycle: " + ", ".join(i for i in ids if indeg[i] > 0)


def prompt(r):
    if r["kind"] == "question":
        lines = [f"## {r['id']} | {r['title']}", ""]
        for n, o in enumerate(r["options"]):
            lines.append(f"{chr(65 + n)}. {o}" + ("  (recommended)" if n == r["recommended"] else ""))
        if r.get("why"):
            lines += ["", f"Why the recommendation: {r['why']}"]
        return "\n".join(lines)
    out = [f"## {r['id']} | {r['title']}", "", f"**Goal:** {r['goal']}"]
    if r["decisions"]:
        out += ["", "**Decisions this job follows:** " + ", ".join(r["decisions"]) +
                " (answers are listed under 'Decisions made' above when copied from the tracker; if one is unanswered, the job is not free: pick another)."]
    if r["read"]:
        out += ["", "**Read first:** " + "; ".join(f"`{x}`" if "/" in x and " " not in x else x for x in r["read"])]
    if r["do"]:
        out += ["", "**Do:**"] + [f"{n}. {s}" for n, s in enumerate(r["do"], 1)]
    if r["gate"]:
        out += ["", f"**Gate:** {r['gate']}"]
    deps = [d for d in r["deps"] if not d.startswith("Q")]
    if deps:
        out += ["", "**Starts after:** " + ", ".join(deps)]
    return "\n".join(out)


tasks = []
for n, i in enumerate(order, 1):
    r = ids[i]
    t = {"id": i, "order": n, "kind": r["kind"], "title": r["title"], "group": r["group"], "area": r["area"],
         "size": r["size"], "dependsOn": sorted(set(r["deps"]), key=lambda d: pos[d]), "prompt": prompt(r)}
    if r["kind"] == "question":
        t["options"] = r["options"]; t["recommended"] = r["recommended"]; t["agent"] = "markus"
        if r.get("blocks"): t["blocks"] = r["blocks"]
        if r.get("asked_by"): t["askedBy"] = r["asked_by"]
        if i in ANSWERS: t["answer"] = ANSWERS[i]
    else:
        t["decisions"] = r["decisions"]
        if i in NOT_NEEDED: t["notNeeded"] = NOT_NEEDED[i]
    tasks.append(t)

rules = (here / "house-rules.md").read_text(encoding="utf-8").strip()
(here / "tasks.json").write_text(json.dumps({"rules": rules, "tasks": tasks}, indent=1, ensure_ascii=False), encoding="utf-8", newline="\n")

md = ["# Work queue: all rows", "",
      "Generated by `seed.py` from `queue_data.py`. Do not edit by hand. Paste `house-rules.md` above any job prompt.", ""]
cur = None
for t in sorted(tasks, key=lambda t: (GROUP_RANK.index(t["group"]), t["order"])):
    if t["group"] != cur:
        cur = t["group"]; md += [f"# {cur}", ""]
    md += [t["prompt"], ""]
    if t.get("answer"): md += [f"**Markus's answer:** {t['answer']}", ""]
    if t.get("notNeeded"): md += [f"**Not needed, do not start.** {t['notNeeded']}", ""]
    if t.get("decisions"):
        md += ["**Decisions made:**"] + [f"- {d} {ids[d]['title']} → {ANSWERS.get(d, 'NOT ANSWERED: waiting on Markus, do not start')}"
                                         for d in t["decisions"]] + [""]
    md += [f"_Queue position {t['order']} · size {t['size']} · area {t['area']}_", ""]
(here / "jobs.md").write_text("\n".join(md), encoding="utf-8", newline="\n")

dm = ["# Markus's decisions", "",
      "Generated by `seed.py` from `ANSWERS` in `queue_data.py`. Do not edit by hand.", "",
      "| Question | Answer |", "|---|---|"]
dm += [f"| {r['id']} {r['title']} | {ANSWERS.get(r['id'], '**Not answered**')} |" for r in ROWS if r["kind"] == "question"]
dm += ["", "## Jobs these answers rule out", ""] + [f"- **{j}** {ids[j]['title']}. {why}" for j, why in NOT_NEEDED.items()] + [""]
dm += ["## Choices agents made", "", "Follow these like answers. Markus can overrule any of them.", ""]
dm += [f"- **{c['job']}** ({c['date']}) {c['question']} Chose: {c['chose']}. Instead of: {'; '.join(c['instead_of'])}. Why: {c['why']}"
       for c in RUN_CHOICES] or ["None yet."]
dm += [""]
(here / "decisions.md").write_text("\n".join(dm), encoding="utf-8", newline="\n")

from collections import Counter
c = Counter(t["group"] for t in tasks)
print(len(tasks), "rows;", sum(1 for t in tasks if t["kind"] == "question"), "questions")
for g in GROUP_RANK:
    if c[g]: print(f"  {c[g]:3d}  {g}")
