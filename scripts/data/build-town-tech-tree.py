"""Deterministic builder for TW38 town tech tree data.

Reads `docs/gameplay/play-as-civilians.json` and scans `art/buildings/n-1950-*`,
enforces every TW38 gate invariant, and emits:
  - `public/assets/data/town-tech-tree.json`
  - `src/game/townTechData.js` (exact pure-JS ESM mirror, zero bare .json imports)
"""
from collections import deque
import glob
import json
import os
import re

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
SRC_JSON = os.path.join(ROOT, "docs", "gameplay", "play-as-civilians.json")
ART_DIR = os.path.join(ROOT, "art", "buildings")
OUT_JSON = os.path.join(ROOT, "public", "assets", "data", "town-tech-tree.json")
OUT_JS = os.path.join(ROOT, "src", "game", "townTechData.js")

STEP_THRESHOLDS = [
    {"step": 0, "name": "Camp", "buildings": 0, "population": 0, "prevStepPlans": 0},
    {"step": 1, "name": "Village", "buildings": 8, "population": 24, "prevStepPlans": 4},
    {"step": 2, "name": "Small town", "buildings": 12, "population": 45, "prevStepPlans": 4},
    {"step": 3, "name": "Big town", "buildings": 20, "population": 100, "prevStepPlans": 4},
    {"step": 4, "name": "City", "buildings": 60, "population": 300, "prevStepPlans": 4},
]

ROLE_BASE_COST = {
    "home": {"wood": 6, "stone": 2, "bricks": 0, "steel": 0},
    "food": {"wood": 8, "stone": 2, "bricks": 0, "steel": 0},
    "service": {"wood": 8, "stone": 4, "bricks": 2, "steel": 0},
    "work": {"wood": 10, "stone": 6, "bricks": 4, "steel": 0},
    "care": {"wood": 8, "stone": 6, "bricks": 4, "steel": 0},
    "mind": {"wood": 8, "stone": 6, "bricks": 4, "steel": 0},
    "ways": {"wood": 6, "stone": 8, "bricks": 2, "steel": 0},
    "landmark": {"wood": 16, "stone": 20, "bricks": 16, "steel": 8},
}


def compute_cost(step, role):
    base = ROLE_BASE_COST.get(role, ROLE_BASE_COST["service"])
    mult = 1 + step * 0.65
    cost = {
        "wood": max(2, int(round(base["wood"] * mult))),
        "stone": max(1, int(round(base["stone"] * mult))),
        "bricks": int(round(base["bricks"] * max(0, step) * 0.7)) if step >= 1 else 0,
        "steel": int(round((base["steel"] + (step - 1) * 3) * (1 + step * 0.25))) if step >= 2 else 0,
    }
    return cost


def strip_climate(name):
    return re.sub(r"-(desert|snow|alpine)$", "", name)


def climate_of(name):
    if name.endswith("-desert"):
        return "desert"
    if name.endswith("-snow") or name.endswith("-alpine"):
        return "winter"
    return "temperate"


# Extra drawn building art mapped to existing canonical building IDs
EXTRA_ART_TO_BUILDING = {
    "annex-entrance": "town-hospital",
    "bowls-green": "park",
    "bus-stop-shelter": "tram-stop",
    "cruise-terminal": "ferry-port",
    "fishing-smokehouse": "fishing-village",
    "football-field": "sports-ground",
    "harvester-loading-bay": "town-farm",
    "lake-jetty": "wooden-jetty",
    "marina": "ferry-port",
    "marine-fire-police-pier": "coastguard-station",
    "public-toilet": "park",
    "stilt-house-b": "stilt-house",
    "stilt-house-c": "stilt-house",
    "street-market-pitch": "market",
    "street-taxi-rank": "taxi-rank",
    "switching-hall": "telephone-exchange",
    "tennis-court": "sports-ground",
    "war-memorial": "statue-square",
}

PROP_REASON_PREFIXES = [
    ("street-tree-", "Street tree scenery prop"),
    ("plot-", "Back-garden fence and plot dressing prop"),
    ("yard-", "Residential courtyard dressing prop"),
    ("park-", "Park path, planting and furniture prop"),
    ("playground-", "Playground equipment prop"),
    ("paddock-", "Paddock fence and trough prop"),
    ("bazaar-hill-", "Bazaar hill-step and retaining wall prop"),
    ("bazaar-lane-", "Bazaar lane clutter prop"),
    ("bazaar-over-", "Bazaar overhead arch and awning prop"),
]

EXTRA_PROPS = {
    "bazaar-ruined-gap": "Ruined terrace gap visual state",
    "terrace-bombed-gap": "Bombed terrace gap visual state",
    "terrace-bombed-gap-snow": "Bombed terrace gap visual state (winter)",
    "bicycle-shed": "Small roadside bicycle shed prop",
    "parked-bus": "Parked town bus scenery prop",
    "parked-car": "Parked car scenery prop",
    "parked-lorry": "Parked lorry scenery prop",
    "petrol-drum-stand": "Fuel drum stand scenery prop",
}


def map_extra_sprite(bare):
    base = strip_climate(bare)
    if bare in EXTRA_PROPS:
        return ("prop", EXTRA_PROPS[bare])
    if base in EXTRA_PROPS:
        return ("prop", EXTRA_PROPS[base])
    for prefix, reason in PROP_REASON_PREFIXES:
        if base.startswith(prefix):
            return ("prop", reason)
    if base in EXTRA_ART_TO_BUILDING:
        return ("building", EXTRA_ART_TO_BUILDING[base])
    if re.match(r"^bazaar-house-\d+$", base):
        return ("building", "bazaar-house")
    if base.startswith("bazaar-stall-"):
        return ("building", "bazaar-stalls")
    if re.match(r"^(alpine|balcony|brick|canal|plaster)-terrace-\d+$", base):
        if base.startswith("alpine-terrace-"):
            return ("building", "chalet")
        return ("building", "terrace-house")
    return None


def main():
    raw = json.load(open(SRC_JSON, encoding="utf-8"))
    plans_out = []
    plan_by_id = {}
    building_to_plan = {}

    for p in raw["plans"]:
        plan = {
            "id": p["id"],
            "branch": p["branch"],
            "step": p["step"],
            "name": p["name"],
            "needs": list(p["needs"]),
            "why": p["why"],
            "learningPoints": p["step"] + 1,
            "buildings": list(p["buildings"]),
        }
        plans_out.append(plan)
        plan_by_id[plan["id"]] = plan
        for bid in plan["buildings"]:
            assert bid not in building_to_plan, f"Duplicate building {bid} in plans"
            building_to_plan[bid] = plan["id"]

    # Build building records
    buildings_out = {}
    art_owner = {}

    def attach_art(bid, bare, allow_shared=False):
        if bare in art_owner and art_owner[bare] != bid:
            if not allow_shared:
                raise AssertionError(f"Art {bare} claimed by both {art_owner[bare]} and {bid}")
        else:
            art_owner[bare] = bid
        rec = buildings_out[bid]
        if bare not in rec["art"]:
            rec["art"].append(bare)
        clim = climate_of(bare)
        rec["climateArt"].setdefault(clim, [])
        if bare not in rec["climateArt"][clim]:
            rec["climateArt"][clim].append(bare)

    for b in raw["buildings"]:
        bid = b["id"]
        pid = b["plan"]
        assert pid in plan_by_id, f"Building {bid} references unknown plan {pid}"
        assert building_to_plan.get(bid) == pid, f"Building {bid} plan mismatch: {pid} vs {building_to_plan.get(bid)}"
        plan = plan_by_id[pid]
        buildings_out[bid] = {
            "id": bid,
            "plan": pid,
            "branch": plan["branch"],
            "step": plan["step"],
            "role": b["role"],
            "jobs": b["jobs"],
            "cost": compute_cost(plan["step"], b["role"]),
            "art": [],
            "climateArt": {},
        }
        for a in (b.get("art") or []):
            bare = a[len("n-1950-"):] if a.startswith("n-1950-") else a
            attach_art(bid, bare, allow_shared=(bid == "industrial-estate" and bare == "small-water-works"))

    # Scan all drawn n-1950-* directories
    drawn_dirs = sorted(os.path.basename(d) for d in glob.glob(os.path.join(ART_DIR, "n-1950-*")))
    props_out = []
    props_seen = set()

    for full in drawn_dirs:
        bare = full[len("n-1950-"):]
        if bare in art_owner:
            continue
        base = strip_climate(bare)
        if base in art_owner:
            attach_art(art_owner[base], bare)
            continue
        if bare in buildings_out:
            attach_art(bare, bare)
            continue
        if base in buildings_out:
            attach_art(base, bare)
            continue
        mapped = map_extra_sprite(bare)
        assert mapped is not None, f"Unmapped drawn civilian art directory: {full}"
        kind, val = mapped
        if kind == "building":
            assert val in buildings_out, f"Extra art {bare} points to unknown building {val}"
            attach_art(val, bare)
        else:
            if bare not in props_seen:
                props_seen.add(bare)
                props_out.append({"id": bare, "reason": val})

    # Also ensure every prop in play-as-civilians.json is listed
    for pr in raw.get("props", []):
        bare = pr if isinstance(pr, str) else pr["id"]
        if bare not in props_seen:
            props_seen.add(bare)
            props_out.append({"id": bare, "reason": EXTRA_PROPS.get(bare, "Civilian scenery prop")})

    # Invariant checks (TW38 gate)
    # 1. Every building in plans exists in buildings_out
    for pid, plan in plan_by_id.items():
        for bid in plan["buildings"]:
            assert bid in buildings_out, f"Plan {pid} lists missing building {bid}"

    # 2. No plan needs a plan of a later step
    for plan in plans_out:
        for need in plan["needs"]:
            assert need in plan_by_id, f"Plan {plan['id']} needs unknown plan {need}"
            assert plan_by_id[need]["step"] <= plan["step"], (
                f"Plan {plan['id']} (step {plan['step']}) needs later-step plan {need}"
            )

    # 3. Every plan is reachable from step-0 plans with no needs
    reached = set(p["id"] for p in plans_out if not p["needs"])
    q = deque(reached)
    while q:
        q.popleft()
        for p in plans_out:
            if p["id"] not in reached and all(n in reached for n in p["needs"]):
                reached.add(p["id"])
                q.append(p["id"])
    assert len(reached) == len(plans_out), f"Unreachable plans: {set(plan_by_id) - reached}"

    # 4. Every (branch, step) pair has at least 1 building
    for branch in raw["branches"]:
        for step in range(len(raw["steps"])):
            count = sum(1 for p in plans_out if p["branch"] == branch and p["step"] == step and p["buildings"])
            assert count >= 1, f"Branch {branch} step {step} has no building"

    # 5. Every drawn n-1950-* dir is covered exactly once
    covered = set(art_owner.keys()) | props_seen
    missing = [d for d in drawn_dirs if d[len("n-1950-"):] not in covered]
    assert not missing, f"Missing drawn n-1950-* dirs: {missing[:10]}"

    result = {
        "steps": STEP_THRESHOLDS,
        "branches": raw["branches"],
        "plans": plans_out,
        "buildings": [buildings_out[k] for k in sorted(buildings_out.keys())],
        "props": sorted(props_out, key=lambda x: x["id"]),
    }

    os.makedirs(os.path.dirname(OUT_JSON), exist_ok=True)
    with open(OUT_JSON, "w", encoding="utf-8", newline="\n") as f:
        json.dump(result, f, indent=4)
        f.write("\n")

    with open(OUT_JS, "w", encoding="utf-8", newline="\n") as f:
        f.write("/**\n")
        f.write(" * TW38 — Pure-JS mirror of `public/assets/data/town-tech-tree.json`.\n")
        f.write(" * Generated by `scripts/data/build-town-tech-tree.py`.\n")
        f.write(" * ZERO bare `.json` ESM imports so HeadlessMatchRunner runs cleanly.\n")
        f.write(" */\n")
        f.write("export const TOWN_TECH_TREE = ")
        json.dump(result, f, indent=4)
        f.write(";\n")

    print(
        f"OK: {len(plans_out)} plans, {len(buildings_out)} buildings, "
        f"{len(art_owner)} building sprites, {len(props_out)} props, "
        f"{len(drawn_dirs)} drawn n-1950-* dirs covered."
    )


if __name__ == "__main__":
    main()
