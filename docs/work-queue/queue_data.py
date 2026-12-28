"""Source of truth for the work queue.

Every row is defined here. Run `python3 seed.py` to regenerate jobs.md and tasks.json.
Row kinds:
  question  - one decision for Markus, multiple choice (options + recommended index)
  job       - a paste-ready agent prompt
"""
from roster_1950 import BUILDINGS_1950, SHARED_1950, UNITS_1950  # noqa: E402

ROWS = []


def Q(id, title, options, rec=0, why="", deps=(), group="Questions", area="decision", blocks=(), asked_by=""):
    """A decision for Markus (agent "markus"). blocks: row ids that wait on the answer; seed.py adds this
    question to their deps and decisions. asked_by: the PR or job that raised it."""
    ROWS.append(dict(id=id, kind="question", agent="markus", group=group, title=title, area=area,
                     size="-", deps=list(deps), options=list(options), recommended=rec, why=why,
                     blocks=list(blocks), asked_by=asked_by))


def J(id, title, group, area, size, deps=(), goal="", read=(), do=(), gate="", decisions=()):
    ROWS.append(dict(id=id, kind="job", group=group, title=title, area=area, size=size,
                     deps=list(deps) + [d for d in decisions if d not in deps],
                     goal=goal, read=list(read), do=list(do), gate=gate, decisions=list(decisions)))


# ---------------------------------------------------------------- Questions
Q("Q01", "What setting should the game have?",
  ["Near-future military (2040s, realistic hardware)", "Far-future sci-fi (energy weapons, hover units)",
   "Alternate-history dieselpunk (1950s tech gone wild)", "Post-collapse salvage world"],
  0, "Near-future reads instantly to RTS players and keeps unit roles obvious.")
Q("Q02", "How different should the two factions play?",
  ["Shared core roster, 3-4 unique units each", "Fully asymmetric rosters and mechanics",
   "Mirrored rosters, cosmetic differences only"],
  0, "Shared core keeps balance and art workload manageable; unique units give identity.")
Q("Q03", "How many factions at launch?", ["Two", "Three"], 0, "Two halves the art and balance work for the first release.")
Q("Q04", "What identity should Faction A have?",
  ["Heavy armour and fortification: slow, tough, expensive", "High-tech precision: fragile, long range, shields",
   "Mass and numbers: cheap swarms, fast production"], 0)
Q("Q05", "What identity should Faction B have?",
  ["Speed and stealth: raiders, hit-and-run, cloaking", "Mass and numbers: cheap swarms, fast production",
   "High-tech precision: fragile, long range, shields"], 0)
Q("Q06", "How should faction, unit and building names be picked?",
  ["Claude proposes 3 name sets after setting and identities are chosen; I pick", "I'll write the names myself",
   "Keep role names (e.g. Light Tank) and only name the factions",
   "Named faction units and buildings per era mapped onto stable internal role ids"], 3, deps=["Q01", "Q04", "Q05"])
Q("Q07", "What is the harvestable resource?",
  ["Glowing crystal fields", "Ore / mineral deposits", "Energy wells (fixed points)", "Salvage scrap fields"], 1,
  "Ore is the clearest read and avoids looking like the classic glowing crystal.")
Q("Q08", "Should resource fields regrow?",
  ["Yes, slowly, from seed nodes", "No, finite fields push expansion", "Both: some fields regrow, rich ones don't"], 2)
Q("Q09", "Which camera view?", ["Top-down (straight down)", "Three-quarter oblique (classic RTS)", "Isometric diamond"], 1,
  "Three-quarter view shows unit silhouettes best and works with rotation-based facings.")
Q("Q10", "Which art style?",
  ["Clean painted hi-res 2D", "Chunky pixel art", "Flat vector with bold shapes", "Pre-rendered low-poly 3D to sprites"], 0,
  deps=["Q09"])
Q("Q11", "Where should the command interface sit?",
  ["Classic right-hand sidebar with build tabs", "Bottom command card (modern RTS)", "Minimal: floating build wheel"], 0)
Q("Q12", "Should there be air units?", ["No air units at launch", "Limited air: a few aircraft from an airfield", "Full air layer with AA counters"], 1)
Q("Q13", "Should there be naval units?", ["No", "Later, after launch", "Yes, in the base game, with a naval yard and a pier"], 0)
Q("Q14", "Should there be superweapons?", ["No", "One per faction, toggle in skirmish setup", "One per faction, always on"], 1)
Q("Q15", "Can vehicles crush infantry?", ["Yes", "No"], 0)
Q("Q16", "Should there be a power system?", ["Yes: low power slows production and disables defences", "No power system"], 0)
Q("Q17", "How deep is the tech tree?", ["Three tiers", "Two tiers", "Four tiers"], 0)
Q("Q18", "Is there a unit cap?", ["No cap", "Hard population cap", "Soft cap: upkeep reduces income"], 2)
Q("Q19", "What map sizes?", ["Small 64, medium 96, large 128 tiles", "Medium 96 and large 160 only", "One size per player count"], 0)
Q("Q20", "Where do maps come from?", ["Generated only", "Generated plus a hand-made map editor", "Hand-made only"], 1)
Q("Q21", "Which map biomes at launch?", ["Temperate only", "Temperate and desert", "Temperate, desert and winter"], 1)
Q("Q22", "How many players per match?", ["1v1 only", "Up to 4", "Up to 8"], 1)
Q("Q23", "Teams and alliances?", ["Free-for-all only", "Teams set in the lobby", "Teams plus in-game alliances"], 1)
Q("Q24", "What wins a match?", ["Destroy all enemy buildings", "Destroy everything", "Destroy the enemy HQ", "Pick per match"], 3)
Q("Q25", "How many AI difficulty levels?", ["Easy / Normal / Hard", "Easy / Normal / Hard / Brutal (cheats)", "One adaptive level"], 1)
Q("Q26", "Default game speed?", ["Classic pace (slow)", "Medium", "Fast", "Adjustable in setup, medium default"], 3)
Q("Q27", "Unit veterancy?", ["Three ranks", "Five ranks", "None"], 0)
Q("Q28", "How should unit learning (ML) work?",
  ["Offline-trained models shipped with the game", "Live learning during a match", "Offline base plus light live adaptation"], 2,
  "Offline keeps CPU cost and multiplayer determinism under control; live adaptation adds the 'units get smarter' feel.")
Q("Q29", "How should players see that units have learned?",
  ["Rank badge only", "Badge plus a small 'learned' glow and per-unit stats tooltip", "Hidden, felt in behaviour only"], 1)
Q("Q30", "What can the Ollama advisor do?",
  ["Advice text only", "Advice plus one-click 'do it' build orders", "Also drives the AI opponent's strategy"], 1)
Q("Q31", "Where does Ollama run?", ["On the player's machine (localhost)", "On a project server", "Either, configurable"], 2)
Q("Q32", "Multiplayer netcode model?", ["Deterministic lockstep", "Server-authoritative state sync"], 0,
  "Lockstep sends only commands, so hundreds of units cost almost no bandwidth.")
Q("Q33", "How is multiplayer hosted?", ["Self-hosted Node/Colyseus server", "Managed cloud (e.g. Colyseus Cloud, Fly.io)", "Peer-to-peer WebRTC with a small signalling server"], 1)
Q("Q34", "How do players find matches?", ["Lobby codes only", "Public lobby list", "Lobby list now, ranked matchmaking later"], 2)
Q("Q35", "Do players need accounts?", ["No, guest names", "Optional sign-in (GitHub/Google)", "Required accounts"], 0)
Q("Q36", "Which platforms?", ["Desktop browsers only", "Desktop plus tablet touch", "Desktop plus a packaged desktop app"], 0)
Q("Q37", "Where does music come from?", ["Commissioned original tracks", "Royalty-free licensed tracks", "AI-generated with a clear licence", "Procedural / adaptive"], 1)
Q("Q38", "Unit voice acknowledgements?", ["Recorded voice lines", "Text-to-speech generated lines", "No voices, sound effects only"], 1)
Q("Q39", "How is the game released?", ["Free and open source", "Free, closed source", "Paid"], 0)
Q("Q40", "Where is it hosted for players?", ["GitHub Pages", "itch.io", "Own domain"], 1)
Q("Q41", "Fog of war style?", ["Black shroud for unexplored plus grey fog for out of sight", "Grey fog only (map layout visible)"], 0)
Q("Q42", "Can I force-push the repo to purge EA files from history?", ["Yes, go ahead", "No, leave history as is", "Make a fresh repo instead"], 0, deps=["F02"])
Q("Q43", "Unit movement extras?", ["Waypoints (shift-queue) only", "Formations only", "Both"], 2)
Q("Q44", "Languages?", ["English only", "English, with text ready for translation"], 1)
Q("Q45", "Tutorial?", ["None", "Short interactive tutorial skirmish", "Tooltips and hints only"], 1)
Q("Q46", "How do repairs work?", ["Repair button on buildings", "Engineer unit repairs", "Both, plus a repair bay for vehicles"], 2)
Q("Q47", "Can engineers capture enemy buildings?", ["Yes", "No"], 0)
Q("Q48", "Neutral tech buildings on maps (capturable bonuses)?", ["Yes", "No"], 0)
Q("Q49", "Roster size per faction?",
  ["About 12 units and 12 buildings", "About 8 and 8", "About 16 and 14",
   "Full asymmetric two-era rosters (~33-39 units and ~22-25 buildings per faction, plus civilian towns)"], 3)
Q("Q50", "Which agent runs the jobs?", ["Claude Code", "Jules", "Mix: Claude Code for code, Jules for batch jobs"], 0)
Q("Q51", "Interface colour theme?", ["Dark military console", "Clean light HUD", "Faction-coloured: each faction skins the HUD"], 2, deps=["Q04", "Q05"])
Q("Q52", "How many facing directions for units?", ["8", "16", "32"], 1, deps=["Q09", "Q10"])
Q("Q53", "What identity should Faction C have?",
  ["Precision physics & crystal energetics (no Tesla coils): 1950s GEC early computers/batteries/guided weapons; 2050 GOS uncrewed rail, LINAC particle-beam & HPM machines",
   "Air power: airships, gunships and paratroops; weak on the ground",
   "Massed numbers: cheap infantry and light vehicles in waves", "Two factions at launch, add a third later"],
  0, "Fits both eras' realism rules and is clearly different from A and B. The story replaced coils and lightning weapons: Geneva is precise, chemical and first with computers (Markus, 27 Dec 2026: 'it doesn't work as a big electrical zapping machine that is unrealistic', and 'use the story as the source of truth').", deps=["Q03"])
Q("Q54", "What replaces the legs on Faction C's 11 walking machines?",
  ["Hover", "Tracks", "Wheels", "Ordinary wheels, tracks and wings (no legs and no pods)"], 3,
  "Markus ruled out walking machines on 26 Dec 2026 and pods on 27 Dec 2026: ordinary wheels, tracks and wings across the Syndicate roster.")

BIG_BUILDINGS = ["B01", "B04", "B06", "B08"]  # HQ, refinery, vehicle factory, repair bay
Q("Q55", "How much room do the bigger vehicles take on the map?",
  ["Real size: they need wide gaps", "Drawn big, move like a tank", "In between: 2 tiles wide at most"], 2,
  "Markus's new sizes make the builder about 4 x 2.5 tiles. Picture: https://github.com/zvirb/comandind/blob/pr-screenshots/SZ01/new-sizes.png")
Q("Q56", "How big should the HQ, factory and refinery be?",
  ["Grow a lot: HQ and factory 5x5, refinery 4x4", "Keep them at 3x3"], 0,
  "At 3x the builder is longer than the 3x3 headquarters it unpacks into and the 3x3 factory that makes it.",
  blocks=[f"G{f}-{b}" for f in "ABC" for b in BIG_BUILDINGS]
         + [f"{k}{f}-W{i:02d}" for k in "GS" for f in "ABC" for i, b in enumerate(BUILDINGS_1950[f], 1)
            if b and b["covers"] in ("hq", "refinery", "factory", "repair")])
Q("Q57", "Which way does a campaign map grow?",
  ["Each mission picks the direction, and the map doubles", "Always the same direction"], 0,
  "The story decides where the front moves. Width and height both double, so a square map stays square (Markus, 27 Dec 2026; before that each mission added one area to one side).", blocks=["CM02"])
Q("Q58", "What carries over to the next campaign mission besides buildings?",
  ["Only buildings", "Veterans and part of the stockpile", "Everything that survived"], 0, "", blocks=["CM01"])

Q("Q59", "How do players meet the eight resources in a match?", ["Unlock them with the tech tiers", "All eight from the start"], 0,
  "Start with food, concrete, steel and dirty energy. Diesel, copper, crystal and clean energy matter as players climb the four tiers (Q17).")

Q("Q60", "How big should the first campaign be?", ["Three campaigns of 4 missions", "One campaign, one faction"], 0,
  "Each faction tells its side of the 1950s war: 12 missions.")

Q("Q61", "How large is the first campaign mission?", ["128 x 128 tiles", "Very large: 256 x 256 tiles", "512 x 512 tiles"], 0,
  "Campaign maps double from here (Q57): 128, 256, 512 and 1024 tiles a side. A main tank crosses mission 1 in about 3 minutes and mission 4 in about 24.")

Q("Q62", "Which resources should always lie in strip mines?",
  ["Steel, copper and concrete", "Those three plus diesel", "Everything except food"], 0,
  "Metals and stone are dug from seams. Diesel bubbles up from a seep, and crystals and wheat stay in open fields.", blocks=["HM06"])

Q("Q63", "Can an unpacked mine pack up and move to another seam?", ["Yes, it packs up like the builder", "No, it stays once unpacked"], 1,
  "Choosing a spot is final, for mines and for oil rigs. When a seam runs out the mine is spent, and you build a new one for the next seam; to tap another oil seep you build another rig. Both run off-grid.", blocks=["EC13"])

Q("Q68", "How should player-built Oil Rigs work on land and water?",
  ["Mobile Drilling Rig unpacks on land seeps (Metal Truck hauls); amphibious Hover-Barge Rig unpacks on marine seeps (Hover-Tanker Barge hauls)",
   "Placed as buildings directly on seeps",
   "Neutral capturable Oil Derricks only"], 0,
  "Keeps solid strip-mine seams (mobile-mine) distinct from liquid oil extraction (oil-rig on land, offshore-oil-rig and tanker-barge on water), with burning oil-slick hazards when destroyed.",
  blocks=["EC16", "HM08"])

Q("Q69", "How should Plastics and Helium fit into the economy and Oil Rig tech tree?",
  ["Full Tier 3 commodities: Petrochemical Plant cracks diesel into plastics and researches 6 oil techs; Oil Rig separators co-extract helium",
   "Track plastics and helium only as sub-ledger tech upgrades"], 0,
  "Expands the economy to 10 resources (8 commodities + 2 energies + smog) unlocked cleanly with the tech tiers (Q59).",
  blocks=["EC15", "EC17"])

Q("Q70", "How should strip mine pits be shaped and sized?",
  ["Organic, variable-shape terraced terrain excavations (minimum 12x12 tiles) holding the seams",
   "Fixed 10x10 square pits"], 0,
  "Minimum 12x12 up to ~20x28 canyons/basins with 1-3 wide (>=4-tile) haul ramps so two 2x trucks pass cleanly and multiple or rival mines share one pit environment.",
  blocks=["HM07"])

Q("Q71", "How does Tier 1 mining avoid a steel/concrete soft-lock before the first Vehicle Factory?",
  ["Start with 1 free Mobile Mine and 1 Metal Truck alongside the MCV, plus 40 concrete and 35 steel",
   "Only raise starting stockpile resources"], 0,
  "At 30 concrete / 25 steel, Power -> Refinery -> Factory leaves only 6 steel, which cannot afford both a mobile mine and a metal truck.",
  blocks=["EC15"])

# Q72-Q78: decision cards in the project thread "Grill me on the game plan", 27 Dec 2026
Q("Q72", "How long should a normal match against one opponent last?",
  ["About 20 to 30 minutes", "About 45 to 60 minutes", "Two hours or more"], 1,
  "A main tank needs about 6 minutes to cross the map, and railways and fuel supply only pay off in a longer match.")
Q("Q73", "What should fill a match of two hours or more?",
  ["Many bases and fronts", "A slow climb through the tiers", "Hard-to-kill bases"], 0,
  "The slow climb means about 30 minutes per tier: early tanks matter for longer, and superweapons and the biggest units only come at the end.")
Q("Q74", "What must a player do to reach the next tier?",
  ["Research it with resources", "Hold key places on the map", "Wait for the clock"], 0,
  "A lab spends a large pile of materials over several minutes. A bigger economy climbs faster, so raiding mines slows a rival.")
Q("Q75", "When do players on maps with a sea get their first ships?",
  ["Basic ships from the start", "Keep ships in tier 2", "Landing craft only at first"], 0,
  "Gunboat, landing craft and naval yard are tier 1 on every map with a sea. Frigates and cruisers still come in tiers 3 and 4.", blocks=["NV01"])
Q("Q76", "What do your other bases do while you fight elsewhere?",
  ["Follow a standing order you set", "Only what you click", "Run by a computer commander"], 0,
  "Tell each base to defend, supply or build up. It repairs, refuels and replaces losses by itself, but never expands or attacks.")
Q("Q77", "Which superweapons does the 1950s game have?",
  ["A different 1950s weapon per side", "The atom bomb for all three", "An ion cannon, a nuclear missile and an arc storm"], 0,
  "UN: an atom bomb dropped by a bomber you can shoot down (plus the Tier 4 railway gun). Front: a rocket that spreads crystal gas. Geneva: a missile that splits into darts which each hit one building, tank or soldier, and leaves crystal behind (Markus, 27 Dec 2026; before that an arc storm and a chemical shockwave).", blocks=["C10"])
Q("Q78", "What happens when someone must leave a long online match?",
  ["Save it and resume together", "A computer player takes over", "They lose"], 0,
  "The match is saved on every player's computer, and the same lobby code picks it up another day. If one drops out, the rest can vote to go on.")

# Q79: asked in the project thread "Brainstorm new ways to win", 27 Dec 2026. Page: https://claude.ai/artifact/Vc4gJbVmkY474Yx3Lge3VK
Q("Q79", "Which new ways to win does the game get?",
  ["Everything but Cut off", "All six, with Cut off", "Only the ones every side shares", "None yet"], 1,
  "Hold the junctions, Win the towns, and one win of its own per side. Cut off (starve every rival base of power and diesel) is not one of them.",
  blocks=["GM04", "GM06", "GM07", "GM08", "GM09", "GM10"])

# Q80: Markus in chat, 27 Dec 2026 ("I want to make the superweapon of the syndicate throwing rocks...")
Q("Q80", "What is the 2050 Syndicate's (GOS) superweapon?",
  ["Throw an asteroid down: destroys enemies and creates a new resource mine",
   "Orbital Resonance Lance (sweeping mirror beam)",
   "Arc storm"], 0,
  "The Syndicate wants more mining resources, so its Tier 4 Orbital Asteroid Uplink steers a captured mineral asteroid down onto the target, crushing enemy forces in the blast zone and cracking open a fresh steel-and-copper strip-mine seam for Mobile Mines (Markus, 27 Dec 2026).",
  blocks=["SY18", "EX08", "EX11", "AI15"])

# Q81-Q85: Markus in chat, 27 Dec 2026 ("Ask questions to resolve blockers")
Q("Q81", "Where should MP10 and R08 target for the self-hosted multiplayer server?",
  ["Ship a self-hosted Docker/Compose server + configurable wss:// server URL in settings (CI tests locally; no paid host needed until you point a domain at it)",
   "Deploy to Markus's own machine/homelab behind a reverse proxy or Cloudflare Tunnel",
   "Deploy to a managed cloud container host (Fly.io, Render or Railway)"], 0,
  "GitHub Pages (Q40) only hosts static HTTPS files; testing the container locally in CI with a configurable wss:// URL unblocks MP10 and R08 without paid cloud hosting.",
  blocks=["MP10", "R08"])
Q("Q82", "Where should crash diagnostics (R05) and post-match balance summaries (R11) go?",
  ["Local export only: remove network crash/telemetry submission from R05 and R11 completely",
   "Zero-server downloadable JSON + pre-filled GitHub Issue link, plus optional webhook",
   "Self-hosted collector endpoint / Cloudflare Worker",
   "Sentry free developer tier (opt-in)"], 0,
  "Strictest privacy and zero backend dependency: diagnostics and balance summaries stay on the player's machine unless they choose to save and share a file (Markus, 27 Dec 2026).",
  blocks=["R05", "R11", "QA12"])
Q("Q83", "Which open-source licence applies to the repository (R03, QA12)?",
  ["MIT License",
   "Apache License 2.0",
   "GNU GPL v3.0"], 0,
  "Permissive, simple and matches QA12's CI dependency licence check (Markus, 27 Dec 2026).",
  deps=["Q39"], blocks=["R03", "QA12"])
Q("Q84", "How should the QA05 playtest round gate R10 (v1.0-rc Gold Master)?",
  ["Have agents build the in-game feedback/replay export & playtest checklist in QA05, and move human playtest sign-off to Markus's manual v1.0.0 release approval alongside R10",
   "Keep QA05 as a hard 5-person human gate blocking R10",
   "Replace the 5-person gate in QA05 with automated AI soak runs plus solo review"], 0,
  "Lets autonomous agents finish QA05 and run R10's automated verification suite while keeping real human playtest approval with Markus at v1.0.0 tag sign-off.",
  blocks=["QA05", "R10"])
Q("Q85", "How should GitHub Pages deploys (R01, R06) and the 2050 era toggle (EX01, R12) work?",
  ["Auto-deploy every master merge to GitHub Pages (with the 2050 era selectable and badged 'Preview' until R12 passes), and cut semver git tags for v1.0.0 / v2.0.0",
   "Deploy to live GitHub Pages only on release tags approved by Markus",
   "Auto-deploy master to GitHub Pages for 1950s, hiding the 2050 era toggle until R12 passes"], 0,
  "Keeps the live GitHub Pages build always current with master, lets players try 2050 early with a clear Preview badge, and uses semver tags for Gold Master milestones and instant rollback.",
  deps=["Q40"], blocks=["EX01", "R01", "R06", "R10", "R12"])

Q("Q64", "May units with strong emotions disobey your orders?", ["Only when they panic", "Yes, any strong emotion", "Never"], 0,
  "A terrified unit runs for cover for a few seconds, then obeys again. Angry, proud and loyal units always obey.", blocks=["EM04"])

Q("Q65", "How should you see what a unit feels?",
  ["Mood badge above the unit", "Coloured ring on the ground", "Body language only"], 0,
  "The badge is the only one where all four feelings are easy to tell apart at normal game size. Picture: docs/gameplay/how-feelings-show.png",
  blocks=["EM07", "GU-MOOD"])

Q("Q66", "Does \"no mutants\" also rule out Visceroids, the blobs that Tiberium turns people into?",
  ["Yes, take them out", "Keep them as wild creatures nobody controls", "Keep them, and let Geneva tame them"], 0,
  "In the original game they are people changed by Tiberium, so they are mutants too.",
  blocks=["U18", "GN-U01", "SN-U01"], asked_by="F17")
Q("Q67", "Who replaces the mutant sniper as Geneva's hero?",
  ["A human sniper with a long-range rifle", "A scientist who shuts down enemy vehicles and buildings", "No hero for Geneva"], 0,
  "It keeps the same job on the battlefield without a mutant, matching Geneva's 1950s precision-chemistry doctrine.",
  blocks=["GC-V07", "SC-V07"], asked_by="F17")

# ---------------------------------------------------------------- Foundation
J("F01", "Fix the build and boot to an empty game scene", "Foundation", "index.html, src/index.js", "S",
  goal="`npm run build` passes and New Game opens a clean, empty game scene instead of the rotating test squares.",
  read=["index.html (inline module script near line 200)", "src/index.js", "src/rendering/TestSprites.js"],
  do=["Remove the dynamic import of `/manual-texture-test.js` from index.html.",
      "Remove TestSprites, the 1/2/0 stress keys and `createCnCTestUnits()` from src/index.js; keep world, systems, camera, input, menu.",
      "Hide the Navigation Settings panel and Secure Error badge unless `?debug=1`.",
      "Clamp wheel zoom to sensible min/max.", "Make `npm run build` and `npm run preview` work."],
  gate="Build passes; New Game shows an empty scene with no console errors; screenshot in PR.")
J("F02", "Remove EA files and C&C names from the tree (placeholder ids)", "Foundation", "public/assets, src", "M", ["F01"],
  goal="Nothing in the current tree is EA / C&C material. Factions become `factionA`/`factionB`, the resource `resource`, units use role ids, so real names can drop in later from config.",
  do=["Delete public/assets/cnc-extracted, sprites/cnc-shp-files, sprites/cnc-png, sprites/cnc-converted, assets/extracted, src/utils/MixFileExtractor.js and the *_SUCCESS / extraction guide markdown files.",
      "Replace public/assets/cnc-data/*.json with public/assets/data/ placeholders keyed by role id (see roster rows).",
      "Rename CnCAssetLoader to GameDataLoader; remove gdi/nod/tiberium/mammoth/obelisk/orca/mcv strings everywhere.",
      "Remove OpenRA map extraction code paths.", "Render units/buildings as coloured placeholder shapes until graphics rows land."],
  gate="`grep -riE \"gdi|\\bnod\\b|tiberi|mammoth|obelisk|orca|mcv|westwood\" src public` returns nothing; build passes; PR lists deleted paths. No history rewrite here.")
J("F03", "Purge EA files from git history", "Foundation", "git history", "S", ["F02"], decisions=["Q42"],
  goal="EA files are gone from every commit of the public repo.",
  do=["Fresh mirror clone; `git filter-repo --invert-paths` with the F02 path list.", "Verify `git log --all -- <paths>` is empty; record size before/after.",
      "Force-push all branches and tags; list branches that need rebasing."],
  gate="No purged path in any commit; master builds.")
J("F04", "Prune repo clutter", "Foundation", "repo root, docs, tests", "S", ["F02"],
  goal="The repo holds the game, its tests and docs only.",
  do=["Delete evidence-collection (21 MB), quick-evidence, jules-scratch, UnifiedWorkflow, generated docs/evidence|validation|reports, demo-map-generation.html, standalone HTML test pages, unused src/test frameworks and src/examples.",
      "Remove unused deps (matter-js, puppeteer, adm-zip, node-fetch if unused).", "Rewrite README: what it is, run, controls, status, link to this queue."],
  gate="Build and tests pass; tracked file count before/after in PR.")
J("F05", "Fix or delete the failing test suites", "Foundation", "tests, src/**/__tests__", "S", ["F01"],
  goal="`npx jest` is green. Today all 9 suites fail (64 of 223 tests), mostly tests calling methods that no longer exist (e.g. `gameLoop.tick`, `calculator.updateRewardHistory`).",
  do=["Per suite: fix if it covers code the game uses, delete if the code is dead; list each decision.", "Use fake timers so the GameLoop suite stops taking 60 s."],
  gate="`npx jest` green in under 60 s.")
J("F06", "CI on every PR", "Foundation", ".github/workflows", "S", ["F05"],
  goal="GitHub Action runs install, lint, build and tests on every PR.",
  do=["Node 20, `npm ci` with browser downloads skipped, `npm run lint`, `npm run build`, `npx jest`.", "Fix or narrow lint so it passes."],
  gate="CI green on the PR.")
J("F07", "Scene manager: menu, setup, game, results", "Foundation", "src/core, src/ui/MainMenu.js", "M", ["F01"],
  goal="One scene manager switches between Main menu, Skirmish setup, Loading, Game and Results, cleaning up each scene's objects and listeners.",
  do=["Scene interface: enter(params), update(dt), exit().", "Move game init out of src/index.js into GameScene.", "Leak check: entering/leaving the game 10 times keeps memory flat."],
  gate="Unit test for scene transitions; memory check in PR.")
J("F08", "Data-driven config with schema validation", "Foundation", "public/assets/data, src/data", "M", ["F02"],
  goal="Units, buildings, weapons, armour and factions load from JSON validated against schemas, so balance changes never need code changes.",
  do=["JSON schemas for unit, building, weapon, armour, faction, rules.", "Loader that validates at startup and shows a readable error.", "Hot reload of data files in dev."],
  gate="Tests: valid data loads, each broken field gives a clear error.")
J("F09", "Sprite pipeline: source art to packed atlases", "Foundation", "scripts, src/rendering/TextureAtlasManager.js", "M", ["F02"],
  goal="Art in `art/` (layered sources or PNG frames) is packed into atlases with JSON frame data by one command, and TextureAtlasManager loads them by unit/building id.",
  do=["`npm run atlas` packs frames per sprite id (facings x animations).", "Team-colour mask channel supported.", "Missing art falls back to a visible placeholder with the id written on it."],
  gate="Test atlas of 2 placeholder units loads and animates; build size reported.")
J("F10", "Remove debug overlays and noisy logging from the default build", "Foundation", "src/utils, index.html", "S", ["F01"],
  goal="Players see no developer overlays; developers get them with `?debug=1`.",
  do=["Gate SecureErrorDisplay, navigation panel, performance HUD behind debug.", "Replace console spam with a leveled logger."],
  gate="Clean console on a normal boot.")
J("F11", "Developer cheat console", "Foundation", "src/dev", "S", ["F07"],
  goal="Backtick opens a console in debug builds: spawn unit, add credits, reveal map, instant build, set speed, win/lose.",
  gate="Each command has a test or a GIF in the PR.")
J("F12", "Add Faction C to the game data", "Foundation", "public/assets/data", "S", ["F08", "F11"], decisions=["Q03", "Q53"],
  goal="`factionC` exists as a placeholder everywhere `factionA` and `factionB` do: ids, factions.json, schemas, placeholder colour, the cheat console's faction argument.",
  gate="Schema valid; tests cover three factions; `spawn main-tank 1 c` works in the cheat console.")
# F13-F16: follow-ups agents asked about in PRs #15, #16 and #23 that were never answered; Markus chose "queue it" on 19 Dec 2026.
J("F13", "Rename the map generator's tile ids and OpenRA test group", "Foundation", "src/mapgen", "S", ["F02"],
  goal="`src/mapgen` uses its own tile id scheme instead of the classic-game ids (S01, D01, TI1 and so on), and nothing in it says OpenRA. Raised in PR #15.",
  do=["Define original tile ids (e.g. `grass-1`, `sand-1`, `resource-1`) in one place and use them across AutoTiler, WaveFunctionCollapse, ResourcePlacer, SymmetricGenerator, AdvancedMapGenerator, MLMapQualityEvaluator, example.js and the READMEs.",
      "Rename or remove the 'OpenRA compatibility' test group in `src/mapgen/tests/MapGenerationTests.js`."],
  gate="`grep -rniE \"openra|\\bTI[0-9]|\\bS0[0-9]|\\bD0[0-9]\" src` returns nothing; map generator tests pass; build passes.")
J("F14", "Delete the old validation and phase-10 deploy scripts, then puppeteer", "Foundation", "scripts, package.json", "S", ["F04"],
  goal="Dead scripts that check evidence folders F04 deleted are gone, and so is the dependency only they used. Raised in PR #16.",
  do=["Delete `scripts/validation/` and `scripts/deployment/*phase10*`, and any npm scripts that call them.",
      "Remove `puppeteer` from package.json if nothing else imports it; update package-lock.json with `npm install --package-lock-only`."],
  gate="`grep -rn puppeteer --exclude-dir=node_modules .` finds nothing outside the lock history; npm ci, build and jest pass; PR lists deleted paths.")
J("F15", "Move playwright to devDependencies", "Foundation", "package.json", "S", ["F04"],
  goal="`playwright` is a test tool, not something the game ships with. Raised in PR #16.",
  do=["Move `playwright` from dependencies to devDependencies and update package-lock.json."],
  gate="npm ci, build and jest pass; the production bundle does not include playwright.")
J("F16", "Clean out leftover demo, tooling and research folders", "Foundation", "repo", "M", ["F04"],
  goal="The public tree holds only the game, its tests, the queue and current docs. Remove unused demo/research/tooling leftovers for repo tidiness. Raised in PRs #16 and #23.",
  do=["Delete `concept-visualization/`, `mcp_servers/` (incl. its committed .pid and test results), `tools/openra-portable.tar.bz2`, `docs/research/`, `docs/synthesis/`, `docs/technical-analysis/`, `docs/webstrike-*.md`, `deployment/` and `Dockerfile*` / `docker-compose*.yml`.",
      "Before deleting, check nothing in `src`, `tests`, CI or package.json uses them; keep and name anything that is still used.",
      "Remove links to the deleted files from README and docs."],
  gate="Unused leftover folders listed above are gone; npm ci, build and jest pass; PR lists deleted paths. No history rewrite.")
J("F17", "Take the last old faction names out of the code comments", "Foundation",
  "scripts/art/hd/models, src/ecs/deploy", "S", ["F12", "DS-OK"],
  goal="The factions are the UN Containment Command (UNCC), the Non-Aligned Liberation Front (NALF) and the Geneva Energetics Commission (GEC). Markus, 26 Dec 2026: no GDI, Nod or The Forgotten. The game's own data already has the right names; only code comments still use the old ones.",
  do=["Replace GDI with UNCC and Nod with NALF in the comments of `scripts/art/hd/models/a-*.mjs` and `b-*.mjs`. Comments only: no shape, colour or sprite id changes, so nothing needs a new render.",
      "Do the same in the comment at the top of `src/ecs/deploy/McvDeploySystem.js`. Leave unit ids such as `salvage-crawler` and `scrap-gyro` alone: code and tests use them.",
      "Keep `public/assets/data/factions.json` and the slot ids `factionA`, `factionB`, `factionC` as they are.",
      "The other places with the old names (`concept-visualization/`, `docs/webstrike-*.md`, `docs/research/`) are deleted by F16."],
  gate="`grep -rnE \"\\bGDI\\b|\\bNod\\b|Forgotten\" scripts src public/assets/data` finds nothing; build and jest pass.")
J("F20", "SDLC static analysis gate: TypeScript check, determinism lint rules and zero-warning CI", "Foundation",
  ".github/workflows/ci.yml, tsconfig.json, .eslintrc.cjs, src", "M", ["F06", "E02"],
  goal="Enforce compile-time type safety, zero ESLint warnings and custom lockstep-determinism lint rules on every pull request in CI.",
  read=[".github/workflows/ci.yml", "tsconfig.json", ".eslintrc.cjs", "scripts/alienware-tests/README.md"],
  do=["Fix or remove broken example syntax (`src/mapgen/enhanced-example.js`) so `npm run typecheck` (`tsc --noEmit`) performs full JSDoc/TS checking cleanly across `src/`.",
      "Add ESLint rules for simulation directories (`src/ecs`, `src/game`, `src/core`, `src/pathfinding`, `src/ai`) forbidding `Math.random`, `Math.atan2`, `Math.sin`, `Math.cos` and the like (browsers may round them differently, so online matches could drift apart; 56 lines use them now, turret aiming included: add one shared function of our own), `Date.now`, `performance.now`, `requestAnimationFrame` and direct `window`/`document` access inside deterministic sim modules.",
      "Add `npm run typecheck` and `--max-warnings=0` lint enforcement to `.github/workflows/ci.yml` and `scripts/alienware-tests/suites.json`."],
  gate="`npm run lint`, `npm run typecheck` and CI pass with 0 errors and 0 warnings; unit test verifies determinism lint rule catches forbidden calls.")

# ---------------------------------------------------------------- Engine
J("F18", "Two art sets: 1950s units beside the 2050 ones", "Engine", "scripts/art, scripts/atlas, src/ecs/EntityFactory.js, src/dev/rosterViewer.js", "S", ["F09"],
  goal="Artists can add a 1950s drawing for a role without touching the one that exists. Markus, 27 Dec 2026: the units drawn so far suit 2050; keep them for part two, and give the 1950s base game its own.",
  read=["docs/gameplay/units-1950.md", "scripts/art/unitCatalog.js", "scripts/atlas/cli.js", "scripts/art/hd/render-hd-units.mjs"],
  do=["`a-1950-scout` is a valid sprite id beside `a-scout`, for units and cameos of all three factions, with the size, frames and density of its role.",
      "`render-hd-units.mjs a-1950-scout` renders the model `a-1950-scout.mjs`; `npm run atlas` packs it.",
      "A match draws the 1950s sprite when it exists and the drawing used today until then, so no unit turns into a coloured box.",
      "`?debug=roster` can show either set, and both side by side.",
      "Keep unit textures under 256 MB per faction: a match loads one set. Rename, move and delete nothing that exists."],
  gate="Test with a stand-in 1950s sprite: it is drawn in a match, and a role without one still shows today's drawing; roster screenshot.")
J("F19", "Each side builds its own list, not one shared list of roles", "Engine", "src/data, src/ecs, src/ui, public/assets/data", "M", ["F08", "F18"],
  goal="Markus, 27 Dec 2026: the 1950s units and buildings must match the time, the factions and their philosophy, and not be made to match the existing ones. The data still has one set of 16 roles that all three sides share. Make room for rosters that differ in length and content.",
  read=["docs/gameplay/units-1950.md", "docs/gameplay/buildings-1950.md", "src/data/roster1950.js", "src/data/gameData.js"],
  do=["Units and buildings in units.json and buildings.json can belong to one faction (`factions` list), with ids from `src/data/roster1950.js` such as `line-tank` or `command-post`. Build menu, production, computer players and saves read what a faction has from the data.",
      "Rules ask what something can do (is a headquarters, takes cargo, repairs, builds vehicles), never for a fixed id such as `hq` or `refinery`.",
      "The shared roles stay as stand-ins until a faction's own stats rows are in, so every faction is playable after every merge. Then the stand-in leaves that faction's build menu. Its 2050 drawing stays.",
      "Start each match with the faction's own headquarters, builder and first vehicles."],
  gate="Test: a faction with a data entry of its own builds it and the other two can't; a match with today's data plays exactly as before; an old save loads.")
J("E01", "Fixed-tick deterministic simulation loop", "Engine", "src/core/GameLoop.js, src/ecs", "L", ["F07"],
  goal="Simulation runs on fixed ticks (e.g. 15 Hz) separated from 60 FPS interpolated rendering, so the same commands always give the same result. Needed early so every later system is written deterministically.",
  do=["Sim tick vs render interpolation.", "Ban Date.now/performance.now in sim code (lint rule).", "Integer or fixed-point positions in sim."],
  gate="Same seed + commands gives the same state hash over 3 runs.")
J("E02", "Seeded random number generator everywhere", "Engine", "src", "M", ["E01"],
  goal="Replace all 166 `Math.random` calls in sim code with one seeded RNG per match.", gate="Lint rule blocks Math.random in src/ecs, src/ai, src/mapgen.")
J("E03", "Command system for all player actions", "Engine", "src/core", "M", ["E01"],
  goal="Every player action (select is local; move, attack, build, sell...) becomes a serialisable command scheduled for a tick.",
  gate="Commands round-trip through JSON; tests per command type.")
J("E04", "Spatial index for units and buildings", "Engine", "src/utils/QuadTree.js", "S", ["E01"],
  goal="Range queries (targeting, selection, separation) use one grid or quadtree updated per tick.", gate="Benchmark: 500 units range queries under 2 ms per tick.")
J("E05", "Entity lifecycle and object pooling", "Engine", "src/ecs", "S", ["E01"],
  goal="Spawning and destroying entities (projectiles, effects) reuses pooled objects; no leaks.", gate="10-minute AI vs AI sim keeps memory flat.")
J("E06", "Save and load a match", "Engine", "src/core", "M", ["E03"],
  goal="Serialise full sim state to JSON and restore it exactly.", gate="Save at tick N, load, continue: same hash as uninterrupted run.")
J("E07", "Replay recording and playback", "Engine", "src/core", "M", ["E03"],
  goal="Record seed + command log; replay a match with speed controls.", gate="Replay ends with the same hash as the live match.")
J("E08", "Game speed and pause", "Engine", "src/core", "S", ["E01"], decisions=["Q26"],
  goal="Speeds from setup, pause/resume in skirmish.", gate="Tests for tick rate per speed.")
J("E09", "WebGL context-loss recovery and hot texture/chunk restoration during long matches", "Engine",
  "src/rendering, src/scenes/GameScene.js", "S", ["E01", "M02", "F09"],
  goal="Prevent GPU resets or browser sleep/wake cycles from killing a 2-hour match by restoring PixiJS atlases and chunked terrain render textures in place without losing ECS simulation state.",
  read=["src/rendering/WebGLContextManager.js", "src/rendering/ChunkedTerrainRenderer.js", "src/rendering/TextureAtlasManager.js", "src/scenes/GameScene.js"],
  do=["Wire `webglcontextlost` and `webglcontextrestored` handling into `Application` and `GameScene`: pause match rendering cleanly on context loss (auto-pausing single-player simulation), reload active `TextureAtlasManager` pages, invalidate and redraw `ChunkedTerrainRenderer` chunks and minimap textures on restore, and resume with identical `hashSimState`."],
  gate="Simulated `WEBGL_lose_context` test during an active match restores terrain, sprites and HUD with zero lost entities, zero console errors and unchanged simulation state hash.")
J("E10", "SDLC data durability: versioned save, map and replay schemas with forward migration", "Engine",
  "src/core/SaveLoad.js, src/core/ReplaySystem.js, src/map/mapFormat.js", "M", ["E06", "E07", "M09"],
  goal="Protect multi-hour skirmish saves (UI20), multi-day online matches (MP11), three 4-mission campaigns' carry-overs (CM01, CM04), 2050 story-choice scenarios (EX13) and custom maps (M10) across game patches via versioned schemas and tested forward migrations.",
  read=["src/core/SaveLoad.js", "src/core/ReplaySystem.js", "src/map/mapFormat.js"],
  do=["Stamp every `.save.json`, `.replay.json` and `.map.json` envelope with `formatVersion`, `gameVersion`, `era` (`classic` vs `2050`), campaign chapter/mission metadata (including `CM10` squad/evacuee/courier/truce state, `EC24` town free-period/billing state, `CM08` Codex unlocks, `NV11`/`N05` carrier embarked-aircraft deck bindings, `EX11` (`Q80`) dynamically spawned asteroid `steel`+`copper` strip-mine seams, `CU01`/`CU03` building 60 s switch-off timers & `bypass rig` attachments, `EX18` `crystalDependent` town & sea-lane blockade state, and the shared `EX13`/`EX14` ERF truth-or-silence choice recorded as distinct ending IDs `2050-A` *Tell the World*, `2050-B` *Keep it Quiet*, or undecided in persistent profile storage so `NCZM`/`GOS` runs inherit the player's latest Front choice), `rulesHash` lineage plus an immutable transaction-time `customRulesPatch` snapshot (when `QA15` custom rules are active, so later edits or resets never retroactively rewrite or desync historical saves and replays), and payload checksum/stateHash.",
      "Build a pure migration runner (`migrateSave`, `migrateReplay`, `migrateMap`) stepping older versions forward sequentially across both eras without cross-contaminating `1950` and `2050` unit/sprite defs, plus graceful error codes and readable UI refusal messages for truncated, corrupted or unsupported future-version files.",
      "Commit a golden compatibility fixture corpus (1950 skirmish, growing-map campaign carry-over, online lockstep save and 2050 scenario save) under `tests/fixtures/migrations/` enforced in CI."],
  gate="Tests verify v1->current forward migration across 1950 and 2050 fixtures, campaign/choice state preservation, checksum mismatch detection, corrupt-JSON graceful rejection and golden fixture loading in CI.")

# Markus, 27 Dec 2026: "consider what else we need to look at in the game that we are building in the least efficient way or the less believable way".
J("E11", "Compressed saves", "Engine", "src/core/SaveLoad.js", "S", ["E06"],
  read=["src/core/SaveLoad.js", "src/map/mapFormat.js"],
  goal="Saves of large maps are small. A save is plain text with every tile written out: about 0.7 MB for 256 x 256 tiles, 6.5 MB for 1024 x 1024 and 25 MB for 2048 x 2048, and UI20 keeps three autosaves beside the player's own.",
  do=["Compress with gzip through the browser's own `CompressionStream`, without a package. In a test the three sizes above became 0.03, 0.14 and 0.53 MB; maps with more variety will save less.",
      "Keep saves in IndexedDB. Local storage holds only about 5 MB per site.",
      "Saving must not stop the match: take the state in one step of the game, then pack and write it in the background.",
      "Old, plain saves still load. The checksum and version number of E10 are read before unpacking."],
  gate="Tests: save, load and compare the state hash on 256, 1024 and 2048 maps; an old save still loads; a cut-off file gives a clear message. Size and longest pause of the match before and after in the PR.")
# ---------------------------------------------------------------- Map
J("M01", "Tile map model with passability layers", "Map", "src/map", "M", ["E01"],
  goal="Map grid with terrain type, height/cliff, passability per movement class (infantry, wheeled, tracked, air, naval) and occupancy.", gate="Unit tests for passability queries.")
J("M02", "Chunked terrain renderer", "Map", "src/rendering", "M", ["M01", "DS-OK"],
  goal="Terrain renders in cached chunks (render textures), only visible chunks drawn.", gate="160x160 map at 60 FPS while panning.")
J("M03", "Autotiling and terrain transitions", "Map", "src/mapgen/AutoTiler.js", "M", ["M02", "GT01"],
  goal="Shores, cliffs and biome edges pick the right transition tiles.", gate="Visual test map with every transition.")
J("M04", "Hook the map generator into New Game", "Map", "src/mapgen", "M", ["M01", "F13"], decisions=["Q19", "Q21"],
  goal="Skirmish setup generates a map from a seed with createCompetitiveGenerator. The generator already runs headless in Node (checked 7 Dec 2026), so this is wiring and trimming, not rewriting.",
  do=["Drop ML/OpenRA paths from the default path; keep optional.", "Show and reuse the seed."],
  gate="10 seeds valid via MapValidator; generation under 2 s for large maps.")
J("M05", "Resource field placement and depletion data", "Map", "src/mapgen/ResourcePlacer.js", "S", ["M04"], decisions=["Q07", "Q08"],
  goal="Deposits of every resource in rules.json: Cherenkovite (the crystal of the story, resource id `crystal`: green fields that regrow around Blossom Trees, richer blue deposits that do not), steel, copper, concrete and diesel, plus wild herds, placed fairly per start position with amounts and regrowth settings. Metal and concrete deposits become strip mine sites in HM01. The resources, their costs and `requiresMine` are in rules.json and src/game/resources.js.", gate="Fairness test: each start has equal resource value within 5%.")
J("M06", "Start positions for 2 to N players", "Map", "src/mapgen/SymmetricGenerator.js", "S", ["M04"], decisions=["Q22"],
  goal="Symmetric start positions for every supported player count.", gate="Distance and resource fairness tests per player count.")
J("M07", "Minimap", "Map", "src/ui", "M", ["M02", "DS09"],
  goal="Minimap shows terrain, units by team colour, camera box; click/drag moves camera; right-click issues move. It must stay readable on very large maps, up to 1024x1024 tiles, and on maps that are not square.", gate="GIF in PR.")
J("M08", "Camera bounds, zoom levels and edge scroll feel", "Map", "src/core/Camera.js", "S", ["M02", "DS19"],
  goal="Camera clamps to map, 3 zoom levels with smooth steps, edge scroll and keyboard speeds per DS19.", gate="Settings-controlled scroll speed works.")
J("M09", "Map file format and loader", "Map", "src/map", "S", ["M01"],
  goal="Versioned JSON map format (tiles, resources, strip mines with their seams, starts, props, neutral buildings).",
  do=["Pack the tile layers (for example run lengths), so a 1024x1024 map stays a few MB."], gate="Round-trip test, including a 1024x1024 map.")
J("M10", "Map editor", "Map", "src/editor", "L", ["M09", "M03"], decisions=["Q20"],
  goal="In-browser editor: paint terrain, place resources, starts, props; save/load map files.", gate="Make and play a map in a GIF.")
J("M11", "Map pool and map picker", "Map", "src/ui", "S", ["M09", "UI08"],
  goal="Skirmish setup lists hand-made maps and 'Random (seed)' with previews.", gate="Screenshot.")
J("M12", "Props and decorations", "Map", "src/rendering", "S", ["M02", "GT04"],
  goal="Trees, rocks, ruins placed by the generator; some block movement, some are cosmetic.", gate="Screenshot of a generated map with props.")
J("M13", "Neutral tech buildings", "Map", "src/ecs", "M", ["M04", "U12"], decisions=["Q48"],
  goal="Capturable neutral tech and civilian buildings: Hospital (healing), Bio-Research Lab (tech), Oil Derrick (diesel), grain silo (food), clean energy substation, trade depot (2:1 rates), and civilian structures.", gate="Capture test.")
J("M14", "Draw the real terrain tiles in matches", "Map", "src/rendering, src/scenes/GameScene.js", "S", ["M03", "GT01"],
  goal="Matches draw the finished terrain tiles instead of plain coloured squares (Markus, 26 Dec 2026: \"add it to the queue, but also do the work yourself now\"). Only the map editor used them.",
  read=["src/rendering/ChunkedTerrainRenderer.js", "src/rendering/TerrainTileAtlas.js", "src/mapgen/AutoTiler.js"],
  do=["Give the match's terrain renderer the packed `terrain-<biome>` tiles. A biome without art keeps its plain colours, so desert and winter switch over by themselves once their tiles are packed.",
      "Blend materials over the whole map, so that neighbouring tiles always match. Roads stay whole across grass and beach, and water is never painted as land.",
      "Trees, crystals and bridges are drawn on top of the ground tiles."],
  gate="Tests; no console errors; before and after screenshots of a match.")
J("M17", "Bolide impact craters and magnetic compass-anomaly zones", "Map",
  "src/map, src/mapgen, src/rendering", "M", ["M05", "HM07", "GT09"], decisions=["Q07", "Q08"],
  goal="Place 1947 bolide impact craters holding dense non-regrowing rich Cherenkovite cores and a local magnetic compass/instrument anomaly, as in Storyboard I panels 1.1, 4.1 and 5.2.",
  read=["docs/expansion-2050/storyboard-1950-first-war.md", "src/mapgen/ResourcePlacer.js", "src/map/mapFeatures.js", "src/map/mapFormat.js"],
  do=["Sculpt symmetric bolide impact basins with raised limestone/basalt crater rims (granting rim firing positions) around rich deep-blue Cherenkovite deposits (`M05`), clear of starter bases and strip mines.",
      "Add a deterministic magnetic anomaly radius inside each bolide crater floor (`rules.json`) that scrambles unhardened radar/minimap unit blips and adds mild ballistic guidance scatter while leaving optical rangefinders (`GEC`) and direct line-of-sight unaffected.",
      "Persist bolide craters in `mapFormat.js`, `SaveLoad.js`, `growMap.js` and `ChunkedTerrainRenderer.js`, and validate reachability and fairness in `MapValidator.js`."],
  gate="10 seeds across 2, 4, 6 and 8 players pass MapValidator with equal crater-core value within 5%; deterministic tests for radar/guidance anomaly vs optical immunity; screenshot of a glowing crater basin.")
J("M18", "Destructible and engineer-repairable road bridges and clearable forest/brush props", "Map",
  "src/map, src/ecs, src/rendering", "M", ["M03", "M12", "U12", "C05", "M24"],
  goal="Make map road/river vehicle bridges, trees and destructible props tactical terrain: artillery or saboteurs can blow road bridges to sever ground crossings and engineers can rebuild them. Rail bridges and tunnels are handled separately.",
  read=["src/map/TileMap.js", "src/pathfinding/NavMap.js", "src/rendering/ChunkedTerrainRenderer.js"],
  do=["Give road/river vehicle bridge spans (`LM02`, `NV02`) structural HP and a shore bridge-repair hut: heavy explosive damage (`C05` / `Saboteur` charge) collapses the span, destroying ground units on the collapsed tiles, switching `TileMap`/`NavMap` tiles back to water (opening boat passage if continuous water, blocking vehicles) and triggering repathing.",
      "Ordering a `Field Engineer`, `Salvage Mechanic` or `Chemical Survey Engineer` (`U12`) into the bridge repair hut restores the span.",
      "Allow heavy shells, napalm and dozer/breaching blades to clear destructible tree/brush props (`M12`), with the damage that M24 stores per forest tile."],
  gate="Tests for road bridge demolition, NavMap dynamic rerouting, vehicle loss on collapse, engineer bridge restoration and prop clearing across save/load; GIF.")


# Markus, 27 Dec 2026: "tiles can be damaged, burnt, effected by crystals, wet, dry, when muddy leaves tracks from vehicles or if lots of troops
# trapes through it then it leaves footprints or trail paths." M19 stores it, M20 to M23 change it, GT13 is the pictures and GV11 shows them in matches.
J("M19", "Ground that remembers: wet, burnt, shelled, crystal-touched and worn tiles", "Map", "src/map, src/core/SaveLoad.js", "M", ["M01", "LM02", "E06"],
  read=["src/map/TileMap.js", "src/map/growMap.js", "src/core/SaveLoad.js", "docs/design-system/terrain-art-spec.md"],
  goal="Every tile can change during a match and keeps the change: how wet it is, how burnt, how shelled, how far crystal has got into it, and how worn it is by wheels, tracks and boots. This row only stores it; M20 to M23 make it happen.",
  do=["One `GroundState` beside `TileMap`, with five values from 0 to 255 per tile and one function to change each. A tile can be several things at once, for example burnt and wet. The terrain type itself never changes, so placement rules stay as they are.",
      "Keep it small on the largest maps (2048 x 2048): store blocks of 32 x 32 tiles and make a block only when something in it changes. Healing and drying go through the changed blocks a few at a time, never the whole map in one step.",
      "It is part of the simulation: same seed and same orders give the same ground. Saves hold the changed blocks only, a growing map moves them along, and the match's checksum covers them.",
      "Water, bridges and cliffs take no marks, and roads take only burns and shell marks. A new building clears the ground under it.",
      "Tell the renderer which tiles changed, so that only those are drawn again. `?debug=ground` colours the five values and lets you set them with the mouse, so that GV11 can be built before M20 to M23 are."],
  gate="Tests: same seed gives the same ground, save and load, growing in all eight directions, a building clearing its tiles. On a 2048 x 2048 map with 500 moving units it costs less than 0.5 ms per game step; print the memory it uses. Screenshot of the debug view.")
J("M20", "Wet ground, mud and dry ground", "Map", "src/map, src/pathfinding, public/assets/data/rules.json", "M", ["M19"],
  read=["src/map/TileMap.js", "src/pathfinding/NavMap.js", "docs/expansion-2050/storyboard-1950-first-war.md"],
  goal="Rain makes the ground wet, soft ground turns to mud when vehicles churn it, and sun dries it until it cracks.",
  do=["Five steps: cracked dry, normal, damp, wet, mud. Plain ground and earth turn to mud when they are wet and driven on; sand soaks the water up and only gets darker; roads get wet but never muddy.",
      "Each climate starts at its own step: desert dry, temperate normal, winter frozen. Frozen ground doesn't turn to mud. Ground beside a river or lake is always damp.",
      "Weather (M15) calls one function with the amount of rain. First numbers: about a minute of rain until it is wet, and about 3 minutes of dry weather until it is normal again.",
      "Mud slows wheels most, soldiers a little and tracks least; a road is always the safe way. This is the 'soft ground' of M15: one number per movement class that movement asks for, in `rules.json`. Routes avoid mud when a detour is faster, without planning every route again whenever a tile changes."],
  gate="Tests: wetting and drying over time per climate, speeds per movement class, routes around mud, saves; a match with 500 units stays inside the frame budget. Screenshot of the same place dry, wet and muddy.")
J("M21", "Shelled and burnt ground", "Map", "src/map, src/ecs/combat", "S", ["M19", "C05", "C17"],
  read=["src/ecs/combat/ProjectileSystem.js", "src/ecs/combat/splash.js", "docs/design-system/effects.md"],
  goal="A place that was fought over looks like it for a long time: craters where shells land, black earth where it burnt.",
  do=["Every explosion adds shell damage around the point where it lands, by its size: rifle fire nothing, a tank shell a small mark, artillery and bombs a crater, and a superweapon a wide area. Several hits on one tile add up, from churned earth to deep craters.",
      "Fire burns the ground: flame weapons, napalm (C11), burning wrecks and exploding fuel. Grass, wheat and brush burn black, sand and rock only darken, and wet ground burns less. Fires that spread by themselves are M32 and M33: they set this same value, so don't spread anything here.",
      "Burnt grass grows back slowly, first grey, then patchy green; rain speeds that up. Craters stay until something is built on them, and fill with water when it rains.",
      "Marks change the look only. Craters don't block or slow anybody, and you can build on them."],
  gate="Tests: marks per weapon size, adding up, burning per kind of ground and wetness, growing back, saves. Screenshot of one place before, during and 5 minutes after a battle.")
# Markus, 27 Dec 2026: "we need crators and also damage on trees from bullets and things... im imagining tree branches getting torn up"
J("M24", "Trees torn up by bullets, shells and blasts", "Map", "src/map, src/ecs/combat, src/rendering", "M", ["M12", "C05", "C17", "RA02", "M28"],
  read=["src/rendering/terrainVariety.js", "src/rendering/ChunkedTerrainRenderer.js", "src/ecs/combat/ProjectileSystem.js", "src/ecs/combat/splash.js", "docs/design-system/effects.md"],
  goal="A wood that was fought through looks it: leaves shot off, branches torn away, trunks splintered. Craters in the ground are M21.",
  do=["Every forest tile holds damage from 0 to 255. Shots that pass through or miss into it add a little, by weapon: rifles pluck leaves and twigs, machine guns strip branches after a few bursts, tank shells tear off a big limb at once, artillery and bombs splinter the whole tile.",
      "Four looks per tree from the drawings of RA02: whole, shot up (torn and hanging branches, thin crown), stripped (bare broken limbs, pale splintered wood) and a shattered stump. Flame and napalm give the burnt ones. The change is seen at once, not after the next redraw of the ground.",
      "At each hit, leaves and twigs fly off, and a big limb falls and stays on the ground beside the tree. In winter snow shakes off, in the desert dry bits and dust. Pooled, and thinned out by the graphics levels (P04).",
      "The tile stays forest and keeps blocking until heavy weapons clear it (M18), so rifle fire never opens a way. M18 uses this same damage value; don't store a second one.",
      "Trees recover (Markus, 27 Dec 2026: \"allow trees to grow back and recover after fire and after being smacked by shells and things\"). Without new hits a shot-up tree is whole again after about 10 minutes and a stripped one after about 25. A stump or burnt tree puts out green shoots, then stands as a young tree, and is full grown after about 45. Rain (M15) speeds it up. Times are in the data.",
      "Ground cleared by M18 gets young trees too, but they stay small and vehicles drive over them, so a way that was opened stays open and nobody is ever shut in. Nothing grows where something was built.",
      "The damage is part of the simulation: saves, replays and map growth keep it, and only changed tiles are stored. Players see a wood as they last saw it, never through the fog. Spore trees keep their own rules."],
  gate="Tests: damage per weapon, the four looks, recovery after gunfire and fire, no recovery while still being hit, a cleared way that stays open, blocking unchanged, saves, replays, map growth, fog. 60 FPS in a firefight of 100 units in a wood. GIF of one wood under rifle, tank and artillery fire, and a screenshot before and after in each climate.")
# Markus, 27 Dec 2026: "flowers get crushed when trucks drive over them.  unmaintained buildings can get moss on them."
J("M25", "Flowers and small plants crushed by vehicles", "Map", "src/map, src/rendering", "S", ["M12", "M23"],
  read=["src/rendering/terrainVariety.js", "src/rendering/ChunkedTerrainRenderer.js"],
  goal="Where a truck or tank has driven, flowers, grass tufts and small bushes lie flat.",
  do=["When a vehicle crosses a tile, the small plants under its width are pressed flat and point the way it went. It uses the wear and direction that M23 stores; nothing new is stored.",
      "Flat plants are drawn darker and lower with a few petals scattered. Tanks also break small bushes. Single soldiers crush nothing; a trail of many does (M23). Stones, trees and crystals are not touched.",
      "They stand up again as the wear fades, in about 5 minutes. Where a trail has worn the ground bare nothing grows until the trail is gone.",
      "It changes the look only. The lowest graphics levels (P04) may leave the plants out altogether."],
  gate="Tests: vehicle, single soldier and many soldiers, standing up again, saves, nothing shown through fog. GIF of a truck driving through a flower field, in all three climates.")
# Markus, 28 Dec 2026: "do we have queued rows for adding small detail like fences being crushed by tanks driving over them"
J("M44", "Fences, lamp posts, stalls and other small things give way to vehicles", "Map", "src/map, src/ecs, src/rendering, public/assets/data", "M", ["M12", "U03", "C17", "GV56"],
  read=["docs/gameplay/small-things.md", "docs/gameplay/life-in-towns.md", "src/rendering/StandingLayerSystem.js"],
  goal="A tank that cuts through a garden leaves a flat fence, a bent lamp post and a broken stall behind it.",
  do=["One list in the data for all small things: size, how heavy a vehicle must be to bend, topple or flatten it, what it breaks into, whether it burns (C20), how it sounds, and how long until it is put back. Start with the table in docs/gameplay/small-things.md: fences and gates, low walls, lamp posts, signposts, telegraph poles, stalls, carts, tables, benches, bins, letter boxes, crates, barrels, hydrants, troughs, washing lines, tents, sheds and bicycles.",
      "It gives way under the real width of the vehicle (Q55) and falls the way the vehicle drives. Only the piece that was hit falls: a fence loses two panels, not the whole row.",
      "Shots, shells and blasts break the same things by the same list. Bullets hole or knock over light ones, a shell clears the spot.",
      "They slow a tank by a tenth at most and never close a way. Cars and soldiers go round what they can't pass, and soldiers climb fences and open gates.",
      "What follows from it: a fallen lamp is dark (TW25), a broken pole takes its wire down, a hydrant sprays for a minute, a fuel barrel burns. Crushed belongings cost a little trust in that town (GM05), with a limit per minute.",
      "Units on a normal order keep to streets and gaps when the way is hardly longer, so nobody ruins a village by accident. Townspeople put things back in a day or two, staff of a base (B26) within minutes, once those rows are built.",
      "One small state per thing, kept in saves, replays and map growth. Players see things as they last saw them, never through the fog. Walls and wire of a base stay with B06. Vehicles drive round gravestones, monuments and places of worship."],
  gate="Tests: each kind against soldier, truck, tank, bullet and shell; only the piece that was hit; direction; no way closed or opened; trust and its limit; putting back; saves, replays, fog. A test fails when a thing in the list has no broken picture. 60 FPS while 20 tanks cross a town. GIF of a tank through a garden and a market.")
# Markus, 28 Dec 2026: "same thing for shrubs, and flowers and orther things we interact with". What vehicles do to flowers is M25.
J("M45", "Shrubs, tall grass, crops, leaves and puddles react to whoever touches them", "Map", "src/map, src/rendering", "M", ["M25", "M24", "GV57"],
  read=["docs/gameplay/small-things.md", "src/rendering/terrainVariety.js", "src/rendering/StandingLayerSystem.js"],
  goal="Nature notices: grass parts for a soldier, a shrub shakes when somebody pushes through, and a blast lays flowers flat in a ring.",
  do=["Soldiers and animals: tall grass, reeds and flowers part and close again behind them, shrubs shake and lose a few leaves, snow falls off branches, puddles splash, dry leaves are kicked up.",
      "Vehicles: shrubs bend under trucks and break under tanks, reeds and crops lie flat in a lane, water sprays to both sides, leaves swirl behind. M25 does flowers and grass; use its wear, don't store a second one.",
      "Shots and blasts: leaves and petals fly at a hit, a blast lays plants flat in a ring that points away from it, and fire leaves bare burnt stalks (M32).",
      "Shrubs have four looks: whole, bent, bare and stump. They grow back as trees do (M24), in about 10 minutes, and faster in rain.",
      "Ripe wheat and vegetables that vehicles flatten are lost to the farm, tile by tile, and the field shows it. Farmers mind: a little trust when it is a town's field.",
      "A shrub that shakes can give away a hidden soldier to somebody who looks that way from close by. Soldiers who creep shake nothing. Everything else here changes the look only, runs only on the screen, and is thinned out by the graphics levels (P04) and by reduced motion."],
  gate="Tests: soldier, creeping soldier, truck, tank and blast on each kind; growing back; lost harvest adds up; a hidden soldier seen by a near enemy only, the same in a replay; nothing shown through fog; under 1 ms per frame with 300 units in a meadow. GIF in all three climates.")
J("M22", "Ground touched by crystal", "Map", "src/map, src/ecs/economy", "S", ["M19", "EC01"],
  read=["src/ecs/economy/ResourceFieldSystem.js", "docs/expansion-2050/storyboard-1950-first-war.md"],
  goal="Cherenkovite changes the ground it grows in, so that you see where it is, where it was and where it is going.",
  do=["Ground under and beside a crystal field slowly turns: grass goes grey and brittle, then thin blue veins run through the earth. The longer and denser the crystal, the stronger and the wider, up to 3 tiles from the field.",
      "It starts on a tile before crystal spreads there (EC29), as a warning. Splinter Missile patches (AB22) and crystal gas (C10) leave it too, once they are built.",
      "When the crystal is harvested or burnt off, the ground recovers over about 10 minutes, from the edge inwards.",
      "The look only: what hurts soldiers and walls is the crystal itself (EC09, EC29)."],
  gate="Tests: reach and strength by density, warning before spread, recovery after harvesting, saves. Screenshot of a field, its edge, and a place that was harvested clean.")
J("M23", "Vehicle tracks, footprints and worn trails", "Map", "src/map, src/ecs", "M", ["M19", "M20", "U03"],
  read=["src/ecs/PathfindingSystem.js", "src/ecs/selectionMath.js", "docs/design-system/effects.md"],
  goal="Where vehicles and many soldiers go, it shows. In mud a vehicle leaves its tracks at once; soldiers leave footprints when a lot of them pass, and a way that is used again and again becomes a trail.",
  do=["When a unit enters a tile, add wear by its weight and remember the direction it went, when, and which side it belongs to (U26 needs that). Count per tile crossed, not per step of the simulation.",
      "The tile value is what rules read. For the picture, also note each piece of track, footprint, scorch and crater where it really is: position, direction, kind, width and time, at most 1,000 for each block of 16 x 16 tiles, the oldest dropped first. Add a piece about every half tile driven, never every so many milliseconds, so that speed and frame rate don't change the look. The notes are saved with the match, but nothing in play depends on them.",
      "Mud: every vehicle leaves ruts, tracked ones two ribbed bands and wheeled ones two narrow lines, as far apart as that vehicle is wide. One soldier leaves nothing that lasts there; from about 10 soldiers in a short time there are footprints.",
      "Snow takes marks all the time (Markus, 27 Dec 2026: \"snow should also leave tracks all the time\"): it need not be wet or muddy, every vehicle leaves tracks and even a single soldier leaves footprints. They fade like other tracks, and falling snow (M15) covers them sooner.",
      "Sand works like mud but lighter. On normal ground only heavy vehicles press the grass flat for a while.",
      "Trails: tiles crossed many times lose their grass and become a bare path that follows the way units really take, for example from the mine to the refinery. In rain a trail turns to mud first. When mud dries, the ruts stay hard in it until the next rain.",
      "Unused tracks fade after about 5 minutes and trails after about 10; rain washes footprints away. Aircraft and ships leave nothing.",
      "Players see the marks as they last saw that ground, so tracks can give away a hidden route once you scout it, but never through the fog. A trail does not make anybody faster."],
  gate="Tests: one vehicle against one soldier in mud, 10 soldiers, one vehicle and one soldier on dry frozen snow, a trail after repeated trips, fading, washing away, no marks on roads and water, nothing shown through fog, saves. GIF of trucks wearing a trail between a mine and a refinery, of tanks crossing mud, and of a tank and a lone soldier crossing snow.")
# Markus, 27 Dec 2026: "does grass regrow or snow fall to cover tracks again? can water also wash away some types of marks? can we add these features?"
J("M26", "Grass, snow, rain and waves cover marks again", "Map", "src/map", "S", ["M15", "M21", "M23"],
  read=["src/map/TileMap.js", "docs/design-system/terrain-art-spec.md", "docs/design-system/effects.md"],
  goal="The land heals in the way of its climate, so that players see grass come back, snow fill a track and rain wash it out, instead of marks that only turn see-through.",
  do=["One table in the data says for each mark and each cause how long it takes, and one function reads it. The times below are first numbers. Each cause lowers the tile value (M19) and the notes for the picture (M23) together, so that a covered track is gone for the rules too: soldiers can't spot it any more (U26).",
      "Grass (temperate): a pressed track stands up again in about 5 minutes. A bare trail nobody uses closes from its edges inwards in about 10, first thin and pale, then full, and damp ground does it in half the time. Burns grow back as in M21.",
      "Falling snow (winter): fills footprints in about 30 seconds, tyre tracks in 1 minute, tank tracks in 2 and trails in 4. The edges go soft first, then the shape. Burns and craters turn white but keep their shape. Units that drive on make new tracks at once. Without snowfall, tracks only soften slowly, as in M23.",
      "Rain: washes footprints away in about 20 seconds and tyre tracks on sand or grass in 1 minute. Soot and ash run thin in about 5, but the burnt grass below still has to grow back. Tank ruts in mud fill with water and stay. Craters stay and fill with water.",
      "Waves: on shore tiles that touch water, tracks and footprints are gone after about 40 seconds, whatever the weather. Marks a tile further inland stay.",
      "Sandstorm (desert): blows sand over tracks and footprints in about 30 seconds and thins trails and burns.",
      "It is part of the simulation: same seed and same orders give the same ground. Only changed blocks are visited, a few at a time. With weather off (M15), only regrowth, waves and slow fading remain."],
  gate="Tests: every mark against every cause, a covered track no longer spotted, a used trail that stays open, weather off, same seed giving the same ground, saves; under 0.5 ms per game step on a 2048 x 2048 map. GIFs of snow filling tank tracks, rain washing out footprints, a trail growing over, and waves clearing a beach.")
# Markus, 27 Dec 2026: "please add queue rows for the following: flares, poisonous gas, smog, grass fires, bush fires. We need full
# animations, and reasons for each to be used in the game. for example, units should have flares to use if they are in trouble at
# night and if they are guarding and see an enemy." The pictures come first (GV15 to GV19), so that each rule shows at once.
FGL = "docs/gameplay/flares-gas-smog-and-fire.md"
J("M31", "Wind", "Map", "src/map", "S", ["E01"], read=[FGL],
  goal="One wind for the whole map, which gas, smoke, smog, sparks and flares all follow, so that players can plan with it.",
  do=["One direction out of eight and one of three strengths (calm, breeze, strong). It follows from the match seed and step alone, and turns slowly: one step of 45 degrees at most every 4 minutes.",
      "One function that everybody asks. EC29 (drifting spores) and M15 (weather) use this wind and make none of their own.",
      "A small arrow beside the clock shows it, and where it turns next one minute ahead. Trees, flags and smoke lean with it."],
  gate="Tests: same seed gives the same wind, slow turning, the notice comes true, saves and replays. Screenshot of the arrow with smoke leaning the same way.")
# Markus, 27 Dec 2026: "make sure that military planes can also land at civilian airports to refuel and repair"
J("U29", "Military planes land at civilian airports to refuel and repair", "Unit behaviour", "src/ecs/air, src/game", "M", ["U13", "GM05", "FU01", "CV14"], read=["src/ecs/air/AirUnits.js", "docs/gameplay/civilian-buildings.md", "docs/gameplay/fuel-and-supply.md"],
  goal="An airport of a town or city works as a stop for aircraft, so that planes reach further, a damaged one can be saved, and airports are worth holding.",
  do=["Order aircraft to an airport by right click, as to an own airfield. A plane that is low on fuel or badly damaged picks the nearest free place by itself, own airfields first, then carriers (NV11), then airports.",
      "There a plane fills up and is repaired at half the speed of an own airbase, and pays the usual materials from its owner's nearest base in reach. It can't load bombs, shells or rockets there and can't be built there: that stays the reason for an own airfield.",
      "Which planes: the small airfield with its gravel runway (CV14) takes light planes, cargo planes and helicopters, 2 at a time. The large airport with a concrete runway (CV24) takes all, jets and bombers too, 6 at a time. The rest circle, or turn to another place if their fuel gets short.",
      "Who may land: a neutral airport takes every side that its town doesn't distrust (GM05), so rivals can meet there. Once the town trusts one side most, only that side and its allies land. A side that holds the airport with soldiers can use it against the town's will, and loses trust all the time.",
      "The airport has its own fuel tank, which fills slowly and faster by truck, train or pipeline. When it is empty, planes wait. The panel shows places, fuel and who may land.",
      "Planes on the ground can be hit and burn (C20). Shell holes on the runway close it until engineers or the town mend it (GM15); helicopters land all the same. Firing at an airport costs the town's trust.",
      "Computer players use airports by the same rules, and send damaged planes there."],
  gate="Tests: order and choice by itself, light and heavy planes, places full, no weapons loaded, trust of each kind, held by force, empty tank, runway closed, planes destroyed on the ground, saves and replays. GIF of a damaged bomber that lands at a city airport, is repaired and starts again.")
J("U28", "Soldiers and crews fire flares when in trouble or when they spot an enemy at night", "Unit behaviour", "src/ecs, src/rendering", "M", ["M16", "U07", "U14", "GV15"], read=[FGL, "docs/gameplay/unit-emotions.md"],
  goal="Units help each other in the dark without being told: a guard lights up what he sees, and a unit in trouble calls for help (Markus, 27 Dec 2026: \"units should have flares to use if they are in trouble at night and if they are guarding and see an enemy\").",
  do=["White flare, by a guard who notices an enemy at night: it hangs on a small parachute over the enemy for 20 seconds, drifts with the wind (M31) and lights about 5 tiles for every side (M16). Friends in range shoot at what it shows as by day, tired guards nearby wake (U20), and the radar shows a ping.",
      "Red flare, by a unit that is in trouble: under fire with less than 40% health, clearly outnumbered, or panicking. Units that stand on guard within about 12 tiles go to help and then return to their post. Units with other orders stay with them. The player gets one alert, however many flares go up.",
      "Green flare, only by order: marks a place for friendly aircraft and supply drops, so that they hit the right place at night.",
      "By day the red and the green one leave a column of coloured smoke instead of light, and the white one is not used.",
      "The price is that everyone sees it: the place of the one who fired shows on the map of every enemy in sight of the light. So each unit has a setting, flares by itself (default) or hold flares, for ambushes and raids. Hidden units always hold.",
      "Two flares per squad or vehicle, 45 seconds apart at least, filled up at a base or a supply vehicle. Key `I` fires a white one at the pointer within 8 tiles; Shift and `I` the green one. Colours are never the only sign: white hangs, red is two falling stars, green three.",
      "White flares that land in dry grass can start a grass fire (M32), once that is built. Trip flares (AB17), star shells (AB18) and aircraft flares (C12) use the same light and pictures."],
  gate="Tests: guard sees an enemy, unit in trouble, day and night, hold flares, limits, who comes to help and returns, one alert for many flares, what the enemy learns, saves and replays. GIF of a night raid on two guards, with flares and with flares held.")
J("C22", "Shots that can miss, and that hit what stands in the way", "Combat", "src/ecs/combat", "M", ["C03", "C04", "C16"],
  read=["src/ecs/System.js", "src/ecs/combat/ProjectileSystem.js", "src/ecs/combat/targeting.js", "docs/design-system/unit-roles-balance.md"],
  goal="A rifleman can't shoot through a factory, and a shot at a far, moving target sometimes goes wide. Today bullets always hit at once, through houses, woods and friends.",
  do=["Flat shots stop at the first building in the way and hurt it; walls and cliffs are C16's. Woods stop some of them, by how many trees they cross. Shells that fly in an arc go over all of it.",
      "A unit without a free line looks for another target, or moves a few steps until it has one, unless its stance is hold.",
      "Chance to hit falls with distance, and when the shooter or the target moves. A shot that misses lands near the target, kicks up dust and can hit whoever is there. Never friends by bullets, but shells that miss hurt everyone near.",
      "Tune the damage so that a fight between two equal groups lasts as long as before. Chances come from the match's own random numbers, so that replays and online matches stay the same.",
      "Tooltips say \"Accurate up to 4 tiles\" or the like, not a percentage."],
  gate="Tests: building, wood and free line; hit rate near, far, still and moving over 1,000 shots; same seed, same fight; length of an equal fight within 10% of before. 300 units fighting cost no more than 1 ms more per step. GIF of soldiers shooting from both sides of a house.")
J("C18", "Poison gas that drifts with the wind", "Combat", "src/ecs/combat, src/rendering", "M", ["M31", "C05", "EC09", "GV16"], read=[FGL, "docs/gameplay/units-1950.md"],
  goal="Gas gets soldiers out of places where bullets can't reach them, and turns against whoever forgets the wind.",
  do=["A cloud is a set of tiles with a strength. Each second it thins out, spreads a little and moves with the wind. It is heavy: it sinks into craters, strip mines and hollows and stays there longer, and walls and buildings stop it for a while. A light cloud lasts about 20 seconds, a heavy one about 60. Rain washes it out twice as fast.",
      "It hurts soldiers, animals, and the crews of open vehicles, more the longer they stay. Closed vehicles, tanks and buildings take nothing, but soldiers inside a building or a trench are driven out. Hurt soldiers cough, see less far and shoot slower. It is one kind of gas made from Cherenkovite, so AB20 (sickness and doctors) and M22 (touched ground) apply.",
      "Where it comes from: the Front's Crystal Gas Rocket (C10, a heavy cloud); Geneva's Rocket-Assisted Chemical Mortar and Alpine Hazmat Trooper (light clouds); and accidents for all sides: a full Cherenkovite harvester that is destroyed lets out a light cloud, and damaged buildings leak (C19). The UN has no gas weapon. C10 uses this same cloud: whichever of the two rows comes first builds it.",
      "Against it: soldiers in gas put on masks after 2 seconds and then take a third, but walk and see worse until they are out; hazmat troopers take nothing; units without orders walk out across the wind by themselves; and the Foam Tender and rain clear it.",
      "It works on everyone, also on the side that made it. The target cursor shows where the cloud will drift in the next 20 seconds. Gas in a town costs its trust at once and for long (GM05).",
      "Its colour is pale blue-grey like the story's dust, never green, with a drawn edge so that players see where it ends."],
  gate="Tests: drift, thinning, hollows, walls and rain; soldiers, masks, open and closed vehicles, garrisons, own troops; each source; towns; saves and replays; 60 FPS with 10 heavy clouds. GIF of a cloud that clears a bunker, and of one that the wind turns back.")
# Markus, 27 Dec 2026: "please also consider how to add gas leaks to certain damaged buildings and how the move like a wall and can
# seriously injure or kill people"
J("C19", "Gas leaks from damaged buildings that roll out like a wall", "Combat", "src/ecs/combat, src/ecs/building, public/assets/data", "M", ["C18", "C07", "C08", "AB20", "GV16"], read=[FGL, "docs/gameplay/civilian-buildings.md"],
  goal="A few kinds of buildings hold gas. Shoot one open and a wall of it rolls downwind along the ground, which can kill everyone in its way. Players think twice about where they build them and when they shell them.",
  do=["A table in the data says which building holds which gas and how much. Heavy poison gas: chemical works, cold stores and waterworks (chlorine and ammonia). Crystal gas: refineries, crystal stores and the Pressurized Reagent Silo, as much as Cherenkovite lies in them; the Lead-Lined Vault never leaks (its `leakProofStorage`, and `volatileRupture` of others, are in B13). Town gas: gasworks and gas refinery. Homes, shops and barracks hold none.",
      "Two steps. Badly damaged (the `critical` picture): it hisses, warns with a siren for 10 seconds, then leaks a steady stream until it is repaired (C08) or empty. Destroyed: everything that is left comes out at once as a wall. The 10 seconds are the chance to get people out or to repair.",
      "The wall: a front up to 9 tiles wide and 2 deep that moves with the wind, about as fast as a soldier walks in a breeze and faster in a strong wind. It is thickest at its front, stays on the ground, flows round buildings and down streets, fills craters and pits, and doesn't climb ridges. Behind it hangs the thinner cloud of C18, which does the drifting and thinning; don't build a second one. In calm air it spreads to all sides, slowly. It has thinned out after about 25 tiles.",
      "People: in the front an unprotected soldier is badly hurt after 3 seconds and dead after about 8. Whoever gets out alive has lasting damage: up to half his health doesn't come back by itself, he walks and shoots slower, and a doctor or field hospital cures it (AB20). With a mask it takes three times as long. Running out sideways, across the wind, always saves a soldier who starts at once, and units without orders do that. Closed vehicles protect their crew, open ones don't.",
      "Townspeople flee ahead of it (TW03) and shut themselves in upper floors. A town that is hit loses people, sends no food, beds or volunteers for a while (GM11, GM13), and blames whoever shot the building. Bringing doctors or evacuating people by truck earns trust.",
      "Town gas is the other danger: it is light, spreads less far and hurts little, but any fire, shot or flare in it sets it off in one blast (C05), which can start other fires (M32). A gas refinery or gasworks that is destroyed while it burns explodes and throws burning rubble (C21) instead of leaking.",
      "Warn in time: an alert with a ping, a siren, and on the map an arrow that shows where the wall will go in the next 20 seconds, for every player who sees the building. While placing a building that can leak, the build tool shows its reach downwind."],
  gate="Tests: the table, leak and burst, repair stops it, amount by stock, wind and calm, streets, pits and ridges, times to injury and death with and without mask, escape sideways, lasting damage and its cure, vehicles, towns, town gas with and without a spark, no leak from the vault, saves and replays; 60 FPS with 4 walls. GIF of a chemical works that bursts and a squad that gets out sideways while another doesn't.")
# Markus, 27 Dec 2026: "can buildings that explode with a big bang (like gas refinery) also have burning rubble fly and cause other
# buildings and trees and other flammable objects catch fire. Do we also have wind and does that influence the way fires burn and gas flows?"
J("C20", "Buildings and other things that catch fire", "Combat", "src/ecs/combat, src/ecs/building, public/assets/data", "M", ["C07", "C08", "M31", "GV04"], read=[FGL, "src/ecs/combat/BuildingDamageSystem.js"],
  goal="Fire is a danger for a whole base or street, not only a picture on a damaged building. Today `burning` in BuildingDamageSystem is only shown, and hurts nothing.",
  do=["Each kind of building and object has one number in the data for how easily it burns: none (concrete, steel, earth), low (brick with a wooden roof), high (wood, canvas, thatch) and fuel (fuel depots, petrol stations, oil, ammunition). Crates, haystacks, timber yards, wrecks, parked vehicles and wooden bridges have one too.",
      "It catches fire from flame weapons, napalm, burning rubble (C21), a grass or bush fire beside it (M32, M33), or a burning neighbour. A burning building loses about 1% of its health each second. Brick and wood can burn down; concrete and steel only stop working until the fire is out.",
      "Fire jumps to a neighbour within one tile, and within two downwind (M31), by how easily that burns. A gap of three tiles or a road stops it, so how closely a player builds matters.",
      "Something with fuel burns for 10 seconds with an alarm and then blows up (C21), unless the fire is put out.",
      "Putting it out: the repair button (C08) puts the fire out first and then repairs; the Foam Tender (AB14), rain (M15) and a town's fire brigade (TW04) do it by themselves for what is near. Soldiers inside get out. A burning building lights the night, and its smoke leans with the wind."],
  gate="Tests: each cause and kind, spreading with and against the wind, gaps, burning down against going out, fuel, putting out in each way, saves and replays; under 0.3 ms per game step with 60 burning buildings. GIF of a timber yard fire that reaches the house downwind but not the one across the road.")
J("C21", "Big explosions throw burning rubble", "Combat", "src/ecs/combat, src/rendering", "M", ["C20", "C05", "GV12", "GV20"], read=[FGL, "docs/design-system/effects.md"],
  goal="When a gas refinery goes up, burning pieces rain down around it and set light to what they hit.",
  do=["Which ones: gas refinery, gasworks, oil refineries, fuel depots, petrol stations, ammunition stores, the buildings with `volatileRupture` (B13), full tanker trucks and tanker trains. An ordinary house only falls down.",
      "First the blast (C05), then 6 to 24 burning pieces by how much fuel was left. They fly in a high arc for 1 to 3 seconds and land up to 8 tiles away, two or three further downwind (M31). Where they land comes from the match's own random numbers, so that every player and every replay sees the same.",
      "A piece hurts little where it lands and burns there for about 10 seconds. It sets light to buildings and objects by their number in C20, to dry grass and wheat (M32), to trees (M33) and to town gas (C19). It goes out on water, roads, mud and snow.",
      "Chains are possible and wanted: a depot that lights the next one. Every building can blow up only once, with at least a second between two, so that players can follow it and it never flashes too fast (DS22). At most 80 pieces burn at once.",
      "The thrown pieces of GV12 are only for show. These are other, larger ones with a trail of fire and smoke, so players can tell which are dangerous. While placing such a building, the build tool shows the circle its rubble can reach."],
  gate="Tests: which buildings, number by fuel, reach with and without wind, what catches fire, a chain of three depots, limits, same seed giving the same landing places, saves and replays; 60 FPS while three refineries blow up. GIF of a gas refinery whose rubble sets a wood and a farm alight.")
J("EC32", "Smog that you can see, and hide in", "Economy", "src/ecs/economy, src/rendering", "M", ["EC11", "M31", "FW01", "GV17"], read=[FGL, "src/game/resources.js"],
  goal="Smog lies over the places that make it. It punishes a dirty economy, and also hides it.",
  do=["EC11 keeps one number for the whole match. This adds where it is thick: banks form at dirty power plants and refineries, grow with what they burn, drift with the wind and thin out over about 3 minutes. The number of EC11 sets how large and dense banks get, so nothing is counted twice.",
      "Reason to want it: inside a thick bank everyone sees 2 tiles less far, and aircraft aim as badly as at a dark target (C12). A player can run dirty plants at full power before an air raid to cover the base, or send tanks through a bank.",
      "Reason to fear it: farms under it give less, soldiers in thick smog cough and lose a little health, down to half at most, and lamps, flares and searchlights reach only half as far. The wind can carry it to a neighbour, whose towns blame the side that made it.",
      "Against it: clean power, rain, strong wind, or bombing the plants.",
      "Show the bank on the ground, and on the radar when the power view is on. Pointing at the smog icon in the resource bar says who makes how much, as far as the player has seen it."],
  gate="Tests: a bank grows, drifts and thins; sight, aim, farms, soldiers and lamps; the total agrees with EC11; what a rival learns; saves. Screenshots of a base at each of the four steps by day and night; units stay as easy to tell apart as DS22 asks.")
J("M32", "Grass fires", "Map", "src/map, src/rendering", "M", ["M20", "M21", "M31", "GV18"], read=[FGL, "docs/design-system/effects.md"],
  goal="Dry grass that catches fire burns on by itself, with the wind, until something stops it. A player can use it to clear a field, or lose a harvest to it.",
  do=["What starts it: flamethrowers, napalm, burning wrecks, exploding fuel and its burning rubble (C21), a burning building (C20), large blasts, a flare that lands, and lightning in a dry storm (M15). Rifles and tank shells don't.",
      "It runs over grass, dry brush and ripe wheat. Each burning tile lights its neighbours with a chance that rises with dryness (M20) and with the wind behind it. With a breeze it moves about 1 tile in 3 seconds, always slower than a walking soldier. A tile burns about 8 seconds and is then burnt ground (M21), which can't burn again until it has grown back.",
      "It stops at roads, water, wet ground, mud, sand, rock, snow, paved base ground and burnt ground. In winter it never starts; in the temperate climate only after about 3 dry minutes.",
      "It can't burn down the map: one fire goes out after about 150 tiles, and at most 300 tiles burn at once in a match. These are numbers in the data. At setup: fires that spread, on (default) or off.",
      "What it does: soldiers in it take damage and run out by themselves, crushed plants and flowers burn, wheat loses its harvest, hidden soldiers and mines in the grass show, and herds run away. Vehicles that drive through take a little damage. Buildings catch fire by the rules of C20: steel and concrete never, tents and wood easily.",
      "Reasons to light one: drive soldiers out of tall grass, take a rival's wheat, close a field for half a minute, cover a retreat with its smoke, which nobody sees through, or light up a dark target (C12).",
      "Against it: engineers of every side dig a strip of bare earth, soldiers beside a small fire beat it out by themselves, the Foam Tender puts it out, and burning a strip first leaves it nothing to eat."],
  gate="Tests: each cause, wind, dryness, every ground that stops it, the limits, going out, wheat, soldiers leaving, digging and beating out, same seed and orders giving the same fire, saves and replays; under 0.5 ms per game step with 300 burning tiles on a 2048 x 2048 map. GIF of a fire that runs over a field and stops at a road.")
J("M33", "Bush fires", "Map", "src/map, src/rendering", "M", ["M32", "M24", "GV19"], read=[FGL, "docs/design-system/effects.md"],
  goal="A burning wood is a danger for everybody near it: harder to start than a grass fire, and much harder to stop.",
  do=["It starts where a grass fire reaches dry trees, or where napalm or a flamethrower holds on a wood. First the brush below burns, then after about 10 seconds the crowns. A forest tile burns about 40 seconds. Damp woods smoke and go out.",
      "In a strong wind burning leaves fly up to 4 tiles ahead and start new fires, also across a road or a small river. That is the difference from a grass fire.",
      "The heat hurts everything on the tiles beside it: soldiers most, vehicles some, power lines a little, and buildings can catch fire (C20). Harvesters and trains look for another way or wait.",
      "Smoke rises high. Every player sees its column from far away, also over ground they don't see, but not what stands there. At night the glow lights the land around (M16).",
      "Trees go through the burnt looks of M24 and grow back as that row says. The way stays blocked while it burns; burnt woods let soldiers pass, but no vehicles.",
      "Reasons to light one: raiders and artillery hidden in a wood have to come out, a flank closes for minutes, a power line or railway through a wood is cut. Reasons to put one out: it comes towards a base, or towards a town, which trusts the side that saves it more (GM05).",
      "Against it: a gap two tiles wide cleared in the wood (M18), the Foam Tender, rain, and a small fire lit on purpose. Limit: at most 200 forest tiles burn at once, and one fire goes out after about 250."],
  gate="Tests: from grass to brush to crowns, flying sparks over a road and a river, heat, blocked and open ways, smoke seen from afar without giving units away, towns, limits, saves and replays; 60 FPS with 200 burning tiles. GIF of a wood from the first flame to burnt trunks.")
J("AI16", "Computer players use flares, gas, smog and fire", "AI opponent", "src/ai", "S", ["AI12", "U28", "C18", "C19", "EC32", "M32", "M33"], read=[FGL],
  goal="Computer players use them for the same reasons as the player, and get out of their way.",
  do=["They hold flares on raids and let guards fire them. They use gas on dug-in soldiers only when the wind carries it away from their own. They light grass when the enemy stands downwind and nothing of theirs does. They never gas or burn a town that trusts them. They build what can leak downwind of their base, shell a rival's when his troops stand downwind, and repair their own first when it hisses.",
      "They leave gas and fire, dig strips in front of a base, and send a Foam Tender where they have one. Easy levels do none of this on purpose, only the leaving."],
  gate="Tests per rule with the wind for and against; 5 headless matches in which no computer player burns or gases more of its own troops than of others.")
J("AU13", "Sounds of flares, gas, smog and fires", "Audio", "src/audio", "S", ["AU05", "U28", "C18", "M32", "M33"], read=[FGL, "docs/design-system/audio-language.md"],
  goal="You hear what is happening before you look.",
  do=["Flare: a pop, a rising whistle, then a hiss that fades as it burns out. Red ones have their own two notes. Gas: a dull burst, a hiss, a hand rattle as alarm, voices through masks, coughing. Smog: a low foghorn and muffled engines. Grass fire: crackling that grows with its size. Burning rubble: a whistle and a thud. Bush fire: a deep roar, bursting wood, falling branches.",
      "Large fires sound as one, not as 200 tiles. Each has a caption for players who don't hear it (DS22)."],
  gate="Measured loudness beside gunfire and music, no more than 4 of these at once; tests for captions.")
# Markus, 27 Dec 2026: "consider what else we need to look at in the game that we are building in the least efficient way or the less believable way".
J("M28", "Units go behind buildings and trees, not over them", "Map", "src/rendering, src/core/Application.js, src/scenes/GameScene.js", "M", ["M12", "M14"],
  read=["src/core/Application.js", "src/rendering/ChunkedTerrainRenderer.js", "src/rendering/terrainVariety.js", "src/rendering/BuildingLookSystem.js", "src/rendering/AtlasSprite.js"],
  goal="A tank behind a factory is hidden by it, and a soldier in a wood stands between the trees. Today the units layer always lies above the buildings, and trees are painted into the ground, so tanks stand on roofs and soldiers on treetops.",
  do=["One layer for everything that stands up: units, buildings, trees, large bushes and rocks, ordered by the line where each one touches the ground, not by the middle of its picture. The lower edge of a building's footprint counts, the foot of a trunk, and the tracks or feet of a unit. Aircraft stay above it all.",
      "Trees are no longer painted into the ground picture (`_createPlants`, `_stamp`). Each is a sprite of its own from the shared atlas, only for the part of the map on the screen, and reused when the view moves. Its flat shadow, grass, flowers and pebbles stay painted into the ground.",
      "Flat things stay below: concrete slabs, pads, runways and helipads, bridge decks and open gates, so units can stand on them. Say per building in the data what is flat.",
      "What is hidden can still be commanded: the hidden part of a unit shows as a faint shape in its owner's colour. Clicking, box selection, health bars and rings work as before. An enemy shows this way only when the player can see it by the rules of the fog.",
      "Order only what moved or came into view, not everything on every frame.",
      "Crystals, spore trees and seams (RA03, RA10, RA04), torn trees (M24) and crushed bushes (M25) use the same layer, so a change to one of them never redraws a block of ground."],
  gate="Tests: order around every footprint size, flat buildings, clicking a hidden unit, no hidden enemy given away. Frame time with 300 units and a full screen of trees no more than 1 ms above today's, measured in the benchmark (P01). Before and after screenshots of tanks behind a factory and soldiers in a wood, in all three climates.")
# Markus, 27 Dec 2026: "consider what else we need to look at in the game that we are building in the least efficient way or the less believable way".
J("M29", "Water that moves", "Map", "src/rendering", "S", ["M14"],
  read=["docs/design-system/terrain-art-spec.md", "src/rendering/ChunkedTerrainRenderer.js"],
  goal="Seas, rivers and shores move slowly, as the terrain spec asks. Today matches use the still picture `water-still`, and two screenshots three seconds apart are the same to the last pixel.",
  do=["Water changes on every frame, so it is never painted into the stored ground. The ground pictures leave it out, and one moving surface lies under them and shows through.",
      "Use the four-frame `water` animation the terrain atlases already hold, or a small shader if it looks better. Neighbouring tiles must not pulse together, and no square grid may show.",
      "Foam that comes and goes along the shore, slower on a river. The edges of the shore stay where the map says they are.",
      "On the lowest graphics levels (P04) and with reduced motion switched on it stands still, as now. Wakes and splashes of ships belong to GV06. A paused match stops the water."],
  gate="GIFs of a sea, a river and a shore in all three climates, with no visible repeat or grid at 50% zoom. Not one ground block is redrawn because of water, checked by a test. Frame time before and after with water on the whole screen.")
J("M30", "Roads that read as roads", "Map", "src/rendering, src/map, src/mapgen", "S", ["M14"],
  read=["docs/design-system/terrain-art-spec.md", "src/rendering/ChunkedTerrainRenderer.js", "src/rendering/terrainVariety.js", "src/map/mapPool.js"],
  goal="A player knows a road at a glance. Today it is a plain blue-grey field three tiles wide with a soft edge that stops in the open, so beside a base it looks like a shallow lake.",
  do=["Dusty grey-brown gravel or worn asphalt instead of blue-grey, with two pairs of wheel tracks along the way, a raised verge and a ditch, by climate. Roads never move, so this is painted into the ground.",
      "The marks follow the road through straights, bends, forks and ends; its direction comes from the neighbouring tiles.",
      "Roads lead somewhere: from a start to crossings, mines, towns and bridges. An end in the open runs out into a dirt track over three tiles.",
      "Which tiles are road, and how fast units drive on them, stay as the map says."],
  gate="Screenshots from a match in all three climates with a straight, a bend, a fork, a bridge and an end, beside water, at 50% and 100% zoom. Same seed gives the same map.")
J("M40", "Sun shadows that fade at night", "Map", "src/rendering, scripts/atlas", "M", ["M16", "M28"],
  read=["src/rendering/NightLookSystem.js", "src/rendering/AtlasSprite.js", "scripts/atlas/buildAtlases.js", "docs/design-system/unit-art-spec.md"],
  goal="At midnight nothing throws a sharp sun shadow. Today the shadow is part of every picture, so it stays as dark at night as at noon, and where two of them overlap the ground is darkened twice.",
  do=["When the atlases are built, move the see-through dark pixels of the shadow into a picture of their own beside the unit, building or tree. No picture has to be drawn again.",
      "All shadows of the ground lie in one layer below everything that stands up (M28). They are drawn as one flat mask, so two that overlap are no darker than one.",
      "Their strength follows the time of day in `dayNight.js`: full by day, thinner at dusk and dawn, none at night. The direction stays, since the pictures are lit from one side.",
      "At night a thin soft patch right under each thing keeps it on the ground. Shadows of lamps and searchlights belong to GV09.",
      "Aircraft keep a shadow of their own, apart from them by their height."],
  gate="Tests: the split loses no pixel of the unit itself, and the strength per hour. Atlas size before and after, frame time with 300 units no more than 0.5 ms above today's. Screenshots of one base at noon, dusk and midnight.")
# Markus, 27 Dec 2026, "Yes" to adding the steel truss, pontoon and lifting bridges
J("BR01", "Steel truss bridge: long, strong and lost one span at a time", "Map", "src/map, src/mapgen", "M", ["M18", "LM02"],
  goal="The wide river crossing of the 1950s: the way across for whole armies, and the first thing both sides want to hold.",
  do=["The generator puts truss bridges over rivers too wide for a plain bridge, on main roads only, 2 vehicle lanes wide so that builders (3x) fit. Small stone bridges carry nothing larger than a tank.",
      "It has several spans of steel girders between stone piers. Each span has its own health and falls alone, with whatever stands on it; the piers stay.",
      "Engineers mend it from either bank, one span after the other (M18). It has more health than a plain bridge: a few shells don't cut it, a bomb or a saboteur's charge under a span does.",
      "Every start is as far from a bridge as the next, and there is always a second way across somewhere, a ford or another bridge."],
  gate="Tests: spans fall and are mended singly, units on a falling span are lost, builders cross, equal distances on 5 seeds, saves; GIF.")
J("BR02", "Pontoon bridge: engineers lay a crossing where there is none", "Unit behaviour", "src/ecs, src/map", "M", ["M18", "U12", "EC04"],
  goal="An army can make its own way over a river. It is quick to lay, easy to break, and gives away where the attack comes.",
  do=["Engineers of any side lay it from the bank they stand on to the bank opposite, up to 8 tiles, one floating piece about every 4 seconds, for steel and a little diesel. The player sees the line, the cost and the time before the order is given.",
      "All land units can use it, one vehicle wide and at half speed. The very largest (builders, tier 4 tanks) can't; the cursor says so.",
      "It is weak: any shell breaks a piece, and what is on that piece is lost. Engineers replace pieces, or take the bridge up again and get half of the steel back.",
      "Ships can't pass a pontoon bridge. It can't be laid on the open sea, only on rivers and narrow channels.",
      "Computer players lay one when every other way over is gone or guarded."],
  gate="Tests: laying, a broken piece, taking it up, refused units and places, blocked ships, routes over it, saves; a headless match in which a computer player lays one; GIF.")
J("BR03", "Lifting bridge: opens for ships, closes for trucks", "Map", "src/map, src/ecs", "M", ["M18", "NV02"],
  goal="One place where the road and the ship channel cross. Whoever holds the control house decides who gets through.",
  do=["Two steel towers with a road span between them that rises straight up. It takes 8 seconds each way and never moves while something is on it; a bell and a red lamp warn first.",
      "Nobody's bridge works by itself: down for vehicles, up when a ship waits, and down again after it. Whoever comes first goes first.",
      "An engineer captures the control house. The owner can leave it to work by itself for friends only, or lock it up or down. The order is a command (E03).",
      "It is the one exception to the rule that bridges stop ships (NV02): routes of ships and vehicles may lead through it and count the wait.",
      "Without power or with its control house destroyed it stays as it is. An engineer cranks it by hand, much slower.",
      "Only maps with a channel or harbour mouth get one, at most two per map and as far from one player as from the next."],
  gate="Tests: a ship and a convoy arriving together, friend and foe, locked up and down, no power, a fall with units on it, saves and replays; GIF.")
J("BR04", "Drawings: steel truss, pontoon and lifting bridges", "Graphics: shared", "art/shared, scripts/art/hd", "M", ["DS-OK", "F09"],
  read=["docs/design-system/building-art-spec.md", "docs/design-system/terrain-art-spec.md"],
  goal="Three bridges of the 1950s in the realistic style, each told from the others by its outline.",
  do=["`br-1950-truss`: grey riveted girders in triangles, stone piers, timber road. Ends, spans and piers join to any length, in both directions. States: whole, damaged, span fallen.",
      "`br-1950-pontoon`: flat boats side by side with steel tracks across them, ropes to the banks. Pieces: bank ramp, boat, broken boat. They bob slightly.",
      "`br-1950-lift`: two lattice towers with counterweights, a road span between them, a small control house with a side's flag. Animation up and down, red and green lamp, plus damaged and fallen.",
      "Units on a bridge stay clearly visible: girders are thin, and the ones in front of a unit fade."],
  gate="All pieces and states join without gaps in both directions in `?debug=roster`, with a tank and a gunboat for size; GIF of the lift; screenshots in the PR.")
J("LM01", "Very large maps: sizes and limits", "Map", "public/assets/data/rules.json, src/mapgen", "M", ["M04"], decisions=["Q19", "Q61"],
  goal="Maps are very large (Markus, 26 Dec 2026: \"Maps will be very large\"). One size per player count (Q19), from data.",
  do=["Put the sizes in rules.json: 256x256 tiles for 1 to 2 players, 384x384 for 3 to 4, 512x512 for 5 to 8. The first campaign mission is 128x128 (CM02, Q61). The engine must hold 1024x1024.",
      "Make the generator reach those sizes: build in blocks where wave function collapse is too slow, off the main thread, with real progress for the loading screen (UI07).",
      "`grep -rnE \"2000|worldBounds\" src` finds sizes fixed at 2000 px (pathfinding, harvesters, selection, GameScene). Take every one from the map instead.",
      "Space start positions and resource fields by travel time, so a bigger map doesn't mean minutes of driving to the first field."],
  gate="10 seeds per size pass MapValidator; a 512x512 map is ready in under 15 s with the page still responding; a unit can be sent from one corner to the other; screenshot of a whole 512x512 map.")
J("LM02", "Grow a map: double it in any direction", "Map", "src/map", "M", ["M01"],
  goal="A finished map can get bigger without losing anything on it. The campaign uses this between missions (CM02).",
  read=["src/map/TileMap.js"],
  do=["Add a function that doubles width and height in one of eight directions: the old map ends up in a corner, or at the middle of an edge. Tiles are stored as y * width + x, so re-index terrain, elevation, flags, building ids and footprints, and unit positions.",
      "Growing moves the old tiles unless it goes southeast. Return the shift, and apply it to everything that stores a position: buildings, units, orders, rally points, camera, seen areas.",
      "`toJSON` saves terrain, elevation and flags only. Leave buildings and units to CM01.",
      "A cliff or water edge must not wall off the new area: check that a tracked vehicle of the largest width can cross the seam."],
  gate="Tests: grow in each direction, and twice in a row; every building stays on the same ground and every order still points at the same place.")
J("LM03", "Terrain renderer for very large, growing maps", "Map", "src/rendering, src/scenes/GameScene.js", "M", ["M02"],
  goal="The terrain renderer from M02 was tested at 160x160. Maps are now 256x256 to 512x512, campaign maps grow to 1024x1024 (Q61), and they grow between missions.",
  read=["src/rendering/ChunkedTerrainRenderer.js", "src/rendering/terrainChunkMath.js"],
  do=["Keep a fixed number of chunk textures in memory, whatever the map size, and free the ones far from the camera.",
      "Read the size from the map each time instead of storing it, and offer a way to redraw everything after the map grows (LM02).",
      "Take the pathfinding size in GameScene from the map too: it is still fixed at 2000."],
  gate="1024x1024 tile map at 60 FPS while panning in a browser; texture memory stays flat while crossing it; test that grows the map and sees the new area drawn.")
J("HM01", "Strip mine sites on maps", "Map", "src/map, src/mapgen", "M", ["M05"],
  goal="Metals come from strip mines that are already on the map (Markus, 26 Dec 2026: \"Mining should exist on maps in existing strip mines\"). Its Mine building on the rim is replaced by HM06 and EC13: a mobile mine unpacks on a seam inside the pit.",
  do=["A strip mine site is a stepped pit of about 8x8 tiles with a ramp, a metal (steel or copper) and an amount. The pit floor blocks building; the level rim has room for a Mine (2x2) within the 3-tile reach, and a road out that is wide enough for the metal truck.",
      "Concrete quarries use the same pit. Diesel stays a seep.",
      "Place sites fairly per start position: a steel and a concrete site near each base, since both are needed from the start (Q59), copper and richer sites further out. Add them to the map format (M09) and to MapValidator.",
      "Show them on the minimap once the player has seen them."],
  gate="10 seeds: every start has a site it can reach with the metal truck, and value per start is equal within 5%; screenshot.")
J("HM06", "Seams in strip mines", "Map", "src/map, src/mapgen", "M", ["HM01", "HM05"], decisions=["Q59"],
  goal="Strip mines are part of the terrain, with the metal in a seam that a mobile mine unpacks on. Markus, 26 Dec 2026: \"What I meant by the strip mines is not a building, but that we need to always put the resources in strip mines that need to be built into the terrain. So there needs to be a seam for the metal and then you unpack a mine (a type of harvestor) on the seam tile and then mining harvestors can go to and from that location\". HM01 built closed pits with a pad on the rim for a Mine building instead.",
  read=["src/map/stripMines.js", "src/map/mapFeatures.js", "src/map/mapFormat.js", "src/map/growMap.js", "src/mapgen/MapValidator.js"],
  do=["Give each site seam tiles: bands of steel, copper or concrete along the benches and floor of the pit. The site's amount is split over them, and a used-up seam tile stays as bare rock.",
      "Vehicles can drive down the ramp and across the pit floor. Leave room for a mobile mine (2x) on a seam while two metal trucks pass each other on the way in and out (Q55), and make the pit bigger than 8x8 if it needs that. Ordinary buildings are still refused in the pit.",
      "Remove the pad on the rim (`minePad`, `canPlaceMineAtStripMine`, the 3-tile reach) and its tests. Add a query for \"is this a free seam tile, and of what\" for EC13.",
      "Steel, copper and concrete are placed only in strip mines, never as loose deposits. The number of sites grows with the map: `placeStripMineSites` still gives 2 players 6 sites on a 256x256 map, the same as on 48x36.",
      "Diesel seeps (`createDieselSeep` in src/map/mapFeatures.js) were built with a pad for a Mine building too: replace it with one seep tile that a mobile mine unpacks on and level ground around it.",
      "Keep seams in saved matches, in the map file format (src/map/mapFormat.js, now without `minePad`) and when the map grows (LM02), and draw them so that they stand out from the pit."],
  gate="10 seeds across 2, 4, 6 and 8 players: every seam can be reached by the widest vehicle that uses it; metal value per start is equal within 5%; no steel, copper or concrete lies outside a strip mine; seams survive growing the map; screenshot of a pit with its seams.")
J("HM05", "Diesel seeps, wild herds and Blossom Trees on maps", "Map", "src/map, src/mapgen", "S", ["HM01", "EC01"], decisions=["Q07", "Q08", "Q59"],
  goal="Maps hold every resource a match needs. M05 places green and blue crystal fields and HM01 places steel, concrete and copper. The generator still places no diesel seeps, wild herds or Blossom Trees.",
  read=["src/map/stripMines.js", "src/mapgen/ResourcePlacer.js", "src/ecs/economy/ResourceFieldSystem.js"],
  do=["Diesel seep: a small deposit with an amount and one seep tile that a mobile mine unpacks on (EC13), with level ground around it for the mine and its trucks. It is not a pit. Diesel comes in from tier 2 (Q59), so seeps sit further out than the first steel and concrete sites.",
      "Wild herd: a spot on open, passable ground with a number of animals, a food amount and a regrowth setting. EC14 and HM03 use up the animals. Place data only; moving animals belong to EC14.",
      "Blossom Tree: one at each green crystal field, in the form EC01's BlossomTreeComponent expects. Blue fields get none.",
      "Place them fairly per start position, clear of strip mines, crystal fields, bases and each other. Return them with the generated map and check them in MapValidator."],
  gate="10 seeds across 2, 4, 6 and 8 players: every start can reach a seep and a herd by ground; diesel and food value per start is equal within 5%; every green field has a Blossom Tree; nothing overlaps; screenshot.")
J("HM07", "Organic, variable-shape strip mine excavations (>= 12x12) with multi-seam benches", "Map", "src/map, src/mapgen, src/rendering", "M", ["HM06"], decisions=["Q55", "Q62", "Q70"],
  goal="Replace the fixed 10x10 square pits from HM06 with organic, variable-sized and variable-shaped terraced terrain excavations (minimum 12x12 tiles up to ~20x28 quarry basins/canyons) forming the environment that holds steel, copper and concrete seam pockets.",
  read=["src/map/stripMines.js", "src/map/growMap.js", "src/map/mapFormat.js", "src/mapgen/MapValidator.js", "src/rendering/ChunkedTerrainRenderer.js"],
  do=["Generate non-rectangular, organic stepped terraces with varied widths, lobes and depths (minimum bounding box 12x12, up to ~20x28 for larger central quarries).",
      "Carve 1 to 3 wide haul ramps (>= 4 tiles wide) so two 2x metal trucks pass cleanly without jamming, and place 2 to 4 distinct seam pockets along the benches and pit floor so multiple (including rival) mobile mines can unpack in the same pit.",
      "Keep ordinary buildings refused inside the excavation while allowing vehicles to drive down ramps and across the floor. Exhausted seam tiles remain bare rock.",
      "Preserve organic pit silhouettes and seam pockets in mapFormat.js, save/load, growMap.js (LM02), minimap rendering and ChunkedTerrainRenderer.js."],
  gate="10 seeds across 2, 4, 6 and 8 players: every pit has bounding size >= 12x12, varied organic shapes (not identical squares), 2+ passing lanes on ramps, reachable seams for 2x vehicles, <= 5% value fairness per start, and survives growMap; screenshot.")
J("HM08", "Offshore water bodies and Marine Oil Seeps on maps", "Map", "src/map, src/mapgen, src/rendering", "M", ["HM05", "M03"], decisions=["Q59", "Q68"],
  goal="Ensure generated skirmish and campaign maps include navigable coastal bays, seas or deep lakes containing rich Marine Oil Seeps reachable by amphibious hover rigs and tanker barges from shore.",
  read=["src/map/mapFeatures.js", "src/map/mapFormat.js", "src/map/growMap.js", "src/mapgen/MapValidator.js", "src/rendering/ChunkedTerrainRenderer.js"],
  do=["Place navigable water bodies (coastal bays, seas or deep lakes) on generated maps across all biomes without blocking wide ground routes between bases and starter strip mines.",
      "Place Marine Oil Seeps (~4x4 tiles, `resourceType: \"diesel\"`, `isMarine: true`, `amount: 360`, `heliumMultiplier: 2`) inside water bodies with fair access per start position (within 5% value).",
      "Persist Marine Oil Seeps in mapFormat.js, save/load and growMap.js, render iridescent oil slicks with bubbling plumes in ChunkedTerrainRenderer.js, and show discovered seeps on the minimap.",
      "Update MapValidator to verify amphibious reachability from every start shore to its marine seep and check overlap freedom."],
  gate="10 seeds across 2, 4, 6 and 8 players: every start has fair amphibious access to a marine oil seep; land routes stay >= 3 tiles wide; screenshot.")

# ---------------------------------------------------------------- Units (behaviour)
U = lambda id, title, size, deps, goal, gate, decisions=(): J(id, title, "Unit behaviour", "src/ecs", size, deps, goal=goal, gate=gate, decisions=decisions)
U("U01", "Selection: click, shift, box, double-click by type", "M", ["M01", "DS11"],
  "Select own units the standard ways; one SelectionSystem (delete the duplicate OptimizedSelectionSystem or the other).", "Hit-test unit tests; GIF.")
U("U02", "Control groups and camera jump", "S", ["U01"], "Ctrl+1-9 assign, 1-9 select, double-tap centres camera.", "Tests.")
U("U03", "Pathfinding: A* for single units, flow fields for groups", "L", ["M01", "E04"],
  "Units path around obstacles per movement class and vehicle width (Q55: big vehicles need gaps as wide as they are); large groups share a flow field.", "100 units cross the map without jams in a benchmark; the same on a 1024x1024 map, where long routes are planned in sectors so an order never stalls the game; a vehicle 3 tiles wide never enters a 2-tile gap.", ["Q55"])
U("U04", "Group movement and formations", "M", ["U03"], "Groups arrive spread out; optional formation drag.", "GIF.", ["Q43"])
U("U05", "Waypoints and command queueing", "S", ["U03", "E03"], "Shift-click queues move/attack/build orders with visible waypoint lines.", "Tests.", ["Q43"])
U("U06", "Unit separation and collision", "M", ["U03"], "Units don't overlap; blocked units wait or repath.", "Stress test 200 units.")
U("U07", "Stances: aggressive, guard, hold, return fire", "S", ["C03"], "Per-unit stance changes auto-targeting and chasing.", "Tests per stance.")
U("U08", "Attack-move and force-fire", "S", ["C03"], "A-click attack-moves; Ctrl-click forces fire on ground or ally.", "Tests.")
U("U09", "Transports: load and unload", "M", ["U03"], "Infantry board transports and unload at a point.", "Test and GIF.")
U("U10", "Deploy: MCV into Construction Yard and back", "S", ["U03"], "MCV (each faction's builder vehicle) deploys into the Construction Yard on valid ground (5x5 tiles, Q56); yard can pack up.", "Tests.")
U("SZ05", "Big vehicles take their real room", "M", ["U03", "U06", "SZ01"],
  "Vehicles block and need as much ground as they show (Q55): builder about 4 x 2.5 tiles, metal truck and mobile mine about 3 x 2, crystal harvester about 2 x 1.5. Pathfinding width, collision, selection ring, click area, health bar and crushing follow the size in the unit's data. The builder checks that the HQ fits before it deploys, and factories open an exit wide enough for what they make. Also check the generator: every base must have a way out at least 3 tiles wide.",
  "Tests per size: takes a 3-tile gap, refuses a 2-tile gap, never overlaps a cliff or wall; a builder leaves a factory and deploys; GIF of the builder passing between buildings.", ["Q55", "Q56"])
# Markus, 27 Dec 2026: "Vehicles have limited fuel/power and can't drive or shoot if empty. Need resupply via supply vehicles or
# return to base. Resupply vehicles include trains, air drops, and special resupply vehicles."
U("FU01", "Vehicle fuel and resupply", "L", ["U03", "C03", "EC18"],
  "Ground vehicles burn fuel by driving and shooting, and stand still without it. They fill up at the base, from supply trucks and from air drops, per docs/gameplay/fuel-and-supply.md. Trains refuel too, see EC22.",
  "Tests for each way to run out and to refuel; mining still runs; screenshot.")
U("U11", "Infantry crushing", "S", ["U06"], "Tracked vehicles crush enemy infantry they drive over.", "Test.", ["Q15"])
U("U12", "Engineers: capture and repair", "M", ["U03", "C07"], "The UNCC Field Engineer, the NALF Salvage Mechanic and the GEC Chemical Survey Engineer enter a building to capture it. Repairing their own works since C08: an engineer who stands beside a damaged building mends it. Taking wrecks apart is EC10, stealing vehicles U17.", "Tests.", ["Q46", "Q47"])
U("U13", "Aircraft and air support", "L", ["U03"], "Aircraft of the 1950s fly over terrain, land, refuel and rearm at their own airbase, airstrip or mooring mast. Three ways of flying: planes that must keep moving and need a runway (jets, attack planes, bombers, turboprop strike planes, cargo planes), slow planes that circle over a spot (Spotter Plane, Armed Trainer), and machines that hover (Tandem-Rotor Helicopter, Rigid Helium Airship Bomber). Read the flight type from data, so that the 2050 quadcopters and VTOLs can use the same code. List: docs/gameplay/units-1950.md.", "Tests.", ["Q12"])
U("U14", "Hidden units and detection", "M", ["FW01"], "Hidden units and buildings: the NALF Mirage Ambush Car (uses glare slats, disruptive nets and oil-smoke baffles; revealed when it fires or is hit), Saboteur, Dug-in Gun, Tunnel Entrance and minefields, and the Stealth Tank in 2050. They show when they fire, when an enemy soldier stands next to them, or inside a detector's radius. Detectors: UNCC Searchlight Tower and Field Engineer (mines), GEC Rangefinder Recon Car and Chemical Survey Engineer, NALF Radio Listening Post.", "Tests.")
U("U15", "Veterancy", "S", ["C03"], "XP from damage and kills; ranks boost stats.", "Threshold tests.", ["Q27"])
U("U16", "Unit acknowledgement hooks", "S", ["U01", "AU01"], "Select/move/attack trigger the unit's response sound with a cooldown.", "Test.")
U("U17", "Saboteur, vehicle theft and the three heroes", "M", ["U03", "C03"], "The NALF Saboteur plants a satchel charge that wrecks a building after a few seconds. The NALF Salvage Mechanic climbs into a badly damaged enemy vehicle and drives off with it (vehicle theft stays NALF-exclusive). The GEC Alpine Marksman (Q67) takes out soldiers from the longest range in the game, one at a time, and there is only one. The UNCC Wall Commander steadies soldiers and crews nearby (they panic later and calm down sooner, EM04), and the NALF Raid Leader makes cars and raiders nearby drive and reload faster. Each side can have one living hero at a time.", "Tests per ability.")
U("U18", "Wild Visceroids: spawning, merging and roaming near Cherenkovite", "S", ["EC09"], "Unprotected infantry killed in Cherenkovite can spawn wild small Visceroids; two small Visceroids merge into a large Visceroid; Visceroids roam near Cherenkovite and attack every faction; nobody can tame or command them (Q66).", "Tests.")
J("U25", "Building garrisoning, bunker clearing and APC firing slits", "Unit behaviour", "src/ecs", "M", ["U09", "C03", "M13"],
  goal="Allow infantry to garrison civilian structures/bunkers and shoot from firing-port transports, while flame, chemical, breaching and squash-head weapons clear garrisons as described across units-1950.md and units-buildings-and-naval-2050.md.",
  read=["docs/gameplay/units-1950.md", "docs/expansion-2050/units-buildings-and-naval-2050.md"],
  do=["Allow own infantry to enter neutral civilian buildings (`M13`) and garrisonable bunkers up to capacity, firing their weapons from inside while the structure absorbs standard kinetic hits; auto-eject survivors with damage if the building collapses (`C07`).",
      "Support `firingPorts: true` on designated transports (`UNCC Tracked Troop Carrier`, `2050 NCZM/ERF APC` and `GOS Eight-Wheel Security Carrier`, SY06) so embarked infantry fire while moving.",
      "Give flamethrowers (`Crystal Burner`), chemical projectors/neutralisers (`Alpine Hazmat Trooper`, `Pressurized Chemical Projector`), `Breaching Tank`, `Squash-Head Tank` (`AB13`) and `thermobaric` warheads bonus anti-garrison damage/clearing."],
  gate="Tests for garrison entry/fire/exit, building collapse ejection, APC firing ports and anti-garrison clearing weapons; GIF.")
J("U22", "Run 1950s runway, loitering and hovering aircraft in matches, with air-to-air interception", "Unit behaviour",
  "src/ecs/air, src/scenes/GameScene.js", "M", ["U13", "C09", "F19"], decisions=["Q12"],
  goal="Wire AirUnitSystem into GameScene with data-driven flight modes ('runway', 'loiter', 'hover') and air-to-air fighter dogfight/escort rules for the 1950s air wings (replacing U13's unwired hardcoded catalog).",
  read=["src/ecs/air/AirUnits.js", "src/scenes/GameScene.js", "docs/gameplay/units-1950.md"],
  do=["Read aircraft specs and `flightMode` (`runway`, `loiter`, `hover`) from `units.json` instead of `AIRCRAFT_SPECS` constants, and register `AirUnitSystem` in `GameScene.js`, `SaveLoad.js` and `hashSimState`.",
      "Implement `runway` takeoff, banking attack runs and runway landing/rearming (`Jet Fighters`, `Ground Attack Plane`, `Four-Engine Bomber`, `Turboprop Strike`), `loiter` orbit circles (`Spotter Plane`, `Armed Trainer`), and `hover` flight/mooring (`Tandem-Rotor Helicopter`, Geneva's two helicopters, `Rigid Helium Airship Bomber`). Read the length of the runway through one function, so that U37 can set who may land.",
      "Add air-to-air interception & escort orders so `Straight-Wing Jet Fighter` and `Swept-Wing Jet` engage enemy bombers, spotters and incoming `Smugglers' Airstrip` / atomic bombers in flight."],
  gate="GameScene integration test spawns and flies all three flight modes, intercepts an enemy bomber with fighters, rearms and survives save/load and replay; GIF.")
J("U23", "Airborne troop transport and heavy-lift vehicle carryall", "Unit behaviour",
  "src/ecs/air, src/ecs", "M", ["U22", "U09", "SZ05"], decisions=["Q12"],
  goal="Enable helicopters to airlift infantry squads over walls and water (UNCC Tandem-Rotor Helicopter, Geneva's Light Mountain Helicopter), sling a light vehicle under Geneva's Four-Rotor Lifter, and heavy-lift carryalls to underslung-lift vehicles across cliffs and sea (2050 Orca Carryall / Chinook).",
  read=["docs/gameplay/units-1950.md", "docs/expansion-2050/units-buildings-and-naval-2050.md", "src/ecs/air/AirUnits.js"],
  do=["Support `air-transport` loading/unloading of infantry squads: helicopter lands on clear passable ground to embark/disembark troops (refusing water, cliffs or blocked footprints) and loses passengers if shot down in flight.",
      "Support `vehicle-carryall` underslung pickup and drop-off of 1 friendly vehicle (including `MCV`, `Harvester`, `Mobile Mine` or tank) across cliffs, rivers and islands, respecting vehicle `SZ05` landing footprint clearance."],
  gate="Deterministic tests for infantry airlift over water/walls, vehicle carryall lift/drop clearance, mid-air shootdown loss and save/load; GIF.")
J("U24", "Core RTS unit commands: Scatter (X), looping Patrol (L), entity Escort/Guard, Hold Fire and WASD hotkey conflict fix", "Unit behaviour",
  "src/ecs, src/core/CommandSystem.js, src/scenes/gameInput.js", "M", ["U05", "U07", "U08", "C03"], decisions=["Q43"],
  goal="Complete the standard RTS unit command card (Scatter, true looping Patrol, target-entity Escort/Guard, Hold Fire stance) and resolve the WASD vs Attack-move/Stop hotkey collision in gameInput.js.",
  read=["src/core/CommandSystem.js", "src/scenes/gameInput.js", "docs/design-system/gameplay-feel.md", "docs/design-system/accessibility.md"],
  do=["Add `COMMAND_TYPES.SCATTER` (`X`): selected units immediately disperse to distinct passable neighbouring tiles to dodge vehicle crush (`U11`), artillery and air runs.",
      "Upgrade `PATROL` (`L`) into a multi-leg loop (`A <-> B` or shift-queued loop) that engages enemies within stance range and resumes the patrol leg, and upgrade `GUARD` (`targetId`) to escort a moving friendly vehicle/aircraft/harvester.",
      "Add `return_fire` and `hold_fire` to `VALID_STANCES` so camouflaged ambush units (`U14`) hold fire until ordered.",
      "Resolve `gameInput.js` unconditionally binding `A`/`S`/`D` to camera scroll so standard RTS command hotkeys (`A` Attack-move, `S` Stop, `X` Scatter, `H` Hold) work cleanly alongside Arrow-key / middle-drag. The keys are in docs/gameplay/keyboard-shortcuts.md; UI12 builds the key map, so use it if it is in."],
  gate="Unit tests for Scatter dispersion, looping Patrol with combat resume, Escort following a moving truck, Hold Fire ambush preservation and conflict-free default hotkeys.")

# Unit emotions. Markus, 26 Dec 2026, picked "Full emotions": "Units feel fear, anger, pride and loyalty, and act on them. Richer,
# but more to build and harder to balance." Every row follows docs/gameplay/unit-emotions.md. Looks and sounds are GU-MOOD and AU08.
EMO = "docs/gameplay/unit-emotions.md"
EM = lambda id, title, size, deps, goal, do, gate, decisions=(), group="Unit behaviour", area="src/ecs/emotion": J(
    id, title, group, area, size, deps, goal=goal, read=[EMO], do=do, gate=gate, decisions=decisions)
EM("EM01", "Emotion rules and numbers", "S", ["F08", "E01"],
   "Plain functions and a data file that work out a unit's fear, anger, pride and loyalty from what happens to it. Nothing in the game uses them yet.",
   ["Put the numbers of section 5 in `public/assets/data/emotions.json` with a schema: events, fading, limits, and which kinds of unit feel (section 4).",
    "Write pure functions in `src/ecs/emotion/`: apply a list of events, fade, panic line, and the damage and rate-of-fire changes.",
    "Whole numbers and simulation milliseconds only (section 6). Don't add the Gamygdala package: section 1 says why."],
   "Tests: each event moves the right feeling; values stay within 0 to 1000; the same events in any order give the same result; a bad data file is refused.")
EM("EM02", "Units feel what happens around them", "M", ["EM01", "C03"],
   "Every unit in a match has feelings that rise with hits, kills, deaths and being outnumbered, and fade again. They don't change behaviour yet.",
   ["Add the emotion component and system. Combat reports hits, kills and deaths as events, applied at the end of the turn in unit id order.",
    "Each unit thinks every 0.5 s, spread over the turns. Find neighbours with the combat map grid, never by looping over every unit. C03 sorts `TargetGrid` by side and only looks up enemies, so add a lookup for friends.",
    "Put the feelings in `hashSimState`, the component list of `src/core/SaveLoad.js` and replays. Units come from a pool (E05): a new unit must start with fresh feelings, not those of the one before.", "Add a line per selected unit to the debug panel."],
   "Tests: the same battle run twice gives the same state hash, also after a save and load halfway; with 1,000 fighting units the system stays under 1 ms a turn on average. A watched match shows fear rise and fade.")
EM("EM03", "Feelings change how units fight", "S", ["EM02", "U15"],
   "Scared units fire slower, angry ones faster, and proud ones hit harder, within the limits of section 2.",
   ["One function gives a unit's damage and rate of fire. Rank (U15) and feelings are both added there, 25% each way at most together.",
    "Each rank raises loyalty and resting pride (section 5)."],
   "Tests for each feeling, for rank and feeling together at the limit, and for a unit that doesn't feel.")
EM("EM04", "Panic: run for cover, then obey again", "M", ["EM02", "E03", "U03", "U06", "U13", "EC03"],
   "A terrified unit runs for cover for 8 seconds at most, then carries out its latest order. It is the only time a unit disobeys.",
   ["Follow section 3: where it runs, when it ends, 20 seconds without a second panic, and a cornered unit fights on.",
    "Keep orders given during panic and carry out the latest one afterwards.", "Panic frightens friends within 4 tiles once, by a small amount.",
    "Commandos and heroes never panic. Aircraft return to their pad (`AirUnitSystem`). A harvester gives up its place in the dock queue (`RefineryDockQueue.release`) if it was loading or waiting, runs to the refinery, and goes back to work afterwards."],
   "Tests: runs away from the enemy and towards cover; ends in time; the order given in panic is carried out; no second panic within 20 s; angry, proud and loyal units obey at every value; a cornered unit shoots back. GIF of a squad breaking and coming back.")
EM("EM05", "Loyalty: what makes units steadier or shakier", "M", ["EM04", "C05", "C07", "C08", "EC04"],
   "How the player treats units changes their loyalty for the whole match, and loyalty decides how soon they panic.",
   ["Up: repaired, near the headquarters, mission won. Down: hit by their own side, headquarters lost, food at zero. Add each amount to `emotions.json`, small enough that one event never moves loyalty by more than 100.",
    "Nobody deserts or changes sides.", "Save loyalty with the unit, so a veteran keeps it in the next campaign mission (CM01)."],
   "Tests for each cause; a unit with full loyalty panics later than one with none under the same fire; loyalty survives a save and load.")
EM("EM06", "Units without orders act on their feelings", "S", ["EM03", "EM04", "U07"],
   "When the player has given no order, feelings steer the unit (vision V2): angry units chase further, scared ones move closer to friends.",
   ["Anger: chase to the edge of what the stance allows, never past it. Hold position never chases.",
    "Fear below the panic line: step back towards the nearest group of friends while still in weapon range, unless the stance is hold.",
    "Any order from the player ends this at once."],
   "Tests per feeling and stance; an ordered unit never does it.")

# ---------------------------------------------------------------- Combat
C = lambda id, title, size, deps, goal, gate, decisions=(): J(id, title, "Combat", "src/ecs/combat", size, deps, goal=goal, gate=gate, decisions=decisions)
C("C01", "Weapon data model", "S", ["F08"], "Weapons from data: damage, rate, range, min range, projectile, splash, targets ground/air.", "Schema tests.")
C("C02", "Armour classes and damage matrix", "S", ["C01", "DS20"], "Damage = weapon vs armour multiplier from data as a pure function, modelled on C&C Tiberian Dawn armour classes (`none`, `wood`, `light`, `heavy`, `concrete`) and warheads (`SA` small arms, `HE` high explosive, `AP` armour piercing, `Fire`/flame, `Laser` Obelisk beam, `Chem`/Tiberium).", "Matrix tests.")
C("C03", "Target acquisition and auto-targeting", "M", ["C02", "E04"], "Units pick targets by threat/priority within range; buildings too.", "Tests.")
C("C04", "Projectiles: instant, ballistic, homing", "M", ["C03"], "Projectile types travel and hit per data; pooled.", "Tests.")
C("C05", "Splash damage and friendly fire rules", "S", ["C04"], "Area damage with falloff; friendly fire per rules.", "Tests.")
C("C06", "Death, wrecks and debris", "S", ["C04", "GV05"], "Units die with effect, vehicles leave timed wrecks.", "GIF.")
C("C07", "Building damage states and destruction", "S", ["C04", "GV04"], "Buildings show damaged states, burn, explode and leave rubble.", "GIF.")
C("C08", "Repair", "S", ["C07"], "Repair per Q46: button, engineer, repair bay. Done; numbers are in `repair` of rules.json.", "Tests.", ["Q46"])
C("C09", "Anti-air rules", "S", ["C03", "U13"], "Air units only hit by AA-capable weapons.", "Tests.", ["Q12"])
C("C10", "Superweapons", "M", ["C05", "B02", "U13", "C09"], "A different 1950s superweapon per side, chosen by Markus on 27 Dec 2026, each charged at its own tier 4 building with a global warning, a targeting cursor and a dramatic effect. UNCC, Atomic Bomber Field: one bomber flies an atom bomb to the target across the map; shoot it down and the bomb is lost. NALF, Crystal Gas Rocket Site: a rocket spreads crystal gas (the drifting cloud of C18) that hurts soldiers and crews for a while and leaves buildings mostly standing. GEC, Splinter Missile Site: one missile splits high above the target circle into a set number of steel darts (start with 24). Each dart gets one target of its own among the enemy buildings, vehicles and soldiers that Geneva can see in the circle at that moment, in a fixed order: up to 6 darts for buildings, then vehicles, then soldiers. A dart kills a soldier or a vehicle and badly damages a building; it misses nothing it was given and hits nothing else, friends included. Darts left over fall on empty ground. Canvas decoys draw darts too (AB03), and soldiers in tunnels or carriers are not targets. The missile can't be shot down, so the answer is the warning, decoys and spreading out. The crystal that it leaves is AB22.", "Tests, including a bomber shot down on its way and the same dart targets in every replay; GIF of each.", ["Q14"])
C("C11", "Napalm, and support powers", "S", ["C04", "U13"], "The UNCC Ground Attack Plane drops napalm along a target line, which burns for a while. Support powers run from the radar building: a UNCC napalm run by two planes, NALF vehicles dropped by cargo plane, and a GEC balloon survey that lifts the fog.", "Tests and GIF.", ["Q12"])
J("C13", "Directional cover behind walls, sandbags and trenches", "Combat", "src/ecs/combat", "S", ["C02", "C05", "B06"],
  goal="Infantry standing behind a wall, sandbag or barricade take reduced direct-fire damage across that barrier, fulfilling UNCC Containment Rifleman ('Better than other soldiers when he stands behind a wall') and DS20 cover rules.",
  read=["docs/gameplay/units-1950.md", "docs/design-system/unit-roles-balance.md", "src/ecs/combat/damage.js"],
  do=["Check whether the fire segment from attacker to an `infantry` target crosses an adjacent intact wall/sandbag/barricade tile (`B06`) on the attacker's side; apply directional cover damage mitigation (`rules.json`, enhanced by unit `wallCoverBonus` on `UNCC Containment Rifleman`).",
      "Flanking fire from the unshielded side, indirect-fire mortars/howitzers, napalm/flamethrowers and chemical gas bypass directional wall cover."],
  gate="Pure unit tests for frontal wall cover, Containment Rifleman bonus, flank bypass and mortar/flame bypass.")
J("C14", "Infantry suppression and going prone under fire", "Combat", "src/ecs/combat, src/ecs", "S", ["C03", "C05"],
  goal="Infantry under sustained or explosive fire drop prone ('hit the dirt') as specified in DS13 and NW02, trading movement speed for reduced small-arms and splash damage.",
  read=["docs/design-system/unit-art-spec.md", "src/ecs/combat/damage.js"],
  do=["Add deterministic suppression state to infantry when hit or caught near small-arms/HE splash: past threshold they enter `prone` for a few simulation seconds, switching sprite animation state to `prone`, reducing incoming `SA`/`HE` damage and lowering move speed to crawl pace.",
      "Direct player `Scatter` (`U24`) or sustained calm clears `prone`; flamethrowers, chemical sprays and vehicle crushing (`U11`) ignore prone damage reduction."],
  gate="Deterministic tests for entering prone under fire, crawl speed, damage reduction, flame/crush bypass and recovery.")
J("C15", "Independent turret traverse, casemate hull-aiming, stationary accuracy and flank armour", "Combat",
  "src/ecs/combat, src/rendering", "M", ["C03", "C04"], decisions=["Q52"],
  goal="Separate turret rotation from hull heading, enforce casemate hull-turning arcs, reward stationary firing vs flank shots per DS19 §3 and units-1950.md (Line Tank, Ambush Gun, Casemate Destroyer, Recoilless Gun Jeep).",
  read=["docs/design-system/gameplay-feel.md", "docs/gameplay/units-1950.md", "src/ecs/combat/targeting.js"],
  do=["Track deterministic `turretRotation` alongside hull `rotation` on turreted vehicles and multi-turret ships (`DS19` traverse rates); casemate vehicles (`hasTurret: false`, narrow `fireArcDeg`) must rotate their hull toward the target before firing.",
      "Draw it from two pictures, hull (`<id>`) and turret (`<id>-turret`), each in 16 directions: 32 pictures, where one picture for every pair would be 256. The 3D models have the turret as a part of its own; render it alone with the hull hidden, and keep the turret's own shadow on the hull soft. Until a vehicle has a turret picture, its whole picture turns as today.",
      "Support unit data modifiers for stationary fire bonus (`Line Tank`, `GEC` rangefinders) vs firing-on-the-move dispersion/cooldown.",
      "Apply configurable side/rear directional armour multipliers on `heavy` armoured vehicles when hit outside their frontal glacis arc (rewarding `Recoilless Gun Jeep` and `Mirage Ambush Car` flanking runs)."],
  gate="Deterministic tests for independent turret traverse, casemate hull rotation before firing, stationary vs moving cadence and front vs rear hit damage.")
J("C16", "High-ground sight advantage, cliff occlusion and direct vs indirect ballistic fire", "Combat",
  "src/ecs/combat, src/fog", "M", ["M01", "FW01", "C03", "C04"],
  goal="Use TileMap elevation so crater/pit rims grant sight and range over low ground while cliffs block low-ground vision and flat direct-fire trajectories, distinguishing mortars/howitzers from direct cannons (Storyboard I panel 4.1, units-1950.md).",
  read=["src/map/TileMap.js", "src/fog/VisibilityGrid.js", "src/ecs/combat/ProjectileSystem.js", "docs/gameplay/units-1950.md"],
  do=["In `VisibilityGrid`, block low-ground sight rays at higher cliff edges (unless spotted by aircraft, `Tethered Rangefinder Balloon` or a high-ground friendly unit) and grant `+1` tile sight/range bonus to elevated ground units firing downhill.",
      "Distinguish direct-fire weapons (`trajectory: 'direct'`, occluded by higher cliffs and solid concrete blast walls) from indirect arcing weapons (`trajectory: 'ballistic'` on `Mortar Gunner`, `Siege Howitzer`, `Rocket Truck`, `Chemical Mortar`, firing cleanly over hills and walls)."],
  gate="Tests for low-to-high cliff sight occlusion, high-ground downhill bonus, direct-fire cliff/wall blocking and mortar/howitzer indirect fire over ridges.")
C("C17", "Show shots, explosions and building damage in a match", "M", ["C04", "C07", "GV01", "GV02", "GV03", "GV04"], "The pictures (`art/shared/fx-*`, the `damaged`, `critical` and `destroyed` frames of every building) and the rules (`ProjectileSystem`, `BuildingDamageSystem`) are finished, but a match draws none of it. Show muzzle flashes, shots in flight, impacts, scorched and burning buildings, their explosion and rubble, within the limits of `docs/design-system/effects.md`.", "Tests, and a GIF from a running match.")

# ---------------------------------------------------------------- Economy
E = lambda id, title, size, deps, goal, gate, decisions=(): J(id, title, "Economy", "src/ecs/economy", size, deps, goal=goal, gate=gate, decisions=decisions)
E("EC01", "Resource fields: harvest, deplete, Blossom Tree regrowth", "S", ["M05"], "Fields and deposits hold amounts; harvesting reduces them stage by stage. Cherenkovite is the `crystal` resource: green fields regrow, seeded slowly by Blossom Trees, and rich blue deposits do not (Q08). Crystals are gathered straight from the field by the crystal harvester, so set `requiresMine` to false for crystal in rules.json and its tests (Markus, 26 Dec 2026). Steel, copper, concrete and diesel need a Mine (EC13).", "Tests.", ["Q07", "Q08"])
E("EC02", "Harvester behaviour loop", "M", ["EC01", "U03"], "Wire the existing HarvesterAISystem for the crystal harvester: find crystal field, gather, return, unload, repeat; handle lost refinery/field. Each kind of harvester takes only its own resource (from its data), so HM03 and HM04 can reuse the loop.", "3-minute sim income within expected range.")
E("EC03", "Refinery docking and unload queue", "S", ["EC02"], "Crystal harvesters, food harvesters and metal trucks queue at the refinery dock and unload their own resource; the dock and the queue fit a vehicle 3 tiles long; unload animation time.", "Tests.")
E("EC04", "Stockpiles, recipe costs and spending", "S", ["EC02"], "A stockpile per faction for food, concrete, steel, diesel, copper, crystal, dirty energy and clean energy (src/game/resources.js). Recipe costs are deducted step by step as things build; clean energy can stand in for dirty; a missing resource pauses the build and is named to the player.", "Tests.")
E("EC05", "Power system", "M", ["EC04"], "Power produced/consumed, split into dirty (boiler plants, refinery) and clean (advanced plants, captured substations); low power slows production and disables some defences; buildings that need clean energy say so.", "Tests.", ["Q16"])
E("EC06", "Sell buildings", "S", ["EC04"], "Sell refunds half of the recipe cost, with sell animation.", "Test.")
E("EC07", "Upkeep or population cap", "S", ["EC04"], "Per Q18.", "Tests.", ["Q18"])
E("EC08", "Cherenkovite storage: Refineries and Cherenkovite Silos", "S", ["EC04"], "Cherenkovite Refineries and Silos set how much Cherenkovite (`crystal`) a faction can store; excess harvested Cherenkovite requires silos; destroying or capturing filled silos spills/transfers stored Cherenkovite as in classic C&C.", "Tests.")
E("EC09", "Cherenkovite infantry hazard", "S", ["EC01"], "Unprotected infantry taking a path across Cherenkovite take crystal toxin damage (vehicles and soldiers in sealed suits are immune, in the 1950s Geneva's Alpine Hazmat Trooper; nobody heals in it).", "Tests.", ["Q08"])
E("EC10", "Wrecks: salvage, towing and recycling", "S", ["EC02", "C06"], "Wrecks are worth something, to each side in its own way. The NALF Salvage Mechanic strips them on the spot for steel and copper, and the Breaker's Yard recycles captured vehicles into part of their recipe. The UNCC Recovery Tank tows its own wrecks to a Field Workshop, where they are rebuilt for part of the price. The GEC Chemical Survey Engineer samples wrecks for assay recovery at the Ordnance Calibration Bay, speeding up research. Vehicles that take whole wrecks apart are EC33.", "Tests.")

AB = lambda id, title, size, deps, goal, gate: J(id, title, "Unit behaviour", "src/ecs", size, deps, read=["docs/gameplay/units-1950.md", "docs/gameplay/buildings-1950.md"], goal=goal, gate=gate)
AB("AB01", "Wall Layer: concrete walls laid while driving", "S", ["B06", "U03"], "The UNCC Wall Layer carries six wall pieces and lowers them behind it along a line the player drags. It reloads at a Tank Works or from a supply truck.", "Tests; GIF.")
AB("AB02", "Spotting for artillery", "S", ["FW01", "C03"], "Artillery reaches further than it sees. It may fire at anything its own side sees within range, so a UNCC Spotter Plane, a GEC Rangefinder Recon Car or Tethered Rangefinder Balloon lengthens its reach, and shooting the spotter down blinds it.", "Tests with and without a spotter.")
AB("AB03", "Decoys: canvas tanks and factories", "M", ["FW01", "B02", "C03"], "The NALF Decoy Truck sets up canvas Salvaged Tanks, and the Decoy Site looks like a Desert Workshop. The enemy, computer players included, sees and targets them as real until they are hit once or a detector is near. The owner always sees that they are canvas.", "Tests for what each side is told, also in saves; GIF.")
AB("AB04", "Smoke screens", "S", ["FW01", "C03"], "The NALF Smoke Truck lays smoke for about 10 seconds. Units can't aim into, out of or through it; shells already in the air still land.", "Tests; GIF.")
AB("AB05", "Mines: lay, find and clear", "M", ["C05", "U14"], "The NALF Saboteur lays single mines and the Minefield is built like a building. They go off under enemy vehicles, stay hidden from the enemy, and the UNCC Field Engineer and Breaching Tank and the GEC Chemical Survey Engineer and Rangefinder Recon Car find or clear them. Own units drive around them.", "Tests.")
AB("AB06", "Tunnels for soldiers", "M", ["B02", "U09"], "Soldiers who enter one NALF Tunnel Entrance come out at another of the same owner after a short time. If the last exit is destroyed, those inside come out where they went in.", "Tests, also in saves; GIF.")
AB("AB07", "Field repair vehicle", "S", ["C08"], "The UNCC Recovery Tank repairs damaged vehicles near it, one at a time, for part of the price, and goes to the next by itself.", "Tests.")
AB("AB08", "Geneva precision rangefinders and autoloader fire-control", "M", ["C03", "AB02"], "GEC stereoscopic rangefinder tanks and oscillating autoloaders gain longer range, faster projectile velocity and rapid cadence when stationary or spotted by a Rangefinder Recon Car or Tethered Rangefinder Balloon, offset by lighter armour than UNCC.", "Tests stationary vs moving and spotted vs unspotted; GIF.")
AB("AB09", "Unstable chemical compounds: cook-off, breech misfire and volatile blast", "S", ["C04", "C05"], "Expand the deterministic VolatileComponent rules across GEC's per-faction 1950s unit defs once F19 splits them: Tier 1 zero volatility, Tier 2 mild destruction blast only, Tier 3–4 critical cook-off below 35% HP, rare breech misfire splash and violent chemical blast damaging friend and foe alike. The Twin-Drum Experimental Tank has the highest misfire chance.", "Tests per tier and deterministic replay.")
AB("AB10", "Rocket-Assisted Chemical Mortar residue and Crystal Burner", "S", ["C05", "EC02"], "A shell of the GEC Rocket-Assisted Chemical Mortar leaves a small reactive patch of Cherenkovite residue that hurts soldiers and can be harvested. The UNCC Crystal Burner destroys patches and holds back growing fields.", "Tests.")
AB("AB11", "Volatile Charge Sapper and Alpine Hazmat Trooper", "S", ["C04", "EC09"], "The GEC Volatile Charge Sapper launches unstable hypergolic glass flasks that splash heavily and burst if he is killed. The Alpine Hazmat Trooper resists Cherenkovite dust and sprays pressurized neutraliser.", "Tests; GIF.")
AB("AB12", "Stratospheric Railway Gun", "S", ["C04", "C07", "AB02"], "The UNCC's tier 4 gun shells buildings up to half a map away. Each shot takes long to load, warns the target with a whistle, and needs a unit or spotter of its own side that sees the target. It turns slowly and has a wide dead zone around it. It is a building, not a superweapon: that is the atom bomb (C10).", "Tests for range, dead zone and sight; GIF.")
AB("AB13", "Squash-head shells and the wire-guided missile", "S", ["C04", "AB08"], "Two GEC weapons of tier 3 (docs/gameplay/units-1950.md). The Squash-Head Tank's shells do good damage to armour and more to bunkers, walls and buildings, and little to soldiers beside the target. The Wire-Guided Missile Carrier steers one slow missile at a time along a wire: it follows a moving vehicle and hits hard, but the carrier must stand still and keep the target in sight until it lands. If the carrier moves, is destroyed or loses sight, the missile falls short. It can't shoot at aircraft.", "Tests per weapon, including a missile that loses its carrier, and deterministic replay; GIF.")
AB("AB14", "Foam Tender: fires, cook-offs and slowed vehicles", "S", ["C04", "AB09"], "The GEC Foam Tender (tier 3) sprays foam on the ground and on vehicles. Foam puts out burning oil and burning vehicles, stops a badly damaged friend from cooking off (AB09) while it lasts, and slows every vehicle that drives through it, friend or foe. It fades after a while and does nothing to soldiers. The tender has no gun.", "Tests; GIF.")
AB("AB19", "Geneva's small computers and batteries", "M", ["AB08", "C04"], "What the crystal gives GEC on the battlefield (docs/gameplay/units-1950.md). Geneva's guns and tanks near a Computing Truck (tier 3) reach further and spread less; several trucks don't add up, and the bonus ends when the truck is destroyed. The Alpine Half-Track Carrier can switch to its crystal battery: for a while it makes no engine noise and uses no diesel, then the engine charges it again. Numbers go in as data.", "Tests: bonus inside and outside the circle, two trucks, a lost truck, battery empty and charged, saves; GIF.")
AB("AB20", "Crystal sickness, UN Doctors and the Field Hospital", "M", ["EC09", "C08", "EM05"], "Soldiers hurt by Cherenkovite (EC09) stay sick when they leave it: part of their health can't come back by itself. A UNCC UN Doctor heals soldiers near him one at a time and cures the sickness, and the Field Hospital does both for every soldier beside it. The doctor is unarmed. In a town he raises its trust in the UN a little (GM05, where that is built). On the other two sides the sickness wears off slowly near the headquarters. Vehicles and crews in sealed suits don't get sick.", "Tests: getting sick, healing, curing, wearing off, saves; GIF.")
AB("AB21", "Council Tent: courage comes back sooner", "S", ["EM04", "B02"], "NALF soldiers and crews near a Council Tent calm down sooner and panic later, by a small amount set in `emotions.json`. Several tents don't add up. It names no faith and shows no symbol of one.", "Tests: inside and outside the circle, two tents, a destroyed tent.")
AB("AB22", "Crystal left behind by the Splinter Missile", "S", ["C10", "AB10", "EC29"], "Where a dart of the GEC Splinter Missile lands, a small patch of Cherenkovite grows (Markus, 27 Dec 2026: it hurts infrastructure and needs to be cleaned up by harvesters). It slowly damages buildings, walls, power lines, pipes and tracks beside it, whoever owns them, and hurts soldiers like any crystal (EC09). It does not spread and never goes away by itself. A crystal harvester of any side can be sent to clear it and keeps the crystal; a UNCC Crystal Burner destroys it. The owner of a damaged building is told once where the patches are, and idle harvesters nearby take them first. Repairs hold only once the patch is gone.", "Tests: damage beside a patch and none further away, clearing by harvester and burner, the notice, computer players clearing it, saves and replays; GIF.")
E("EC11", "Pollution and smog", "M", ["EC05", "DS27"], "Match-wide smog from 0 to 100, raised by dirty energy and lowered by clean energy, with the four tiers in src/game/resources.js: Clean Skies, Industrial Haze, Acid Smog, Blackout Crisis. Higher tiers cut farm yield, crystal regrowth, building health and dirty plant output.", "Deterministic sim tests for all four tiers.")
E("EC12", "Trading between resources", "S", ["EC04", "EC15"], "Exchange command for all eight commodities (`food`, `concrete`, `steel`, `diesel`, `copper`, `crystal`, `plastics`, `helium`): 4:1 at first, 3:1 with a working refinery, 2:1 with a captured trade depot (M13). The trade, hunt and energy buttons on the resource bar change match state directly: send them through the command system (E03) instead.", "Tests for each rate, for refused trades and for replay of a trade.")
E("EC13", "Mobile mine: unpack on a seam and dig", "M", ["EC01", "U10", "HM05", "HM06", "HM07"], "The mine is a vehicle, a type of harvester, not a building that is placed (Markus, 26 Dec 2026). Unit id `mobile-mine`, 2x size, made in the vehicle factory from tier 1. It drives down a ramp into a strip mine (HM07), unpacks on a free solid seam tile (`steel`, `concrete`, or `copper` — never oil/diesel seeps, which use `oil-rig` in EC16), and digs into its own store until full or the seam is used up. It runs off-grid (0 base power). Once unpacked it stays (Q63): when the seam runs out the mine is spent, and the player builds a new one for the next seam (EC20 takes out the packing up that was built first). Several mobile mines (including rivals) can work separate seam pockets in one pit. Unpacked it replaces the old `mine` building entry: remove `mine` from the build menu and replace the 3-tile linking rule (`miningRadius`, `isDepositWithinMineRange`, MineComponent.linkNearbyNodes) with the seam pocket it occupies.", "Tests: refused off a solid seam, on a taken seam, and on an oil seep; unpacks, digs, fills and stops; refuses to pack up; digging ends when destroyed; saved and loaded while unpacked; GIF.", ["Q63"])
E("EC14", "Farms, wheat, livestock and hunting", "M", ["EC01", "B02", "HM05"], "A Farm grows wheat fields around it (tier 1), then pasture with sheep, pigs and poultry (tier 2), then cattle (tier 3). Fields and animals hold food for the food harvester (HM03) to collect. Armed units can also hunt wild herds: the `Hunt +Food` button on the resource bar gives food without end today, so replace it with a real hunt that uses up animals on the map.", "Tests for each tier, for smog cutting the yield once EC11 is in, and for a herd that runs out.")
E("HM03", "Food harvester: wheat and animals", "M", ["EC02", "EC03", "EC14"], "A second harvester for food (Markus, 26 Dec 2026: \"two harvesters, one for crystal mining (1.5x) and one for wheat/animals 1x\"). Unit id `food-harvester`. It reaps ripe wheat fields and collects livestock and wild herds, then unloads food at the refinery. Wheat grows back; a herd grows back slowly while some animals are left. Animals are part of the map, not units a player commands, so the no-walking-machines rule does not touch them. Farms and wild herds (EC14) are where the food stands. It leaves two animals of each herd. Automatic behaviour: docs/gameplay/work-vehicles.md, by the shared rules of U30 once they exist.", "Tests: goes only to food, never to crystals; switches between wheat and animals when one runs out; wheat regrows; 3-minute sim income within expected range; GIF.")
E("HM04", "Metal truck: from Mobile Mines and onshore Oil Rigs to the refinery", "M", ["EC03", "EC13"], "Unit id `mine-truck` (2x size). Loads solid commodities (`steel`, `concrete`, `copper`) from unpacked `mobile-mine` units inside strip mines (EC13) AND loads onshore `diesel` (plus co-extracted `helium` once EC17 is active) from unpacked onshore `oil-rig` units (EC16), drives to the nearest friendly refinery, unloads and returns. Several trucks can share one mine or rig. If the mine/rig is destroyed or spent, or the refinery is lost, the truck looks for another or waits at base. The truck never digs or drills, and other harvesters never load at a mine or rig.", "Tests: full round trips from both a mobile mine and an onshore oil rig; two trucks sharing one rig; mine/rig destroyed or spent, and refinery destroyed; stockpile equals extracted minus in-transit; GIF.")
E("EC15", "Ten-resource schema (plastics & helium) and Tier 1 mining bootstrap", "M", ["EC04", "DS27", "B01"], "Expand the economy from 8 to 10 resources (+ smog) by adding Tier 3 commodities `plastics` (colour `#C084FC`, refined from diesel at the Petrochemical Plant) and `helium` (colour `#67E8F9`, co-extracted at oil rigs with the Helium Separator) across `src/data/gameData.js`, `src/game/resources.js`, JSON schemas, `public/assets/data/rules.json`, and `src/theme` (`DS27` colours & 24x24 icons). Fix the Tier 1 bootstrap soft-lock: raise `startingResources` in `rules.json` to `concrete: 40, steel: 35` (`25 food`, `12 dirty-energy`, `0` for Tier 2+ resources), spawn 1 free `mobile-mine` + 1 free `mine-truck` alongside each player's starting builder/MCV at match start (wired into `GM01`), and audit `units.json`/`buildings.json` so no Tier 1 item costs Tier 2+ resources.", "Schema and resource tests pass for all 10 resources; match start gives 1 mobile-mine + 1 mine-truck + 40 concrete + 35 steel; test confirms zero Tier 1 items cost Tier 2+ resources.", ["Q59", "Q69", "Q71"])
E("EC16", "Onshore Mobile Drilling Rig, Offshore Amphibious Rig, Amphibious Tanker and oil-fire hazard", "L", ["EC13", "HM04", "HM08", "EC15", "C05"], "Implement player-built oil extraction vehicles (Q68): (1) Onshore `oil-rig` (2x land vehicle, Tier 2 at Vehicle Factory) drives to a land diesel seep (HM05), unpacks off-grid (0 base power) into a pumping derrick, fills its store for `mine-truck` pickup, and stays there for good (Q63); (2) Offshore `offshore-oil-rig` (2x amphibious barge on wheels or tracks, Tier 3, unlocked by Deep-Drill & Offshore Platform tech) drives over land into the water and unpacks over a marine oil seep (HM08), also for good: to tap another seep the player builds another rig; (3) `tanker-barge` (2x amphibious tanker, Tier 3) hauls offshore `diesel` (and `helium`) across water and land directly to the nearest friendly refinery without needing a warship Shipyard. Destroying an active unpacked `oil-rig`, `offshore-oil-rig`, or loaded `tanker-barge` triggers a multi-second burning oil-fire / slick AoE hazard (C05) around the wellhead; once the fire dies out, the underlying seep stays intact to re-tap. Neutral capturable Oil Derricks (M13) remain separate bonus trickle structures. Automatic behaviour: docs/gameplay/work-vehicles.md, by the shared rules of U30 once they exist.", "Tests: onshore rig unpacks, pumps and refuses to pack up; offshore rig & tanker amphibious land-water-refinery loop; burning oil-fire spawns and expires leaving seep intact; save/load while unpacked; GIF.", ["Q68"])
E("EC17", "Petrochemical Plant and the 6 Oil Rig technologies (plastics & helium production)", "L", ["EC15", "EC16", "EC05", "B01"], "Put back the plastics and helium costs listed in PR 251, which took them out because nothing made those two yet. Wire the 3x3 Tier 3 `petrochem` base building (requires `refinery` + at least one unpacked `oil-rig` or `offshore-oil-rig`, draws base power and emits smog) that cracks stockpiled `diesel` into `plastics` and hosts all 6 Oil Rig & Petrochemical technologies: (1) Deep-Drill & Offshore Platform (unlocks `offshore-oil-rig` + `tanker-barge`, plus a second deep-core reserve on depleted land seeps); (2) Wellhead Helium Separator (unpacked onshore & offshore oil rigs co-extract `helium` alongside `diesel`, with 2x helium yield on marine & deep-core wells); (3) Polymer Cracking (continuous/batch `diesel -> plastics` synthesis at `petrochem`); (4) High-Octane Refining (+15% speed & acceleration for friendly diesel-powered ground vehicles); (5) Napalm & Chem-Fuel Munitions (damage/burn upgrade and unlock hook for flame, napalm & volatile chemical weapons); (6) Scrubbed Cracking & Pipeline (+50% dirty-energy per diesel burned with -50% smog, halves `petrochem` smog emissions, and adds direct pipeline trickle from nearby onshore rigs within range).", "Deterministic sim tests cover all 6 technologies, `diesel -> plastics` cracking, wellhead `helium` co-extraction (2x offshore/deep), power slowdown at `petrochem`, smog halving, and pipeline trickle.", ["Q69"])
E("EC18", "Run mining, hauling, harvesting and unpacking in a real match", "M", ["EC02", "EC03", "EC04", "EC13", "HM04", "EC15", "U10"], "The economy systems are built and tested, but the match never runs them: `src/scenes/GameScene.js` adds no `MobileMineSystem`, `MetalTruckSystem`, `ResourceFieldSystem`, `HarvesterAISystem` or `McvDeploySystem`, so nothing digs, hauls, harvests or unpacks when you play. Add them to the match world in a fixed order, with the match's own strip mines, seeps, resource fields and tile map, and point unloading at the same stockpile that the resource bar shows. After the map grows (`growMap` in GameScene) they must use the moved sites, not the old ones. Give the player one order for the selected builder or mobile mine to unpack, sent as a command so that replays and saves keep it, and say why when it is refused. `mobile-mine` and `mine-truck` have no entry in `public/assets/data/units.json`: a match logs that both unit types are not found, the factory can't build more of them, and the free pair at match start comes from `STARTING_UNIT_FALLBACK_SPECS` without a `SpriteComponent`, so it can't be seen. Add both entries with placeholder values like the builder's (the stats rows set the real ones), let `EntityFactory.createUnit` give them their mine and truck components wherever they are made, remove the fallback, and draw a plain placeholder in the right size (2x) until their own art lands.", "Test on the real GameScene, not on a system alone: a match starts without a missing unit warning; a mobile mine and a metal truck made in the factory work like the free pair; a mobile mine unpacks on a seam, a metal truck carries the ore to a refinery and the player's stockpile rises; the same still works after `growMap` and after save and load. Leaving and entering the match 10 times leaves no system behind. GIF from a running match with the mine and truck visible.")
E("EC20", "Mobile mine stays once unpacked: take packing up out", "S", ["EC13", "HM04"], "Markus decided on 26 Dec 2026 that choosing a seam is final: a mine that runs out is spent, and the player builds a new one for the next seam (Q63). EC13 was built with packing up and moving. Take `packUpMobileMine` out of `src/ecs/economy/MobileMineSystem.js` and its exports, together with its state, events and tests, and the case in `src/ecs/economy/MetalTruckSystem.js` for a mine that packed up. A `deploy` order with `deployed: false` on a mine does nothing and gives a reason. A spent mine stays standing with whatever is left in its store, so that a truck can still fetch it, and it doesn't dig again. Only the packing up goes: the mine itself stays, and the builder still packs up (U10).", "Tests: an unpacked mine refuses to pack up or drive off; when its seam runs out it is spent, and trucks empty its store and then look for another mine; a saved match with an unpacked mine loads; `grep -rn packUpMobileMine src` finds nothing.", ["Q63"])
E("EC19", "One mobile mine per patch of seam", "S", ["EC20", "HM07"], "A pit has a few separate patches of metal, and each patch takes one mine (Markus picked \"Several, one per patch of seam\" on 26 Dec 2026: \"A pit has a few separate patches of metal. More mines dig it out faster, and rivals can share or fight over one pit.\"). Today `isSeamTileOccupied` in `src/ecs/economy/MobileMineSystem.js` only refuses the very same tile, so several mines fit on one patch. Refuse a patch (`pocketId`) that holds any unpacked mine, own or rival, and let the unpacked mine dig every tile of its patch, one after another, so that no ore is left out of reach. The patch is free again when its mine is destroyed.", "Tests: a second mine is refused on another tile of the same patch and accepted on the next patch of the same pit; the same with a rival's mine; one mine empties its whole patch; a destroyed mine frees the patch; the total dug equals the patch's amount.")

E("EC21", "Power by distance: substations, high voltage lines and the split power bar", "L", ["EC05", "EC18", "B01", "B02", "B04"], "Markus, 27 Dec 2026: \"power can only reach a certain distance from power plants\". A power plant or substation feeds the buildings that its range touches; a building without power stands dark and does nothing. Substations are joined by high voltage lines: the game suggests the path, the player drags it anywhere or sets every pylon by hand, and it crosses water and cliffs. Every pylon can be shot. The range shows as a yellow area (key O, and by itself while a power plant or a line is placed), and the power bar has a local and a global half. The match also gets its first build list and placement. Rules: docs/gameplay/power-and-transport.md.", "Tests for ranges, lines, cutting and mending, saves; played in the real game.")
E("EC22", "Base stocks, pipelines, undersea lines, railways and transport upgrades", "L", ["EC21"], "Markus, 27 Dec 2026: \"Each base has its own stock\", a base spends only what was delivered to it or what its lines bring, and the resource bar shows local and global. Pipelines and undersea pipes carry diesel, undersea cables carry power, and trains carry steel, copper, concrete, food and crystal. Lines work by themselves (first what a base is building with, then evening out) until the player clicks one and gives it orders. Every faction can buy faster and longer lines in tier 2, and its own specialty in tier 3: armoured trains and longer lines, buried cables and pipes, or power through the air. Rules: docs/gameplay/power-and-transport.md.", "Tests for stocks, flows, trains, orders, upgrades and saves; played in the real game.")

# ---------------------------------------------------------------- Ships and docks (Markus, 27 Dec 2026: "We need ships as well and a pier and a naval yard")
# Unit ids: gunboat, landing-craft, frigate, cruiser. Building ids: naval-yard, pier. Their art and stats are per-faction rows below.
SHIPS_DOC = "docs/gameplay/ships-and-docks.md"
NV = lambda id, title, group, area, size, deps, goal, do, gate, decisions=("Q13",): J(
    id, title, group, area, size, deps, goal=goal, read=[SHIPS_DOC] if id != "NV01" else
    ["docs/design-system/unit-roles-balance.md", "src/map/TileMap.js", "src/map/mapFeatures.js", "docs/expansion-2050/units-buildings-and-naval-2050.md"],
    do=do, gate=gate, decisions=decisions)
NV("NV01", "Ship and dock rules and numbers", "Unit behaviour", "docs/gameplay, public/assets/data", "S", ["F08", "C02", "DS20"],
   "One short page of rules (`docs/gameplay/ships-and-docks.md`) and the shared data that every ship, naval yard and pier row builds on.",
   ["Five ship roles per faction: `gunboat` (tier 1, fast and cheap, near-shore fights), `landing-craft` (tier 1, carries units, barely armed), `frigate` (tier 3, anti-air and anti-ship escort), `cruiser` (tier 4, slow, shells the shore from far away), `aircraft-carrier` (tier 4, slow and dear, a floating airfield with little to defend itself; its own rules are NV11).",
    "Real size on the water in tiles, length x width: gunboat 3x1, landing craft 5x3, frigate 5x2, cruiser 8x3, aircraft carrier 10x3.",
    "Two buildings: `naval-yard` (tier 1, 6x4 tiles, half on the shore and half in the water, makes and repairs ships) and `pier` (tier 2, 2x6 tiles, the first 2 on land and the other 4 over water, loads and unloads).",
    "Tier 1 ships and the naval yard are only offered on maps with a sea (Q75), and need no building above tier 1.",
    "Add a `naval` armour class to armour.json and its multipliers to warheads.json. Give target cost, health, speed, range and damage bands per role, costing only resources their tier has unlocked (Q59).",
    "The hover barges of EC16 stay as they are: they need neither a naval yard nor a pier to work."],
   "The data tests pass with the new armour class; every warhead has a multiplier for it.", ["Q13", "Q59"])
NV("NV02", "Ships sail: water routes, turning and collisions", "Unit behaviour", "src/pathfinding, src/ecs", "M", ["NV01", "U03", "U06"],
   "Ships move by water only, on the `naval` movement class that TileMap and NavMap already have.",
   ["Routes by ship width, so that a cruiser never enters a channel narrower than itself. Long routes are planned in sectors, like land routes.",
    "Ships turn in an arc instead of on the spot, keep clear of each other, piers, naval yards and offshore oil rigs, and never overlap the shore.",
    "Bridges stop ships, except a lifting bridge (BR03) that is up. An order onto land sends the ship to the nearest water it can reach; an order to another sea with no way through is refused, with the reason."],
   "Tests: each ship size takes a channel that fits and refuses one that is too narrow; 30 ships cross a 512x512 map without a jam; GIF.")
NV("NV03", "Build on the coast: naval yard and pier placement", "Base building", "src/ecs/building, src/ui", "M", ["NV01", "B02"],
   "The naval yard and the pier can only stand on a coast, turned to face the water.",
   ["The placement ghost turns to fit any of the 4 shore directions by itself; a key turns it by hand. Land tiles must be buildable shore or ground, water tiles must be open water.",
    "Refuse a place where the water side can't be reached by ship from the open sea, or where the new building would close a channel, and say why.",
    "Land units can walk and drive on the pier's deck. The water under it is blocked for ships. Update the routes when either is built or destroyed."],
   "Tests per direction, for each refusal and for the routes after a pier is destroyed; screenshot of the green and red ghost.")
NV("NV04", "Naval yard makes and repairs ships", "Base building", "src/ecs/building, src/ui", "M", ["NV02", "NV03", "B04", "B05"],
   "The naval yard is the factory for ships, and the only place that repairs them.",
   ["Ships get their own tab in the build menu. It is greyed out, with the reason, until the player owns a naval yard.",
    "A finished ship leaves on the water side and sails to the rally point. If its exit is blocked it waits, without losing the build.",
    "A damaged ship sent to a yard docks and is repaired for a price, one ship at a time per yard, others wait in line.",
    "Each yard builds one ship at a time, with up to 5 in its own line (B04). A second yard builds beside it."],
   "Tests for building, a blocked exit, rally points, repair and its cost; GIF.")
NV("NV05", "Landing craft: load, land on a beach and unload", "Unit behaviour", "src/ecs", "M", ["NV02", "U09", "SZ05"],
   "Landing craft carry an army across the water and put it ashore on any beach, without a pier.",
   ["A craft holds 6 soldiers, or 2 heavy vehicles, or 3 light ones. A builder fills a whole craft.",
    "It pushes its ramp onto a `shore` tile. Units drive off one after another to free ground. If there is no room they stay aboard and the player is told.",
    "Soldiers and vehicles load at a beach the same way. If the craft sinks, everyone aboard is lost."],
   "Tests per kind of cargo, for a full beach and for a sunk craft; GIF of a landing.")
NV("NV06", "Pier: fast loading and a drop-off for tanker barges", "Base building", "src/ecs/building, src/ecs/economy", "M", ["NV03", "NV05", "EC16"],
   "The pier is where land and sea meet: it makes loading much faster and takes in cargo from the water.",
   ["Ships moor on either long side, so two at a time. Units ordered to board drive onto the deck and board there, about 3 times as fast as on a beach.",
    "An amphibious tanker may unload diesel and helium at a pier instead of going all the way to the refinery: it goes to whichever is nearer. The cargo goes into the stockpile that the resource bar shows.",
    "A pier belongs to one player, can be captured by engineers, and can't make or repair ships. Units on the deck are lost when it is destroyed."],
   "Tests: two ships load at once and a third waits; the barge picks the nearer drop-off; a captured pier serves its new owner; GIF.", ["Q13", "Q68"])
NV("NV07", "Ship combat: sea, shore and air", "Combat", "src/ecs", "M", ["NV02", "C03", "C05", "C09"],
   "Ships fight ships, the shore and aircraft, and the shore can fight back.",
   ["Gunboats and frigates shoot ships and near-shore targets, frigates also aircraft. A cruiser shells buildings from outside the range of base defences, needs a spotter to see that far, and can't hit anything close by.",
    "Tanks, artillery, base defences and aircraft can hit ships in range; soldiers with small arms do next to nothing.",
    "Several turrets on one ship aim on their own. A destroyed ship sinks over a few seconds and leaves no wreck in the way."],
   "Tests per ship role against a ship, a building, a tank and an aircraft; a cruiser alone loses to two gunboats; GIF.")
NV("NV08", "Maps with a sea that ships can use", "Map", "src/map, src/mapgen", "M", ["NV01", "HM08"],
   "Generated maps offer a real sea for ships, next to every start, not only the ponds with oil that HM08 makes.",
   ["Skirmish setup gets a water choice: `Land` (as now), `Coast` (one shared sea that every start can reach) and `Islands` (starts parted by water, each with its own strip mine, seep and fields).",
    "On `Coast` and `Islands`, every start has a stretch of straight shore that fits a naval yard and a pier within 40 tiles, and channels are wide enough for a cruiser. No bridge cuts the sea.",
    "MapValidator checks this, and that every start has equally good access. A map that grows for the campaign keeps its sea connected.",
    "The minimap shows the sea clearly."],
   "10 seeds for each choice with 2, 4, 6 and 8 players pass the validator; screenshot of each choice.")
NV("NV09", "Ships and docks run in a real match", "Unit behaviour", "src/scenes, src/ecs", "M",
   ["NV04", "NV05", "NV06", "NV07", "NV08", "SA-U28", "SA-U28", "SA-U29", "SA-U30", "SA-B20", "SA-B21"],
   "Join the ship systems to the match, because systems that only run in tests do nothing when you play (see EC18).",
   ["Add the ship systems to GameScene in a fixed order, with the match's own map, stockpile, fog and build menu.",
    "Saves and replays keep ships, docks, cargo and repair queues.",
    "Play one match on a `Coast` map: build a naval yard and a pier, make each ship, land an army and sink an enemy ship. Fix what breaks."],
   "A scripted match does all of that through player commands and passes; replay gives the same result; screenshots in PR.")
NV("NV11", "Aircraft carriers: planes start, land and rearm at sea", "Unit behaviour", "src/ecs, src/ecs/air", "M",
   ["NV09", "U22", "SA-U33", "SB-U35", "SC-U33"],
   "An aircraft carrier is an airfield that sails (Markus, 27 Dec 2026: \"I also want aircraft carriers\"). It lets a side use its planes far from its base.",
   ["Planes are still bought at the airfield. Order them to a carrier with a free place and they fly there, land, and from then on return to it to refuel, rearm and be repaired slowly. An order to an airfield moves them back.",
    "Places and planes come from data: UN Command 6 (jet fighter, ground attack plane, spotter plane, helicopter), the Front 4 (armed trainer), Geneva 4 (turboprop strike plane). Bombers, cargo planes, the Front's swept-wing jet and the airship are too big or too fast to land.",
    "One plane starts or lands at a time, and the carrier sails straight while it does. The selection panel shows the planes aboard and the free places.",
    "It has only light flak, so it needs frigates. Below half health it can't start or land planes until a naval yard repairs it.",
    "When it sinks, planes aboard are lost. Planes in the air fly to the nearest friendly carrier or airfield with a free place in range, or crash when their fuel is gone.",
    "Read places and allowed planes from the data, so that the 2050 carriers use the same code. Saves and replays keep who is aboard."],
   "Tests: a full carrier refuses a fifth plane; a bomber is refused with the reason; planes rearm at sea and strike again; a damaged deck closes; planes in the air after a sinking divert or crash; replay gives the same result; GIF.")

# ---------------------------------------------------------------- Base building
B = lambda id, title, size, deps, goal, gate, decisions=(): J(id, title, "Base building", "src/ecs/building, src/ui", size, deps, goal=goal, gate=gate, decisions=decisions)
B("B01", "Tech tree and prerequisites from data", "S", ["F08"], "Build options unlock by owned buildings and tier. Resources unlock with the tiers too (Q59): tier 1 needs only food, concrete, steel and dirty energy; diesel, copper, crystal and clean energy come in from tier 2 up. The vehicle that gathers a resource unlocks with it.", "Tests, including one that no tier 1 item costs a resource that is still locked.", ["Q17", "Q59"])
B("B02", "Placement rules and ghost", "M", ["M01", "DS12"], "Footprint ghost green/red; must be near own buildings, on clear passable ground.", "Tests.")
B("B03", "Construction progress and animation", "S", ["B02"], "Buildings build up in stages over build time.", "GIF.")
B("B04", "Production queues", "M", ["EC04"], "A building makes one thing at a time (Markus, 27 Dec 2026: \"buildings can only build one at a time\"), with a line of its own as long as the player likes. A second building of the same kind works beside it on its own line, and doesn't make the first one faster.", "Tests.")
# Markus, 27 Dec 2026, playing: "no way to cancel a building, no way to build infantry and no way to build vehicles.  Seperate tabs."
J("B15", "Fault: no visible way to cancel a building, and none at all once it is ready to place", "Base building", "src/ecs/building, src/ui", "S", ["B04"],
  read=["src/ui/BaseControls.js", "src/ecs/building/BaseBuildingSystem.js", "src/ecs/building/ProductionQueue.js"],
  goal="Whatever was ordered can be cancelled until it stands on the map, and the player sees how.",
  do=["Today only a right-click on the item cancels, and only its tooltip says so. Show a small cancel button on every item that is being made, waiting or ready to place. Right-click keeps working.",
      "A finished building that waits to be placed can't be cancelled: `updateList` counts only the line, and `cancelBuilding` never looks at `ready`. Cancelling it gives back everything it cost, to the headquarters that paid.",
      "One press cancels one: a waiting one before the one being made, and the one ready to place last. Leave placing mode when the building being placed is cancelled.",
      "It stays the `CANCEL_BUILD` command, so that replays and saves hold. A building already on the map is sold, not cancelled."],
  gate="Tests: cancel one being made, waiting and ready to place, refunds to the right headquarters, two headquarters, placing mode ends, replay. The ready one fails without the fix. Screenshot of the button in each case.")
J("B16", "Barracks train infantry and vehicle factories build vehicles in a match", "Base building", "src/ecs/building, src/ui, src/scenes/GameScene.js", "M", ["B04", "B15", "E03"],
  read=["src/ecs/building/BaseBuildingSystem.js", "src/ecs/building/ProductionQueue.js", "src/ai/headless/HeadlessMatchRunner.js", "src/ecs/EntityFactory.js"],
  goal="A player can order soldiers and vehicles and get them. The first part came with F19 (PR 411): the build panel lists units, `startUnit` takes the order, and they come out beside the building. Check each point below, and build what is still missing.",
  do=["Each finished barracks and vehicle factory has its own line without a longest length (Q18) and makes one unit at a time (B04). A second one works beside it at normal speed. The base it stands in pays from its own stock (EC22).",
      "What each can make comes from the unit data and the tech tree (B01) for the player's side: soldiers at the barracks, vehicles at the factory, harvesters, trucks and mobile mines among them. Locked units say what they need.",
      "Airfields make aircraft by the same rule, and a new plane starts parked on its airfield. Ships follow in NV04.",
      "Without power a building stops and goes on when power returns. When it is lost or sold, its orders are cancelled and paid back.",
      "A finished unit comes out on the nearest free ground beside the building that its size fits. If there is none it waits, without being lost. Rally points follow in B05.",
      "Until the tabs of UI02 exist, list the units under the headings Infantry and Vehicles in the present build panel, for the barracks or factory nearest the middle of the screen, with the same cancel button (B15)."],
  gate="Tests: train and build for all three sides, two factories, no power, missing materials, a blocked exit, a lost factory, cancel, saves and replays. Played in the real game: build a barracks and a factory, train a soldier, build a tank and a truck, and give them orders; GIF.")
B("B05", "Rally points", "S", ["B04", "B16"], "Produced units go to the factory's rally point.", "Test.")
B("B06", "Walls, wire and barricades", "S", ["B02", "EC05"], "Barriers that join their neighbours: UNCC Concrete Blast Wall with a gate (blocks movement and ground fire) and Barbed Wire (stops soldiers, tanks crush it), NALF Rubble Barricade (cheap, weak), GEC Reinforced Perimeter Wall with a gate (precast Alpine dragon-tooth barrier, blocks without needing electricity). Gates open for their owner's units.", "Tests.")
B("B07", "Base defences", "S", ["C03", "EC05"], "Base defences target per weapon data. UNCC Pillbox, Twin Gun Battery and 40 mm Flak Pit, NALF Dug-in Gun and Quad Gun Pit, and GEC Autocannon Pillbox need no crystal power. GEC Oerlikon Radar Flak Post and Heavy Hypergolic Casemate are stronger and rely on base power for radar prediction. The Dug-in Gun is hidden until it fires (U14).", "Tests.")
B("B08", "What each side's radar building does besides the minimap", "S", ["M07", "EC05"], "Built already: the minimap is only on the screen while the player has a finished radar building with power (`hasWorkingRadar` in src/ecs/building/radar.js; Markus, 27 Dec 2026: radar is only visible when the building exists). Still to build is what each side's own building adds. UNCC Radar Station: also warns of aircraft early. NALF Radio Listening Post: also shows for a moment where enemies give orders. GEC Optical & Radar Fire-Control Station: also boosts precision rangefinding around itself. Losing power switches these off too.", "Test per faction.")
B("B09", "Smugglers' Airstrip: vehicles delivered by cargo plane", "S", ["B04", "U13"], "The Front builds its own cars and trucks in the Desert Workshop, but buys tanks, tank hunters and jets abroad: a Propeller Cargo Plane flies them in and drops them off on the Smugglers' Airstrip. Shoot the plane down and the order is lost.", "Test and GIF.")

# ---- Buildings from parts (Markus, 28 Dec 2026: "Airports for players should not be a single building but multiple buildings placed together ...
# Use the airport example to look at what other buildings should be able to do and operate. Look for more opportunities to make the game more realistic.")
PARTS = "docs/gameplay/buildings-from-parts.md"
J("B20", "Buildings grow by parts: runway pieces, hangars and other parts", "Base building", "src/ecs/building, src/ui, public/assets/data", "M", ["B02", "B04"],
  read=[PARTS, "src/ecs/building/BaseBuildingSystem.js", "src/ui/BaseControls.js", "public/assets/data/buildings.json"],
  goal="An airfield is several buildings placed together, and its runway is as long as the player makes it (Markus, 28 Dec 2026). This row builds the rule for parts that every building can use, with the airfield as the first.",
  do=["A part is a building whose data names what it belongs to (`partOf`) and what it adds. It must touch its building, or lie within 2 tiles of a part that belongs to it. The ghost shows which building it would join, and what changes.",
      "Work out the groups anew when a part is built, lost, sold or captured. Parts of a fallen main building stand idle until a building of that kind stands beside them again.",
      "Runway pieces (3 x 3) join only the ends of a runway, in one straight line, on level ground. Drag to lay several at once; the ghost shows the length and which planes it serves. Vehicles drive over a runway; nothing can be built on it.",
      "Parts in the data of each side: runway piece, hangar, open stand, fuel and bomb store, second tower, helipad (none for the Front). The present airfield building stays and is the heart of the group.",
      "The panel of a building lists its parts and the parts it could still get. The build menu shows a part only when its building stands. No limit on their number.",
      "Until GV48 is drawn, use plain stand-ins in the team colour."],
  gate="Tests: joining, each refusal, a lost part in the middle, main building lost and built again, sold, captured, two airfields side by side, saves and replays. Played in the real game: an airfield with four runway pieces and two hangars; GIF.")
J("U37", "The length of a runway decides which planes can use it", "Unit behaviour", "src/ecs/air, public/assets/data", "M", ["B20", "U22"],
  read=[PARTS, "src/ecs/air/AirUnits.js", "docs/gameplay/units-1950.md"],
  goal="Light planes need 6 tiles, attack and cargo planes 12, jets 18 and the four-engine bomber 24, so that a long runway is worth building, seeing and bombing.",
  do=["`runwayLength` per plane in the data. The longest unbroken stretch of finished pieces counts. A plane that is too fast for its field can't be ordered there, and the menu says how many pieces are missing.",
      "One plane at a time uses a runway; the rest wait on the ground or circle. A second runway with its tower works beside the first.",
      "A shell hole closes the piece it hits. Planes that no longer fit fly to another own field, a carrier (NV11) or a civilian airport (U29) before their fuel ends. Engineers fill holes; the runway counts as whole again after that. An emergency landing on too short a strip may end behind it, damaged.",
      "UN concrete is dear and works in all weather. The Front's rolled earth is cheap and turns to mud after rain (M19), then only light planes use it. Geneva's alloy mats are quick, can be picked up again and tear easily.",
      "The same numbers hold for civilian airports: the gravel runway of CV14 (16 tiles) takes light and cargo planes, the concrete one of CV24 (24 tiles) takes all.",
      "By night a runway without lamps slows landings, and lamps can be seen (B12)."],
  gate="Tests: every plane at every length, a hole in the middle, at the end and mended, waiting line, diverting, mud, night, two runways, saves and replays. GIF: a jet that can't land after a raid flies to a town's airport.")
J("B21", "Hangars, open stands and the bomb store", "Base building", "src/ecs/building, src/ecs/air", "M", ["B20", "U22"],
  read=[PARTS, "src/ecs/air/AirUnits.js"],
  goal="More hangars store and repair more planes (Markus, 28 Dec 2026).",
  do=["The airfield building has 2 places, each hangar 2 more, each open stand 1, each helipad 1 for a helicopter. A plane keeps its place while it is in the air. Without a free place none can be ordered, and the menu says so. There is no other limit on aircraft.",
      "Planes in a hangar are out of sight and safe until the hangar falls. Those on a stand can be seen, hit and set on fire, one after the other when they stand close (C20).",
      "Each hangar repairs one plane at a time, from the stock of its base. The store fuels and arms twice as fast, and explodes when hit.",
      "Planes taxi from their place to the runway and back. Damaged ones go to a hangar first.",
      "The Front hides stands under nets (AB03 may put canvas planes there)."],
  gate="Tests: places, no free place, in and out, repair, no materials, hangar destroyed with planes inside, a row of burning planes, store explodes, saves and replays. GIF of a raid on open stands and on hangars.")
J("B22", "Helipads on other buildings", "Base building", "src/ecs/building, src/ecs/air, public/assets/data", "S", ["B20", "U23"],
  read=[PARTS],
  goal="Helipads at the headquarters, barracks, hospital, repair building, fuel depot, pier and radar bring people and materials there faster (Markus, 28 Dec 2026), for the sides and at the time that make sense.",
  do=["A helipad joins these buildings by the rule of B20. Beside others it is just a place to land. What it does there is in the data.",
      "Geneva from tier 2, the UN in tier 3 with its Tandem-Rotor Helicopter. The Front has none in the 1950s, but it can use one it captured to land a captured helicopter.",
      "A pad refuels a helicopter from the stock of its base, slowly without a fuel store.",
      "The land beside the pad must be free, so that squads and crates find a way off."],
  gate="Tests: each building, each side and tier, captured pad, no fuel, blocked exit, saves. Screenshot of a hospital and a headquarters with a pad.")
J("U38", "Helicopters bring people and goods by themselves", "Unit behaviour", "src/ecs/air, src/ecs/supply, src/ecs/economy", "M", ["B22", "U23"],
  read=[PARTS, "docs/gameplay/fuel-and-supply.md", "docs/gameplay/power-and-transport.md", "src/ecs/supply/SupplySystem.js"],
  goal="A helicopter without an order does what its pad is for, as supply trucks and trains do.",
  do=["Between headquarters: crates of what the other base needs, by the rule for trains (EC22), a tenth of a train's load but over water, mountains and a siege.",
      "Barracks: a finished squad to its rally point. Hospital: soldiers who are badly wounded, out of the fight and healed instead of lost. Repair building: a mechanic to a vehicle that stands broken or stuck. Fuel depot: a crate to vehicles that ran dry.",
      "The player clicks a pad to choose its work, fix a route or stop it. A direct order comes first.",
      "They avoid flak they know of, wait while a landing place is under fire, and turn back when hit. Whoever is aboard is lost with them.",
      "Loads: Geneva's Light Mountain Helicopter 4 soldiers, 2 wounded or a small crate; its Four-Rotor Lifter a heavy crate or a light vehicle on a hook; the UN's Tandem-Rotor a whole squad or a heavy crate.",
      "They are heard before they are seen, so a listening post notices them early."],
  gate="Tests: each kind of work, choice by itself, player's order first, flak, shot down with load, no fuel, siege, saves and replays. In a real match: how much a besieged base gets by air against by train. GIF of wounded being fetched.")
# Markus, 28 Dec 2026: "we should be able to put soldiers on the rooftops of some buildings". U25 only puts them inside.
J("U39", "Soldiers on the roofs of some buildings", "Unit behaviour", "src/ecs, src/ecs/combat, src/fog, public/assets/data", "M", ["U25", "M28", "C25", "GV51"],
  read=["docs/gameplay/civilian-buildings.md", "docs/design-system/cursors.md", "src/ecs/combat/damage.js"],
  goal="A squad goes up on a flat roof, sees far and shoots over walls, but stands in the open there. Inside is safe, on the roof is strong.",
  do=["The data says per building whether soldiers can go up: how high the roof is, how many places it has and where they are. Flat, solid roofs only: town houses, school, town hall, warehouse, flats, station, police fort, and of a side's own buildings the headquarters, barracks and bunkers. Never tiled roofs, domes, tents, or mosques, churches and hospitals. 2 places on a 1x1 house, 6 on 2x2, 10 on larger ones.",
      "Click a building with soldiers selected to go inside, and with `Ctrl` to go to the roof; the building's panel has both as buttons, with free places. Going up takes 3 seconds and 2 more per floor. They walk to the door first; soldiers don't climb the wall.",
      "On the roof: a third more sight and a quarter more range by height, over walls, hedges and low houses. A low edge gives some cover from below and none from planes, mortars, artillery and higher roofs. They are easy to see, more so against the sky or a lit window at night.",
      "Every soldier fits, engineers and medics too. Snipers, machine guns, rocket and flak soldiers gain most. Rockets hit a tank's thin top from there (C15).",
      "Enemies can storm the building below: whoever is inside decides whether the stairs are free. A burning building must be left; when it collapses, one in three survives hurt.",
      "A home in a neutral town belongs to somebody. A trusted side is let in; others go up all the same and lose trust, more if the house is damaged for it. The family leaves first.",
      "Helicopters set soldiers down on large flat roofs once U38 is in.",
      "Computer players put lookouts and rocket soldiers on roofs by a crossing or their own gate, and shell roofs that hurt them."],
  gate="Tests: places, times, sight and range by height, cover from each direction, storming, fire, collapse, trust, saves and replays; computer player uses a roof in one of 5 seeds or more. Real browser: up, fire over a wall, down again. GIF at day and at night.")

J("U40", "Moving, seeing and fighting in narrow lanes", "Unit behaviour", "src/ecs, src/pathfinding, src/rendering, src/fog", "M", ["U39", "M28", "TW23"],
  read=["src/mapgen/townRules.js", "src/pathfinding", "docs/gameplay/life-in-towns.md"],
  goal="An old quarter belongs to people on foot. The player can always see and command soldiers in it, though houses stand close on both sides.",
  do=["Lanes of 1 tile carry soldiers, donkeys and carts, never a car or tank; the cursor says so. A squad walks in a file and spreads out again behind the lane.",
      "Things above a lane (arches, cloths, bridging rooms) never block the way. Cloths hide who walks below from planes and roofs, tear and burn; a stone arch falls and closes the lane when it is destroyed, until rubble is cleared (C24).",
      "When the player's own soldiers, or the pointer with soldiers selected, are in a lane, the houses in front and the things above turn see-through there within a quarter of a second. Enemies only show as the fog allows.",
      "Roofs that touch are joined: soldiers on one walk to the next, over steps of up to one floor, and jump a lane of 1 tile. More than that needs the stairs.",
      "Sight ends at the corner, so soldiers meet at a few tiles. Shotguns, grenades, flamethrowers and submachine guns are at their best, long guns gain nothing.",
      "A burning house spreads to the one it touches more easily (C21), and a collapse hurts who stands beside it.",
      "Tanks may shoot into a quarter from its edge. Each house lost costs the town's trust as usual.",
      "Computer players send only soldiers in, hold corners and roofs, and go around with everything else."],
  gate="Tests: who fits, file and spreading, arch down and cleared, roofs joined and jumped, sight at corners, fire between joined houses, nobody stuck after 10 minutes with 60 soldiers, computer player on 5 seeds, saves and replays. Time per path in a quarter within today's budget. GIF of a squad through a covered lane and one over the roofs.")

J("B23", "Parts for barracks, headquarters, hospital and laboratory", "Base building", "src/ecs/building, public/assets/data", "M", ["B20", "U15", "AB20"],
  read=[PARTS],
  goal="Where people live and work, more room and better places make them better.",
  do=["Barracks: sleeping huts (tired soldiers recover, U20), mess and kitchen (spirits rise when there is food), firing range and drill ground (recruits start with some experience, for more time and food). None of them trains two at once.",
      "Headquarters: signals hut (calls for help reach further), guard post, staff bunker (standing orders and half the stock survive when the building falls).",
      "Hospital: ward tents (more beds), operating tent (saves the badly wounded), ambulance stand (fetches them by road).",
      "Laboratory: drawing office (research runs faster) and test stand (a failed Geneva experiment hurts the stand, not the laboratory).",
      "Each part works alone: a bomb that takes one away takes only what that one did."],
  gate="Tests for each part, present, lost and rebuilt; no part adds up beyond the numbers in the data; saves. Table: a trained squad against an untrained one, twenty fights. Screenshot of a camp with all parts.")
J("B24", "Parts for the vehicle factory and the repair building", "Base building", "src/ecs/building, src/ecs/combat, public/assets/data", "M", ["B20", "C08"],
  read=[PARTS],
  goal="A works that grew over the years, and that slows down piece by piece under bombs.",
  do=["Factory: assembly hall (a fifth faster each, the second and third less), parts store (goes on for some minutes without deliveries), paint shop (camouflage for desert, forest or snow, chosen once per line), test track (new vehicles break down less and start with a crew that knows them). It still builds one at a time (Markus, 27 Dec 2026).",
      "Repair building: more bays (one more vehicle at a time each, with a line in front), a crane (takes in towed wrecks and heavy tanks) and a spare parts shed (quicker repairs).",
      "Vehicles find a way in and out round the parts (B19)."],
  gate="Tests for each part; ten vehicles at a bay with one and with three places; a factory cut off from steel; parts lost one by one; saves. GIF of a full repair yard.")
J("B25", "Parts for power stations, radar and gun posts", "Base building", "src/ecs/building, src/ecs/economy, src/fog, public/assets/data", "M", ["B20", "EC21", "B08"],
  read=[PARTS, "docs/gameplay/power-and-transport.md"],
  goal="Power and radar have something to protect, to feed and to improve.",
  do=["Power station: more boilers (more power), fuel heap or tank (runs on when nothing is delivered, burns when hit), cooling tower (more from the same fuel), sandbag walls. Once it has gone out it takes a minute to come back, so a short raid gives a real blackout.",
      "Radar: second mast (sees further), height finder (own flak hits more), plotting room (every base hears a warning at once). Each side's own trick from B08 stays.",
      "Gun posts: a trench to the next post (crews move under cover), an ammunition pit (fires longer when cut off) and a searchlight (hits at night)."],
  gate="Tests for each part; a blackout from hit to light, with and without a heap; flak hits with and without a height finder; saves. GIF of a base going dark and coming back.")
J("EC41", "Parts for refineries, farms and stores", "Economy", "src/ecs/economy, src/ecs/building, public/assets/data", "M", ["B20", "EC08", "C20"],
  read=[PARTS, "docs/design-system/resources-economy.md"],
  goal="Harvesters stop queuing, goods need a place, and a fire has something to run through.",
  do=["Refinery: more unloading docks (one more vehicle at a time each), a tank farm (room for diesel, burns long and black) and a settling pond (less dirt in ground and water).",
      "Farm: more fields (food by the number of fields), barn (a store for bad weather), well (works through a drought), mill (more food from the same wheat).",
      "Stores: sheds for steel, copper, concrete and ammunition, each with a size. When all is full, trucks wait with their load and the panel says so. The headquarters keeps enough room that no early match gets stuck.",
      "Earth banks between sheds keep a fire or an explosion to one shed. Without them it goes on to the next.",
      "Computer players and headless matches follow the same rules."],
  gate="Tests: docks, full stores, fire with and without banks, drought, saves. Income of a base with ten trucks and one, two and three docks, over 15 minutes. GIF of a hit on stores with banks and without.")
J("NV12", "A slipway's length decides how big a ship you can build", "Base building", "src/ecs/building, src/ecs", "M", ["B20", "NV04"],
  read=[PARTS, "docs/gameplay/ships-and-docks.md"],
  goal="A naval yard works like an airfield: more slipway, bigger ships.",
  do=["The naval yard alone builds gunboats and landing craft. Slipway pieces that run into the water make it long enough for frigates, then cruisers, then the carrier. Lengths are in the data, and the menu says how many pieces are missing.",
      "A dry dock repairs a ship below the waterline, which a yard alone can't. A crane shortens the work. A store of shells and torpedoes arms ships faster and explodes when hit.",
      "The pier takes more berths, a crane and a warehouse.",
      "A ship on the slipway can be seen growing, and be hit there."],
  gate="Tests: every ship at every length, a hit slipway, dock, berths, coast shapes, saves. GIF of a cruiser from keel to launch.")
J("EC42", "Longer platforms, longer trains", "Economy", "src/ecs/economy, src/ecs/building, public/assets/data", "M", ["B20", "EC22"],
  read=[PARTS, "docs/gameplay/power-and-transport.md", "src/ecs/economy/TransportSystem.js"],
  goal="A railway grows with the war.",
  do=["Each platform piece lets the train carry one wagon more. The shorter of the two stations decides.",
      "A siding lets two trains pass, so a line can have two. Water and coal at the station keep steam trains on time.",
      "A loading ramp lets tanks ride on flat wagons: a slow, thirsty army gets to the front fresh and with full tanks.",
      "Every wagon can be shot by itself. What it carried is lost or burns."],
  gate="Tests: lengths, two trains, a blocked siding, tanks loaded and unloaded, a wagon lost, saves and replays. GIF of a train with six wagons and two tanks.")
# Markus, 28 Dec 2026: "buildings have staff relevant to their function that automatically appear and walk around the base or do work around and
# in their respective building" and "this includes civilian buildings as well". The page docs/gameplay/building-staff.md lists who works where.
STAFF = "docs/gameplay/building-staff.md"
J("B26", "Every building of a base has its staff", "Base building", "src/game, src/rendering, public/assets/data", "M", ["GV53", "M28"],
  read=[STAFF, "docs/gameplay/buildings-1950.md", "src/rendering/BuildingLookSystem.js"],
  goal="A base is full of people who belong there. They come with the building, by themselves, and cost nothing.",
  do=["The table of the page as data: per building and side who works there, how many (2 to 12, more with parts of B23 to B25), at which places, by day and by night. Every building follows the logic of headquarters (Markus: \"use that same logic for all other buildings\"): somebody in charge, people at work, somebody at the door, shifts, and a scene for busy, waiting and dark. A test goes through all buildings of buildings.json and the 1950s roster and fails when one lacks any of these without a reason written in the data.",
      "They come out of the real door when the building is finished and has power, work at their places, take breaks, eat at the mess, and change shifts with the hour (M16). Some carry things from one building to another.",
      "They are no units: no selecting, no orders, no counting, no blocking, and automatic fire ignores them. They step aside for vehicles, keep out of the way of builders and never walk through walls or fire.",
      "Where they are follows from match seed and step without being stored or sent. Only what is in view is worked out. How many are drawn is a column in the table of graphics levels (P04), at first 10 / 25 / 60 / 100 / 150.",
      "Enemy staff show only where the player sees at that moment. A captured building gets the staff of its new owner.",
      "Use one walking and scene code for base staff and townspeople (TW02), whichever is built first."],
  gate="Tests: every building and side, day and night, no blocking, no effect on the match (same state hash with staff switched off), fog, capture, saves and replays. 60 FPS with four full bases on a 512x512 map. GIF of each side's base in the morning.")
J("B27", "Staff do the work that is really going on", "Base building", "src/game, src/ecs/building, src/rendering", "M", ["B26", "GV54"], read=[STAFF, "docs/gameplay/working-animations.md"],
  goal="Look at a building and you know what it is doing, without a menu.",
  do=["Tie scenes to what the game knows: mechanics round the vehicle in repair, fitters and sparks while something is built and the foreman waving it out, a dock hand for every truck that unloads (EC36), drill while soldiers train, ground crew at each plane, a plotter who points when radar finds something, a messenger running to the general when the base is attacked.",
      "Headquarters: general or leader with staff at the map, two guards at the door who are relieved every five minutes, a car that waits.",
      "The special buildings of each side have scenes of their own: bomber field, gas rocket, missile site, railway gun, Civil Affairs Office, Council Tent, print shop, pavilion, vaults, tunnels, mines and rigs.",
      "Without work they wait, sweep or play cards. Without power they carry lamps; without supplies the dock stands empty. A busy factory looks busy.",
      "Press repair, and maintenance people come with ladders and tools. The welding sparks of the repair picture are theirs. They patch pylons and pipes too.",
      "Smog leaves gaps in the shift, by the numbers of PL03 once it is in.",
      "At most three scenes per building at once, never two the same side by side."],
  gate="Tests: each scene starts and ends with its cause within a second, nothing shown that isn't happening, no change to any time or cost. GIFs: headquarters with a change of guard, repair building empty and busy, refinery with two trucks, blackout.")
J("B28", "Alarm: staff take shelter, and the guards at headquarters stand to", "Base building", "src/game, src/ecs", "S", ["B26", "C07"], read=[STAFF, "docs/gameplay/unit-emotions.md"],
  goal="Staff react to danger like people, and the pair at the door is there for a reason.",
  do=["Shots, bombs, gas or fire near: a siren or a gong, tools fall, people run to the nearest trench, cellar or concrete building. 20 seconds after the last shot they come back.",
      "They can be hurt or killed by what hits their place. No blood, and stretcher bearers fetch them. New ones come after two minutes. The building works on as before, so nobody wins anything by shooting at them.",
      "When a building falls, those inside get out by the door, or are dug out of the rubble (C24).",
      "The two guards see saboteurs and hidden soldiers within 4 tiles, warn the player, and shoot as one rifleman does. They never leave the door and can't be commanded. If they fall, two others take over after two minutes.",
      "Firing on a hospital's staff costs trust in every town that hears of it (GM05)."],
  gate="Tests: shelter really covers, return, replacements, guard sight, shots and relief, saboteur against guards, trust, saves and replays. GIF of an air raid on a base.")
J("TW24", "Staff in the buildings of towns", "Map", "src/game, src/rendering, public/assets/data", "M", ["TW02", "TW13", "TW17", "B26", "GV54", "GV55"], read=[STAFF, "docs/gameplay/life-in-towns.md", "docs/gameplay/characters-and-civilians.md"],
  goal="Every shop, office and workshop of a town has people who work in it, from the baker before dawn to the night watchman.",
  do=["TW17 brings the trades, their rounds and repairs in the streets. This row fills the buildings themselves; use its workplaces and hours and store nothing twice.",
      "The town table of the page as data, for every civilian building of the CV rows, homes too. Like headquarters, each has somebody in charge, people at work, somebody at the door, shifts, and a scene for busy, quiet and dark. The 24 kinds of people in TW13 take the jobs; doctors, police, firemen and airport crews come from TW14 to TW16.",
      "Opening hours: shutters up, goods out, customers served in the open door or at a stall, shutters down. Offices fill at eight and empty at five, factories change shift with a siren.",
      "Staff are residents: whoever works in the bakery lives in the town and walks home. The number of people drawn stays within TW02's limit.",
      "It shows how the town is: no goods and the shop stays shut, no power and work goes on by lamp or stops, danger and shutters close (TW03), a new building gets its people (TW19).",
      "A town that is cared for has nearly everybody at work, and gives more for it, by the numbers GM05 already has."],
  gate="Tests: every civilian building has staff or a written reason, hours, shut shops, same people at home and at work, limits, saves and replays. A test finds a new building without staff. GIF of a main street from 5 in the morning to 9 at night, and of a bazaar lane.")
J("AI33", "Computer players build airfields, yards and bases from parts", "AI opponent", "src/ai", "M", ["U37", "B21", "B22", "AI18"],
  read=[PARTS, "src/ai/economy/BaseEconomist.js", "src/ai/buildOrders/buildOrders.js"],
  goal="A computer player's base grows like a player's.",
  do=["It plans a straight strip of ground early and keeps it free, so that the runway can reach the length its planes need.",
      "It adds the part that removes what holds it up now: docks when trucks wait, bays when tanks wait, hangars before more planes, a fuel heap after a blackout.",
      "It aims at the part that matters: the runway before bombers start, the bomb store, the height finder before a raid. It has no largest army (Q18).",
      "It uses only what its side has in that tier."],
  gate="Tests: runway of the needed length on ten maps, one part for each kind of hold-up, targets, saves. Screenshots of three computer bases after 60 minutes.")
J("P10", "Armies of 2,000 stay smooth", "Performance", "src/ecs, src/rendering, tests", "M", ["U06"],
  read=["scripts/bench", "docs/gameplay/buildings-from-parts.md"],
  goal="There is no limit on the number of units (Markus, 28 Dec 2026), so the engine must carry whatever two hours of building produce. Until now fights were measured with 300.",
  do=["Measure a real match with 500, 1,000 and 2,000 units standing, marching and fighting: time per game step, time per frame, memory, size and time of a save. Say what takes most.",
      "Fix the largest costs until 2,000 units, 600 of them on the screen, keep within 12 ms a game step and 60 frames a second on an ordinary laptop. Ideas: units far from any enemy think less often, groups share one route, idle units cost nothing, far units draw as one batch.",
      "Never solve it with a limit on units. When a computer is too slow the graphics level goes down first (RA rows), then the match slows evenly for everybody.",
      "Selecting, control groups and the unit panel stay usable with 500 selected."],
  gate="Benchmark in the repository with the three sizes, before and after. Same result twice for 2,000 units over five minutes. Saves of such a match load.")

# ---- Long matches (Markus, 27 Dec 2026: Q72-Q74, Q76)
J("B10", "Research the next tier with resources", "Base building", "src/ecs/building, src/ui, src/ai/buildOrders", "M", ["B01", "B04", "EC04"], decisions=["Q17", "Q59", "Q73", "Q74"],
  goal="A tier opens when its research is finished, not as soon as its buildings stand. Research spends a large pile of materials over several minutes, so a bigger economy climbs faster and raiding mines slows a rival.",
  read=["public/assets/data/rules.json", "src/ecs/building", "src/ai/buildOrders/buildOrders.js"],
  do=["The buildings in `techTiers` (rules.json) stay as the condition for starting the research. Add cost per resource and time per tier to the data. A tier's research costs only resources that are already unlocked (Q59).",
      "Research runs at the headquarters. It takes its materials bit by bit: when one runs out it waits and goes on by itself. Losing the headquarters stops it, and what was paid stays paid.",
      "Show the current tier, what the next one needs, progress and what it is waiting for. Starting and cancelling are commands (E03), so that saves, replays and lockstep keep working.",
      "Computer players and the headless harness research tiers by the same rules.",
      "First numbers aim at tier 2, 3 and 4 after about 30, 60 and 90 minutes of normal play. QA06 tunes them."],
  gate="Tests: no tier opens without research; research waits when a material runs out and resumes; a saved match keeps its progress; a computer player reaches tier 2. Screenshot.")
J("B11", "Standing orders for bases", "Base building", "src/ecs/building, src/ui", "L", ["B04", "C08", "EC18", "EC21", "FU01"], decisions=["Q76"],
  goal="The player tells each base to defend, supply or build up, and it looks after itself while the player fights elsewhere. It never expands or attacks: the player sets the goal, and the computer doesn't play the match.",
  do=["A base is what the power and materials bars already treat as one. Without an order a base does only what the player clicks, as now.",
      "Every order: repair damaged buildings, refuel vehicles, and rebuild buildings and replace units that were lost there since the order was given.",
      "Defend: losses among turrets and guards come first, and guards return to their posts. Supply: harvesters, mines, trucks and lines come first. Build up: keep the production queues that the player set repeating.",
      "It spends only that base's stock, down to a reserve the player can set. It places nothing on new ground, and sends no unit outside the base except to supply.",
      "Show each base's order on the map and in the panel, and warn when it can't be carried out and why. Any click by the player comes first. Orders are commands (E03) and are saved with the match."],
  gate="Tests per order, for the reserve, for never expanding or attacking, and for a player's order coming first; played in a real match with two bases; screenshot.")
J("B13", "Per-building power toggle, safe vaults, stealthed caches, bomb-resistant caves and volatile reactor ruptures", "Base building",
  "src/ecs/building, src/ecs/economy, src/core/CommandSystem.js", "M", ["EC05", "EC08", "C07", "EC21"], decisions=["Q16"],
  goal="Implement the DS09 per-building power on/off tool and the faction-specific building traits promised in buildings-1950.md (Lead-Lined Vault, Buried Cache, Cave Arsenal, Crystal Ring Power Station, Crystal Power Tower and Pressurized Reagent Silo).",
  read=["docs/design-system/hud-layout.md", "docs/gameplay/buildings-1950.md", "src/ecs/economy/PowerSystem.js", "src/core/CommandSystem.js"],
  do=["Add `TOGGLE_POWER` to `COMMAND_TYPES` and wire the `DS09` sidebar **Power on/off** tool button so players can switch individual power-consuming buildings offline during brownouts to prioritise radar or defences.",
      "Implement data-driven building traits: `leakProofStorage` (`UNCC Lead-Lined Vault` loses zero spilled Cherenkovite when hit/destroyed), `concealedStorage` (`NALF Buried Cache` hidden until detected and unraidable), `bombResistance` (`NALF Cave Arsenal` takes heavily reduced air-bomb/artillery splash), and `volatileRupture` (`GEC Crystal Ring Power Station`, `Crystal Power Tower` — scaling its heat blast with stored load — and `Pressurized Reagent Silo` detonate violently and spill reactive Cherenkovite when destroyed)."],
  gate="Tests for TOGGLE_POWER brownout recovery and each of the four building traits across deterministic replays.")
J("B17", "Moss and dirt on buildings that nobody maintains", "Base building", "src/ecs/building, src/rendering", "S", ["C17", "EC21", "GV14"],
  goal="A building that is left alone looks left alone (Markus, 27 Dec 2026: \"unmaintained buildings can get moss on them\"), so a player sees at a glance which places are neglected or abandoned.",
  do=["Unmaintained means: damaged and not repaired, without power although it needs some, or neutral with nobody living there. After about 10 minutes growth begins at the foot of the walls, and after about 40 it covers much of them. Times are in the data.",
      "Draw the pictures of GV14 over the building's own picture, cut to its outline, in three strengths. No building is drawn again. Damage, team colour, doors, lights and moving parts stay visible.",
      "Repairing it or giving it power back cleans it within a few seconds. A captured building is cleaned by its new owner's first repair.",
      "It changes the look only: no lost health or output. The age is part of the save. Rubble and wrecks grow over in the same way."],
  gate="Tests: each cause, both times, cleaning, capture, saves and replays. Screenshot of one building at every strength in all three climates, still easy to recognise at 50% zoom.")
J("B14", "Production ergonomics: Primary factory designation, build hold/resume, repeat queue and smart rally targets", "Base building",
  "src/ecs/building, src/ui", "S", ["B04", "B05", "EC22"],
  goal="Give multi-base players classic RTS control over which factory spawns units and pays from its local stockpile, pausing builds without losing sunk recipes, repeat-looping queues and contextual rally points.",
  read=["src/ecs/building/ProductionQueue.js", "src/ecs/building/BaseBuildingSystem.js", "docs/gameplay/power-and-transport.md"],
  do=["Add `SET_PRIMARY_BUILDING` command (double-click or button on an already-selected factory/barracks/airfield/naval yard) displaying a `PRIMARY` badge (`DS10`/`DS11`) and routing new unit builds + local `EC22` stock spending there.",
      "Support right-click **Hold / Resume** on an active build tile (pausing recipe deduction without refund loss; second right-click cancels with pro-rata refund) and a **Repeat Queue** toggle on factories.",
      "Upgrade `SET_RALLY` (`B05`) for contextual targets: rallying onto a crystal field/farm/mine sends new harvesters/trucks straight to work; rallying onto a transport/pier/tunnel auto-boards; rallying onto a friendly unit assigns `GUARD` escort."],
  gate="Deterministic command tests for Primary factory selection & local stock payment, Hold/Resume/Cancel accounting, Repeat Queue and contextual rally actions.")
J("EC23", "Seam, seep and field amounts for long matches", "Economy", "public/assets/data, src/map, src/mapgen", "M", ["HM07", "EC13", "EC18", "B10"], decisions=["Q08", "Q72", "Q73"],
  goal="Resources last for a match of two hours or more. On 26 Dec 2026 a generated steel patch held about 126 steel, which one mobile mine dug out in about 10 seconds (seed 5, 2 players). On 28 Dec a computer player had emptied every seam it could reach after about 8 minutes of a real match, and never left tier 1.",
  do=["Set amounts, digging speed, truck loads and field regrowth together, in data, from what a base spends per minute.",
      "Aim: the patches near a start last about one tier (30 minutes) with one mine each, and the richer ones further out last longer, so that every tier gives a reason to expand.",
      "Amounts stay fair per start position (HM06)."],
  gate="A table in the PR with minutes until empty per patch for 5 seeds, measured with the real mining systems; the fairness tests still pass.")
J("EC28", "Convoy raiding: recoverable haulage crates from destroyed harvesters and trucks", "Economy",
  "src/ecs/economy", "S", ["EC18", "FU01", "C06"],
  goal="Ambushed loaded harvesters, metal trucks, supply trucks, tankers and trains drop recoverable haulage crates on destruction, bringing Storyboard I panel 2.2 ('strip the escort, grab the haulage crates') and UNCC Armoured Harvester raid-resistance into matches.",
  read=["docs/expansion-2050/storyboard-1950-first-war.md", "docs/gameplay/units-1950.md", "src/ecs/economy/MatchEconomy.js", "src/ecs/supply/SupplySystem.js"],
  do=["When a vehicle carrying commodities or fuel is destroyed, spawn 1-3 timed physical haulage crates holding a configurable `crateDropShare` of its current load (`rules.json`; UNCC Armoured Harvester has high bin retention / low spill, unarmoured trucks and fast harvesters drop high salvage).",
      "Any faction's hauler, scout or ground vehicle driving onto a crate collects it (haulers load it into cargo if compatible, combat/scout raiders credit it when returning to a friendly base stock radius `EC22`, fuel crates refuel the collector).",
      "Persist active crates in `SaveLoad.js` and `hashSimState`, and draw distinct commodity vs fuel crate sprites."],
  gate="Deterministic sim tests for crate drop shares, enemy raid pickup, expiry and save/load; GIF of a convoy ambush recovering haulage crates.")
J("EC29", "Cherenkovite field encroachment, spore wind-drift and concrete wall cracking", "Economy",
  "src/ecs/economy, src/map", "M", ["EC01", "B06", "AB10", "AB11", "EC23"], decisions=["Q08", "Q72"],
  goal="Over long matches, active Blossom Trees slowly seed Cherenkovite outward along wind vectors and crack unmaintained concrete wall footings unless burned back or repaired, as in Storyboard I panels 2.1, 4.2 and 2.3.",
  read=["docs/expansion-2050/storyboard-1950-first-war.md", "src/ecs/economy/ResourceFieldSystem.js", "docs/gameplay/units-1950.md"],
  do=["Add a slow deterministic encroachment tick to `ResourceFieldSystem`: regrowing Cherenkovite fields fed by a Blossom Tree attempt to seed adjacent unpaved land tiles along a match-seeded wind bias, respecting paved roads, water and intact walls (accelerating during `M15` rain, as in Panel 2.3's rainy-season wall breach).",
      "When creeping crystal abuts a wall/barricade tile (`B06`) for sustained intervals, apply slow crystalline footing stress damage (`rules.json`) that visibly cracks and eventually breaches neglected walls unless repaired (`C08`) or cleared/slowed by `UNCC Crystal Burner` flame (`AB10`) and `GEC Alpine Hazmat Trooper` inhibitor spray (`AB11`, slowing local field encroachment like the Geneva chemist's powder in Panel 4.2).",
      "Cap total map crystal coverage in `rules.json` so 2-hour matches (`Q72`) never choke passable lanes or tank FPS."],
  gate="Deterministic sim tests for windward seeding, wall containment and gradual cracking, flame/neutraliser pushback and coverage cap; screenshot of encroaching Blueglass held by a wall.")

# ---------------------------------------------------------------- Fog
FW = lambda id, title, size, deps, goal, gate, decisions=(): J(id, title, "Fog of war", "src/fog", size, deps, goal=goal, gate=gate, decisions=decisions)
FW("FW01", "Visibility grid with reference counting", "M", ["M01", "E01"], "Per-player visibility counts updated when units cross tiles.", "Tests.")
FW("FW02", "Shroud and fog rendering", "M", ["FW01", "DS15"], "Unexplored/out-of-sight rendering per Q41, smoothed.", "Screenshot; 60 FPS with 200 units.", ["Q41"])
FW("FW03", "Last-seen enemy buildings", "S", ["FW02"], "Enemy buildings remembered as last seen.", "Test.")
FW("FW04", "Fog on minimap and hidden enemy units", "S", ["FW02", "M07"], "Minimap and selection respect visibility. Built already: the minimap marks enemies only while the player sees them, and pings a newly spotted one (src/fog/RadarContacts.js). Still to build: the shroud and fog on the minimap's ground, hiding enemies on the battlefield and from selection, and one shared visibility grid for all of it.", "Test.")

# ---------------------------------------------------------------- UI implementation
MENUS = "docs/design-system/in-play-menus.md"
KEYS = "docs/gameplay/keyboard-shortcuts.md"
UI = lambda id, title, size, deps, goal, gate, decisions=(): J(id, title, "Interface", "src/ui", size, deps + ["DS-OK"], goal=goal, gate=gate, decisions=decisions)
J("UI01", "Small resource and power bar with icons", "Interface", "src/ui, src/scenes/GameScene.js", "M", ["DS-OK", "EC04", "EC15", "DS27"],
  read=[MENUS, "docs/design-system/resources-economy.md", "docs/design-system/icons.md", "src/scenes/GameScene.js"],
  goal="One row 32 px high in place of the text block of today, which is 640 x 154 px in a 1280 x 720 window (Markus, 27 Dec 2026: \"using icons to show resource amounts and make it use up less screen real estate\").",
  do=["Each resource is its icon (GU-RES when it is in, DS27 until then) and a number: the base in view first, all bases smaller behind it when there is more than one. Pointing at it shows the name, both amounts and what comes in per minute.",
      "A resource shows only when both are true (Markus, 27 Dec 2026: \"hide resources icons from the player if they don't have an income for them or don't have the technology to use them yet\"): the player's tier can use it (Q59), and it comes in from somewhere (a mine, field, farm, rig, plant, trade or line) or some of it is left in a base. Stock without income still shows, because the starting materials can be spent. One that runs out with no income stays for 30 seconds as empty and then goes. A new one comes in at its fixed place in the order, with a short highlight. Energy is the exception: the two power bars always show.",
      "A hidden resource is not a secret where it matters: a tile, tooltip or alert that needs it shows its icon, and the trade drawer lists every resource that the tier can use, so that the first of a kind can be bought. The same rule holds in the overview of all bases (UI30). One function decides it for all of them.",
      "Smog is an icon with four steps, power always as two bars, one above the other: Local, the network in the middle of the screen, and Global, all of the player's power plants (Markus, 27 Dec 2026: \"make sure you still have gloval and local power bars\"). They leave the build panel for the bar. Each reads by itself: name on pointing, made and used, red with a LOW badge when short, and \"none\" over empty land. Then army size (a plain number: there is no cap and no upkeep, Q18), match time and Menu. The one bar holds everything that the old list has: nothing is lost, only shorter.",
      "Clicking a resource opens a small drawer for trading and for turning diesel or crystal into energy. No select boxes in the bar.",
      "Unpack, Refuel, Hunt and Air drop leave the bar and stand with the orders of the selected units (UI03). Until UI03 is built they show in a small row at the bottom, and only when the selected units can do them. The keys stay.",
      "Use the kit and the colours of the player's faction (src/ui/kit) and `hudLayout`, not styles written into GameScene. Numbers have equal width and nothing jumps when they change; long numbers are shortened (12.4k). Colour is never the only sign."],
  gate="Tests: locked resources with stock and with income (hidden), unlocked with income, with stock only, with neither, running out; one and several bases, big numbers, the drawer. One row without wrapping at 1280 x 720 and 125% with all ten resources. Screenshots before and after at 1280 x 720 and 1920 x 1080 for the three factions.")
UI("UI02", "Sidebar / command card with build tabs", "M", ["B04", "B15", "B16", "UI23"], "Every tile shows the thumbnail of UI23. Separate tabs for buildings, defences, infantry, vehicles and aircraft (Markus, 27 Dec 2026: \"Seperate tabs\"), in one Build panel, on the right by default, with the keys Q, W, E, R and T (docs/design-system/in-play-menus.md; UI24 makes it movable). They replace the one long list on the left of today. The tabs show icons instead of words (Markus, 27 Dec 2026: \"base, defense, inf, veh, air... these could be icons as well\"): a building with a flag, a gun turret, a soldier, a tank and a plane, drawn in docs/design-system/tab-icons.js in the solid style of GU-RES, at least 28 px high. The key stands beside each icon, the name and key show on hover and are read out by screen readers, and the open tab has its name in words under the row. On maps with a sea there is a sixth tab, Ships, with the key Z and a ship drawn in the same style. What the list holds besides buildings gets a place too: a row of tools under the title with repair, sell, power range (O) and rally point, and power lines, sea cables, pipelines and railways as tiles in the Base tab. The power bars are in the resource bar (UI01), not here. A tab without its building is greyed out and says which one is missing. Cancel buttons stay (B15). Cameos with progress, queue counts, disabled states per DS10. The tabs show what one building makes and what waits in its line, as the build list does now for each headquarters. Every barracks, factory, airfield and yard makes one thing at a time (B04), so a tab with several of them has a row of small numbered buttons, one for each, with its progress: a click chooses the one that builds without moving the map, a double click goes there. Shift and click orders five. The tools row has the rally point.", "GIF.", ["Q11"])
UI("UI03", "Selection panel with the orders", "M", ["U01"], "Pictures of the selected units with health, fuel, rank and feeling, a grid when several are selected, and beside it up to eight orders, each with its icon and key (docs/gameplay/keyboard-shortcuts.md). The orders that stand in the resource bar today move here: Unpack, Refuel, Hunt and Air drop (UI01). An order that the selection can't follow leaves its place empty. A selected building shows its health, its line, its rally point, sell and repair. Hidden when nothing is selected.", "Tests for mixed selections and for each order; screenshots of one unit, many units and a building.")
J("EM07", "Show what units feel", "Interface", "src/ui", "S", ["DS-OK", "EM02", "UI03", "GU-MOOD"], read=[EMO], decisions=["Q65"],
  goal="Players see at a glance which units panic, are angry, proud or loyal, by a coloured ring on the ground (Q65). The selection panel shows all four feelings.",
  do=["Draw the GU-MOOD ring under every unit the player can see, enemies too, only while a feeling is strong (600 or more) or the unit panics. One ring at a time, the first of: panic, anger, pride, loyalty.",
      "The ring lies on the ground: above terrain and shadows, below the unit. It moves with the unit and doesn't pulse under Reduced Motion (DS22).",
      "Loyalty is strong at 900 or more, or it would show on most units.",
      "In the selection panel: four small bars with names, and one line that says why (`Lost 3 friends`). A panicking unit says it will carry out the last order.",
      "Shape and colour both tell feelings apart (DS22). Leave the selection ring, rank pips, health bars, group numbers and the learned glow (DS11) clear."],
  gate="Screenshots at 100% and 50% zoom of a battle with all four feelings; tests for which feeling shows.")
UI("UI04", "Tooltips with stats", "S", ["UI02"], "Hover shows name, recipe cost with missing resources marked, build time, role, strong/weak against. A tile has no room for a recipe of five materials, so it shows only the icon of the material that is short, and the full recipe stands in this box, with what this base has of each. The box opens within 80 ms beside the panel, never over the tiles, and stays while the pointer moves from tile to tile.", "Screenshot.")
UI("UI05", "Alerts and announcer messages", "S", ["AU05"], "Base under attack, unit lost, building complete... with minimap ping and sound.", "Tests for alert throttling.")
UI("UI06", "Main menu", "S", ["F07"], "Skirmish, Campaign (hidden until CM04), Multiplayer, Map editor, Settings, Credits, Quit per DS22.", "Screenshot.")
UI("UI07", "Loading screen with real progress", "S", ["F07"], "Shows asset and map generation progress in one bar, and a tip. Today it is the old PixiJS `MenuScreen` with gold Arial Black, and Esc does nothing: use the kit and the skin of the player's side, and let Esc go back to the setup, for which `SceneManager` has to allow loading to setup.", "Test for leaving while loading; screenshot.")
UI("UI08", "Skirmish setup screen", "M", ["F07"], "Players, factions, colours, teams, AI difficulty, map, start credits, speed, win condition.", "Screenshot.")
UI("UI09", "Settings: graphics, audio, controls", "M", ["F07"], "Volume sliders, scroll speed, UI scale, key rebinding saved locally.", "Tests for persistence.")
UI("UI20", "Save, load and autosave in a skirmish", "M", ["E06", "UI10"], "Matches last two hours or more and are played over several sittings (Q72): named save slots with date, map and playing time, loading from the main menu and the pause menu, and an autosave every 5 minutes and when the page closes. Keep the last 3 autosaves. Say so plainly when the browser has no room left.", "Tests; save, reload the page and go on in the real game; screenshot.", ["Q72"])
# Markus, 27 Dec 2026: "is there also a way to open menu in game to save or exit?"
J("UI10", "Menu in a match: resume, save, settings, surrender and exit", "Interface", "src/ui, src/scenes/GameScene.js", "M", ["DS-OK", "E06", "E08"],
  read=[MENUS, KEYS, "docs/design-system/screen-flows.md", "src/core/SaveLoad.js", "src/scenes/gameInput.js"],
  goal="A player can pause, save and leave a match. Today there is only a Pause button, `GameScene.saveMatch()` works but no button calls it, and the End key ends a match without a question.",
  do=["A Menu button in the bar and Esc open it. Esc first cancels what the player is doing (placing, a tool, the big map, the selection) and only then opens the menu; Esc again closes it. The match is paused while it is open, except online.",
      "Entries: Resume, Save game, Load game, Settings, Restart, Surrender, Save and exit, Exit without saving. Restart, Surrender and Exit without saving ask first, in the dialog of the kit (UI33).",
      "Save into one slot in the browser (IndexedDB, since a big map is too much for localStorage), and show Continue with date, map and playing time in the main menu. UI20 adds named slots and autosaves to the same store. Say plainly when saving fails, and never leave the match then.",
      "Take the End key out."],
  gate="In the real game: save and exit, reload the page, Continue, same state hash. Tests for the order of Esc and for a failed save. Screenshots.")
UI("UI11", "Victory/defeat and match stats", "S", ["GM02"], "Outcome, time, units built, lost and destroyed, materials gathered by kind, when each tier was reached, and graphs of income and army value for every player. Uses the kit and the player's skin instead of the old PixiJS `MenuScreen`, which goes when UI07 no longer needs it either. A button looks at the battlefield again.", "Tests for the numbers; screenshots of victory and defeat.")
# Markus, 27 Dec 2026: "please consider all keyboard shortcuts in game"
J("UI12", "One key map for the whole match, without clashes", "Interface", "src/scenes/gameInput.js, src/ui, src/ecs/SelectionSystem.js", "M", ["DS-OK"],
  read=[KEYS, "docs/design-system/accessibility.md", "src/scenes/gameInput.js", "src/ui/settingsStore.js", "src/ui/SettingsScreen.js", "src/ui/BaseControls.js", "src/ecs/SelectionSystem.js", "src/core/InputHandler.js"],
  goal="Every key of the page works, can be changed in the settings and clashes with no other. Today only mute follows the settings, F5 would reload the page, and Delete removes the player's own units at once.",
  do=["Build section 3 of the page: one table of actions with their keys, used by the match, the settings, the hints on buttons and the list of keys.",
      "Move the keys that exist to section 2: hunt from H to J, air drop from G to K, scrolling from WASD to the arrows. Delete and End do nothing in a match any more; removing units stays in the debug console. Until UI10 is in, End asks before it ends the match.",
      "Actions of later jobs (UI02, UI10, UI21, UI24, UI27, U24) are in the table from the start, so nobody else takes their key, but the list shows them only when they work.",
      "`?` opens the list of keys, in groups, with the player's own keys. A new key set replaces keys that are stored under the old names; changes a player made stay.",
      "Ask before the page closes during a match. Close no browser tab by accident: no action uses Ctrl with W, T, N, R or Tab."],
  gate="Test that no two actions share a key at the same moment, in all three sets. Real browser test: change a key, reload, use it in a match; F5 to F12 do nothing in the game. Screenshot of the list.")
# Markus, 28 Dec 2026: "do we have different cursors set up so that we can see for example: attack, guard, move, unpack, repack, hunt, etc... in
# an easy way?" and "none show currently". 25 are drawn in src/theme/cursors.js, but only the design gallery uses them: index.html fixes one crosshair.
J("UI13", "Fault: no order cursor ever shows in a match", "Interface", "src/ui, src/theme/cursors.js, src/ecs/SelectionSystem.js, src/scenes/GameScene.js, index.html", "S", ["DS-OK"],
  read=["docs/design-system/cursors.md", "src/theme/cursors.js", "src/ecs/SelectionSystem.js", "src/scenes/gameInput.js", "src/ui/BaseControls.js", "index.html"],
  goal="The cursor says what a click will do. All 25 cursors of DS07 are drawn and approved, but a match shows the browser's crosshair everywhere, because `#game-canvas { cursor: crosshair; }` in index.html is all there is. Use the drawings that exist; nothing new has to be drawn first.",
  do=["Remove that line and set `cursorCss(id)` on the canvas, by the order of section 3 of the design page: over the interface `default`; dragging `pan`; at the screen edge `scroll-n` to `scroll-nw`; a mode that is switched on `sell`, `repair`, `rally`, `target`, `attack-move` or `guard`; else what a right click would do.",
      "With units selected: `attack` on enemies, `harvest` for a collector over crystal, wheat, a seam or a seep, `deploy` for a builder, mine or rig where it can unpack, `enter`, `capture`, `waypoint` with Shift, `blocked` where the order is refused, `move` elsewhere. Nothing selected: `select` over a unit or building, else `default`.",
      "Ask the same function that later gives the order, so the cursor can't promise something else than the click does. It changes when the target under a still pointer moves away, not only when the mouse moves.",
      "An order that isn't built yet shows no cursor of its own. Its job adds one line to the table.",
      "Make each `cursorCss` text once and keep it. Set the style only when it changes."],
  gate="Tests: every line of the priority list, still pointer, unexplored ground gives nothing away. Real browser match: the canvas shows the right cursor for at least 12 cases, with a screenshot of each in the PR (draw the cursor in, since screenshots leave it out), and 0 console errors.")
J("UI40", "Cursors for pack up, hunt, patrol and the other later orders", "Interface", "src/ui, src/theme/cursors.js, src/scenes", "S", ["UI13", "GU-CURSORS", "U24"],
  read=["docs/design-system/cursors.md", "docs/gameplay/keyboard-shortcuts.md", "src/theme/cursors.js"],
  goal="Every order a player can give has its own cursor.",
  do=["Wire the new drawings of GU-CURSORS: `pack-up` over a headquarters that can pack up (mines and oil rigs never do, Q63), `hunt` over wild animals, `patrol` after its key, `unload` for a full transport, `roof` with Ctrl over a building of U39, `refuel` over a depot or supply truck, `salvage` over a wreck, `heal` for a medic over the wounded, `air-drop` while choosing its place.",
      "Orders that act at once (stop, hold, scatter, hold fire) get no cursor; the button lights up.",
      "One that depends on a job not done yet is left out, with its line in the table ready and named in the PR.",
      "The word for the order stands small beside the cursor for a new player's first matches (`Hunt`, `Pack up`), and can be switched on or off in the settings."],
  gate="Tests: one per cursor, and one that fails when an order in the key map has neither a cursor nor a note that it needs none. Screenshots of each in a match.")
J("UI14", "Tutorial skirmish and Main Menu onboarding entry", "Interface", "src/ui, src/scenes, src/game", "M", ["DS-OK", "GM02", "UI33"], decisions=["Q45"],
  read=["docs/design-system/screen-flows.md", "src/ui/MainMenu.js", "docs/gameplay/units-1950.md"],
  goal="Add the DS21 Tutorial entry on Main Menu launching a step-by-step interactive 1950s onboarding skirmish.",
  do=["Expose `Tutorial` on `MainMenu` per DS21 section 2 (and allow launching it directly on first visit without forcing it).",
      "Guide the player step by step with non-blocking callouts and objective checks through the real Q71 1950s multi-resource loop: camera pan/zoom, unpacking the builder into a Headquarters, deploying the starting mobile mine on a seam, building a power plant and power line, harvesting Cherenkovite, training soldiers and vehicles at a barracks/factory, and opening the Esc Pause/Save menu."],
  gate="Automated tutorial step progression test from boot to victory; play-through GIF.")
UI("UI15", "Text ready for translation", "S", ["UI06"], "All UI strings from a strings file.", "Lint rule for raw strings.", ["Q44"])
UI("UI16", "Touch controls", "M", ["U01"], "Tap select, drag box, two-finger pan/zoom.", "Tablet test.", ["Q36"])
J("UI17", "Credits and open-source licences dialog", "Interface", "src/ui/MainMenu.js, src/ui/kit", "S", ["DS-OK", "UI06", "UI33"], decisions=["Q39"],
  read=["docs/design-system/screen-flows.md", "docs/design-system/accessibility.md", "src/ui/MainMenu.js", "package.json"],
  goal="Replace the inline placeholder credits overlay in `MainMenu` with a complete, keyboard-scrollable DS21 Credits and licences dialog built on the shared UI33 modal kit.",
  do=["Use the shared `src/ui/kit` focus-trapped dialog (UI33) with keyboard scrolling (`Up`/`Down`/`PageDown`), `Esc` close and focus restoration to the `Credits and licences` trigger.",
      "Credit project design & code, the Three.js HD PBR sprite pipeline, recorded and procedural music tracks, typography (`Barlow Condensed`, `IBM Plex Sans`, `IBM Plex Mono`), and open-source runtime package licences (`PixiJS`, `Vite`, `Three.js` and third-party notices per Q39)."],
  gate="Keyboard focus-trap and scroll/dismiss tests; screenshot at 1280 x 720.")
# From a review of all menus that Markus passed on, 27 Dec 2026 ("please consider what parts of the following to integrate
# and add to the queue"). Every claim below was checked in the code first.
J("UI28", "Fault: the map runs away while the pointer is on a menu", "Interface", "src/scenes/GameScene.js, src/scenes/gameInput.js, src/core/Camera.js", "S", ["DS-OK"],
  read=["src/scenes/GameScene.js", "src/scenes/gameInput.js", "docs/design-system/gameplay-feel.md", "src/dev/CheatConsole.js"],
  goal="Pointing at the build list or the resource bar never moves the map. Measured on 27 Dec 2026: with the pointer resting on the build list, the map ran 1,030 px to the left in 1.5 seconds. The base in view changes with it, so the list can change to another base under the pointer.",
  do=["Edge scrolling follows only `mousemove` on the canvas, and its strip is 50 px wide, so a pointer that goes from there onto a menu leaves the speed set. Stop the camera when the pointer leaves the canvas for a menu, and when the browser window loses the focus.",
      "Make the strip 16 px, as DS19 says, at the edge of the window itself. A menu that lies on the edge doesn't scroll, and the outermost 2 px of the window always do.",
      "Keys keep scrolling while the pointer is on a menu.",
      "Do it once for every panel, so that those of UI24 and the big map need nothing of their own. The workaround in CheatConsole goes."],
  gate="Real browser test that fails without the fix: enter the list and the bar from each side, wait a second, the camera has not moved. Edge scrolling still works on all four sides.")
J("UI29", "Settings that do what they say", "Interface", "src/ui/SettingsScreen.js, src/ui/settingsStore.js, src/core/Camera.js, src/scenes/GameScene.js", "M", ["DS-OK"],
  read=["src/ui/settingsStore.js", "src/ui/SettingsScreen.js", "src/core/Camera.js", "docs/design-system/accessibility.md", "docs/design-system/screen-flows.md"],
  goal="Every setting works at once, also in the middle of a match. Today these are stored and never read: scroll speed, edge scrolling, wheel direction, FPS, colour vision, health bars and shape cues. Reduced motion doesn't reach the camera, and the interface size doesn't reach the map or the top bar.",
  do=["One place hands changes to whoever uses them. `Camera` already has the functions for speed, edge scrolling and reduced motion; nobody calls them.",
      "Colour vision: change team, resource and warning colours to sets that stay apart (DS22), in the match and in the menus. Never a filter over the whole picture.",
      "Health bars: smart, always or damaged only. Shape cues (`accessibility.shapeCues`): show or hide the DS22 team-shape badges beside unit health/selection plates, radar/big-map pips and player tables (kept on whenever a colour-vision mode needs them). FPS as a small figure without the debug tools.",
      "Interface size also scales the map, the top bar and the map editor. Add full screen, and a short sample when a volume slider is let go.",
      "Reset this page asks first (DS21).",
      "Not here: keys are UI12, graphics levels P04 and P07, and the address and test of the advisor LL01. Until P04 is in, hide the quality choice, since it does nothing."],
  gate="One test per setting that changes it in the settings and sees the effect in the game, and one that fails when a stored setting has no reader. Screenshots of each colour set.")
J("UI30", "Overview of all bases", "Interface", "src/ui", "M", ["DS-OK", "UI24", "EC22"], decisions=["Q76"],
  read=[MENUS, KEYS, "src/ui/BaseControls.js"],
  goal="In a match of two hours a player sees all bases at once, without scrolling across the map for each.",
  do=["A panel (UI24) with one row for each base: name, power, stocks as icons with numbers, what each building makes, damage, and what is wrong, such as a cut power line or an empty stock. Problems come first.",
      "A click goes there. The name can be changed. The standing order can be seen and set once B11 is in.",
      "The lines between the bases with what they carry, and a click to fix a direction or stop a material, as the game already allows on the line itself.",
      "Opened with N then 5 and from the Menu. Works for one base and for ten."],
  gate="Tests with one, three and ten bases, a cut line and a lost base; screenshots at 1280 x 720 and 1920 x 1080.")
J("UI31", "Guide to your side: what you can build and how to get it", "Interface", "src/ui", "M", ["DS-OK", "B01", "F19"],
  read=["docs/gameplay/units-1950.md", "src/data/gameData.js", "docs/design-system/build-tiles.md"],
  goal="Players see why something is missing. The three sides differ on purpose, and a player who doesn't know that the Front has no radar takes it for a fault.",
  do=["A tree of buildings, units and research by tier, made from the game's data, with thumbnails, costs and what each thing needs. What the player has is lit, and what comes next is marked.",
      "At the top: what this side is good at, and what it lacks on purpose.",
      "Opened from the Menu, from a locked tile in the build panel, and from the setup screen for every side.",
      "Search by name. Good against and weak against come from the same data as UI04."],
  gate="Test that everything in the data of each side is in its tree, and nothing else. Screenshots of the three sides.")
J("UI32", "Setup screen that matches the game", "Interface", "src/ui/SkirmishSetupScreen.js, src/ui/skirmishSetupModel.js", "M", ["DS-OK", "UI08", "F19"], decisions=["Q59", "Q26"],
  read=["src/ui/SkirmishSetupScreen.js", "src/ui/skirmishSetupModel.js", "docs/design-system/screen-flows.md", "docs/gameplay/units-1950.md"],
  goal="What a player chooses before a match is what they get.",
  do=["Start credits go: nothing in the game costs credits. In their place: Few, Normal or Plenty of starting materials, which really set the first base's stock.",
      "Each side has a short card: its idea, two strong points and what it lacks on purpose.",
      "The map preview has the shape of the map (today every map is squeezed into 260 x 104). Clicking a numbered start takes it, for the player or for the row that is chosen. Default stays random.",
      "The four speeds are those of DS19 (0.75, 1, 1.25 and 1.5). Don't change the tick rate.",
      "A dropdown near the bottom opens upwards, and none is cut off.",
      "Leave room for what other jobs add here: sea (NV08), ways to win (GM17 and its group), era (EX01)."],
  gate="Tests that materials, start and speed reach the match. Screenshots with 2 and 8 players, a square and a long map, at 1280 x 720 and 125%.")
J("UI39", "Panel of a town: mayor, needs, plans and requests", "Interface", "src/ui", "M", ["DS-OK", "TW22"], read=["docs/gameplay/civilian-side.md", "docs/design-system/in-play-menus.md"],
  goal="The player understands a town at a glance and can answer it.",
  do=["Click on a town: name, mayor with portrait and temper, people, food, light and trust as icons, what it builds now and next, and why ('No clinic within reach').",
      "Its open request with Accept and Refuse, and a short list of what you can ask for, greyed out with the reason when trust is too low. A small sign over a town that asks something, and one line in the alerts.",
      "By the menu rules of the game: can be moved, closed and hidden. No question ever stops the match."],
  gate="Tests: every state, answers, trust too low, several towns asking; colour-blind safe; screenshots at 1280 x 720 and 2560 x 1080.")
J("UI38", "Idle workers: a sign over them, a button that finds them", "Interface", "src/ui", "S", ["DS-OK", "U33"], read=["docs/gameplay/work-vehicles.md", "docs/design-system/in-play-menus.md", "docs/gameplay/keyboard-shortcuts.md"],
  goal="The player sees at a glance that a harvester, truck or engineer has nothing to do, and why.",
  do=["A small sign over a waiting work vehicle with an icon for the reason (U33); its panel says it in words with what would help, such as 'No crystal in reach. Build a refinery nearer to a field.'",
      "A button with the number of waiting workers, hidden at none. A click goes to the next one and selects it, with the same key as the idle cycling of UI21.",
      "The panel of a work vehicle shows what it is doing, and has the switch for automatic work and 'Return to work'."],
  gate="Tests: every reason, count, cycling, switch, colour-blind safe. Screenshots at 1280 x 720 and 2560 x 1080.")
J("UI33", "One look from the first second, and a main menu without dead ends", "Interface", "index.html, src/index.js, src/ui/MainMenu.js, src/core/SceneManager.js, src/ui/kit", "M", ["DS-OK"],
  read=["index.html", "src/ui/MainMenu.js", "docs/design-system/logo-title-screen.md", "docs/design-system/screen-flows.md", "docs/design-system/motion.md"],
  goal="The start looks like the rest of the game, and every button of the main menu does something or says why not.",
  do=["The start screen in index.html is a green terminal bar in Courier. Give it the colours and fonts of the design system, with real progress, and take out the fixed wait of half a second.",
      "Quit does nothing in a browser tab that the player opened, and DS21 has no such button: take it out. Multiplayer says why it is grey. Show the version.",
      "The menu wears the skin of the side played last (DS21), and its picture is sharp on large screens.",
      "Dialogs: one in the kit for all of them. The keyboard stays inside, Esc closes the top one only, and the focus goes back to where it was. Credits and the menu of UI10 use it, whichever comes first builds it.",
      "Screens fade in 320 ms (DS17), or change at once with reduced motion. Buttons, tabs and drawers get their own quiet sounds from the present sound set."],
  gate="Keyboard test of every dialog; test that no main menu button is without effect; screenshots of the start and the menu for the three skins at 1280 x 720 and 2560 x 1440.")
J("M27", "Map editor: never lose work, real map sizes, pits and symmetry", "Map", "src/editor", "M", ["M10", "HM07"],
  read=["src/editor/MapEditorScreen.js", "docs/design-system/controls.md"],
  goal="Someone can make a real match map in the editor and doesn't lose it by a key press.",
  do=["Esc leaves at once and throws unsaved work away. Ask first, and keep a draft in the browser that can be opened again.",
      "Start with the sizes that matches use (128 to 512) instead of 48 x 36, and stay smooth at 512.",
      "A tool for strip mines with their seams (HM07), and painting with symmetry: left and right, top and bottom, and turned for 2, 3, 4, 6 or 8 starts where the shape allows it.",
      "Use the buttons and fields of the kit (DS08), so that skins and interface size work."],
  gate="Tests: leaving with and without changes, draft, each symmetry, a pit that a match can mine; make a 256 x 256 map and play it. Screenshot.")
J("F21", "Delete five interface files that nothing uses", "Foundation", "src/ui", "S", ["DS-OK"],
  goal="`UIManager.js`, `ResourceEconomyUI.js`, `BuildingPlacementUI.js`, `VisualFeedbackSystem.js` and `SelectionRenderer.js` in src/ui are about 4,600 lines. Only UIManager imports the other four, and nothing imports UIManager. They still look like the real interface, so jobs start from the wrong file.",
  do=["Check again that nothing loads them, dynamic imports and tests included, then delete them with tests that only cover them. Keep `UIUpdateManager.js`, which src/index.js uses.",
      "Change rows and pages that name them to the files that do the work now (`BaseControls.js`, `GameScene.js`, `src/ecs/SelectionSystem.js`), such as QA16."],
  gate="Build, tests and `npm run game-check` pass; the size of the build before and after.")
J("UI34", "Kit controls: hoverable disabled reasons, scrollbar-safe upward dropdowns and multi-resource recipe cameos", "Interface",
  "src/ui/kit/controls.js, src/ui/kit/kit.css, src/ui/kit/cameo.js", "S", ["DS-OK"],
  read=["docs/design-system/controls.md", "docs/design-system/build-tiles.md", "docs/design-system/accessibility.md", "src/ui/kit/controls.js", "src/ui/kit/kit.css", "src/ui/kit/cameo.js"],
  goal="Fix the three shared `src/ui/kit` faults that break disabled-button tooltips, overflowing dropdown scrollbars and multi-resource build tiles across every menu and HUD panel.",
  do=["Remove `pointer-events: none` from disabled controls in `src/ui/kit/kit.css` and support `disabledReason` in `button()`, `tabs()`, `toggle()` and `dropdown()` via `aria-disabled=\"true\"` plus click/Enter suppression so greyed-out buttons and tabs (`Multiplayer`, missing-building tabs in UI02, invalid `Start match`) stay keyboard-focusable and show their hover/focus explanation (DS22).",
      "Fix `dropdown()` in `src/ui/kit/controls.js` so `pointerdown` / `mousedown` on `.ui-dropdown__list` or its scrollbar does not blur-close the open menu, and automatically flip `.ui-dropdown__list` upward (clamped within viewport margins) when opened near the bottom of any screen.",
      "Upgrade `cameoState()` and `cameo()` in `src/ui/kit/cameo.js` from legacy single-number `credits` / `cost` (`\"not enough credits\"`) to multi-resource recipes against local base stock (EC01, EC22), rendering missing-material icon/shape pips (DS22, UI04), accurate screen-reader shortage labels, B14 `PRIMARY` / `On hold` states and the B15 cancel button slot."],
  gate="Unit tests for `aria-disabled` hover/focus reason tooltips, dropdown scrollbar drag without premature close + upward viewport flip at 1280 x 720 (125% scale), and multi-resource `cameoState`/`cameo` affordability & ARIA labels; screenshot in `?debug=ui`.")
J("UI35", "Skirmish Setup starting tech tier, persistent setup memory and match-start application", "Interface",
  "src/ui/SkirmishSetupScreen.js, src/ui/skirmishSetupModel.js, src/scenes/menuScenes.js, src/game", "S", ["DS-OK", "UI32", "GM01", "B01"], decisions=["Q59", "Q71"],
  read=["docs/design-system/screen-flows.md", "src/ui/SkirmishSetupScreen.js", "src/ui/skirmishSetupModel.js", "src/scenes/menuScenes.js"],
  goal="Add the missing Starting Tech Tier selector and cross-session setup persistence (DS21 section 1) to Skirmish Setup and wire every setup rule deterministically into match start.",
  do=["Add a **Tech Tier** selector (`Tier 1` to `Tier 4`) in `SkirmishSetupScreen` and `skirmishSetupModel.js` alongside UI32's `Few / Normal / Plenty` starting materials, indicating which Q59 resources and tier buildings are enabled.",
      "Wire `buildMatchLaunchParams` and match-start setup (`GM01`, `B01`) so starting materials, tech tier ceiling/start, player-chosen spawn slots and the Q71 starting unit loadout (`1 builder + 1 mobile-mine + 1 mine-truck`) apply deterministically in live skirmishes, saves and replays.",
      "Persist and schema-sanitize the player's last skirmish setup in local storage (DS21 section 1: 'The last skirmish setup is there next time') so browser reloads preserve slots, factions, colours, teams, map, seed, starting materials, tech tier, speed, time of day and superweapons, falling back cleanly if a custom map is missing."],
  gate="Unit tests for tech-tier & stockpile application at match start, save/replay determinism and local-storage setup restoration across reloads; screenshot of Skirmish Setup at 1280 x 720.")
J("UI36", "DS21 failure-recovery states, cancelled-load race protection and setup spawn-count validation", "Interface",
  "src/scenes/menuScenes.js, src/core/SceneManager.js, src/ui/SkirmishSetupScreen.js, src/ui/skirmishSetupModel.js", "S", ["DS-OK", "UI07", "UI32", "UI34"],
  read=["docs/design-system/screen-flows.md", "src/scenes/menuScenes.js", "src/core/SceneManager.js", "src/ui/SkirmishSetupScreen.js"],
  goal="Implement every DS21 section 4 recovery and validation state across Skirmish Setup and Loading so failed loads never enter a broken match and cancelled loads never race.",
  do=["Stop `LoadingScene.load()` in `src/scenes/menuScenes.js` from calling `this.go(SCENES.GAME, nextParams)` with `mapData: null` when handmade-map loading, worker map generation or required atlas/data loading fails; display the DS21 section 4 recovery state naming what failed with `Try again` and `Main menu` buttons.",
      "Guard `LoadingScene` with a monotonic load-generation token so cancelling via `Esc` (`LOADING -> SETUP`, plus `LOADING -> EDITOR` in `SceneManager.js` when `fromEditor: true`) discards late in-flight worker/atlas promises even if a new load starts immediately.",
      "Complete DS21 section 4 Skirmish Setup pre-flight validation: disable `Start match` (with an inline message and UI34 `disabledReason`) when fewer than 2 slots are active, all active slots share one team, or active players exceed the selected handmade/custom map's spawn count."],
  gate="Unit tests for failed-mapgen recovery (`Try again` / `Main menu` without entering `GameScene`), cancelled-load token race protection (`LOADING -> SETUP` and `LOADING -> EDITOR`), and spawn-count / single-team validation; screenshot of the DS21 failure recovery panel.")
J("UI37", "Sync `?debug=ui` design gallery with `in-play-menus.md`, clash-free shortcuts and the 10-resource economy", "Interface",
  "src/dev/gallery/hudSection.js, src/dev/gallery/screensSection.js", "S", ["DS-OK", "UI34", "GU-RES"],
  read=[MENUS, KEYS, "docs/design-system/screen-flows.md", "src/dev/gallery/hudSection.js", "src/dev/gallery/screensSection.js"],
  goal="Bring the `?debug=ui` live design-system gallery (`hudSection.js`, `screensSection.js`) back in step with `in-play-menus.md`, the 10-resource economy and the clash-free keymap so visual checks and agents never build from obsolete single-credit wireframes.",
  do=["Update `src/dev/gallery/hudSection.js` from legacy `Credits: 4,250`, single power gauge, fixed full-height sidebar and credit-priced tiles to the 32 px `GU-RES` icon bar with stacked `Local` and `Global` power bars and 4-step smog (UI01), movable/resizable panel frames (UI24), solid tab icons including `Ships (Z)` and facility pips (UI02), multi-resource recipe cameos (UI34), and bottom selection deck with 4 feeling bars (UI03, EM07) and clash-free keys (`keyboard-shortcuts.md`).",
      "Update `src/dev/gallery/screensSection.js` wireframes for `Main menu` (`Continue`, `Campaign`, `Replays`, version stamp, no `Quit`), `Skirmish setup` (starting materials, tech tier, faction doctrine card, aspect-accurate clickable spawn preview), `Loading` (`Esc` back hint), `Paused` (`Save game`, `Load game`, `Save and exit`, `Exit without saving`) and `Results` (multi-material breakdown and `Inspect battlefield`)."],
  gate="`game-check --path \"/?debug=ui\"` passes with 0 console/page errors and zero horizontal overflow across all 3 faction skins at 100% and 125% scale; before/after screenshots of `?debug=ui` HUD and Screens sections.")
# Markus, 27 Dec 2026: "build options need thumbnails of what each one is"
J("UI23", "Thumbnails for everything you can build", "Interface", "src/ui, scripts/atlas", "S", ["DS-OK"],
  read=[MENUS, "docs/design-system/build-tiles.md", "src/ui/BaseControls.js", "src/ui/kit/cameo.js"],
  goal="Every entry of the build list shows a picture of what it is. The pictures exist already in `art/cameos` for nearly all buildings and units, but the list in a match is text only.",
  do=["Show the cameo of the player's faction, in the team colour, on every building in the present list, as tiles in columns with name, state, progress and the cancel button of B15 on them (DS10). Costs are resource icons with numbers, not words.",
      "Draw the ones that are missing, such as substation, pylon, power line, railway, pipeline and the two undersea lines, from the pictures of their pieces. A test fails when something that can be built has no thumbnail.",
      "Locked ones are grey with a line that says what they need. Load them small and all in one sheet, so that opening the list never waits."],
  gate="Test for missing thumbnails over all factions; screenshots of the list for the three factions at 1280 x 720, before and after.")
# Markus, 27 Dec 2026: "make it possible to close them and move them around the screen to snap in a way that the user wants"
J("UI24", "Panels that close, move, resize and snap", "Interface", "src/ui, src/theme/layout.js", "M", ["DS-OK", "UI01", "UI10"],
  read=[MENUS, "docs/design-system/hud-layout.md", "src/ui/Minimap.js", "src/ui/BaseControls.js", "src/ui/settingsStore.js"],
  goal="Players arrange the panels of a match as they like: resource bar, map, build, selection and alerts.",
  do=["One panel frame in `src/ui/kit` with a title, a pin and a close button. All five panels use it, and panels made later too.",
      "Drag a panel by its title. It snaps to screen edges, corners, the middle and the sides of other panels, with an outline of where it will land. Panels never overlap: the one in the way moves aside.",
      "Drag a corner to resize (Markus, 27 Dec 2026: \"can we also resize the menus?\"): map, build, selection and alerts, and the second view of UI26. The map stays square and goes from 140 px to 60% of the window height. The build panel gets more columns and rows, never larger tiles. Each panel has a smallest size at which everything in it still works, and what doesn't fit scrolls. A double click on the corner gives back the normal size, and the size is stored with the place.",
      "A closed panel comes back from the Menu (UI10) or by its key, and Reset puts everything back. The resource bar can move and shrink but not close, so that the way back is always there. The map still needs a radar building.",
      "Moving works with the keyboard too. Positions hold on to their nearest edge, so another window size or 125% never leaves a panel off the screen. Stored on the player's computer with the settings, not in the match: replays and other players don't notice.",
      "Clicks on panels never reach the battlefield. Edge scrolling and the camera use the space that is really free."],
  gate="Tests: snapping, no overlaps, resizing with the smallest and largest sizes, close and reopen, reset, reload, window sizes from 1280 x 720 to 2560 x 1080 at 100% and 125%, keyboard. GIF.")
# Markus, 27 Dec 2026: "allow auto hide menus if they want"
# Markus, 27 Dec 2026: "can we make the radar open up into a bigger map when you click on it"
J("UI27", "Radar that opens into a big map", "Interface", "src/ui", "M", ["DS-OK", "M07"],
  read=[MENUS, KEYS, "src/ui/Minimap.js", "src/ui/minimapMath.js", "src/ui/minimapMarks.js", "src/fog/RadarContacts.js"],
  goal="A click on the radar, or M, opens a big map of the whole battlefield for finding places and giving orders far away.",
  do=["It fills most of the window, keeps the shape of the map and closes by Esc, M, the cross or a click beside it. The match goes on. Like the radar, it needs a working radar building; when that is lost it closes with a message.",
      "Left click goes to that place and closes it, right click sends the selected units there and leaves it open. The wheel zooms up to 4 times, dragging moves it.",
      "On the small radar a click now opens the big map. Holding the button and dragging still moves the camera, right click still sends units.",
      "Shows bases, own units, enemies in sight, alerts and the camera's view as the radar does, by the same rules (RadarContacts, and fog once FW04 is in). With more room it adds resource sites with their icons and what is left, power and transport lines, and names of towns and bases. Each kind can be switched off, and the choice is stored.",
      "Draw the ground again for the size of the big map, once, and only the marks each time. It must open within 100 ms on a map of 1024 x 1024."],
  gate="Tests: click against drag, going to a place at the corners of square and long maps, orders, losing the radar building, no enemy that the radar would hide. Opening time and FPS on 1024 x 1024. Screenshots at 1280 x 720 and 2560 x 1080.")
J("UI25", "Auto-hide and three ready-made layouts", "Interface", "src/ui", "S", ["UI24", "UI02", "UI03"],
  read=[MENUS],
  goal="More battlefield for those who want it, without arranging every panel by hand.",
  do=["The pin on a panel turns auto-hide on: it slides to its nearest edge and leaves a small tab. Pointing at the tab, its key or a click opens it; it closes half a second after the pointer has left, never while something is dragged or placed. Off until the player turns it on.",
      "Hidden panels still tell: the tab blinks once when a building is ready, low power begins or an enemy is spotted.",
      "Layouts in the settings and the pause menu: Classic right (the default, Q11), Bottom deck and Open field with everything hidden, as in the mock-up. The player's own arrangement can be saved as a fourth.",
      "Reduced Motion (DS22): panels appear without sliding."],
  gate="Tests: open, close delay, dragging, placing, blinking, the four layouts after a reload. Screenshots of the three layouts at 1280 x 720 and 1920 x 1080.")
# Markus, 27 Dec 2026: "Allow the user to open multiple browser windows so that they can see multiple locations at the same time in the same game"
J("UI26", "More browser windows on the same match", "Interface", "src/ui, src/rendering, src/core", "L", ["UI24", "E03", "U01"],
  read=[MENUS, "src/core/Camera.js", "src/core/CommandSystem.js", "src/core/GameLoop.js", "src/rendering/ChunkedTerrainRenderer.js"],
  goal="A player opens extra browser windows, for example on a second screen, and each shows its own part of the same running match.",
  do=["There is one match and one simulation, in the first window. Each extra window is a view: its own camera, zoom and size, the same units, fog, selection and orders. Orders given there go through the same command system (E03).",
      "First try two ways for a day and measure them: (a) the first window draws a second camera into the extra window, (b) the extra window draws by itself from the state it is sent. Take the one that keeps 60 FPS with 500 units and two extra windows, and write the numbers in the PR.",
      "Browsers slow down a window that is covered. The simulation must go on at full speed while any of the windows is visible, and in an online match always.",
      "Open one from the Menu, or by a click with Ctrl held on the radar or the big map (UI27), which opens it at that place. A plain click there opens the big map or goes to the place. At most three extra ones. A blocked pop-up gets a plain message, and then the view opens as a panel inside the match (UI24).",
      "An extra window has only the battlefield, a small title and, if wanted, the map or any other panel. Closing it changes nothing. The keys work in every window, pausing stops all of them, and leaving the match by the menu (UI10) closes the extra ones. Closing the first one asks first and closes the others; after a reload they can be opened again.",
      "Extra windows show only what the player may see. Nothing is sent over the network for them."],
  gate="Tests with two real browser windows: different places, selecting in one and ordering in the other, fog, pause, closing in every order, first window covered, online match without desync. FPS and memory with one, two and three windows. GIF of two windows.")
J("UI21", "RTS tactical navigation & selection UX: camera bookmarks, base/idle cycling, alert jump and subgroup Tab focus", "Interface",
  "src/ui, src/core/Camera.js", "M", ["DS-OK", "U01", "U02", "UI03", "UI05", "EC22"],
  goal="Essential RTS navigation and multi-unit micro controls for managing 2-hour multi-base matches on 256x256 to 1024x1024 maps.",
  read=["docs/design-system/hud-layout.md", "docs/design-system/gameplay-feel.md", "src/ui/BaseControls.js", "src/ecs/SelectionSystem.js"],
  do=["Implement 4+ camera location bookmarks (`Shift+F1..F4` save, `F1..F4` jump; F5 would reload the page), **Cycle Bases / Jump to HQ** (`Backspace` / `Home`), and **Jump to Last Alert** (`Space`, `DS19` §4 `180 ms` eased glide or instant per setting).",
      "Add an **Idle Economy / Builder Finder** button & hotkey (`.`) cycling idle builders, harvesters, metal trucks, supply trucks and undeployed mobile mines/oil rigs.",
      "Add **Subgroup `Tab` / `Shift+Tab` Cycling** and portrait `Click` (isolate) / `Shift+Click` (remove) / `Ctrl+Click` (filter type) in the `UI03` selection panel so mixed armies can trigger specialist abilities without losing their group selection."],
  gate="Tests for camera bookmarks, base/alert/idle cycling and selection subgroup Tab/Ctrl/Shift filtering; GIF.")
J("UI22", "Replay Theatre browser, timeline scrubber, observer HUD and multi-tab post-match analytics", "Interface",
  "src/ui, src/core/ReplaySystem.js", "M", ["DS-OK", "E07", "UI11", "FW02"],
  goal="Give players a full Replay Browser & Observer Theatre UI for E07 replays plus rich multi-tab post-match graphs on the Results screen.",
  read=["src/core/ReplaySystem.js", "docs/design-system/screen-flows.md"],
  do=["Add **Replays** access from Main Menu and Results (`Save Replay` / `Watch Replay` / import `.replay.json`), periodic deterministic state checkpoints for fast timeline scrubbing, playback controls (`0.5x`-`8x`, pause, step), and an Observer perspective dropdown (`Player 1..8` fog or `All Vision`) with live 10-resource, power, army-value and emotion meters.",
      "Expand `UI11` Results into multi-tab post-match analytics: *Summary Table*, *10-Resource & Smog Graphs*, *Army Value & Casualties*, and *Tech Tier, Upgrade & Panic Timeline*."],
  gate="Tests for replay export/import, checkpoint scrubbing accuracy and Results graph data aggregation; screenshots of Observer Theatre and Results tabs.")

# ---------------------------------------------------------------- Game modes
J("GM01", "Skirmish rules: starting materials, tech level, units", "Game modes", "src/game", "S", ["UI08"], goal="Setup options applied at match start.", gate="Tests.")
J("GM02", "Win and lose conditions", "Game modes", "src/game", "S", ["C07"], decisions=["Q24"], goal="Detect defeat per chosen condition; surrender.", gate="Tests.")
J("GM03", "Free-for-all and teams", "Game modes", "src/game", "S", ["GM02"], decisions=["Q22", "Q23"], goal="Team colours, shared vision for allies, team victory.", gate="Tests.")
J("GM16", "In-game diplomacy, dynamic alliances, shared vision toggles and resource tribute", "Game modes",
  "src/game, src/ui, src/core/CommandSystem.js", "M", ["GM03", "E03", "FW01", "EC04"], decisions=["Q22", "Q23"],
  goal="Deliver Markus's Q23 decision ('Teams plus in-game alliances'): players in multi-party matches can form or break alliances in-game, share vision and send commodity tributes.",
  read=["docs/work-queue/decisions.md", "docs/design-system/hud-layout.md", "src/core/CommandSystem.js"],
  do=["Add deterministic `DIPLOMACY` (propose/accept/break alliance, toggle shared vision; disabled when lobby `Lock Teams` is on) and `TRIBUTE` (send amounts of any unlocked commodity from local/global stock to an ally) commands to `CommandSystem`.",
      "Breaking an active alliance triggers a short announced ceasefire-expiry countdown (`5 s`) so units cannot instant-backstab on the same tick.",
      "Build a compact **Diplomacy & Tribute** modal/drawer (`DS08` controls) accessible from the top bar showing all 2-8 players, stance, shared-vision toggle and quick tribute selectors."],
  gate="Deterministic lockstep tests for alliance proposal/acceptance, shared vision update, ceasefire break countdown, commodity tribute accounting and Locked Teams enforcement; screenshot.")
J("GM17", "Selectable match win modes: Commander Regicide, Total Annihilation and HQ/MCV Sudden Death", "Game modes",
  "src/game, src/ui", "M", ["GM02", "UI08", "U17"], decisions=["Q24"],
  goal="Add classic RTS elimination win modes (Commander Regicide, Total Annihilation, HQ & MCV Sudden Death) selectable in Skirmish Setup and Multiplayer Lobby alongside the existing win conditions.",
  read=["src/ui/skirmishSetupModel.js", "docs/design-system/screen-flows.md"],
  do=["Implement and expose 3 additional elimination win modes in `UI08` / `MP03` and `GM02` (plugging into shared match-win clocks once multi-win setup lands): (1) `Total Annihilation` (all buildings & units); (2) `HQ & MCV Sudden Death` (lose all headquarters & builders); and (3) `Commander Regicide` (each side starts with its faction Hero `U17` — losing your Hero eliminates you).",
      "Display the active hero/elimination indicator cleanly in the top HUD bar (`DS09`)."],
  gate="Deterministic win/elimination tests for all 3 modes in 1v1, FFA and Team matches; Skirmish Setup & HUD indicator screenshots.")

# ---- Ways to win, and a more realistic war (Markus, 27 Dec 2026: "Everything but cut off", then "I like all the other ideas as
# well, can we also have night and day and look at how turning lights off at night can make it hard for aircraft to hit their
# targets?"). Every minute, share and distance in these rows is a first guess: keep it in rules.json and tune it in play.
TRANSPORT = "docs/gameplay/power-and-transport.md"
B50 = "docs/gameplay/buildings-1950.md"
U50 = "docs/gameplay/units-1950.md"
STORY = "docs/expansion-2050/storyboard-1950-first-war.md"
SETUP = "src/ui/skirmishSetupModel.js"

GM = lambda id, title, size, deps, goal, do, gate, read=(): J(id, title, "Game modes", "src/game, src/ui", size, deps, goal=goal, read=list(read), do=do, gate=gate)
GM("GM04", "Several ways to win in one match", "M", ["GM02", "GM03", "UI08", "E03"],
   "The player ticks the wins that count at match setup, and the first one reached ends the match. All later wins (GM06 to GM10) plug into this.",
   ["`WIN_CONDITIONS` in skirmishSetupModel.js is one choice of three. Keep those three as the choice for how a side is destroyed, and add ticks for the other wins. They start unticked. A win that only one side has shows whose it is.",
    "One shared piece of code keeps the clocks: a win registers its condition, its clock, and whether a break pauses, resets or runs the clock back. Clocks run in match time, and are part of saves, replays and the checksum.",
    "Everybody sees every running clock, whose it is and what stops it, and hears a warning when it starts, at half and in the last minute.",
    "Allies share a win. If two sides finish in the same step, the one that started first wins."],
   "Tests: two wins ticked, either one ends the match; pause, reset and run back; a save in the middle of a clock; the tie rule. Screenshot of the setup and of a running clock.", [SETUP, "src/ui/SkirmishSetupScreen.js"])
GM("GM05", "Neutral towns that can be fed and lit", "M", ["M12", "EC21", "EC22"],
   "Maps have neutral towns that take food and power from any side and remember who helped them. GM06, GM09 and EC24 build on it.",
   ["The generator places 3 to 7 towns by map size, as far from one player as from the next, with room for a station and a substation beside them.",
    "A town uses food and power all the time. A truck, a train or a power line of any side can bring them, and the panel shows what the town still has and for how long.",
    "Supply raises a town's trust in the side that brings it. Hunger and darkness lower it slowly. Shelling or bombing a town lowers the attacker's trust in every town at once.",
    "Townspeople can't be commanded and are no targets for automatic fire. The town's houses can be damaged."],
   "Tests for supply, trust going up and down, the penalty for shelling, equal distances on 5 seeds, and saves. Screenshot.", [TRANSPORT])
GM("GM06", "Win the towns", "S", ["GM04", "GM05"],
   "A side wins when it keeps more than half of the towns fed and lit for 20 minutes.",
   ["A town joins the side it trusts most, once that trust passes a mark, and shows that side's flag. It drifts back when it goes hungry or dark.",
    "Losing the majority runs the clock back at the speed it ran forward, so one late train doesn't undo everything."],
   "Tests: win by supply alone, a stopped train loses a town, the clock runs back; a headless match that ends this way.")
GM("GM07", "Hold the junctions", "M", ["GM04", "U12", "EC22", "M13"],
   "The map has five neutral prizes: a rail junction, a port, a dam, an oil terminal and a radio station. While a side holds most of them, the others' score runs down. At zero they lose.",
   ["Always an odd number, so that somebody holds more. A map without a sea gets a road depot in place of the port.",
    "Engineers capture them. One counts only while the holder's own railway, pipeline or power line links it to a base of theirs, so cutting a line is as good as taking the prize.",
    "Each gives a small gift while it counts: faster trains, sea supplies, clean power, diesel, or a wider view.",
    "The score runs down faster the more a side holds. Aim for about 25 minutes with three of five."],
   "Tests: a captured but unlinked prize doesn't count; a cut link stops it counting in the same step; the score; five prizes placed fairly on 5 seeds. Screenshot.", [TRANSPORT])
GM("GM08", "UN Command's own win: close the ring", "M", ["GM04", "B06", "AB01", "EC01", "B10"],
   "UN Command wins by closing an unbroken wall round the map's richest crystal fields and holding it for 15 minutes: the quarantine it was sent to build.",
   ["Mark the fields to be walled in at the start, for every side to see. Cliffs and water count as part of the ring, and so do closed gates.",
    "Check the ring with a flood fill from the fields whenever a wall, gate or the ground changes, not in every step.",
    "A breach pauses the clock and shows on the map. Crystal that grows against a wall wears it down, so the ring needs upkeep.",
    "Open to a UN side from tier 3."],
   "Tests: closed ring, breach, repair, a ring that uses a cliff, crystal wearing a wall down; time per check on a 512x512 map. Screenshot.", [STORY, U50])
GM("GM09", "Liberation Front's own win: the rising", "L", ["GM04", "GM05", "U17", "U14", "B10"],
   "The Front hides cells in towns, then calls a rising. It wins if half of the cells are still alive 10 minutes later.",
   ["A Saboteur who enters a town sets up a cell. A town that is well fed and lit by another side refuses. Only the Front sees its cells.",
    "Enemy soldiers in the town or a searchlight on it find the cell after a while and remove it. Finding one doesn't show the others.",
    "The Front can call the rising from tier 3, with cells in more than half of the towns, once per match. Every side is told.",
    "During the rising, enemy trains, pipelines and power lines within reach of a town with a cell stand still. They are not destroyed, and go on when the cell is found."],
   "Tests: entering, refusing, finding, what each side is told (also in saves and in online play), lines standing still and going on; a win and a loss.", [STORY, U50])
GM("GM10", "Geneva's own win: the ninety seconds", "L", ["GM04", "EC21", "AB09"],
   "Geneva builds three Crystal Power Towers and joins them with power lines. They come up to full load over 10 minutes in plain sight, and then need 90 seconds at full load without a drop. Then everyone gets their light from Geneva, and Geneva has won.",
   ["The towers (`power-tower`, tier 4) are ordinary power buildings until the player starts the run. For it they stand at least a set distance apart and joined by power lines, and each needs crystal from the stock all the way.",
    "A cut line, a tower that runs out of crystal or one that is lost lets the load fall slowly while it climbs, and starts the 90 seconds again at the end.",
    "All the power stored in a tower turns to heat when it is destroyed: it bursts harder the higher its load, and hurts friend and foe (AB09). Everybody sees the towers, their load and their glow."],
   "Tests: climbing, a cut line while climbing and in the last 90 seconds, crystal running out, the burst at three loads, saves; a win and a loss. Screenshot.", [STORY, TRANSPORT])

J("AB15", "The railway gun travels on your own track", "Unit behaviour", "src/ecs", "M", ["AB12", "EC22"], read=[TRANSPORT, B50],
  goal="UN Command's railway gun (AB12) can be moved along its own railway, so where the player lays track decides what it can shell.",
  do=["The gun is still built as a building. Beside a track of its owner it can be hitched to a train, moves slowly, blocks that track, and can't fire on the way or for a while after it stops.",
      "A cut track strands it. It never leaves the rails."],
  gate="Tests for hitching, moving, setting up, a cut track and saves; GIF.")
J("AB16", "Saboteur taps an enemy pipeline", "Unit behaviour", "src/ecs", "S", ["U17", "EC22"], read=[TRANSPORT, U50],
  goal="A Front Saboteur fits a hidden tap to an enemy pipeline, and part of its diesel flows to the Front.",
  do=["The owner sees that less arrives than was sent, but not where. Soldiers, engineers or a searchlight close by find the tap (U14).",
      "The diesel goes to the Front's nearest base, or fills vehicles that stop at the tap. Nothing is made: what the Front gains the owner loses. One tap per stretch of pipe."],
  gate="Tests: the diesel adds up on both sides, finding and removing a tap, what each side is told; GIF.")
J("EC24", "Geneva's power contracts", "Economy", "src/ecs/economy", "S", ["GM05", "EC21"], read=[TRANSPORT],
  goal="Geneva lights a town for free, then sends it a bill in food and copper, and can switch it off (Markus, 27 Dec 2026: \"Free power for all, until we start to charge them and switching them off\"; storyboard-1950-first-war.md, panels 4.6 and 4.7).",
  do=["A town that Geneva lights with clean power pays nothing at first and likes Geneva more for it. After a free period, set in `rules.json`, the bill starts by itself. The town panel shows how long the light is still free.",
      "The pay follows the power delivered and stops with it. Only clean power counts.",
      "The Geneva player can switch a town off and on again at any time. A town that was switched off stops paying and likes Geneva less, and another side that lights it can win it over.",
      "It works whether or not Win the towns is ticked. Street lights that Geneva puts up (EC45) belong to the same contract."],
  gate="Tests for the free period, pay, switching off and on, the town's opinion, dirty power, a cut line and saves.")
# Markus, 28 Dec 2026: "are street lights something that the geneva faction can offer towns and do we have all of that logic and artwork already set up?"
J("TW25", "Street lamps that light up, go dark and can be broken", "Map", "src/game, src/rendering, src/mapgen", "M", ["GM05", "CV09", "M16", "GV58"],
  read=["docs/gameplay/power-and-transport.md", "docs/gameplay/life-in-towns.md", "public/assets/data/town-rules.json", "src/game/dayNight.js", "src/rendering/NightLookSystem.js"],
  goal="At dusk the lamps of a town come on one after another. Until now the code knows only one soft glow for a whole town, and no lamps.",
  do=["Lamps stand along the streets by the spacing in `town-rules.json` (every 4 tiles on main streets, every 6 on side streets), and never in a doorway or on a crossing.",
      "Three kinds by place and time: oil or gas lamps that a lamplighter walks round to light, few and dim; electric lamps; Geneva's lamps (EC45). A village without power has only oil lamps on its square.",
      "Electric lamps burn from dusk to dawn while the town has power. When it runs short they flicker, then go out street by street, the main street last. This is the `streetLampsLit` of the town rules.",
      "Each lamp lights the ground around it through the one light function of M16, so soldiers and vehicles under it are seen from afar and shadows between lamps are worth using. The town's single glow becomes the sum of its lamps and windows.",
      "Lamps can be shot out, run over (M44) or switched off with the whole town for the blackout (B12): fewer planes find it (C12), and people stumble and complain. The town mends broken ones by day.",
      "Under the lamps: people stay out later, moths, a cat, a policeman on his round, drunks who hug the post (TW06). In dark streets people hurry home and trouble grows.",
      "Lamps are drawn as pooled sprites. The lowest graphics levels (P04) draw every second glow, but never change who is seen."],
  gate="Tests: spacing, dusk and dawn, no power, flicker and order of going out, shot out, blackout, who is seen under a lamp, saves, replays; the same result on every graphics level; under 1 ms per frame with 400 lamps. GIF of a town from dusk to night, and one of the power failing.")
J("EC45", "Geneva offers a town street lights", "Economy", "src/ecs/economy, src/ui, src/ai", "M", ["EC24", "TW25", "SC-V24"],
  read=["docs/gameplay/power-and-transport.md", "docs/expansion-2050/storyboard-1950-first-war.md", "docs/gameplay/units-1950.md"],
  goal="The Geneva player gives a town bright new street lights. The town loves them, and from then on it hangs on Geneva's switch.",
  do=["The offer: with a Sales Representative in the town or the town's panel open, the Geneva player picks `Offer street lights` and sees the price in copper and steel, the power it takes and the trust it brings. A town that trusts Geneva very little, or lives under another side's guard, says no and gives the reason.",
      "Putting them up: a van and two fitters come by road from Geneva's nearest base, dig, set the posts and pull the cable, street by street, main street first, in about 3 minutes. They can be stopped or shot, which costs the shooter trust. The last lamp is a small feast on the square.",
      "What the town gets: brighter light than any other, fewer accidents and thefts, longer opening hours, people out in the evening, and trust in Geneva each night they burn. It shares the free period and the bill of EC24; there is one contract, not two.",
      "What Geneva gets: the pay, a reason for the town to stay, and light that shows enemies who come through at night. What it costs: the town is easy to find from the air (C12), and the lamps draw clean power.",
      "Switching off: the lamps go out street by street and the town falls darker than before, because its old lamps were taken down. Trust falls twice as fast as it rose (TW11). The switch can be used on the lamps alone or on all the town's power.",
      "The others answer: the UN brings a generator and puts plain lamps on Geneva's posts, slowly and for nothing; the Front can cut the cable, or tap it so that the lights stay on without Geneva. Both win the trust that Geneva loses.",
      "Computer players: Geneva offers lights to towns it can feed and protect, sends no bill it couldn't enforce, and switches off a town that turned to an enemy. The others light up a town that Geneva left dark."],
  gate="Tests: offer, refusal and its reason, price, van stopped and shot, one bill only, trust up and down, switching off lamps alone and everything, UN and Front answers, all three computer players, saves and replays. GIF: dark town, fitters at work, lit town, switched off.")
# Markus, 27 Dec 2026, playing: "refineries dont start with their harvestor, mines should do the same"
J("EC31", "Every refinery comes with a harvester, every mine with a truck", "Economy", "src/ecs/economy, src/ecs/building, src/scenes/GameScene.js", "S", ["B04", "EC18"],
  read=["src/ecs/economy/MatchEconomy.js", "src/ecs/economy/MobileMineSystem.js", "src/ecs/building/BaseBuildingSystem.js", "src/scenes/GameScene.js"],
  goal="A new refinery or mine starts working by itself, because the vehicle that serves it comes with it at no extra cost.",
  do=["When a refinery is finished, one crystal harvester (`harvester`) appears at its dock and drives to the nearest crystal by itself. It counts from the moment the building stands complete, not when it is placed.",
      "When a mobile mine has unpacked on a seam, one metal truck (`mine-truck`) appears beside it and starts hauling. The first mine of a match already has its truck: the free one at the start. It gets no second one.",
      "Once per building: not again after repair, power loss, capture, loading a save or map growth. The vehicle belongs to whoever owns the building at that moment.",
      "It comes out on the nearest free ground that its size fits, and waits if there is none. Selling the refinery pays back nothing for the vehicle.",
      "Put which building brings which vehicle in the data, not in the code. Computer players and headless matches follow the same rule."],
  gate="Tests: one vehicle per refinery and mine for all three sides, the first mine's truck, a blocked exit, a refinery lost while it goes up, saves and replays. Played in the real game: build a refinery and unpack a second mine, and see crystal and steel rise without any order; GIF.")
J("EC30", "A little crystal in the fuel tank", "Economy", "src/ecs/supply, public/assets/data", "S", ["FU01", "EC15"], read=["docs/gameplay/fuel-and-supply.md"],
  goal="UN Command and the Front stir a little Cherenkovite into their diesel, so that it burns longer. They don't know why it works.",
  do=["A tier 2 upgrade for these two sides, beside Geneva's own fuel rules: filling a vehicle also takes a little crystal, and it then drives further. The player can switch it off to save crystal, and without crystal vehicles fill up with plain diesel as before.",
      "It stays clearly below what Geneva gets out of its synthetic fuel. Numbers go in `rules.json`; describe it in docs/gameplay/fuel-and-supply.md."],
  gate="Tests: range with and without crystal, switched off, crystal running out, Geneva unchanged, saves.")
J("EC25", "Forward fuel depots", "Economy", "src/ecs/supply", "M", ["FU01", "EC22", "C05"], read=["docs/gameplay/fuel-and-supply.md", TRANSPORT],
  goal="The player stacks fuel near the front, so that tanks don't drive home for it.",
  do=["A cheap depot that can be placed away from a base, needs no power, and fills up from trucks, tankers, trains or a pipeline.",
      "Vehicles that run low use the nearest depot or base by themselves.",
      "A truck burns part of what it carries on a long way, so that trains and pipelines win over distance.",
      "A depot that is hit burns by how full it is, with the fire that oil rigs already use, and is easy to see from the air."],
  gate="Tests for filling, refuelling, the truck's own use, the fire and saves; played in the real game; GIF.")
J("EC26", "Rail bridges and tunnels", "Economy", "src/ecs/economy, src/map", "M", ["EC22", "U12", "C07"], read=[TRANSPORT],
  goal="The few places where track can cross a wide river or a ridge become worth fighting for.",
  do=["Track already jumps gaps of up to 4 tiles. Longer gaps need a rail bridge, and a ridge needs a tunnel with two mouths. Both cost much more and take time.",
      "Engineers of any side can blow up a bridge or a tunnel mouth, and mend it slowly. A bridge can also be shot or bombed; a tunnel can't, only its mouths.",
      "A train on a bridge that falls is lost with its load. A train in a tunnel can't be seen or hit."],
  gate="Tests for placing, blowing up, mending, a train at the wrong moment and saves; GIF.")
J("EC27", "What goes dark first when power runs short", "Economy", "src/ecs/economy, src/ui", "S", ["EC05", "EC21", "B07"], read=[TRANSPORT],
  goal="When a base has too little power, the player's own order decides what is switched off, instead of everything slowing down.",
  do=["Per base, drag five groups into an order: lights, factories, research, radar, guns. The last in the list goes dark first. Without an order it works as today.",
      "Lights (B12) are one of the groups. Buildings come back in the reverse order, and don't flicker when power is just about enough.",
      "The panel says what is dark and why. Changing the order is a command (E03)."],
  gate="Tests for the order, for coming back without flicker, for two bases with different orders and for saves; screenshot.")
J("M15", "Weather with a forecast", "Map", "src/map, src/game", "M", ["M20", "LM01", "U13", "FU01", "EC01", "FW01"],
  goal="Weather changes the war for everybody alike, and is announced a few minutes ahead, so it is a chance to plan and not bad luck.",
  do=["Sandstorm (desert): aircraft stay grounded or turn back, and everyone sees less far, which suits raiders. Snow (winter): wheels slow down and burn more, tracks a little, trains not at all. Rain: the ground gets wet and muddy, which slows wheels (M20 has the rules, call it), and crystal grows faster, as in the story. Overcast: nothing by day, but no moon at night (M16). Dry storm: lightning can start fires (M32). Rain puts fires out and washes gas away (C18). The wind is M31; a sandstorm makes it strong.",
      "The whole match's weather follows from the map's seed. A forecast on the screen shows what comes in the next minutes. At setup: on or off.",
      "Each effect is one number that movement, sight, fuel and growth ask for. Don't write weather into each of those systems."],
  gate="Tests per kind of weather, for the same seed giving the same weather, the forecast being right, and saves; screenshot.")
J("U19", "Stolen train timetables", "Unit behaviour", "src/ecs", "S", ["U12", "EC22", "B08", "FW01"], read=[TRANSPORT],
  goal="Capturing a rival's station or radio post shows their trains on the map for a few minutes, which tells the player where to lay an ambush.",
  do=["For 5 minutes the map shows that rival's railways and trains, with load and direction, also through the fog. Nothing else of theirs shows.",
      "The rival is told that the timetable is lost. The same building can't be used for it again for 15 minutes."],
  gate="Tests for what is shown and for how long, for what stays hidden, and for saves.")

# Markus, 27 Dec 2026: "I like the idea about the cells in population centres. Can we also have other benefits to befriending
# civilian towns like being provided free soldiers in exchange for protecting them?"
GM("GM11", "Towns you protect send free soldiers", "M", ["GM05", "U15", "EM05"],
   "A town that a side feeds and guards sends it squads of local volunteers for nothing, for as long as the protection lasts.",
   ["A town counts as protected when it trusts that side most, is fed and lit, and at least three armed units or one defence of that side stand in it. The panel says which of these is missing.",
    "Every 4 minutes a protected town sends a squad of three volunteers, as long as it has young people to send: a village runs short after two squads, a big town after many, and it takes longer the more of them have fallen. They gather at the town, and the player commands them like any soldier.",
    "Volunteers are weaker than trained soldiers. Near home they are steadier (more loyalty, EM05) and see better in the dark; far from home they panic sooner. They earn ranks like everyone else.",
    "It is a deal: enemies that reach the houses cost trust, and a town that loses many volunteers waits longer before it sends more. If the guards leave, the volunteers stay but no new ones come.",
    "A protected town is harder for a hidden cell to enter (GM09). All this works whether or not Win the towns is ticked. Until they have a drawing of their own, volunteers are the side's rifle soldiers with an armband."],
   "Tests: each part of protection missing in turn, the pace, a village that runs short, trust after a raid, loyalty near and far from home, saves; a headless match where a computer player earns a squad. Screenshot.")

# Four more gifts of friendly towns, shown to Markus on the page; he answered "Perfect" (27 Dec 2026). A town is friendly to the
# side it trusts most, once that trust passes the mark of GM06. All of them work whether or not Win the towns is ticked.
GM("GM12", "Friendly towns: lookouts", "S", ["GM05", "FW04"],
   "Townspeople tell the side they trust when an enemy column passes, by day or night.",
   ["Three or more enemy units within reach of the town put a marker on that side's map, with their direction and a sound. It doesn't show how many or which units, and lifts no fog.",
    "One report per column, then quiet for a minute. Hidden units and single soldiers aren't noticed."],
   "Tests: a column, a lone raider and a hidden unit; what each side is told, also in saves.")
GM("GM13", "Friendly towns: beds and a doctor", "S", ["GM05", "U20"],
   "Tired troops rest twice as fast in a friendly town, and wounded soldiers recover there.",
   ["Soldiers without an order inside the town heal slowly, up to six at a time. Vehicles are not repaired.",
    "A town that is hungry or dark still gives beds but no doctor. Troops that rest there count as its guards (GM11), but tired ones notice less."],
   "Tests for resting, healing, the limit, a hungry town and saves.")
GM("GM14", "Friendly towns: local guides", "M", ["GM05", "U03", "FW01"],
   "A guide from a friendly town leads soldiers along a mountain path that is on nobody's map.",
   ["The generator gives towns near a ridge one footpath across it, one tile wide, for soldiers only. It must never be the only way to anywhere, and be equally useful to every start.",
    "Only the side with the guide sees the path and can send soldiers along it. Others see it once they watch somebody use it. When trust is lost, soldiers already on the path get to the end.",
    "Pathfinding asks who is walking, so keep one shared grid and an extra list of paths per side."],
   "Tests: soldiers yes, vehicles no; another side can't use it; trust lost halfway; path times on a 512x512 map unchanged; the same number of paths per start on 5 seeds. Screenshot.")
GM("GM15", "Friendly towns: repair gangs", "S", ["GM05", "EC22"],
   "Villagers mend cut rails, pipes and power lines near a friendly town by themselves.",
   ["They mend one break at a time within reach of the town, slower than an engineer, and take the materials from the owner's nearest base.",
    "They stay at home while enemies are near or shots fall, and mend only the lines of the side they trust."],
   "Tests for a cut rail, pipe and power line, for enemies near, for missing materials and for saves.")

# ---- Life in towns (Markus, 27 Dec 2026: "working out logic of how towns should be layed out and what people, cars and other things need
# to be in a town as ratios", then weddings, a fire brigade, hiding around corners, cheering, mowing the lawn, drunks at night, car accidents)
TOWN = "docs/gameplay/life-in-towns.md"
PEOPLE = "docs/gameplay/characters-and-civilians.md"
J("TW01", "Work out how towns are laid out, and how many people, cars and other things belong in one", "Map", "docs/gameplay, public/assets/data", "M", ["DS-OK"], read=[TOWN, "docs/gameplay/civilian-buildings.md"],
  goal="One table of rules and ratios that every town follows, so that a village, a town and a city each look right, and nobody guesses numbers in code. CV09 and CV18 build towns from it.",
  do=["Study real places of the 1950s for each climate: a desert port, an Alpine village, a small European town and a city centre. Use maps, street plans and statistics with their sources: people per household, cars per 1,000 people, shops, churches, schools and fire stations per head.",
      "Rules of place: what stands on the square, on the main street, at the edge and downwind; what must be near what (the church by the square, the school near homes, a fire station on a main road, dirty work near the railway) and what must not. How streets grow in an old town and in a planned one, how wide they are, where cars park, and where gardens, lamps, benches and trees go.",
      "Ratios for the four sizes, by climate and by era (1950s and 2050), starting from the draft in the page: buildings by kind, people, how many are outside by hour and weather, cars, bicycles, carts, buses, pets and animals. Say how the ratio changes when a town is hungry, dark, shot at or abandoned.",
      "Scale it to the game: a town of 12 buildings can't have 500 people in view. Give the number of the story (residents) and the number to draw, with a limit for the frame rate.",
      "Write the result in the page and as `town-rules.json`, with a small checker that says for a given town what is missing or too much. Draw three example plans as pictures."],
  gate="The page with sources and three plans; tests that the data adds up for each size and that the checker finds a town without homes or with four churches.")
J("TW02", "Townspeople with a day of their own", "Map", "src/game, src/rendering", "L", ["TW01", "CV09", "M16", "TW07"], read=[TOWN, "docs/gameplay/farms-and-herds.md"],
  goal="A town looks lived in: people get up, work, shop, do chores and go home, and it depends on the hour and the weather.",
  do=["Each town has a number of residents. Those outside walk between real places: home, work, shop, school, square, church or mosque. In the morning bakers and milk carts, by day shops, school and market, in the evening the inn, at night nearly nobody.",
      "Chores (Markus: \"mowing the lawn on sunny days\"): on sunny days people mow the lawn, hang out washing, wash the car, paint a fence and water plants. In rain they put up umbrellas or stay in, in snow they clear the path and children build a snowman. Until the weather is in (M15) every day is sunny.",
      "They are no units: nobody selects or commands them, they block no one and automatic fire ignores them. They step aside for vehicles. Where they are follows from the match seed and step, so all players see the same. Only towns in view are worked out in full; for the others the town keeps its numbers.",
      "Fire that hits a street costs the town residents, and trust in the side that fired (GM05). Fallen people are carried away; no blood. A town with few residents looks empty, and fills up again slowly when it is safe and fed.",
      "One setting for how many people are shown, tied to the graphics levels (P04), which never changes the match."],
  gate="Tests: hours and weather, numbers against TW01, same seed giving the same people, no effect of the graphics level on the match, trust and residents after shelling, saves and replays; 60 FPS with 7 towns and one city. GIFs of one street in the morning, at noon with a mower, in rain and at night.")
J("TW03", "People run for cover, hide around corners, and cheer when they are saved", "Map", "src/game, src/rendering", "M", ["TW02", "GM05", "EM05"], read=[TOWN, "docs/gameplay/unit-emotions.md"],
  goal="Townspeople react to the war around them, so that a player feels what happens to a town.",
  do=["Danger near: they drop what they carry and run to the nearest door, or behind a corner or wall that covers them from where the shots come. Some look round the corner and pull back. Parents take children along. Windows go dark and shutters close.",
      "Tanks that only pass: people stop and stare, children run along, and in a town that distrusts that side they turn away and close the door.",
      "Danger over for 20 seconds: a few come out first and look, then the rest. If troops of a side drove the attackers off, the town cheers: people wave, throw hats and flowers, hang out that side's flag, ring the bells and bring bread to the soldiers.",
      "It counts: cheered soldiers feel pride and are steadier for a few minutes (EM05), and the town trusts that side more. A town that was shot up by its rescuers doesn't cheer.",
      "Gas and fires (C19, C20) use the same running away, across the wind or away from the flames."],
  gate="Tests: the hiding place really covers from the shooter, coming out again, cheering only for the side that helped and only once per attack, pride and trust, saves and replays. GIF of a raid: running, hiding, peeking round a corner, and cheering.")
J("TW04", "Fire brigade that drives out to fires and keeps away from fighting", "Map", "src/game, src/ecs", "M", ["C20", "CV13", "TW07", "GM05"], read=[TOWN, "docs/gameplay/flares-gas-smog-and-fire.md"],
  goal="A town looks after its own fires, and a player who protects its fire engines saves buildings.",
  do=["A big town has one fire station with two engines, a city two stations. A village has a hand pump that people push. When something burns within reach, an engine drives there by road with its bell ringing, and the crew runs out hoses and puts it out: buildings, vehicles, grass and the edge of a bush fire. The worst fire that threatens homes comes first. It refills at a hydrant, a river or the station.",
      "They stay away from fighting (Markus): engines wait three streets away while shots fall within about 10 tiles of the fire, turn back when shot at, and go on once it has been quiet for 15 seconds. They never drive through gas.",
      "They are neutral and nobody commands them. Automatic fire ignores them; whoever destroys an engine on purpose loses trust in every town. Vehicles give way to the bell.",
      "They also help a base within reach, if the town trusts that side most. A lost engine is replaced after about 5 minutes, if the town is fed."],
  gate="Tests: finding the worst fire, driving, putting out, refilling, waiting during a fight and going on after it, turning back under fire, helping a trusted base, trust when shot, saves and replays. GIF of an engine that waits for a fight to end and then saves a house.")
J("TW05", "Cars, buses and carts in towns, and accidents", "Map", "src/game, src/rendering", "M", ["TW02", "TW07", "M30"], read=[TOWN],
  goal="Streets have traffic that fits the place and the hour, and now and then two cars run into each other.",
  do=["Cars park at homes and shops, and some drive: to work in the morning, to the shops by day, home in the evening. Buses stop at stops, delivery vans at shops, tractors and carts in villages, bicycles everywhere. Numbers come from TW01.",
      "They keep to the right side of the road, give way at crossings, stop for people, and pull over for military vehicles, so that they never block an army. Tanks can drive over parked cars, which costs a little trust.",
      "Accidents: now and then, at most one per town in about 10 minutes, and more often at night, in rain, on ice and with a drunk in the road (TW06). Tyres squeal, two cars stand crooked with steam and a broken lamp, drivers get out and argue with their hands, a small crowd looks on, and a tow truck clears the road after a minute. Rarely one catches fire, which calls the fire brigade (TW04). Nobody dies in it.",
      "Traffic only slows near an accident. Military vehicles push past. A player's own vehicles never have such accidents by chance.",
      "When shots fall, drivers stop and run, or turn round and leave town."],
  gate="Tests: rules of the road, giving way to an army, numbers by hour, frequency of accidents by weather and night, clearing up, no accident of player vehicles, same seed giving the same traffic, saves; 60 FPS over a city. GIF of an accident from the squeal to the tow truck.")
J("TW06", "Weddings, drunks at night and other small events", "Map", "src/game, src/rendering", "S", ["TW02", "TW07"], read=[TOWN],
  goal="Small stories that happen by themselves, make a town feel alive, and sometimes matter for the match.",
  do=["Weddings (Markus: \"possible weddings at churches sometimes\"): sometimes, by day in a safe town, at a church, mosque, temple or town hall, as fits the place. Guests gather, bells or drums, the couple comes out under thrown rice or petals, a decorated car or cart drives off with cans behind it, and there is dancing on the square. A town that holds one while a side protects it trusts that side a little more; shelling it costs twice the usual trust. Danger stops it, and it goes on later.",
      "Drunks (Markus: \"stumbling around and being a neuscence\"): at night, after the inn closes, one to three stagger home, sing, sit down on the kerb, hug a lamp post, knock over dustbins and make dogs bark. A nuisance for the player too: they hold up a truck for a few seconds, set off a trip flare (AB17), and guards who aren't veterans turn to look (U20).",
      "Build the event engine so that TW08 to TW10 only add data to it.",
      "One event at a time per town, none during fighting or hunger, and about one every 5 to 10 minutes. New ones are data: place, hour, weather, people, props and what it changes. At setup: town events on or off."],
  gate="Tests: when each may and may not happen, stopping and going on, trust, trip flare, how often, off switch, same seed giving the same events, saves. GIFs of a wedding and of a drunk who stops a truck.")
# Markus, 27 Dec 2026: "Think of many more events that might occur in a town and add those to the plan"
J("TW08", "Everyday events and feast days in towns", "Map", "public/assets/data, src/rendering", "M", ["TW06", "GV23"], read=[TOWN],
  goal="Enough small events that a player rarely sees the same one twice in a match. They are only there to be looked at.",
  do=["Add the events of the lists Every day and Feast days in the page as data for the engine of TW06: place, size of town, hour, weather, season, climate, people, props, how long and how often. No event has code of its own unless the engine can't do it.",
      "Feast days of several faiths and of none, as fits the place, shown with respect: lanterns, food, music and processions, no real sacred texts or images.",
      "No event repeats in one town before at least five others were seen there."],
  gate="Every event can be started by name in a debug page and is shown there as a GIF; tests for conditions, repeats and saves; 60 FPS with an event in 7 towns.")
J("TW09", "Town troubles that a player can help with", "Map", "src/game, public/assets/data", "M", ["TW06", "TW04", "GM05", "GV23"], read=[TOWN],
  goal="A town sometimes needs help, and a player who sends a doctor, a truck or a few soldiers earns its trust.",
  do=["Add the events of the list Troubles in the page. Each has a small mark over the town, one sentence that says what would help, a time limit and a reward in trust. Helping needs units the player already has.",
      "Ignoring one costs nothing or little, so that towns never become a duty. At most one at a time per player, about one in 10 minutes, and none while that player's base is under attack. The same number for all players.",
      "Any side may help, and the first one there gets the thanks. Computer players help when a fitting unit is near."],
  gate="Tests: each trouble solved, ignored and solved by a rival; the limits; equal chances on 5 seeds; computer players; saves. Screenshot of one mark and its sentence.")
J("TW10", "Events that the war brings to towns", "Map", "src/game, public/assets/data", "M", ["TW03", "TW06", "TW09", "CM10", "GV23"], read=[TOWN, STORY],
  goal="The longer the war goes on, the more it shows in the towns, and it follows from what the players really did.",
  do=["Add the events of the list The war in the page. Each has a cause in the match: hunger brings queues and a black market, a lost town sends families to the next one, a shelled street brings a protest.",
      "Refugees use the evacuee rules of CM10. A town that takes them in needs more food, and later sends more volunteers (GM11).",
      "Nothing cruel is shown: no executions, no harm to children, no looting of the dead."],
  gate="Tests: each cause and its event, no event without its cause, refugees arriving, saves; one headless match of two hours with a list of what happened and why.")
# Markus, 27 Dec 2026: "can you add buildings and soldiers who do civilian liason, or civilian propoganda, or civilian advertising"
J("TW11", "Winning over towns: liaison, propaganda and advertising", "Map", "src/game, src/ui", "M", ["GM05", "EC24", "TW03", "SA-V23", "SA-W25", "SB-V23", "SB-W24", "SC-V24", "SC-W23", "GV22"], read=[TOWN, "docs/gameplay/units-1950.md", STORY],
  goal="Each side has its own building and its own unarmed soldier for talking to townspeople. It is a second way to a town's trust, beside feeding, lighting and guarding it.",
  do=["UN, liaison: a Liaison Officer in a town finds out what it lacks and shows it to the player, calms people after shelling, and turns deliveries into more trust. Slow, but it lasts. The Civil Affairs Office trains them and sends a small relief parcel now and then.",
      "Front, propaganda: a Street Speaker gathers a crowd, puts up posters and makes a town doubt the side it trusts most. Fast, and it wears off. The Hidden Print Shop trains them, prints leaflets for planes to drop, and speeds up the hiding of cells (GM09).",
      "Geneva, advertising: a Sales Representative shows electric light, a cooker and a radio on the square. The town then wants Geneva's power, and its free period (EC24) is longer. Trust climbs quickly while the lights are on and falls twice as fast when they go out. The Exhibition Pavilion trains them and draws visitors from towns nearby.",
      "Deeds beat words: words alone never lift trust above half, and a side that shells a town loses what words won there. If two sides talk in the same town, people listen to the one whose deeds fit better, and boo the other.",
      "They are unarmed soldiers whom the player commands, and enemies may shoot at them. In a town that hates their side they are pelted with vegetables and leave. One of a side counts per town.",
      "The town panel shows who talks there, what trust they add and why. Posters on the walls show it on the map without a panel."],
  gate="Tests: each side's way, the limit, wearing off, lights out, shelling, two sides in one town, leaflets, cells, saves and replays; 5 headless matches in which no side wins the towns by words alone. Screenshots of all three at work.")
# Markus, 27 Dec 2026: "can we have birds fly out of trees when soldiers walk through them"
J("M34", "Birds fly out of trees when somebody walks through", "Map", "src/game, src/rendering", "S", ["FW04", "GV24"], read=["docs/gameplay/farms-and-herds.md"],
  goal="Woods feel alive, and birds can give away an army that moves through them.",
  do=["Some trees and bushes have birds in them: 3 to 12 small dark birds, crows in winter, and now and then one big one. When a soldier or vehicle comes within 2 tiles, or a shot or blast goes off within 8, they burst out, circle for a few seconds and settle in trees further away. That wood is then empty for about 90 seconds.",
      "Birds rise above the trees, so that they are seen from 6 tiles further than the troops below. They show that something moves, not what or whose. Computer players notice it by the same rule, and guards who see it look that way (U20).",
      "Hidden soldiers who creep or stand still don't disturb them. At night most birds sleep, and only shots wake them. Burnt trees have none until they are green again (M24).",
      "Which trees have birds follows from the match seed, so that all players see the same. No sound or flock may tell a player more than the picture does. Only the number of birds in a flock depends on the graphics level."],
  gate="Tests: soldiers, vehicles, shots, creeping, night, the rest of 90 seconds, sight and fog for both sides, guards, same seed giving the same birds, saves and replays; 60 FPS with 20 flocks in the air. GIF of a squad walking into a wood.")
# Markus, 27 Dec 2026: "please add dangerous animals as well, whatever is appropriate for each region... wolves, aligators, crocodiles,
# panthas, bears, polar bears, and anything else you can think of"
BEASTS = "docs/gameplay/dangerous-animals.md"
J("M35", "Dangerous animals: how they hunt, attack and flee", "Map", "src/game, src/ecs/combat", "M", ["EC14", "M16", "EM05", "GV25"], read=[BEASTS, "docs/gameplay/farms-and-herds.md", "src/game/livestock.js"],
  goal="Wild country is dangerous for a lone soldier, and hardly at all for an army.",
  do=["Build them on the creatures of `livestock.js`, with the five ways of living from the page: pack, ambusher, guard of its ground, charger and small biter. Everything else is data per kind: health, bite, speed, sight, hours, food, how many, where.",
      "They are animals, not monsters. They live from the wild herds and a farm's animals, mostly at night and at dusk. They go for soldiers only when hungry, surprised or with young, and then for one or two on their own. Four soldiers together, engines, fire, flares and shots drive them off for a while.",
      "Vehicles are safe, except that a charger can damage a car or truck. Nobody dies at once: a soldier who is attacked has time to fight back, and friends nearby help by themselves. A bitten one can be healed (U20, UN Doctor).",
      "Soldiers under attack defend themselves, but don't leave their post to hunt. Hunt (H) works on them too and brings some food. Fear and relief follow EM05, and guards hear them coming.",
      "They belong to nobody, take no side and attack all players alike. Computer players keep single soldiers away from dens and guard their farms.",
      "None near a start in the first five minutes. At setup: dangerous animals normal, few or off. Few enough that no match is decided by them."],
  gate="Tests: each of the five ways, one soldier and a squad, night, hunger, engines and fire, farm raids, healing, the setup choice, computer players, equal danger for all starts on 5 seeds, saves and replays; 60 FPS. GIFs: wolves that circle a camp and flee from a flare, and a crocodile at a ford.")
J("M36", "The right dangerous animals for each region", "Map", "src/mapgen, public/assets/data", "S", ["M35", "TW09"], read=[BEASTS],
  goal="Every region has its own animals, in places where they would really live.",
  do=["Write the table of the page as data, and check each kind against its real range and numbers in the 1950s. Dens, rivers, pack ice, reeds, cliffs and old ruins decide where they are, and the seed decides which. A map gets three to five kinds, not all of them.",
      "Signs warn a player who looks: tracks in snow and mud (M23), bones by a den, birds that circle, a howl at night. A crossing with crocodiles shows ripples and eyes, and the pointer over it says so.",
      "Towns there know them: fences, a warning sign, and the trouble 'Wolves near the village' of TW09 with the animal that fits.",
      "Later, for 2050: the same animals, fewer, and further from the crystal, which never changes them."],
  gate="Tests: each region gets only its own kinds, places fit, equal distances from the starts; a picture of one map per region with all dens marked.")
J("M37", "A wetland and jungle region", "Map", "src/mapgen, src/map, public/assets/data", "M", ["M20", "GV26"], read=[BEASTS],
  goal="A fourth region beside temperate, desert and winter: slow brown rivers, reeds, mangroves and thick woods. Alligators, black panthers and hippos have no home without it.",
  do=["Ground: swamp that slows wheels most and tracks less, and lets soldiers wade; islands of firm ground for bases; rivers with fords; thick jungle that hides soldiers and that tanks push through slowly. Enough firm ground and roads between the starts for a 3x builder.",
      "It rains more, mist lies over the water in the morning, and fires hardly spread (M32). Boats of the smallest kind reach far inland.",
      "It joins the climates of the map generator, the map setup, the editor and the towns: until houses of its own exist it uses the Coastal Stone kit."],
  gate="Tests: builder route between all starts on 5 seeds, wading, sinking wheels, boats, climate chosen in setup and editor; screenshots by day and in mist; a headless match on it.")
# Markus, 27 Dec 2026: "do we have pets, do we have chickens?"
J("TW12", "Pets, stray animals and village chickens", "Map", "src/game, src/rendering", "S", ["TW02", "GV21"], read=[TOWN, "docs/gameplay/farms-and-herds.md"],
  goal="Animals live in towns too, not only on farms.",
  do=["Dogs on a lead and strays that follow soldiers, sleep in the shade and bark at strangers. Cats on walls and roofs. Pigeons that fly up from the square when a tank or a shot comes. Birds in cages by windows. In villages chickens, ducks, a goat and a donkey between the houses.",
      "They are creatures that walk, as on the farms, but belong to the town: they breed little, nobody hunts them by accident, and automatic fire ignores them. Chickens scatter in front of vehicles with loud clucking and always get away.",
      "They notice things before people do: dogs that bark at night warn the town, and soldiers on guard there wake up (U20). Birds that fly up show that somebody is coming.",
      "When people flee, dogs run along and cats hide. A stray that a squad feeds may stay with it and lifts its mood a little (EM05). Numbers come from TW01."],
  gate="Tests: hours, scattering, barking and guards, fleeing, a stray that joins a squad, no effect on the frame rate or on farms, saves. GIF of a truck driving through chickens.")
J("TW13", "Standard civilian archetypes and deterministic visual and behavioural variations", "Map",
  "src/game, src/rendering, public/assets/data", "M", ["TW01", "TW02", "GV30"],
  read=[PEOPLE, TOWN, "public/assets/data/town-rules.json"],
  goal="Give every townsperson a persistent identity and slight unique variations from 24 standard archetypes across all 4 climates and both eras, without mirroring shadows or bloating saves.",
  do=["Add `public/assets/data/civilian-archetypes.json` and schema defining all 24 standard archetypes across 4 regions (`desert`, `temperate`, `winter`/`alpine`, `wetland`/`jungle` `M37`) and `classic`/`2050` eras, mapped onto `town-rules.json` building categories and street zones.",
      "Build a pure deterministic per-resident identity and variation generator seeded by `(matchSeed, townId, residentIndex)` evaluated outside lockstep command packets: persistent name, archetype, body build (`3`), headwear/prop slot (`2–4`), grounded non-military 2-channel cloth dye harmony, `0.93x–1.06x` scale, `±12%` walk speed and animation phase offset, 1 of 6 idle micro-gestures, temperament (`warm`, `practical`, `wry`, `anxious`, `gruff`) and `voicePrint` seed.",
      "Wire runtime 2-channel garment-tint compositing onto civilian sprites (`GV30`) inside `maxDrawnPeopleGlobal: 120` (zero horizontal mirroring per `M12`, zero faction team-colour flash)."],
  gate="Deterministic tests verify repeatability across save/reload/replay, valid schema across all 24 archetypes and 4 climates, non-military cloth dyes and 60 FPS with 120 drawn residents; screenshot of a mixed market square showing varied builds, props and tints.")
# Markus, 27 Dec 2026: "oil/diesal pipelines should burn when broken."
J("C23", "Broken oil and diesel pipelines burn", "Combat", "src/ecs/combat, src/ecs/economy, src/rendering", "S", ["C20", "EC22", "GV20"], read=["docs/gameplay/flares-gas-smog-and-fire.md", "docs/gameplay/power-and-transport.md", "src/ecs/economy/NetworkLines.js"],
  goal="Cutting a pipeline is more than a gap in a line: burning fuel shoots out of it until somebody shuts it off.",
  do=["When a stretch with diesel in it is broken, it catches fire at both open ends: a jet of flame, thick black smoke and a burning puddle that grows to 3 tiles and flows downhill. It hurts whoever stands in it and sets light to grass, trees, buildings and vehicles by the rules of C20 and M32.",
      "It burns on the diesel in the pipe and takes more from the base that feeds it. The line shuts itself after 20 seconds, or at once when the player stops it (the control of EC22), and then burns out. A line that is empty or stopped before only breaks.",
      "Nobody can repair a stretch that burns: a Foam Tender, the fire brigade (TW04), engineers with sand or rain put it out first. Then ordering the line again mends it, as now.",
      "Undersea pipes leave a slick of oil that floats with the wind, burns once something lights it, and hurts ships and landing craft. Buried pipes of the Front burn only when dug up or bombed.",
      "A Saboteur's hidden tap (AB16) doesn't burn. Computer players stop a line that burns and send help."],
  gate="Tests: full, empty and stopped lines, both ends, how much diesel is lost, spreading, putting out before repair, undersea slick, buried pipes, saves and replays; 60 FPS with 10 burning breaks. GIF of a shelled pipeline from the first flame to the repair.")

# ---- Twenty more ideas (Markus, 27 Dec 2026, asked for "10 that are inspired by what has been written here and 10 that are absolute gaps";
# of the list he wrote "Radio broadcasts instead of music -> playing in towns so you can hear when you are looking at the town. All of the others are great")
WAR = "docs/gameplay/war-and-life.md"
J("WL01", "War dogs", "Unit behaviour", "src/ecs, src/game", "S", ["TW12", "U20", "AB05", "GV27"], read=[WAR],
  goal="A stray that a squad looks after becomes its best guard.",
  do=["A stray that a squad feeds for a few minutes joins it (TW12). With experience it learns to find mines within 3 tiles, hidden soldiers within 5 and gas before it arrives. It barks and points; the player sees a mark there.",
      "It keeps guards awake at night (U20) and lifts the squad's mood. It never fights and is no target of its own. If its squad is lost it goes back to the nearest town.",
      "One dog per squad. How many there are depends on how many strays the squads feed."],
  gate="Tests: joining, learning, each kind of find, lost squad, the limit, saves. GIF of a dog that stops a squad before a mine.")
J("WL02", "Hide your own tracks", "Unit behaviour", "src/ecs, src/map", "S", ["M23", "M26", "U26"], read=[WAR],
  goal="Who leaves tracks can be followed, and who is careful can not.",
  do=["An order Cover tracks for soldiers: they walk at half speed and the last one drags a branch, so that their tracks fade in seconds. Walking in shallow water leaves none.",
      "Vehicles can't do it, but soldiers behind them can sweep a stretch. In fresh snow a faint line stays that only veterans notice (U26).",
      "False tracks: a vehicle that drives out and back leads a follower astray. This needs no code, only that followers trust what they see."],
  gate="Tests: speed, fading, water, snow and veterans, key and button, saves. GIF of a squad sweeping its trail.")
J("WL03", "Stampedes", "Map", "src/game", "S", ["EC14", "M34"], read=[WAR, "docs/gameplay/farms-and-herds.md"],
  goal="A frightened herd is a force of nature that a clever player can aim.",
  do=["Shots, blasts or engines behind a herd of five or more make it run the other way for about 10 seconds, as one. It knocks soldiers down, breaks wire and tents, sets off mines and trip flares, and stops trucks. Tanks and walls stop it.",
      "Big animals do more: cattle more than sheep, elephants even break light buildings. It costs animals, and driving a town's herd costs its trust.",
      "No order for it. Players find out by themselves, and one loading tip gives a hint."],
  gate="Tests: direction, what each kind does, mines, walls, trust, saves and replays; 60 FPS with 40 animals. GIF of a herd that clears a minefield.")
J("WL04", "The man-eater: one famous animal with a name", "Map", "src/game, public/assets/data", "S", ["M35", "M36", "TW09"], read=[WAR, "docs/gameplay/dangerous-animals.md"],
  goal="A story that players tell each other afterwards.",
  do=["In about one match of three, one very old and big animal of the region lives near a town: scarred, clever, and hard to find. Towns talk about it, and people avoid its river or wood.",
      "It has a name made from lists of the place, better sight and more health, and avoids groups. Whoever kills it or drives it far away gets trust in all towns nearby, food and a trophy over the headquarters' door.",
      "It never comes near a base by itself, and the setting of M35 turns it off too."],
  gate="Tests: how often, names, avoiding groups, reward for the right side, trophy, off, saves. Screenshot of the trophy.")
J("WL05", "Plant trees and hedges", "Base building", "src/ecs/building, src/map", "S", ["M24", "M31", "M32", "C18", "GV27"], read=[WAR],
  goal="A slow and cheap way to shape the ground: rows of trees that protect a base, and that can burn.",
  do=["A row of young trees in the build menu, laid like a wall, for a little food and no steel. They grow up in about 10 minutes, faster with rain.",
      "Grown ones hide what stands behind them, slow gas and drifting sand and snow, muffle engines (FW05) and give soldiers cover. Vehicles crush young ones and push slowly through grown ones.",
      "They burn like any wood. They stay when the player who planted them is gone."],
  gate="Tests: growing, sight, gas, sand and snow, crushing, burning, computer players' ways, saves. GIF of a row from saplings to a hedge.")
J("WL06", "Soldiers fight fires: hoses in a base, bucket chains elsewhere", "Unit behaviour", "src/ecs", "S", ["C20", "TW04", "GV27"], read=[WAR],
  goal="Soldiers put out fires themselves (Markus: \"soldiers cleaning up rubble and putting out fires (fire hoses if in a base)\").",
  do=["In a base: soldiers without an order within 15 tiles of a burning building, vehicle or pipe run to the nearest hose point, roll out a hose in pairs and spray until it is out. Headquarters, barracks, factory, refinery and power plant have a hose point each, which reaches 12 tiles. It needs the base's power for full pressure; in the dark it reaches half as far.",
      "They go by themselves unless an enemy is near, and a right click on a fire sends them at once. Burning fuel needs sand or foam: water spreads it, so they cover it with sand from a box beside the hose point.",
      "Elsewhere, by hand: four or more soldiers without an order, or told to by a right click on a burning building of their side, form a chain from water, a well or a hydrant within 15 tiles. More soldiers and a shorter way put out more. Townspeople join in towns.",
      "It works on small and middle fires. Against a big one it only slows it. They drop the buckets when shot at."],
  gate="Tests: hose reach, power, pairs, fuel fires, going by themselves and by order, enemies near, number of soldiers, distance, size of fire, townspeople, saves. GIFs of two hoses on a burning refinery, and of a chain at a river.")
J("WL07", "Turned road signs", "Unit behaviour", "src/ecs, src/map", "S", ["M16", "FU01", "GV27"], read=[WAR],
  goal="A trick that costs nothing and can send a convoy into an ambush.",
  do=["Signposts stand at road crossings. A single soldier or scout can turn one in 5 seconds, easier unseen at night.",
      "Supply trucks and other vehicles that drive by themselves, of every other side, take the wrong road there once, for up to 40 tiles, then notice and turn back. Units with a direct order from the player are never misled.",
      "The owner sees a truck with a question mark. Whoever passes with soldiers puts the sign right. Civil traffic is misled too."],
  gate="Tests: who is misled and who isn't, noticing, putting right, no loop without end, saves, replays and online play. GIF of a truck at a turned sign.")
J("WL08", "Retired heroes in towns", "Unit behaviour", "src/ecs, src/game", "S", ["U15", "GM05", "GM11", "WL12"], read=[WAR],
  goal="A veteran can be worth more to a side in a town than at the front.",
  do=["A soldier of the highest rank can be told to settle in a town that trusts his side. He leaves the army, gets a house with a small flag, and trust there falls half as fast.",
      "Volunteers of that town start with one rank (GM11), and lookouts see further (GM12). One per town. If the town is lost he slips away and can be taken back into the army once.",
      "In a campaign he is still there in the next mission (CM01)."],
  gate="Tests: rank, trust, volunteers, one per town, losing the town, campaign, saves. Screenshot of the house.")
J("WL09", "Messenger pigeons", "Unit behaviour", "src/ecs, src/game", "S", ["TW12", "WL13", "GV27"], read=[WAR],
  goal="A message that nobody can overhear, but that can be lost.",
  do=["A squad can carry one basket with two pigeons from the headquarters. A squad that keeps radio silence (WL13), or whose radio is jammed, sends one when it meets the enemy or needs help. It flies home at the speed of a slow plane.",
      "Until it arrives the player gets no report from that squad. A marksman, a hawk or a storm can stop it, so the second one follows after a minute.",
      "Its message is short: where, what and how many."],
  gate="Tests: flight, loss, second pigeon, what the player knows before and after, saves and replays. GIF.")
J("WL10", "Radio broadcasts that you hear when you look at a town", "Audio", "src/audio, src/game", "M", ["AU14", "TW10", "M15", "GM07", "VO01"], read=[WAR, "docs/design-system/audio-language.md"],
  goal="When the view is over a town you hear its radios: news of this very match, the weather and a bit of the time (Markus chose broadcasts in place of music).",
  do=["Sound comes from cafes, open windows and the loudspeaker on the square, thin and crackling. It fades in when a town comes into view, is loudest at close zoom, and stops when the town is dark, in a fight or abandoned. The soundtrack goes a little quieter meanwhile.",
      "What is said follows the match and only tells what everybody may know: a lost town, a big battle, the weather to come (M15), bread prices, a missing cat, football, a radio play, a time signal. Nothing a player could use to spy.",
      "Each side colours it: a town that trusts the UN hears its careful announcements, the Front's hidden station talks fast and moves its place on the dial, Geneva pays for programmes with advertising between (TW11). The side that holds the radio station of GM07 is heard in towns that trust nobody.",
      "Write at least 120 short items per side and 60 neutral ones, with gaps for names and places, all from the language files. VO02 and VO06 write and voice them; until then a murmuring radio voice without words and the caption do. A caption shows the text; a setting turns broadcasts off.",
      "Opinions too (Markus: \"you should be able to hear sentiment for all sorts of things from the radio\"): callers, letters read aloud, a street poll and a sour commentator say what the town thinks, by VO01. A town that is angry with a side sounds like it."],
  gate="Tests: starts and stops with the view, power and fights, items fit what happened, no secret told, no repeat within 20 items, captions, setting; loudness measured beside music and gunfire. A recording of one minute over three towns.")
J("WL11", "Soldiers who surrender, and prisoners", "Unit behaviour", "src/ecs, src/game, src/ui", "M", ["EM04", "EM05", "GM05", "GM16", "GV27"], read=[WAR, "docs/gameplay/unit-emotions.md"],
  goal="Not every fight ends with the last man, and how a side treats prisoners says who it is.",
  do=["Soldiers and crews without a vehicle who panic (EM04), are surrounded by at least three times as many and have no friends near, put their hands up. Automatic fire stops. Heroes and proud veterans rarely do.",
      "Any soldier takes them along to a camp: a fenced yard in the build menu, which needs a little food and one guard per ten. Without one they wait at the headquarters. Unguarded ones run home.",
      "The player may let them go, swap them for own ones through diplomacy (GM16), or keep them. Fed and safe prisoners raise trust in every town. Hunger lowers it, and firing at people with raised hands lowers it more than anything else and frightens the own soldiers. There is no option to harm them.",
      "Enemies who know that prisoners are treated well give up sooner. Released ones are back in their army with their name and rank."],
  gate="Tests: when they surrender and when not, no automatic fire, guarding, escape, letting go, swapping, trust, computer players, saves, replays and online play; 5 headless matches show that it doesn't decide a match. GIF of a surrounded squad.")
J("WL12", "Soldiers with names, a home and letters", "Interface", "src/ecs, src/ui, public/locales", "M", ["U15", "UI22", "DS-OK"], read=[WAR],
  goal="A player remembers Sergeant Haddad, not rifle soldier number 14.",
  do=["Every soldier and crew has a name, an age over 18 and a home town, from lists that fit the side and its many countries. They follow from the match seed and take no room in saves beyond a number.",
      "The panel shows name, rank and what this soldier has done: battles, wounds, whom he saved. Three are shown in a squad, the longest serving first. Nothing pops up by itself.",
      "Letters: a quiet squad now and then gets one or writes one, two or three sentences that fit what happened, to be read in the panel. No more than one in 10 minutes.",
      "After the match a page says who came home, who settled in a town (WL08) and who didn't, in simple words. A campaign keeps its veterans' names (CM01)."],
  gate="Tests: same seed giving the same names, no real person's full name on purpose, history, page after the match, saves of old versions; every text from the language files. Screenshots.")
J("WL13", "Listening in on the radio, and radio silence", "Fog of war", "src/fog, src/ecs, src/ui", "M", ["FW04", "M13", "U20"], read=[WAR],
  goal="Orders travel by radio, and the enemy may hear them. Silence hides an army but makes it slow.",
  do=["Units that get orders or report send for a moment. A listening post (an upgrade of the radar building, and the radio station of GM07) finds the rough direction and place within about 8 tiles, shown as a fading ring, not which units or how many. The more orders, the clearer.",
      "Radio silence is a switch for selected units: nothing is heard from them, they carry out their last order, react to a new one only after 5 seconds, and report late. Pigeons (WL09) and a runner fill the gap.",
      "A noisy decoy: one truck can send for a whole army, from tier 2.",
      "Both sides have the same chances. Computer players use silence before a raid and believe what they hear."],
  gate="Tests: ring size and place, silence and its delay, decoy, nothing told that a player may not know in online play, computer players, saves and replays. Screenshot of a ring on the map and the radar.")
J("WL14", "Break the dam, flood the valley", "Map", "src/map, src/mapgen, src/rendering", "L", ["GM07", "M14", "M20", "M29", "M18", "GV27"], read=[WAR],
  goal="The dam is the biggest single blow on the map, against whoever lives below it.",
  do=["Maps with a dam get a lake above and a marked valley below, which the player sees before building there. Starts are never in it.",
      "The dam stands a lot: heavy bombs, siege guns or a big charge by engineers. It cracks first, and everyone is warned a minute before it breaks.",
      "A wave runs down the valley at the speed of a truck. It takes soldiers and light vehicles along, breaks bridges, puts out fires, and stops tanks and buildings for as long as they stand in water. After about 5 minutes the water runs off and leaves mud (M20). The lake is empty for the rest of the match and its power is gone.",
      "Whoever broke it loses trust in every town, most in those below. People go up to the hills if they were warned.",
      "Opening the gates a little is the gentle way: the holder can raise the river for 2 minutes, so that fords are closed."],
  gate="Tests: warning, wave, what floats and what stays, bridges, mud, paths before, during and after, trust, no start in the valley on 20 seeds, saves and replays; step time and 60 FPS during the wave on 512x512. GIF from the first crack to the mud.")
J("WL15", "Drinking water in the desert", "Economy", "src/ecs/supply, src/game", "S", ["FU01", "M15", "CV09", "GV27"], read=[WAR, "docs/gameplay/fuel-and-supply.md"],
  goal="In the desert water decides where an army can go, without giving the player more to manage.",
  do=["Only on desert maps and in heat. Soldiers carry water for about 8 minutes. Near a base, a town, a well, a river or a supply truck they fill up by themselves, so that nobody notices it in normal play.",
      "Thirsty ones walk and shoot a quarter slower and lose heart. Nobody dies of it. A small drop over the squad shows it.",
      "Wells and oases are places worth holding: a town whose well is lost asks for help (TW09), and a guarded well serves only its side. Nobody can poison one.",
      "At setup it is part of the switch for fuel."],
  gate="Tests: filling up by itself, effects, wells, off switch, winter maps without it, computer players, saves; 3 headless desert matches with less than 5% of soldiers thirsty at any time.")
J("WL16", "Breakdowns and maintenance", "Unit behaviour", "src/ecs", "S", ["FU01", "C08", "GV27"], read=[WAR],
  goal="Machines need care. A tank that was driven hard for an hour may stop at the worst moment.",
  do=["Each vehicle has wear, which rises with distance, bad ground, heat and dust. Standing 30 seconds by a repair building, a friendly town with a repair gang (GM15) or an engineer sets it back, by itself when units rest.",
      "Above a mark, shown as a small spanner, it may stop: steam, a flat tyre or a thrown track. It can still shoot. An engineer or its own crew gets it going in 20 to 40 seconds, or it is towed.",
      "The sides differ: UN machines wear slowly, the Front's break more often but are mended in half the time, Geneva's rarely fail but need a workshop.",
      "Only by wear, never by pure chance to a cared-for vehicle. Not in the first 15 minutes, and never to harvesters and builders. Part of the switch for fuel at setup."],
  gate="Tests: wear, care, stopping and going on, the three sides, exceptions, off switch, computer players, saves and replays; 5 headless matches with at most one breakdown per side in 10 minutes. GIF of a crew changing a track.")
J("WL17", "Tides", "Map", "src/map, src/mapgen, src/pathfinding", "M", ["M16", "M29", "M20", "LM02"], read=[WAR],
  goal="The sea opens and closes ways, and a player who watches the clock can use it.",
  do=["On maps with a sea the water rises and falls once in 12 minutes, with the time of day (M16). At low tide a strip of wet sand appears and some islands can be reached on foot and by tank. A small moon by the clock shows when it turns, and a bell warns a minute before.",
      "Those who are too late: soldiers wade back slowly, vehicles stand still in water up to the hull until the next low tide. Nobody is lost. Small boats run dry at low tide.",
      "Tide flats are marked on the map from the start and nobody can build there. Paths know the next turn, so that units don't start a crossing they can't finish; computer players too.",
      "The water washes away tracks (M26) and brings driftwood and wrecks ashore."],
  gate="Tests: rhythm, paths before the turn, stuck and freed, boats, no building, computer players, equal for all starts, saves and replays; cost of path updates on 512x512 within the budget. GIF of one tide.")
J("WL18", "Two people lead one army", "Multiplayer", "src/net, src/game, src/ui", "M", ["MP04", "MP07", "UI08"], read=[WAR],
  goal="Friends, or a parent and a child, play one side together: one runs the base, the other leads the troops.",
  do=["In the lobby two or more people can join the same side. They share everything: sight, stock, units and buildings. Each sees the other's pointer in a second colour and what the other has selected.",
      "A simple split to choose from: everything shared, or one has base and economy and the other the army, with a button to hand units over. The last order counts.",
      "If one leaves, the other goes on alone. Computer players as well as people can stand against them. Works for two windows on one computer too.",
      "Orders carry who gave them, for replays and the page after the match."],
  gate="Two-browser tests: both give orders, orders at the same time, the split, leaving and coming back, no loss of step, saves and replays. Screenshot with two pointers.")
J("WL19", "Reports that can be wrong", "Fog of war", "src/fog, src/ui, src/ecs", "S", ["FW04", "U20", "EM03", "GM12"], read=[WAR],
  goal="What scouts say depends on who they are and how they feel, so a player must judge it.",
  do=["This is about messages and marks for what the player can't see at the moment: lookouts, scouts on their way, pigeons, distant noises. What is in sight is always shown truly.",
      "Tired, frightened or green soldiers count too many, up to three times, and mistake trucks for tanks at night. Veterans are exact. Each report says who sent it and how sure he is: 'about 20 tanks, seen by a tired recruit in the dark'.",
      "Canvas decoys fool everyone but veterans near by. A second report corrects the first.",
      "A report is never wrong about there being somebody, and never invents an attack."],
  gate="Tests: error by rank, tiredness, fear and night, never about what is in sight, same report for replays and online play, corrections, saves. Screenshot of two reports of the same column.")
J("WL20", "The same place, years later", "Map", "src/map, src/game, src/ui", "M", ["E06", "M11", "M24", "M26", "C07", "WL12"], read=[WAR],
  goal="A battlefield remembers: the next match can be fought on the ground of the last one.",
  do=["The page after a match has a button Play here again, 1, 5 or 20 years later. The map keeps hills, roads and towns, and time does its work: ruins overgrown with moss (B17), craters as ponds, woods grown back or cleared, wrecks rusted, towns rebuilt or left, depending on who protected them.",
      "Old bases are ruins to explore: a little steel to recover, a cellar as cover. Graves and a small memorial carry names from that match (WL12). Mines that were not cleared are still marked by signs of the townspeople.",
      "Starts and resources are laid out anew and fairly. The map can be shared as a file like any other.",
      "It is for skirmish and online play. The campaigns have rules of their own (CM01)."],
  gate="Tests: each span of years, fair starts on 5 old maps, twice in a row, file size, online play, old saves. Screenshots of one place in all three spans.")
J("AI19", "Computer players use the new ways of war", "AI opponent", "src/ai", "M", ["AI12", "WL02", "WL05", "WL07", "WL11", "WL13", "WL14", "WL15", "WL16", "WL17"], read=[WAR],
  goal="Computer players do these things too, for the reasons a person would.",
  do=["They keep silent before raids, listen in and check what they hear, turn signs near supply roads, rest worn vehicles, cross tide flats only in time and hold wells. They take prisoners, feed them and offer swaps.",
      "They break the dam only when they lose and no town that trusts them lies below. Easy levels never do. Stampedes and tricks that a person would call unfair are left out."],
  gate="Tests per rule; 5 headless matches on maps with a dam, a sea and a desert without a computer player drowning or stranding more than two vehicles.")
# Markus, 27 Dec 2026: "please add reclamation vehicles to the queue -> i.e. vehicles that can reclaim materials from the wreckage of tanks."
J("EC33", "Reclamation vehicles: materials from the wreckage of tanks", "Economy", "src/ecs/economy, src/ecs", "M", ["EC10", "EC04", "SA-V24", "SB-V24", "SC-V25"], read=[WAR, "docs/gameplay/units-1950.md", "src/ecs/economy/MatchEconomy.js"],
  goal="After a tank battle the field is full of steel. A vehicle made for it drives there, cuts the wrecks up and brings the materials home.",
  do=["Each side gets one: the UN's Wreck Cutter, the Front's Scrap Truck, Geneva's Alloy Reclaimer. They work like a harvester: send one to a wreck or an area, and it goes from wreck to wreck, loads, drives to the nearest refinery or repair building of its side and comes back.",
      "A wreck gives back about a third of what the vehicle cost, in its own materials: steel and copper, and what is left of diesel, plastics or crystal. Burnt out ones give less, and time and rust take a little more (M26). Wrecks of any side count, ships on a beach and shot down aircraft too.",
      "Taking a tank apart lasts 10 to 20 seconds, with sparks and the crane; the wreck gets smaller in three steps and leaves only a dark spot. Rubble of buildings gives concrete and a little steel in the same way (C24).",
      "The sides differ. Wreck Cutter: slow, armoured, big load. Scrap Truck: fast, takes a half, leaves a half. Alloy Reclaimer: slow to load, but gets half back instead of a third and removes crystal safely.",
      "They flee, wait and choose their work by docs/gameplay/work-vehicles.md, and leave wrecks near the enemy alone. They are unarmed and worth hunting, so a battlefield is fought over twice. With `EC10`: soldiers strip and tow single wrecks; these clear a field. Computer players send one after each battle that they win."],
  gate="Tests: value by kind, state and side, routes, unloading, rubble, wrecks that vanish while it works, computer players, saves and replays; 5 headless matches: reclaiming gives at most 15% of a side's income. GIF of a tank wreck from the first cut to the empty ground.")
# Markus, the same message: "Also I want soldiers cleaning up rubble and putting out fires (fire hoses if in a base)." The fires are WL06.
J("C24", "Soldiers clear away rubble", "Unit behaviour", "src/ecs, src/ecs/building", "S", ["C07", "B17", "GV27"], read=[WAR],
  goal="A base that was shelled is put in order again by the people who live in it.",
  do=["Soldiers without an order in a base go to rubble within 15 tiles, form a line, hand bricks along, load barrows and sweep. A small ruin is gone in about a minute with four of them, a large one in three. More hands are quicker, up to eight.",
      "It gives back a little concrete, and the ground can be built on again. Rubble in the street is cleared first when it blocks a way. In a friendly town they help the townspeople, which earns trust (TW10).",
      "People may be under it: for a minute after a building fell, now and then somebody is dug out alive, and everyone near is glad (EM05).",
      "They stop at once for an enemy, an order or a fire. A switch on the barracks turns work duty off, tired guards rest first (U20), and veterans grumble (VO04)."],
  gate="Tests: who goes and who doesn't, time by size and hands, concrete, blocked ways, somebody found, danger, off switch, town, saves and replays. GIF of a squad clearing a ruin.")

# ---- What people say (Markus, 27 Dec 2026: "you should be able to hear sentiment for all sorts of things from the radio in towns and by overhearing what
# people are saying. Soldiers should also have things to say when they are idle along the same lines. Please use gemini to generate the voices (i.e. use antigravity)")
TALK = "docs/gameplay/what-people-say.md"
J("VO01", "Opinions: what people think about what happens in the match", "Unit behaviour", "src/game", "M", ["GM05", "EM05", "E07"], read=[TALK, "docs/gameplay/unit-emotions.md", TOWN],
  goal="One source of opinions that radio, townspeople and soldiers all speak from, so that what a player hears is true.",
  do=["Keep a short list per town and per army of topics with a mood from very bad to very good: food, light, prices, each side, its soldiers, shelling, rescue, dirt and sickness, the weather, a new weapon, a lost or won battle, prisoners, work, home, animals, football. The page has the full list.",
      "Moods come from what the game already knows (trust, supply, EM05, pollution, events), fade with time and differ: a baker cares about flour, a farmer about rain, a recruit about sleep.",
      "Something that wants to speak asks for a line: who, where, mood and topic. It gets one that fits, not said within the last 20, or none. It tells nobody anything that he may not know, such as an enemy's hidden army.",
      "It costs next to nothing: it is worked out only when somebody speaks or the panel is open, and lives outside the match's own state, so that a muted player stays in step with the others."],
  gate="Tests: each topic rises and falls for the right reason, no secrets, no repeats, two players with different sound settings stay in step, saves of old versions.")
J("VO02", "Write the lines: radio, townspeople and idle soldiers", "Audio", "public/locales, docs/gameplay", "L", ["DS18"], read=[TALK, "docs/design-system/audio-language.md", STORY],
  goal="Enough good short lines that a match of two hours doesn't repeat itself, in words of the 1950s.",
  do=["At least: radio 120 per side and 60 neutral; townspeople 300; idle soldiers 120 per side. Each has a topic, a mood, who may say it, and a length under 6 seconds, on the radio under 15.",
      "Funny, tired, proud, afraid, small things as often as great ones. Different views within one side, as in the story, where no side is the villain. No real people, no insults of a people or faith, no swearing worse than 'damn'.",
      "Short talks for two, such as a quarrel about a goat. Names and places through gaps that sound right when spoken: record the list of towns, or write around them.",
      "All text lives in the language files with an id that is also the name of its sound file. English first."],
  gate="Test: every topic and mood has at least three lines for each speaker, lengths, no double ids, no gap that can't be spoken. A page to read them all.")
J("VO03", "Overhear what townspeople say", "Map", "src/game, src/audio, src/ui", "S", ["VO01", "TW02", "TW13"], read=[TALK, TOWN, PEOPLE],
  goal="Move the view over a street and you catch what people think of you.",
  do=["At close zoom, people near the middle of the view talk: alone, in twos at the well, in the queue, over a fence. One conversation at a time, quiet, from their place on the screen, with a caption beside them.",
      "They speak lower or fall silent when soldiers of a side they distrust stand near, and call out to those they like. Wedding, market, funeral and alarm have lines of their own (TW06, TW08 to TW10).",
      "Clicking on somebody who talks shows name, trade and the one thing on his or her mind, which is a true hint of what would win the town over. A Liaison Officer nearby (TW11) hears more of them.",
      "The setting 'talk' has often, seldom and off."],
  gate="Tests: zoom, one at a time, near soldiers, hint matches the true cause, captions, setting, 60 FPS. Recording of one walk through a town that likes the player and one that doesn't.")
J("VO04", "Soldiers talk when they have nothing to do", "Unit behaviour", "src/ecs, src/audio", "S", ["VO01", "EM05", "U16"], read=[TALK, "docs/gameplay/unit-emotions.md"],
  goal="Idle soldiers have opinions too: about the food, the war, the enemy, the player's orders and home.",
  do=["Soldiers and crews without an order for 20 seconds, in view and at close zoom, now and then say something or talk in twos: grumble, joke, remember, sing, wonder about a letter (WL12). Never more than one in 15 seconds, and none near the enemy or under radio silence (WL13).",
      "It follows what they went through: a lost friend, a hero's deed, hours of standing guard, the smoke of the plant, a stray dog, yesterday's stew, the prisoners. Veterans are dry, recruits nervous.",
      "It is useful: a player hears that they are tired, hungry, low on fuel or afraid before the panel is opened.",
      "Answers to orders (AU04) always come first and cut it off."],
  gate="Tests: when and when not, spacing, causes, order cuts it off, silence, captions, setting; the match state is the same with and without sound. Recording of a camp at dusk.")
J("VO05", "Gemini voices: tool, cast and sound", "Audio", "scripts/audio, public/assets/audio, docs/design-system/audio-language.md", "M", ["AU01", "DS18"], read=[TALK, PEOPLE, "docs/design-system/audio-language.md"], decisions=["Q38"],
  goal="Markus, 27 Dec 2026: \"Please use gemini to generate the voices (i.e. use antigravity)\". One script turns the written lines into finished sound files, always with the same voices.",
  do=["This row is for Antigravity. Use Google's Gemini text-to-speech (https://ai.google.dev/gemini-api/docs/speech-generation; look up the present model name). The key comes from the environment variable `GEMINI_API_KEY` on Markus's computer. Never write it into a file, log, commit or PR, and stop and say so when it is missing.",
      "`scripts/audio/voices.mjs` reads the language files, makes only what is new or changed, waits when the service says slow down, and can be stopped and started again. First print how many lines and characters it will send and what that costs at the price of the day.",
      "Cast: a list of at least 24 roles with a voice, an accent, an age and a way to speak covering soldiers of each side, radio announcers, announcer, the 6 regional civilian accent families x 3 adult age timbres x 5 temperaments (`VO07`), and the 34 First War campaign characters (`CM12`; `EX21` adds the 23 Reclamation War characters after `QA11`). Adults only in the voices of soldiers; children's lines with a light adult voice. No imitation of a real person, and accents with respect, never as a joke.",
      "Then the same treatment for all: cut silence, equal loudness, the radio and intercom filters of the audio page, small files (Opus, with AAC for Safari). The game plays files only; it never calls Gemini.",
      "Before the first big run read Google's current terms for selling a game with these files, for players under 18, and for saying that a voice was made by AI. Put what they say, with the link and date, in the PR. A line in the credits names the voices as AI-made."],
  gate="Three lines for each role to listen to on one page; a second run changes nothing; test that every sound file belongs to a line; no key in the repo; loudness measured.")
J("VO06", "Make all voices with Gemini", "Audio", "public/assets/audio", "L", ["VO02", "VO05"], read=[TALK, PEOPLE], decisions=["Q38"],
  goal="Every written line can be heard.",
  do=["This row is for Antigravity. Run the tool of VO05 over the lines for radio, townspeople and idle soldiers, then over those of AU04, AU05, AU08 and AU09 that have no recording yet. One PR for each kind.",
      "Listen to at least one in ten, and to every one that the length check finds odd; make bad ones again with a better direction. Say in the PR which were not listened to.",
      "Load them by side, era and place, so that a player fetches only what a match needs: at most 15 MB before it starts, the rest while playing."],
  gate="Test: every line has a file and no file is without a line; sizes; loudness; a match plays through without a missing sound.")
J("VO07", "Unique civilian voice prints: regional Gemini voice matrix and Web Audio micro-variation", "Audio",
  "src/audio, src/game, scripts/audio", "M", ["AU14", "VO01", "VO03", "VO05", "TW13"],
  read=[PEOPLE, TALK, "docs/design-system/audio-language.md"],
  goal="Make neighbouring townspeople sound like distinct persistent individuals across a two-hour match while staying inside VO06's 15 MB per-match voice load cap.",
  do=["Generate multi-take civilian voice stems through `VO05` across 6 regional accent families (North African/Levantine, Mediterranean/Southern European, Central/Alpine European, British/Atlantic, Northern/Steppe, Tropical/Wetland Basin) x 3 adult age timbres (young adult/light, middle-aged, elder; light adult voices for `schoolchild`) x 5 temperaments (`warm`, `practical`, `wry`, `anxious`, `gruff`).",
      "Apply deterministic per-resident Web Audio `voicePrint` shaping driven by `TW13`'s seed: `±60 cents` natural pitch/formant micro-shift, `0.94x–1.06x` speaking rate and `0–140 ms` inter-clause pause trim, `±2.5 dB` 2-band chest/presence EQ tilt (`220 Hz` / `2.8 kHz`), temperament greeting/interjection prefixes, and matched `AU14` non-verbal murmur/cheer pitch.",
      "Keep the same `voicePrint` whenever a player clicks or overhears the same resident again, while honouring the `<= -1.0 dBFS` limiter ceiling and `VO06`'s `15 MB` initial-load budget."],
  gate="Audio tests verify deterministic `voicePrint` stability, pitch/rate/EQ bounds, `-1.0 dBFS` peak ceiling and per-match bundle size under 15 MB; listening page with side-by-side variations of the same archetype.")
# ---- Pollution (Markus, 27 Dec 2026: "please think of some ideas for how polution effects the game, including civilians, soldiers, sentiment, politics,
# sick staff and soldiers, acid rain, global warming, etc...")
DIRT = "docs/gameplay/pollution.md"
J("PL01", "Pollution of air, water and ground: one set of rules", "Economy", "src/ecs/economy, src/map, public/assets/data", "M", ["EC11", "EC32", "M31", "M29"], read=[DIRT, FGL, "src/game/resources.js"],
  goal="One place that says who makes how much dirt, where it goes and how it fades. All other PL rows ask it.",
  do=["Keep the match-wide smog of EC11 and the banks of EC32 as they are: that is the air. Add dirty water, which starts at works, refineries, spills and dumps and flows downstream, and poisoned ground, which stays where it is. Also one number for the whole match that only rises: warmth (PL08).",
      "Sources as data with their real order of size: dirty power plants, refinery, petrochemical works, burning wells, pipelines and forests, dumps, shelled chemical works, and crystal burnt in fuel (EC30). Vehicles count for little.",
      "Sinks: wind and rain for air, distance and time for water, trees and clean-up for ground. Remember for each part which side made it.",
      "Coarse squares of 8x8 tiles and one step a second, so that it costs almost nothing."],
  gate="Tests: sources, flow downstream, wind, fading, who made it, the total agrees with EC11, saves and replays; under 0.2 ms per step on 512x512.")
J("PL02", "Dirty air and water make towns sick", "Map", "src/game", "M", ["PL01", "TW02", "GM05", "GM13"], read=[DIRT, TOWN],
  goal="A town near a dirty base pays for it, and everybody can see that.",
  do=["In four steps by how long and how much: people cough and close their windows; masks and headscarves, empty playgrounds; queues at the doctor and fewer people at work, so the town sends less food, beds and volunteers; and families who pack up and leave.",
      "A town upwind of the same base stays well, so that where a player builds matters. Dirty water does the same to those downstream, and to their animals.",
      "Help: a doctor, clean water by truck, clean power, or moving the plant. The town gets well again over about 5 minutes. Fallen townspeople are not shown; a slow bell and a quiet street say enough."],
  gate="Tests: the four steps, upwind and downwind, upstream and downstream, supply and volunteers, recovery, saves. Screenshots of one street at each step.")
J("PL03", "Sick soldiers and sick staff", "Unit behaviour", "src/ecs, src/ecs/building", "M", ["PL01", "AB20", "EM05"], read=[DIRT, "docs/gameplay/unit-emotions.md"],
  goal="People who live and work in dirt get ill, so a dirty base works worse the longer it stays dirty.",
  do=["Soldiers who stand in thick smog or on poisoned ground for more than about 3 minutes get a cough: slower, shorter breath on long runs, less aim, and they give themselves away to hidden enemies near by. It passes in clean air or with a doctor, by the rules of crystal sickness (AB20) but milder.",
      "Buildings have staff (B26), never units to manage: a small sign on the building says how many are off sick, and the shift has gaps: up to a third is off sick in thick smog, and the building works that much slower. Barracks and labs suffer most, sealed Geneva labs least.",
      "Sick ones rest by themselves in a field hospital, a friendly town or clean air. Masks help for a while, and slow them.",
      "Where barracks and plants stand to each other and to the wind becomes a real choice. The build cursor shows the wind over the place."],
  gate="Tests: getting ill, coughing gives away, staff by building and side, healing, masks, saves; 5 headless matches: a dirty economy is quicker at first and slower after about 40 minutes. Screenshot of a barracks with staff off sick.")
J("PL04", "What people feel about dirt", "Unit behaviour", "src/ecs, src/game", "S", ["PL02", "PL03", "TW10", "EM05"], read=[DIRT, "docs/gameplay/unit-emotions.md"],
  goal="Dirt changes loyalty, trust and mood, each side in its own way.",
  do=["Soldiers: a base in thick smog slowly takes loyalty, clean air and trees around the tents give a little back. Soldiers from a town that their own side makes sick lose more. Those who clean up a river or save a wood feel proud.",
      "Towns: they trust a side less for each minute of dirt that comes from it, and know whose chimneys they see. Protest with signs and pots, a strike at the plant, washing that turned grey held up in front of the gate. A cleaned river is a feast (TW08).",
      "UN soldiers grumble about broken promises, the Front's are angriest about their own land, Geneva's scientists begin to ask questions and work slower.",
      "Each feeling names its cause in the panel, so that a player knows what to do."],
  gate="Tests: each cause and side, the right side is blamed, feelings fade when it is clean, protest and strike end, saves.")
J("PL05", "Politics of dirt: inspectors, treaties and fines", "Game modes", "src/game, src/ui", "M", ["PL02", "GM16", "TW11"], read=[DIRT, STORY],
  goal="Pollution becomes a matter between the sides: it can be measured, blamed, forbidden and paid for.",
  do=["From tier 2 the towns hold a council every 15 minutes. If the air is bad, they vote on a rule, with votes by trust: a limit on smoke, clean water for all, a ban on burning crystal near homes. Players can speak for or against it and offer help or goods.",
      "Whoever breaks a rule in force isn't stopped, but pays: less trust, fewer volunteers, and trade with towns gets dearer until it is clean again. Who keeps it is thanked. Computer players vote and lobby as well.",
      "Each side has its own part. The UN sends an inspector, who must be let in or refused in public, but its own old plants count too. The Front shows photographs of dead fields, fairly or not. Geneva sells filters and clean power and keeps its own readings secret, until somebody finds them. That is the storyboard's 'caution in public'.",
      "Nobody can win by votes alone. At setup: council on or off."],
  gate="Tests: vote, trust, breaking and keeping, inspector let in and refused, found secrets, computer players, off, online play, saves; 5 headless matches. Screenshot of a vote.")
J("PL06", "Acid rain", "Map", "src/map, src/rendering", "S", ["PL01", "M15", "M24", "WL16"], read=[DIRT],
  goal="What goes up the chimney comes down on somebody else.",
  do=["Rain that falls through thick smog, or downwind of it, is acid. It looks a little yellow, the forecast warns of it, and it lasts as long as the rain.",
      "It hurts things more than people: leaves turn brown and woods thin out over several rains, farms give less for 5 minutes, fish die in small lakes, bare metal rusts, so vehicles left outside wear faster (WL16) and pylons and pipes lose a little health. Stone figures on the square lose their faces.",
      "Soldiers only get sore eyes and see a little less far. Vehicles under a roof or a net are safe.",
      "Lime from a truck heals a lake or a field. When the smog is gone, rain washes clean again and trees come back (M24)."],
  gate="Tests: where it falls by wind, each effect and its limit, roofs, lime, recovery, forecast, saves and replays. GIF of a wood through three acid rains and back.")
J("PL07", "Oil spills and dirty rivers", "Map", "src/map, src/rendering", "S", ["PL01", "C23", "EC16"], read=[DIRT],
  goal="Water carries trouble to everyone who lives along it.",
  do=["Broken pipes, sunk tankers, burning rigs and works by a river make slicks and coloured water that drift downstream and along the coast. Fish float up, gulls sit black on the rocks, bathing beaches empty.",
      "A fishing village earns nothing until it is clean, animals that drink there fall ill, and a well beside the river is closed (WL15). It burns when lit (C23).",
      "A floating barrier from an engineer or a small boat stops it, and straw and soldiers or townspeople clean a beach in a few minutes. Whoever helps earns trust, also when it wasn't their oil."],
  gate="Tests: drift, coast, each effect, barrier, cleaning, trust for the helper, saves; 60 FPS with a long slick. GIF of a barrier that saves a fishing harbour.")
J("PL08", "A warming world", "Map", "src/game, src/map, src/campaign", "M", ["PL01", "M15", "WL17", "WL20"], read=[DIRT, STORY],
  goal="The dirt of all sides together changes the climate slowly, and nobody can shoot at it.",
  do=["The warmth of PL01 rises with everything that all players burn, and never falls within a match. It shows as a thermometer on the results page and in the weather report, not as a new bar.",
      "Three marks, reached only in long and dirty matches: hotter summers, with more heat, dry storms and grass fires; less snow and thinner ice on winter maps, where a frozen lake no longer carries tanks; and high water, where the lowest strip of coast and the tide flats (WL17) stay under.",
      "It hits all alike, so that sides which fight each other have one reason to agree on something (PL05). A shared clean-up slows it.",
      "Between matches and missions it counts more: 'the same place, years later' (WL20) gets drier, hotter or wetter by how it was played, and the First War campaigns hand their number on to 2050, as a line in the opening and as a warmer map. Scientists of the 1950s already wrote about it; a lone Geneva researcher warns, and is told to wait."],
  gate="Tests: rise, the three marks and that a clean match reaches none, paths over ice and coast before and after, warning beforehand, equal for all starts, WL20 and campaign hand-over, saves and replays.")
J("PL09", "Clean up: filters, tall chimneys, trees and a day's work", "Base building", "src/ecs/building, src/ecs", "S", ["PL01", "WL05"], read=[DIRT],
  goal="A player who sees the damage can do something about it.",
  do=["Upgrades for dirty buildings: a filter (dear, half the smoke, needs changing by a truck now and then) and a tall chimney (cheap, clean at home, and the smoke comes down 30 tiles further on somebody else).",
      "Sewage works at a refinery, trees that catch dust (WL05), engineers and Hazmat Troopers who take poisoned earth away, and Crystal Burners that must not be used near homes.",
      "A button on the smog icon lists the three dirtiest buildings and what each step would cost and bring.",
      "Clean plants of today's rules stay the best answer, but come later and cost more."],
  gate="Tests: each measure, the tall chimney's new victims, cost against effect, list, computer players, saves. Screenshot of the list.")
J("PL10", "The great smog: still air and four dark days", "Map", "src/map, src/game", "S", ["PL02", "PL03", "EC32", "M15"], read=[DIRT],
  goal="A rare disaster that players bring on themselves, after London in December 1952.",
  do=["When smog is thick and the wind drops for long, on cold maps most of all, a yellow-black fog settles for about 4 minutes. The forecast warns 3 minutes before.",
      "Nobody sees more than a few tiles, aircraft stay down, traffic stops, people walk with a hand on the wall, hospitals are full. Switching off plants before it comes or during it makes it shorter and weaker.",
      "It is also a chance for whoever dares: a raid through it can't be seen, and trucks with doctors and coal make friends for the rest of the match. Afterwards every town asks whose smoke it was (PL05)."],
  gate="Tests: only when smog and calm meet, warning, switching off, sight, aircraft, towns, at most once in 40 minutes, saves and replays; units can still be told apart (DS22). GIF from the warning to the first wind.")
J("PL11", "Smoke as a weapon, and false blame", "Unit behaviour", "src/ecs, src/game", "S", ["PL05", "PL09", "U17"], read=[DIRT],
  goal="Dirt can be used against a rival, and so can a lie about it.",
  do=["A player can run dirty plants when the wind blows to a rival, or shell a tank farm upwind of his towns. A Saboteur can ruin a filter, so that nobody notices for some minutes.",
      "Blame follows what people can see: chimneys, smoke and tracks. A small measuring post in a town (a mast with a paper bag of filters) shows the truth, and the player who has one there can prove it to the council. A Street Speaker can blame the wrong side until then; if it comes out, he is laughed at and the side loses trust.",
      "Geneva's hidden readings (PL05) can be stolen or photographed."],
  gate="Tests: wrong and right blame, proof, ruined filter found, stolen readings, trust, computer players, online play, saves.")
J("PL12", "See the dirt: a map view and plain words", "Interface", "src/ui, src/rendering", "S", ["PL01", "UI01", "DS-OK"], read=[DIRT],
  goal="A player understands at one glance where dirt comes from, where it goes and whom it hurts.",
  do=["A map view beside the one for power: air, water and ground in three patterns that also differ without colour, arrows for wind and stream, and small houses that show how each town is.",
      "The smog icon keeps its four steps and gets no second bar. Pointing at a building, town or soldier says in one sentence what is wrong and what would help.",
      "The results page shows who made how much, how warm it became, and how the towns fared."],
  gate="Screenshots of the view on three maps, also as seen by the colour-blind; tests for each sentence; every text from the language files.")
J("AI20", "Computer players and pollution", "AI opponent", "src/ai", "S", ["AI03", "PL02", "PL03", "PL05", "PL09", "PL10"], read=[DIRT],
  goal="Computer players care about dirt as their side would.",
  do=["They build plants downwind of their barracks and friendly towns. The UN buys filters early and calls for rules it doesn't always keep, the Front burns what it has but guards its rivers, Geneva goes clean first and sells to others.",
      "They switch plants off before a great smog, clean spills near friends, and vote for their own good. Easy levels only do the building and the cleaning."],
  gate="Tests per side; 5 headless matches in which no computer player makes its own towns leave.")
J("AU17", "Sounds of dirty and of clean places", "Audio", "src/audio", "S", ["AU14", "PL02", "PL06", "PL10"], read=[DIRT, "docs/design-system/audio-language.md"],
  goal="You hear that a place is ill.",
  do=["Coughing behind windows, fewer birds with each step until none is left, thick bubbling water, the hiss of acid rain on hot metal, a foghorn and a handbell in the great smog. When it is clean again the birds come back first.",
      "The radio of the towns (WL10) speaks about it. Captions for the warnings."],
  gate="The four steps can be put in order with eyes closed; tests for the birds, the limit of voices and the captions.")
# ---- Work vehicles by themselves (Markus, 27 Dec 2026: "harvester behaviour and all other similar units need to have behaviour programmed in... what they do automatically")
WORK = "docs/gameplay/work-vehicles.md"
J("U30", "Work vehicles: one set of rules for what they do by themselves", "Unit behaviour", "src/ecs, src/core/CommandSystem.js, src/scenes/gameInput.js", "M", ["EC18", "FU01", "C08"], read=[WORK, "src/ecs/HarvesterAISystem.js", "src/ecs/economy/MetalTruckSystem.js", "src/ecs/economy/haulage.js", "src/ecs/supply/SupplySystem.js"],
  goal="Harvesters, trucks, repair and supply units decide in the same way what comes next: order, danger, fuel and repair, work, search, wait. Today each system has its own rules.",
  do=["Put the order of decisions of the page in one place that the harvester, the metal truck and the supply truck use, and that later work units join with a few lines: how to find work, how to do it, what it unloads.",
      "Stop parks a work vehicle until its next order. Today `isUnderOrders` in haulage.js clears the order of a vehicle that stands still, and it drives off again.",
      "A right click on work is an order to work there: a crystal field, wheat, a mine, a wreck; on a refinery it unloads now, even half full. The command `harvest` exists in CommandSystem.js, but no click sends it and no harvester reads it. The cursor shows what a click will do.",
      "Automatic work can be switched off for a vehicle or a whole kind. The switch, the parked state and the reason for waiting are commands and state of the match, so saves and replays keep them.",
      "Put distances and times in rules.json."],
  gate="Tests: each step of the order wins over the ones below it, Stop, click on each kind of work, switch off, saves and replays, no change in income of the 3-minute runs. Played in a real match: stop a harvester, send it to another field; GIF.")
J("U31", "Work vehicles flee from fire, come back, and avoid places where they were shot at", "Unit behaviour", "src/ecs", "M", ["U30"], read=[WORK, "docs/gameplay/unit-emotions.md", "src/ecs/supply/SupplySystem.js"],
  goal="A harvester that is shot at doesn't go on harvesting until it burns. Today no work vehicle reacts to an attack.",
  do=["Shot at, or an enemy that can hurt it has it in reach: it drops its work and drives to the nearest armed friends, turret or base, away from the shooter. A loaded one prefers its refinery.",
      "20 seconds after the last shot it returns to the same work. Attacked there again, it avoids that place for 3 minutes and takes other work.",
      "On the way to work it goes around guns that its side knows of, unless that is more than twice as long. It never uses what its side hasn't seen.",
      "Supply trucks don't drive to a stranded vehicle under fire: they wait at a safe distance until it is quiet. Builders flee too. Unpacked mines and rigs can't.",
      "Own guards within 15 tiles come to help when their stance allows it (U07). Armoured harvesters stay as long as only rifles shoot at them. An order from the player always wins, also into danger."],
  gate="Tests: each kind of vehicle, by gun, plane and mine, loaded and empty, no friends anywhere, cornered, twice at one place, unseen enemy, armoured against rifles, player's order, saves and replays. 5 headless matches with raids: fewer harvesters lost than before, income in peace unchanged. GIF of a raid on a field.")
J("U32", "Repair units go to work by themselves, and damaged vehicles go to be repaired", "Unit behaviour", "src/ecs/combat, src/ecs", "M", ["U30", "C08", "U12", "AB07"], read=[WORK, "src/ecs/combat/RepairSystem.js"],
  goal="Engineers, Recovery Tanks, doctors and Foam Tenders look for what needs them. Today an engineer mends only what is in reach of where they stand.",
  do=["Without an order they go to the most urgent case in their area by the order on the page, one to each case (up to three engineers on a large building), and back to their post afterwards. Engineers: 25 tiles around their base. Recovery Tank and doctor: 12 tiles around their group, moving with it.",
      "A vehicle below half health without an order drives to the nearest repair bay with room, waits in a line, and returns to its post. Never during a fight, never against hold position, and not when the base can't pay.",
      "They stop at the edge of enemy fire (U31) and take the next case.",
      "Doctors (AB20) and Foam Tenders (AB14) join with the same rules when those rows are built; leave the place for them and test with a stand-in."],
  gate="Tests: order of urgency, one each, area, post, line at the bay, no money, hold position, fight nearby, moving group, three sides, saves and replays. GIF of a base that mends itself after a raid.")
J("U33", "Workers say why they stand still", "Unit behaviour", "src/ecs/economy, src/ecs", "S", ["U30"], read=[WORK, "src/ui/Minimap.js"],
  goal="A harvester that found nothing waits without a word today, and the player notices ten minutes later that no crystal comes in.",
  do=["Each work vehicle knows why it waits: no crystal (or food, metal, wreck) in reach, no refinery, no way through, no fuel, field too dangerous, parked. A mine or rig says when its patch is spent, and when its store is full because no truck comes.",
      "Send one event when it begins, at most one a minute for the same reason in one base, with place and unit, for alerts (UI05), the sign and button (UI38) and computer players.",
      "Give the number of working and waiting vehicles per base and kind, for the panel and for tests."],
  gate="Tests: every reason, begins and ends, no flood of messages, counts right after losses, capture and loading a save.")
J("EC34", "Harvesters and trucks choose better: next field, best refinery, fair share of mines", "Economy", "src/ecs/HarvesterAISystem.js, src/ecs/economy", "M", ["U30"], read=[WORK, "src/ecs/ResourceComponents.js", "src/ecs/economy/RefineryDockQueue.js"],
  goal="No harvester stands idle while there is crystal on the map that it can reach, and trucks don't all queue at one mine.",
  do=["Fields and refineries further away: `searchRadius` is 2000 pixels (41 tiles) and the refinery search 4000 (83 tiles), while maps are 256 to 1024 tiles wide. Look near first, then in widening steps over the whole known map, for a field that is worth the way.",
      "Judge by the way to drive, not as the crow flies. A place that can't be reached is left out for 2 minutes instead of being tried every 2 seconds forever.",
      "Keep to one field until it is empty, and prefer one near its own refinery. With less than a quarter of the hold free and a long way to the next crystal, go home first.",
      "Refinery: shortest way plus waiting time, so that a second refinery takes load off the first.",
      "Metal trucks: spread over mines and rigs by what lies there, how fast it is dug and which trucks are on their way. Wait at the mine until at least half full, or 30 seconds; today a truck leaves with whatever little is there.",
      "Keep it cheap: 60 harvesters on 1024 x 1024 within 0.5 ms per game step on average."],
  gate="Tests: field 150 tiles away, walled off field, empty field, two refineries, three trucks on two mines, small loads, fairness between start positions, saves and replays. Income table before and after for 5 seeds of 30 minutes; time per step with 60 harvesters.")
J("EC35", "An hour of work without a single order", "Economy", "tests, scripts", "S", ["U31", "U32", "U33", "EC34", "EC31"], read=[WORK],
  goal="Proof that the economy runs by itself, in the real match and not only in tests of single systems.",
  do=["A headless run of the real match for an hour on 5 seeds, all three sides, without an order after the first buildings and mines; once in peace, once with a raid every 5 minutes.",
      "Report per kind: share of the time working, driving, waiting and fleeing, losses, income per minute, longest standstill and its reason.",
      "A short version of 10 minutes belongs to the usual checks, so that a later change that stops the harvesters is noticed at once. File every fault found as a new row."],
  gate="In peace no worker stands still for more than 60 seconds while there is work it can reach; after a raid all that survived work again within 2 minutes. Table in the PR.")

# ---- Work you can see and hear (Markus, 27 Dec 2026: "we need queue rows dealing with animations of harvesting, mining, trucks and harvestors being filled and
# emptied and sounds associated with each" and "extrapolate further what other animations and behaviours we need when considering the other units and other resources")
SHOW = "docs/gameplay/working-animations.md"
J("U34", "Fault: vehicles and buildings never play most of the animations they have", "Unit behaviour", "src/rendering, src/ecs/EntityFactory.js", "M", ["C17"], read=[SHOW, "src/rendering/AtlasSprite.js", "src/rendering/InfantryLookSystem.js", "src/rendering/BuildingLookSystem.js", "src/rendering/effectLooks.js"],
  goal="What is already drawn is seen in a match. Today `EntityFactory` gives every vehicle its `move` animation and nothing changes it: tracks run while a tank stands still, and `harvest`, `fire`, `deploy` and `death` are never shown. Buildings never show `active`.",
  do=["Like InfantryLookSystem for soldiers, choose the picture of every vehicle, ship and aircraft from its state: `idle` when it stands, `move` at a speed that fits its own, `fire` at each shot, `harvest` while it gathers, `deploy` while it unpacks, `death` before the wreck (C06).",
      "Buildings play `active` while they make, refine, research or take in cargo, and stop when they have no power or are damaged.",
      "A vehicle without a picture falls back to the nearest one it has. With C15 the turret keeps its own direction.",
      "Leave room for the layers of EC36: load, tool, hose.",
      "Pictures follow the state of the match and never change it. Only what is on screen is worked out."],
  gate="Tests: the right picture for each state and each kind, missing pictures, pause, speed, off screen. 60 FPS with 300 vehicles in view. GIF from a running match: a tank that stops, a harvester at work, a refinery that starts up.")
J("EC36", "Filling and emptying in steps that picture and sound can follow", "Economy", "src/ecs/economy, src/ecs/HarvesterAISystem.js, src/rendering", "M", ["U34", "U30"], read=[SHOW, "src/ecs/economy/RefineryDockQueue.js", "src/ecs/economy/MobileMineSystem.js", "src/ecs/economy/MetalTruckSystem.js"],
  goal="Everybody sees how full a vehicle is and what it carries, and cargo moves bit by bit instead of all at once.",
  do=["Every vehicle that carries something tells its steps: arriving, backing up, filling, closing, driving loaded, docking, emptying, leaving; with the kind of cargo and how full it is.",
      "Unload in portions while the dock runs, so that the load falls as the stock rises. A refinery lost halfway keeps what was handed over, and the vehicle keeps the rest. The total and the time stay as they are.",
      "In a dock, at a mine and at a crane, vehicles back up to their place instead of turning on the spot. If there is no room, they do it as now.",
      "Draw the load as a layer above the vehicle in four steps for the kind of cargo, the working tool and hose as layers too, and a simple stand-in where a picture is missing. A bucket of the mine lands in the truck that stands there.",
      "Send an event for each step and each portion, for sounds (AU18) and effects (GV37)."],
  gate="Tests: steps in order for each kind of vehicle, portions add up to the load, loss of either side halfway, save in the middle, same income as before. GIF of one full trip of a harvester and of a metal truck.")
J("EC37", "Every resource behaves like itself", "Economy", "src/ecs/economy, src/game", "M", ["EC36", "C18", "C19", "EC28"], read=[SHOW, "docs/gameplay/flares-gas-smog-and-fire.md", "docs/gameplay/power-and-transport.md"],
  goal="It matters what is on the truck and what lies in the store: a lorry of diesel is another target than one of stone.",
  do=["A table in the data for each resource: weight, how well it burns, what happens when its carrier or store is hit, how far it can be seen at night.",
      "Ore and stone are heavy: a full truck drives about 15% slower. Diesel burns and leaks (C23), grain and its dust catch fire easily, plastics burn with poisonous smoke, helium never burns, crystal glows and leaves a few shards on the ground, animals run off and can be caught again.",
      "Small things only, no new chores for the player: nothing that lies in a base spoils by itself, except that copper stored without a guard near an unfriendly town loses a little.",
      "Say it in the panel of the vehicle in one short line with the icon of the resource."],
  gate="Tests: each resource when its carrier, store and train are hit; speed full and empty; runaway animals; copper; saves and replays. 5 headless matches: income changes by less than 5%. GIF of six carriers hit by the same shell.")
J("U35", "Crews do something: getting in, loading, digging in, and passing time", "Unit behaviour", "src/ecs, src/rendering", "M", ["U34", "U09", "U07"], read=[SHOW, "docs/gameplay/unit-emotions.md"],
  goal="Units look inhabited, and work that takes time in the game can be seen.",
  do=["Soldiers walk to the door or ramp and climb in one after another, and get out the same way. The door stays open that long.",
      "Units that carry few shots show it: rocket rails empty one by one, the crew loads new ones; howitzers drive their spade in before the first shot and pull it out before they leave; planes are rearmed on their pad. Use the times the rules already have.",
      "Soldiers who stay put for 30 seconds pile up a little cover: sandbags, a scrape, branches. It gives a small protection and is lost when they move.",
      "With nothing to do for a minute, crews open hatches, sit on the hull, smoke, write, wipe the gun, kick a ball. An order, a shot or an enemy ends it at once. Pictures only, never the same ones side by side.",
      "Nothing of it delays an order by more than the time that boarding already takes."],
  gate="Tests: boarding order, shots left, spade, cover comes and goes, idle scenes end within a quarter of a second, orders not delayed, saves and replays. GIF of a camp that is alarmed.")
AS_AU = ["docs/gameplay/working-animations.md", "docs/design-system/audio-language.md", "src/audio/MatchSounds.js", "src/audio/synth/effects.js"]
J("AU18", "Sounds of harvesting, mining, filling and emptying", "Audio", "src/audio", "M", ["EC36"], read=AS_AU,
  goal="With closed eyes you can tell a wheat harvest from a mine and a full truck from an empty one. Today there is one soft crystal sound and nothing for mines, trucks or refineries.",
  do=["Getting it: crystals that crack and hum, reaper and chaff, animals on the ramp, steam shovel, rock drill and belt, drilling, the creak of the pump beam, a spent mine that runs down and stops.",
      "Filling: a bucket of ore that lands in steel, lighter when the truck is nearly full, grain that pours, diesel gurgling with a rising tone, helium bottles that clank, straps and a tailgate.",
      "Driving: an engine under load when full, rattling when empty; air brakes, backing up with a shout of the guide.",
      "Emptying: the tipper's hydraulics, ore, stone, crystal and grain sliding, hoses, a hopper that shuts. Then the refinery's crusher, boiler and belt for as long as it works.",
      "The three sides sound different: heavy and even for the UN, patched and rattling for the Front, quiet and exact for Geneva. At least three versions of each short sound. They come with the events of EC36, by the rules of the page."],
  gate="Every sound is told apart from a list in a blind test by a listener or, without one, by measured differences, with that said in the PR. Tests: at the right step, limits, zoom, fog, pause, mute, loudness under the battle. Recording of one full trip of each kind.")
J("AU19", "Sounds of the other units and buildings at work", "Audio", "src/audio", "M", ["AU18", "AU10", "U35"], read=AS_AU,
  goal="Repairing, building, loading and flying have sounds of their own too.",
  do=["Units: welding and winch, crane and slab, foam, smoke boiler, canvas unfolding, fuel hose, mine detector, bandages and calm words, shells into the breech, rockets onto rails, spade into the earth, hatches, climbing in, engine starts, wheels up, bomb doors, rotor, bow ramp, anchor, coupling, steam and whistle.",
      "Buildings: factory presses, boilers and turbines whose hum follows the load, radar motor, laboratory relays, farm, field hospital, cranes at pier and station, lift of the carrier.",
      "Same rules as AU18, and quieter than it: the ear should find harvests and danger first."],
  gate="As AU18, with a list of every unit and building and its sounds in the PR, and none left silent without a reason.")

# ---- Civil services, flights and people at work (Markus, 27 Dec 2026: "passenger jets, other planes and helicopters and police cars and ambulances etc...
# doctors, nurses in scrubs etc... all these people need ot be added")
CIVIL = "docs/gameplay/civil-services-and-flights.md"
J("TW14", "Ambulances, hospitals and the people who work there", "Map", "src/game, src/ecs", "M", ["TW03", "TW04", "TW13", "GM13", "GV43", "GV44"], read=[CIVIL, "docs/gameplay/life-in-towns.md"],
  goal="People who are hurt in a town are fetched and healed, and a player who keeps the way open gains from it.",
  do=["Somebody hurt by an accident (TW05), a fire, gas, an animal or shells lies down and waits. The nearest free ambulance comes by road with its bell, two bearers bring a stretcher, and it drives to the hospital or clinic. Later the healed person walks home. In a village the doctor comes by car or on foot.",
      "It uses the rules of the fire brigade (TW04) for roads, for waiting three streets away from fighting, for turning back under fire and for being neutral.",
      "Wounded soldiers of a side that the town doesn't distrust are taken along too, if beds are free, and come back healed (GM13). At most as many as the town has beds.",
      "At the hospital: visitors, patients in the garden, nurses who change shift, a doctor who smokes behind the house. In an epidemic (PL02, TW09) there are queues and tents.",
      "In a city or in the mountains the rescue helicopter fetches those who can't be reached by road. Late in the match only, by the story's year."],
  gate="Tests: call, way, waiting during a fight, beds full, soldiers of each trust, no hospital, helicopter, lost vehicle, saves and replays. GIF of an accident from the call to the hospital door.")
J("TW15", "Police: patrols, traffic, thieves and crowds", "Map", "src/game, src/ecs", "M", ["TW05", "TW13", "GM05", "GV43", "GV45"], read=[CIVIL, "docs/gameplay/life-in-towns.md"],
  goal="A town has order of its own, which a player can feel when it is gone.",
  do=["Constables walk a round, a patrol car drives slowly through town, a policeman on a box directs traffic at the largest crossing at noon and when the lights are out. At night they carry lanterns and send drunks home (TW06).",
      "They come to accidents, block the street with a car, chase pickpockets round two corners (TW08), hold back a crowd at a fire or protest (TW10), and escort weddings, funerals and politicians.",
      "When an army nears, they clear the main road and warn people to go inside. They never shoot at soldiers and are never commanded. Soldiers of a disliked side get stern looks and parking tickets.",
      "A town without police, because its station is destroyed or it is hungry, has more thieves: stores nearby lose a little, and trust grows more slowly until the station stands again."],
  gate="Tests: rounds, crossing, accident, crowd, army coming, station lost and rebuilt, limits by size of town, saves and replays; no army is ever held up. GIF of a crossing with a policeman and of a chase.")
J("TW16", "Civil flights: airliners, small planes and helicopters", "Map", "src/ecs/air, src/game", "M", ["CV14", "U13", "GM05", "TW13", "GV42", "GV45"], read=[CIVIL, "src/ecs/air/AirUnits.js", "docs/gameplay/civilian-buildings.md"],
  goal="Airports are busy, and a war in the sky has bystanders.",
  do=["Flights by a timetable: an airliner comes in over the map, lands, rolls to the terminal, stairs and luggage carts come, passengers walk across, fuel lorry, then it starts again. Propellers on gravel, passenger jets only on concrete and only once the story reaches 1952.",
      "Others now and then: mail plane, flying club, crop duster over wheat, flying boat at a harbour, banner plane on feast days, weather balloon.",
      "Danger: flights stop when the airport is shelled, held by force or aircraft fight within 30 tiles. Those in the air turn away, those on the ground stay and passengers run to the hall. Military planes that land (U29) come first; a civil one circles.",
      "Civil aircraft are neutral. Guns never aim at them by themselves, and radar shows them as white dots. Whoever shoots one down on purpose loses trust in every town and is in all newspapers; every side has a warning before such an order is carried out.",
      "They earn the town something: visitors and goods, so a town with a working airport grows trust and supply a little faster. An evacuation flight takes people out of a town that is about to fall.",
      "At most three in view, no part in finding ways of units, and off at the lowest graphics level except for landings."],
  gate="Tests: timetable by size and year, runway kinds, full airport, danger, military first, no aim by itself, warning, trust, evacuation, limits, same seed giving the same flights, saves and replays. GIF of a landing up to the passengers at the terminal.")
J("TW17", "People at work: town works, station, port, shops and days out", "Map", "src/game, src/rendering", "M", ["TW02", "TW05", "TW13", "GV45", "GV46"], read=[CIVIL, "docs/gameplay/characters-and-civilians.md"],
  goal="Every building has somebody who works there, and somebody mends what breaks.",
  do=["Add the trades of the page to the archetypes of TW13 as further kinds, each with a workplace, hours, one or two activities and a vehicle if it has one. The 24 that exist stay as they are.",
      "Rounds: milk in the morning, post, rubbish twice a day, water cart in the desert, coal in the cold, snow plough after snow, lamps in the evening.",
      "Repairs: the line fitters mend a broken power line of the town, plumbers a burst main, the road gang fills shell holes in streets, slowly and only in quiet times. A player who guards them gains trust.",
      "A building with nobody left in it looks closed. Work stops in danger (TW03) and when the town is hungry."],
  gate="Tests: each trade has a place and hours, rounds by weather and climate, repairs, danger, limits on people and vehicles, saves; 60 FPS over a city. GIF of a morning in a town.")
J("AU21", "Sounds of small things breaking, and of street lamps", "Audio", "src/audio", "S", ["AU14", "M44", "M45", "TW25"], read=["docs/gameplay/small-things.md", "docs/design-system/audio-language.md"],
  goal="You hear a tank go through a garden: boards crack, glass breaks, a bin rolls away.",
  do=["Wood, glass, thin metal, pottery, canvas, stone and water, three versions each at least, light and heavy. Leaves, reeds and dry branches for soldiers in shrubs, splashes for puddles.",
      "Lamps: a click and a hum at dusk, a buzz when the power is short, a pop when one is shot, and the fitters' spade, ladder and hammer.",
      "Quieter than any shot or warning, at most four at a time, only near the middle of the view, and never for something in the fog."],
  gate="Tests for the limits and the fog; a list with every thing of the data and its sound, which fails when one is missing.")
J("AU20", "Sounds of ambulances, police, airports and work in towns", "Audio", "src/audio", "S", ["AU14", "TW14", "TW15", "TW16", "TW17"], read=[CIVIL, "docs/design-system/audio-language.md"],
  goal="You can tell the ambulance from the fire engine and an airliner from a bomber.",
  do=["Bells and two-tone horns that differ for ambulance, police and fire, coming near and going away; police whistle; propeller airliner, early jet, light plane, light helicopter; announcement chime and muffled hall voices; dust cart, milk bottles, road roller, saw and hammer.",
      "Never like the game's own alarms: the ear must not mistake a town's ambulance for an attack. Civil aircraft must not sound like bombers. By the limits of AU14, with captions for bells."],
  gate="Blind test or measured differences between the three bells, between airliner and bomber, and to every alarm of the game; tests for limits, danger and captions. Recording.")
J("VO09", "What the staff of bases and towns say", "Audio", "public/locales, docs/gameplay", "S", ["VO02", "B26"], read=["docs/gameplay/building-staff.md", "docs/gameplay/what-people-say.md"],
  goal="Mechanics grumble, guards challenge and generals worry, about what is really happening.",
  do=["At least 8 lines for each kind of staff and side in the manner of the page on what people say: about work (a tank with nine holes in it), supplies, the weather, food, the war and home. Guards: a challenge, a password, a word at the change.",
      "Only when the player looks closely, quietly, and at most one conversation in view. Tied to real causes like the other lines.",
      "Voices are made by the same way and rules as VO02."],
  gate="Lines read through for tone and names; tests: right cause, no repeats within ten minutes, captions.")
J("VO08", "What doctors, nurses, police, pilots and other workers say", "Audio", "public/locales, docs/gameplay", "S", ["VO02", "TW13"], read=[CIVIL, "docs/gameplay/what-people-say.md", "docs/gameplay/characters-and-civilians.md"],
  goal="People at work talk about their work, and about what the war does to it.",
  do=["At least 12 short lines for each of: doctor, nurse, ambulance crew, constable, pilot, airport announcer, controller, railwayman, line fitter; 4 for each other trade of the page. Topics and moods by VO01, limits by VO02.",
      "Announcements for flights that are late, stopped or start again, true to what happens in the match. Invented places and airlines.",
      "Voices are made with the tool of VO05 by whoever does that row, from the voices of VO07."],
  gate="As VO02, with the page of lines to read.")
J("EX22", "2050 civil services: scrubs, electric ambulances, drones and quiet airliners", "2050 expansion", "art/shared, public/assets/data", "L", ["QA11", "GV42", "GV43", "GV44", "GV45", "GV46", "EX21"], read=[CIVIL, "docs/gameplay/characters-and-civilians.md"],
  goal="The same services a hundred years later, by the same rules.",
  do=["Doctors, nurses and ambulance crews in coloured scrubs with a pale blue stripe; police in light vests with a lamp on the shoulder; airport and town works crews of the time.",
      "Electric ambulance and patrol car, delivery and spray drones, air taxi, wide quiet airliner, rescue helicopter with winch, by the table of the page. Wheels, tracks and wings only, no walking machines.",
      "Same ids and animations as the 1950s ones, so that TW14 to TW17 work without a change."],
  gate="Everything of the page's 2050 column in `?debug=roster`; the tests of TW14 to TW17 pass in the 2050 era; screenshots.")

# ---- The civilian side (Markus, 28 Dec 2026: "Add a civilian "player" that can build new buildings and direct the civilians in general")
MAYOR = "docs/gameplay/civilian-side.md"
J("TW18", "The civilian side: a player of its own that leads the towns", "Game modes", "src/game, src/ai, src/core/CommandSystem.js", "M", ["GM05", "CV09", "E03"], read=[MAYOR, "docs/gameplay/life-in-towns.md", "src/game/matchState.js"],
  goal="Somebody decides for the towns. The computer runs one civilian side, which looks at every town, chooses what matters most and gives orders for it.",
  do=["Add the side to a match beside the players: it owns the towns and their people, has a white and pale grey colour, no headquarters, no army and no part in winning, losing, scores or the count of players.",
      "Each town has a mayor: purse, stock, needs, promises and a temper from the match seed (careful, busy, proud, stubborn). Every 10 seconds it goes through the decisions of the page in their order and picks one thing to do. Towns take turns, so that the work is spread.",
      "Its orders are commands like those of any player, so replays, saves and online matches hold them and a person can take the seat later (GM18). Online it runs in step on every computer.",
      "Setup choice: civilians grow, only repair, or stay as they are. Matches meant for under an hour start with 'only repair'.",
      "Keep a short diary per town: what it decided and why, for tests and for the panel (UI39)."],
  gate="Tests: order of needs, tempers, setup choices, no effect on winning and losing, same seed giving the same decisions, saves, replays, two clients in step; under 0.2 ms per game step on average with 7 towns and a city. Diary of a headless match of an hour in the PR.")
J("TW19", "Towns build new buildings", "Base building", "src/ecs/building, src/game, src/mapgen", "L", ["TW18", "TW20", "TW01", "CV01", "GV47"], read=[MAYOR, "src/mapgen/townRules.js", "docs/gameplay/civilian-buildings.md"],
  goal="Towns grow, heal and change while the war goes on.",
  do=["Choose what the town lacks most by the table of the page and the ratios of town-rules.json, and a place by its layout rules, checked with `checkTown`. New streets join old ones and keep their width.",
      "Never within 12 tiles of a player's base, on seams, seeps, crystal fields or main roads, and never where the way of a 3x builder would close. If a player builds near, the player's site comes first.",
      "People build it: a cart brings the materials, scaffolding rises, workers hammer. It stops in danger or when materials run out, and goes on afterwards. Ruins are cleared and built again before new ground is used.",
      "Tents become homes, a village becomes a small town and a town a big one, up to the size limits of TW01. Refugees may found a new village at a fair place, at most two in a match.",
      "At most one site per town and three on the map. What was built counts for supply, trust and the panel like the rest, and units find their way around it at once."],
  gate="Tests: right choice for each need, layout rules hold after 20 buildings on 5 seeds, every distance and closed way, danger, no materials, ruins, growth, a new village, saves and replays. Headless match of two hours: towns at start and end as pictures. GIF of a house from cart to roof.")
J("TW20", "What towns live on: stock, work and trade", "Economy", "src/game, src/ecs/economy", "M", ["TW18", "EC14", "EC22"], read=[MAYOR, "docs/gameplay/power-and-transport.md", "docs/gameplay/farms-and-herds.md"],
  goal="A town pays for what it builds, and a war around it can be felt in its purse.",
  do=["Stock of food, materials and money per town. Fields, workshops, markets, stations and visitors (TW16) fill it, people and buildings use it. No free buildings.",
      "Towns send each other carts with what the other lacks. Carts go by road, can be guarded, held up or robbed, which costs trust.",
      "Trade with every side at the market: a truck that brings steel takes food home, at prices that follow what the town has. A town that distrusts a side doesn't trade with it.",
      "It earns less than a player's own economy: a town never becomes the best source of anything."],
  gate="Tests: income and use, carts, robbery, prices, distrust, empty stock, saves; 5 headless matches: trade gives at most 10% of a side's income, and a town in peace grows by 4 to 8 buildings in an hour.")
J("TW21", "The mayor gives orders: shelter, leave, return, curfew, all hands", "Map", "src/game", "M", ["TW18", "TW02", "TW03", "TW09"], read=[MAYOR, "docs/gameplay/life-in-towns.md"],
  goal="People in a town act together instead of each for himself.",
  do=["The orders of the page, each with a cause, a sign for the player (bell, siren, flag, crowd at the hall) and an end. While it lasts it changes the daily routine of TW02 and the hiding of TW03, then the day goes on.",
      "Leaving: families gather, take carts, cars, a bus or a train and go to the safest town by the safest road, by the rules for refugees of CM10. The next town makes room, or says it is full. They come back when it has been quiet for 5 minutes.",
      "All hands: harvest, buckets (WL06), sandbags, rubble (C24), snow. Services of TW04 and TW14 to TW17 get their priorities from the mayor.",
      "Closed gates, strike and protest against a side that treats the town badly (TW10). Barriers slow an army for a moment and never stop it.",
      "Never an order to fight, and none to a player's soldiers."],
  gate="Tests: each order with cause and end, two orders at once, leaving with every kind of transport and with none, full neighbour, return, gates, saves and replays; 60 FPS while a city leaves. GIF of an evacuation.")
J("TW22", "Towns ask players, and players ask towns", "Game modes", "src/game", "M", ["TW19", "TW20", "TW11"], read=[MAYOR, "docs/gameplay/life-in-towns.md"],
  goal="The civilian side is somebody to deal with.",
  do=["Requests of a town with a cause, an amount and a time, such as concrete for six homes, an escort, a doctor, less smoke. At most one open per town and side. Accept, refuse or ignore; a kept promise raises trust, a broken one lowers it more than a refusal.",
      "Requests of a player, by how much the town trusts that side: room near the town for a base, a road, a clinic, a warehouse, shelter for wounded, no trade with a rival. The mayor answers by need, temper and trust, and gives the reason.",
      "A player may pay for a certain building. It belongs to the town and serves the one who paid, as long as trust lasts.",
      "All of it are commands, with texts in the language files. Troubles of TW09 use the same way of asking."],
  gate="Tests: each request both ways, kept and broken, time over, two sides asking for opposite things, town lost meanwhile, saves, replays, online. Texts checked for length.")
J("AI32", "Computer players deal with the civilian side", "AI opponent", "src/ai", "S", ["AI17", "TW22"], read=[MAYOR],
  goal="Computer players keep promises, ask for things and make use of towns, each in the way of its side.",
  do=["The UN accepts most requests and keeps them, the Front helps where a rival is trusted, Geneva pays for buildings that need its power. They refuse what they can't afford, and guard carts and evacuations of towns that trust them.",
      "By level: easy ones answer late, hard ones plan a town as a stop for supply."],
  gate="Tests per side; 5 headless matches with at least five kept promises each and no side ruined by them.")
J("TW23", "Old quarters and terraces: houses wall to wall", "Map", "src/mapgen, public/assets/data", "M", ["CV09", "CV31", "CV33"],
  read=["docs/gameplay/life-in-towns.md", "src/mapgen/townRules.js", "public/assets/data/town-rules.json"],
  goal="Desert towns and cities have an old heart, packed and crooked, that looks like one body and not like a grid of single houses. This is for civilian towns only; streets between the buildings of a base stay as in B19.",
  do=["A new way to grow in town-rules.json, `old-quarter`, beside the three that exist: blocks of 6 to 20 houses that share walls, with lanes of 1 tile that bend and fork, a few dead ends, small yards inside a block and a tiny square with a fountain.",
      "Neighbours differ in height by a floor or more. Taller houses stand to the back as the player sees them and lower ones in front, so that lanes stay visible. About one lane in three is covered by arches, cloths or a lattice.",
      "On a slope the quarter climbs in steps along the heights of the map, roofs above roofs, with the mosque or an old fort on top.",
      "A side street of 2 tiles or a main road of 3 runs around every quarter, and no more than 12 tiles lie between two ways out, so tanks go around it and nobody is caught in it. No goal, oil well or helper of CV04 is reached only by a 1-tile lane.",
      "Small towns get one quarter of 6 to 10 houses around the market, big towns one or two, and a major city in the desert up to four around the grand bazaar. In green and winter towns the houses of CV33 stand in straight rows of 4 to 12 along side streets instead, with yards behind and a passage at least every 12 houses. `checkTown` learns the new rules.",
      "Every house stays a building of its own with its own health, but a quarter counts as few buildings in the ratios, so that a town doesn't need 40 more people, cars or shops."],
  gate="Tests: same seed gives the same quarter, no gap and no overlap between houses, every house has a door on a lane, ways out, routes for foot, tank and builder on 5 seeds, `checkTown`, saves. 60 FPS with 7 towns and one desert city. Screenshots flat and on a hill.")
J("GM18", "A person in the mayor's chair", "Game modes", "src/game, src/ui", "M", ["TW22", "UI39", "MP03", "GM02"], read=[MAYOR, "docs/design-system/screen-flows.md"],
  goal="Play a match as the civilians: no army, only towns, people and talk.",
  do=["A seat in skirmish and online setup, besides the armies. The player places buildings from the town's list, sets priorities, gives the orders of TW21 and answers requests. What isn't decided, the mayor's rules decide.",
      "Sees what the towns see. Own goal: how many people live at the end, with three medals. Armies win and lose by their own rules as before.",
      "Can send no attack and place nothing on a player's ground. A player who leaves is replaced by the computer at once."],
  gate="Tests: every order by hand, limits, leaving and coming back, medals, online with two armies and a mayor; screenshots and one recorded match of 20 minutes.")

# ---- Night and day, and lights off against aircraft
J("M16", "Night and day", "Map", "src/game, src/rendering", "M", ["E01", "FW01", "UI08"],
  goal="Day turns to night and back during a match. At night everyone sees less far, and light decides what can be seen.",
  do=["One round takes 24 minutes: 14 of day, 2 of dusk, 6 of night, 2 of dawn. A two-hour match has five nights. The time follows from the match step alone, so saves, replays and online play agree. At setup: day and night (default), always day, or always night.",
      "Units and buildings see about 60% as far at night, a little more under a clear moon. A lit place can be seen from outside that range: anything in the light of a base, a town, a fire or a searchlight.",
      "Vehicles drive with shaded lamps at night. They are slightly slower off the road and can be seen only from close by.",
      "Tint the picture blue at night and dim it only as far as units, sides and health stay as easy to tell apart as by day. A small clock shows the time and how long until dusk or dawn.",
      "Other systems ask one function how light a tile is. B12, C12, M15 and U14 use it."],
  gate="Tests for the clock, sight by day and night, a lit place seen from afar, always day, and saves. Screenshots at noon, dusk and midnight with contrast measured; 60 FPS with 200 units at night.")
J("B12", "Lights on or off for each base", "Base building", "src/ecs/building, src/ui", "S", ["M16", "EC21"], read=[TRANSPORT],
  goal="Each base has a light switch. Light keeps it working at full speed at night, and shows aircraft where it is.",
  do=["Lights on: work goes on as by day and guards see as far as by day inside the base. The whole base can be seen from the air from far away, and shows on every rival's map as a glow.",
      "Lights off: no glow, and a little less power used, but factories, building and loading run about 25% slower at night and guards see only as far as night allows.",
      "Three settings per base: on, off, and off by itself when enemy aircraft are seen coming (radar makes that earlier). Going dark takes 5 seconds, so a surprise raid still finds some light. One key does it for all bases.",
      "A base without power is dark anyway. A captured or neutral town keeps its lights on unless its side switches them off. The setting is a command (E03)."],
  gate="Tests for speed, sight, glow, the automatic setting with and without radar, power use and saves. Screenshot of the same base lit and dark.")
J("C12", "Bombing at night", "Combat", "src/ecs/combat", "M", ["B12", "U13", "C04", "C09", "FW01", "AB03"], read=[U50, B50],
  goal="Aircraft hit a lit target at night as well as by day, and mostly miss a dark one. In 1941 British photographs showed two in five attacking bombers within five miles of the target at full moon, and one in fifteen at new moon.",
  do=["Aim gets wider the darker the target's tile is. First guess for bombs: by day or on a lit target as now; dark under a clear moon about 4 tiles off; dark without a moon about 8. Bombs that miss still land and hurt what is there. The spread comes from the match's own random numbers.",
      "Jets and attack planes, which aim at one vehicle or building, can't pick a dark one at all unless something shows it.",
      "What gives a dark target away: a fire, a gun of the target that has just fired, a searchlight, soldiers or a spotter of the attacker close by, or a flare. Scout planes and bombers can drop flares that light a small area for 30 seconds. So the first wave marks and the second one hits.",
      "Night also protects the aircraft. Guns without radar shoot worse at them, and a searchlight that holds a plane lets every gun nearby aim as by day, but gives away its own place.",
      "A Decoy Site (AB03) with lights on looks like a lit base at night and draws bombs. The Second World War had 237 such decoy fire sites in Britain.",
      "Show the player the spread as a circle at the cursor before the order is given. The atom bomb and other superweapons (C10) ignore all this."],
  gate="Tests: the average miss by day, lit, moonlit and dark over 200 bombs; each thing that gives a target away; flares; searchlight and guns; the same result in a replay. GIF of the same raid on a lit and a dark base.")

# Markus, 27 Dec 2026: "Night time ideas as well please. Especially having troops on guard be less vigilant and tired, but
# experienced troops are more capable."
J("U20", "Guards get tired at night, veterans less so", "Unit behaviour", "src/ecs", "M", ["M16", "U07", "U14", "U15", "EM02"], read=[EMO],
  goal="A guard who stands watch all night notices less and reacts later. Experienced troops stay sharp for longer.",
  do=["Soldiers and vehicle crews have a tiredness from 0 to 1000. It is not a fifth feeling: feelings never change sight (docs/gameplay/unit-emotions.md), tiredness does. It rises on guard at night and in long fights, slowly by day, and falls when a unit rests at its base or in a friendly town.",
      "First guess: over one night a recruit alone on guard comes to notice enemies only from 60% of the distance, and hidden ones too, and fires the first shot up to 1.5 seconds later. A unit of the highest rank drops only to 90%. Ranks between lie between. A unit that is attacked is wide awake after 3 seconds.",
      "Tired recruits sometimes fire at nothing, which gives their post away. Units with a rank don't.",
      "No extra clicking: three or more guards at one post take turns by themselves, which halves what they lose. A guard alone can't.",
      "Show it on the circle a selected guard watches, which shrinks, and with a small mark once a unit is very tired. Computer players follow the same rules, and rest their troops by day."],
  gate="Tests: distance and reaction by rank over one night, taking turns, waking up, resting, shots at nothing from the match's own random numbers, saves and replays; a raid at the end of the night against recruits and against veterans. GIF.")

# Four more night ideas, shown to Markus on the page; he answered "Perfect" (27 Dec 2026).
J("FW05", "Hear engines in the dark before you see them", "Fog of war", "src/fog", "S", ["M16", "FW04"],
  goal="At night, engines and tracks that nobody can see yet show as a rough direction on the map.",
  do=["Each unit type has a loudness in data: heavy tanks and trains the most, cars less, soldiers none. Only units that move or fire can be heard. By day hearing reaches less far.",
      "Show a soft arc at the edge of what the listener sees, wide enough that it gives a direction and not a place. It names no type and no number, and can't be fired at.",
      "Rain and sandstorms (M15) shorten hearing."],
  gate="Tests: loud, quiet and halted units, day and night, and that no exact position reaches the other player's screen or save. GIF.")
J("AB17", "Trip flares", "Unit behaviour", "src/ecs", "S", ["M16", "AB05"], read=[U50],
  goal="A cheap wire across a path. Whoever walks into it at night lights up the spot for everybody.",
  do=["Every side's soldiers can lay them, a line of up to three tiles, a set number per player. They do no damage.",
      "The flare lights the spot for 20 seconds for every side (M16) and warns the owner. It is used up. By day it only warns.",
      "The units that find and clear mines (AB05) find and clear these too. Own units step over them."],
  gate="Tests for triggering, light, clearing, the limit and saves; GIF.")
J("AB18", "Star shells: artillery that fires light", "Unit behaviour", "src/ecs", "S", ["C12", "AB02"], read=[U50],
  goal="Artillery can fire light instead of explosives at night.",
  do=["An order on guns that shell: a flare hangs over the target for 30 seconds, lights a wide circle for every side, and does no damage. It uses the same light as the aircraft flare of C12.",
      "It may be fired at ground that nobody sees. The gun gives away its own place, as with any shot at night."],
  gate="Tests: guns hit what the light shows and lose it when it goes out, the gun is given away, replays; GIF.")
# Markus, 27 Dec 2026: "soldiers who can see tracks become more vigilent when they spot them"
J("U26", "Soldiers who spot strange tracks become more vigilant", "Unit behaviour", "src/ecs", "S", ["M23", "U20", "U14", "FW01"], read=["docs/gameplay/unit-emotions.md"],
  goal="Fresh tracks or footprints that their own side didn't make tell soldiers that somebody is near, so they pay more attention.",
  do=["Only soldiers on foot, and only marks that they can see now: inside their own sight, not under fog, and less than about 5 minutes old. Tracks of their own side and of allies don't count, or troops near their base would always be on alert.",
      "First guess: for one minute they shake off the tiredness of U20, fire the first shot sooner, and notice hidden units from a quarter further away. Seeing the same tracks again doesn't start it over; new ones do. Higher ranks spot tracks from further off and stay vigilant for longer.",
      "It works by day too. Vigilance is not a feeling and changes no orders: nobody walks off to follow the tracks.",
      "Show a small mark over the squad and a quiet sound once, for the owner only. It doesn't say who made the tracks or how many there were. Computer players follow the same rules.",
      "Check a few squads per step through the changed tiles near them, never every squad against the whole map."],
  gate="Tests: own, allied and enemy tracks, old and fresh ones, fog, rank, wearing off, no endless alert beside one track, saves and replays; a hidden raider noticed earlier because of his tracks in snow. GIF.")
# Markus, 27 Dec 2026: "consider what else we need to look at in the game that we are building in the least efficient way or the less believable way".
J("U27", "Vehicles that turn, speed up and brake", "Unit behaviour", "src/ecs, src/pathfinding, public/assets/data", "M", ["U03", "U06", "SZ05"],
  read=["docs/design-system/gameplay-feel.md", "src/ecs/PathfindingSystem.js", "src/ecs/Component.js"],
  goal="A tank looks heavy: it turns its hull, rolls off slowly and brakes. Today every vehicle turns half way round in one step of the game and is at full speed at once.",
  do=["Use the table and the faction differences in section 3 of gameplay-feel.md: time to full speed, braking time and turning speed by class, such as 140 degrees a second and 0.45 seconds for a medium tank. `followPath` sets the angle directly today, and `turnRate` in `Component.js` is read by nothing.",
      "Tracked vehicles turn on the spot. Wheeled ones drive a curve, or back up and turn when there is no room. A new order for a place straight behind makes a tank turn first and then drive.",
      "Slow down before sharp corners and before the end of the way, so nobody shoots past it. Give `turnRate` and acceleration per unit in the data; a missing value takes that of its class.",
      "Soldiers keep the turning they have (`InfantryLookSystem`). Aircraft fly curves and never turn in the air on the spot. Ships belong to NV02.",
      "Whole numbers or the same rounding everywhere, so that replays and online matches stay the same on all computers. Turrets on their own are C15.",
      "Harvesters and mining trucks must not get stuck at the refinery: five trucks alone once jammed there while every movement test passed."],
  gate="Tests: a medium tank needs about 1.3 seconds to turn right round, time to full speed per class, arriving without overshooting, the same seed giving the same match. 100 units cross a map and five mining trucks work for ten minutes without a jam; income per minute at most 5% lower. GIF of a scout, a medium and a heavy tank turning back.")
J("U21", "Night drops beside three lamps", "Unit behaviour", "src/ecs", "M", ["M16", "U13", "FU01", "U09"], read=[U50, "docs/gameplay/fuel-and-supply.md"],
  goal="Cargo planes drop supplies or soldiers by night beside three lamps that the player's people set out.",
  do=["Any soldier can set out three lamps on open ground. At night a drop lands right beside them, and anywhere from close to far off without them. By day drops work as now.",
      "Lamps can be seen by enemies close by, and from the air. A plane at night is harder to hit (C12).",
      "An enemy soldier who finds the lamps can put them out or carry them elsewhere, and the owner isn't told. The drop then lands there."],
  gate="Tests: with lamps, without, put out and moved; what each side is told, also in saves and in online play; GIF.")

# ---------------------------------------------------------------- Campaign
# Markus, 26 Dec 2026: "campaigns continue by expanding the map by 1 unit (original size added on each time, keeping all
# buildings from previous game (unless campaign calls for some to be destroyed or very damaged)." This replaces the older
# "no campaign" line.
CM = lambda id, title, size, deps, goal, do, gate, decisions=(), read=(): J(id, title, "Campaign", "src/campaign", size, deps, goal=goal, read=read, do=do, gate=gate, decisions=decisions)
CM("CM01", "Carry the base over to the next mission", "M", ["E06", "LM02", "U15", "EC04"],
   "When a mission is won, its map, every building on it, the units that earned a rank and part of the stockpile are saved and are there when the next mission starts.",
   ["Save per building: type, owner, tile, health, damage state, rally point, and a Mine's or farm's own state. Include walls and captured buildings. Save the ground too: used-up fields, rubble and explored areas.",
    "Enemy buildings that are still standing stay as well, unless the mission says otherwise.",
    "Units with at least one rank come along with their rank and health and wait at the HQ. Units without a rank stay behind (Q58).",
    "A share of each resource comes along: 25%, up to a cap. Keep both numbers in rules.json.", "Timers, orders and unfinished production start fresh."],
   "Test: win, save, load, start the next mission: every building is on the same ground with the same health; a ranked unit is there, an unranked one is not; the stockpile share and cap hold.", ["Q58"])
CM("CM02", "Grow the map for each mission", "M", ["CM01", "LM01", "LM03", "HM01"],
   "Mission 1 is a square map (its size is Q61). From then on every mission doubles the width and the height, so the map keeps its shape and holds four times the ground: 128, 256, 512 and 1024 tiles a side.",
   ["The mission names the direction the new ground lies in (Q57), one of eight, and `growMap(map, direction, ground)` in src/map/growMap.js does it. If the player started bottom left, `northeast` leaves the old map in the bottom left corner. If the enemy comes from behind a player who started at the bottom, `south` leaves the old map at the middle of the top edge.",
    "`ground` is a whole map of the new size, generated from a seed or read from a map file; its tiles under the old map are not used. Leave out its strip mines, seeps, herds and crystals that touch the old ground, and give the scene the rest. The new ground always brings its own crystal fields, food and strip mine sites.",
    "Blend the seam: ground, water, cliffs and roads run on, and the largest vehicle can cross in at least two places.",
    "Growing to 1024x1024 took 5 to 8 s in a test browser on 27 Dec 2026, nearly all of it route planning data (NavMap). Measured again on real ground that day: 1.7 s from 256 to 512 and 6.4 s from 512 to 1024, 84 to 87% of it NavMap; 2048 took 21 to 30 s. Compute only the new sectors and those along the seam, keep the old ones, and do it in slices or in a worker, with a progress bar. No single pause over 50 ms.",
    "The new ground starts unexplored; the old one stays explored."],
   "Tests: four missions in a row in different directions, corner and edge, with all buildings unmoved; a 1024x1024 map keeps 60 FPS and a unit can be sent from corner to corner; screenshots of the map after each mission.", ["Q57", "Q61"])
CM("CM03", "Mission files: goals, events and damage to the old base", "M", ["CM02", "GM02"],
   "A mission is data: briefing, direction and ground the map grows by, goals, events and what happened to the player's base in between.",
   ["Goals: destroy, hold for a time, capture, gather an amount, bring a unit somewhere. Events: on a timer, on entering an area, on a goal done.",
    "Buildings stay as they were unless the mission file names them: `destroyed` leaves rubble, `damaged` sets a share of health and shows the matching damage look (C07). It can name a type, an area or a number picked by seed.",
    "Never leave the player unable to go on: unless the mission file sets `allowNoBase: true` for a squad-only or evacuation phase (CM10, such as the Front's missions 1 and 3), if the HQ or the last refinery is destroyed the mission file must give a builder or a replacement. Check that when the file loads.",
    "The briefing tells the player what was lost."],
   "Schema and tests per goal and event; a test mission destroys one named building and damages two; a file that leaves no way to build is refused.")
CM("CM04", "Campaign screens and saved progress", "S", ["CM03", "UI06", "UI11"],
   "Main menu gets Campaign: play the First Cherenkovite War three times, once per side, each time from its first scene to 4:01 on the last night (UN Command, then the Liberation Front, then Geneva; Markus, 27 Dec 2026), see the growing map, continue, or replay any unlocked mission from its saved start.",
   ["Show three campaigns of 4 missions: The Red Ring (UN), Our Ground (Front) and The Clean-Up (Geneva). Finishing one unlocks the next, and each keeps its own save on a map that doubles before each new mission. Losing restarts the current mission from its saved start.", "Follow the screen flows in DS21."],
   "Tests for saving and continuing; screenshots of each screen.")
J("CM08", "War Chronicle briefing player and in-game Lore Codex", "Campaign",
  "src/campaign, src/ui", "M", ["CM04", "GV10", "AU09"],
  goal="In-game illustrated War Chronicle player for the 5-Act, 28-panel Storyboard I campaign sequence and persistent Lore & Intelligence Codex accessible from the Main Menu and Campaign screen.",
  read=["docs/expansion-2050/storyboard-1950-first-war.md", "docs/expansion-2050/campaign-scripts-1950-first-war.md", "docs/design-system/screen-flows.md", "docs/design-system/accessibility.md"],
  do=["Build a keyboard-accessible (`DS21`/`DS22`) Chronicle & Briefing Player rendering `GV10` panels, animated theater-map vectors, synchronized `AU09` voiceover/foley and crisp subtitles (with Next/Previous panel, Pause, Skip and `DS22` Reduced Motion static mode).",
      "Show each campaign only the panels its side could know, by the panel table in the storyboard's section 'How the campaigns follow the story'. The UN and the Front see their own part of 4.8 and 5.2, then 5.3 and their own front page of 5.4. Geneva's ending shows 5.2 to 5.5 whole, with all three front pages and the Basel tin. Then unlock faction belief sheets, Inside Geneva / Marsa Zarqa dossiers, the cross-era Master Chronology (1947-2050) timeline, the 6 Interwar Century (1958-2026) radio/press dispatches from `campaign-scripts-1950-first-war.md` (Ash Hearings, Lisbon Truce Article 19, Rheinsprung 14 coat custom, Northern Grid Pact, Basel Acoustic Walkout, Winter Nationalisations firmware trap), the four motif/character threads (Compass, White Coat & Empty Chair, Basel Tin / `1956-B` / `2050-B`, Marsa Zarqa) and the complete three-side 1956 record (after all three campaigns) in a Main Menu **Chronicle & Codex** screen."],
  gate="Unit and UI tests cover panel navigation, skip, subtitle sync, Reduced Motion and codex unlock persistence; screenshots at 1280x720 (100% and 125% scale).")
J("CM09", "Three-faction campaign set-pieces: Geneva's power towers, cooling stations and convoy missions", "Campaign",
  "src/campaign, src/ecs", "M", ["CM03", "AI07", "AB12", "C10", "GT12"], decisions=["Q60"],
  goal="Extend CM03 mission scripting to support three-way faction battles, convoy escort/ambush routes and the Act V finale, in which Geneva's power towers run at full load for the first time.",
  read=["docs/expansion-2050/storyboard-1950-first-war.md", "docs/gameplay/buildings-1950.md"],
  do=["Allow mission files (`CM03`) to spawn two independent opposing AI factions on one map (three-way war as in Panels 4.2, 4.8 and 5.2) with scripted faction diplomacy/hostility rules, such as Geneva's tanks fighting under the UN flag (Panels 2.4 to 3.3) until the UN throws Geneva out (Panel 4.1).",
      "Add convoy waypoint-route objectives (spawn scheduled haulage convoys that win/fail objectives based on surviving trucks or raided `EC28` crates, Panel 2.2).",
      "Add linked-structure countdown objectives: a chain of Geneva's power towers (`Crystal Power Tower`, GC-W22), each with an Alpine cooling station, and `Station One` on the Cyrenaica crater (`GT12`, Panels 4.6 to 5.2). In Geneva's mission 4 the player commands Geneva, defending the chain against both AI armies (`UNCC` `Stratospheric Railway Gun` salvos and `NALF` `Saboteurs`) while bringing all towers to full load and overriding the computer's `RING LOAD ABOVE LIMIT` hold warning; losing `Station One` or critical towers early fails the mission, whereas reaching full load wins it (Panel 5.1) and triggers the deterministic `04:01:05` zero-hour three-step causal catastrophe sequence (Panel 5.2 *Each Sets Off the Next*: `NALF` Alpine cooling-station blast warms the joined ring circuit -> `Station One` opens its great safety-shutter dome to vent heat, `\"The dome is opening. Mark!\"` -> `UNCC` stratospheric railway-gun shells slam through the open dome into the heated core -> Act V).",
      "Play that same clock from the other two sides: in the UN's mission 4 the player brings the railway guns into range of Station One and holds them until the dome opens, and in the Front's mission 4 the player takes both Valais cooling stations and holds them until 04:01:05. Drive all three views from one ordered event stream (docs/work-queue/certification.md). The UN must fire on the open dome. Resolve victory once per side on its scripted objective.",
      "Allow a mission to be won by getting units home while the main target stands (the UN's mission 3, Broken Flag).",
      "Add two things for the UN's mission 2, the Front's missions 2 and 3 and Geneva's mission 2: Geneva's sealed crystal furnace as a map object (Panels 2.4 and 3.3; its chimneys never smoke), and a paint variant of Geneva's tanks with a pale blue UN band around the turret (Panels 2.4 and 3.2), worn while they serve under the UN flag.",
      "Support mid-mission radio/teletype intercept callouts (`AU09`/`UI05`)."],
  gate="Deterministic sim tests for 3-faction hostility, convoy ambush/escort triggers and tower countdown completion & disruption.")
J("CM10", "Campaign stealth recon, night photography, courier extraction, civilian evacuation and squad-only phases", "Campaign",
  "src/campaign, src/ecs, src/ui", "M", ["CM03", "M16", "B12", "U14", "M17", "GT12"], decisions=["Q60"],
  goal="Support the non-standard mission mechanics required by Storyboard I's table of 12 missions: Marsa Zarqa civilian evacuation (UN 1 & Front 1), squad-only phases without a base (Front 1 & 3), night-truck compass/camera reconnaissance and film-courier extraction (both Front 3) and scripted truce zones (Panel 4.2).",
  read=["docs/expansion-2050/storyboard-1950-first-war.md", "docs/gameplay/units-1950.md"],
  do=["Support `allowNoBase: true` squad phases in `CM03` where a mission begins with only evacuees/raiders and either finishes without building or spawns/unlocks the player's builder (`Mobile Command Trailers`) once a safe camp waypoint is reached (Front 1, Panel 3.1).",
      "Add unarmed civilian evacuee groups (`GT12`) with route-escort / survival thresholds from inside a crater ring through a gate to a relief camp (`Field Hospital`, UN 1, Panel 2.1; Front 1, Panel 3.1).",
      "Add stealth surveillance & photography objectives (Front 3, Panel 3.3): detection/alarm state when entering enemy sight or searchlight cones (`B12`), a HUD magnetic-compass needle indicator that swings when covered crystal-carrying trucks pass nearby (`M17`), and channelled camera-sightline capture on tagged proof targets (cold smokeless furnace, open crystal truck tailgate, `GENEVA` quay crates).",
      "Add carryable/droppable objective items (`film-roll` in Front 3, Panel 3.4: drops on carrier death for friendly pickup before enemy seizure, wins on reaching *The Cairo Lantern* exit zone in Cairo) plus scripted `truceZone` hold-fire windows around a neutral medical tent (Panel 4.2 *One Day of Peace*)."],
  gate="Deterministic sim tests cover no-base squad start -> camp builder unlock, civilian evacuee survival/loss triggers, night stealth photography + compass truck detection, droppable film-courier handoff/extraction and truce hold-fire.")
J("CM11", "C&C-style channel-surfing briefing cutscenes, three-channel live radio broadcasts and post-mission newspaper front pages", "Campaign",
  "src/campaign, src/ui", "M", ["CM03", "CM08", "AU09", "UI05", "UI11"],
  goal="Deliver classic Command & Conquer campaign presentation across both eras: skippable three-beat channel-surfing briefing cutscenes, three-channel live in-mission radio/intercept broadcasts and post-mission rival newspaper front pages with period ephemera and town-trust variants.",
  read=["docs/expansion-2050/campaign-scripts-1950-first-war.md", "docs/expansion-2050/campaign-scripts-2050-reclamation-war.md", "docs/expansion-2050/storyboard-1950-first-war.md", PEOPLE, "docs/design-system/screen-flows.md", "docs/design-system/accessibility.md"],
  do=["Build the pre-mission three-beat C&C cutscene sequence in `CM08`/mission launch: (a) skippable dial/SDR channel-flip montage (`8–15 s`, static fades in `DS22` Reduced Motion) across 3–4 world/commercial/news/combat frequencies into `UPLINK ESTABLISHED`, (b) direct-to-camera second-person desk briefing with `GV31`/`EX21` character portrait badges and faction desk prop frame (Hollis's Marsa Zarqa tea glass, Khalid's ration-crate map & spinning compass, Senn's sample tray & ticking computer tape; 2050 Sadyk frost console, Vaucher/Weller lamp switchboard, Alvarez/Nour open Basel tin & draped white coat) + `AU09` voice/subtitles, and (c) animated theater-map zoom stamping the `CM02` `growMap` direction, `CM03` `destroyed`/`damaged` base structures and objectives.",
      "Add the live three-channel in-mission radio & intercept ticker (`[COMMAND NET]`, `[INTERCEPT]`, `[PUBLIC WAVE]`) with `GV31`/`EX21` speaker callsign badges triggered by `CM03`/`CM09` mission events, day/night transitions (`M16`), power contract cut-offs (`EC24`) and town trust shifts (`TW10`/`TW11`), unlocking early `[INTERCEPT]` enemy chatter when the player operates a `Radar Station`, `Radio Listening Post`, `Optical & Radar Fire-Control Station` or 2050 `EW Rig`.",
      "Add post-mission rival newspaper front pages, wire dispatches & period ephemera to the Campaign `Results` screen (`UI11`) and persist them inside `CM08` **Chronicle & Codex -> Press & Intercept Archive** (alongside the 6 **Interwar Century Dispatches 1958–2026**), rendering side-by-side competing mastheads (*The London Morning Post*, *The Cairo Lantern*, *Journal de Genève*, or 2050 feeds), inset period ads/documents, and a dynamic collateral/town-trust paragraph reflecting whether towns/evacuees were protected or harmed."],
  gate="Unit and UI tests cover channel-flip/skip/Reduced Motion briefing playback, three-channel live radio & listening-post intercept triggers, dynamic town-trust newspaper paragraphs and Codex Press & Interwar Archive persistence; screenshots at 1280x720 (100% and 125% scale).")
J("CM12", "Campaign character roster, on-map named presences and Codex People dossiers (34 First War characters)", "Campaign",
  "src/campaign, src/ui, public/assets/data", "M", ["CM03", "CM08", "CM10", "CM11", "TW13", "GV31"],
  read=[PEOPLE, "docs/expansion-2050/campaign-scripts-1950-first-war.md", "docs/expansion-2050/storyboard-1950-first-war.md"],
  goal="Populate all 12 First War missions with 34 recurring and local human characters who appear both as CM11 briefing/radio portraits and physically on the map at their landmarks, unlocking People of the War dossiers in the Codex.",
  do=["Add `public/assets/data/campaign-characters.json` and schema defining all 34 First War characters (`10` UNCC, `10` NALF, `7` GEC, `7` townspeople, civic leaders and broadcasters), keeping **The Young Chemist**, **The Child from the Roof** (4 age stages: 9, 12, 16, 18) and **The Fisherman of Marsa Zarqa** deliberately unnamed per Storyboard I alongside all 31 named characters.",
      "Place each mission's 3–5 local and command characters on-map at their landmark building, tent, ridge, quay or vehicle with pinned `TW13`/`GV31` appearance presets, hover nameplate, click inspection card (`name/title`, `role`, `current concern`, contextual bark), protected/escort status and `CM11` portrait-badge binding.",
      "Persist unlocked character dossiers inside **Chronicle & Codex -> People of the War** with per-campaign knowledge filtering (`CM08`)."],
  gate="Schema and UI tests verify all 34 records, unnamed Storyboard I canon flags, zero red-cross tags, on-map placement/inspection cards, escort triggers and Codex unlock persistence; screenshots in Marsa Zarqa and the truce tent.")
for cid, fk, fname, side, part, cdeps in (("CM05", "A", "UN Containment Command", "walls, heavy armour and doctors, to protect everyone whether they asked or not", "The Red Ring: Marsa Zarqa Perimeter, The Concrete Belt, Broken Flag, Hour Four", ["CM04", "CM08", "CM09", "CM10", "CM11", "CM12", "CM13", "AI07", "M17", "EC28", "EC29", "EC30", "AB20"]),
                                    ("CM06", "B", "Non-Aligned Liberation Front", "raids and stealth, by people of many faiths who want their land back", "Our Ground: Outside the Gate, Dust and Smoke, Long Lens, The Alpine Switch", ["CM05", "AB21"]),
                                    ("CM07", "C", "Geneva Energetics Commission", "few, exact machines with early computers, batteries and clean fuel, a cautious face in public and a greedy one in private", "The Clean-Up: Four Months Left, Blue Bands, Zurich and the Crater, Twelve Towers", ["CM06", "NW14", "AB13", "AB19", "AB22", "EC24"])):
    CM(cid, f"Faction {fk} campaign: 4 missions", "L", cdeps,
       f"{fname}'s side of the 1950s war in 4 missions on one map that doubles before each new mission (CM02). {part}. Each side plays the whole war, from its first scene to 4:01 on the last night (Markus, 27 Dec 2026).",
       ["Read docs/expansion-2050/storyboard-1950-first-war.md (section 'How the campaigns follow the story') and docs/expansion-2050/campaign-scripts-1950-first-war.md for each mission's `growMap` direction, `CM03` base-damage transition, C&C channel-flip briefing cutscene, three-channel live radio cues and rival post-mission newspaper front pages.",
        f"Let the missions suit how the faction plays: {side}.",
        "Bring the resources and vehicles in over the 4 missions, in the order the tech tiers unlock them (Q59).",
        "The base stays between missions; at least one mission opens with part of it destroyed or badly damaged."]
       + (["This is the first campaign: fix what it shows to be wrong in CM01 to CM04 here."] if fk == "A" else []),
       "All 4 missions won in a browser play-through, carrying the base from one to the next; 60 FPS on the last and largest map with a full base; screenshots at the start of each mission.", ["Q60"],
       read=["docs/expansion-2050/storyboard-1950-first-war.md", "docs/expansion-2050/campaign-scripts-1950-first-war.md", PEOPLE])

# ---------------------------------------------------------------- AI opponent
A = lambda id, title, size, deps, goal, gate, decisions=(): J(id, title, "AI opponent", "src/ai", size, deps, goal=goal, gate=gate, decisions=decisions)
A("AI01", "AI framework: behaviour trees and blackboard", "M", ["E03"], "Opponent issues the same commands as a player via behaviour trees (src/ai/behaviorTree exists).", "Tests.")
A("AI02", "Build orders per faction", "S", ["AI01", "B04"], "Data-driven openings per faction.", "AI reaches tier 2 in a target time.")
A("AI03", "Economy management", "S", ["AI02", "EC02", "HM03", "HM04", "EC11", "EC12", "EC16", "EC17"], "Lets workers do what they do by themselves (docs/gameplay/work-vehicles.md, the same rules as for the player) and only steps in where they wait: keeps both kinds of harvester and the metal trucks busy, sends mobile mines to solid seams in strip mines and builds a new one for the next seam when one runs out (Q63), deploys onshore and offshore oil rigs with amphibious tankers, builds the Petrochemical Plant and researches oil rig technologies for plastics and helium, builds and upgrades Farms, trades what it has too much of, expands to new fields, balances power and moves to clean energy before smog hurts it.", "Sim test.")
A("AI04", "Army composition and counters", "M", ["AI02"], "Builds counters to what it has seen.", "Sim test.")
A("AI05", "Attack waves and target choice", "M", ["AI04"], "Gathers, attacks weak points, retreats when losing.", "Sim test.")
A("AI06", "Base defence response", "S", ["AI05"], "Pulls units home when the base is attacked.", "Sim test.")
A("NV10", "Computer players use ships", "M", ["AI05", "NV09", "NV11"], "On maps with a sea, the opponent builds a naval yard and a pier, embarks airfield-built carrier-capable planes onto its aircraft carrier's deck (`NV11`) once it has one and keeps the carrier behind its frigates, guards its coast and its offshore oil rigs, shells bases from the water and lands an army on a beach. On `Islands` maps it always does, since there is no other way across. On `Land` maps it never spends on ships.", "Sim test per kind of map.", ["Q13"])
A("AI07", "Difficulty levels", "S", ["AI06"], "Levels per Q25 differ in reaction time, efficiency and (Brutal) bonuses.", "Win-rate ladder test.", ["Q25"])
A("AI08", "Headless AI vs AI harness", "M", ["AI01"], "Runs matches headless at max speed and reports winner, length, stats.", "3 seeds finish within 20 game minutes.")
A("AI09", "Scripted micro: focus fire, retreat, kiting", "M", ["AI05"], "Unit-level tactics for the AI side.", "Sim test.")
# From the second review for "please do a further review" (Markus, 27 Dec 2026)
J("AI18", "Fault: the computer player builds seven buildings, then stands still for the rest of the match", "AI opponent", "src/ai", "M", ["AI02", "B04"],
  read=["src/ai/SkirmishMatchAI.js", "src/ai/buildOrders/buildOrders.js", "src/ecs/economy/MobileMineSystem.js", "src/ai/headless/HeadlessMatchRunner.js"],
  goal="In a real match the opponent digs, builds, trains and attacks. On 27 Dec 2026 it did nothing more after 90 seconds, for the 15 minutes that were watched: no soldier, no tank, 7 steel left. The other AI rows are done, but only the headless test matches show it, with rules of their own.",
  do=["It builds things twice. `_stepBaseBuilding` counts what is finished, in the line or waiting to be placed, but not what is going up on the map, so it ordered a second power plant, barracks and refinery and could no longer pay for the factory. Count what is going up too.",
      "It never trains: a step of category `unit` is dropped. Send it as the same `BUILD` command that a player's barracks and factory take (`startUnit` in BaseBuildingSystem), and keep training from what AI04 asks for once the opening is over.",
      "Its first mine went to concrete, was spent after 20 seconds, and nothing followed. Choose the seam by what the next step of the opening lacks, and build the next mine when one is spent. The rest of the economy is AI03.",
      "A step it can't pay for within a minute, with nothing coming in, is skipped for the next one it can pay for, so that it never waits for ever.",
      "The headless runner uses the same path as the real match, so that a test sees what a player sees."],
  gate="Tests: no building is ordered twice, spent mine, unpayable step; each of the three fails without its fix. 5 seeds of the real `GameScene` systems without drawing: within 10 minutes every computer player owns a factory and 8 fighting units and has attacked once. GIF of an attack on the player's base.")
J("AI30", "Computer players keep their vehicles fuelled", "AI opponent", "src/ai", "S", ["AI18"],
  read=["src/ecs/supply/SupplySystem.js", "docs/gameplay/fuel-and-supply.md", "src/ai/SkirmishMatchAI.js"],
  goal="A computer player's cars and tanks don't stand empty in front of your base. Seen on 27 Dec 2026 (seed 5): a car holds fuel for 200 tiles, the enemy base is 180 tiles away, so after the first attack its cars stay there for good.",
  do=["Send a supply truck behind each attack wave, and a new one when it is lost.",
      "Vehicles that can still reach the headquarters go back before they run empty.",
      "Fetch vehicles that stand empty, by truck or by air drop, once no enemy is near them."],
  gate="Tests. 5 seeds of `GameSceneAIMatch`, 15 minutes each: no vehicle of the computer player stands empty for more than two minutes while it owns a supply truck."),
J("AI31", "Headless test matches use the systems of the real match", "AI opponent", "src/ai/headless", "M", ["AI18"],
  read=["src/ai/headless/HeadlessMatchRunner.js", "scripts/ai/run-headless.mjs", "src/scenes/__tests__/GameSceneAIMatch.test.js"],
  goal="A headless match shows what a player would see. The runner of AI08 has rules, costs and build times of its own, so its matches looked fine while the real computer player stood still for 15 minutes. AI18 plays a real match in its test instead, but only against a player who does nothing.",
  do=["Run two or more computer players through BaseBuildingSystem, the economy and combat of a real match, without drawing.",
      "Keep the output of `scripts/ai/run-headless.mjs`, so that balance reports go on working.",
      "Remove the rules that only the headless runner has."],
  gate="Same seed, same result twice. 10 matches between computer players: both sides attack in each."),
# Markus, 28 Dec 2026, a third look at what is built in an inefficient or unbelievable way
J("EC38", "Smog that fits long matches", "Economy", "src/ecs/economy, src/game, public/assets/data", "S", ["EC11"],
  read=["docs/design-system/resources-economy.md", "src/ecs/economy/PollutionSystem.js"],
  goal="Smog tells a player how dirty the war has become. Before, one small base filled the whole map in two minutes and it never cleared, so every building rotted for the rest of the match.",
  do=["The air clears by itself, so that smog settles where dirt and wind balance. A larger map takes more dirt.",
      "Smog never wears a building down below 65% of its health. Numbers in `rules.json`."],
  gate="Tests: one or two bases keep clean skies, three make haze, five acid smog; smog clears again; corrosion stops. Smog over 14 minutes of a real match, before and after.")
J("EC39", "A small steady source of dirty energy", "Economy", "src/ecs/economy, public/assets/data", "S", ["EC04"],
  read=["docs/design-system/resources-economy.md", "src/ecs/economy", "src/game/resources.js"],
  goal="No base gets stuck. Dirty energy is needed for the refinery, barracks, factory and most vehicles, but in a match it only comes from burning diesel. A base with neither diesel nor trade can never build again.",
  do=["Every running dirty power plant also stores a slow trickle of dirty energy, more slowly than burning diesel does. It stops when the plant is off or destroyed.",
      "Set the speed so that a base without diesel can rebuild a refinery in about five minutes. The number goes in `rules.json`, the plant's tooltip names it, and it makes smog like any other dirt."],
  gate="Tests: a base with one power plant and no diesel gets out of the dead end; none without a plant; saves. A table of dirty energy over 15 minutes, before and after.")
J("EC40", "Goods you trade for arrive by vehicle", "Economy", "src/game, src/ecs/economy, src/ecs/supply", "M", ["EC12", "EC22"],
  read=["docs/gameplay/power-and-transport.md", "docs/design-system/resources-economy.md", "src/core/CommandSystem.js"],
  goal="Trade is something that happens on the map. Today a button turns 4 of one material into 1 of another at once, at any distance and under siege.",
  do=["What you give leaves the stock at once. What you get arrives about a minute later: by truck from the edge of the map, by train where a line reaches the edge, by air drop when no road leads to the base.",
      "Enemies can stop the delivery; its load then falls as crates. A base that is cut off can still trade, but at more risk.",
      "Turning clean into dirty energy, or back, takes time in a power plant and is not instant.",
      "Computer players trade by the same rule. The trade panel shows what is on its way and when it arrives."],
  gate="Tests: arrival, a lost delivery, a cut-off base, saves and the same result twice. GIF of a delivery.")
J("M41", "Fair maps without mirrors", "Map", "src/map, src/mapgen", "L", ["HM06", "M14"],
  read=["src/map/mapPool.js", "src/mapgen/SymmetricGenerator.js", "src/mapgen/AdvancedMapGenerator.js"],
  goal="A map looks like a place. Today every generated map is one corner mirrored four ways, also for two players, so it looks like a kaleidoscope: lakes in the shape of a heart, four equal forests, and a ring road that leads nowhere.",
  do=["Draw land, water and heights over the whole map from one seed, without a mirror: a river has a source and an end, hills form ranges, forests follow water and slopes.",
      "Fair is something to measure and not to copy. Per start: driving time to the first seams, how much lies within 40 and 80 tiles, open ground to build on, and ways in. Starts may differ by 10% at most. Move seams and starts until it holds, or draw the next seed.",
      "Roads join starts, crossings, mines, towns and bridges by the cheapest way over the land. M30 decides how they look.",
      "Keep mirrored maps as an option for tournaments. Saved matches keep the map they have."],
  gate="Tests: 200 seeds within the limits for 2, 3 and 4 players; every start reaches every other; the same seed gives the same map. Time to make a map, before and after. Pictures of six whole maps.")
J("C25", "Each unit has its own sight", "Combat", "public/assets/data, src/fog, src/ecs/combat", "S", ["C16", "FW01"],
  read=["src/fog/RadarContacts.js", "docs/gameplay/units-1950.md", "public/assets/data/units.json"],
  goal="Scouts matter. Today no unit has a sight of its own: all see 4 tiles or as far as their weapon reaches, so a scout sees no farther than a rifleman and a tank fires at about two and a half times its own length.",
  do=["Add `sight` to units and buildings in the data. A start: riflemen 7 tiles, tanks 6, scouts 11, snipers 10, headquarters 9, radar and aircraft 12 or more.",
      "Weapons reach farther too, in the same steps: rifles about 5, tank guns 8, artillery 14 or more, so that somebody else has to look for the artillery. Keep the order of ranges between units.",
      "A tank with closed hatches sees less to the sides and behind (C26). Night, height and smoke act on the new numbers as they do now.",
      "Computer players send a scout before they attack. Range rings and tooltips show the real numbers."],
  gate="Tests: sight per type, scouting for artillery, night and height. Length and winner of ten set battles before and after, 300 units at no more than 0.5 ms extra per step, saves. Screenshot of the same place with a scout and a rifleman.")
J("C26", "Rifles blind a tank and don't shoot it to pieces", "Combat", "src/ecs/combat, public/assets/data", "S", ["C15", "C22"],
  read=["docs/gameplay/units-1950.md", "src/ecs/combat", "public/assets/data/rules.json"],
  goal="Armour counts. Today ten riflemen wreck a main tank in 28 seconds, because each bullet still does a fifth of its damage.",
  do=["Small arms do no lasting harm to medium and heavy armour from the front and sides. They still hurt light vehicles, and the back of a tank a little.",
      "Fire from rifles and machine guns makes the crew close the hatches for about ten seconds: the tank sees less far, aims more slowly and doesn't notice soldiers close by.",
      "Infantry still has an answer: grenades and satchel charges up close, launchers from afar. Each side needs one in tier 1; check that and write down what is missing.",
      "Units choose targets that they can hurt, and say so once when they can't."],
  gate="A table of time to destroy for each kind of weapon against each kind of armour, before and after. Tests: closed hatches, choice of target, each side beats a tank in tier 1, saves. GIF of a tank under rifle fire.")
J("B18", "Build times that fit a long match", "Base building", "public/assets/data, src/game", "S", ["B03", "EC23"],
  read=["docs/design-system/resources-economy.md", "src/ecs/building/BaseBuildingSystem.js"],
  goal="A base grows before your eyes and a lost tank hurts. A power plant stands after 4 seconds today, a factory after 11 and a tank rolls out after 9. That rule is older than the decision that a match lasts two hours or more.",
  do=["Set the times by hand per kind instead of only by price: about 25 to 40 seconds for small buildings, 60 to 120 for a factory or refinery, 10 to 15 for a soldier, 30 to 60 for a tank, minutes for tier 4.",
      "The first five minutes stay lively: the first power plant, mine and barracks take half as long.",
      "Two factories build two things side by side, and each one still makes one at a time. The bar on the tile shows the time left.",
      "Computer players plan with the same numbers. Quick matches can set a faster pace in the match settings."],
  gate="A table with the time of every unit and building, and when tier 2 is reached, for three seeds before and after. Tests: pace setting, computer players, saves in the middle of building.")
J("B19", "Streets between buildings", "Base building", "src/ai, src/ecs/building, src/map", "S", ["AI18", "B15"],
  read=["src/ai/logistics/LineNetworkController.js", "src/ecs/building"],
  goal="A base looks like a place where people and trucks work. Computer players put every building on the nearest free spot, so theirs stand wall to wall, trucks have no way through and one fire takes the lot.",
  do=["Computer players leave a street of two tiles between buildings, three on the side where vehicles come out, and keep the way to mines and exits open. Walls and guns may touch.",
      "Order the base by use: power at the back, factories by the exit, guns outside, stores beside the railway.",
      "When a player places a building, show the way out for vehicles, and warn when the new building would close it. Placing it stays allowed.",
      "After some use, streets show as worn ground (M19)."],
  gate="Tests: every vehicle leaves every building of ten computer bases, distances, no base stops growing for lack of room. Screenshots of a base after 15 minutes, before and after.")
J("U36", "An army marches in order", "Unit behaviour", "src/ecs, src/pathfinding, src/game", "M", ["U04", "U27"],
  read=["src/ecs/System.js", "src/pathfinding", "src/core/CommandSystem.js"],
  goal="Forty units on the way look like an army. Today each drives for itself: riflemen run ahead, tanks are stuck behind them, and at the end all stand in a heap and face every way. The formation in the move order is stored and read by nothing.",
  do=["A group sent off together keeps the pace of its slowest member until it meets an enemy. A double click on the target lets each go as fast as it can.",
      "On roads and through narrow places it goes in a column. In the open it spreads out: tanks in front, infantry beside and behind them, then guns and trucks, scouts ahead.",
      "On arrival everyone takes a place of his own and faces the way of the march. Dragging while giving the order sets the width and direction.",
      "The Stop order lets a vehicle brake. Today it stands still at once (left over from U27)."],
  gate="Tests: 40 mixed units over 40 tiles, through a gap of 3 tiles and over a bridge: nobody is left behind, the group is never longer than set, facing at the end, same result twice. No more than 0.5 ms extra per step with 300 units. GIF before and after.")
J("F22", "Checks of a pull request run side by side", "Foundation", ".github/workflows/ci.yml", "S", ["F06"],
  read=[".github/workflows/ci.yml"],
  goal="A pull request is checked before the next one merges. Lint, build and tests ran one after another for about six minutes, and master often moved on in that time.",
  do=["Lint, build with benchmark, and the tests in three parts run as jobs of their own. `check` stays the name a merge waits for, and passes only when all of them did."],
  gate="The time of `check` before and after; a failing part makes `check` fail.")
J("F23", "Queue changes that don't collide", "Foundation", "docs/work-queue", "S", ["F06"],
  read=["docs/work-queue/README.md", "docs/work-queue/seed.py", "docs/work-queue/queue_tool.py"],
  goal="Two pull requests that add rows can both merge. `jobs.md` and `tasks.json` are generated, stored in git and hold each row's place in the queue. One new row moves hundreds of lines, so any two such pull requests collide.",
  do=["Leave the place in the queue out of both files and sort the rows by id. The queue tool works out the order when it is asked, as it already can.",
      "Keep what others read: `tracker.html` and the monitor outside this repo use `tasks.json`. Check what they need first, and work out the order in the page. If the monitor needs a change, write it in the pull request.",
      "One entry per line at the end of `RUN_CHOICES`, or one small file per choice, so that two new choices don't collide either."],
  gate="A test makes two branches that each add a row and a choice, and merges both without a conflict. The tracker shows the same order as before.")
J("F24", "Take out code that no match uses", "Foundation", "src", "M", ["F21"],
  read=["src/index.js", "docs/work-queue/house-rules.md"],
  goal="Whoever looks for how something works finds the code that does it. 91 of 315 source files, about 33,000 of 104,000 lines, are never reached from `src/index.js`. Some are tools and stay, but many are older versions that look like the real thing. One of them is a neural network that judges maps with random numbers it was never trained on.",
  do=["List every file that is not reached from the game, the scripts, the tools under `src/dev` or a job in the queue. Mark each: tool, wanted by a row (name it), or old.",
      "Delete the old ones with the tests that only cover them, in pull requests of one folder each. Never delete a unit or a building, nor its pictures.",
      "Add the list to the checks, so that new code that nothing uses shows up."],
  gate="Build, tests and `npm run game-check` pass after each step. Lines, build size and test time before and after.")
J("AI10", "Computer players lay power lines, pipelines and railways", "AI opponent", "src/ai", "L", ["AI02", "EC21", "EC22"], read=[TRANSPORT, "src/ecs/economy/NetworkLines.js", "src/game/lineOrders.js"],
  goal="Computer players link their bases, guard the links and mend them. Most new ways to win (GM06 to GM10) are hollow against an opponent that can't, so this comes first.",
  do=["Link a new base with power first, then diesel, then rail, by the same orders and costs as a player. Let the game suggest the path, and choose another one when it was cut there twice.",
      "Notice a cut from what stops arriving, send someone to mend it, and post guards or patrols on long lines.",
      "Attack the lines of a rival that it has seen."],
  gate="Headless matches on 3 seeds: every computer player with two bases links them, and mends a cut line within 3 minutes. No knowledge of lines it hasn't seen.")
J("AI11", "Computer players go for the new wins, and stop others", "AI opponent", "src/ai", "L", ["AI05", "AI10", "GM06", "GM07", "GM08", "GM09", "GM10"],
  goal="A computer player picks a way to win that suits its side and the map, and goes for the weak spot when somebody else's clock is running.",
  do=["Weigh the ticked wins by side, ground and how the match stands, and look again every few minutes. UN Command leans to the junctions and the ring, the Front to cutting links and the rising, Geneva to the towns and its towers.",
      "When a rival's clock runs, treat the thing that stops it as the first target, more so the less time is left."],
  gate="Headless matches on 5 seeds with all wins ticked: at least three different wins end a match, and every running clock is attacked.")
J("AI12", "Computer players at night", "AI opponent", "src/ai", "S", ["AI06", "B12", "C12", "U20", "AB17", "AB18"],
  goal="Computer players use the lights and the dark by the same rules as the player.",
  do=["They keep lights on while nobody bombs them, and switch to the automatic setting after the first night raid.",
      "They send bombers at night against lit bases, drop flares first against dark ones, and send raiders and Saboteurs at night. They set trip flares on the paths to their bases and fire star shells when attacked in the dark. Harder levels do this better, not with extra sight."],
  gate="Sim tests for the lights and for choosing lit targets; no use of anything unseen.")
J("EM09", "Computer players reckon with fear", "AI opponent", "src/ai", "S", ["AI05", "EM05"], read=[EMO, "src/ai/tactics/AttackWavePlanner.js"],
  goal="Computer players pull a shaken army back to recover and press an attack when the other side starts to run. They feel by the same rules as the player.",
  do=["`AttackWavePlanner` already retreats on bad odds or heavy losses. Give it the share of its own wave that panics, and of the enemies it can see, as one more reason. Don't write a second planner."],
  gate="Sim test: an army where a third of the units panic retreats and comes back; no extra knowledge of units it can't see.")
J("AI13", "AI tactical mastery: air interception, garrisoning, cover, detector screening, crate recovery and alliance diplomacy", "AI opponent",
  "src/ai", "M", ["AI07", "AI09", "U25", "U22", "NV11", "C13", "EC28", "GM16"], decisions=["Q23", "Q25"],
  goal="Update AI opponent behaviour trees so computer players actively use air wings, aircraft carriers, bunker garrisoning, wall cover, mobile detectors, convoy crate recovery and in-game alliances/tributes.",
  read=["src/ai/systems/AISystem.js", "src/ai/tactics/AttackWavePlanner.js", "src/ai/army/ArmyComposer.js"],
  do=["Add fighter interception/escort tasking (`U22`), embarking carrier-eligible airfield planes onto friendly `NV11` aircraft carriers for forward sea projection and diverting airborne planes when a carrier drops below `50%` health, infantry wall-cover & chokepoint garrison positioning (`C13`, `U25`; roofs are in `U39`), automatic detector recruitment/attach after taking stealth or mine damage (`U14`, `AB05`), and opportunistic `EC28` haulage-crate collection.",
      "Add deterministic AI evaluation for `GM16` alliance proposals, ally distress beacons and spare-commodity tributes scaled by `AI07` difficulty."],
  gate="Headless sim tests prove AI scrambles fighters vs bombers, embarks planes on NV11 carriers (and diverts below 50% HP), brings detectors vs stealth/mines, garrisons bunkers and answers alliance/tribute events without fog cheating.")
J("AI14", "AI mastery of the 1950s story arsenal: doctors, decoys, Computing Trucks, Splinter Missiles and town power bills", "AI opponent",
  "src/ai", "M", ["AI11", "AI13", "C10", "AB13", "AB14", "AB19", "AB20", "AB21", "AB22", "EC24", "EC30"], decisions=["Q14", "Q25"],
  goal="Teach computer players in skirmish and the 12-mission campaign to play each faction's updated 1950s story doctrine, specialists, superweapons and crystal clean-up.",
  read=["docs/expansion-2050/storyboard-1950-first-war.md", "docs/gameplay/units-1950.md", "docs/gameplay/buildings-1950.md", "src/ai/systems/AISystem.js"],
  do=["UNCC AI: field `UN Doctor` and `Field Hospital` (`AB20`) to cure crystal sickness and raise town trust, send `Crystal Burner` (`AB10`) to clear wall-stressing crystal (`EC29`) and `AB22` Splinter shards, spot for `Stratospheric Railway Gun` (`AB12`), escort `Atomic Bomber` runs (`C10`) and toggle `EC30` crystal-doped diesel when reserves permit.",
      "NALF AI: place `Council Tent` (`AB21`) at staging bases, mix `Canvas Decoys` (`AB03`) into tank/base clusters to absorb Geneva `Splinter Missile` darts (`C10`), pop `Mirage Ambush Car` smoke (`AB04`), lay `Saboteur` road mines and pipeline taps (`AB05`, `AB16`), fire `Crystal Gas Rocket` (`C10`) on troop massings and use `EC30` crystal fuel.",
      "GEC AI: screen unarmed `Computing Truck` behind `Precision Rangefinder Tanks` and stationary `Wire-Guided Missile Carriers` (`AB13`, `AB19`), flank on silent `Alpine Half-Track` crystal batteries (`AB19`), pair `Foam Tender` (`AB14`) with damaged Tier 3-4 hulls to prevent `AB09` cook-offs, fire `Splinter Missile` (`C10`) at scouted clusters while dispatching harvesters to clear `AB22` crystal off its own lines, and manage `EC24` free-to-billed town power switches."],
  gate="Headless sim tests per faction prove AI deploys its 1950s story specialists, fires and counters superweapons (decoys soaking darts, harvesters/burners clearing AB22 crystal, Foam Tender preventing cook-offs) and manages EC24 town contracts without fog cheating.")
J("AI15", "2050 AI opponent doctrine: Reclamation Rigs, razor-vein routing, Ion Storm grounding, cargo-jet drops and sea-platforms", "AI opponent",
  "src/ai", "M", ["AI13", "AI14", "NV11", "EX02", "EX03", "EX04", "EX09", "EX10", "EX11", "EX12", "CU01", "CU03", "EX18"], decisions=["Q14", "Q25", "Q64", "Q80"],
  goal="Teach computer players in 2050 skirmish matches and all 4 Storyboard II scenario presets (EX13) to play NCZM, ERF and the wheeled/tracked/winged GOS roster by their updated 2050 rules.",
  read=["docs/expansion-2050/storyboard-2050-reclamation-war.md", "docs/expansion-2050/factions-and-xeno-ecology-2050.md", "docs/expansion-2050/units-buildings-and-naval-2050.md", "src/ai/systems/AISystem.js"],
  do=["Task `U17` Reclamation Rigs by 2050 faction (`NCZM` thermobaric firebreaks ahead of heavy pushes, `ERF` Dead-Lattice soil reclamation for bounty and clear lanes, `GOS` seam overcharging and spore-vent capping), keep harvest/attack routes >= 6 tiles clear of neutral `vitrified-fauna` nests (`EX12`) unless clearing them, and follow up field reclamation near `EX18` `crystalDependent` towns with clean power or captured `CU03` desalination/food supply.",
      "Route wheeled `GOS` trucks (`LiDAR Recon Car`, `Eight-Wheel Security Carrier`, `Automatic Gun Truck`, `Microwave Air-Defence Truck`, `Particle-Beam Carrier`, `Relay and Battery Truck`, `Drone Launch Truck`, `Rocket Truck`) around `Amber` razor-vein thickets while sending steel-tracked `GOS` armour and `ERF` hovercraft straight through (`SY06`, `EX02`, `EX03`).",
      "React to `Ion Storm` forecasts (`EX02`): recall/ground `Orca` VTOLs, `Strike Drone Jets` and `Solar Wing Bombers`, embark `Orcas` (`NCZM`), `Goliath` heavy quadcopters (`ERF`) and `Strike Drone Jets` (`GOS`) onto 2050 `N05` aircraft carriers (`NV11`/`EX03`) to launch offshore strikes clear of inland storm cells, keep `rf`-linked winged/quad drones inside `ew-rig` or `Relay and Battery Truck` (`SY10`) relay radii (`EX09`), and pivot `ERF` attacks to jam-proof `fiber-optic` FPVs and `USV` sea-drones.",
      "Use 2050 support calls, sabotage, superweapons, coastal blockades and naval boarding: `GOS` `Sabotage Teams` infiltrating enemy power/radar/superweapons while `NCZM`/`ERF` fits `CU01` `bypass rigs` and contests coastal `CU03` `desalination plants`; `GOS` `White Cargo Jet` 3-vehicle parachute drops onto unguarded flanks (`EX11`, `SY17`) and *Orbital Asteroid Drop* (`Q80`) aimed at high-value enemy clusters (clear of `ERF` EW scatter domes) where `GOS` follows up with a `Mobile Mine` and `Metal Truck` escort to mine the newly created asteroid ore seam; `ERF` *Catalytic Dead-Lattice Pulse*, amphibious *Helios-4* sea-platform boarding (`EX12`) and breaking/enforcing `EX18` sea-lane blockades; and `NCZM` *Thermobaric Quarantine Barrage* + `MRSI` shoot-and-scoot (`EX10`)."],
  gate="Headless 2050 sim tests prove AI avoids razor-veins with wheeled GOS units while crossing with tracked ones, shelters aircraft/drones during Ion Storms, embarks air wings on N05 carriers, uses Sabotage Teams/bypass rigs and contests desalination plants, executes White Cargo Jet parachute drops, fires Orbital Asteroid Drop and dispatches a Mobile Mine to tap a secured asteroid seam crater, recovers crystal-dependent town trust and boards offshore platforms without fog cheating.")

# ---------------------------------------------------------------- ML
ML = lambda id, title, size, deps, goal, gate, decisions=(): J(id, title, "Unit learning (ML)", "src/ai (TensorFlow)", size, deps, goal=goal, gate=gate, decisions=decisions)
ML("ML01", "Decision doc for learning approach", "S", ["AI08"], "One page on CPU cost, determinism and player experience for the Q28 choice.", "Markus signs off.", ["Q28"])
ML("ML02", "Observation and action interface", "M", ["ML01"], "Unit state vector and action set connected to TensorFlowManager.", "Tests.")
ML("ML03", "Reward functions", "S", ["ML02"], "Use src/ai/rewards; fix its failing tests.", "Tests.")
ML("ML04", "Training harness", "M", ["ML03", "AI08"], "Train models on headless matches; save model files.", "Training run report.")
ML("ML05", "Inference off the main thread", "M", ["ML04"], "Worker or batched every N ticks; under 2 ms per frame.", "Benchmark.")
ML("ML06", "Live adaptation within a match", "M", ["ML05"], "Light adaptation per Q28, deterministic in multiplayer.", "Hash test in lockstep.", ["Q28"])
ML("ML07", "Visual indicators for learned units", "S", ["ML06", "GU-UI-ICONS"], "Per Q29.", "Screenshot.", ["Q29"])
ML("ML08", "Evaluation against scripted micro", "S", ["ML05"], "ML side wins more often over 20 matches.", "Report.")

# ---------------------------------------------------------------- LLM advisor
LL = lambda id, title, size, deps, goal, gate, decisions=(): J(id, title, "Ollama advisor", "src/ai/Ollama*", size, deps, goal=goal, gate=gate, decisions=decisions)
LL("LL01", "Ollama client and settings", "S", ["UI09"], "URL and model settings; health check; never blocks the game.", "Mocked tests.", ["Q31"])
LL("LL02", "Game state summariser", "S", ["LL01", "EC04"], "Compact text summary of the player's situation: all 10 stockpiles (incl. plastics and helium), solid seams without a mine, onshore/marine oil seeps without a rig, Petrochemical Plant tech status, energy and smog, forces.", "Snapshot tests.")
LL("LL03", "Advisor panel", "S", ["LL02"], "1-3 suggestions every 30 s or on request.", "Screenshot.", ["Q30"])
LL("LL04", "One-click 'do it' build orders", "M", ["LL03", "E03"], "Suggestions map to real commands the player can confirm.", "Tests.", ["Q30"])
LL("LL05", "Offline fallback", "S", ["LL03"], "Advisor offline state; game unaffected.", "Test with Ollama off.")
LL("LL06", "LLM strategy for the AI opponent", "M", ["LL02", "AI05"], "Optional: the AI asks Ollama for strategy shifts.", "Sim test with mock.", ["Q30"])

# ---------------------------------------------------------------- Audio
AU = lambda id, title, size, deps, goal, gate, decisions=(): J(id, title, "Audio", "src/audio", size, deps, goal=goal, gate=gate, decisions=decisions)
AU("AU01", "Audio engine and mixer", "S", ["F07"], "Howler with buses: music, effects, voice, UI; volume settings.", "Tests.")
AU("AU02", "UI sounds", "S", ["AU01", "DS18"], "Clicks, build start/complete, errors.", "Demo.")
AU("AU03", "Weapon and explosion sounds", "M", ["AU01", "DS18"], "One set per weapon class, limited concurrency.", "Demo.")
AU("AU04", "Unit voice lines", "M", ["AU01", "DS18", "VO05"], "Voices come from the Gemini tool of VO05. Select/move/attack lines per unit class per faction, in the words of the story's people (docs/expansion-2050/storyboard-1950-first-war.md): Geneva talks of range, measurements and its machine, never of coils or arcs.", "Demo.", ["Q38"])
AU("AU05", "Announcer voice", "S", ["AU01", "DS18", "VO05"], "Voices come from the Gemini tool of VO05. Original announcer lines for alerts.", "Demo.", ["Q38"])
AU("AU06", "Music system", "M", ["AU01", "DS18"], "Menu, calm, combat states with crossfade.", "Demo.", ["Q37"])
AU("AU07", "Positional audio and voice limits", "S", ["AU03"], "Pan/attenuate by screen position; cap simultaneous sounds.", "Test.")
J("AU08", "Voice lines for feelings", "Audio", "src/audio", "S", ["AU04", "EM04"], read=[EMO, "docs/design-system/audio-language.md"], decisions=["Q38"],
  goal="Units say when they panic, recover, get angry or are proud: 2 lines each for UN Containment Command, Non-Aligned Liberation Front and Geneva Energetics Commission, in the faction's voice (DS18).",
  do=["Only the nearest unit in view speaks, with the 2.5 s pause of DS18 and at most one feeling line every 10 s.",
      "An angry or scared unit may answer an order in that tone. It still obeys unless it panics (Q64)."],
  gate="Demo; test that ten units panicking at once give one line.")
J("AU09", "War Chronicle voiceovers and archival radio/newsreel foley", "Audio",
  "src/audio, public/assets/audio", "M", ["AU01", "AU05", "DS18"], decisions=["Q38"],
  goal="Offline TTS voiceover lines and procedural Web Audio foley cues for all 28 panels of Storyboard I, all 19 panels (and both endings) of Storyboard II, and mid-mission campaign transmissions, matching DS18 era radio filters.",
  read=["docs/expansion-2050/storyboard-1950-first-war.md", "docs/expansion-2050/storyboard-2050-reclamation-war.md", "docs/expansion-2050/campaign-scripts-1950-first-war.md", "docs/expansion-2050/campaign-scripts-2050-reclamation-war.md", "docs/design-system/audio-language.md"],
  do=["Generate/synthesise voiceover clips for the storyboard narrators, civilians, faction speakers and recurring C&C briefing/broadcast voices processed through distinct DS18 filters (Marsa Zarqa child & fisherman across 1947-1956, 1947-1956 London/Cairo/Geneva shortwave newsreels — **Edward Ashworth**, **Nadia Fouad**, **Henri Delacroix** — UNCC **Col. Arthur Hollis**, **Dr. Ruth Lindqvist** & warm tube radio, multi-faith NALF **Khalid Darwish**, **Father Boutros** & clipped aviation radio, GEC **Dr. Viktor Senn**, **Marcel Rochat**, Young Chemist & intercom, archival **1956 GEC Chairman magnetic-tape voice** in Panel 3.5, and 2050 named recurring voices — `NCZM` **Marshal Ilya Voronov** & **Captain Aigerim Sadyk**, `GOS` **Executive Director Claire Vaucher** & Alpine operator **Jonas Weller**, `ERF` **Dr. Mateo Alvarez**, **Nour** & pirate-HF host **Kofi Mensah** — over digital telemetry headsets including Panel 4.4's `\"Look. It's morning.\" / \"For real this time.\"` payoff and both Panel 3.5/4.4 ending branches: `Ending 2050-A` *Tell the World* and `Ending 2050-B` *Keep it Quiet*).",
      "Synthesise key storyboard and `CM11` broadcast foley cues via Web Audio (shortwave heterodyne channel-flip sweeps & SDR waterfall locks, 1950s/2050 commercial jingle stings, rotary-press & teletype headline stings, Marsa Zarqa dawn harbour & delayed bolide boom, spinning levitating magnet ring, glassy cough, overlapping church bell & call to prayer, muffled press flashbulbs above computer relay clicks, blowing glass valve & sand-bucket hiss in Panel 1.5, whisper-quiet crystal-battery drive, night telephoto camera shutter & rotary news presses, truce-tent silence broken by three-language field telephones, teletype clatter, Splinter Missile whistle splitting into dart cracks, hand winch & rough rocket roar then washing that rings like glass in Panel 4.5b, four steady propellers & a rattling tea glass in Panel 4.5c, marble city switchboard handle drop & grid hum cutoff, three out-of-sync `04:00` clocks, twelve-tower turbine chord bending out of tune beside unread dot-printer ticks, heavy `Station One` dome-shutter rumble before shell whistle in Panel 5.2, 4-second silent stratospheric wind + crystalline chime, Basel loose brick & powder-tin scrape, Region 41 switch-off click & clinic fan spin-down in Panel 2.1, coughing harbour generator & sparking bypass-rig cable in Panel 2.5, swinging freighter lamp & rain on steel in Panel 3.2, carrier deck catapult/VTOL launch over strait swell in Panel 3.3, 2050 Dead-Lattice sub-bass pulse, low-pass white cargo-jet turbine roar & parachute canopy snaps, Mach-20 asteroid re-entry roar meeting the Catalyst shockwave in Panel 4.3, `1956-B` tape-reel spin and `2050-B` steel locker close).",
      "Route through the `Voices & Announcer` and `UI SFX` mixer buses (`AU01`) with clean subtitle sync metadata."],
  gate="Audio tests verify bus routing, -1.0 dBFS peak ceiling and subtitle cue timestamps; playable demo in `?debug=ui`.")
# Markus, 27 Dec 2026: "2 queue rows, each is to take the current sound track and make at least that many more songs, half in the same style and some in a different one"
J("AU11", "Soundtrack, part two: at least 11 more songs", "Audio", "src/audio/music", "L", ["AU06"],
  read=["src/audio/music/songs.js", "src/audio/music/composer.js", "src/audio/music/instruments.js", "docs/design-system/audio-language.md"],
  goal="At least as many new songs as the 11 of the first soundtrack, half in the same style and the rest in different ones.",
  do=["Six or more in the style of the songs that exist: driving and industrial, inspired by the original Command & Conquer soundtrack, never copying a melody, riff or sample of it. Each needs its own main tune, speed and key; no reworked versions of the old ones.",
      "Five or more in other styles, each in a different one, for example 1950s big band, surf guitar, desert oud and hand drums, a slow spy-film jazz, and an orchestral march. They still have to fit a war in the 1950s and work under the sounds of a battle.",
      "Spread them over the moods in `songs.js`, most of them `calm` and `skirmish`, because those play for hours in a match of two hours or more. A song is not heard again until the others of its mood have played.",
      "The bass sits under the rest: Markus found the slap bass too loud and asked for proper mastering (27 Dec 2026). Measure every instrument over the full range and over what a phone plays, and bring all songs to the same loudness as the old ones, without clipping.",
      "Made by code like the others, with no sound files. A song is only built when it is about to play, so memory and loading time stay as they are."],
  gate="Tests: at least 11 more songs than before, no two alike in tune, every mood has more songs than before, loudness and bass within the limits of the existing tests. A page on which Markus can play every new song, with its title, style and mood, linked in the PR.")
J("AU12", "Soundtrack, part three: at least 11 more songs", "Audio", "src/audio/music", "L", ["AU11"],
  read=["src/audio/music/songs.js", "src/audio/music/composer.js", "src/audio/music/instruments.js", "docs/design-system/audio-language.md"],
  goal="At least as many new songs as the 11 of the first soundtrack, half in the same style and the rest in different ones.",
  do=["Six or more in the style of the songs that exist: driving and industrial, inspired by the original Command & Conquer soundtrack, never copying a melody, riff or sample of it. Each needs its own main tune, speed and key; no reworked versions of the old ones.",
      "Five or more in other styles, each in a different one, for example dub, drum and bass, dark ambient, blues rock and a choir with church organ. They still have to fit a war in the 1950s and work under the sounds of a battle.",
      "Spread them over the moods in `songs.js`, most of them `calm` and `skirmish`, because those play for hours in a match of two hours or more. A song is not heard again until the others of its mood have played.",
      "Not the styles that AU11 already used. Read its choices first.",
      "The bass sits under the rest: Markus found the slap bass too loud and asked for proper mastering (27 Dec 2026). Measure every instrument over the full range and over what a phone plays, and bring all songs to the same loudness as the old ones, without clipping.",
      "Made by code like the others, with no sound files. A song is only built when it is about to play, so memory and loading time stay as they are."],
  gate="Tests: at least 11 more songs than before, no two alike in tune, every mood has more songs than before, loudness and bass within the limits of the existing tests. A page on which Markus can play every new song, with its title, style and mood, linked in the PR.")
J("AU10", "Environmental soundscapes, biome ambience, Cherenkovite Geiger hum and vehicle movement loops", "Audio",
  "src/audio", "S", ["AU01", "AU07", "DS18"],
  goal="Provide spatialized ambient audio beds and throttled vehicle/building activity loops matching camera position and zoom, per DS18 and the Storyboard audio cues.",
  read=["docs/design-system/audio-language.md", "src/audio/AudioEngine.js"],
  do=["Add low-gain procedural/looped biome ambience (temperate wind, desert wadi wind, winter gale, coastal surf near water tiles) and proximity audio beds (soft Geiger/crystalline hum near Cherenkovite fields, strip-mine/refinery machinery thrum, high-smog industrial drone).",
      "Add strictly polyphony-capped (`AU07`) class movement loops for selected/on-screen tracked armour, wheeled raiders, helicopters/aircraft and ships, fading smoothly with zoom and pause."],
  gate="Tests verify polyphony cap, viewport culling, pause/mute behaviour and -1.0 dBFS ceiling.")

# ---------------------------------------------------------------- Multiplayer
MP = lambda id, title, size, deps, goal, gate, decisions=(): J(id, title, "Multiplayer", "game-server, src/net", size, deps, goal=goal, gate=gate, decisions=decisions)
MP("MP01", "Desync detection", "S", ["E07"], "State hash exchange every N ticks; desync report dump.", "Test.")
MP("MP02", "Server rooms", "M", ["E03"], "Replace the 52-line Colyseus stub with lobby and match rooms.", "Tests.", ["Q32", "Q33"])
MP("MP03", "Lobby UI", "M", ["MP02", "UI08"], "Create/join, ready, faction/colour/team, chat.", "Two-browser test.", ["Q34"])
MP("MP04", "Lockstep command transport", "L", ["MP02", "MP01"], "Command batches per tick; advance when all inputs arrive.", "Two headless clients finish a match.", ["Q32"])
MP("MP05", "Latency handling", "M", ["MP04"], "Adaptive input delay; smooth under 150 ms.", "Simulated latency test.")
MP("MP06", "Disconnect and reconnect", "M", ["MP04"], "When a player drops out, the match pauses and they can reconnect. After 60 s the others vote: go on without them, or save and stop (MP11). Nobody forfeits because of a bad connection.", "Test for reconnecting, for going on and for saving.", ["Q78"])
MP("MP07", "In-game chat and pings", "S", ["MP04"], "All/team chat and map pings.", "Test.")
MP("MP08", "Spectator mode", "S", ["MP04"], "Watch live with full vision.", "Test.")
MP("MP09", "Player identity", "S", ["MP03"], "Per Q35.", "Test.", ["Q35"])
MP("MP10", "Server deployment", "M", ["MP04"], "Package self-hosted Node/Colyseus server (`Dockerfile` / `docker-compose.yml` + `/healthz`) and add a player-configurable `wss://` (and local `ws://localhost`) server URL in Multiplayer/Settings (`Q81`); no paid cloud host required.", "CI/headless E2E spins up the containerized server locally, connects two clients via configured server URL and passes health + match smoke test.", ["Q33", "Q81"])
MP("MP11", "Save an online match and resume it another day", "L", ["MP03", "MP06", "E06"], "Any player can ask to save and stop; when the others agree, all save the same tick. Every player's computer keeps the save, and the same lobby code picks the match up again with each player back on their own side. Before it goes on, the lobby compares the saves by state hash and names the player whose copy differs, who then gets the right one from the others. Players who can't come may be voted out as in MP06.", "Two headless clients save, restart, resume and end with the same hash as an uninterrupted match; test for a save that differs and for a missing player.", ["Q34", "Q35", "Q72", "Q78"])
J("MP12", "SDLC multiplayer ops: server command authority, rate limiting, fault injection and 50-room load gate", "Multiplayer",
  "game-server, tests/net", "M", ["MP04", "MP06", "MP11"], decisions=["Q32", "Q33"],
  goal="Certify the self-hosted Colyseus lockstep server against malicious packets, player spoofing, tick-stall griefing, bad connections and 50-concurrent-room load.",
  read=["game-server/index.js", "src/core/CommandSystem.js"],
  do=["Enforce server-side session binding (`playerId` cannot be spoofed by another socket), strict `validateCommand` schema rejection, per-client command/chat/lobby-join rate limits, payload size caps and lockstep turn-timeout/vote escalation so one hung socket cannot freeze a room forever.",
      "Add automated network-fault injection tests (`150 ms` latency, `40 ms` jitter, `2%` reconnect drops, `MP11` save-hash mismatch recovery) confirming zero undetected desyncs.",
      "Build a headless load generator running 50 concurrent 2-8 player lockstep rooms, asserting stable server memory and `< 25 ms` p99 tick relay latency."],
  gate="Abuse/spoof rejection tests, fault-injection lockstep tests and 50-room load benchmark all pass; benchmark numbers in PR.")

# ---------------------------------------------------------------- Performance & QA
J("P01", "Performance budget and benchmark scene", "Performance", "src/dev", "S", ["F11"], goal="Benchmark: 300 units fighting on a 512x512 map, and a 1024x1024 map as a late campaign has, records FPS, sim ms, memory.", gate="Numbers in PR; CI stores them.")
J("P02", "Rendering optimisation pass", "Performance", "src/rendering", "M", ["P01", "M02"],
  read=["src/rendering/TextureAtlasManager.js", "scripts/atlas/cli.js", "src/data/roster1950.js"],
  goal="Atlases, batching, culling meet 60 FPS in the benchmark, and a match loads only the art it can show.",
  do=["Today a match loads the art of all three sides: 681 MB of texture memory and a 113 MB download on 27 Dec 2026, before any 1950s drawing.",
      "Pack the atlas pages per side, with the shared art on pages of its own, and load only the sides that play in the match.",
      "Load naval yards, piers and ships (about 155 MB for the yards and piers) only on maps with a sea.",
      "A side whose 1950s drawing is missing still needs its 2050 stand-in: load the ids `matchSpriteIds` gives for the sides in the match."],
  gate="Benchmark result, with texture memory and download size before and after for a match of two sides on a map with and without a sea.")
J("P03", "Simulation optimisation pass", "Performance", "src/ecs", "M", ["P01", "U03"], goal="Sim tick under 8 ms with 300 units.", gate="Benchmark result.")
J("P06", "Five sizes of every drawing, made from the full-size ones", "Performance", "scripts/atlas, src/rendering", "M", ["P02"],
  read=["scripts/atlas/cli.js", "scripts/atlas/buildAtlases.js", "src/rendering/TextureAtlasManager.js", "src/rendering/AtlasSprite.js"],
  goal="Weaker computers hold smaller pictures in memory. Markus, 27 Dec 2026: \"5x the current renders (or downscaled copies) so that lower spec computers can hold less sprites in memory\".",
  do=["`npm run atlas` makes five sets from the pictures in `art/`, for Ultra / High / Medium / Low / Very low. Units, which are drawn with two picture pixels per screen pixel: 100 / 75 / 50 / 37.5 / 25% of the width and height. Buildings and shared art, which have only one and would blur first: 100 / 100 / 75 / 50 / 37.5%. Nothing is drawn or rendered again, and the smaller sets are generated, never committed.",
      "Scale each frame by itself before packing, with averaging and premultiplied alpha, so that no frame bleeds into the next and team colour masks and shadows stay lined up.",
      "Raise `displayScale` and lower `density` by the same factor, so a unit covers the same ground at every size. Anchors, frame timing, selection size, clicking and the simulation do not change.",
      "A match downloads and holds one set only. Expected for two sides on land, from 447 MB on 27 Dec 2026: about 447, 314, 157, 79 and 39 MB of texture memory. Print the real numbers per set.",
      "Soldiers have 12 running pictures (PR 366) and the game copes with fewer: Low and Very low keep every second one.",
      "Check the size of the published site: five sets take about twice the space of one, and GitHub Pages has a size limit. If they don't fit, leave out the drawings no match shows yet."],
  gate="Tests: every set holds the same sprites and frames, and the drawn size on the ground is equal in all five. Table of memory and download per set, and the same battle side by side in all five in the PR.")
J("P04", "Five graphics levels the player can choose, from Very low to Ultra", "Performance", "src/rendering, src/ui", "M", ["P02", "P06", "UI09"],
  read=["src/ui/settingsStore.js", "src/ui/SettingsScreen.js", "src/index.js", "src/core/Application.js", "docs/design-system/effects.md"],
  goal="Settings > Display offers Auto, Very low, Low, Medium, High and Ultra, and each level really changes how much the graphics card has to do. Markus, 27 Dec 2026: \"5 levels of detail so that users can select the level of graphics accelleration their computer is capable of\".",
  do=["Today's `display.quality` (low, medium, high) is saved but nothing reads it. Replace it with the five levels plus `auto`. Saved `low` and `medium` keep their name; saved `high` was the default, so it becomes `auto`.",
      "One table, `src/rendering/graphicsLevels.js`, holds every difference. Starting values, for Very low / Low / Medium / High / Ultra: the picture set of that name (`P06`); drawing resolution 0.75 / 1 / 1 / up to 1.5 / up to 2 times, never above the screen's own; edge smoothing off / off / on / on / on; particles 25 / 50 / 75 / 100 / 100%; ground marks and wreck smoke none / few / normal / all / all; frame limit 30 / 60 / 60 / 60 / 60.",
      "On Very low, trees are painted into the ground again (`treesStand: false` for `ChunkedTerrainRenderer`): standing trees (`M28`) cost no processor time worth naming, but a screen full of wood takes about three times as long to paint without a graphics card.",
      "The levels never change what a player can know or do: same view distance, zoom, fog, health bars, shots, warnings and superweapon marks on every level. The simulation never reads the level, so players on different levels stay in step online.",
      "Changes apply at once where possible. Those that need new pictures load behind a short progress bar; edge smoothing may wait for a restart, and the setting says so.",
      "Later effects (`M15` weather, `M16` night, `GV11` ground marks) read this table and add a column of their own instead of a new setting."],
  gate="Benchmark (P01) at all five levels, also on a throttled CPU: texture memory and frame time fall with each step down. Tests: old settings carry over, and a replay gives the same state hash on Very low and Ultra. Screenshot of the setting and of one battle at every level.")
J("P07", "Choose the graphics level automatically from the computer", "Performance", "src/rendering, src/ui", "M", ["P01", "P04"],
  read=["src/rendering/BrowserCompatibilityChecker.js", "src/rendering/graphicsLevels.js", "src/dev/performanceBudget.js"],
  goal="On the first start the game picks one of the five levels that suits the computer, and the player can always choose another. Markus, 27 Dec 2026: \"have this setting auto select based on computer specs\".",
  do=["First guess from what the browser tells: graphics card name, largest texture size, processor cores, memory, screen size, and whether drawing runs in software (then Very low). `BrowserCompatibilityChecker` already reads most of it, but only the diagnostics use it.",
      "Treat every one of these as missing or vague: browsers give no graphics memory, may hide or generalise the card's name, round and cap the memory figure, and some give no memory figure at all. An unknown card starts at Medium.",
      "Then measure: draw a small hidden scene for one to two seconds during the first load, and move the guess up or down from the real frame time. Keep the result with the card's name, and measure again only when that changes or the player presses `Detect again`.",
      "In a match on Auto, if frames stay slow for 20 seconds because of drawing and not the simulation, step down one level where that needs no new pictures, and use the lower picture set from the next match. Never step up during a match.",
      "The setting shows what was picked, such as `Auto (High)`. A level the player chose is never changed; at most one quiet hint suggests a lower one.",
      "Everything stays on the player's computer: nothing about it is sent anywhere."],
  gate="Tests with made-up computers: software drawing, an old laptop chip, a new laptop chip, a gaming card, a phone, and a browser that tells nothing. A manual choice survives a restart and a new detection. Screenshot of `Auto` in the settings.")
# Markus, 27 Dec 2026: "consider what else we need to look at in the game that we are building in the least efficient way or the less believable way".
J("P08", "No stutter when the view moves over new ground", "Performance", "src/rendering", "S", ["M14"],
  read=["src/rendering/ChunkedTerrainRenderer.js", "src/rendering/terrainChunkMath.js"],
  goal="Scrolling stays smooth. Today a block of ground (16 x 16 tiles) is painted only when it is already on the screen, two at a time, and one costs up to 34 ms where a frame has 16.",
  do=["Paint the ring of blocks around the screen ahead of time, one per frame and first those in the direction of travel, only while the frame has time left.",
      "Share the painting of one block over several frames where it takes longer than about 4 ms, and swap the finished picture in at once. Until then show the block as it was, or a plain ground colour, never a hole.",
      "Room for the extra blocks in the store of 36, thrown away by distance from the view. A jump by the radar or a bookmark may paint the screen in one go.",
      "Several changes to one block in the same moment (buildings, marks, growing crystals) give one repaint."],
  gate="Benchmark: scroll across a 512 x 512 map at the fastest speed; no frame spends more than 4 ms on painting ground, before and after in the PR. Test: a repaint is asked for once for many changes.")
# Markus, 27 Dec 2026: "consider what else we need to look at in the game that we are building in the least efficient way or the less believable way".
J("P09", "Smaller pictures to download and to keep in memory", "Performance", "scripts/atlas, src/rendering, vite.config.prod.js", "M", ["P02"],
  read=["scripts/atlas/cli.js", "scripts/atlas/buildAtlases.js", "src/rendering/TextureAtlasManager.js"],
  goal="A match of two sides downloads 85 to 88 MB of PNG pictures and keeps 428 to 449 MB of them in the graphics card. P06 makes them smaller by size; this job saves without losing size.",
  do=["Pack the atlas pages as WebP. A test on 27 Dec 2026 with the 33 pages of one match: 94 MB as PNG, 73 MB as lossless WebP, 39 MB at quality 90. Take lossless for team colour masks, and quality 90 only where nobody sees a difference beside the PNG at four times the size. The files in `art/` stay PNG.",
      "WebP saves download, not memory. Keep team colour masks in one channel or a quarter of the size: they hold 243 of the 1406 MB of all pages, in full colour.",
      "Try textures that stay packed in the graphics card (KTX2, which PixiJS 8 can load) on one tank, one building and one ground page. They need a quarter of the memory or less, but fine 2D drawing can turn noisy, so put the pictures side by side and use them only for what passes, shadows and smoke first. Write the result down either way.",
      "Do not publish pages no match can load: 119 of 242 MB on 27 Dec 2026. Keep a list of what was left out and why."],
  gate="Table before and after for a match of two sides: download, texture memory, loading time, size of the published site. Side by side pictures at 100% and 400%. `npm run game-check` passes, and no picture is missing in a match of any two sides.")
J("P05", "SDLC performance & asset budget gate: bundle splitting, progressive atlas streaming and strict CI budgets", "Performance",
  "scripts/bench, vite.config.prod.js, .github/workflows/ci.yml", "M", ["P01", "P02", "P03"],
  goal="Guarantee AAA boot speed, VRAM discipline and zero silent performance regressions via route-level code splitting, progressive asset streaming and blocking `--strict` CI benchmark gates.",
  read=["vite.config.prod.js", "scripts/bench/run-benchmark.mjs", "src/dev/performanceBudget.js", ".github/workflows/ci.yml"],
  do=["Configure `vite.config.prod.js` manual/dynamic chunks so the Main Menu & Lobby boot payload stays under a strict KB budget (`< 2 s` interactive) while TensorFlow, Map Editor and match atlases load lazily on demand.",
      "Enforce era-isolated (`classic` 1950s vs `2050`) and per-faction progressive atlas loading (`P02`) with hard VRAM budget assertions (`<= 256 MB` per active faction): a 1950s match never downloads 2050 atlases, `10x3` `aircraft-carrier` atlases (`NV11`/`N05`) load strictly on maps with a sea (`P02`: `0 MB` on `Land` maps), a 2050 match loads `c-2050-*` wheeled/tracked/winged Syndicate sprites (`SY01`-`SY18`, `CU02`) and `n-2050-*` props (`CU03`-`CU04`) only when needed with zero superseded `c-*` pod sprites in match VRAM, and `GV10`/`EX13`/`AU09` War Chronicle plates & voice clips stream lazily per Act across all 45 Chronicle panels (`26 + 19`).",
      "Upgrade `.github/workflows/ci.yml` to run `npm run bench -- --strict` plus per-era bundle-size, Chronicle-media & atlas-size budget checks that fail CI on regressions."],
  gate="CI fails on synthetic budget breach and passes on master; PR reports initial JS gzipped KB, cold-menu TTI and VRAM budget table.")
J("QA01", "End-to-end smoke test", "Quality", "tests/e2e", "S", ["GM02", "F06"], goal="Playwright: boot, start skirmish, issue orders, force win via cheat, back to menu.", gate="Runs in CI.")
J("QA02", "Simulation regression suite", "Quality", "tests/sim", "S", ["AI08"], goal="Fixed-seed AI vs AI matches must match recorded hashes.", gate="Runs in CI.")
J("EM08", "Emotion balance test", "Quality", "tests/balance", "M", ["EM03", "EM05", "EM06", "AI08"], read=[EMO, "src/ai/headless/HeadlessMatchRunner.js"],
  goal="Emotions make battles richer without deciding them. Tune the numbers in `emotions.json` in the real game until the targets in section 5 hold.",
  do=["The headless harness (AI08) works out fights itself instead of using `CombatSystem`. Add a battle mode that runs the real combat and emotion systems.",
      "Run the battles of section 5 in it, with emotions off and on, at least 200 seeds each, 20 or more for 100 against 100.",
      "Also run infantry against vehicles and UN Containment Command, Non-Aligned Liberation Front and Geneva Energetics Commission against each other at equal cost."],
  gate="Equal armies win 45% to 55%; at most a third of a side runs at once in an equal fight; at most 10% of fighting time is lost to panic; table in the PR and the new numbers on the page.")
J("QA03", "Balance report", "Quality", "tests/balance", "M", ["AI08", "ST-ALL", "GM19"], goal="Compare units at equal cost and measure faction performance across 50 AI matches.", read=["docs/work-queue/certification.md"], do=["Run the paired 1v1 schedule in the real simulation. Reuse the schedule in R12 for 2050."], gate="Publish per-faction denominators, map and matchup splits, side bias and reproducible outliers for the R10/R12 balance check.")
J("QA06", "Match length test", "Quality", "tests/balance", "M", ["AI07", "AI08", "B10", "EC23"], goal="A normal match against one opponent lasts two hours or more, climbs a tier about every 30 minutes and still ends. Tune research costs, build times and amounts until it does.", decisions=["Q72", "Q73"],
  do=["Run at least 20 computer matches at full speed with the real economy on 256x256 maps, and record when each tier opens, when the first fight and the end come, and how many never end.", "AI08's own limit of 20 game minutes was only for proving that the harness works. Give this test a limit of 4 game hours."],
  gate="Median match 2 to 3 hours; tier 2, 3 and 4 at about 30, 60 and 90 minutes; first fight within 15 minutes; no match without an end at 4 hours. Table in the PR.")
J("QA04", "Browser compatibility", "Quality", "tests", "S", ["QA01"], goal="Chrome, Firefox, Safari, Edge smoke runs.", gate="Results table.")
J("QA05", "Playtest feedback & replay-bundle export kit and structured playtest checklist", "Quality", "src/ui, docs, scripts", "S", ["R01", "E07"], decisions=["Q82", "Q84"],
  goal="Build the local in-game playtest feedback + replay export kit and structured playtest protocol so human playtest findings can be gathered cleanly for Markus's v1.0.0 sign-off without blocking autonomous R10 runs (Q84).",
  do=["Add an in-game 'Export Playtest Feedback' modal on the Results and Pause screens bundling structured ratings/notes, build-stamp provenance and the current match `.replay.json` (`E07`) into one local downloadable `.playtest.json` file (zero network calls per `Q82`).",
      "Write `docs/playtest-checklist.md` (5-person session script covering onboarding, 2-hour pacing, UI clarity and faction feel) plus a small `scripts/triage-playtest.mjs` CLI summarizing downloaded `.playtest.json` bundles into markdown findings."],
  gate="Playwright test exports a `.playtest.json` bundle at match end with 0 network requests, and `triage-playtest.mjs` summarizes sample bundles cleanly.")
J("QA07", "SDLC reliability: deterministic command fuzzer and simulation invariant property suite", "Quality",
  "tests/fuzz", "M", ["E03", "E06", "E07", "EC18"],
  goal="Catch edge-case crashes, state desyncs and resource accounting bugs automatically by fuzzing the deterministic simulation with tens of thousands of seeded random and adversarial command sequences.",
  read=["src/core/CommandSystem.js", "src/core/SaveLoad.js", "src/core/ReplaySystem.js"],
  do=["Build a seeded property-based command fuzzer issuing 50,000+ mixed commands across multi-faction 1950s and 2050 worlds (simultaneous capture + sell + lethal hit, rapid unpack/cancel, mine/seep depletion mid-load, fuel & `EC30` crystal-fuel starvation, `EC24` town free/billed/cut-off switches, `C10` Splinter Missile 24-dart splits & `AB22` crystal cleanup, `AB13` wire-guided LOS breaks, `AB19` Computing Truck/battery toggles, `GM10` 3-tower full-load cuts, `NV11` carrier deck slot reservation, `<50% HP` flight-deck closure & sinking mid-flight plane diversion, `Q80`/`EX11` asteroid `steel`+`copper` seam spawning across land/water/cliff/bridge borders & cargo-jet parachute shootdowns, `CU01` concurrent `sabotage-team` 60 s switch-off + Engineer `bypass rig` + building destruction, `EX18` town reclamation/sea-lane blockade transitions, `growMap` shifts, disconnect/save/reload mid-tick).",
      "Assert world invariants every N ticks: zero uncaught exceptions, zero `NaN`/`Infinity` entity coordinates or velocities, zero negative stockpiles or NaN smog/emotions/sickness caps (`AB20`), deterministic Splinter dart, asteroid-seam & parachute target ordering, no orphaned dock/pad/carrier-deck/line reservations, and exact `hashSimState` equality across uninterrupted run vs mid-run save/reload vs replay playback.",
      "Add a fast seeded fuzz smoke pass to CI and a deep nightly/local mode (`npm run test:fuzz`)."],
  gate="50,000-command fuzz run passes with 0 invariant violations and 100% save/load/replay hash equivalence; reproducible seed reporter tested.")
J("QA08", "SDLC endurance: 4-hour 8-player and growing-map campaign soak, memory-leak and frame-pacing gate", "Quality",
  "tests/soak, scripts/bench", "M", ["P03", "QA06", "CM02", "GM19"], decisions=["Q72"],
  goal="Certify that 2-to-4-hour 8-player matches (512x512) and 4-mission growing-map campaigns (up to 1024x1024) suffer zero memory leaks, pool exhaustion or late-game tick-time collapse.",
  read=["src/dev/benchmarkRunner.js", "src/ecs/ObjectPool.js", "src/scenes/GameScene.js"],
  do=["Build an automated soak harness (`npm run test:soak`) running accelerated 4-game-hour 8-AI matches on `512x512` maps, 3 sequential `growMap` transitions across 4 missions (128 -> 256 -> 512 -> 1024 tiles per side), and 25 repeated `MainMenu -> GameScene -> Results` scene cycles.",
      "Measure heap retention post-GC warmup, active ECS entity/projectile/decal pool high-water marks, DOM event listener count (`EventListenerManager`), GPU texture count and p50/p95/p99 tick ms.",
      "Enforce `< 5%` post-warmup heap growth, zero leaked listeners/textures on scene exit, and p99 sim tick within budget."],
  gate="Soak report in PR shows flat post-warmup memory curve across 4 game hours and 25 scene transitions with all thresholds green.")
J("QA09", "SDLC visual regression & viewport matrix suite (1280x720 to ultrawide, 100%-125% UI scale, 1950s & 2050 skins)", "Quality",
  "tests/e2e, .github/workflows", "M", ["QA01", "UI01", "UI02", "UI03", "UI10", "UI11", "UI30", "UI31", "UI32", "UI33", "UI35", "UI36", "UI37", "M27", "GA-U22", "GA-U23", "GB-U24", "GB-U25", "GC-U22", "GC-U23"],
  goal="Prevent UI clipping, overlapping HUD blocks, broken faction skins or missing sprite placeholders across supported desktop viewports and UI scales.",
  read=["docs/design-system/hud-layout.md", "docs/design-system/screen-flows.md", "docs/design-system/accessibility.md"],
  do=["Build a Playwright E2E visual & layout assertion suite covering every `DS21` screen (`Main Menu`, `Skirmish Setup` in both `1950` & `2050` eras, `Campaign`, `Chronicle & Codex` player `CM08`, `Lobby`, `Settings`, `Loading`, `Match HUD`, `Pause`, `Results`, `?debug=ui`, `?debug=roster`) across `1280x720`, `1920x1080` and `2560x1080`, at `100%`, `112.5%` and `125%` UI scale across all faction HUD skins (`UNCC`/`NALF`/`GEC` and 2050 `NCZM`/`ERF`/`GOS`).",
      "Start a real seed 1 temperate skirmish for each faction and inspect the visible builder, mobile-mine and mine-truck after loading. On 28 Dec 2026 the UNCC mine and truck were flat blue rectangles labelled by internal ID with no console error. Assert resolved era and faction atlas frames on the live sprites and capture the first playable frame. Fail on placeholder shapes even when textures report no error. Remove one frame in a test fixture to prove detection. Repeat for 2050 in R12.",
      "Assert zero bounding-box overlaps or viewport clipping, >= 70% playable battlefield area at `1280x720` (`DS09`), zero fallback error textures, and zero console/page/WebGL errors."],
  gate="Playwright matrix suite runs green in headless Chromium and uploads diff artifacts on failure.")
J("QA10", "SDLC accessibility & colour-blind certification gate (DS22 compliance)", "Quality",
  "tests/a11y", "S", ["QA09", "UI09", "UI12", "UI29", "UI33", "UI34", "AU07"],
  goal="Automate verification of every DS22 accessibility guarantee: WCAG AA contrast, keyboard-only navigation, colour-blind modes, reduced motion and audio peak limiting.",
  read=["docs/design-system/accessibility.md", "docs/design-system/colour-tokens.md", "docs/design-system/audio-language.md"],
  do=["Run automated contrast & ARIA/focus checks across all DOM screens and all 3 faction skins (`>= 4.5:1` body text, `>= 3.0:1` controls/icons, visible `2px` focus rings).",
      "Execute a 100% mouse-free keyboard-only E2E walkthrough (`Tab`, `Arrows`, `Enter`, `Esc`, hotkey rebind conflict swap/cancel, `CM08` War Chronicle panel/act navigation and `EX13` Panel 3.5 truth-or-silence choice modal).",
      "Verify `Deuteranopia`, `Protanopia`, `Tritanopia` and `High-Contrast Symbols` modes render redundant team numbers/pip shapes, resource icons, Cherenkovite tier overlays and pale-blue UN turret-band markers, `Reduced Motion` halts camera shake/flashes/pulses and switches `CM08` spinning newspapers/maps to clean static fades, and master audio limiter clamps match + `AU09` Chronicle peaks at `<= -1.0 dBFS`."],
  gate="Automated a11y certification suite passes with 0 WCAG AA or DS22 violations; colour-blind simulation screenshots in PR.")
J("QA11", "SDLC content certification: automated playthrough of Tutorial and all 12 campaign missions", "Quality",
  "tests/campaign", "M", ["CM05", "CM06", "CM07", "UI14"], decisions=["Q45", "Q60"],
  goal="Guarantee that the interactive Tutorial and every mission across all three 4-mission campaigns can be completed from start to finish without soft-locks, broken triggers or impassable map seams.",
  read=["docs/expansion-2050/storyboard-1950-first-war.md", "docs/expansion-2050/campaign-scripts-1950-first-war.md", PEOPLE, "docs/work-queue/decisions.md"],
  do=["Build an automated headless + browser playthrough suite executing every step of the Tutorial (`UI14`) and all 12 missions, campaign by campaign (`CM05` UNCC *The Red Ring* -> `CM06` NALF *Our Ground* -> `CM07` GEC *The Clean-Up*, each into the same zero-hour finale), carrying each campaign's saved base state, ranked veterans and 25% capped stockpiles across its map, which doubles three times (up to `1024x1024`).",
      "Verify every objective win/fail branch across the story arc (`CM10` Marsa Zarqa evacuations, squad-only starts outside the gate, compass-aided night photography of cold furnaces, film-roll courier to Cairo, `CM09` UN-band wipe-off, `C10`/`AB22` Splinter Missile supply-line cleanup, `EC24` free-light-to-first-bill switchboard, the UN's railway guns and both Front cooling stations held until 04:01:05, and Geneva's `RING LOAD ABOVE LIMIT` override, all three winning into the `04:01:05` zero-hour catastrophe), `CM03` base-damage fail-safes, `3-tile` builder passability across every `growMap` seam, and all 28 `CM08` Act I-V panel IDs across the three perspectives, including 4.5b and 4.5c. Follow docs/work-queue/certification.md for the visibility and event-order tests."],
  gate="Automated runner completes Tutorial + all 12 campaign missions with 0 soft-locks or console errors; per-mission timing & carry-over summary table in PR.")
J("QA12", "SDLC security, CSP hardening, untrusted file sanitisation and SBOM supply-chain gate", "Quality",
  "tests/security, index.html, src", "M", ["F16", "E10", "MP03", "LL01"], decisions=["Q39", "Q82", "Q83"],
  goal="Harden the browser client, untrusted file parsers and open-source dependency chain against XSS, prototype pollution, unsafe CSP directives and vulnerable or incompatible packages.",
  read=["index.html", "package.json", "src/core/SaveLoad.js", "src/map/mapFormat.js"],
  do=["Enforce a strict production Content-Security-Policy (no `unsafe-eval`, locked `script-src` and `object-src 'none'`, explicit `connect-src` allowing only the player-configured Colyseus server (`Q81`) and optional local/configured Ollama origin (`Q31`), with zero crash-reporting, analytics or telemetry endpoints per `Q82`).",
      "Audit and harden every untrusted data boundary (imported `.map.json`, `.save.json`, `.replay.json`, guest player names, lobby chat, Ollama JSON build-order responses) using `textContent` / safe DOM builders and null-prototype/schema-stripped JSON parsing against DOM XSS and `__proto__`/`constructor` pollution.",
      "Add CI dependency security & `MIT`-compatible licence compliance checks (`Q39`, `Q83`) plus CycloneDX SBOM generation on release builds."],
  gate="Security test suite passes XSS, prototype-pollution, oversized-payload and CSP violation tests; CI dependency & licence audit passes.")
J("QA13", "SDLC narrative, canon & two-era certification gate: no-pod/no-coil lint, 47-panel Chronicle sync and 2050 two-ending scenarios", "Quality",
  "tests/story, tests/e2e, scripts", "M", ["EX21", "CM08", "GV10", "AU09", "NV11", "SY18", "EX08", "EX11", "EX13", "EX18", "CU01", "CU05", "AI15"],
  goal="Automate story-canon, era-authenticity, two-era sprite role-sizing and 2050 scenario/two-ending verification so neither data, sprites, briefings nor scenarios can drift from Storyboard I and Storyboard II.",
  read=["docs/expansion-2050/storyboard-1950-first-war.md", "docs/expansion-2050/storyboard-2050-reclamation-war.md", "docs/expansion-2050/campaign-scripts-1950-first-war.md", "docs/expansion-2050/campaign-scripts-2050-reclamation-war.md", PEOPLE, "docs/gameplay/units-1950.md", "docs/expansion-2050/units-buildings-and-naval-2050.md"],
  do=["Add an automated CI canon & era compliance check (`npm run test:canon`) scanning `public/assets/data/*.json` (incl. `civilian-archetypes.json` and `campaign-characters.json`), campaign/scenario files, `CM11` cutscene/radio/newspaper & Interwar archive texts, Chronicle subtitles and generated encyclopedia text: enforce zero prohibited legacy faction/creature names, green-crystal names or legged vehicles; zero coils, lightning weapons, lasers, railguns, pods or protected red-cross emblems in `classic` 1950s defs (`AB20`, `GT12`, `TW13`, `CM12`); enforce that **The Young Chemist**, **The Child from the Roof** and **The Fisherman of Marsa Zarqa** remain unnamed in 1950s character records; in `2050` `GOS` (`factionC`) defs, verify all vehicles, aircraft, infantry, ships and buildings resolve to `c-2050-*` sprites (`SY01`-`SY18`, `GC-X01`-`GC-X22`, `GC-Y01`-`GC-Y23`, `CU02`, `EX08`) with zero pods, Voltaic coils, domes, hover skirts, airships, green crystal or wheeled razor-vein immunity (`SY06`), verify 2050 harvesters, refineries and silos resolve to cyan-blue Cherenkovite `*-2050-*` sprites, and verify `Q80` (`c-2050-superweapon`, `SY18` *Orbital Asteroid Drop*) replaces any leftover `Orbital Resonance Lance` defs; extend `tests/unit/unitSizes1950.test.js` into a two-era role-size `sprite.json` check covering every `*-1950-*`, `a-2050-*`, `b-2050-*`, `b-*`, `c-2050-*`, `n-2050-*` unit, aircraft, ship, `10x3` `aircraft-carrier` and `CU02`/`CU04` sprite against `getUnitRenderSpec(role)` (`size`, `density`, `displayScale`, `sizeFactor`); and enforce that the 2050 Chronicle cover tagline reads *\"Ninety-four years after the Station One catastrophe\"* (or *\"after the catastrophe\"*, rejecting *\"Ninety-four years after the first war\"*) and the two 2050 ending cards carry distinct IDs `2050-A` (*Tell the World*) and `2050-B` (*Keep it Quiet*).",
      "Verify Chronicle & Codex completeness (`CM08`, `CM12`, `EX21`): all 28 Storyboard I plates (`GV10`, incl. Panel 4.2's second picture *The Compass Changes Hands*) and all 19 Storyboard II plates (incl. Panel 3.3/3.4 carriers) + both Panel 4.4 ending plates (`EX13`) exist, all 24 `civilian-archetypes.json` archetypes and 57 `campaign-characters.json` records (34 First War + 23 Reclamation War) resolve valid portraits, garment-tint masks and `AU09`/`VO07` audio cues (`<= -1.0 dBFS`, non-overlapping subtitles), and preserve the recurring **empty chair**, **white coat**, **tea glass**, **compass**, **1954 dart**, and **Basel tin / `1956-B` / `2050-B`** codex cross-links.",
      "Run automated headless + browser playthroughs of all 4 Storyboard II 2050 Skirmish Scenario presets (`EX13`), executing `Primary Crater Convergence` through **both** Panel 3.5/4.4 `ERF` branches (*Ending `2050-A`* — *Tell the World*: all-channel strip broadcast, Captain Sadyk's Battery One ceases fire, two southern towns leave ERF -> three chairs in grey dust, compass settled north; *Ending `2050-B`* — *Keep it Quiet*: towns hold, all Mandate guns fire -> tin locked in `2050-B` steel locker, white coat over empty chair) plus cross-faction (`NCZM`/`GOS`) runs verifying profile inheritance of the latest persisted `ERF` choice (defaulting to `2050-B`)."],
  gate="`npm run test:canon`, two-era role-size sprite check, 47-panel Chronicle media/subtitle validation and all 4 2050 scenario playthroughs (including both ERF endings and NCZM/GOS profile inheritance) pass in CI with 0 violations or console errors.")

J("QA15", "SDLC hardcoded-data audit & single-source-of-truth config gate (plus Custom Rules JSON import)", "Quality",
  "public/assets/data, src/data, src/ecs/air, src/ai, src/ui, tests/data", "M", ["F08", "F20", "E10", "UI08", "EX01", "QA12"],
  goal="Make `public/assets/data/*.json` (and `EX20`'s `*-2050.json`) the single source of truth for game rules, stats, build orders, win conditions and era faction names — removing JS rule mirrors, dead legacy fields and hardcoded endpoints — plus an optional schema-validated Custom Rules JSON import in Skirmish Setup without building an inner-platform CRUD editor.",
  read=["public/assets/data/rules.json", "public/assets/data/factions.json", "src/data/schemaValidator.js", "src/ecs/air/AirUnits.js", "src/ai/buildOrders/buildOrders.js", "src/ui/skirmishSetupModel.js"],
  do=["Move `AIRCRAFT_SPECS` out of `src/ecs/air/AirUnits.js`, `DEFAULT_BUILD_ORDERS`/`DEFAULT_TECH_TIERS`/`DEFAULT_TIER2_TARGET_MS` out of `src/ai/buildOrders/buildOrders.js`, and `START_CREDIT_OPTIONS`/`DEFAULT_STARTING_CREDITS`/`WIN_CONDITIONS`/`FALLBACK_FACTION_NAMES` out of `src/ui/skirmishSetupModel.js` into `public/assets/data/*.json` (`units.json`/`units-2050.json`, `buildOrders.json`, `rules.json`, `factions.json`); delete dead legacy `\"startingCredits\": 5000` from `rules.json` (superseded by `startingResources` recipes per `EC01`).",
      "Key `factions.json` display names and colours by `era` (`classic` vs `2050`) and move faction trait multipliers such as `supply.fuelEfficiency` onto faction definitions so runtime modules stop branching on literal faction IDs or names.",
      "Add a blocking CI config audit (`npm run test:config-audit`) checking non-test, non-`src/dev` runtime modules for duplicated stat/catalog tables, `DEFAULT_*`/`FALLBACK_*` mirrors of JSON data, literal faction-name branches and hardcoded `ws://`/`http://` endpoints outside `Q81`/`Q31` settings; add negative tests verifying missing or malformed `public/assets/data/*.json` fails loudly with an explicit error screen (zero silent fallback to demo values).",
      "Add an optional **Import Custom Rules JSON** button in Skirmish Setup (`UI08`) validated by `schemaValidator.js` + `QA12` sanitization (null-prototype/no-XSS/range checks): show a `'Custom rules'` badge, stamp the override hash into saves, replays and lockstep lobby headers (`E10`, `MP01`) for history integrity, and allow one-click reset to default `rules.json`."],
  gate="Zero JS mirrors of `public/assets/data/*.json` remain in `AirUnits.js`, `buildOrders.js` or `skirmishSetupModel.js`; `rules.json` drops `startingCredits`; `npm run test:config-audit` passes in CI; missing/malformed JSON fails loudly; Custom Rules JSON import round-trips and stamps save/replay hashes.")

J("QA16", "SDLC duplicate-concept consolidation, SARIF-grouped fault register, metamorphic propagation & anti-regression ratchet", "Quality",
  "public/assets/data, src/data, src/game, src/ecs, src/ui, src/theme, scripts/audit, tests/data", "M", ["QA15", "F19", "P04"],
  goal="Extend `QA15` from isolated hardcoded-value extraction into a loopable duplicate-concept consolidation and drift-prevention gate — eliminating structural Connascence of Value and Connascence of Meaning across JSON contracts, ECS rules, theme tokens and player settings while preserving intentional bounded-context and historical-snapshot boundaries.",
  read=["public/assets/data/rules.json", "src/data/dataValidation.js", "src/game/resources.js", "src/game/matchState.js", "src/ecs/ResourceComponents.js", "src/ecs/supply/fuel.js", "src/theme/colors.js", "src/ui/settingsStore.js"],
  do=["Contract-first & Expand-and-Contract consolidation (`triage_status = \"consolidate\"`): consolidate the 10-resource ontology (`name` + compact HUD `shortName`, `kind`, `tier`, `valuePerLoad`, `fieldAmount`, `regrows`, `requiresMine`, `pollutionPerLoad`), `smogTiers`, `farmTiers`, `tradeRatios` (`DEFAULT_TRADE_RATIO`/`REFINERY_TRADE_RATIO`/`DEPOT_TRADE_RATIO`), `maxPollution`, `cleanGridBonusThreshold`, `energyConversion` (`burnDieselForDirtyEnergy`/`synthesizeCleanEnergy`), `startingUnits` (`STARTING_UNIT_LOADOUT`), and `economy.baseStockRadius` (`20`, distinct from `supply.baseRadius` `5`) into `public/assets/data/rules.json` + `rules.schema.json`; derive `COMMODITY_IDS`/`MINEABLE_RESOURCE_IDS`/`ENERGY_IDS`/`RESOURCE_IDS`, `unit.schema.json`/`building.schema.json` `costs` keys, and pure `src/game/resources.js` / `src/game/matchState.js` helpers from validated `rules.json`, removing diverged shadow `RESOURCE_LABELS` (`\"Steel\"` vs `\"Rolled Steel\"`, `\"Diesel\"` vs `\"Crude Diesel\"`, `\"Copper\"` vs `\"Copper & Tubes\"`, `\"Plastics\"` vs `\"Polymer Plastics\"`, `\"Helium\"` vs `\"Wellhead Helium\"`), `SMOG_TIERS`, `FARM_TIERS`, `STARTING_UNIT_LOADOUT`, dead `\"resource\"`/`RESOURCE_ID`, `ResourceEconomyUI` single-currency `credits: 1000` shadow state, `gameData.js` `placeholderShape` `tileSize = 24` divergence and `|| 48`/`?? 48` fallbacks (`PlacementGhost.js`, `RefineryDockQueue.js`, `BuildingDamageSystem.js`), `ResourceNodeComponent` legacy `\"green\"`/`1000`/`25` defaults, and `FuelComponent`/`SupplySourceComponent` shadow literals (`LOW_FUEL = 0.25`, `radius = 3`, `fillSeconds = 10`). Keep `src/theme/colors.js` (`DS03`/`DS27`) as the canonical presentation colour owner referenced by ID (removing conflicting hexes in `rules.json` `resources.{concrete,steel,copper}.color` and `factions.json`). Complete Expand-and-Contract unification of `OllamaConfig.js` (`host: \"http://127.0.0.1:11434\"` -> `settingsStore.js` `advisor.endpoint` `\"http://localhost:11434\"`, `Q31`), in-match hotkeys (`KeyU` unpack, stances, camera bookmarks -> `DEFAULT_HOTKEYS`), `cit.audio.settings.v1` (`audioSettings.js`), and `InputConfig.js` localStorage preferences (dropping dead touch-detection paths ruled out by `Q36`/`UI16`) into `cit.settings.v1` with one-way legacy backfill.",
      "Layered scanner & SARIF-grouped fault-register baseline (`scripts/audit/duplicate-concepts.mjs`, `npm run test:concept-audit`): combine glossary-normalized identifier tokenization (`camelCase`/`snake_case`/`kebab-case` splitting + abbreviation/synonym map, excluding trivial structural literals `0`/`1`/`-1`), structural/AST clone & value-set matching (`jscpd` Types 1–3 across JS, JSON schemas and generated docs), fallback-operator scanning (`??`, `||`, default params on canonical keys), and semantic schema/pipeline diffing (`src/data/schemas/*.schema.json` vs `classic`/`2050` data tables and `roster_1950.py` outputs). Emit one grouped cluster row per concept with SARIF-equivalent fields (`cluster_id` & `partialFingerprints` anchored on normalized concept key + rule ID rather than line numbers or timestamps, `canonical_target` `locations[0]`, `duplicate_locations` `relatedLocations`, `triage_status`, `divergence_state` with `aligned`/`diverged` + connascence `strength * degree * locality`, and `baseline_state`: `new` | `unchanged` | `updated` | `absent`) checked against version-controlled `tests/data/concept-audit-baseline.json` (keeping transient scan reports uncommitted). Record the five `intentional-separation` boundaries: (1) `classic` vs `2050` bounded-context tables (`units.json`/`buildings.json` vs `EX20` `*-2050.json`, zero conditional-sprawl merging), (2) `E10` hybrid `rulesHash` + `customRulesPatch` immutable historical snapshots on saves/replays/`CM01` carry-overs/`R05`/`R11` exports, (3) client-local `settingsStore.js` preferences vs deterministic lockstep `rules.json`, (4) independent `supply.baseRadius` (`5`, `FU01`) vs `economy.baseStockRadius` (`20`, `EC22`) knobs, and (5) `rules.json` simulation mechanics vs `src/theme/colors.js` WCAG-checked presentation tokens.",
      "End-to-end metamorphic UI-to-sink propagation + static def-use tracing (`tests/data/conceptPropagation.test.js`, `npm run test:propagation`): perturb every consolidated concept from `V1` to a non-trivial valid `V2` solely through its user-editable control — Skirmish Setup **Custom Rules JSON import** (`QA15`) for match rules and **`SettingsScreen` / `settingsStore.js`** for client preferences — asserting expected metamorphic relations across HUD labels/tooltips/colours, `schemaValidator` boundary checks, ECS simulation ticks (`MatchEconomy`, `SupplySystem`, `RepairSystem`, `PowerNetwork`, `HerdSystem`), AI/headless evaluators, audio/camera/input/Ollama wiring, and serialized `.save.json`/`.replay.json` snapshots (`E10`, plus verifying earlier `V1` saves remain historically invariant under later `V2` rule edits), paired with static def-use shadow-read checks and permanent retention of closed (`absent`) rows in the regression suite.",
      "Iteration 2+ anti-regression ratchets: fail CI whenever `baseline_state === \"new\"` > 0 or new clones appear against `master`; add an AST/ESLint check banning `??`/`||`/default-parameter literal fallbacks on canonical `rules.json` and `settingsStore.js` keys outside authoritative loaders/initializers (`gameData.js`, `settingsStore.js`) and `E10` migrations; forbid schema-contract weakening (`required` removal, `additionalProperties: true`, broad suppressions) as a repair strategy; and require characterization tests before refactoring legacy paths with bounded loop iterations."],
  gate="`npm run test:concept-audit` (`baseline_state = new` == 0, 0 diverged clusters) and `npm run test:propagation` (100% UI-to-sink `V1 -> V2` metamorphic relations and historical save/replay invariance) pass in CI alongside `npm run test:config-audit`, `npm run lint`, `npm run typecheck`, `npm run build` and `npx jest`.")

# ---------------------------------------------------------------- Release
J("QA17", "Keep players distinct across setup, combat, saves and reconnects", "Quality",
  "tests/e2e, tests/multiplayer", "M", ["GM19", "M42", "MP13", "MP11", "QA01", "E10"], decisions=["Q25", "Q32", "Q78"],
  goal="An opponent using your faction must never inherit your army, visibility or orders.",
  read=["docs/work-queue/certification.md"],
  do=["Exercise the player matrix in the built game and compare per-player state before and after resume. Include one deliberately misrouted order as a negative control.",
      "Run the classic suite in R10 and reuse it for the expansion in R12. Keep seeds, slot IDs, tick and first differing field with local failure output."],
  gate="All modes pass with no cross-player orders or private state leaks. The negative control fails for the intended owner mismatch.")
J("QA18", "Recover a campaign at the moment an objective changes", "Quality",
  "tests/campaign, tests/e2e", "M", ["QA11", "CM13", "E10"], decisions=["Q25", "Q60"],
  goal="A reload, skipped briefing or difficulty change must not cost progress or reveal another side's story.",
  read=["docs/work-queue/certification.md", "docs/expansion-2050/campaign-scripts-1950-first-war.md"],
  do=["Extend the QA11 runner with the interruption and finale cases in the certification guide. Test a duplicated event and a missing checkpoint field as negative controls.",
      "Expose the runner to QA14 without requiring expansion data in the classic run."],
  gate="Uninterrupted and restored runs agree at the same tick, each reward and unlock occurs once, both negative controls are detected and all three viewpoints pass.")

J("R01", "Production build and hosting", "Release", "deployment", "S", ["F06"], decisions=["Q40", "Q85"], goal="Auto-deploy every merge to master to GitHub Pages (Q40, Q85).", gate="GitHub Actions workflow builds and deploys master to GitHub Pages; live URL.")
J("R02", "Versioning and changelog", "Release", "repo", "S", ["F06"], goal="Semver tags and a changelog from PR titles.", gate="First tag.")
J("R03", "Licence and attribution", "Release", "repo", "S", ["F02"], decisions=["Q39", "Q83"], goal="MIT LICENSE file (Q83) and third-party open-source notices.", gate="MIT LICENSE present at repo root and third-party notices verified.")
J("R04", "Landing page", "Release", "site", "S", ["R01", "DS26"], goal="Landing page with screenshots, play button, controls.", gate="Live.")
J("R05", "Crash and error diagnostics bundle (local export only)", "Release", "src", "S", ["R01"], decisions=["Q82"],
  goal="Capture uncaught runtime/sim errors and recent ring-buffered diagnostics locally with a one-click JSON download and zero network submission (Q82).",
  do=["Record uncaught exceptions, WebGL context-loss events, build-stamp provenance and the last N command/tick log entries strictly in local memory/IndexedDB with zero personal data and zero outbound network requests.",
      "Expose a 'Download Diagnostics JSON' action in Settings and the error-recovery modal so a player can save and share a report file only if they choose."],
  gate="Unit and Playwright tests trigger a synthetic error, verify 0 outbound network requests and validate the downloaded diagnostics JSON schema.")
J("R06", "SDLC release pipeline: staging/canary preview deploys, build-stamp provenance and one-click rollback", "Release",
  ".github/workflows, vite.config.prod.js, src/ui", "S", ["R01", "R02", "F20"], decisions=["Q40", "Q85"],
  goal="Separate staging verification from live player traffic with immutable build artifacts, visible build-version provenance and instant tag rollback on GitHub Pages.",
  read=[".github/workflows/ci.yml", "vite.config.prod.js"],
  do=["Stamp deterministic build provenance (`semver`, short git SHA, build UTC date) at build time into the Main Menu footer, `?debug=1` overlay, `R05` local diagnostics bundle and `E10` save/replay headers.",
      "Configure GitHub Actions release promotion (`Q40`, `Q85`): PRs build isolated preview artifacts verified by Playwright smoke check (`QA01`), merges to `master` auto-deploy continuously to production GitHub Pages, semver git tags (`v1.0.0`, `v2.0.0`) archive immutable Gold Master release artifacts, and a documented `rollback` workflow Dispatch redeploys any prior semver tag to GitHub Pages in under 2 minutes."],
  gate="Workflow dry-run produces stamped build artifact, runs post-build smoke check and verifies rollback script.")
J("R07", "SDLC delivery: immutable asset caching, Service Worker offline play and safe mid-match update prompt", "Release",
  "public, src, vite.config.prod.js", "M", ["R01", "P05", "UI20"], decisions=["Q36", "Q40"],
  goal="Deliver instant repeat loads, full offline single-player capability after first visit, and non-disruptive background version updates that never interrupt an active 2-hour match.",
  read=["vite.config.prod.js", "index.html", "src/scenes/GameScene.js"],
  do=["Configure content-hashed immutable asset filenames and a clean Service Worker + web app manifest precaching core code/data and caching streamed faction/biome atlases on demand so Skirmish, Campaign, Tutorial and Map Editor work offline.",
      "When a new release is deployed while a player is in `GameScene`, stage the update silently in the background and show a non-intrusive *Update ready — apply on Main Menu* banner only outside active combat, triggering an autosave (`UI20`) before reload if accepted."],
  gate="Playwright test loads game once, switches browser context `offline: true`, reloads and plays a skirmish match with 0 network errors; mid-match update deferral test passes.")
J("R08", "SDLC multiplayer deployment: hardened Colyseus container, TLS reverse-proxy config, /healthz & graceful match drain", "Release",
  "game-server, .github/workflows", "M", ["MP10", "MP12", "R02"], decisions=["Q33", "Q81"],
  goal="Ship a production-hardened self-hosted deployment package and operator runbook for the Node/Colyseus multiplayer server with zero-data-loss restarts.",
  read=["game-server/package.json", "game-server/index.js"],
  do=["Provide a minimal non-root production `game-server/Dockerfile`, `docker-compose.prod.yml` with TLS/WSS reverse-proxy config, strict CORS origin allowlist, `/healthz` liveness/readiness endpoint and `/metrics` observability endpoint (active rooms, connected clients, tick-relay histogram, desync count).",
      "Handle `SIGTERM`/`SIGINT` graceful drain: stop new room creation, broadcast a server-maintenance warning to active matches, trigger coordinated `MP11` client match saves so players can resume after restart, and exit cleanly.",
      "Document deployment, attaching any custom `wss://` domain / reverse proxy / Cloudflare Tunnel (`Q81`), capacity sizing, TLS renewal and incident recovery in `docs/multiplayer-ops.md`; run all container `/healthz`, `/metrics` and `SIGTERM` drain gates locally in CI with no paid cloud secrets."],
  gate="Container healthcheck, `/metrics` output and graceful SIGTERM active-room save-and-drain integration test all pass.")
J("R09", "SDLC documentation & community launch kit: generated faction encyclopedia, player manual and press kit", "Release",
  "docs, site, scripts", "S", ["R03", "R04", "ST-ALL", "CM08"], decisions=["Q39"],
  goal="Publish an always-accurate player manual, data-generated 1950s/2050 unit & building encyclopedia, open-source contributor guide and press screenshot kit alongside the landing page.",
  read=["docs/VISION.md", "docs/gameplay/units-1950.md", "docs/gameplay/buildings-1950.md", "docs/expansion-2050/units-buildings-and-naval-2050.md", "scripts/docs-site/pages.js"],
  do=["Build a static generator script producing the Player Manual (controls, 8-commodity + clean/dirty power/smog logistics, strip-mine/oil-rig/power-line/railway handbook, `NV11`/`N05` aircraft carrier deck rules, `EC24` town contracts & `EC30` crystal-fuel rules, `Q80`/`EX11` `Orbital Asteroid Drop` ore-crater mining, `CU01`/`CU03` Sabotage Teams, `bypass rigs` & coastal desalination plants, and `EX18` crystal-dependent towns) and a two-era Faction Encyclopedia (`1950s First War` `UNCC`/`NALF`/`GEC` and `2050 Reclamation War` `NCZM`/`ERF`/wheeled-tracked-winged `GOS`) directly from `units.json`, `buildings.json` and `rules.json` so stats never drift from balance patches.",
      "Add `CONTRIBUTING.md`, architecture overview (`ECS`, lockstep determinism, HD PBR sprite pipeline) and custom map/replay sharing instructions (`Q39`).",
      "Add a press-kit media manifest with reproducible `game-check` high-DPI screenshots across all 3 factions and biomes."],
  gate="Docs generator runs cleanly in build, CI test verifies encyclopedia numbers match `public/assets/data/*.json`, and links check passes with 0 broken links.")
J("R10", "SDLC Gold Master gate: Release Candidate (v1.0-rc) end-to-end certification and go-live checklist", "Release",
  "scripts/release, docs", "M",
  ["R05", "R06", "R07", "R08", "R09", "QA03", "QA04", "QA05", "QA06", "QA07", "QA08", "QA09", "QA10", "QA11", "QA12", "QA15", "QA16", "QA17", "QA18", "NV11", "P04", "P05", "P07"],
  decisions=["Q84", "Q85"],
  goal="Final automated Gold Master certification gate tying every build, determinism, balance, 4-hour soak, UI/a11y, 12-mission campaign, security, config-audit, duplicate-concept, cross-browser, playtest-export kit and multiplayer ops gate into one repeatable v1.0.0 release sign-off.",
  read=["docs/VISION.md", "docs/work-queue/house-rules.md", "docs/expansion-2050/storyboard-1950-first-war.md"],
  do=["Create `scripts/release/verify-gold-master.mjs` (`npm run release:verify`) executing and aggregating pass/fail evidence across: lint/typecheck (`F20`), unit/sim/fuzz suites (`QA02`, `QA07`), 1950s role-size sprite & `NV11` carrier `sprite.json` certification (`unitSizes1950`), single-source-of-truth config audit (`QA15`: `npm run test:config-audit`), duplicate-concept SARIF baseline ratchet & metamorphic UI-to-sink propagation (`QA16`: `npm run test:concept-audit && npm run test:propagation`), strict performance & bundle/VRAM budgets (`P05`), 45%-55% faction balance & 2-hour pacing (`QA03`, `QA06`), 4-hour soak (`QA08`), viewport/skin visual matrix (`QA09`), `DS22` accessibility (`QA10`), Tutorial + 12-mission campaign (`QA11`), 1950s canon/no-coil/no-red-cross verification, `GT12` open-dome set-pieces and 28-panel Storyboard I Chronicle (`CM08`/`GV10`/`AU09`) completeness, security/CSP/SBOM (`QA12`), `QA05` local playtest-export kit, offline Service Worker (`R07`) and multiplayer server load/drain (`MP12`, `R08`).",
      "Fail closed on QA17 player isolation, QA18 campaign continuity and missing classic evidence per docs/work-queue/certification.md. Require zero open P0/P1 issues, verify `VISION.md` goals `V1`-`V8` in a clean-room production build across Chrome, Firefox, Safari and Edge (`QA04`), and output a signed `release-manifest.json` ready for Markus's manual human playtest sign-off and `v1.0.0` semver tag approval (`Q84`, `Q85`)."],
  gate="`npm run release:verify` exits 0 on the release candidate commit and produces a complete green certification report.")
J("R11", "SDLC LiveOps: local post-match balance export, hotfix branch workflow and save-compatibility regression loop", "Release",
  "src, scripts/release, docs", "S", ["R10", "E10"], decisions=["Q39", "Q82"],
  goal="Sustain post-launch AAA quality across v1.0.x patches and the v2.0 2050 Expansion rollout with zero-network local balance-summary exports, automated save/replay compatibility checks and a fast hotfix workflow.",
  read=["src/core/SaveLoad.js", "docs/VISION.md"],
  do=["Remove all outbound telemetry/crash network submission (`Q82`). Instead let players and testers export local anonymised post-match / batch balance summary JSON files (`era`: `classic` vs `2050`, active win modes `GM06`-`GM10`/`GM17`, faction matchup, win condition, duration, tier reach timestamps, `2050-A`/`2050-B` scenario summary and crash/desync code) with zero network traffic, and provide an offline aggregation script turning exported JSON files into balance-drift tables (`QA03`/`QA06`).",
      "Define and script the `hotfix/*` patch release workflow: reproduces bug with regression test, runs `E10` golden save/replay compatibility corpus so live players' multi-hour saves never break, verifies `R06` staging smoke test, and publishes patch changelog (`R02`)."],
  gate="Tests verify 0 outbound telemetry/crash network calls in all modes, validate exported local balance-summary JSON & offline aggregator output, and verify hotfix E10 save compatibility.")
J("R12", "SDLC 2050 Expansion ('Cherenkovite Century') Gold Master & cross-era certification gate (v2.0-rc)", "Release",
  "scripts/release, tests/balance, docs", "M",
  ["R10", "QA13", "QA14", "QA16", "QA17", "NV11", "SY18", "EX05", "EX06", "EX07", "EX08", "EX10", "CU01", "CU03", "CU05", "EX18", "EX21", "AI15"],
  decisions=["Q85"],
  goal="Certify the standalone 2050 Reclamation War expansion (`NCZM`, `ERF` and wheeled/tracked/winged `GOS`) to the same AAA Gold Master standard as v1.0.0 without regressing the 1950s base game.",
  read=["docs/expansion-2050/README.md", "docs/expansion-2050/storyboard-2050-reclamation-war.md", "docs/expansion-2050/units-buildings-and-naval-2050.md"],
  do=["Create `scripts/release/verify-2050-expansion.mjs` (`npm run release:verify:2050`) aggregating: `QA13` canon/no-pod/47-panel Chronicle, two-era role-size `sprite.json` & two-ending scenario certification, `QA14` automated play-through of all 12 2050 campaign missions (`EX15`-`EX17`), `QA15` single-source-of-truth config audit across both `classic` and `2050` JSON tables, `QA16` cross-era duplicate-concept & bounded-context separation verification (`classic` vs `2050` schemas, zero new clones/shadow fallbacks, cross-era metamorphic propagation), 50-match 2050 AI vs AI balance (`NCZM`, `ERF`, `GOS` within 45%-55% win rate across Land and Coastal/Islands maps exercising `SY06` tracked-vs-wheeled razor-vein rules, `EX02` Ion Storms, `EX05` Orca Air Wing, `NV11`/`N05` aircraft carriers, `CU01`/`CU03` sabotage/bypass-rigs/desalination, `EX18` crystal-dependent towns/blockades, and `Q80`/`EX11` *Orbital Asteroid Drop* mine creation + White Cargo Jet parachute drops), `P05` era-isolated VRAM/bundle budgets (confirming archived `c-*` pod atlases never load in 2050 matches) and `E10` cross-era save/replay forward-migration checks.",
      "Repeat QA17 in 2050. Re-run `npm run release:verify` (`R10`) in the same pipeline to prove zero regressions to the 1950s base game and 12-mission campaign, then emit a signed `release-manifest-2050.json` for Markus's `v2.0.0` tag approval — removing the `'Preview'` badge from the `'2050'` era toggle (`Q85`)."],
  gate="`npm run release:verify:2050` and `npm run release:verify` both exit 0 with green 1950s + 2050 balance, VRAM, save-migration and canon reports.")

# ---------------------------------------------------------------- Design system
DS = lambda id, title, size, deps, goal, do=(), decisions=(): J(id, title, "Design system", "docs/design-system, src/theme", size, deps, goal=goal, do=do, decisions=decisions,
                                                               gate="Page added to docs/design-system with examples; Markus approves by merging the PR; dependent rows start after that.")
DS("DS01", "Mood board and visual pillars", "S", [], "One page: 3 visual pillars, 12-20 reference images (described, not copied), what the game must never look like.", decisions=["Q01", "Q09", "Q10"])
DS("DS02", "Faction identity sheets", "S", ["DS01"], "Per faction: silhouette language, shape motifs, materials, colour, strengths and weaknesses, sample names.", decisions=["Q02", "Q04", "Q05", "Q53", "Q06"])
DS("DS03", "Colour tokens", "S", ["DS02"], "UI palette, faction primaries, 8 team colours, status colours (health, power, credits), all checked for colour-blind safety.", decisions=["Q51"])
DS("DS04", "Typography", "S", ["DS01"], "Display and UI fonts (open licence), size scale, numerals for counters.")
DS("DS05", "Spacing, borders, radius, elevation tokens", "S", ["DS03"], "Token set for panels and controls.")
DS("DS06", "Icon style and base icon set", "M", ["DS03"], "Grid, stroke, fill rules; icons for move, attack, stop, guard, sell, repair, power, credits, deploy, capture.")
DS("DS07", "Cursor style", "S", ["DS06"], "Cursor rules and the full cursor list.")
DS("DS08", "Buttons and controls", "S", ["DS05"], "Primary, secondary, tab, toggle, slider, dropdown with hover/pressed/disabled/focus.")
DS("DS09", "HUD layout", "M", ["DS08"], "Resource bar, minimap, sidebar/command card, selection panel, alerts at 1280, 1920 and ultrawide.", decisions=["Q11"])
DS("DS10", "Build cameo and production tile", "S", ["DS09"], "Cameo size, progress overlay, queue count, ready, disabled, low power, hotkey label.")
DS("DS11", "Selection and health visuals", "S", ["DS03"], "Selection rings by size class, health bars, group numbers, rank pips, hover.")
DS("DS12", "World feedback visuals", "S", ["DS11"], "Move/attack markers, waypoint and rally lines, placement ghost, range circles.")
DS("DS13", "Unit art spec", "M", ["DS02", "DS03"], "Pixels per tile, camera angle, facings, light direction, outline, shadow, team-colour mask, silhouette per class, idle/move/fire/death animations and frame counts.", decisions=["Q09", "Q10", "Q52"])
DS("DS14", "Building art spec", "M", ["DS13"], "Footprint grid, build-up stages, damage states, active animations, team colour, cameo framing.")
DS("DS15", "Terrain art spec", "M", ["DS13"], "Tile size, autotile rules, biomes, resource field look, cliffs, water, shroud look.", decisions=["Q07", "Q21", "Q41"])
DS("DS16", "Effects language", "S", ["DS13"], "Muzzle flashes, projectiles, explosion sizes, smoke, fire, debris, colour coding by weapon class.")
DS("DS17", "Motion and animation timing", "S", ["DS08"], "UI transition timings, easing, build/sell animation lengths.")
DS("DS18", "Audio language", "S", ["DS02"], "UI sound palette, voice tone per faction, alert priorities, music moods.", decisions=["Q37", "Q38"])
DS("DS19", "Gameplay feel targets", "S", ["DS01"], "Input-to-acknowledgement under 100 ms, unit acceleration and turn feel, camera speeds, zoom steps, game speeds.", decisions=["Q26"])
DS("DS20", "Unit roles and balance framework", "M", ["DS02"], "Armour and weapon classes, damage matrix, cost/time curves, DPS-per-cost targets, counter chart.", decisions=["Q49", "Q15", "Q16", "Q18"])
DS("DS21", "Screen flows and wireframes", "M", ["DS09"], "Main menu, skirmish setup, lobby, settings, loading, pause, results.")
DS("DS22", "Accessibility rules", "S", ["DS03"], "Contrast, colour-blind modes, UI scale, remappable keys, reduced motion.")
DS("DS23", "Logo and title screen art direction", "S", ["DS02"], "Wordmark direction and title screen composition.")
DS("DS24", "Theme tokens in code", "S", ["DS05", "DS17"], "src/theme exports tokens for DOM and PixiJS.")
DS("DS25", "Component gallery (?debug=ui)", "S", ["DS24", "DS10", "DS11", "DS12"], "Every component and state in one debug page.")
DS("DS26", "Design system docs site", "S", ["DS25"], "docs/design-system published with the build.")
# DS28 is taken: the page docs/design-system/in-play-menus.md has that number without a job of its own.
DS("DS27", "Resources, farms, mines and energy: look and rules", "S", ["DS03", "DS09", "DS15", "DS20"],
   "One page for the resource set in rules.json: six commodities, clean and dirty energy, mobile mines, Farms, trading and smog.",
   do=["Colour-blind-safe colours, shapes and 24x24 icons (DS06) for each resource, energy kind and smog.",
       "How a strip mine and its seams (HM06), a diesel seep, wheat, pasture, livestock and wild herds look on the ground, and how much each tier yields.",
       "The smog tiers and their haze, the trade rates, and cost ranges per role and faction.",
       "Take the rules from src/game/resources.js; where Markus said otherwise on 26 Dec 2026 (sizes, crystals without a mine, a mobile mine that unpacks on a seam instead of a Mine building, metal truck), his words win."],
   decisions=["Q01", "Q07", "Q08", "Q16", "Q59"])
J("DS-OK", "Design system sign-off", "Design system", "milestone", "-",
  ["DS%02d" % i for i in range(1, 27)],
  goal="Markus reviews DS01-DS26 and signs off; that is recorded in `CLOSED`. Every graphics row and interface row depends on this.",
  gate="All DS rows approved.")

# ---------------------------------------------------------------- Roster (graphics + stats rows per unit/building)
# Preserves all existing GA-/GB-/GC-/SA-/SB-/SC- U01..U16 & B01..B14 ids so merged PRs on master stay Done,
# while units follow the original Command & Conquer (Tiberian Dawn) under our own three factions:
#   Faction A (a-*) = UN Containment Command (UNCC)
#   Faction B (b-*) = Non-Aligned Liberation Front (NALF)
#   Faction C (c-*) = Geneva Energetics Commission (GEC), named after its design sheet and the 16 units already built
#   Neutral   (n-*) = Wild Visceroids, which nobody controls (Q66), and civilians
# Markus, 26 Dec 2026: "No mutants" and "No gdi nod and forgotten". test_queue_tool.py checks it.
UNITS = [
    ("builder", "Builder vehicle (deploys into HQ)", "vehicle"),
    ("harvester", "Harvester", "vehicle"),
    ("rifle", "Rifle infantry", "infantry"),
    ("rocket", "Anti-armour infantry", "infantry"),
    ("engineer", "Engineer", "infantry"),
    ("scout", "Scout vehicle", "vehicle"),
    ("apc", "Armoured transport", "vehicle"),
    ("light-tank", "Light tank", "vehicle"),
    ("main-tank", "Main battle tank", "vehicle"),
    ("artillery", "Artillery", "vehicle"),
    ("aa", "Anti-air vehicle", "vehicle"),
    ("special-1", "Signature unit 1 (faction unique)", "vehicle"),
    ("special-2", "Signature unit 2 (faction unique)", "infantry or vehicle"),
    ("air", "Attack aircraft", "air"),
    # U15-U16 added for Q49 (about 16 units per faction), chosen by Markus on 19 Dec 2026
    ("heavy-tank", "Heavy assault tank", "vehicle"),
    ("bomber", "Bomber", "air"),
]

# Faction-specific C&C rosters (slots 1-16 keep existing U01-U16 / B01-B14 ids; extras add missing classic C&C units/buildings).
FACTION_UNITS = {
    "A": [
        ("builder", "UNCC Mobile Construction Vehicle (MCV)", "vehicle", []),
        ("harvester", "UNCC Cherenkovite Harvester", "vehicle", []),
        ("rifle", "UNCC Minigunner", "infantry", []),
        ("rocket", "UNCC Rocket Soldier", "infantry", []),
        ("engineer", "UNCC Engineer", "infantry", ["Q47"]),
        ("scout", "UNCC Hum-vee", "vehicle", []),
        ("apc", "UNCC Armoured Personnel Carrier (APC)", "vehicle", []),
        ("light-tank", "UNCC Light Escort Tank", "vehicle", []),
        ("main-tank", "UNCC Medium Tank", "vehicle", []),
        ("artillery", "UNCC Mobile Artillery", "vehicle", []),
        ("aa", "UNCC Mobile Rocket Launch System (MLRS)", "vehicle", []),
        ("special-1", "UNCC Heavy Siege Rail Tank", "vehicle", []),
        ("special-2", "UNCC Mobile Rig / Command Support Vehicle", "vehicle", []),
        ("air", "UNCC Orca VTOL Assault Craft", "air", ["Q12"]),
        ("heavy-tank", "UNCC Mammoth Tank", "vehicle", []),
        ("bomber", "UNCC Heavy Orca Tactical Bomber", "air", ["Q12"]),
        None, None, None, None,  # U17-U20 were undrawn combat units; the 1950s roster replaced them
    ],
    "B": [
        ("builder", "NALF Mobile Construction Vehicle (MCV)", "vehicle", []),
        ("harvester", "NALF Cherenkovite Harvester", "vehicle", []),
        ("rifle", "NALF Chem Warrior", "infantry", []),
        ("rocket", "NALF Flamethrower Infantry", "infantry", []),
        ("engineer", "NALF Engineer", "infantry", ["Q47"]),
        ("scout", "NALF Buggy", "vehicle", []),
        ("apc", "NALF Armoured Assault Transport", "vehicle", []),
        ("light-tank", "NALF Light Tank", "vehicle", []),
        ("main-tank", "NALF Raider Medium Tank", "vehicle", []),
        ("artillery", "NALF Mobile Artillery", "vehicle", []),
        ("aa", "NALF Recon Bike", "vehicle", []),
        ("special-1", "NALF Stealth Tank (Ezekiel's Wheel)", "vehicle", []),
        ("special-2", "NALF Flame Tank", "vehicle", ["Q15"]),
        ("air", "NALF Apache Attack Helicopter", "air", ["Q12"]),
        ("heavy-tank", "NALF Devil's Fist Heavy Tank", "vehicle", []),
        ("bomber", "NALF Banshee / Stealth Flying-Wing Bomber", "air", ["Q12"]),
        None, None, None, None, None, None,  # U17-U22, the same
    ],
    "C": [
        ("builder", "GEC Mobile Coil Foundry (MCV)", "vehicle", []),
        ("harvester", "GEC Crystal-Siphon Harvester (harvests Cherenkovite)", "vehicle", []),
        ("rifle", "GEC Shock Trooper (lab-security rifleman with arc carbine)", "infantry", []),
        ("rocket", "GEC Arc-Lance Trooper (anti-armour)", "infantry", []),
        ("engineer", "GEC Engineer (captures, repairs & salvages wrecks)", "infantry", ["Q47"]),
        ("scout", "GEC Tracked Recon Skiff", "vehicle", []),
        ("apc", "GEC Domed Troop Carrier (firing ports)", "vehicle", []),
        ("light-tank", "GEC Arc Light Tank", "vehicle", []),
        ("main-tank", "GEC Coil Tank", "vehicle", []),
        ("artillery", "GEC Arc-Lobber Artillery (lobs crystal shells)", "vehicle", []),
        ("aa", "GEC Sky-Coil Flak Track", "vehicle", []),
        ("special-1", "GEC Heavy Siege Coil", "vehicle", []),
        ("special-2", "GEC Mobile Shield & Capacitor Relay", "vehicle", []),
        ("air", "GEC Twin-Duct Gyrocopter", "air", ["Q12"]),
        ("heavy-tank", "GEC Dreadnought (tracked twin-coil heavy tank)", "vehicle", []),
        ("bomber", "GEC Rigid Airship Bomber", "air", ["Q12"]),
        None, None, None, None,  # U17-U20, the same
    ],
}

# Two eras. Markus, 27 Dec 2026: "Please keep the existing units for part two/the expansion but read the story and update the unit list
# to better reflect the timeline proposed", then on units and buildings: "please don't try to make the units and buildings match the
# existing ones, it is more important that they match the time and the factions and their philosophy but leaning also on realism".
# So U01-U16 and the buildings drawn first are the 2050 set. What each side has in the 1950s base game is in roster_1950.py:
# rows GA-V01.. and SA-V01.. (units), GA-W01.. and SA-W01.. (buildings).
NAMES_2050 = {"A": ("UNCC", "NCZM"), "B": ("NALF", "ERF"), "C": ("GEC", "GOS")}

FACTION_BUILDINGS = {
    "A": [
        ("hq", "UNCC Construction Yard", []),
        ("power", "UNCC Power Plant", ["Q16"]),
        ("power-adv", "UNCC Advanced Power Plant", ["Q16"]),
        ("refinery", "UNCC Cherenkovite Refinery", []),
        ("barracks", "UNCC Barracks", []),
        ("factory", "UNCC Weapons Factory", []),
        ("radar", "UNCC Communications Center (radar & air strike call)", []),
        ("repair", "UNCC Repair Facility", ["Q46"]),
        ("tech", "UNCC Tech Center / Research Lab", []),
        ("turret", "UNCC Guard Tower", []),
        ("aa-site", "UNCC Advanced Guard Tower (ground & anti-air missiles)", []),
        ("wall", "UNCC Sandbag Wall", []),
        ("airfield", "UNCC Helipad", ["Q12"]),
        ("superweapon", "UNCC Advanced Communications Center (Ion Cannon superweapon)", ["Q14"]),
        ("silo", "UNCC Cherenkovite Silo", []),
        ("concrete-wall", "UNCC Concrete Wall & Gate", []),
    ],
    "B": [
        ("hq", "NALF Construction Yard", []),
        ("power", "NALF Power Plant", ["Q16"]),
        ("power-adv", "NALF Advanced Power Plant", ["Q16"]),
        ("refinery", "NALF Cherenkovite Refinery", []),
        ("barracks", "NALF Barracks", []),
        ("factory", "NALF Airstrip (vehicles delivered by cargo plane)", []),
        ("radar", "NALF Communications Center (radar)", []),
        ("repair", "NALF Repair Facility", ["Q46"]),
        ("tech", "NALF Cybernetics Lab (tech centre)", []),
        ("turret", "NALF Gun Turret", []),
        ("aa-site", "NALF SAM Site (pop-up surface-to-air missile bunker)", ["Q12"]),
        ("wall", "NALF Chain-Link Fence & Concrete Wall", []),
        ("airfield", "NALF Helipad", ["Q12"]),
        ("superweapon", "NALF Missile Bunker (Nuclear Strike superweapon)", ["Q14"]),
        ("silo", "NALF Cherenkovite Silo", []),
        ("obelisk", "NALF Obelisk of Light (high-power laser defence tower)", []),
    ],
    "C": [
        ("hq", "GEC Construction Yard (domed central laboratory)", []),
        ("power", "GEC Power Plant (dynamo sphere)", ["Q16"]),
        ("power-adv", "GEC Crystal Reactor (advanced power; leaks Cherenkovite on destruction)", ["Q16"]),
        ("refinery", "GEC Cherenkovite Refinery", []),
        ("barracks", "GEC Barracks", []),
        ("factory", "GEC Vehicle Factory", []),
        ("radar", "GEC Signal Mast (radar)", []),
        ("repair", "GEC Repair Bay (repairs & recycles captured vehicles)", ["Q46"]),
        ("tech", "GEC High-Voltage Research Lab (tech centre)", []),
        ("turret", "GEC Arc Turret", []),
        ("aa-site", "GEC Flak & Coil Nest (anti-air defence)", ["Q12"]),
        ("wall", "GEC Wall & Gate", []),
        ("airfield", "GEC Gyro Pad (helipad)", ["Q12"]),
        ("superweapon", "GEC Resonance Storm Spire (arc storm superweapon)", ["Q14"]),
        ("silo", "GEC Cherenkovite Silo", []),
        ("spore-tower", "GEC Spore & Resonance Tower (heavy Cherenkovite-cloud / arc defence)", []),
    ],
}

NEUTRAL_UNITS = [
    ("visceroid", "Wild Visceroid (small and merged large Cherenkovite creature)", "creature", []),
    ("civilian", "Civilians (villagers & technicians around neutral buildings)", "infantry", []),
]

# Asked for by Markus on 26 Dec 2026; they come last, so that no existing id moves.
for _fk, _name in (("A", "UNCC"), ("B", "NALF"), ("C", "GEC")):
    FACTION_UNITS[_fk] += [("food-harvester", f"{_name} Food Harvester (wheat and animals)", "vehicle", []),
                           ("mine-truck", f"{_name} Metal Truck (mine to refinery)", "vehicle", []),
                           ("mobile-mine", f"{_name} Mobile Mine (unpacks on a metal seam)", "vehicle", [])]
    # None keeps B17 free: it was a Mine building until Markus made the mine a vehicle, and the farm keeps its id.
    FACTION_BUILDINGS[_fk] += [None, ("farm", f"{_name} Farm (wheat, then livestock)", [])]
# Added for Oil Rigs, Offshore Barges & Petrochemical Tech (Markus, 26 Dec 2026: Q68, Q69).
# Appended after existing entries so no prior unit or building id shifts (farm stays B18, petrochem is B19).
for _fk in ("A", "B", "C"):
    FACTION_UNITS[_fk] += [
        ("oil-rig", "Mobile Drilling Rig (unpacks on an onshore oil seep)", "vehicle", ["Q68"]),
        ("offshore-oil-rig", "Offshore Amphibious Rig (wheeled/pontoon barge; unpacks on a marine oil seep)", "vehicle", ["Q68"]),
        ("tanker-barge", "Amphibious Tanker Barge (wheeled/pontoon; offshore oil rig to refinery)", "vehicle", ["Q68"]),
    ]
    FACTION_BUILDINGS[_fk] += [
        ("petrochem", "Petrochemical Plant (plastics cracking & oil rig technologies)", ["Q69"]),
    ]
# Ships, naval yard and pier (Markus, 27 Dec 2026: "We need ships as well and a pier and a naval yard"). Appended last, so no id moves.
SHIP_NAMES = {
    "A": ["UNCC Patrol Gunboat", "UNCC Landing Ship", "UNCC Flak Frigate", "UNCC Battle Cruiser"],
    "B": ["NALF Torpedo Boat", "NALF Landing Barge", "NALF Raider Frigate", "NALF Rocket Cruiser"],
    "C": ["GEC Oerlikon Patrol Launch", "GEC Twin-Hull Landing Lighter", "GEC Fire-Control Frigate", "GEC Chemical-Rocket Cruiser"],
}
SHIP_ART = {
    "gunboat": ["3x1 tiles, the smallest ship: low and fast, one turret in front."],
    "landing-craft": ["5x3 tiles, flat and wide, with an open deck that visibly fits a builder. Animations: the bow ramp opens and closes; an empty and a loaded look."],
    "frigate": ["5x2 tiles, slim, with a mast and launchers that point at the sky, so it reads as the anti-air ship."],
    "cruiser": ["8x3 tiles, the biggest gun ship: several big turrets that turn on their own, so draw each turret as a separate part."],
}
DOCK_ART = {
    "naval-yard": ["6x4 tiles: 2 rows on the shore with halls and a crane, 2 rows in the water with a slipway and an open dock where a damaged ship lies during repair.",
                   "Draw it for each of the 4 shore directions. Active animations: crane, welding sparks."],
    "pier": ["2x6 tiles: the first 2 on land, the other 4 on piles over the water, with a deck that vehicles drive on, bollards and a small loading crane.",
             "Draw it for each of the 4 shore directions; water shows between the piles."],
}
for _fk, _name in (("A", "UNCC"), ("B", "NALF"), ("C", "GEC")):
    FACTION_UNITS[_fk] += [(_id, _ship, "ship", ["Q13"]) for _id, _ship in zip(SHIP_ART, SHIP_NAMES[_fk])]
    FACTION_BUILDINGS[_fk] += [("naval-yard", f"{_name} Naval Yard (makes and repairs ships)", ["Q13"]),
                               ("pier", f"{_name} Pier (loads and unloads)", ["Q13"])]
# Fuel for vehicles (Markus, 27 Dec 2026). Appended last, so no id moves.
for _fk, _name in (("A", "UNCC"), ("B", "NALF"), ("C", "GEC")):
    FACTION_UNITS[_fk] += [("supply-truck", f"{_name} Supply Truck (refuels vehicles in the field)", "vehicle", [])]
# Power lines (Markus, 27 Dec 2026). The rules are in docs/gameplay/power-and-transport.md; the game shows blue squares until this art lands.
POWER_ART = {
    "substation": ["2x2 tiles, low and open: transformers with porcelain insulators behind a fence, and a gantry where the wires arrive, at least 14 px above the ground.",
                   "Two looks: live with lit lamps as `idle`, and without power as `unpowered`, all lamps off."],
    "pylon": ["1x1 tile, tall and thin: a lattice mast with a cross arm. The game draws the wires itself, from 8 px left and right of the middle, 14 px up, so end the arm there.",
              "It is a target that enemies shoot, so it must read as a pylon at the smallest zoom. No build-up stages needed."],
}
for _fk, _name in (("A", "UNCC"), ("B", "NALF"), ("C", "GEC")):
    FACTION_BUILDINGS[_fk] += [("substation", f"{_name} Substation (carries power on)", []),
                               ("pylon", f"{_name} Pylon (holds high voltage wires)", [])]
# Railways (Markus, 27 Dec 2026). Tracks, pipes and undersea lines are drawn by the game (src/ui/kit/lineArt.js) and need no art row.
RAIL_ART = {
    "rail-station": ["3x2 tiles, low: a loading platform with a small crane and a shed. Tracks arrive from any side, so keep the edges open and leave a straight bed of rails through the middle.",
                     "Idle and loading looks. It needs no power."],
    "train": ["3x1 tiles: a short steam or diesel engine with one goods wagon behind it, in one picture. It drives both ways, so both ends may lead.",
              "Empty and loaded looks. A second, armoured look for UN Command's tier 3 upgrade.",
              "It sits on tracks 14 px apart, drawn by the game."],
}
for _fk, _name in (("A", "UNCC"), ("B", "NALF"), ("C", "GEC")):
    FACTION_BUILDINGS[_fk] += [("rail-station", f"{_name} Railway Station (trains load here)", [])]
    FACTION_UNITS[_fk] += [("train", f"{_name} Goods Train", "vehicle on rails", [])]
# Aircraft carriers (Markus, 27 Dec 2026: "I also want aircraft carriers"). Appended last, so no id moves. How they work is NV11.
SHIP_ART["aircraft-carrier"] = [
    "10x3 tiles, the biggest unit in the game: a long flat flight deck with the bridge on one side, so it can't be mistaken for the cruiser.",
    "Leave the deck empty in the sprite: the game puts the real planes on it. Mark the places where they stand and the start and landing point in the sprite's data.",
    "Animations: the aircraft lift goes down and up. A second look with a holed, smoking deck for when no plane can land."]
for _fk, _name in (("A", "UNCC"), ("B", "NALF"), ("C", "GEC")):
    FACTION_UNITS[_fk] += [("aircraft-carrier", f"{_name} Aircraft Carrier", "ship", ["Q13"])]
# Size against the unit's first 48-unit render (Markus, 26 Dec 2026). The new vehicles are measured against the first harvester.
ROLE_NOTE = {"food-harvester": "wheat and animals", "mine-truck": "hauls metal from mine to refinery", "mobile-mine": "unpacks on a metal seam",
             "oil-rig": "unpacks on an oil seep on land", "offshore-oil-rig": "drives into the sea and unpacks on an oil seep",
             "tanker-barge": "brings offshore oil to the refinery over sea and land", "supply-truck": "refuels vehicles in the field",
             "gunboat": "smallest warship", "landing-craft": "lands an army on a beach", "frigate": "anti-air ship", "cruiser": "biggest gun ship", "aircraft-carrier": "an airfield that sails",
             "train": "carries goods between bases", "rail-station": "trains load here", "substation": "carries power on", "pylon": "holds high voltage wires", "farm": "wheat, then livestock",
             "petrochem": "plastics and the oil rig technologies", "naval-yard": "makes and repairs ships", "pier": "loads and unloads"}
BARGES = ["offshore-oil-rig", "tanker-barge"]
UNIT_SCALE = {"builder": 3, "harvester": 1.5, "food-harvester": 1, "supply-truck": 1, "mine-truck": 2, "mobile-mine": 2,
              "oil-rig": 2, "offshore-oil-rig": 2, "tanker-barge": 2}
NEW_UNIT_ART = {
    "supply-truck": ["One tile, the size of the first harvester (1x), on wheels. It must read as the fuel truck at a glance: a tank body with hoses for diesel, or for Faction C a battery bank with cables, since its vehicles run on clean energy.",
                     "Animations: `refuel` (hoses or cables out), plus an empty and a full look."],
    "food-harvester": ["Same size as the first harvester (1x), so clearly smaller than the crystal harvester beside it.",
                       "A wide reaper bar in front for wheat and a slatted pen on the back for animals. Animations: `harvest`, plus an empty and a full look."],
    "mine-truck": ["Twice the size of the first harvester (2x): a heavy ore hauler with a deep open tipper and no digging gear, since the mobile mine digs.",
                   "Animations: `load`, `unload` (the tipper lifts), plus an empty and a full look with ore, not crystals."],
    "mobile-mine": ["Twice the size of the first harvester (2x): a tracked or wheeled digging rig with its bucket wheel or drill folded for the road. It is a harvester, not a building, so no walls or foundations.",
                    "Two forms: folded for driving, and unpacked on a seam with outriggers down. Animations: `deploy` (one way, it never packs up again, Q63), `dig`, plus an empty and a full store, and a spent look.",
                    "A metal truck must be able to pull up beside it to load."],
    "oil-rig": ["Twice the size of the first harvester (2x): a dieselpunk mobile drilling rig with a folding steel lattice derrick and walking-beam pumpjack.",
                "Two forms: folded for driving, and unpacked over a land diesel seep with stabiliser legs and pumping beam active. Animations: `deploy` (one way, Q63), `pump`, plus an empty/full tank indicator and optional wellhead helium separator module."],
    "offshore-oil-rig": ["Twice the size of the first harvester (2x): an amphibious drilling barge that drives into the sea and floats. Wheels or tracks and a hull, no hover skirts: nobody had those before 1959.",
                         "Two forms: travelling with its derrick folded, and unpacked on jack-up legs over a marine oil seep with a derrick and a flare. Animations: `deploy` (one way, Q63), `pump`, plus optional helium separator dome."],
    "tanker-barge": ["Twice the size of the first harvester (2x): an amphibious tanker on wheels or tracks carrying twin riveted crude-oil pressure tanks and spherical pressurized helium pods on its rear deck.",
                     "Animations: `move` (bow wave on water, dust on land), `load`, `unload`, plus empty and full gauge/pod visuals."],
}
# Footprints Markus set on 26 Dec 2026 (Q56); the repair bay follows, so that a builder fits
BIG_FOOTPRINTS = {"hq": "5x5", "factory": "5x5", "refinery": "4x4", "repair": "5x5"}

# Buildings every side needs, whose rules are shared: their stats rows stay SA-B18 and so on, and the 1950s drawing is a W row.
SHARED_BUILDINGS = ["farm", "petrochem", "naval-yard", "pier"]
ERA_1950 = ("It must look built between 1947 and 1956: rivets, cast steel, canvas, wood, glass tubes and dials. No smooth composite armour, "
            "missiles other than plain rockets and a wire-guided one, lasers, rail guns, VTOL, drones or screens.")

FACTIONS = [("A", "Faction A"), ("B", "Faction B"), ("C", "Faction C")]
GFX_IDS, STAT_IDS = [], []
# Faction C units first built with legs. Markus, 26 Dec 2026: no walking units, unless they are people. Rows NW01-NW14.
LEGGED = ["scout", "light-tank", "main-tank", "heavy-tank", "apc", "artillery", "aa", "harvester", "builder", "special-1", "special-2"]

for fk, fname in FACTIONS:
    fdeps = ["F12"] if fk == "C" else []
    for i, entry in enumerate(FACTION_UNITS[fk], 1):
        if entry is None:
            continue
        uid, uname, cls, uextra = entry
        extra = list(uextra)
        gid, sid = f"G{fk}-U{i:02d}", f"S{fk}-U{i:02d}"
        GFX_IDS.append(gid)
        set_2050, look = i <= 16, None
        if set_2050:
            gname = f"{uname.replace(*NAMES_2050[fk])} (2050 set)"
        else:
            name50, look = SHARED_1950[uid][fk]
            gname = uname = f"{NAMES_2050[fk][0]} {name50} ({ROLE_NOTE[uid]})"
        J(gid, f"{fname} graphics: {gname}", f"Graphics: {fname} units", f"art/{fk.lower()}/units/{uid}", "M",
          ["DS-OK", "F09"] + fdeps + (["SZ01"] + (["NW01"] if fk == "C" else []) if uid in NEW_UNIT_ART else ["SZ01"] if uid in SHIP_ART else []), decisions=extra,
          goal=f"Sprite art for {fname}'s {gname} ({cls}), graphics only, built with the Three.js WebGL HD PBR pipeline (`scripts/art/hd/`) following DS13 and the {fname} identity sheet (DS02).",
          do=["Facings per Q52 / HD pipeline (`scripts/art/hd/render-hd-units.mjs`); animations per DS13 (idle, move, fire, death; infantry also prone/die variants).",
              "Team-colour mask layer; shadow; consistent scale vs other units.",
              "Production cameo icon per DS10.", f"Register frames under sprite id `{fk.lower()}-{uid}` via the F09 pipeline (`npm run atlas`)."]
             + NEW_UNIT_ART.get(uid, []) + RAIL_ART.get(uid, [])
             + (SHIP_ART[uid] + ["It sails: bow wave and wake while moving, a gentle roll at rest, and a sinking animation instead of a wreck.",
                                 "A hull of its own per faction, never the same ship recoloured."] if uid in SHIP_ART else [])
             + (["It runs on the NW01 track base: no legs (Q54)."] if fk == "C" and uid in NEW_UNIT_ART and uid not in BARGES else [])
             + ([f"1950s look: {look} See docs/gameplay/units-1950.md.", ERA_1950] if look else []),
          gate=f"`?debug=roster` shows it beside the other {fname} units at every facing; silhouette reads at 100% and 50% zoom; screenshot in PR.")
        if set_2050:
            continue  # its numbers come with the 2050 edition (EX05-EX08)
        STAT_IDS.append(sid)
        J(sid, f"{fname} stats and config: {uname}", f"Stats: {fname} units", "public/assets/data/units.json", "S",
          ["DS20", "F08", "C02", "DS27"] + fdeps + (["NV01"] if uid in SHIP_ART else []), decisions=["Q49", "Q59"] + extra,
          goal=f"Data entry for {fname}'s {uname}: no art.",
          do=["Recipe cost per resource (`costs`), using only resources its tier has unlocked (Q59), build time, prerequisites, tier.", "HP, armour class, speed, turn rate, sight, movement class.",
              "Weapons (damage, rate, range, projectile, splash, targets) or abilities (deploy, harvest, capture, transport, stealth, C4, hijack...).",
              "Veterancy bonuses; voice set id; sprite id.", "One-line role and strong/weak-against text for the tooltip."]
             + (["It runs on tracks (Q54): tracked movement class, no legs, and no walker wording in names or tooltips."]
                if fk == "C" and uid in NEW_UNIT_ART and uid not in BARGES else [])
             + ([f"It is drawn at {UNIT_SCALE[uid]}x (SZ01) and takes its real room on the map (Q55): put its length and width in tiles in the data. A bigger vehicle carries more and drives slower."]
                if uid in UNIT_SCALE else [])
             + (["Movement class and armour `naval`, made in the naval yard; tier, size in tiles, cargo and bands from NV01 (docs/gameplay/ships-and-docks.md)."]
                if uid in SHIP_ART else [])
             + (["First numbers are in units.json (EC22). It is never ordered: a railway brings its train. Capacity and speed are under `lines` in rules.json."]
                if uid in RAIL_ART else []),
          gate="Schema valid; unit test spawns it and checks its role works (e.g. the transport loads, artillery outranges turrets); numbers sit inside DS20 cost/DPS targets.")
    for i, entry in enumerate(FACTION_BUILDINGS[fk], 1):
        if entry is None:
            continue
        bid, bname, bextra = entry
        extra = list(bextra)
        gid, sid = f"G{fk}-B{i:02d}", f"S{fk}-B{i:02d}"
        GFX_IDS.append(gid)
        now = NAMES_2050[fk][0]
        look = None
        if bid in SHARED_1950:
            name50, look = SHARED_1950[bid][fk]
            gname = bname = f"{now} {name50} ({ROLE_NOTE[bid]})"
        else:
            gname = f"{bname.replace(*NAMES_2050[fk])} (2050 set)"
            if bid in SHARED_BUILDINGS:
                bname = f"{now} {next(b['name'] for b in BUILDINGS_1950[fk] if b and b['covers'] == bid)} ({ROLE_NOTE[bid]})"
        J(gid, f"{fname} graphics: {gname}", f"Graphics: {fname} buildings", f"art/{fk.lower()}/buildings/{bid}", "M",
          ["DS-OK", "F09"] + fdeps, decisions=extra,
          goal=f"Building art for {fname}'s {gname}, graphics only, built with the Three.js WebGL HD PBR pipeline (`scripts/art/hd/`) per DS14 and DS02.",
          do=["Build-up stages, idle/active animation, damaged and heavily damaged states, destroyed rubble.",
              "Team-colour mask; footprint matches the stats row.", "Production cameo icon.", f"Register frames under sprite id `{fk.lower()}-{bid}` via `npm run atlas`."]
             + ([f"Footprint {BIG_FOOTPRINTS[bid]} tiles (Q56), with a door, dock or pad that visibly fits the biggest vehicle using it."] if bid in BIG_FOOTPRINTS else [])
             + DOCK_ART.get(bid, []) + POWER_ART.get(bid, []) + RAIL_ART.get(bid, [])
             + ([f"1950s look: {look} See docs/gameplay/buildings-1950.md.", ERA_1950] if look else []),
          gate="`?debug=roster` shows every state; footprint lines up with the grid; screenshot in PR.")
        if bid not in SHARED_BUILDINGS and bid not in SHARED_1950:
            continue  # its numbers come with the 2050 edition (EX05-EX08)
        STAT_IDS.append(sid)
        J(sid, f"{fname} stats and config: {bname}", f"Stats: {fname} buildings", "public/assets/data/buildings.json", "S",
          ["DS20", "F08", "B01", "DS27"] + fdeps + (["NV01"] if bid in DOCK_ART else []), decisions=["Q49", "Q59"] + extra,
          goal=f"Data entry for {fname}'s {bname}: no art.",
          do=["Recipe cost per resource (`costs`), using only resources its tier has unlocked (Q59), build time, prerequisites, tier, footprint.", "HP, armour, clean or dirty power use/output, emissions, sight.",
              "What it builds, stores or unlocks.", "Tooltip text."]
             + (["It stands on the coast: which tiles are land and which are water comes from NV01 (docs/gameplay/ships-and-docks.md). Naval yard: tier 1 on maps with a sea."] if bid in DOCK_ART else [])
             + (["First numbers are in buildings.json (EC21). Keep `powerRange`, `buildMenu` and the footprint; the price of a line is `lines` in rules.json."] if bid in POWER_ART else [])
             + (["First numbers are in buildings.json (EC22). Keep the footprint; the price of a track is `lines` in rules.json."] if bid in RAIL_ART else []),
          gate="Schema valid; tests check prerequisites and production lists.")

    # The 1950s base game, from roster_1950.py
    now, pre = NAMES_2050[fk][0], fk.lower()
    for i, u in enumerate(UNITS_1950[fk], 1):
        if u is None:
            continue
        uid, name, big = u["id"], f"{now} {u['name']}", u["like"] in ("builder", "harvester")
        gid, sid = f"G{fk}-V{i:02d}", f"S{fk}-V{i:02d}"
        GFX_IDS.append(gid); STAT_IDS.append(sid)
        J(gid, f"{fname} 1950s graphics: {name}", f"Graphics: {fname} units", f"art/units/{pre}-1950-{uid}", "M", ["DS-OK", "F09", "F18"] + fdeps,
          goal=f"The {name} of the 1950s base game ({u['cls']}, tier {u['tier']}), graphics only. {u['job']} Look: {u['look']} Real model: {u['basis']}.",
          read=["docs/gameplay/units-1950.md", "docs/design-system/faction-identity-sheets.md", "docs/design-system/unit-art-spec.md",
                "docs/expansion-2050/storyboard-1950-first-war.md"],
          do=[f"A new model and new sprites under the id `{pre}-1950-{uid}`, with `node scripts/art/hd/render-hd-units.mjs {pre}-1950-{uid}`. Facings, frames, team mask, shadow, size and pixel density come from the drawing spec `{u['like']}` (`src/data/roster1950.js` says which); a cameo per DS10.",
              "Design it from the look above and from real machines of the time, not from a 2050 unit. Never change, replace or delete a drawing that exists (`" + pre + "-<role>` is the 2050 set).",
              ERA_1950]
             + (["Loaded crystals glow blue (GT09), never green."] if uid == "harvester" else [])
             + (["Narrow raised tracks, no legs (Q54)."] if fk == "C" and u["cls"] == "vehicle" else []),
          gate=f"`?debug=roster` shows it at every facing beside the other 1950s {fname} units; silhouette reads at 100% and 50% zoom"
               + (f"; a match shows it in place of the shared `{u['covers']}`" if u["covers"] else "; it enters matches with its stats row") + "; screenshot in PR.")
        J(sid, f"{fname} stats and config: {name}", f"Stats: {fname} units", "public/assets/data/units.json", "S",
          ["F19", "DS20", "F08", "C02", "DS27"] + fdeps, decisions=["Q49", "Q59"],
          goal=f"Data entry for the {name} (`{uid}`, {u['cls']}, tier {u['tier']}): no art. {u['job']}",
          read=["docs/gameplay/units-1950.md"],
          do=["Recipe cost per resource (`costs`), using only resources its tier has unlocked (Q59), build time, prerequisites, tier.", "HP, armour class, speed, turn rate, sight, movement class, fuel use.",
              "Weapons (damage, rate, range, projectile, splash, targets) or abilities. An ability that has no code yet goes in as data and is named in the PR; the AB rows build them.",
              "Veterancy bonuses; voice set id; sprite id.", "One-line role and strong/weak-against text for the tooltip.",
              f"Balance by what the unit does, not by copying another side's number. {now} is allowed to lack things: see its section in the list."]
             + ([f"It is drawn at {UNIT_SCALE[uid]}x (SZ01) and takes its real room on the map (Q55): put its length and width in tiles in the data."] if big else []),
          gate="Schema valid; unit test spawns it for its own faction only and checks its role works; numbers sit inside DS20 cost/DPS targets.")
    for i, b in enumerate(BUILDINGS_1950[fk], 1):
        if b is None:
            continue
        bid, name, shared = b["id"], f"{now} {b['name']}", b["covers"] in SHARED_BUILDINGS
        gid, sid = f"G{fk}-W{i:02d}", f"S{fk}-W{i:02d}"
        GFX_IDS.append(gid)
        J(gid, f"{fname} 1950s graphics: {name}", f"Graphics: {fname} buildings", f"art/buildings/{pre}-1950-{bid}", "M", ["DS-OK", "F09", "F18"] + fdeps,
          goal=f"The {name} of the 1950s base game ({b['w']}x{b['h']} tiles, tier {b['tier']}), graphics only. {b['job']} Look: {b['look']} Real model: {b['basis']}.",
          read=["docs/gameplay/buildings-1950.md", "docs/design-system/faction-identity-sheets.md", "docs/expansion-2050/storyboard-1950-first-war.md"],
          do=[f"A new model and new sprites under the id `{pre}-1950-{bid}`, with `node scripts/art/hd/render-hd-buildings.mjs {pre}-1950-{bid}`. Footprint and headroom come from `src/data/roster1950.js`.",
              "Build-up stages, idle and active animation, unpowered, damaged and heavily damaged states, destroyed rubble, team-colour mask, and a cameo per DS10.",
              "Design it from the look above and from real buildings of the time, not from a 2050 building. Never change, replace or delete a drawing that exists (`" + pre + "-<role>` is the 2050 set).",
              "Give it a layout of its own: the outline, where the parts stand and the roof line must differ from the other two sides' building for the same job, not only the colours. Put the three side by side in the PR where the others are drawn.",
              "Any crystal in it (silo, refinery, lab, spill) is Cherenkovite and glows blue, as in the fields since GT09, never green.",
              ERA_1950] + DOCK_ART.get(b["covers"], [])
             + (["A door, dock or pad must visibly fit the biggest vehicle using it."] if b["covers"] in BIG_FOOTPRINTS else []),
          gate="`?debug=roster` shows every state; footprint lines up with the grid; it reads as this faction's at 50% zoom; screenshot in PR.")
        if shared:
            continue  # stats: the B row of the same building
        STAT_IDS.append(sid)
        J(sid, f"{fname} stats and config: {name}", f"Stats: {fname} buildings", "public/assets/data/buildings.json", "S",
          ["F19", "DS20", "F08", "B01", "DS27"] + fdeps, decisions=["Q49", "Q59"],
          goal=f"Data entry for the {name} (`{bid}`, {b['w']}x{b['h']} tiles, tier {b['tier']}): no art. {b['job']}",
          read=["docs/gameplay/buildings-1950.md"],
          do=["Recipe cost per resource (`costs`), using only resources its tier has unlocked (Q59), build time, prerequisites, tier, footprint.", "HP, armour, clean or dirty power use/output, emissions, sight.",
              "What it builds, weapons for defences, special effects. An effect that has no code yet goes in as data and is named in the PR; the AB rows build them.", "Tooltip text."],
          gate="Schema valid; tests check prerequisites, production lists and that only its own faction can build it.")

for i, (uid, uname, cls, uextra) in enumerate(NEUTRAL_UNITS, 1):
    gid, sid = f"GN-U{i:02d}", f"SN-U{i:02d}"
    GFX_IDS.append(gid); STAT_IDS.append(sid)
    J(gid, f"Neutral graphics: {uname}", "Graphics: Neutral units", f"art/n/units/{uid}", "M",
      ["DS-OK", "F09"], decisions=list(uextra),
      goal=f"Sprite art for Neutral {uname} ({cls}), graphics only, built with the Three.js WebGL HD PBR pipeline (`scripts/art/hd/`) following DS13.",
      do=["Facings per Q52 / HD pipeline; animations per DS13 (idle, move, attack/merge or flee, death).",
          "Shadow; consistent scale vs faction units.", f"Register frames under sprite id `n-{uid}` via the F09 pipeline (`npm run atlas`)."],
      gate="`?debug=roster` shows it beside faction units at every facing; screenshot in PR.")
    J(sid, f"Neutral stats and config: {uname}", "Stats: Neutral units", "public/assets/data/units.json", "S",
      ["DS20", "F08", "C02"], decisions=list(uextra),
      goal=f"Data entry for Neutral {uname}: no art.",
      do=["HP, armour class, speed, sight, movement class.",
          "Weapons/abilities (for Visceroids: roam near Cherenkovite, attack every faction, small-to-large merge, no taming (Q66); for civilians: unarmed behaviour).",
          "Sprite id; tooltip text."],
      gate="Schema valid; unit test spawns it and checks its neutral behaviour.")

# No walking machines (Markus, 26 Dec 2026): the 11 legged Faction C vehicles are rebuilt on tracks (Q54).
NW_PARTS = "scripts/art/hd/voltaic-parts.mjs"
NW_GROUP = "Graphics: Faction C units"
NW_NOTES = {
    "scout": "Keep the glass-fronted dome and the light arc prod. The lightest and smallest tracks of the set.",
    "light-tank": "Keep the domed turret and single arc barrel.",
    "main-tank": "Keep the side coil drums, domed turret and ringed barrel. The renderer already reports 2 clipped cells for this unit: fix that too.",
    "heavy-tank": "Keep the twin barrels and coil mast. The widest tracks of the set, so it reads heavier than the main battle tank.",
    "apc": "Keep the domed troop hull and porcelain viewports. Leave a visible rear hatch or ramp at ground level for infantry.",
    "artillery": "Keep the high-elevation brass arc-lobber. Replace the braced-leg look with the hull rocking back on its tracks during `fire`.",
    "aa": "Keep the tall sky-coil and the rotating twin discharge horns.",
    "harvester": "Keep the glowing vat and the extraction prongs; the `harvest` animation must still reach the ground.",
    "builder": "Keep the copper coil tower that unfolds in `deploy`. The hull settles onto the ground between its tracks during `deploy`, instead of bracing its legs.",
    "special-1": "Heavy Siege Coil: keep the towering triple-ringed spire and plasma core. Drop the names Strider and Walker.",
    "special-2": "Mobile Capacitor / Field Relay: keep its spinning coil parts. Drop the name Walker.",
}
J("NW01", "No walking machines: shared track base for Faction C vehicles", NW_GROUP, NW_PARTS, "S", ["DS-OK", "F09"], decisions=["Q54"],
  goal="One reusable track base that replaces the walker legs under Faction C's 11 legged vehicles. Markus, 26 Dec 2026: no walking units, unless they are people.",
  read=[NW_PARTS, "scripts/art/hd/render-hd-units.mjs", "docs/design-system/unit-art-spec.md",
        "Mock-up, column B Tracks: https://github.com/zvirb/comandind/blob/pr-screenshots/NW01/leg-replacement-options.png"],
  do=["Add `addTrackBase(THREE, parent, vm, { halfWidth, halfLength, height })`: two track pods with rounded ends, dark iron links, copper road wheels and ivory fenders, joined to the hull by a dark iron chassis. It fills the space the legs left, so the hull does not float above a gap.",
      "Add `animateTrackBase(base, anim, frameIdx)`: the links step along on `move` and stay still on `idle`.",
      "Keep it apart from Faction A's tanks, which also have tracks: narrow raised pods with copper wheels under a tall round dome, not wide slab skirts under a flat hull. Tracks are never team-coloured (DS13).",
      "Fit it to `c-main-tank` as the proof, but leave that unit's final sprites to its own row.",
      "Leave `addWalkerLegs` in place until NW14; the other models still import it.",
      "On Linux the renderer needs a `python` command with Pillow and numpy, and `CHROMIUM_EXECUTABLE_PATH` set to the installed Chromium."],
  gate="A test render of `c-main-tank` on the new base has no legs, no gap under the hull and 0 clipped cells, and reads apart from `a-main-tank` in solid black; screenshot at game size in the PR.")
J("NW02", "No walking machines: take walkers out of the design documents", NW_GROUP, "docs/design-system, docs/expansion-2050", "S", ["DS-OK"], decisions=["Q54"],
  goal="No document tells an agent to draw or build a legged machine, so legs can't come back in a later rebuild.",
  read=["docs/design-system/faction-identity-sheets.md", "docs/design-system/unit-art-spec.md", "docs/design-system/unit-roles-balance.md",
        "docs/expansion-2050/units-buildings-and-naval-2050.md"],
  do=["`grep -rniE \"walker|strider|legged|\\blegs?\\b|biped|tripod|quadruped|digitigrade\" docs/design-system docs/expansion-2050 docs/VISION.md` lists the places. Rewrite each one that describes a machine: 1950s Faction C vehicles run on tracks (Q54), and the 2050 GOS walkers become tracked vehicles of the same role.",
      "Keep people as they are: infantry still walk, run and go prone. Building supports and camera tripods may stay.",
      "Faction C stays the tall, ringed, domed faction. Replace 'daylight under the legs' with narrow raised track pods and copper road wheels as its silhouette cue, and say how that differs from Faction A's wide tracks.",
      "Carry the rules over, not only the words: heavy tracked vehicles still crush infantry (Q15), the turret still turns freely of the hull, and 2050 GOS vehicles keep crossing razor-veins without a penalty, now because of their raised tracks.",
      "Cover both storyboards, and add one line to `unit-art-spec.md`: no machine has legs."],
  gate="Every remaining match of that grep is a person, a building part or the new rule; list them in the PR.")
NW_IDS = []
for i, uid in enumerate(LEGGED, 3):
    uname = next(n for u, n, _ in UNITS if u == uid)
    nid = f"NW{i:02d}"
    NW_IDS.append(nid); GFX_IDS.append(nid)
    J(nid, f"No walking machines: rebuild Faction C {uname[0].lower() + uname[1:]} on the track base", NW_GROUP,
      f"{NW_PARTS}, scripts/art/hd/models/c-{uid}.mjs, art/units/c-{uid}, art/cameos/cameo-c-{uid}", "S", ["NW01"], decisions=["Q54"],
      goal=f"`c-{uid}` runs on tracks instead of walking. The rest of the unit keeps its current look.",
      do=[f"In `scripts/art/hd/models/c-{uid}.mjs`, replace `addWalkerLegs` and `animateWalkerLegs` with the NW01 track base, sized to this hull. Rewrite the comment at the top.",
          NW_NOTES[uid],
          f"Run `npm run render:units c-{uid}` and commit the new sprites and cameo. Sprite id, frame size and animation names stay the same.",
          "Compare it with the other Faction C vehicles: each role must still be told apart by its outline."],
      gate=f"`?debug=roster` shows `c-{uid}` with no legs in every facing and in idle, move, fire and death; the cameo matches; 0 clipped cells; outline reads at 100% and 50% zoom; before and after screenshot in the PR.")
J("NW14", "No walking machines: remove the leg code and add a check", NW_GROUP, f"{NW_PARTS}, tests", "S", ["NW02"] + NW_IDS,
  goal="The walker code is gone, and a test fails if a legged machine is added again.",
  do=["Delete `addWalkerLegs` and `animateWalkerLegs`.",
      "Add a Jest test that reads `scripts/art/hd/models/*.mjs` and fails if a model that is not infantry uses walker-leg helpers or calls itself a walker or strider. The infantry rig is allowed.",
      "Look at all 48 units in `?debug=roster` and rebuild any machine that still has legs."],
  gate="The test fails on a model with walker legs and passes on `master`; roster screenshot of all three factions in the PR.")

# New vehicle sizes and sharper renders (Markus, 26 Dec 2026)
SZ_GROUP = "Graphics: shared"
J("SZ01", "New vehicle sizes and sharper, more detailed renders: the pipeline", SZ_GROUP,
  "scripts/art/unitCatalog.js, scripts/art/hd, scripts/atlas, docs/design-system/unit-art-spec.md", "M", ["DS-OK", "F09"],
  goal="The renderer can draw units at the sizes Markus set and at a higher resolution. Markus, 26 Dec 2026: \"All builder units should be sized larger x3, harvesters X1.5, two harvesters, one for crystal mining (1.5x) and one for wheat/animals 1x, mining for metals 2x\", and \"re-renders them, and makes the renders even more detailed (higher resolution)\".",
  read=["Size picture: https://github.com/zvirb/comandind/blob/pr-screenshots/SZ01/new-sizes.png", "scripts/art/unitCatalog.js", "scripts/atlas/pack.js"],
  do=["Add a size factor per role to the unit catalogue: builder 3, crystal harvester 1.5, food harvester 1, metal truck 2, mobile mine 2, all others 1. The three new vehicles are measured against the first harvester. Frame, shadow area and anchor grow with it.",
      "Add a pixel density: art is drawn with 2 image pixels per game pixel and shown at half scale, so it stays sharp when zoomed in and on high-density screens. Never enlarge an old PNG: render again from the model.",
      "Raise the detail that the extra pixels can show: finer plates, bolts, hatches, grilles, wheels and wear in `materials.mjs` and shared parts. Outlines and roles must read as before at 50% zoom, and the outline stays 1 game pixel.",
      "Watch memory: a 300 px builder at density 2 needs about 250 MB for its colour frames alone. Trim empty edges, load only the factions in the match, and stay under 256 MB of unit textures per faction, masks included. If the builder can't fit, give it density 1 at its new size, which already has 3 times today's pixels across. Record what you chose.",
      "An atlas page is 2048 px. Check that the largest frame fits and that a unit can span pages.",
      "Update the size table and the pixel rules in DS13 (`unit-art-spec.md`)."],
  gate="Test renders of the Faction A builder, crystal harvester and main battle tank, old beside new, at 100% and at the closest zoom; texture memory per faction in the PR; `npm run atlas` passes.")
for sz, fk, fname, extra_deps in (("SZ02", "A", "Faction A", []), ("SZ03", "B", "Faction B", []), ("SZ04", "C", "Faction C", ["NW14"])):
    GFX_IDS.append(sz)
    J(sz, f"Re-render every {fname} unit at the new sizes and higher resolution", f"Graphics: {fname} units",
      f"scripts/art/hd/models/{fk.lower()}-*.mjs, art/units, art/cameos", "M", ["SZ01"] + extra_deps,
      goal=f"All {fname} units are rendered again, sharper and more detailed, with the builder at 3x and the crystal harvester at 1.5x.",
      do=["Add model detail where the higher resolution shows a flat or empty surface, most of all on the builder and the harvester, which are now seen large.",
          "Every unit of the faction that is on master, not only the first 16, so that the set matches; cameos too. The food harvester, metal truck and mobile mine come from their own rows.",
          "Keep the design, colours and outline of each unit."]
         + (["Starts after the walking machines are rebuilt on tracks (NW14), so no legs are rendered again."] if fk == "C" else []),
      gate="`?debug=roster` shows all units at every facing, sharp at the closest zoom, 0 clipped cells, inside the SZ01 memory limit; before and after screenshots at game size in the PR.")

# shared graphics
GSH = [
    ("GT01", "Terrain tiles: temperate biome", "Every base tile and transition per DS15.", ["Q21"]),
    ("GT02", "Terrain tiles: desert biome", "Second biome per Q21.", ["Q21"]),
    ("GT03", "Terrain tiles: winter biome", "Third biome if chosen in Q21.", ["Q21"]),
    ("GT04", "Props: trees, rocks, ruins, civilian structures", "Blocking and cosmetic props per biome.", []),
    ("GT05", "Cherenkovite crystal fields (green & blue) and Blossom Trees", "Green and Blue Cherenkovite crystal growth stages (12 density frames) plus pulsing Blossom Trees that vent spores, per DS15 and Q07/Q08, and the diesel seep. Strip mines are HM02.", ["Q07", "Q08"]),
    ("GT09", "Cherenkovite in the story's colours", "The crystal of the story glows blue (docs/expansion-2050/storyboard-1950-first-war.md, panels 1.1 and 1.2), and the fields that exist are green. Draw the fields that regrow in clear light blue and the rich ones in deep violet-blue, clearly apart in brightness and shape too, for players who can't tell the colours apart. Blossom Trees and their dust follow. Keep every frame, size and animation, and keep the green drawings in the repository. Check the resource colours in rules.json and docs/design-system/resources-economy.md: crystal must stay apart from diesel, clean energy and Faction A's blue. The code-drawn crystals, the map, the menus and the colour tokens are blue already (common `#4CB8FF`, rich violet-blue `#7B61FF`, 27 Dec 2026): match the sprites to them. Refineries, silos and harvesters that show green crystals are listed in the PR, not redrawn here.", ["Q07", "Q08"]),
    ("GT06", "Neutral buildings: Hospital, Bio-Research Lab, Oil Derrick & Civilian structures", "Classic C&C capturable tech buildings (Civilian Hospital, Bio-Research Lab, Oil Derrick, Church/houses/sandbagged outposts).", ["Q48"]),
    ("GT07", "Wheat, pasture, livestock and wild herds", "Wheat growing and cut, pasture, farm animals per tier and wild herds per biome, per DS27.", ["Q21"]),
    ("HM02", "Strip mine pit art", "Organic, variable-shape stepped open pits (min 12x12 up to ~20x28 canyons/basins) with benches, 1-3 wide haul ramps and haul roads, per biome (Q21), with steel, copper and concrete seams that stand out along the benches, and a worked-out bare-rock look for exhausted seams. Shape rules come from HM07.", ["Q21", "Q70"]),
    ("GT08", "Marine oil seeps and burning oil-slick hazard art", "Iridescent subsea marine oil slicks with bubbling gas plumes for offshore water bodies (HM08), plus multi-second burning oil-fire and burning water-slick loop animations when an active oil rig or loaded tanker barge is destroyed (EC16).", ["Q68"]),
    ("GV01", "Effects: muzzle flashes", "Per weapon class, per facing where needed.", []),
    ("GV02", "Effects: projectiles and trails", "Bullets, shells, rockets, missiles, energy if Q01 needs it.", []),
    ("GV03", "Effects: explosions small/medium/large", "Ground and air variants.", []),
    ("GV04", "Effects: smoke, fire and building damage", "Loops for damaged buildings.", []),
    ("GV06", "Effects: wakes, splashes and sinking ships", "Bow waves and wakes per ship size, shell splashes in water, and a sinking ship with foam and an oil patch that fades.", ["Q13"]),
    ("GV07", "Supply plane and fuel crate", "A cargo plane seen from above with its shadow, flying left and right, and a fuel crate with a parachute: falling, landed and nearly empty. They replace the shapes that src/ui/SupplyOverlay.js draws.", []),
    ("GV05", "Effects: wrecks and debris", "Vehicle wrecks, infantry deaths, rubble.", []),
    ("GV08", "Effects: sandstorm, snow, rain and overcast", "Weather for M15, light enough to play under: units and sides stay easy to tell apart. With small icons for the forecast.", []),
    ("GV09", "Effects: light at night", "For M16, B12 and C12: lit windows and yard lamps per building, the glow of a base from afar, shaded headlamps, the beam of the Searchlight Tower, a flare on its parachute, and firelight. Everything must also look right switched off.", []),
    ("GT10", "The five junctions", "For GM07: the rail junction, port, dam, oil terminal and radio station, each neutral or with a side's flag.", []),
    ("GT11", "Fuel depot, rail bridge and tunnel mouths", "For EC25 and EC26: the forward fuel depot empty to full, and the rail bridge and tunnel mouth whole and blown up.", []),
    ("GV15", "Effects: flares", "Markus, 27 Dec 2026: \"We need full animations\". For U28, AB17, AB18 and C12. Each flare as a full sequence: the shot from a pistol or a mortar, the rising spark with its thin trail, the burst, burning and burning out. White: hangs on a small parachute, swings, sheds sparks and leaves a crooked smoke trail, 20 and 30 seconds as a loop. Red: two falling stars. Green: three stars. By day red and green are a thick column of coloured smoke from a canister on the ground. A trip flare that jumps from its stake and burns on the spot. The pool of light on the ground, which flickers gently and moves with the flare. Also the soldier's and the vehicle hatch's muzzle spark. At least 3 versions each, simulated as in scripts/art/hd/fx.", []),
    ("GV16", "Effects: poison gas", "Markus, 27 Dec 2026: \"We need full animations\". For C18 and C10. Pale blue-grey and heavy, low on the ground, never green. The burst of a rocket and of a mortar shell, the hiss from a cracked tank, the spray of a hazmat trooper; then a cloud in three strengths that rolls, loops without a seam, leans in the wind, flows around walls, sinks into craters and thins out in shreds. Pieces that join to any shape, 4 versions each, with a soft drawn edge. At most 60% solid, so that units stay visible. Also small signs on soldiers: mask on, coughing. For C19 (Markus, the same evening: gas leaks that \"move like a wall\"): a jet that hisses from a crack, for walls, tanks and pipes; a building that bursts; and the wall itself, a steep rolling front as high as a man to a house wall, in 8 directions with ends and corners, that curls over at the top, splits round buildings and pours into pits. Three kinds that differ in shape as well as colour: crystal gas pale blue-grey, chlorine dull yellow in thick folds, town gas a faint shimmer near the ground that goes up in one flash. Soldiers who choke, stumble, fall and crawl, and are carried away, without blood.", []),
    ("GV17", "Effects: smog", "Markus, 27 Dec 2026: \"We need full animations\". For EC32. Smoke from the chimneys of dirty plants in four strengths, and banks that gather, drift, thin out and join to any shape: grey-brown haze, then yellow-brown and dense, dark near the ground at the last step. For day, dusk and night, where lamps get a small halo and fires a dull glow. A light tint for the whole map at each of the four steps. The picture of London in December 1952 is the model. Units and sides stay easy to tell apart at the thickest step.", []),
    ("GV18", "Effects: grass fires", "Markus, 27 Dec 2026: \"We need full animations\". For M32. The first spark and smoulder, a small fire, a running front of low flames that leans with the wind in 8 directions, corners and ends of the front, single tufts that flare up, dying embers, and the last thin smoke. Separate for grass, dry brush and ripe wheat, 4 versions each, joining without a seam. White-grey smoke that drifts low, glowing bits in the air, and firelight at night. Soldiers beating it out, foam on it, and rain putting it out with steam.", []),
    ("GV19", "Effects: bush fires", "Markus, 27 Dec 2026: \"We need full animations\". For M33. Brush burning below a tree, flames climbing the trunk, a crown that goes up at once, a wall of fire over several trees, burning branches that fall, a trunk that breaks, glowing trunks and ash afterwards. For broad-leaved, pine and dry desert trees, 3 versions each, over the tree pictures of RA02 without drawing the trees again. A tall leaning column of brown-black smoke that can be seen from far away, leaves that fly ahead burning, and an orange glow from below at night. Foam and rain put it out with steam.", []),
    ("GV20", "Effects: burning rubble and buildings on fire", "Markus, 27 Dec 2026: \"have burning rubble fly\". For C20 and C21. Burning pieces as 3D models that turn in the air, at least 8 kinds: pipes, sheet metal, beams, a barrel, bricks, a valve wheel, a tank lid, a tyre; each with a tail of flame and black smoke that leans with the wind, a small burst of sparks where it lands, and then a small fire that burns down to a glowing piece and ash. Fires on buildings in four steps that lie over any building picture: smoke from a window or roof, flames at one corner, the whole roof alight, burnt out with a black frame. Firelight, falling sparks, and steam when water or foam reaches it. The first blast of a gas refinery is a rolling orange ball with a dark cap, larger than `huge` of GV12. At least 3 versions each.", []),
    ("GV21", "Pets, stray animals and village poultry", "For TW12: four kinds of dog, three cats, pigeons, sparrows, a cage bird, chickens with chicks and a cockerel, ducks, a goat and a donkey, in the manner of the farm animals. Walk, run, sleep, eat; dogs bark and wag, cats sit and jump, birds fly up, chickens flutter out of the way.", []),
    ("GV22", "Posters, leaflets, banners and shop signs of the three sides", "For TW11: at least 8 posters per side in the style of the time, whole, torn and pasted over by another side; falling and lying leaflets; banners across a street; painted slogans; Geneva's enamel signs and a lit advertisement on a roof. Pale blue and plain for the UN, rough red-brown print for the Front, clean Swiss layout for Geneva. No real party, emblem or brand. Words come from the language files.", []),
    ("GV23", "Props and people for the town events", "For TW08 to TW10: market stalls, football, brass band, carousel, circus tent, stage, lanterns, wedding and funeral things, snow figures, kites, ballot box, bread queue, protest signs, handcarts of refugees, white flag, barricade, flood boat, sandbags, broken water main, well and bucket.", []),
    ("GV24", "Birds that fly up from trees", "For M34: small birds, crows, a pigeon, a gull for the coast and an owl for the night, each with take-off, flapping, gliding and landing from every side, a shadow on the ground, and a few leaves and feathers that fall as they burst out.", []),
    ("GV25", "Dangerous animals of every region", "For M35 and M36, in the order of the table in docs/gameplay/dangerous-animals.md, first those Markus named: wolf, alligator, crocodile, black panther, brown bear, polar bear. In the manner and size of the farm animals: walk, run, creep, eat, sleep, threaten, attack, flee, fall. In the water only back and eyes show. Young ones for bears, wolves, hippos and boars. Dens, tracks and bones. No blood.", []),
    ("GV26", "Wetland and jungle ground, water and plants", "For M37: mud, reeds, moss, roots, brown still water, firm islands, fords and wooden walkways, blending like the other climates; mangroves, palms, giant trees, ferns, vines, lily pads and dead trunks, at least 8 versions of each tree.", []),
    ("GV27", "Things for the twenty more ideas", "For C23 and WL01 to WL20: jets of burning diesel from a broken pipe and an oil slick on water; a squad's dog that sniffs, points and barks; saplings and hedge in four stages; a bucket chain; signposts and a soldier turning one; a pigeon with its basket; soldiers with raised hands and a fenced camp; a dam whole, cracked and broken, with the wave and floating debris; wells and an oasis; steam, flat tyre, thrown track and a crew at work; tide flats; a trophy; a small memorial. No blood.", []),
    ("GV28", "Pictures of pollution and of cleaning up", "For PL01 to PL12: people with masks, coughing, with a hand on the wall; grey washing, closed shutters, a full waiting room, a family with suitcases; filters, a tall chimney, a measuring post, an inspector with a case; brown leaves and bare woods in three steps, worn stone figures, rust on parked vehicles; coloured rivers, slicks, dead fish, floating barriers, people cleaning a beach; the yellow-black great smog; thin ice and high water. Each also in its clean state. No blood and no suffering children.", []),
    ("GV29", "Clearing rubble, fire hoses and taking wrecks apart", "For C24, WL06 and EC33: soldiers of each side who hand on bricks, push a barrow, sweep and dig somebody out; two who roll out a hose, spray and lean against the pressure; a hose point with a sand box; the water jet and its steam from GV20; rubble in four steps down to bare ground; wrecks of light and heavy tanks, trucks and aircraft cut up in three steps, with torch sparks and loaded scrap.", []),
    ("GV32", "Animations: crystal harvesters at work, filled and emptied", "The three crystal harvesters: the UN's toothed scoop, the Front's quick grab under a tarpaulin, Geneva's rotary jaws and sealed drums. Working loop of 8 pictures, blue load in four steps, lids, unloading at the dock, and the crystal field getting smaller in steps where they cut. Load, tools and hoses are layers of their own above the empty vehicle, by the rules for pictures in docs/gameplay/working-animations.md, so that memory stays small. Add to what is drawn, replace nothing. The 1950s units of docs/gameplay/units-1950.md first.", []),
    ("GV33", "Animations: food harvesters, fields and animals being loaded", "Combine, tractor with cart and Geneva's machine: turning reaper, grain that pours into the trailer, a ramp with animals walking up and heads behind the slats, loads in four steps for grain and for animals, unloading of both. Wheat falls in rows and leaves stubble. Load, tools and hoses are layers of their own above the empty vehicle, by the rules for pictures in docs/gameplay/working-animations.md, so that memory stays small. Add to what is drawn, replace nothing. The 1950s units of docs/gameplay/units-1950.md first.", []),
    ("GV34", "Animations: mines that dig, metal trucks that are filled and tipped", "Steam shovel, drill and blast truck and Geneva's mine: unpacking, digging in rhythm of 12 pictures, the bucket or belt over the truck, a heap that grows beside it, full, waiting and spent looks. Metal trucks: ore, copper, stone and oil drums in four steps, springs that sink, tailgate, tipper up and down, for all three sides. Load, tools and hoses are layers of their own above the empty vehicle, by the rules for pictures in docs/gameplay/working-animations.md, so that memory stays small. Add to what is drawn, replace nothing. The 1950s units of docs/gameplay/units-1950.md first.", []),
    ("GV35", "Animations: oil rigs, sea rigs, tankers and hoses", "Rigs of the three sides: derrick up, drilling, the nodding pump, flare, tank gauge; sea rigs that lower their legs and sway in the waves; tankers with hose, gauge and helium racks on land and afloat; the hose between any vehicle and a tank; a rig that stops. Load, tools and hoses are layers of their own above the empty vehicle, by the rules for pictures in docs/gameplay/working-animations.md, so that memory stays small. Add to what is drawn, replace nothing. The 1950s units of docs/gameplay/units-1950.md first.", []),
    ("GV36", "Animations: refineries, stores, farms and stations taking in and working goods", "For every refinery: a hopper for ore and stone, a shielded one for crystal, a granary door, a pen, a pipe for diesel, a rack for bottles; crusher, belt, boiler and chimney at work. Stores, silos and tanks that fill in four steps. Petrochemical works with sacks and drums, power stations by load, cranes at piers and stations that lift crates. Load, tools and hoses are layers of their own above the empty vehicle, by the rules for pictures in docs/gameplay/working-animations.md, so that memory stays small. Add to what is drawn, replace nothing. The 1950s units of docs/gameplay/units-1950.md first.", []),
    ("GV37", "Effects: dust, chips, chaff, spills and steam of work", "Small effects for EC36: crystal splinters with a blue flash, chaff, ore dust in red, green and white, stones that jump off a full truck, diesel drips and puddles, hiss of helium, steam, welding sparks, sawdust, wheel spray and mud by the ground, exhaust that is darker under load. Each in three versions and at two sizes, within the limits of docs/design-system/effects.md.", []),
    ("GV38", "Animations: building, repairing, supply and special vehicles", "Builders and Wall Layer with crane and slab; Recovery Tank and Salvage Mechanic with winch, tow bar and torch; Wreck Cutter, Scrap Truck and Alloy Reclaimer with claw and scrap in four steps; supply trucks with hose; Foam Tender, Smoke Truck, Decoy Truck unfolding, Computing Truck and Rangefinder Car with turning antenna. Load, tools and hoses are layers of their own above the empty vehicle, by the rules for pictures in docs/gameplay/working-animations.md, so that memory stays small. Add to what is drawn, replace nothing. The 1950s units of docs/gameplay/units-1950.md first.", []),
    ("GV39", "Animations: tanks, guns and rocket carriers firing and reloading", "Recoil of the barrel, breech smoke, casings, hatches, commander looking out; howitzers and mortars with spade and raised barrel; rocket trucks whose rails empty one by one and are loaded again; the wire missile and its empty tube; flak barrels in turn; turrets that jam or sag when badly hit. Barrel and turret are the layers of C15. Load, tools and hoses are layers of their own above the empty vehicle, by the rules for pictures in docs/gameplay/working-animations.md, so that memory stays small. Add to what is drawn, replace nothing. The 1950s units of docs/gameplay/units-1950.md first.", []),
    ("GV40", "Animations: soldiers who reload, climb in, dig in, heal, repair and rest", "For every kind of soldier: reload, throw, climb in and out, dig in, kneel behind cover, carry a crate or a wounded friend. By trade: bandage, mine detector, torch, satchel charge, flame, spray, mortar, field glasses, handset. At rest: sit, smoke, write, sleep, wipe the rifle, warm the hands. Nothing bloody.", []),
    ("GV41", "Animations: aircraft, ships and trains", "Aircraft: propeller or jet starting, taxiing, wheels, bomb doors, cargo door, rearming on the pad, a smoking engine, the airship at its mast. Ships: bow ramp, turrets, crane, deck crew, anchor, leaning when hit, carrier lift. Trains: coupling, steam, wagons loaded in four steps with each material, open doors. Load, tools and hoses are layers of their own above the empty vehicle, by the rules for pictures in docs/gameplay/working-animations.md, so that memory stays small. Add to what is drawn, replace nothing. The 1950s units of docs/gameplay/units-1950.md first.", []),
    ("GV42", "Civil aircraft: passenger jet, airliners, small planes and helicopters", "Early passenger jet, four-engine and two-engine propeller airliner, flying boat, mail and cargo plane, crop duster, sports plane, air ambulance, banner plane, rescue and city helicopter, weather balloon, small airship. In 16 directions with parked, rolling, flying, wheels up and down, doors open, damaged and wreck pictures, own shadow, night lights. Size true to the bombers, so an airliner fills several tiles. Look of 1947 to 1956, light and camera angle of the HD art, lists and dates in docs/gameplay/civil-services-and-flights.md: check each type against real ones of its year first. No red cross or red crescent, no real airline, badge or maker.", []),
    ("GV43", "Ambulances, police and rescue vehicles", "Ambulance in three looks, doctor's car, mobile clinic, police patrol car in more detail than in TW07, motorcycle, prisoner van, horse patrol, bicycle, harbour launch, rescue truck with winch, mountain sledge, lifeboat. In 16 directions: parked, driving, lamp on, doors open, stretcher in and out, crashed, burnt. Look of 1947 to 1956, light and camera angle of the HD art, lists and dates in docs/gameplay/civil-services-and-flights.md: check each type against real ones of its year first. No red cross or red crescent, no real airline, badge or maker.", []),
    ("GV44", "Doctors, nurses, ambulance crews and patients", "Doctor in a white coat, surgeon and theatre nurse in plain green cotton scrubs with cap and mask, ward nurse, matron, midwife, driver, two bearers with a stretcher, chemist, porter, patients in pyjamas, on crutches and in a wheelchair, men and women in every role and of every region. Walk, run, kneel and bandage, carry, push, comfort, wash hands, rest. On the rig of GV30 where it fits. Look of 1947 to 1956, light and camera angle of the HD art, lists and dates in docs/gameplay/civil-services-and-flights.md: check each type against real ones of its year first. No red cross or red crescent, no real airline, badge or maker.", []),
    ("GV45", "People at work: police, pilots, cabin crew, railway, port and trades", "The other people of the page: police, court, airport with pilots, cabin crew, marshaller with bats and passengers with suitcases, railway, port, town works, trades, learning and news, days out. Each with walk, stand, one or two activities of the trade and sitting. On the rig of GV30 with new clothes and tools, for its four regions. Look of 1947 to 1956, light and camera angle of the HD art, lists and dates in docs/gameplay/civil-services-and-flights.md: check each type against real ones of its year first. No red cross or red crescent, no real airline, badge or maker.", []),
    ("GV46", "Service vehicles: airport, town works, deliveries and buses", "Airport: fuel lorry, stairs, luggage cart, tug, fire tender, follow-me car. Town: dust cart, sweeper, water cart, tower wagon, roller, snow plough, telephone, gas and post vans. Others: milk float, coal and livestock lorry, school bus, coach, hearse, library bus, radio van. In 8 directions with parked, driving, working, crashed and burnt pictures. Look of 1947 to 1956, light and camera angle of the HD art, lists and dates in docs/gameplay/civil-services-and-flights.md: check each type against real ones of its year first. No red cross or red crescent, no real airline, badge or maker.", []),
    ("GV47", "Towns under construction: scaffolding, carts, tents and shelters", "For TW19 to TW21 (docs/gameplay/civilian-side.md): four building stages that fit every civilian house by size and kit (marked plot, foundation, walls with scaffolding, roof), cleared ruin plot, pile of bricks and timber, hand cart, horse cart and lorry with materials, masons, carpenters and roofers at work, tents for the homeless, cellar entrance, sandbagged door, siren mast, gate and barrier, sign boards, families leaving with bundles, carts and a full bus. Look of 1947 to 1956 in the four regions.", []),
    ("GV48", "Airfield parts for three sides", "For B20 and B21 (docs/gameplay/buildings-from-parts.md), in the look of each side: runway piece 3 x 3 that joins on both ends, with an end piece, whole, with a shell hole, mended, wet and under snow (UN poured concrete with painted numbers, Front rolled earth with oil-drum lamps, Geneva bolted light alloy mats), lamps lit and dark, hangar 4 x 3 with open and closed doors, open stand 2 x 2 (Front: under a net), fuel and bomb store 2 x 2 with earth banks, second control tower 1 x 1. Building stages, damaged and destroyed. Drawn to join the airfields that exist, which stay.", []),
    ("GV49", "Helipads for the UN and Geneva", "For B22: 2 x 2 pads that fit beside any building, plain and with a wind sock, lamps, a fuel hose and a small shed, damaged and destroyed. UN: concrete with a painted ring. Geneva: raised alloy deck with thin rails. Neutral hospitals use the UN's shape without its colours. No red cross.", []),
    ("GV50", "Parts for all other buildings, three sides", "For B23 to B25, EC41, EC42 and NV12, the list in docs/gameplay/buildings-from-parts.md: huts, mess, firing range, ward and operating tents, signals hut, staff bunker, assembly hall, parts store, paint shop, repair bay, crane, unloading dock, round tanks, settling pond, field, barn, mill, boiler house, coal heap, cooling tower, second mast, height finder, trench, ammunition pit, sheds with earth banks, slipway piece, dry dock, platform piece, siding, loading ramp. Each belongs to its side by shape and not only by colour, joins its main building without a gap, and has building stages, damaged and destroyed pictures. Main buildings are not drawn again.", []),
    ("GV51", "Roofs that soldiers can stand on", "For U39: the front edge of every flat roof that takes soldiers as a layer of its own, so that they stand behind it and not on the picture; marks for places and height in the building's data; a door or hatch and the last steps of a stair; sandbags, a net and a crate that appear while a roof is held. Soldiers of all three sides kneeling, lying at the edge, firing down, spotting with field glasses and falling back, in 16 directions. First for the houses of CV02, the headquarters, barracks and bunkers; later rows add their own roofs. Pictures of a house empty and held, by day and night.", ["CV02"]),
    ("GV53", "Staff of base buildings, three sides", "For B26 to B28 (docs/gameplay/building-staff.md), on the infantry rig, in the clothes and manner of each side: general or leader, staff officer, signaller, messenger, guards at the door (stand, salute, relieve, challenge, fire), drill sergeant, recruit, cook, fitter, welder, mechanic, foreman, dock hand, furnace worker, person in protective clothing, stoker, electrician, radar operator, scientist, ground crew, marshaller, armourer, shipwright, docker, storeman, station master, stretcher bearer, sweeper, bomb crew, winch man, launch director, gun loader, printer, interpreter, sales manager, hostess, digger, driller, shift foreman. Share bodies and movements and change clothes, headgear and tools. Movements: walk, carry, push a trolley, kneel and work, lie under a vehicle, work overhead, shovel, wave in, write, point, telephone, sit, eat, sleep, run, crouch, fall. Smaller and plainer than soldiers who fight, no weapon except the guards, and told apart from units at a glance. No red cross.", []),
    ("GV54", "Open gates, windows and work places", "For B27 and TW24: places where work can be seen, as layers that fit the buildings: open factory gate with a hull on the crane, repair bay with a pit, map table with a lamp and awning, plotting table, dock with hose and flap, bench, tool chest, blackboard, field kitchen, trolley with bombs, ladder and scaffold, sentry box, trench and cellar door. For towns: open shop front with a counter, baker's oven, barber's chair, anvil, tailor's machine, market scales, shutters up and down, ticket window, teacher's yard. By day, by lamp and in the dark. A list in the building's data says where each place, door and window is.", ["CV32"]),
    ("GV55", "Clothes and tools for the trades of a town", "For TW24 (docs/gameplay/building-staff.md): on the rig of GV30, so that only clothes, hats and things in the hand are new. Baker, cook, waiter, barber, tailor, smith, dyer, laundry and bath attendant, butcher, hotel porter, maid, doorman, bank clerk, broker, typist, judge, usher, teacher, librarian, curator, postman, telegraphist, printer, newsboy, station master, conductor, ticket seller, docker, net mender, harbour master, lighthouse keeper, pump attendant, foundry worker, stoker, meter reader, dustman, gardener, zoo keeper, lifeguard, projectionist, ride operator, mason, hod carrier, camp warden. Desert, green and winter clothes. Two or three movements of their trade each. Only those who are not in GV43, GV44, GV45 or TW07 already: compare the lists first.", ["GV30", "GV45"]),
    ("GV56", "Small things of streets and gardens, whole and broken", "For M44 (docs/gameplay/small-things.md): fences of wood, wire mesh and wattle with gates and corners, low stone, brick and mud walls, signposts, telegraph poles, stalls, carts, tables and chairs, benches, bins, letter boxes, crates, barrels, hydrants, troughs, washing lines, tents, sheds and bicycles. Each whole, bent or leaning, and flat or in pieces, with a few loose bits that can fly. Green, desert and winter, 1950s, at least 3 versions of the common ones. Fences and walls join in pieces of one tile, so that one piece can lie flat between two that stand.", []),
    ("GV57", "Shrubs, reeds, crops and flowers that move and break", "For M25 and M45 (docs/gameplay/small-things.md): at least 6 shrubs per climate, each whole, bent, bare and as a stump, burnt too; tall grass, reeds and flowers standing, parted, flat and cut off; wheat, vegetables and vines standing, flat and burnt. A short sway and shake of 6 to 8 pictures each. Loose leaves, petals, twigs, snow and spray as small effects.", []),
    ("GV58", "Street lamps, lit and dark, and the fitters who put them up", "For TW25 and EC45: oil lamp on a bracket, gas lamp, plain electric lamp on a wooden pole and on an iron post, and Geneva's lamp: slim ivory post, clean white light with a trace of cyan, a small enamel plate and no real brand. A hanging lamp for narrow desert lanes. Each unlit, lit, flickering, shot out, bent and lying flat, in green, desert and winter, with its pool of light as a separate picture (the way GV09 does it). Also: a lamplighter with his ladder, Geneva's fitters' van with posts on the roof, two fitters who dig, climb and pull cable, and the hole and half-built post. 1950s first; the 2050 lamps are the same list on a thin mast.", ["GV09"]),
    ("GV14", "Moss, creepers and dirt for neglected buildings", "For B17: see-through pictures that lie over any building and are cut to its outline, in three strengths and at least 4 versions each. Temperate: moss, ivy, grass in the cracks. Desert: drifted sand, dust and dry weeds. Winter: lichen, icicles and snow that nobody clears. Thickest at the foot of walls and in corners, thin on roofs. In the light and colours of the HD buildings.", []),
    ("GT13", "Changed ground: wet, muddy, cracked, burnt, shelled, crystal-touched and worn", "For M19 to M23 and M26, in all three climates. Overlays with soft, uneven edges that lie on top of any plain ground tile, so that no square shows: damp and wet with puddles, mud, cracked dry earth, frozen ruts, scorched black, ash and grass growing back, churned earth, small and large craters dry and full of water, grey brittle grass and blue crystal veins, trampled grass and bare trail, and for M26 a trail half grown over, tracks half filled with snow or blown sand, ruts full of water, and burns and craters dusted with snow. At least 4 versions of each and 3 strengths. Also strips for tracks: ribbed tank tracks, truck tyres and light tyres in mud, snow and sand: one short straight piece of each whose ends overlap without a seam, as the game turns it to make curves and crossings. So tracks and footprints look pressed in from every side and cast no shadow; craters have one and are never turned. No ground tile is drawn again with a mark in it. And footprints for one soldier (snow), a few and many. Quiet enough that units of every player colour stand out at 50% zoom.", []),
    ("GU-UI-ICONS", "Interface icon set", "All command and status icons from DS06, and the symbols for smaller things. The resource, energy and smog icons are GU-RES.", []),
    ("GU-RES", "Resource icons that show the thing itself", "Markus, 27 Dec 2026: \"can we really build out the icons for the different types of resources?\" Redraw the thin line icons of DS27 as small solid pictures (style B of the mock-up in docs/design-system/in-play-menus.md, drawings to start from in docs/design-system/resource-icons.js): wheat, concrete block, steel beam, oil drum, copper coil, Cherenkovite shards and a bigger cluster for the rich kind, plastic tiles, helium bottles, smoking power station, sun with a bolt, and smog in its four steps. Add the ones that are missing: meat and livestock, fuel for vehicles, local and global power, trade, storage full, and running out. Each comes at 16, 20, 24 and 48 px, drawn again for 16 px where detail is lost, and in one colour for the high-contrast mode. Each keeps its colour and has an outline that nothing else has, so that it can be told apart without colour. Used everywhere through src/theme/icons.js: top bar, costs, big map, hints and settings; the pages DS06 and DS27 follow.", []),
    ("GU-MOOD", "Rings for unit feelings", "A coloured ring on the ground for each feeling (Q65), row B of docs/gameplay/how-feelings-show.png: panic is violet and dashed, anger red and spiked, pride gold and double, loyalty blue with four ticks. Drawn as vector shapes in src/ui/kit/worldOverlays.js beside the selection ring, one size for each size class of DS11. Each sits outside the white selection ring with a gap, so both read at once, and stays apart from the dashed red ring of a hovered enemy. Readable at normal game size and at 50% zoom, on all three biomes. Also four small icons for the selection panel. See section 2 of docs/gameplay/unit-emotions.md.", ["Q65"]),
    ("GU-CURSORS", "Cursors that are still missing", "The 25 cursors of DS07 are drawn (src/theme/cursors.js). Add nine in the same style (two strokes, dark edge, own outline, 32 px, sharp at 2x) to that file and to docs/design-system/cursors.md: `pack-up` (the brackets of `deploy` with the square leaving upwards), `hunt` (gun sight around a deer's head), `patrol` (two arrows in a loop), `unload` (brackets with an arrow out), `roof` (house with a soldier on top), `refuel` (fuel can), `salvage` (hook), `heal` (hand with a plus, no red cross), `air-drop` (parachute). Each must be told apart in black and white.", []),
    ("GU-HUD", "HUD frame art", "Sidebar/command card frame, minimap frame, bars per DS09.", ["Q11", "Q51"]),
    ("GU-LOGO", "Logo and title screen", "Per DS23: the emblem, the brass plate, and a slowly moving scene made from the game's own detailed models, in the skin of the side played last, sharp on large screens and still with reduced motion. It replaces the flat rectangles and triangles of `drawTitleBackdrop`.", []),
]
for gid, title, goal, dec in GSH:
    GFX_IDS.append(gid)
    J(gid, title, "Graphics: shared", "art/shared", "M", ["DS-OK", "F09"] + (["HM07"] if gid == "HM02" else []) + (["HM08"] if gid == "GT08" else []), decisions=dec,
      goal=goal + " Graphics only, following the design system.",
      gate="Shown in `?debug=roster` or `?debug=ui`; screenshot in PR.")
GFX_IDS += ["GV10", "GV11", "GV12", "GV13", "GT12", "BR04", "GV30", "GV31"]
J("GV30", "Modular 3D civilian archetype wardrobe rig, four-region variants and garment-tint masks", "Graphics: shared",
  "scripts/art/hd, art/shared", "L", ["DS-OK", "F09", "TW07", "M37"],
  read=[PEOPLE, TOWN, "docs/design-system/unit-art-spec.md"],
  goal="Render all 24 standard 1950s civilian archetypes across Desert, Temperate, Alpine/Winter and Wetland/Jungle (M37) on one modular HD rig with 2-channel non-military cloth-tint masks.",
  do=["Build a modular Three.js HD civilian character rig (`scripts/art/hd/civilians/`) rendering all 24 1950s archetypes across all 4 climates with 3 body builds/postures (`slight`, `medium`, `broad-or-stooped`), 3–4 interchangeable headwear/hair meshes and 2–3 trade props per climate (pale-blue armband and zero red cross on `doctor-nurse`).",
      "Render every facing under the fixed HD sun angle with zero horizontal mirroring (`M12`), 6 idle micro-gestures (checks pocket watch, wipes brow, shifts basket, talks with hands, leans on stick, adjusts spectacles) and a separate 2-channel cloth-tint mask (`upper` / `lower+headwear`) keeping skin, hair and props untouched and separate from military `.team.png` masks."],
  gate="Shown in `?debug=roster` beside a rifle soldier for scale with 4-region tint previews; zero red-cross emblems or mirrored shadows; sprite sheets in PR.")
J("GV31", "1950s campaign character portraits, radio badges and bespoke on-map sprites (34 characters)", "Graphics: shared",
  "art/story, art/shared, scripts/art", "M", ["DS-OK", "F09", "GV10", "GT12", "GV30"],
  read=[PEOPLE, "docs/expansion-2050/campaign-scripts-1950-first-war.md", "docs/design-system/mood-board.md"],
  goal="Illustrate all 34 First War campaign characters as cohesive period portraits/radio badges and distinctive on-map figures matching GV10 and GV30.",
  do=["Create period Kodachrome/halftone dossier portraits and radio callsign badges (`calm`, `urgent/speaking`, `shaken`, `static-cut` states, `DS22` Reduced Motion safe) for all 34 First War characters (`10` UNCC, `10` NALF, `7` GEC, `7` townspeople, civic leaders and broadcasters).",
      "Render bespoke on-map sprites built on `GV30` for every character who stands in a mission (incl. 4 age stages of **The Child from the Roof** — 9, 12, 16, 18 — **The Young Chemist** in the oversized white coat with singed sleeve, Hollis with tea glass, Lindqvist with pale-blue armband and zero red cross, Khalid, Boutros, Senn across 3 titles, Rochat, Meyer and local leaders)."],
  gate="All 34 portrait sets and bespoke sprites preview cleanly in `?debug=ui` and `?debug=roster` at 1280x720 and 1920x1080 with zero red-cross emblems; screenshots in PR.")
J("TW07", "Townspeople and civilian vehicles with full animations", "Graphics: shared", "art/shared", "L", ["DS-OK", "F09"], read=["docs/gameplay/life-in-towns.md", "docs/design-system/unit-art-spec.md"],
  goal="Everybody and everything that moves in a town, for TW02 to TW06, in the look of the 1950s and in the light and camera angle of the HD art.",
  do=["People: at least 12 kinds per climate (desert, temperate, Alpine and winter), men, women, children and old people, in clothes of the time and place and of several faiths. Each: walk, run, stand and talk, sit, carry, crouch behind a corner and look round it, cheer and wave, throw a hat, fall.",
      "Chores and work: push a hand mower, hang out washing, wash a car, sweep, paint a fence, shovel snow, umbrella, market seller, baker, postman, milk cart.",
      "Events: bride and groom in the dress of each place, guests, thrown petals, dancers, a band, a drunk who staggers, sings, sits and hugs a lamp post, a funeral group, children with a ball.",
      "Fire brigade: engine with ladder and bell, hand pump, firemen who run out a hose, spray, chop a door and roll it up again. The water jet and its steam come from GV20.",
      "Vehicles in 8 directions with parked, driving, crashed and burnt pictures: four small cars, a taxi, a bus, a delivery van, a farm truck, a tractor, a tow truck, a wedding car, a police car, bicycles, a motor scooter, a horse or donkey cart. No brand of a real maker.",
      "Then the same list for 2050 in a second folder, which nobody starts before the First War can be played (QA11)."],
  gate="Shown in `?debug=roster` beside a rifle soldier and a tank for size; every animation as a sheet in the PR.")
J("AU14", "Sounds of life in towns", "Audio", "src/audio", "S", ["AU10", "TW03", "TW04", "TW05", "TW06"], read=["docs/gameplay/life-in-towns.md", "docs/design-system/audio-language.md"],
  goal="A town can be heard before it is seen, and falls silent when danger comes.",
  do=["By hour: birds and milk bottles, market voices, school bell, church bell and call to prayer, inn piano, night crickets and a dog. A flock that bursts out of a tree (M34). A hand mower, a wedding with bells or drums, a drunk's song, tyres, a crash and horns, the bell of the fire engine, screams and running, and cheering.",
      "Voices are sounds without words, so nothing needs translating. No more than six town sounds at once, quieter than any order or shot, with captions for the ones that matter."],
  gate="Loudness measured beside gunfire and music; tests for the limit, for silence in danger and for captions.")
J("AI17", "Computer players talk to towns and help them", "AI opponent", "src/ai", "S", ["AI12", "TW09", "TW11"], read=["docs/gameplay/life-in-towns.md"],
  goal="Computer players use liaison, propaganda and advertising the way their side would.",
  do=["The UN sends an officer to towns it already feeds, the Front speaks where a rival is trusted and guards are few, Geneva goes where its power lines will reach soon. They pull them out before a fight, guard them on the way, and never shell a town where their own is talking.",
      "Harder levels answer a rival's speaker with deeds. Easy levels send one now and then."],
  gate="Tests per side; 5 headless matches in which each side sends some and loses fewer than half to gunfire.")
J("AU16", "Sounds of dangerous animals", "Audio", "src/audio", "S", ["AU14", "M35"], read=["docs/gameplay/dangerous-animals.md", "docs/design-system/audio-language.md"],
  goal="You hear them before you see them.",
  do=["A far howl answered by a second one, a growl in the reeds, a splash and snapping jaws, a bear's huff, a panther's cough at night, a rattle, a hippo's grunt, a trumpeting elephant. The bush falls silent just before an ambush.",
      "Made by code like the other effects, with captions for the warnings."],
  gate="Each one is recognised from a list by its sound; tests for the silence, the limit of voices and the captions.")
J("AU15", "Voices, loudspeakers and radio for liaison, propaganda and advertising", "Audio", "src/audio", "S", ["AU14", "TW11"], read=["docs/gameplay/life-in-towns.md", "docs/design-system/audio-language.md"],
  goal="You hear which side is talking to a town.",
  do=["A calm voice with an interpreter for the UN, a crackling loudspeaker and an answering crowd for the Front, a cheerful jingle and a radio announcer for Geneva. Made without words, so nothing needs translating. Applause, booing, a hand press, leaflets fluttering down.",
      "Their own tunes, not real ones. Quieter than orders and shots, with captions."],
  gate="The three can be told apart with eyes closed; loudness measured beside gunfire; tests for captions.")
J("GV10", "Storyboards: 1950s War Chronicle panels, theater maps and newsreel overlays", "Graphics: shared",
  "art/story, scripts/art", "M", ["DS-OK", "F09", "GT09"],
  goal="Illustrated panel art and animated vector theater-map layers for all 28 panels of Storyboard I (The First Cherenkovite War, 1947-1956), following DS01-DS04 and GT09 cyan-blue Cherenkovite palette.",
  read=["docs/expansion-2050/storyboard-1950-first-war.md", "docs/design-system/mood-board.md", "docs/design-system/colour-tokens.md"],
  do=["Build reproducible scripted/SVG-and-canvas generators in `scripts/art/` producing crisp 16:9 keyframe plates and animated theater-map layers for all 28 panels across Acts I-V in canonical order: Act I (1.1 Marsa Zarqa rooftop bolides & spinning compass, 1.2 Geneva floating magnet, two reports & crystal sprouting from broken dust, 1.3 UN health tent blue sickness & Council quarantine map, 1.4 multi-faith Cairo walkout & *TERRORISTS*/*HEROES* front pages, 1.5 split-level Geneva *CAUTION* press hall above a lab of smoking hand-built prototypes); Act II (2.1 Cyrenaica concrete belt, village walkout & the fisherman's tea with the UN commander, 2.2 dusk wadi harvester raid, 2.3 rainy-season Blueglass cracking Wall Sector Four, 2.4 rainy clean-up signing & wet blue UN turret bands on Geneva tanks); Act III (3.1 outside the shutting gate & multi-faith camp, 3.2 ambush shocked by blue-banded white Geneva tanks, 3.3 night camera viewfinder on cold smokeless furnaces & quay trucks marked as ash, 3.4 spinning *The Cairo Lantern* *WHERE DOES IT GO?* front page & Geneva's empty UN seat); Act IV (4.1 wiping off UN bands on Cyrenaica crater rim & propellant cook-off, 4.2 stalemate map & one-day truce tent with three occupied chairs and overlaid maps, plus its second picture *The Compass Changes Hands*, 4.3 Zurich hotel split corridor & lapel-pin salesman, 4.4 *RESTRICTED* teletype energy manifest showing Geneva at `400 t`, 4.5 Splinter Missile dart split & crystal-choked street tap, 4.5b patchwork NALF gas rocket raised in full view & blue mist drifting back over the village, 4.5c silver four-propeller UN bomber over leaflets, herders & a salt flat turned to glass, 4.6 Valais Crystal Power Towers marching to Station One past a chained coal plant, 4.7 marble European switchboard with a child's thank-you card, darkening an unpaid capital, 4.8 `04:00` triple command desks & 18-year-old saboteur in snow); Act V (5.1 twelve lit Alpine valleys & `RING LOAD ABOVE LIMIT` tape, 5.2 cooling-station blast, Station One's dome opening & the railway-gun hit through it, 5.3 silent stratospheric cyan anvil plume, 5.4 three front pages, `1956-B` vault & Basel loose-brick powder tin, 5.5 1956-2049 global spore time-lapse with Basel brick inset -> `2050`).",
      "Preserve the recurring **empty chair** visual motif in panels 1.3, 1.4, 2.4, 3.4, 4.6 and 4.8 (contrasted with all three chairs occupied in 4.2), the recurring **white coat** (`1.2` chief chemist's coat over burned sleeve -> Basel/2050) and the **UN commander's Marsa Zarqa tea glass** (`2.1`, `2.4`, `4.5c`, `4.8`); keep download weight lean (vector/procedural map overlays + compressed keyframe plates) and previewable in `?debug=ui`."],
  gate="All 28 panels render cleanly in `?debug=ui` at 1280x720 and 1920x1080 with zero old faction names or green crystal leftovers; screenshots in PR.")
J("GV11", "Show changed ground in matches: mud, burns, craters, crystal, tracks and trails", "Graphics: shared",
  "src/rendering", "M", ["DS-OK", "F09", "M14", "GV03", "M19", "GT13"],
  goal="Matches draw what M19 stores about each tile, with the pictures of GT13, below units and buildings. Also the subtle blue spore shimmer over crystal craters. Rain and snow in the air are GV08.",
  read=["docs/design-system/effects.md", "docs/design-system/accessibility.md", "src/map/TileMap.js", "src/rendering/ChunkedTerrainRenderer.js", "src/rendering/terrainVariety.js"],
  do=["Blend the overlays by strength and across tile borders, so that mud, burns and crystal veins have uneven edges and no squares show. Which version a tile gets comes from its position. No new versions of the ground tiles themselves.",
      "Lasting changes and all older marks are painted into the terrain chunks, in this order: ground, wet and mud, burns and crystal, trails, tracks and footprints, craters, then trees and plants. Redraw a changed chunk at most about once a second, only chunks on the screen, and only one chunk per frame. Fresh tracks, footprints and shell marks are pooled pictures on top until the next redraw, so that they show at once.",
      "The painted chunk is only a copy: far chunks are thrown away, and all of them when the graphics card resets. Draw it again from the tile values of M19 and the notes of M23, never from the old picture. Marks get fainter by their age at each redraw. A mark that crosses the edge of a chunk is drawn into both. Paint with normal blending.",
      "Tracks follow the direction and width of the vehicle that made them, also through curves.",
      "The graphics levels (P04) may thin out tracks, footprints and shimmer. Mud always shows on every level, because it slows units. Reduced Motion (DS22) turns the shimmer off.",
      "Change the scorch mark line in `docs/design-system/effects.md` (fades after 60 s, at most 60 on the map): lasting burns and craters now come from M21."],
  gate="States set with `?debug=ground` show correctly in all three climates; 60 FPS and no growing memory over a 10-minute battle; units still stand out on every kind of ground at 50% zoom. Before and after screenshots in the three climates.")
# Markus, 27 Dec 2026: "We definitely need better explosion, fire and damage graphics" and "generate lots of versions please"
J("GV12", "Realistic explosions, fire and smoke, in many versions", "Graphics: shared",
  "scripts/art/hd/fx, art/shared, src/rendering", "M", ["DS16", "GV03", "GV04", "C17"],
  goal="Replace the flat explosions, fires and smoke of GV03 and GV04 with ones simulated in Blender, in the light and camera angle of the HD buildings, with several versions of each and a real `huge` explosion.",
  read=["docs/design-system/effects.md", "art/README.md"],
  do=["Simulate and render the effects in `scripts/art/hd/fx/catalog.py`, and show them in matches with thrown pieces and firelight drawn live."],
  gate="Shown in a running match on grass; short recording in the PR.")
J("GV13", "Realistic gun flashes, shells, rockets and gun smoke, in many versions", "Graphics: shared",
  "scripts/art/hd/fx, art/shared, src/rendering", "S", ["DS16", "GV01", "GV02", "GV12"],
  goal="Replace the flat gun flashes and shots of GV01 and GV02 with ones that match the explosions of GV12.",
  read=["docs/design-system/effects.md", "art/README.md"],
  do=["Simulate the gun smoke, compute the flames, render shells and rockets from 3D models, and show them in matches turned to the direction of the shot."],
  gate="Shown in a running match on grass; short recording in the PR.")
J("GT12", "Campaign set-piece props: Station One dome, Alpine cooling station, smokeless furnace, truce tent and evacuees", "Graphics: shared",
  "art/shared", "M", ["DS-OK", "F09", "GT09"],
  goal="1950s HD PBR / sprite art for the non-buildable battlefield structures, turret markings and civilian groups required by Storyboard I missions (CM09, CM10).",
  read=["docs/expansion-2050/storyboard-1950-first-war.md", "docs/gameplay/buildings-1950.md", "docs/design-system/building-art-spec.md"],
  do=["Model and render `Station One` (oversized glass-and-steel crater power dome on glowing Cherenkovite core: idle, charging, full-load cyan-white glow, open heat-venting dome shutters, railway-shell breach & shattered wreck, Panels 4.6, 5.1, 5.2) and `Alpine Cooling Station` (compact heat-exchanger pipework & cooling manifold: active, sabotaged/burning wreck, Panels 4.8, 5.2).",
      "Model and render `Geneva Sealed Crystal Furnace` (tall slate-ivory clean-up furnace on concrete pad and low-loader flatbed whose chimneys never smoke: intact cold, damaged, rubble, Panels 2.4 & 3.3) plus the pale-blue UN turret-band paint variant for Geneva tanks serving under the UN flag (Panels 2.4 & 3.2).",
      "Render 1950s `Marsa Zarqa` unarmed civilian evacuee family/cart sprites (Panels 2.1 & 3.1) and the white canvas `Truce Medical Tent` (Panel 4.2, with pale-blue/white markings and no protected red-cross emblem).", ERA_1950],
  gate="All set-piece states, UN-banded Geneva tank variant, truce tent and evacuee sprites preview cleanly in `?debug=roster` or `?debug=ui` with zero red-cross emblems; screenshots in PR.")

# Markus, 27 Dec 2026: "Do we have enough civilian buildings in the queue?" There were ten flat, European-looking pictures and half a row
# (GT10) for all the towns of both wars. docs/gameplay/civilian-buildings.md is the list; the old pictures stay in the repo.
CIV = "docs/gameplay/civilian-buildings.md"
CIV_PARTS = "scripts/art/hd/civilian-parts.mjs"
WAR1, WAR2 = "docs/expansion-2050/storyboard-1950-first-war.md", "docs/expansion-2050/storyboard-2050-reclamation-war.md"
def CV(id, title, size, deps, goal, do, gate="", read=(WAR1,), group="Graphics: shared", area="art/buildings, scripts/art/hd/buildings"):
    J(id, title, group, area, size, deps, goal=goal, read=[CIV, *read, "docs/design-system/building-art-spec.md"], do=do,
      gate=gate or "Every building in all four states previews in `?debug=roster` with 0 clipped cells, plus one picture of the set as a small town beside a main tank and a barracks, at 100% and 50% zoom; screenshots in the PR.")
CV("CV01", "Civilian buildings: shared parts, four states and the look of each place", "M", ["DS-OK", "F09"],
   "One set of parts and one way to show a town's condition, so that all civilian buildings of both wars belong together.",
   ["Write `civilian-parts.mjs`: walls (plaster, stone, brick, timber, concrete), flat, tiled and snow-covered roofs, doors, shutters, awnings, stairs, chimneys, lamps, washing lines and water tanks.",
    "Sort the parts into four kits that swap walls, roofs, shop fronts, awnings, roof vents and signs on the same blocks: Coastal Stone, European Brick, Plain Concrete and White Composite (2050 only). One three-storey block then serves as a bank, a clinic, a newspaper office or a hotel (Markus's building roster, 27 Dec 2026).",
    "Four states from one model: `lit`, `dark`, `damaged` and `ruined`, as the list describes. `lit` adds warm windows and smoke; a night mask for lit windows works with GV09.",
    "Ordinary people built these. They are smaller, plainer and more worn than any side's buildings, carry no team colour and never look like a military target. Only the town hall has a flag.",
    "No red cross or red crescent anywhere: a pale blue flag and a lamp stand for medicine."],
   gate="One three-storey block as four different buildings in each 1950s kit, and one test house in four states, by day and by night, beside a barracks in colour and in solid black; screenshot in the PR.")
CV("CV02", "1950s civilian buildings: homes of a desert coast town", "M", ["CV01", "CV32"],
   "Marsa Zarqa's streets, and the homes of every town on a desert map.",
   ["Draw `n-1950-desert-house` (1x1, three variants), `n-1950-terrace-house` (2x2, outside stairs to the roof), `n-1950-courtyard-house` (2x2, a tree inside), `n-1950-coffee-house` (1x1, awning and chairs) and `n-1950-store-shed` (1x1).",
    "White and ochre plaster, flat roofs with a low edge, small windows with blue or green shutters, oil lamps and washing on the roofs.", ERA_1950])
CV("CV03", "1950s civilian buildings: the centre of a desert town", "M", ["CV01"],
   "The buildings that give a desert town its outline and its heart.",
   ["Draw `n-1950-mosque` (2x2, one minaret), `n-1950-coptic-church` (2x2, two low domes), `n-1950-market` (3x2, awnings and stalls), `n-1950-town-hall` (2x2, arcade and flag mast), `n-1950-school` (2x2, a yard) and `n-1950-street-tap` (1x1, tap and well).",
    "The mosque and the church stand in the same town, and both look cared for: the Front is a union of faiths (panel 1.4).",
    "The flag on the town hall is the only part that shows the side a town trusts (GM06): none, or one of the three.", ERA_1950])
CV("CV04", "1950s civilian buildings: what a friendly town gives you", "M", ["CV01"],
   "A player sees from the houses what a town can do for its friends (GM11 to GM15).",
   ["Draw `n-1950-lookout-tower` (1x1, GM12), `n-1950-doctors-house` (1x1, GM13), `n-1950-guest-house` (2x2, beds, GM13), `n-1950-guides-hut` (1x1, mules and ropes, GM14), `n-1950-repair-yard` (2x2, stacked rails, pipes and poles, GM15) and `n-1950-bakery` (1x1, grain store and oven).",
    "Each comes in two looks, desert and green, from the same model with other walls and roofs. Winter adds snow.",
    "A small sign of work shows while the town gives its help: a lamp in the tower or at the doctor's door, sparks in the yard.", ERA_1950])
CV("CV05", "1950s civilian buildings: a small harbour", "M", ["CV01"],
   "The harbour of Marsa Zarqa, and the small one further west where the night trucks meet the ship (panels 1.1 and 3.3).",
   ["Draw `n-1950-quay` (tiles that join along a shore), `n-1950-boat-shed` (2x2), `n-1950-net-loft` (1x1), `n-1950-customs-house` (2x2, with a weighbridge a truck can stand on), `n-1950-warehouse` (3x2), `n-1950-lighthouse` (1x1, lamp turning at night) and `n-1950-fishing-boats` (moored).",
    "The big port of GT10 is a junction that sides fight over. This one belongs to fishermen and is a quarter of the size.", ERA_1950])
CV("CV06", "1950s civilian buildings: green and Alpine villages, with snow", "M", ["CV01", "CV32"],
   "Towns for green and winter maps, and for the Front's last mission in the Alps.",
   ["Draw `n-1950-farmhouse` (2x2, stone and barn under one roof), `n-1950-chalet` (2x2, timber on a stone base), `n-1950-village-shop` (1x1), `n-1950-inn` (2x2), `n-1950-village-hall` (2x2, clock and flag mast), `n-1950-village-church` (2x2, pointed tower), `n-1950-covered-well` (1x1) and `n-1950-town-power-plant` (3x2, coal, cold, a chain on the gate, panel 4.7).",
    "Every one has a second version with snow on the roof.", ERA_1950])
CV("CV07", "1950s civilian buildings: the refugee camp and a street in Cairo", "M", ["CV01"],
   "The places that the Front's first and third missions lead to.",
   ["Refugee camp (panels 2.1 and 3.1): `n-1950-family-tent` (1x1, three variants), `n-1950-camp-kitchen` (2x2), `n-1950-school-tent` (2x2) and `n-1950-camp-water-tank` (1x1).",
    "Cairo (panel 3.4): `n-1950-newspaper-office` (3x2, *The Cairo Lantern*, presses running behind tall windows), `n-1950-city-cafe` (1x1), `n-1950-city-block` (2x2, four floors, balconies) and `n-1950-tram-stop` (2x1).",
    "The camp starts poor and tidy, and grows: a mission can add tents one by one.", ERA_1950])
CV("CV08", "1950s civilian buildings: hospital, laboratory, derrick, silo and depot in the realistic style", "M", ["CV01"],
   "The neutral buildings that engineers capture (M13) look like the rest of the 1950s game. GT06 drew three of them as flat pictures, and the hospital shows a red cross, which the lists rule out.",
   ["Draw `n-1950-town-hospital` (2x2, pale blue flag), `n-1950-university-lab` (2x2, brick with tall windows, no green dome), `n-1950-oil-derrick` (1x1, wooden and steel lattice), `n-1950-grain-silo` (1x1) and `n-1950-trade-depot` (2x2).",
    "These are the only civilian buildings with a capture flag in the owner's colour. Point M13 at the new sprites, and keep the files of GT06.", ERA_1950])
CV("CV09", "Towns laid out from civilian buildings: streets, a square and a set per climate", "M", ["GM05", "CV02", "CV03", "CV04", "CV06", "TW01"],
   "Towns on generated maps and in missions look like places where people live, not like houses thrown on the ground.",
   ["A town has 8 to 16 buildings along one or two streets, with the town hall and a tap on a square in the middle. Homes make up at least half. Kinds, places and numbers follow the table of TW01. The climate of the map picks the set, and a town by the sea gets the harbour (CV05).",
    "Every town of a match has the same helpers of CV04, so no start is better off. All layouts follow the map's seed. A village also gets some of the small things of CV21 at its edge: a cemetery wall, a windmill, a bridge, poles along the road.",
    "Each building has its health, size and room for soldiers (U25) as data. A town's supply (GM05) sets `lit` or `dark` for all of its houses; damage counts per house.",
    "Leave streets wide enough for a builder (3x). Units find their way through, and trucks reach the square.",
    "Mission files can place single buildings and whole towns by name."],
   gate="Tests: the same seed gives the same towns, equal helpers for all starts on 5 seeds, a builder crosses every town, states follow supply and damage, saves; 60 FPS with 7 towns on a 512x512 map; screenshots per climate.",
   read=(), group="Map", area="src/mapgen, public/assets/data")
CV("CV10", "2050 civilian buildings: a frozen northern town", "M", ["QA11", "CV01"],
   "The towns that the Mandate's first two missions save, move out or burn (Storyboard II panels 1.1 and 2.2).",
   ["Draw `n-2050-apartment-block` (3x2, thick insulation, patched), `n-2050-north-school` (3x2, with a water tower), `n-2050-heating-plant` (2x2, on and off), `n-2050-winter-farmhouse` (2x2, a lamp in the window), `n-2050-bus-stop` (1x1) and `n-2050-old-house` (1x1, from the 1950s, half under snow).",
    "A fifth state for this set, `burnt`, for the firebreak of the second mission."], read=(WAR2,))
CV("CV11", "2050 civilian buildings: the crystal harbour town and southern villages", "M", ["QA11", "CV01"],
   "The town that lives from the crystal (panel 2.5), and the villages around the first dish (panels 1.2 and 2.1).",
   ["Harbour town: `n-2050-terrace-house` (2x2, concrete, three colours), `n-2050-company-office` (2x2, clean and white, the Syndicate's), `n-2050-harbour-town-hall` (2x2, flag mast), `n-2050-south-school` (2x2), `n-2050-market-hall` (3x2), `n-2050-crystal-quay` (crane and open wagons, full and empty) and `n-2050-cable-pole` (1x1, wire in all directions).",
    "Villages: `n-2050-mudbrick-farmhouse` (2x2, solar panels and a rain tank) and `n-2050-fishing-shed` (1x1).",
    "People live here on second-hand things from everywhere. Only the company's office is new."], read=(WAR2,))
GFX_IDS += [f"CV{i:02d}" for i in range(1, 9)]
# Markus, 27 Dec 2026: "I also want things like a car yard, office building, laundrymat, zoo, pet shop, amusement park, waste management
# building and grounds, fishing village, industrial port, ferry port, and all other similar buildings commonly found as "Lego city" buildings"
CITY_LOOK = "Realistic, in the look of CV01, never like toys. Signs carry invented names: no real brand, logo or other company's design."
CV("CV12", "1950s city: main street with laundromat, pet shop and homes", "L", ["CV01", "CV32"],
   "A shopping street of the early 1950s and the homes behind it.",
   ["Build shops as fronts for one shared street block (1x2 tiles, two or three floors, flats above), so that all these shops need one model and different windows, awnings and signs: laundromat, pet shop, grocer, butcher, baker, barber, chemist, clothes shop, toy shop, restaurant and news kiosk, plus a flower stall and a department store (3x3) of their own.",
    "Homes: `n-1950-row-house` (1x2), `n-1950-flats` (2x2, four floors) and `n-1950-suburban-house` (2x2 with a garden and a fence).",
    "The windows tell the shops apart at 100% zoom: round washing machines, cages and a parrot, hanging sausages, a striped pole.", CITY_LOOK, ERA_1950])
CV("CV13", "1950s city: offices, police, fire station and public buildings", "L", ["CV01"],
   "The buildings that run a city.",
   ["Draw `n-1950-office-building` (3x3, eight floors, stone and steel windows, two variants), `n-1950-bank` (2x2, columns), `n-1950-post-office` (2x2), `n-1950-police-station` (2x2, blue lamp), `n-1950-fire-station` (3x2, two red doors and a hose tower), `n-1950-courthouse` (3x2), `n-1950-library` (2x2), `n-1950-museum` (3x2) and `n-1950-secondary-school` (3x2).",
    "The office building is the tallest thing in the city. It hides at most four tiles behind it, and fades when a unit stands there, so that units can still be found.", CITY_LOOK, ERA_1950])
CV("CV14", "1950s city: car yard, petrol station, buses, trains and planes", "M", ["CV01"],
   "Everything a city needs to get around.",
   ["Draw `n-1950-car-yard` (3x2, a small office, strings of flags and rows of used cars), `n-1950-petrol-station` (2x2, two pumps under a roof), `n-1950-garage` (2x2, with a car wash), `n-1950-bus-station` (3x2), `n-1950-taxi-rank` (2x1), `n-1950-railway-station` (4x2, clock and platform) and `n-1950-civil-airfield` (4x3, tower, terminal and one propeller airliner).",
    "Its runway, `n-1950-gravel-runway` (about 16x3, tiles that join): packed gravel, white edge stones, a windsock and oil lamps at night.",
    "Parked cars, a bus and a lorry are single props too, to stand along streets. Tanks can drive over cars.",
    "The petrol station has a `burning` state.", CITY_LOOK, ERA_1950])
CV("CV15", "1950s city: zoo, amusement park, cinema and other days out", "L", ["CV01"],
   "The places people miss first when a war comes.",
   ["Draw `n-1950-zoo` as parts for an area of about 6x5 tiles: gate, elephant house, aviary, seal pool, monkey rock and fences, with calm animals. Draw an `empty` version for a zoo whose animals have been led away.",
    "Draw `n-1950-amusement-park` as parts for about 6x5: big wheel, carousel, wooden roller coaster, swing boats, ticket stall and strings of lamps. The rides turn when it is lit and stand still when it is dark.",
    "Draw `n-1950-cinema` (2x2, lit canopy), `n-1950-theatre` (3x2), `n-1950-hotel` (3x3), `n-1950-sports-ground` (5x3, one stand and floodlights), `n-1950-swimming-pool` (3x2), `n-1950-park` (3x3, pond, bandstand and playground) and `n-1950-camp-site` (2x2).", CITY_LOOK, ERA_1950],
   gate="Every building and part in all its states previews in `?debug=roster` with 0 clipped cells; a GIF of the amusement park lit and dark at 60 FPS; a picture of zoo and park beside a main tank at 100% and 50% zoom.")
CV("CV16", "1950s city: waste management and its grounds, factories and building site", "M", ["CV01"],
   "The working edge of a city.",
   ["Draw `n-1950-waste-works` as parts for about 5x5: brick incinerator hall with a tall stack, sorting shed, weighbridge, tip with gulls, and rubbish lorries.",
    "Draw `n-1950-scrapyard` (3x3, crane with a claw, stacked cars), `n-1950-factory-hall` (4x3, saw-tooth roof), `n-1950-dairy` (2x2), `n-1950-sawmill` (3x2), `n-1950-building-site` (3x3, scaffold and crane) and `n-1950-waterworks` (3x2, round basins).",
    "They look older and smaller than a side's own industry, so nobody takes them for a target.", CITY_LOOK, ERA_1950])
CV("CV17", "1950s city: fishing village, industrial port and ferry port", "L", ["CV05", "GT10", "NV09"],
   "Three kinds of life on the water, each easy to tell from the others.",
   ["`Fishing village`: `n-1950-stilt-house` (1x1, three variants), wooden walkways, drying racks, a smokehouse and a slipway, to stand with the harbour of CV05.",
    "`Industrial port` around the port of GT10, about 8x4: long quay, two rail cranes, grain elevator, fuel tanks with a `burning` state, freight sheds, and a moored cargo ship.",
    "`Ferry port`, about 5x4: ramp, waiting hall with a clock, car lanes, ticket office, and `n-1950-ferry`, a car ferry with one funnel and a bow door that lies at the ramp or crosses by itself. It belongs to nobody, and units never fire at it without an order.",
    "Also `n-1950-coastguard-station` (2x2, lookout and boat ramp) and `n-1950-small-shipyard` (3x2).", CITY_LOOK, ERA_1950])
CV("CV18", "Big towns and major cities laid out from districts", "M", ["CV09", "CV12", "CV13", "CV14", "CV15", "CV16", "CV17", "CV22", "CV23", "CV24", "CV25"],
   "Three sizes of place: the village or small town of CV09, the big town, and one major city on large maps and in missions, with districts, streets and room to fight.",
   ["A big town has 20 to 35 buildings of 2 to 4 floors: a paved grid, shops, homes, a station, one place of work and the public buildings of CV22. A map has one to three, with equal distances for all players.",
    "A major city has 60 to 90 buildings: a centre with offices and public buildings, a main street, homes, one or two places for a day out, and work and waste at the edge downwind. By the sea it gets a fishing village, an industrial port or a ferry port. Never two of the same large place.",
    "At most one major city per map, only from 384x384 tiles up, as far from one player as from the next. Setup gets a choice: city on or off. The seed decides everything else.",
    "Main roads fit a builder (3x); side streets fit tanks but not builders. A railway and power lines can reach the edge.",
    "It works as a big town for supply, trust and help (GM05, GM11 to GM15) and counts as one town for Win the towns (GM06). Petrol stations, fuel tanks and gas buildings burn when hit. Zoo animals can't be targeted.",
    "The city's pictures load only for a match that has a city (P02), and off-screen rides and lamps don't animate."],
   gate="Tests: the same seed gives the same city, equal distances on 5 seeds, builder and tank routes, no city on small maps, one town for GM06, saves; pathfinding times on 512x512 within the budget; 60 FPS over the city with 200 units and within the picture memory budget of P05; screenshots by day and night.",
   read=(), group="Map", area="src/mapgen, public/assets/data")
CV("CV19", "2050 city: streets, services and transport", "L", ["QA11", "CV10", "CV11"],
   "The districts of CV12 to CV14, ninety-four years later.",
   ["Draw as `n-2050-...`: a street block with laundromat, pet shop, grocer, clinic, repair shop and noodle bar; tower flats; office tower (3x3) with plants on its terraces; police, fire and post office; car yard for used electric cars; charging station; tram and bus hub; railway station; small airport with a drone pad; parcel hub.",
    "Much of the 1950s city still stands between the new parts. Repairs, solar panels, cables and water tanks show a world that is short of power.", CITY_LOOK], read=(WAR2,))
CV("CV20", "2050 city: days out, waste, work and ports", "L", ["QA11", "CV10", "CV11"],
   "The districts of CV15 to CV17, ninety-four years later.",
   ["Draw as `n-2050-...`: zoo that shelters animals from the crystal zones; amusement park, half of it closed; cinema; hotel; sports hall; indoor farm; waste grounds that sort old machines and batteries, with a sealed hall for crystal waste; wind-powered factory; building site with a robot crane.",
    "On the water: fishing village on floats, industrial port with container cranes, and ferry port with an electric ferry.", CITY_LOOK], read=(WAR2,))
GFX_IDS += [f"CV{i}" for i in range(12, 18)]
# Markus, 27 Dec 2026, on the art page: "Many of those are still terrible, not generated properly". Each picture was then looked at large, on its own
# 3D model or drawing. RA01 to RA06 redraw the ones that are poor themselves; CV02 to CV08 redraw the flat houses, church, laboratory and hospital.
REDRAW_LOOK = "Build it as 3D models with the same materials, sun and camera as the vehicles (`scripts/art/hd/`), not as flat shapes with a thick black outline. Bevel or round what is round in real life, and put wear, dirt and small parts where a real one has them."
REDRAW_GATE = "Before and after beside a 1950s tank and building, at game size and four times larger, on grass, sand and snow; `?debug=roster` shows 0 clipped cells; `npm run atlas` stays inside the texture budget; screenshots in the PR."
def RA(id, title, size, deps, goal, do, area="art/shared, scripts/art/hd", read=("docs/design-system/terrain-art-spec.md",), gate=REDRAW_GATE):
    J(id, title, "Graphics: shared", area, size, deps, goal=goal, read=["docs/work-queue/art-redraws.md", *read], do=[*do, REDRAW_LOOK], gate=gate)
RA("RA01", "Redraw all soldiers with real human shapes", "L", ["F09"],
   "Every soldier of both wars stands on one shared figure made of square blocks, so all of them look like toy figures. One better figure lifts them all.",
   ["Write a new figure beside `scripts/art/hd/infantry-rig.mjs`: rounded and tapered arms, legs and chest, a neck, hands with fingers around the weapon, knees and elbows that bend, a head at real scale (a grown man is about seven and a half heads tall), folds in the cloth, straps and pouches.",
    "Same functions and poses as the old one, so that models only change their import. Kneeling and lying down look like it, and walking has at least four different steps.",
    "Move the 1950s soldiers over first (`ls scripts/art/hd/models/*-1950-*`), then the 2050 ones that are still in use. The Front's headscarf hangs as cloth instead of two red triangles on the cheeks.",
    "Keep the old figure as `infantry-rig-blocks.mjs`; no model file is deleted."],
   area="scripts/art/hd, art/units", read=("docs/design-system/unit-art-spec.md", "docs/gameplay/units-1950.md"))
RA("RA02", "Draw boulders, ruins, and burnt, felled and shot-up trees in 3D for all three climates", "M", ["GT04", "M12"],
   "M12 gave matches 88 living trees and bushes and 156 small ground details. Large rocks and ruins are still flat outlines that no match shows, and a forest looks the same after a battle.",
   ["For each climate, 10 or more large rocks: single boulders, groups and flat outcrops, none alike.",
    "Burnt and felled versions of the trees in `scripts/art/hd/nature/plants.mjs`, at least 4 of each per climate. Grow them from seeds with the same tools, so that light, size and colours match.",
    "Trees torn up by gunfire (Markus, 27 Dec 2026: \"im imagining tree branches getting torn up\"), for M24: for at least 6 trees per climate the same tree shot up (branches torn and hanging, thin crown), stripped (bare broken limbs, pale splintered wood) and as a shattered stump, standing in the same place in the picture. For growing back: green shoots on a stump, new leaves on a burnt trunk, and a young tree, at least 3 of each per climate. Also 6 or more loose torn-off branches per climate to lie on the ground, and small flying leaves, twigs and splinters.",
    "Ruins: 3 or more each of a broken wall, a burnt-out car, a collapsed roof and a shell hole with rubble.",
    "Write to new sprite ids (`n-rocks-temperate`, `n-ruins-temperate` and so on). A name that ends in the climate loads only in matches of that climate. Place rocks and ruins through `src/rendering/terrainVariety.js`; what blocks movement must also block it on the map. Keep the files of GT04, and don't draw the living trees again."],
   area="art/shared, scripts/art/hd, src/rendering")
RA("RA03", "Redraw the crystals and the oil seep in 3D", "M", ["GT09"],
   "The crystal is what the whole story is about, and it is a flat icon.",
   ["Common Cherenkovite as broad pale blue prisms and the rich kind as tall violet-blue spires, both see-through with light inside, growing in 12 steps out of cracked ground. Keep the colours of GT09.",
    "Diesel seep: thick black oil with a rainbow edge that bubbles slowly, on land and at sea.",
    "A soft glow on the ground that GV09 can light at night.",
    "Show the new pictures in matches. Today `ChunkedTerrainRenderer.js` draws crystals and seeps as plain shapes and never loads the art files.",
    "Each plant of crystal is a sprite of its own in the layer of M28, not painted into the ground: today one step of growth redraws a whole block of 16 x 16 tiles (about 29 ms). Shift, turn and size them a little by map position, so that no even grid shows."],
   read=("docs/design-system/terrain-art-spec.md", "docs/expansion-2050/storyboard-1950-first-war.md"))
RA("RA04", "Redraw strip mines, metal seams and cliffs in 3D", "L", ["GT01", "GT02", "GT03"],
   "A strip mine should look like a hole in the ground. In a match it is a black shape with small squares on its edge.",
   ["Terraces that step down with real shadow, a haul road with wheel tracks, loose rubble at the foot of each step, and a pit floor that is darker the deeper it is.",
    "Seams that lie in the rock wall and floor, not on top of it: steel ore in rust red and grey bands, copper in green and orange, limestone for concrete in pale layers. Each has a full, half-dug and empty state.",
    "The same rock shapes for the cliffs of all three climates.",
    "Matches use these tiles instead of the plain shapes. Units still reach every seam by the ramp.",
    "The crater in the middle of the map gets the same treatment: today it is four flat blue rings with grey blocks around them (`src/map/mapFeatures.js`). A torn rim, earth thrown outwards and glowing crystal at the bottom."],
   read=("docs/design-system/terrain-art-spec.md",))
RA("RA05", "Redraw wrecks, rubble, fields, crates and the supply plane in 3D", "M", ["GV05", "GV07", "GT07"],
   "What lies on the ground after a battle and around a farm still belongs to the old flat set.",
   ["Wrecks of a light car, a truck, a tank and a heavy tank: burnt steel, turret blown off, one wheel gone. A fallen aircraft. Rubble for each size of building. Leave explosions, fire and smoke to the effects work.",
    "Wheat in six steps from ploughed earth to bales, and pasture with a wooden fence and a trough. Animals are moving creatures with their own job, so leave them out.",
    "Supply plane, parachute, crate and drums as 1950s models."])
RA("RA06", "Redraw the plainest 2050 vehicles that stay in use", "L", ["QA11"],
   "Six machines of the Equatorial Reclamation Front and one Mandate tank were made from very few parts: a box, a red lid and a gun.",
   ["Draw anew as `b-2050-apc`, `b-2050-main-tank`, `b-2050-heavy-tank`, `b-2050-builder`, `b-2050-artillery`, `b-2050-bomber` and `a-2050-special-1`, with the jobs and sizes the 2050 list gives them. Point `units-2050.json` at them.",
    "Hatches, sights, road wheels, hoses, stowage, armour blocks and worn paint, at least as detailed as `b-scout` and `a-aa`. Red is a stripe or a mark, not a whole roof.",
    "Keep the old files. The Syndicate's machines have their own jobs (SY01 to SY17)."],
   area="scripts/art/hd/models, art/units", read=("docs/design-system/unit-art-spec.md", "docs/expansion-2050/units-buildings-and-naval-2050.md"))
RA("RA07", "Player colour that keeps light, wear and detail", "M", ["F09"],
   "In a match, roofs and whole vehicles turn into flat blue or red patches, so good models look unfinished. The colour mask of a building is drawn without any light on it, and some masks cover most of the roof.",
   ["In `render-hd-buildings.mjs`, light the mask like `render-hd-units.mjs` does (its white material keeps bumps and shadow) instead of using a plain white one, so seams and shade stay visible under the colour.",
    "Keep the coloured area under about 15% of what is visible: a stripe, a band, a flag, a door. The UN's construction crawler, the ore works and the blast wall are the worst now.",
    "In `autoTagLegacyTeamMeshes`, stop picking whole roof plates on older vehicles; choose narrow parts.",
    "Render the masks again for everything still in use. Models and base pictures don't change."],
   area="scripts/art/hd, art/buildings, art/units", read=("docs/design-system/building-art-spec.md", "docs/design-system/unit-art-spec.md"),
   gate="One base of each side in a match in blue, red and yellow, before and after; owner still clear at 50% zoom; the mask of every sprite covers 5% to 15% of its opaque pixels, checked by a test; screenshots in the PR.")
# Markus, 27 Dec 2026: "Barbed wire should look more like a chain link fence". Only the look changes, not what it does in a match (B06).
RA("RA08", "Barbed Wire as a chain-link fence", "S", ["F09"],
   "Markus: \"Barbed wire should look more like a chain link fence\". Today it is a few thick black hoops on a concrete slab between four striped bollards.",
   ["Redraw `a-1950-wire-fence`: a grey galvanised chain-link fence, a mesh of diamonds you can see through, stretched tight between thin round steel posts with a rail or tension wire at top and bottom. Three thin strands of barbed wire run along the top on short angled arms.",
    "Make the mesh a cut-out texture with see-through holes, coarse enough that the diamonds still read at game size and don't flicker when you zoom. Its shadow shows the mesh too.",
    "Take away the hoops, the thick slab and the striped bollards. The posts stand in small concrete feet on the bare ground. The owner's colour is a small sign on the mesh.",
    "Keep the id, the 1x1 tile and the height of 0.6 tiles. Neighbours join into one unbroken fence: straight, corner, T, cross, end and single post.",
    "Damaged: mesh torn and sagging, a post bent. Crushed by a tank: mesh and posts flat on the ground. Draw a new build menu picture.",
    "Keep the old model file, renamed, as with the other redraws."],
   area="scripts/art/hd/buildings, art/buildings/a-1950-wire-fence", read=("docs/gameplay/buildings-1950.md", "docs/design-system/building-art-spec.md"))
RA("RA09", "Chain-link mesh on the two 2050 walls", "S", ["RA08", "QA11"],
   "The 2050 sandbag wall carries the same wire hoops, and the Front's chain-link wall has thick bars instead of mesh.",
   ["Use the mesh of RA08 on both. `a-wall`: a low chain-link panel on the sandbags instead of the wire hoops. `b-wall`: real diamond mesh between its posts instead of the bars.",
    "Sizes, ids and the rest of both walls stay. Keep the old model files, renamed."],
   area="scripts/art/hd/buildings, art/buildings", read=("docs/design-system/building-art-spec.md", "docs/expansion-2050/units-buildings-and-naval-2050.md"))
# Markus, 27 Dec 2026: "The spore trees need to look more like diseased and leafless trees". Only the look changes, not what they do (EC01, EC29).
RA("RA10", "Spore trees (Blossom Trees) as diseased, leafless trees", "S", ["GT09"],
   "Markus: \"The spore trees need to look more like diseased and leafless trees\". Today the drawing is a blue lollipop with round leaf clumps, and a match shows only a few blue circles.",
   ["A real tree that is dying: no leaves at all, a crooked trunk that leans, bare twisted branches that fork into thin broken twigs, and roots that lift the ground. It must still read as a tree from above.",
    "The disease: bark in grey and dark brown that peels and splits, swollen lumps and open sores on the trunk, black rot, and dead bark and twigs on the ground. Thin veins of Cherenkovite glow pale blue in the cracks.",
    "The spores come from a few small, half-open growths on the trunk and thick branches. Idle: the veins pulse faintly. Venting: the growths open and a thin pale dust drifts away with the wind. No round blobs, flowers or fruit, and never green.",
    "At least 4 different trees, so that fields don't all look alike, and one set per climate: a dead olive or oak on grass, a dead acacia in the desert, a bare birch with frost on the bark in winter. Healthy trees of RA02 keep their leaves or snow, so a sick one stands out at 50% zoom.",
    "Show them in matches: `_drawMapFeaturesOverlay` in `src/rendering/ChunkedTerrainRenderer.js` draws circles today and never loads the art file. Which tree stands where comes from its map position, so every player sees the same one. The tree keeps its one tile and its rules; branches may reach over the neighbouring tiles. It is a sprite of its own in the layer of M28, so units walk behind it.",
    "New sprite ids (`n-spore-tree-temperate`, `-desert`, `-winter`); the old `blossom-tree` files stay."],
   area="art/shared, scripts/art/hd, src/rendering", read=("docs/design-system/terrain-art-spec.md", "docs/expansion-2050/storyboard-1950-first-war.md", "src/rendering/ChunkedTerrainRenderer.js"),
   gate=REDRAW_GATE + " Also a screenshot from a running match in each climate, with a spore tree beside healthy trees.")
GFX_IDS += ["RA07", "RA08", "RA10"] + [f"RA0{i}" for i in range(1, 6)]
# Markus, 27 Dec 2026, with a request for more kinds of terrain: Western Australia "as an example for bonus missions". Bonus missions wait until the
# first campaign can be played, as he asked for the second campaign the same day.
RA("RA11", "Western Australia terrain set for bonus missions", "L", ["M12", "RA02", "RA04", "CM05"],
   "A fourth climate with a look of its own: deep iron-red earth, bleached white quartz sand, pink lakes and reef-blue sea.",
   ["Tiles: red pindan earth, orange gravel, white quartz sand, grey-green spinifex plain, pink salt lake with a white crust, reef water that goes from turquoise to deep blue, red dirt road. 16 versions of plain ground, 3 of every edge, as `scripts/art/terrainTiles.js` makes for the other climates.",
    "Plants from seeds in `scripts/art/hd/nature/plants.mjs`: ghost gum, boab, mulga, grass tree, banksia, spinifex rings, wildflower carpets in pink, white and yellow. At least 28 trees and bushes and 45 ground details.",
    "Rocks: banded red ironstone, domes like beehives, limestone pinnacles, termite mounds.",
    "Real colours there are stronger than in the other climates. Keep the ground quiet enough that units of every player colour stand out at 50% zoom.",
    "Add the climate to `BIOMES`, to the map generator and editor, and to `WOODS`, `DETAILS` and the patch colours in `src/rendering/terrainVariety.js`. Only matches in this climate load it."],
   area="art/shared, scripts/art, src/rendering, src/map, src/mapgen", read=("docs/design-system/terrain-art-spec.md", "src/rendering/terrainVariety.js"),
   gate="A match on a generated map in this climate, with coast, salt lake, bush and base; units of all player colours still stand out; `npm run atlas` stays inside the texture budget; screenshots in the PR.")
GFX_IDS += ["RA11"]
RA("RA12", "Draw all wild, farm and village animals in 3D", "M", ["GT07", "EC14"],
   "Moving herds still use the flat 2D oval/stick drawings from `art/shared/livestock`, mirrored horizontally so the sun flips, and ranches had no horse sprite.",
   ["Build 12 organic 3D HD PBR species (`deer`, `gazelle`, `reindeer`, `kangaroo`, `sheep`, `pig`, `hen`, `goat`, `cow`, `horse`, `camel`, `dog`) in `scripts/art/hd/animals/` under the shared 50 deg orthographic camera and sun rig.",
    "Render each species under `art/shared/n-animal-<species>` in 16 clockwise facings (`density: 2`, `displayScale: 0.5`, `team: false`) with `graze`, `idle`, `walk`, `run` and `death` animations, keeping `art/shared/livestock` and `art/shared/farm-resources` untouched.",
    "Wire `n-animal-<species>` into matches with smooth 16-facing turning, distance-paced stepping, graze/idle cycling, and non-graphic fall fadeout; add `horse` (2 horses beside 3 cattle) to Tier 3 ranches; add `?debug=roster&view=animals` and the `herd` cheat command."],
   area="art/shared, scripts/art/hd/animals, src/game, src/ecs, src/rendering, src/dev",
   read=("docs/gameplay/farms-and-herds.md", "docs/design-system/unit-art-spec.md"),
   gate="All 12 species show in `?debug=roster&view=animals` (graze & walk) with 0 clipped cells; temperate, desert and winter match screenshots beside a 1950s tank/building; `npm run atlas` stays within budget; Jest and CI green.")
GFX_IDS += ["RA12"]
# Markus, 27 Dec 2026: "a comprehensive building roster broken down by settlement scale" (villages, big towns, major cities, and buildings of
# the story), with the tip to build modular kits. CV21 to CV28 hold what the rows above did not have yet; the list page maps every item.
CV("CV21", "1950s villages: small trades, faith, water and the edge of the village", "M", ["CV01"],
   "The small things that make a village more than a row of houses.",
   ["Trades and shops: smithy with a workshop, corner grocer, butcher, tea house, fuel pump with a kiosk, cold store, barn, windmill, pump house and a short wooden jetty.",
    "People: duplex, one-room school, tiny post office, roadside shrine, chapel, square cistern and a cemetery with its wall.",
    "Edge: telegraph and power poles, small stone bridge, culvert, checkpoint booth with a barrier.",
    "Desert and green looks from the Coastal Stone and European Brick kits. The checkpoint booth can carry a side's flag; everything else belongs to the village.", ERA_1950])
CV("CV22", "1950s big town: homes, clinic, freight and light industry", "L", ["CV01", "CV12", "CV13", "CV14"],
   "Regional hubs of 2 to 4 floors: border garrison towns, depots and rail towns.",
   ["Homes and guests: workers' dormitory, villa, roadside inn. Public: small clinic (pale blue flag), bath house, covered market hall, bandstand. Shops for the street block of CV12: hardware shop, bookshop, chemist with a night bell.",
    "Freight: goods platform, siding with a signal box, lorry warehouse, weighbridge, concrete road bridge.",
    "Gas: `n-1950-gasworks` (4x3) makes town gas from coal: brick retort house, coal heap and a round gas holder that rises and sinks in its frame, with a `burning` state.",
    "Work and supply: cannery, textile mill, timber yard, small water works, substation, fuel depot with round tanks (`burning` state), radio mast, water reservoir.",
    "The substation and the fuel depot here belong to the town. They look plainer than the ones that sides build, and carry no side's colour.", CITY_LOOK, ERA_1950])
CV("CV23", "1950s major city: homes, government, university and faith", "L", ["CV01", "CV12", "CV13"],
   "The centres of Cairo, London, Geneva and Zurich, built from the same blocks with other kits.",
   ["Homes: European courtyard block (3x3, six floors), tenement, apartment tower (2x2, ten floors), grand residence, student hostel.",
    "Government: parliament (4x3), ministry, embassy with a garden wall and a plain flag mast, national archive, statue square with a triumphal arch.",
    "University as parts for about 5x4: lecture hall, laboratory, library and dormitory. The laboratory is where the story starts (panel 1.2).",
    "Faith: cathedral and grand mosque (3x3 each), equal in size and care.", CITY_LOOK, ERA_1950])
CV("CV24", "1950s major city: money, hospitals, grand hotel and transport", "L", ["CV01", "CV13", "CV14"],
   "The large buildings of trade, health and travel.",
   ["Money and trade: exchange with bank headquarters, company tower of glass and steel (twelve floors), shopping arcade, grand hotel (3x3, the one in Zurich where Geneva sells to both sides, panel 4.3).",
    "Health and safety: teaching hospital with three wings, isolation wing with its own gate, police headquarters, fire headquarters with six doors. No red cross or red crescent.",
    "Transport: grand central station (6x3, glass roof over the platforms), metro entrance, airport terminal with tower and two hangars, multi-storey car park, one flyover road.",
    "Airport ground as tiles that join: `n-1950-concrete-runway` (about 24x4, numbers, centre line, edge lights), taxiway and apron. Vehicles drive over it; nothing can be built on it. Shell holes show as damage.",
    "Container cranes belong to 2050: the 1950s port of CV17 loads with hooks and nets.", CITY_LOOK, ERA_1950])
CV("CV25", "1950s major city: heavy industry, power and culture", "L", ["CV01", "CV15", "CV16"],
   "The chimneys on one side of the city, and the opera on the other.",
   ["Industry and supply: city power plant with a turbine hall and stacks, steelworks, refinery and chemical works (both with a `burning` state), long freight warehouse, cold-storage hall, pumping station.",
    "`n-1950-gas-refinery` (5x4), at the edge of a city or alone in the desert: tall thin columns, pipe racks, round pressure tanks and a flare stack that lights the ground at night. States add `burning`; it burns harder than a petrol station. It is scenery that burns, not a source of diesel.",
    "Culture: opera house, stadium (6x4), botanical garden with a glass house, grand bazaar (4x3, covered lanes).",
    "The power plant has a second look with cold stacks and a chain on the gate, for the time when Geneva owns it (panel 4.7).", CITY_LOOK, ERA_1950])
CV("CV26", "1950s places of the story: loading bay, laboratory under the hill and Switching Hall", "M", ["CV01", "GT12"],
   "Three places from Storyboard I that no list had yet. The furnace, Station One and the medical tent are GT12; the wall, bunkers, field hospital and power towers are on the sides' own lists.",
   ["`n-1950-harvester-loading-bay` (3x2, ramp, hoppers, covered lorries): by day for ash, by night for crystal (panels 2.4 and 3.3).",
    "`n-1950-annex-entrance` (2x2, a villa above, a steel door and a lift below) and its test yard, for Geneva's first mission (panel 1.5).",
    "`n-1950-switching-hall` (4x3, marble hall with tall windows and a yard of switchgear), for Geneva's fourth mission (panel 4.7): lit, and going dark section by section.", ERA_1950])
CV("CV27", "2050 places of the story: frost wall, field array, cleaning station and boardroom tower", "M", ["QA11", "CV01"],
   "What Storyboard II still needs beside CU03, CU05 and SY18.",
   ["`n-2050-frost-wall`: wall sections that join, a gate and a radar pylon, iced over, whole and breached (panel 1.1).",
    "`n-2050-field-array`: the Front's dish on a trailer, folded and working, with its cable drum.",
    "`n-2050-cleaning-station` (3x2): lorries, soil bins and green trays, where cleaned land is handed back to farmers.",
    "`n-2050-boardroom-tower` (3x3): the tallest building in the game, white and quiet, with one lit floor at the top. It can't be captured or destroyed outside a mission."], read=(WAR2,))
CV("CV28", "2050 big towns and major cities", "L", ["QA11", "CV19", "CV20", "CV22", "CV23", "CV24", "CV25"],
   "The buildings of CV21 to CV25 as they stand in 2050.",
   ["Reuse the 1950s blocks. Swap roofs, fronts and signs, and add the White Composite and Plain Concrete kits: solar roofs, cables, water tanks, heat pumps, sealed windows on the side of the crystal fields.",
    "Draw new only what did not exist: longer runway with a drone pad, gas terminal with frosted tanks, container cranes and automatic quay, drone port, data hall, battery hall, grid control room, tall tower flats, wind turbines.",
    "Old landmarks stay and are worn: station, bazaar, opera, cathedral and grand mosque."], read=(WAR2,))
GFX_IDS += [f"CV{i}" for i in range(21, 27)]
# Markus, 28 Dec 2026: "do we have middle eastern style buildings in the civilian building queue?" The coast town (CV02, CV03), the grand
# mosque (CV23) and the grand bazaar (CV25) were there; the country, the old quarters and ordinary flats were not.
CV("CV29", "1950s Middle Eastern countryside: oasis, river village and desert road", "M", ["CV01"],
   "The land between the towns on desert maps, from the Nile valley to the Levant.",
   ["Oasis and river village: mud-brick house (1x1, three variants, palm-log beams showing), walled farm with a yard (2x2), tall pigeon tower, waterwheel turned by an ox, lifting pole well, domed village oven, palm grove hut and threshing floor.",
    "Desert road: caravan inn around a yard (3x3, one gate, stalls below and rooms above), small domed tomb of a holy man, police fort with a corner tower (2x2), roadside tea stall and a petrol drum stand.",
    "Herders' camp: long black goat-hair tents, open and closed, with a hearth, rugs and a pen for camels and goats.",
    "Look at photographs of the 1940s and 1950s for each and name the sources in the PR. Egypt, the Levant and the Gulf build differently, so say per building where it belongs; CV09 then uses only what fits the map.",
    "Flat roofs are strong enough for soldiers and carry the marks of U39; domes, tents and palm roofs are not.", ERA_1950])
CV("CV30", "1950s Middle Eastern old town and new streets", "L", ["CV01", "CV02"],
   "A desert town or city has an old heart and a modern edge, not only a mosque and a market.",
   ["Old quarter: tall town house with carved wooden bay windows (1x2 and 2x2), covered market lane as pieces that join (straight, corner, crossing, gate), bath house with small glass-studded domes, Koran school with a yard, public fountain house, town gate with a piece of old wall, coppersmith's and dyer's workshops.",
    "House with a wind tower for maps by the Gulf, and tower house of brick with white patterns for mountain maps in the south.",
    "New streets of the 1950s: flats of 3 to 5 floors with curved balconies and shutters, arcaded shop street, cinema with a painted sign, small railway station in the colonial style, villa with a garden wall and palms.",
    "Faiths side by side, all cared for: neighbourhood mosque with another shape of minaret than CV03, Greek or Armenian church, small synagogue.",
    "Signs carry invented names in Arabic and Latin letters. Let somebody who reads Arabic check them, or use none.",
    "They come in the four states of CV01, and CV18 uses them for the districts of desert cities instead of the European blocks.", CITY_LOOK, ERA_1950])
# Markus, 28 Dec 2026: "do we have a way to have an "Aladin" style street with that style buildings stacked next to one another?" No: every
# house stands alone on its own tiles, and the plan for a desert town has gaps between all of them. CV31 draws it, TW23 lays it out, U40 makes it playable.
CV("CV31", "1950s bazaar street: houses that share walls and stack up over narrow lanes", "L", ["CV01", "CV02", "CV30", "CV32"],
   "A crowded old lane as in Cairo, Fez or Aleppo, where houses lean on each other, climb over the lane and end in roofs at every height.",
   ["House pieces that touch without a seam: 1x1, 1x2 and 2x2, of 1 to 4 floors, with a plain wall on every side that a neighbour can cover. At least 12 fronts (door, shop opening, workshop, carved bay window, blind wall, stair) and 8 tops (terrace, dome, small room on the roof, washing, pigeon loft, water jars), so that 20 houses in a row don't repeat.",
    "Stacking: upper floors that stand out half a tile over the lane on wooden beams, smaller boxes set on larger ones, outside stairs from one roof to the next, and end pieces for corners and dead ends.",
    "Over the lane, as a layer of its own above people: stone arch, room that bridges the lane, wooden lattice roof with stripes of light, and cloths hung from house to house in faded red, blue and ochre.",
    "In the lane: carpet, spice, copper, lamp, cloth and fruit stalls, sacks, pots, a cart, cats, and lanterns that glow at night (GV09).",
    "Steps and low walls for lanes that climb a hill, in steps of half a floor.",
    "The four states of CV01 per house, and a ruined house leaves its neighbours' inner walls showing.",
    "Take real photographs of the 1940s and 1950s as the model and name them in the PR. Copy no picture, building or character from a film.", CITY_LOOK, ERA_1950],
   gate="A street of 30 houses on flat ground and one that climbs a hill, by day and by night, beside a main tank and a squad, at 100% and 50% zoom: no seams, no two equal neighbours, all four states, people in the lane can be seen. Screenshots in the PR.")
# Markus, 28 Dec 2026: "do we have terrace houses, that can be easily generated using the same or similar models with colours and roof styles
# changed to get a good collection of different looking buildings?" There was one row house (CV12), and variants were to be drawn by hand.
CV("CV32", "One house model gives many different houses", "M", ["CV01"],
   "Write a short recipe instead of a new model. The parts of CV01 fit together; this makes the houses out of them, and every civilian drawing row uses it.",
   ["`civilian-house.mjs`: a house is built from a list of choices: width and depth in tiles, floors (1 to 4), kit, roof (flat with edge, gable to the street, gable to the side, hipped, mansard, stepped or curved gable, dome), front (door left or right, steps, bay window, balcony, shop), windows and shutters, chimneys and roof things, age and wear.",
    "A recipe file per kit says which choices go together and how often, so that no stepped gable stands in the desert. A seed makes the same house again. One command draws a set: `node scripts/art/hd/render-hd-buildings.mjs --recipe terrace-brick --count 12`.",
    "Colours cost no pictures. Paint on walls and paint on doors, shutters and awnings go into two mask channels, as with clothes in GV30, and the game colours them (M43). Palettes per kit, made of real paint colours of the time: never the clear colours of teams.",
    "Sort out houses that look too much alike: compare them in small size and in solid black, and drop one of a pair.",
    "Parts that a player reads, such as a police lamp or a doctor's door, never come from chance."], read=(WAR1, "scripts/art/hd/building-parts.mjs"),
   gate="From one command each: 12 European terrace houses and 12 desert houses, in four states, on one contact sheet, plain and in five colours, with the drawing time and atlas space per house in the PR. Tests: same seed gives the same house, recipes only allow what fits, no two too alike.")
CV("CV33", "1950s terrace houses in whole rows", "M", ["CV32"],
   "Streets of houses that share walls, alike in shape and each one a little different, for green and winter towns and cities.",
   ["Rows of 4 to 12 houses, one tile wide and two deep, made with CV32: middle houses with plain side walls, end houses with a gable wall and windows, corner houses with a shop. They touch without a seam and step down a slope by half a floor.",
    "Five families, 8 to 12 houses each: plain brick workers' terrace, taller plastered town terrace with steps and railings, narrow gabled canal houses, terrace with iron lace balconies, and grey stone houses of an Alpine town. All with snow too.",
    "Each house has its own door, curtains, chimney pots and paint. Some are neglected, one in ten has a bricked-up window or a repaired roof.",
    "Backyards as pieces: wall, shed, washing line, coal bunker, vegetables, bicycle.",
    "`n-1950-row-house` of CV12 comes from here instead of being drawn twice.",
    "A bombed house leaves a gap with wallpaper and fireplaces on its neighbours' walls.", CITY_LOOK, ERA_1950],
   gate="A street of 24 houses from each family, flat and on a slope: no seams, no two equal neighbours, all four states and snow, at 100% and 50% zoom. Table with drawing time and atlas space. Screenshots in the PR.")
GFX_IDS += ["CV29", "CV30", "CV31", "CV32", "CV33"]
J("M43", "The game paints houses in different colours", "Map", "src/rendering, public/assets/data", "S", ["CV32"],
  read=["src/rendering/AtlasSprite.js", "src/rendering/BuildingLookSystem.js"],
  goal="One picture of a house serves for ten houses of other colours, without more download or memory for pictures.",
  do=["Colour the two mask channels of CV32 (walls; doors, shutters and awnings) from the palette of the house's kit, in the light and shade of the picture, not as a flat patch. The same drawing code serves clothes (GV30).",
      "Each house's colours follow from the match seed and its place. Neighbours never share a wall colour, and a street keeps to three or four that go together.",
      "Damage, night, snow and dirt lie over the paint. Colours never change the match and are the same for every player.",
      "The lowest graphics level (P04) may leave out the second channel."],
  gate="Tests: same seed gives the same colours, neighbours differ, no team colour in any palette, lowest level. A street of 24 houses from 6 pictures as a screenshot by day and night. Frame time with a whole city in view no more than 0.5 ms above today's.")

J("ST-ALL", "Roster complete: all stats rows merged", "Stats milestone", "milestone", "-", STAT_IDS,
  goal="All unit and building stats rows done; triggers the balance report (QA03).", gate="All S* rows merged.")

# ---------------------------------------------------------------- 2050 Expansion (Reclamation War + classic C&C / Orca Air Wing)
EX = lambda id, title, area, size, deps, goal, do=(), gate="", decisions=(): J(
    id, title, "2050 expansion", area, size, deps, goal=goal,
    read=["docs/expansion-2050/README.md", "docs/expansion-2050/units-buildings-and-naval-2050.md",
          "docs/expansion-2050/factions-and-xeno-ecology-2050.md"],
    do=do, gate=gate, decisions=decisions)
EX("EX01", "2050 edition: era selector ('classic' vs '2050') and data schema",
   "public/assets/data, src/data, src/ui", "M", ["F08", "UI08"],
   goal="The base game is the 1950s set and part two is the 2050 set (Markus, 27 Dec 2026; docs/gameplay/units-1950.md). Add an era ruleset selector ('classic' 1950s vs '2050' Reclamation War) to data schemas, loader and Skirmish Setup, mapping faction slots to the Northern Clean-Zone Mandate, NCZM (`factionA`), the Equatorial Reclamation Front, ERF (`factionB`) and the Geneva-Orbital Syndicate, GOS (`factionC`).",
   do=["Add `era: 'classic' | '2050'` filtering in `src/data/gameData.js` and JSON schemas.",
       "Add 2050 faction display names, HUD skins and unit/building overrides in `public/assets/data/`.",
       "Expose era toggle in Skirmish Setup (`UI08`) with the `'2050'` option selectable and badged `'Preview'` until `R12` (`v2.0.0`) graduates it (`Q85`)."],
   gate="Schema and loader tests pass for both eras; screenshot of Skirmish Setup era toggle with 2050 Preview badge.", decisions=["Q13", "Q85"])
EX("EX02", "2050 edition: tiered Cherenkovite ecology, Ion Storms and 2050 Visceroids",
   "src/ecs, src/mapgen", "L", ["EX01", "EC09", "U18"],
   goal="Implement 2050 Yellow/Amber/Red tiered crystal biomes, razor-vein thickets, seismic spore-vents, piezoelectric Ion Storms (grounding aircraft, boosting GOS power), and wild 2050 Visceroids that nobody controls (Q66).",
   do=["Add contamination tier layer (`yellow`, `amber`, `red`), creep tick and `razor-vein` / `spore-vent` hazards — enforcing the `SY06` locomotion rule where `hover` craft and steel-tracked `GOS` vehicles bypass `razor-vein` slowdown/damage while wheeled `GOS` trucks suffer normal `35%` slowdown and `6 HP/s` damage.",
       "Implement Ion Storm telegraph/active/dissipation cycle that grounds fixed-wing and VTOL aircraft alike (`Orca` air wing, `Strike Drone Jet`, `Solar Wing Bomber`, `White Cargo Jet`) and boosts `GOS` capacitor/power output by `+25%`.",
       "Wire wild Visceroid spawning and merging (`U26`); no faction tames them (Q66)."],
   gate="Deterministic sim tests for creep, vents, tracked-vs-wheeled GOS razor-vein rules, Ion Storm fixed-wing/VTOL grounding and Visceroid merging.")
EX("EX03", "2050 edition: amphibious hover and blue-water naval layer (incl. NCZM Missile Gunboat)",
   "src/ecs, src/map", "L", ["EX01", "M01", "U03", "NV09", "NV11"],
   goal="Build on the base game's ships, naval yard and pier (NV01-NV09), which already sail, dock, land and fight: don't write a second ship system. Add hover-amphibious and blue-water naval navigation layers, coastal Shipyard (`B15`) placement, and the 5 naval roles (`N01` NCZM Missile Gunboat Mk.III, `N02` Landing Transport/Hover Ferry, `N03` Missile Corvette, `N04` Capital Cruiser, `N05` Aircraft Carrier, which runs on the code of NV11).",
   do=["Extend passability and pathfinding for `hover` (land + surf + razor-veins); `naval` comes from NV02.",
       "The Syndicate's `U20` is a tracked amphibious vehicle (SY16), not a hovercraft: it uses the same land-and-water layer and leaves wheel or track marks, not spray, on land.",
       "Give the 2050 Shipyard and `N02` the coast placement and beach landing of NV03 and NV05.",
       "Wire `N01` NCZM Missile Gunboat Mk.III as the direct 2050 evolution of Tiberian Dawn's classic Gunboat."],
   gate="Pathfinding and Shipyard tests pass; coastal test map GIF.", decisions=["Q13"])
EX("EX04", "2050 edition: Drone Carriers, Reclamation Rigs, Sonic Inhibitors and EW Rigs",
   "src/ecs", "M", ["EX01", "C03"],
   goal="Implement 2050 tactical roles: autonomous `U18` Drone Carriers, polymorphic `U17` Reclamation Rigs (firebreak/soil reclaim/crystal overcharge), `U19` C-UAS Microwave EW umbrella, and `B16` Sonic Inhibitor / Reclamation Post.",
   do=["Add autonomous drone swarm lifecycle and carrier rebuild cooldown (`ERF` `Fiber-Optic FPV Swarm Van` wire-guided loitering drones vs `GOS` `Drone Launch Truck` `SY15` launching 4 small winged recon/strike drones `c-2050-drone`, plus `NCZM` tracked breaching/wingman UGV).",
       "Add faction-polymorphic tile actions for `U17` and storm-relay/microwave aura for `U19` (`GOS` eight-wheeled `Microwave Air-Defence / Counter-Drone` panel and `Relay and Battery Truck` `SY10` powering/linking adjacent uncrewed vehicles).",
       "Add creep pushback / storm-harvest aura for `B16`."],
   gate="Unit tests cover drone rebuild, EW counter aura and reclamation tile transitions.")
EX("EX19", "2050 art & roster pipeline: <prefix>-2050-<id> renderers, catalog specs, blue-crystal materials and matchSpriteIds era routing",
   "scripts/art, scripts/atlas, src/data, src/dev/rosterViewer.js, tests/unit", "M", ["F09", "F18", "SZ01"],
   goal="Make the HD renderers, catalogs, atlas packer, roster viewer and era sprite lookup handle `<prefix>-2050-<id>` models cleanly so every 2050 unit and building row (SY02-SY18, CU02-CU04, GA/B/C/N-X*, GA/B/C/N-Y*) can be rendered and loaded without altering any preserved `<prefix>-*` or `<prefix>-1950-*` drawing.",
   do=["Add all 2050 unit role specs (`reclamation-rig`, `drone-carrier`, `drone`, `ew-rig`, `hover-assault`, `grenadier-chem`, `commando`, `ssm-launcher`, `chinook-carryall`, `para-drop`, `airstrike-support`, `sabotage-team`, `hired-guard`, `food-harvester` 1x, `mine-truck` 2x, `mobile-mine` 2x, `oil-rig` 2x, `offshore-oil-rig` 2x, `tanker-barge` 2x, `supply-truck` 1x, `train` 3x1, `gunboat` 3x1, `landing-craft` 5x3, `frigate` 5x2, `cruiser` 8x3, `aircraft-carrier` 10x3, `vitrified-fauna`) to `scripts/art/unitCatalog.js` and 2050 building role specs (`reclamation-post` 2x2, `substation` 2x2, `pylon` 1x1, `desalination-plant` 3x2, `trauma-clinic` 2x2, `bio-reclamation-lab` 2x2, `automated-derrick` 2x2) to `scripts/art/buildingCatalog.js`.",
       "Add cyan-blue Cherenkovite material helpers (`#38BDF8` / `#00D4FF`) to `scripts/art/hd/materials.mjs` without altering legacy `#39FF14` used by preserved models.",
       "Extend `scripts/art/hd/render-hd-units.mjs`, `scripts/art/hd/render-hd-buildings.mjs`, `scripts/atlas`, and `tests/unit/unitSizes1950.test.js` to render, pack, and role-size-check `<prefix>-2050-<id>` (`a-`, `b-`, `c-`, `n-`) into `art/units/<prefix>-2050-<id>/` or `art/buildings/<prefix>-2050-<id>/` + `art/cameos/cameo-<prefix>-2050-<id>/`, leaving every existing `<prefix>-<id>` and `<prefix>-1950-<id>` untouched.",
       "Update `matchSpriteIds(factionId, entityId, era)` (`src/data/gameData.js`), `matchArtIds` (`src/data/matchArt.js`), and `?debug=roster` (`src/dev/rosterViewer.js`) so `era === '2050'` resolves explicit `def.sprite` -> `<prefix>-2050-<id>` -> preserved 2050 `<prefix>-<id>` and never loads `*-1950-*` sprites or superseded `c-*` Voltaic pod/coil atlases in 2050 matches (`P02`)."],
   gate="Unit and building renderer smoke tests render a `<prefix>-2050-*` sample without touching `<prefix>-*`; `matchSpriteIds`/`matchArtIds` unit tests verify 1950 vs 2050 isolation; `?debug=roster` toggles `1950` and `2050` views cleanly; `npm run build` and `npx jest` pass.")
EX("EX20", "2050 armour, weapon & data tables: units-2050.json, buildings-2050.json and 2050 damage matrix",
   "public/assets/data, src/data", "S", ["EX01", "EX19", "F19", "C02", "B01", "DS20", "DS27"],
   goal="Provide standalone schema-validated `units-2050.json` and `buildings-2050.json` tables plus the 2050 8-armour x 13-weapon damage matrix so per-unit/per-building 2050 stats rows (`SA/B/C/N-X*`, `SA/B/C/N-Y*`) never collide with 1950s `units.json`/`buildings.json`.",
   do=["Add the 8 2050 armour classes (`infantry`, `light`, `heavy`, `hover`, `drone`, `aircraft`, `naval`, `structure`) and 13 2050 weapon archetypes (`kinetic-rifle`, `autocannon`, `atgm`, `composite-main-gun`, `etc-railgun`, `thermobaric`, `hpm-cuas`, `fpv-loitering`, `sonic-catalyst`, `linac-particle-beam`, `aa-missile`, `naval-gun`, `anti-ship-missile`) with the `versus` multiplier matrix from Sections 1-2 of `docs/expansion-2050/units-buildings-and-naval-2050.md`.",
       "Create schema-validated `public/assets/data/units-2050.json` and `public/assets/data/buildings-2050.json` loaded by `EX01` when `era === '2050'`, supporting 2050 fields (`crewed`, `linkType`, `aps`, `mrsi`, `reclamationMode`, `droneSubUnit`, `stormBoost`, `sprite`) and falling back cleanly until each `S*-X*` / `S*-Y*` row populates its entry."],
   gate="JSON schema validation and Jest tests verify `era: '2050'` loads `units-2050.json`, `buildings-2050.json`, and all 13 weapon x 8 armour multipliers without affecting `classic` 1950s matches.",
   decisions=["Q49", "Q59"])
# The Syndicate on wheels, tracks and wings (Markus, 27 Dec 2026: "I don't like the pods as units for the syndicate. That is not
# realistic. Wheels, tracks, wings are still the standard to keep. The syndicate just has a lot more money to play with").
# New drawings get new ids, `c-2050-<role>`; the first drawings, `c-<role>`, stay in the repo ("dont remove any units or buildings already built").
SY_PARTS = "scripts/art/hd/syndicate-parts.mjs"
SY_READ = ["docs/expansion-2050/factions-and-xeno-ecology-2050.md", "docs/expansion-2050/units-buildings-and-naval-2050.md",
           "docs/design-system/unit-art-spec.md", SY_PARTS]
# role, name, moves on, size of the job, what it looks like, what replaces what
SYNDICATE = [
    ("scout", "LiDAR Recon Car", "six wheels", "S",
     "A very low six-wheeled car, half the height of a tank, with a thin sensor mast that folds and one small gun mount.", "the glass bubble on tracks"),
    ("light-tank", "Compact Combat Vehicle", "two tracks", "S",
     "A small flat tracked hull with a slim remote turret and one thin electric-assisted gun.", "the round dome with a ringed arc barrel"),
    ("main-tank", "Rail Combat Vehicle", "two tracks", "S",
     "A long low tracked tank with six road wheels a side, a flat turret without hatches and one long square-sided railgun barrel.", "the dome with two coil drums"),
    ("heavy-tank", "Twin-Rail Heavy Tank", "two wide tracks", "S",
     "The widest and longest tank of the set: seven road wheels a side, a wide wedge turret and two railgun barrels side by side, with battery boxes along the back.",
     "the round dome with ringed barrels and coil masts"),
    ("apc", "Eight-Wheel Security Carrier", "eight wheels", "S",
     "A long smooth eight-wheeled carrier with a wedge nose, a rear ramp at ground level for the guards inside and a small remote gun.", "the box with a dome on top"),
    ("artillery", "Automatic Gun Truck", "eight wheels", "S",
     "An eight-wheeled truck with an automatic howitzer in a closed white turret at the back. Two rear legs only brace it while it fires: `fire` lowers them and rocks the truck back.",
     "the crystal lobber with rings"),
    ("aa", "Microwave Air-Defence Truck", "eight wheels", "S",
     "An eight-wheeled truck that carries one large flat square microwave panel, tilted up and turning on a ring. No horns, no coils.", "the coil mast with discharge horns"),
    ("special-1", "Particle-Beam Carrier", "eight wheels", "S",
     "A long eight-wheeled carrier built around one straight accelerator tube that runs the whole length of the vehicle, with cooling fins and a short beam opening at the front.",
     "the ringed coil spire with glowing glass posts"),
    ("special-2", "Relay and Battery Truck", "eight wheels", "S",
     "An eight-wheeled truck with a row of battery boxes and a flat antenna panel that folds up on a short mast. It powers and links the machines around it.", "the big open dish on a dome"),
    ("harvester", "Magnetic Drum Harvester", "two wide tracks", "S",
     "Keep the harvester size (1.5x). A tracked harvester with a wide magnetic drum on two arms in front and a closed white hopper with a level window. "
     "The `harvest` animation lowers the drum to the ground. The crystal it carries is blue, not green.", "the open vat with green crystal"),
    ("builder", "Crawler Factory", "four track units", "M",
     "Keep the builder size (3x). A long flat platform on four separate track units, one at each corner, like the crawler that carried Moon rockets. "
     "Two robot arms and a folded gantry lie on its deck; `deploy` lowers the platform and unfolds them.", "the ribbed ball with a coil on top"),
    ("air", "Strike Drone Jet", "wings", "M",
     "A jet without a cockpit: swept wings, a flat nose, two small tail fins and its weapons inside the belly. Two covered fans in the wings let it lift off and land on the "
     "helipad that is already drawn, as the Ryan XV-5 did in 1964. In the air it flies on its wings.", "the pod with two ring rotors"),
    ("bomber", "Solar Wing Bomber", "wings", "M",
     "One very long, thin wing covered in dark solar cells, with four electric propellers, two slim tail booms and a white bomb bay under the middle. It keeps the airship's job: "
     "it stays high up for a very long time and drops gliding bombs. Its wingspan is the widest shape in the air.", "the airship"),
    ("drone-carrier", "Drone Launch Truck", "eight wheels", "M",
     "An eight-wheeled truck with a block of square launch tubes that tilts up. It keeps four small winged drones in the air; draw the drone too, as `c-2050-drone`.",
     "the four small quadcopters of the older list"),
    ("hover-assault", "Amphibious Assault Vehicle", "two tracks", "M",
     "A boat-shaped tracked vehicle with a folding bow plate and two water jets at the back, with a small automatic gun turret. Draw `move` on land and on water.", "the three-hulled hover pod"),
    ("chinook-carryall", "White Cargo Jet", "wings", "M",
     "A large white cargo jet with high wings, four engines, a tall tail and a rear ramp. Draw a closed and an open ramp, and a vehicle on a pallet under three parachutes as `c-2050-para-drop`. "
     "This is the plane that brings the Syndicate's machines in Storyboard II.", "the orbital drop shroud and quad-lift"),
]
J("SY01", "2050 Syndicate on wheels, tracks and wings: shared parts and look", "2050 expansion", SY_PARTS, "M", ["DS-OK", "F09"],
  goal="One set of parts that makes every Syndicate (GOS) machine of 2050 look real and expensive: ordinary tracks, wheels and wings, built with far more money than the other two sides have.",
  read=SY_READ[:3] + ["scripts/art/hd/render-hd-units.mjs", "scripts/art/hd/voltaic-parts.mjs"],
  do=["Write `addSyndicateTracks` (long, low, flat on the ground, with side skirts and plain road wheels), `addSyndicateWheels` (6 or 8 large wheels, the front ones steer) and `addSyndicateWing`, each with its `move` animation.",
      "The look: low flat hulls in clean matte white, large smooth plates with tight joints, dark grey running gear, thin copper cooling strips and one narrow dark sensor window. Only a small steady blue light shows the crystal power inside.",
      "Nobody rides in the fighting machines, so they have no hatches, windows or ladders. Money shows in finish and precision, not in odd shapes.",
      "Never: pods, bubbles, round domes, raised narrow track units, hover skirts, legs, rings on barrels, coils, glass balls or lightning.",
      "Keep it apart from the others in solid black: the Mandate's tanks are wide, boxy, crewed and caged; the Front's are sloped, patched and low. The Syndicate's are long, thin-lined and smooth.",
      "Team colour goes on flat panels of the hull and turret (DS13), never on tracks, wheels or lights.",
      "Leave `voltaic-parts.mjs` and all `c-<role>` drawings as they are."],
  gate="A test render of one tracked, one wheeled and one winged body, 0 clipped cells, beside `a-main-tank` and `b-main-tank` in colour and in solid black at game size, in the PR.")
SY_IDS = []
SY_BY_ROLE = {}
for i, (uid, name, runs_on, size, look, instead) in enumerate(SYNDICATE, 2):
    nid, drawn = f"SY{i:02d}", uid in {u for u, _, _ in UNITS}
    SY_IDS.append(nid)
    SY_BY_ROLE[uid] = nid
    J(nid, f"2050 Syndicate {'redraw' if drawn else 'drawing'}: {name} (`{uid}`, {runs_on})", "2050 expansion",
      f"scripts/art/hd/models/c-2050-{uid}.mjs, art/units/c-2050-{uid}, art/cameos/cameo-c-2050-{uid}", size, ["SY01", "EX19"],
      read=SY_READ,
      goal=f"The Syndicate's `{uid}` of 2050 moves on {runs_on}. It replaces {instead}, and keeps the same job in a fight.",
      do=[look,
          f"Build it from the SY01 parts as the new sprite `c-2050-{uid}`, with every facing, `idle`, `move`, `fire` or its working animation, `death` and a cameo.",
          (f"Keep the first drawing, `c-{uid}`, and its files: Markus asked that nothing already built is removed. EX08 switches the 2050 list to the new sprite once it is drawn."
           if drawn else "It has no drawing yet, so nothing is replaced in the game.")],
      gate=f"`?debug=roster` shows `c-2050-{uid}` at every facing with 0 clipped cells; it reads apart from the other Syndicate machines by outline at 100% and 50% zoom; "
           + (f"a picture of `c-{uid}` and the new one side by side in the PR." if drawn else "screenshot in the PR."))
SY_IDS.append("SY18")
J("SY18", "2050 Syndicate building redraw: Orbital Asteroid Uplink (`superweapon`, 3x3)", "2050 expansion",
  "scripts/art/hd, art/buildings/c-2050-superweapon, art/cameos/cameo-c-2050-superweapon", "S", ["SY01", "EX19"],
  read=SY_READ,
  goal="Draw the 2050 Syndicate's Tier-4 `superweapon` building as the **Orbital Asteroid Uplink** (`c-2050-superweapon`, 3x3) that guides captured mineral asteroids down onto target coordinates (Q80).",
  do=["Build a clean matte-white ceramic and burnished-copper 3x3 complex matching the SY01 palette: a low armored telemetry bunker, a heavy gimballed deep-space phased-array tracking dish, and a laser-transponder mast that locks skyward during `active`/`fire`.",
      "Zero Tesla coils, lightning rings, pods, domes or legs. Team colour goes on flat hull/bunker panels (DS13), never on lights or dish faces.",
      "Build it via `node scripts/art/hd/render-hd-buildings.mjs c-2050-superweapon` with build-up stages, idle, active/fire, unpowered, damaged, heavily damaged, destroyed rubble, team-colour mask and a DS10 cameo.",
      "Keep the first drawing, `c-superweapon` (GEC Resonance Storm Spire), and its files untouched in the repo (60-building preservation rule). EX08 switches the 2050 GOS `superweapon` entry to `c-2050-superweapon`."],
  gate="`?debug=roster` shows every state of `c-2050-superweapon` aligned to the 3x3 grid with 0 clipped cells and zero coils/pods; side-by-side screenshot with `c-superweapon` in the PR.",
  decisions=["Q14", "Q80"])

# ---------------------------------------------------------------- Individual 2050 unit & building graphics/stats rows
# Every preserved drawing (`a-*`, `b-*`, `c-*`) stays untouched in the repo. Reused sprites get only an `S*-X/Y*` stats row;
# missing roles, Peace-Merger swaps, green-#39FF14-crystal fixes, 2050 economy/naval/grid/rail assets and all GOS c-2050-*
# replacements get individual `G*-X/Y*` graphics rows plus their own `S*-X/Y*` stats row in units-2050.json / buildings-2050.json.
# Tuple formats:
#   unit:     (role_id, name, cls, tier, sprite, art_mode, art_notes, stat_notes, extra_deps, extra_dec)
#     art_mode: "reuse" (existing sprite, no G row), "draw" (new G{fk}-X** row), or existing row id like "SY02" / "CU02"
#   building: (role_id, name, w, h, tier, sprite, art_mode, art_notes, stat_notes, extra_deps, extra_dec)
_READ_2050_U = ["docs/expansion-2050/units-buildings-and-naval-2050.md", "docs/expansion-2050/factions-and-xeno-ecology-2050.md",
                "docs/design-system/unit-art-spec.md"]
_READ_2050_B = ["docs/expansion-2050/units-buildings-and-naval-2050.md", "docs/expansion-2050/factions-and-xeno-ecology-2050.md",
                "docs/design-system/building-art-spec.md"]
_GOS_CLEAN = "Clean matte-white ceramic, titanium and copper cooling strips per SY01; zero pods, domes, coils, spheres, hover skirts, legs or green crystal."
_BLUE_CRYSTAL = "All visible crystals are cyan-blue Cherenkovite (#38BDF8/#00D4FF), never legacy neon green; keep the preserved `<prefix>-*` files untouched."
_NAV_2050 = ["EX03", "NV01"]
_CARRIER_2050 = ["EX03", "NV11"]

UNITS_2050 = {
    "A": [
        ("builder", "NCZM Mk.IV Modular MCV", "vehicle", 1, "a-builder", "reuse", "", "3x builder, deploys into NCZM HQ.", [], []),
        ("harvester", "NCZM Armoured Vacuum Harvester", "vehicle", 2, "a-2050-harvester", "draw",
         "1.5x heavy tracked NBC harvester in olive-slate composite based on `a-harvester`. " + _BLUE_CRYSTAL,
         "1.5x, Tier 2 Cherenkovite harvester (`Q59`), high armour & low spill on destruction.", [], []),
        ("rifle", "NCZM Exo-Sealed Garrison Rifleman", "infantry", 1, "a-rifle", "reuse", "", "T1 `kinetic-rifle`, sealed suit immune to Yellow crystal.", [], []),
        ("rocket", "NCZM Smart-ATGM & MANPADS Trooper", "infantry", 1, "a-rocket", "reuse", "", "T1 `atgm` + emergency AA.", [], []),
        ("engineer", "NCZM NBC Combat Engineer", "infantry", 1, "a-engineer", "reuse", "", "Captures buildings (`Q47`), repairs hulls, fits `CU01` bypass rigs.", [], ["Q47"]),
        ("scout", "NCZM Hum-vee Mk.IV", "vehicle", 1, "a-scout", "reuse", "", "6x6 sensor recon, spots stealth and fauna.", [], []),
        ("apc", "NCZM Amphibious Tracked APC", "vehicle", 2, "a-apc", "reuse", "", "Carries 6 infantry with firing ports, amphibious, APS smoke.", [], []),
        ("light-tank", "NCZM Light Escort Tank", "vehicle", 2, "a-light-tank", "reuse", "", "T2 `composite-main-gun` skirmisher.", [], []),
        ("main-tank", "NCZM Predator Mk.IV MBT", "vehicle", 2, "a-2050-main-tank", "draw",
         "Start from `a-main-tank`; add composite ERA side blocks, cylindrical roof `aps` launchers and anti-FPV cage slats while keeping `a-main-tank` untouched.",
         "T2 `composite-main-gun`, roof `aps` intercept charges (`EX10`), crushes infantry (`Q15`).", ["EX10"], ["Q15"]),
        ("artillery", "NCZM Self-Propelled MRSI Howitzer", "vehicle", 3, "a-artillery", "reuse", "", "T3 indirect siege with `mrsi` 4-round rapid burst (`EX10`).", ["EX10"], []),
        ("aa", "NCZM Dual-Mode MLRS", "vehicle", 2, "a-aa", "reuse", "", "T2 `aa-missile` / light ground rocket carrier.", [], ["Q12"]),
        ("special-1", "NCZM Rail-Assisted Siege Tank", "vehicle", 3, "a-special-1", "reuse", "", "T3 Peace-Merger `etc-railgun` bunker breaker with slag blade.", [], []),
        ("special-2", "NCZM Thermobaric Purge & CIWS Bastion", "vehicle", 3, "a-2050-special-2", "draw",
         "Heavy tracked composite chassis replacing unarmed `a-special-2` (keep `a-special-2` untouched): twin stubby thermobaric mortars, roof 35mm airburst CIWS turret and NBC rear scrubbers.",
         "T3 `thermobaric` firebreak purge + 35mm C-UAS point defence (`EX04`, `EX10`).", ["EX04", "EX10"], []),
        ("air", "NCZM ORCA Mk.IV Assault VTOL", "air", 3, "a-2050-orca", "draw",
         "Start from `a-air` (keep untouched): tilting twin ducted turbofans with blue-gold exhaust rings, shark-nose tandem canopy, chin 30mm chain gun and ventral ATGM pods; hover, bank, fire, flare-dodge and storm-landing frames.",
         "T3 VTOL gunship (`autocannon` + `atgm`), re-arms at `a-2050-orca-pad`, grounded in Ion Storms (`EX02`).", ["EX02"], ["Q12"]),
        ("heavy-tank", "NCZM Mammoth Tank Mk.IV", "vehicle", 4, "a-2050-heavy-tank", "draw",
         "Start from `a-heavy-tank` (keep untouched): quad-track composite hull, twin 150mm rail-assisted cannons, dual AA pods, roof `aps` canisters and anti-FPV slat cage.",
         "T4 flagship heavy tank (`etc-railgun` + `aa-missile`), `aps`, crushes infantry & clears razor-veins.", ["EX10"], ["Q15"]),
        ("bomber", "NCZM ORCA Strike Bomber", "air", 4, "a-2050-orca-bomber", "draw",
         "Start from `a-bomber` (keep untouched): quad-ducted heavy VTOL Orca bomber with armoured ventral thermobaric bay and flare dispensers.",
         "T4 `thermobaric` bunker-buster bomber, re-arms at `a-2050-orca-pad`, grounded in Ion Storms (`EX02`).", ["EX02"], ["Q12"]),
        ("reclamation-rig", "NCZM Slag-Burner Firebreak UGV", "vehicle", 2, "a-2050-reclamation-rig", "draw",
         "Uncrewed tracked NBC firebreak rig with front articulated slag blade, twin fuel-air purge nozzles and amber warning strobe.",
         "T2 `crewed: false` (`EX09`), sterilises Yellow/Amber tiles (90 s lock) & caps spore-vents (`EX04`).", ["EX04", "EX09"], ["Q64"]),
        ("drone-carrier", "NCZM Tracked Breaching & Wingman UGV Carrier", "vehicle", 2, "a-2050-drone-carrier", "draw",
         "Heavy tracked carrier towing/launching compact armoured wingman breaching UGVs; draw the sub-unit too as `a-2050-wingman-ugv`.",
         "T2 loyal-wingman mine/FPV absorber (`EX04`, `EX09`), rebuilds lost wingman UGVs on cooldown.", ["EX04", "EX09"], ["Q64"]),
        ("ew-rig", "NCZM 35mm Skyranger Hard-Kill C-UAS Truck", "vehicle", 2, "a-2050-ew-rig", "draw",
         "Armoured 8x8 composite air-defence truck with compact radar dome and 35mm programmable airburst cannon turret.",
         "T2 `hpm-cuas` / 35mm airburst flak (`2.0x` vs `drone`), stealth detector & hardened Ion Storm relay (`EX04`, `EX09`).", ["EX04", "EX09", "EX10"], []),
        ("hover-assault", "NCZM Amphibious Gun-Barge", "hover", 2, "a-2050-hover-assault", "draw",
         "Boxy armoured NBC amphibious hover-barge with heavy bow ramp, side ducted fans and roof autocannon turret.",
         "T2 `hover` amphibious skirmisher, crosses rivers/surf/razor-veins without penalty (`EX03`).", ["EX03"], []),
        ("grenadier-chem", "NCZM Airburst Grenadier", "infantry", 2, "a-2050-grenadier-chem", "draw",
         "Heavy sealed NBC infantryman carrying programmable 40mm cluster grenade launcher and chest bandolier.",
         "T2 `thermobaric` splash anti-garrison/anti-infantry specialist.", [], []),
        ("commando", "NCZM Heavy Recon Commando", "infantry", 3, "a-2050-commando", "draw",
         "Armoured special-ops infantryman with suppressed anti-materiel rifle, helmet optic and C4 satchel pack.",
         "T3 long-range sniper/anti-materiel & C4 demolition commando.", [], []),
        ("ssm-launcher", "NCZM Autonomous MRSI Tactical Missile Carrier", "vehicle", 3, "a-2050-ssm-launcher", "draw",
         "Uncrewed 8x8 matte olive-slate launcher truck with armoured vertical/angled twin-box tactical missile pod and rear stabiliser jacks.",
         "T3 `crewed: false`, `mrsi` 4-round shoot-and-scoot launcher (`EX09`, `EX10`).", ["EX09", "EX10"], ["Q64"]),
        ("chinook-carryall", "NCZM ORCA Carryall Heavy VTOL", "air", 3, "a-2050-orca-carryall", "draw",
         "Heavy twin-ducted tilt-rotor Orca transport airframe with rear troop ramp and ventral magnetic/sling clamp for lifting vehicles.",
         "T3 air transport carrying 8 infantry or 1 underslung vehicle (`U24`), grounded in Ion Storms (`EX02`).", ["EX02"], ["Q12"]),
        ("airstrike-support", "NCZM A-10II Close-Support Strike Jet", "air", 3, "a-2050-airstrike-support", "draw",
         "Twin-engine armoured close-support jet with dorsal nacelles, nose rotary cannon and underwing thermobaric pods.",
         "Support-call off-map twin-pass `thermobaric` strike called from `B07` Communications Center.", ["EX02"], ["Q12"]),
        ("gunboat", "NCZM Missile Gunboat Mk.III", "ship", 1, "a-2050-gunboat", "draw",
         "3x1 composite littoral patrol gunboat with twin rapid-fire missile pods, 30mm C-UAS nose turret and wake/sink frames.",
         "T1 `naval` `3x1`, direct 2050 evolution of classic Gunboat (`EX03`).", _NAV_2050, ["Q13"]),
        ("landing-craft", "NCZM Armoured Bow-Ramp Landing Ship", "ship", 1, "a-2050-landing-craft", "draw",
         "5x3 heavy steel bow-ramp amphibious landing ship with open vehicle well, animated ramp and empty/loaded looks.",
         "T1 `naval` `5x3`, carries 6 infantry or 2 heavy / 3 light vehicles, beaches cleanly (`NV05`).", _NAV_2050, ["Q13"]),
        ("frigate", "NCZM VLS & 35mm Airburst Littoral Frigate", "ship", 3, "a-2050-frigate", "draw",
         "5x2 faceted composite frigate with VLS missile cells, 35mm airburst turrets and enclosed sensor mast.",
         "T3 `naval` `5x2` fleet AA, C-UAS and anti-ship escort.", _NAV_2050, ["Q13"]),
        ("cruiser", "NCZM Railgun Bombardment Cruiser", "ship", 4, "a-2050-cruiser", "draw",
         "8x3 heavy armoured bombardment cruiser with separately rotating twin railgun deck turrets and icebreaker bow.",
         "T4 `naval` `8x3` long-range shore-siege `etc-railgun` capital ship.", _NAV_2050, ["Q13"]),
        ("aircraft-carrier", "NCZM Orca Carrier", "ship", 4, "a-2050-aircraft-carrier", "draw",
         "10x3 broad armoured crewed flight-deck carrier with angled island and empty deck + damaged-deck variant for 6 Orcas (`NV11`).",
         "T4 `naval` `10x3` sailing airfield carrying 6 Orca aircraft (`EX03`, `NV11`).", _CARRIER_2050, ["Q13"]),
        ("food-harvester", "NCZM NBC Sealed Combine Harvester", "vehicle", 1, "a-2050-food-harvester", "draw",
         "1x modernised sealed-cab tracked/wheeled combine with wide rotary header and enclosed rear grain/livestock hopper.",
         "1x T1 food harvester matching `EC14` rules.", [], []),
        ("mine-truck", "NCZM Armoured 8x8 Ore Hauler", "vehicle", 1, "a-2050-mine-truck", "draw",
         "2x composite-armoured 8x8 dump truck with deep lifting tipper, empty/full ore states and zero crystal glow.",
         "2x T1 ore hauler for `EC18` strip-mine & `Q80` asteroid craters.", [], []),
        ("mobile-mine", "NCZM NBC Bucket-Wheel Seam Miner", "vehicle", 1, "a-2050-mobile-mine", "draw",
         "2x heavy tracked NBC seam miner with folded/deployed bucket-wheel boom, stabiliser jacks and spent state.",
         "2x T1 one-way deploying solid-seam miner (`Q63`, `EC13`), mines `Q80` asteroid craters.", ["EC13"], ["Q63"]),
        ("oil-rig", "NCZM Automated Land Drilling & Helium Rig", "vehicle", 2, "a-2050-oil-rig", "draw",
         "2x sealed composite mobile drilling rig with folding truss derrick, pump beam and helium separator module.",
         "2x T2 one-way deploying onshore oil & helium rig (`Q68`, `Q69`).", ["EC16"], ["Q68"]),
        ("offshore-oil-rig", "NCZM Armoured Jack-Up Offshore Rig", "vehicle", 3, "a-2050-offshore-oil-rig", "draw",
         "2x amphibious pontoon-tracked jack-up drilling barge with deployed legs, derrick, flare boom and helium pod.",
         "2x T3 marine oil seep rig (`Q68`, `Q69`).", ["EC16"], ["Q68"]),
        ("tanker-barge", "NCZM Armoured Amphibious Crude/Helium Tanker", "vehicle", 3, "a-2050-tanker-barge", "draw",
         "2x armoured amphibious tanker carrying twin crude cylinders and rear pressurised helium spheres.",
         "2x T3 offshore oil & helium hauler (`Q68`).", ["EC16"], ["Q68"]),
        ("supply-truck", "NCZM Armoured Field Fuel Bowser", "vehicle", 1, "a-2050-supply-truck", "draw",
         "1x armoured 6x6 composite fuel bowser with retractable refuel booms and empty/full gauge.",
         "1x T1 field refueller (`FU01`).", [], []),
        ("train", "NCZM Composite Electro-Diesel & Armoured Railgun Consist", "vehicle on rails", 1, "a-2050-train", "draw",
         "3x1 modern sleek olive-slate composite locomotive + goods car (empty/loaded + armoured T3 variant) on 14 px gauge.",
         "3x1 `EC22` rail consist spawned by 2050 rail stations.", [], []),
    ],
    "B": [
        ("builder", "ERF Stealth Crawler MCV", "vehicle", 1, "b-builder", "reuse", "", "3x builder, deploys into ERF HQ.", [], []),
        ("harvester", "ERF Skimmer Harvester", "vehicle", 2, "b-2050-harvester", "draw",
         "1.5x angular charcoal-slate harvester based on `b-harvester` with side air-cushion skirts and front scoop. " + _BLUE_CRYSTAL,
         "1.5x Tier 2 fastest Cherenkovite harvester (`Q59`).", [], []),
        ("rifle", "ERF Delta Reclamation Rifleman", "infantry", 1, "b-2050-rifle", "draw",
         "Ranged T1 infantryman in weathered tan/slate field vest, bandana/visor and compact carbine (replaces close-range `b-rifle`; keep `b-rifle` untouched).",
         "T1 ranged `kinetic-rifle` infantryman (fixes ERF T1 infantry gap).", [], []),
        ("rocket", "ERF Smart-ATGM / Bazooka Raider", "infantry", 1, "b-2050-rocket", "draw",
         "T1 agile anti-armour trooper with shoulder-fired smart ATGM launcher and rear reload tubes (replaces `b-rocket` flamethrower; keep `b-rocket` untouched).",
         "T1 `atgm` + light AA infantryman.", [], []),
        ("engineer", "ERF Saboteur Engineer", "infantry", 1, "b-engineer", "reuse", "", "Captures buildings (`Q47`), repairs hulls, fits `CU01` bypass rigs.", [], ["Q47"]),
        ("scout", "ERF Raider Buggy", "vehicle", 1, "b-scout", "reuse", "", "Fast light recon/raider, spots stealth and fauna.", [], []),
        ("apc", "ERF Assault APC", "vehicle", 2, "b-apc", "reuse", "", "Fast 6-wheel troop carrier with 6 infantry slots & firing ports.", [], []),
        ("light-tank", "ERF Light Tank Mk.III", "vehicle", 2, "b-light-tank", "reuse", "", "T2 agile skirmisher tank.", [], []),
        ("main-tank", "ERF Raider MBT", "vehicle", 2, "b-main-tank", "reuse", "", "T2 rapid wedge flanker MBT.", [], []),
        ("artillery", "ERF Mobile Artillery", "vehicle", 3, "b-artillery", "reuse", "", "T3 fast siege howitzer.", [], []),
        ("aa", "ERF Recon Bike Mk.III", "vehicle", 2, "b-aa", "reuse", "", "T2 fast interceptor bike (`aa-missile`).", [], ["Q12"]),
        ("special-1", "ERF Stealth Tank Mk.IV", "vehicle", 3, "b-special-1", "reuse", "", "T3 cloaked ambush raider (`atgm`).", [], []),
        ("special-2", "ERF Sonic-Catalyst Disruption Tank", "vehicle", 3, "b-2050-special-2", "draw",
         "Sleek angular slate-and-tan tracked chassis replacing `b-special-2` Flame Tank (keep untouched): dorsal parabolic acoustic-catalyst resonator dish with concentric cyan ripple `fire` animation.",
         "T3 `sonic-catalyst` tank, clears Blueglass and stuns `GOS` capacitors (`EX04`).", ["EX04"], []),
        ("air", "ERF Goliath Heavy Bombardment Quadcopter", "air", 3, "b-2050-air", "draw",
         "Full-size unmanned dark-slate four-rotor combat quadcopter (replacing crewed `b-air` Apache; keep untouched) carrying underbelly mortar bombs & AT mines.",
         "T3 `crewed: false` `rf`-linked heavy quadcopter (`EX02`, `EX09`), 2x HPM vulnerable.", ["EX02", "EX09"], ["Q12", "Q64"]),
        ("heavy-tank", "ERF Twin-Barrel Breakthrough Tank", "vehicle", 4, "b-heavy-tank", "reuse", "", "T4 twin-gun modular missile breakthrough tank.", [], ["Q15"]),
        ("bomber", "ERF Banshee Stealth Strike Wing", "air", 4, "b-bomber", "reuse", "", "T4 radar-evading strike wing, grounded in Ion Storms (`EX02`).", ["EX02"], ["Q12"]),
        ("reclamation-rig", "ERF Dead-Lattice Soil Reclaimer", "vehicle", 2, "b-2050-reclamation-rig", "draw",
         "Hover-skirted/wheeled weathered-tan chassis with folding parabolic sonic-catalyst dish and soil-assay rack.",
         "T2 converts Yellow/Amber tiles into fertile green earth with credit bounty & caps spore-vents (`EX04`).", ["EX04"], []),
        ("drone-carrier", "ERF Fiber-Optic FPV Swarm Van", "vehicle", 2, "b-2050-drone-carrier", "draw",
         "Low faceted 6x6 launch van with angled multi-cell FPV cassette rack and rear spool reels; draw sub-unit too as `b-2050-fpv-drone`.",
         "T2 `linkType: 'fiber-optic'` (`EX09`): launches 5 jam-proof loitering FPV drones (`EX04`).", ["EX04", "EX09"], ["Q64"]),
        ("ew-rig", "ERF RF Spoofing & Hover Relay Van", "vehicle", 2, "b-2050-ew-rig", "draw",
         "Hover/amphibious sleek communications van with telescoping flat EW mast, decoy pods and solar awning.",
         "T2 RF-jamming umbrella, stealth detector & hardened Ion Storm drone relay (`EX04`, `EX09`).", ["EX04", "EX09"], []),
        ("hover-assault", "ERF Hydro-Skimmer Raider", "hover", 2, "b-2050-hover-assault", "draw",
         "Sleek faceted amphibious hovercraft with pleated rubber skirt, twin ducted pusher fans and rapid autocannon.",
         "T2 `hover` signature ERF raider: zero razor-vein slowdown/damage (`EX03`).", ["EX03"], []),
        ("grenadier-chem", "ERF Dead-Lattice Catalyst Purger", "infantry", 2, "b-2050-grenadier-chem", "draw",
         "Sealed reclamation hazmat infantryman with twin backpack resonator tanks and nozzle spraying blue-grey acoustic-catalyst mist (zero green poison; keep `b-rifle` untouched).",
         "T2-3 `sonic-catalyst` trooper, neutralises Blueglass & disrupts `GOS` shields.", [], []),
        ("commando", "ERF Vehicle Hijacker & Salvage Commando", "infantry", 3, "b-2050-commando", "draw",
         "Agile stealth commando in dark mesh thermal cloak with grappling/bypass toolkit and compact carbine.",
         "T3 steals/hijacks enemy vehicles and salvages wrecks (`U22`).", [], []),
        ("ssm-launcher", "ERF Catalyst Cruise-Rocket Truck", "vehicle", 3, "b-2050-ssm-launcher", "draw",
         "Fast low 6x6 launcher truck carrying inclined twin cruise-rocket tubes with rear blast deflector.",
         "T3 long-range `sonic-catalyst` / splash rocket launcher.", [], []),
        ("chinook-carryall", "ERF Heavy Cargo Octocopter", "air", 3, "b-2050-chinook-carryall", "draw",
         "Full-size unmanned dark-slate eight-rotor heavy cargo octocopter with underslung strap bay.",
         "T3 `crewed: false` air transport (8 infantry or 1 vehicle), grounded in Ion Storms (`EX02`, `EX09`).", ["EX02", "EX09"], ["Q12", "Q64"]),
        ("airstrike-support", "ERF C-17 Stealth Cargo Drop-Jet", "air", 3, "b-2050-airstrike-support", "draw",
         "Faceted low-observable high-wing four-engine tactical cargo jet with rear drop ramp.",
         "Support delivery jet for ERF `B06` Airstrip vehicle drops.", ["EX02"], ["Q12"]),
        ("gunboat", "ERF USV Sea-Drone Wolfpack", "ship", 1, "b-2050-gunboat", "draw",
         "3x1 low-profile wave-piercing matte-slate unmanned explosive/torpedo surface drone with stub antenna.",
         "T1 `naval` `3x1`, `crewed: false`, `linkType: 'rf'` / autonomous wave-piercer (`EX03`, `EX09`).", _NAV_2050 + ["EX09"], ["Q13", "Q64"]),
        ("landing-craft", "ERF Air-Cushion Hover Ferry", "ship", 1, "b-2050-landing-craft", "draw",
         "5x3 fast wide-deck amphibious air-cushion hover ferry with bow ramp and empty/loaded states.",
         "T1 `naval` `5x3`, beaches cleanly on any shore (`NV05`).", _NAV_2050, ["Q13"]),
        ("frigate", "ERF Stealth Anti-Ship Corvette", "ship", 3, "b-2050-frigate", "draw",
         "5x2 faceted tumblehome stealth corvette with recessed sea-skimming missile bays and low thermal mast.",
         "T3 `naval` `5x2` fast `anti-ship-missile` & AA escort.", _NAV_2050, ["Q13"]),
        ("cruiser", "ERF USV / Drone-Carrier Cruiser", "ship", 4, "b-2050-cruiser", "draw",
         "8x3 twin-hull hydrofoil cruiser with rear USV launch well, forward quadcopter pad and deck missiles.",
         "T4 `naval` `8x3` launches USV sea-drone & quadcopter waves (`EX03`, `EX04`).", _NAV_2050 + ["EX04"], ["Q13"]),
        ("aircraft-carrier", "ERF Converted Drone Carrier", "ship", 4, "b-2050-aircraft-carrier", "draw",
         "10x3 converted container-ship hull with flat slate flight deck, side island and empty/damaged deck states for 5 heavy quadcopters (`NV11`).",
         "T4 `naval` `10x3` cheap fast-rebuild carrier for 5 heavy quadcopters (`EX03`, `NV11`).", _CARRIER_2050, ["Q13"]),
        ("food-harvester", "ERF Hydro-Skim Agri-Harvester", "vehicle", 1, "b-2050-food-harvester", "draw",
         "1x light weathered-tan delta harvester with wide folding header and slatted ventilated crop/livestock bed.",
         "1x T1 food harvester matching `EC14` rules.", [], []),
        ("mine-truck", "ERF Articulated Basin Dump Truck", "vehicle", 1, "b-2050-mine-truck", "draw",
         "2x rugged articulated 6x6 tipper hauler in slate-and-tan with tarpaulin rim and empty/full ore states.",
         "2x T1 ore hauler for `EC18` strip mines & `Q80` asteroid craters.", [], []),
        ("mobile-mine", "ERF Modular Core-Drill Rig", "vehicle", 1, "b-2050-mobile-mine", "draw",
         "2x low modular tracked/skid core-drill rig with unfolding drill frame, auger and spent look.",
         "2x T1 one-way deploying solid-seam miner (`Q63`, `EC13`), mines `Q80` asteroid craters.", ["EC13"], ["Q63"]),
        ("oil-rig", "ERF Modular Skid Drilling Rig", "vehicle", 2, "b-2050-oil-rig", "draw",
         "2x portable modular tan/slate land drilling rig with hinged lattice mast and compact helium separator.",
         "2x T2 one-way deploying onshore oil & helium rig (`Q68`, `Q69`).", ["EC16"], ["Q68"]),
        ("offshore-oil-rig", "ERF Amphibious Hover-Pontoon Rig", "vehicle", 3, "b-2050-offshore-oil-rig", "draw",
         "2x amphibious pontoon/hover drilling barge with jack-up spuds, folding derrick, flare and helium pod.",
         "2x T3 marine oil seep rig (`Q68`, `Q69`).", ["EC16"], ["Q68"]),
        ("tanker-barge", "ERF Amphibious Fuel & Helium Barge", "vehicle", 3, "b-2050-tanker-barge", "draw",
         "2x sleek amphibious pontoon tanker with twin fuel bladders/tanks and rear spherical helium tanks.",
         "2x T3 offshore oil & helium hauler (`Q68`).", ["EC16"], ["Q68"]),
        ("supply-truck", "ERF Rapid-Refuel Pick-Up Rig", "vehicle", 1, "b-2050-supply-truck", "draw",
         "1x nimble 4x4 tactical refuel pickup with baffled tank, hose reel and empty/full states.",
         "1x T1 field refueller (`FU01`).", [], []),
        ("train", "ERF Heavy Diesel-Electric Basin Consist", "vehicle on rails", 1, "b-2050-train", "draw",
         "3x1 weathered slate-and-tan twin-cab diesel-electric locomotive + cargo flatcar (empty/loaded) on 14 px gauge.",
         "3x1 `EC22` rail consist spawned by 2050 rail stations.", [], []),
    ],
    "C": [
        ("builder", "GOS Crawler Factory", "vehicle", 1, "c-2050-builder", SY_BY_ROLE["builder"], "", "3x uncrewed four-track builder (`SY12`), deploys into GOS HQ.", [], ["Q54"]),
        ("harvester", "GOS Magnetic Drum Harvester", "vehicle", 2, "c-2050-harvester", SY_BY_ROLE["harvester"], "", "1.5x uncrewed tracked harvester (`SY11`, `Q59`), blue crystal.", [], ["Q54"]),
        ("rifle", "GOS Corporate Security Guard", "infantry", 1, "c-2050-rifle", "draw",
         "Clean matte-white/slate tactical contractor in visor helmet with compact flechette carbine (replaces Voltaic `c-rifle`; keep untouched).",
         "T1 `kinetic-rifle` contractor, zero T1 crystal.", [], []),
        ("rocket", "GOS Anti-Armour Contractor", "infantry", 1, "c-2050-rocket", "draw",
         "Corporate contractor in white/grey composite armour with compact smart-missile tube (replaces `c-rocket`; keep untouched).",
         "T1 `atgm` + light AA contractor.", [], []),
        ("engineer", "GOS Field Systems Engineer", "infantry", 1, "c-2050-engineer", "draw",
         "White-and-copper systems technician with diagnostic tablet & repair kit (replaces Voltaic `c-engineer`; keep untouched).",
         "Captures buildings (`Q47`), repairs hulls, no coils.", [], ["Q47"]),
        ("scout", "GOS LiDAR Recon Car", "vehicle", 1, "c-2050-scout", SY_BY_ROLE["scout"], "", "6-wheel uncrewed recon (`SY02`), vulnerable to razor-veins (`SY06`), never panics.", ["EX09"], ["Q54", "Q64"]),
        ("apc", "GOS Eight-Wheel Security Carrier", "vehicle", 2, "c-2050-apc", SY_BY_ROLE["apc"], "", "8-wheel carrier (`SY06`), 6 infantry, vulnerable to razor-veins.", [], ["Q54"]),
        ("light-tank", "GOS Compact Combat Vehicle", "vehicle", 2, "c-2050-light-tank", SY_BY_ROLE["light-tank"], "", "Tracked uncrewed ETC skirmisher (`SY03`, `EX09`), ignores razor-veins.", ["EX09"], ["Q54", "Q64"]),
        ("main-tank", "GOS Rail Combat Vehicle", "vehicle", 2, "c-2050-main-tank", SY_BY_ROLE["main-tank"], "", "Tracked uncrewed `etc-railgun` MBT (`SY04`, `EX09`), ignores razor-veins.", ["EX09"], ["Q54", "Q64"]),
        ("artillery", "GOS Automatic Gun Truck", "vehicle", 3, "c-2050-artillery", SY_BY_ROLE["artillery"], "", "8-wheel uncrewed automatic howitzer (`SY07`), braces rear stabiliser jacks.", ["EX09"], ["Q54", "Q64"]),
        ("aa", "GOS Microwave Air-Defence Truck", "vehicle", 2, "c-2050-aa", SY_BY_ROLE["aa"], "", "8-wheel `hpm-cuas` truck (`SY08`, `2.0x` vs `drone`), +25% in Ion Storms.", ["EX02", "EX09"], ["Q12", "Q54"]),
        ("special-1", "GOS Particle-Beam Carrier", "vehicle", 3, "c-2050-special-1", SY_BY_ROLE["special-1"], "", "8-wheel `linac-particle-beam` carrier (`SY09`), +25% in Ion Storms.", ["EX02", "EX09"], ["Q54", "Q64"]),
        ("special-2", "GOS Relay and Battery Truck", "vehicle", 3, "c-2050-special-2", SY_BY_ROLE["special-2"], "", "8-wheel RF relay & mobile capacitor bank (`SY10`, `EX04`, `EX09`).", ["EX04", "EX09"], ["Q54", "Q64"]),
        ("air", "GOS Strike Drone Jet", "air", 3, "c-2050-air", SY_BY_ROLE["air"], "", "Cockpitless swept-wing lift-fan jet (`SY13`), extends relay, grounded in Ion Storms.", ["EX02", "EX09"], ["Q12", "Q64"]),
        ("heavy-tank", "GOS Twin-Rail Heavy Tank", "vehicle", 4, "c-2050-heavy-tank", SY_BY_ROLE["heavy-tank"], "", "Wide-tracked uncrewed twin `etc-railgun` tank (`SY05`), ignores razor-veins.", ["EX09"], ["Q15", "Q54", "Q64"]),
        ("bomber", "GOS Solar Wing Bomber", "air", 4, "c-2050-bomber", SY_BY_ROLE["bomber"], "", "Long solar flying-wing bomber (`SY14`), grounded in Ion Storms (`EX02`).", ["EX02"], ["Q12"]),
        ("reclamation-rig", "GOS Crystal Resonance Seeder UGV", "vehicle", 2, "c-2050-reclamation-rig", "draw",
         "Uncrewed tracked chassis with dorsal flat crystal-resonator emitter and copper heat-sinks. " + _GOS_CLEAN,
         "T2 `crewed: false`, overcharges Yellow/Amber seams (+50% yield) & caps/taps spore-vents (`EX04`, `EX09`).", ["EX04", "EX09"], ["Q54", "Q64"]),
        ("drone-carrier", "GOS Drone Launch Truck", "vehicle", 2, "c-2050-drone-carrier", SY_BY_ROLE["drone-carrier"], "", "8-wheel launch truck keeping 4 winged `c-2050-drone`s airborne (`SY15`, `EX04`, `EX09`).", ["EX04", "EX09"], ["Q54", "Q64"]),
        ("ew-rig", "GOS Eight-Wheel HPM Counter-Drone & Storm-Relay Truck", "vehicle", 2, "c-2050-ew-rig", "draw",
         "Eight-wheeled smooth white carrier with wide planar microwave dish and pop-up flat relay blade. " + _GOS_CLEAN,
         "T2 `hpm-cuas` (`2.0x` vs `drone`), stealth detector & Ion Storm relay (`EX04`, `EX09`).", ["EX04", "EX09"], ["Q54", "Q64"]),
        ("hover-assault", "GOS Amphibious Assault Vehicle", "hover", 2, "c-2050-hover-assault", SY_BY_ROLE["hover-assault"], "", "Boat-shaped tracked swimmer with water jets (`SY16`), no hover skirt.", ["EX03"], ["Q54"]),
        ("grenadier-chem", "GOS Bio-Crystal Seeder / Hazmat Contractor", "infantry", 2, "c-2050-grenadier-chem", "draw",
         "Clean white sealed corporate hazmat specialist with dual blue-crystal aerosol canisters and precision sprayer.",
         "T2-3 contractor immune to crystal dust, neutralises bunkers/infantry (zero green poison).", [], []),
        ("commando", "GOS Neural-Link Remote Override Specialist", "infantry", 3, "c-2050-commando", "draw",
         "Elite white-and-slate operator with wrap-around neural-link visor, backpack directional antenna and PDW.",
         "T3 `EX10` Remote Override hijacks enemy `crewed: false` UGVs (no effect on crewed hulls).", ["EX10"], []),
        ("ssm-launcher", "GOS Eight-Wheel Rocket Truck", "vehicle", 3, "c-2050-ssm-launcher", "draw",
         "Eight-wheeled white chassis with closed flush-panel elevating multi-tube precision rocket pod. " + _GOS_CLEAN,
         "T3 `crewed: false` long-range precision rocket artillery (`EX09`).", ["EX09"], ["Q54", "Q64"]),
        ("chinook-carryall", "GOS White Cargo Jet", "air", 3, "c-2050-chinook-carryall", SY_BY_ROLE["chinook-carryall"], "", "High-wing 4-engine jet dropping 3 vehicles on parachutes (`SY17`, `EX11`).", ["EX02", "EX11"], ["Q12"]),
        ("airstrike-support", "GOS Stratospheric Relay Glider", "air", 3, "c-2050-airstrike-support", "draw",
         "Ultra-high-aspect matte-white twin-tail unmanned glider with dark upper solar cells and belly optical/relay strip.",
         "Support call restoring Ion Storm drone links & vision sweep.", ["EX02", "EX09"], ["Q12", "Q64"]),
        ("gunboat", "GOS Autonomous Trimaran Drone-Boat", "ship", 1, "c-2050-gunboat", "draw",
         "3x1 sleek matte-white triple-hull unmanned patrol boat with compact flat HPM panel and blue status strip. " + _GOS_CLEAN,
         "T1 `naval` `3x1`, `crewed: false`, `hpm-cuas` & light rail turret (`EX03`, `EX09`).", _NAV_2050 + ["EX09"], ["Q13", "Q64"]),
        ("landing-craft", "GOS Autonomous Catamaran Drop-Barge", "ship", 1, "c-2050-landing-craft", "draw",
         "5x3 enclosed white catamaran drop-barge with gantry rails, bow ramp and empty/loaded states. " + _GOS_CLEAN,
         "T1 `naval` `5x3`, beaches cleanly (`NV05`).", _NAV_2050, ["Q13"]),
        ("frigate", "GOS Trimaran HPM-Screen Corvette", "ship", 3, "c-2050-frigate", "draw",
         "5x2 wide-beam white trimaran escort with flush VLS doors and flat dorsal microwave panel. " + _GOS_CLEAN,
         "T3 `naval` `5x2` fleet C-UAS/AA & anti-ship screen.", _NAV_2050, ["Q13"]),
        ("cruiser", "GOS Orbital-Relay Sea Fortress", "ship", 4, "c-2050-cruiser", "draw",
         "8x3 wide white trimaran capital ship with flat phased-array uplink deck, LINAC beam bar and twin rail turrets. " + _GOS_CLEAN,
         "T4 `naval` `8x3` tightens `EX11` (`Q80`) asteroid drop guidance; its guns charge +25% in Ion Storms, which blind the asteroid.", _NAV_2050 + ["EX02"], ["Q13", "Q80"]),
        ("aircraft-carrier", "GOS White Jet Carrier", "ship", 4, "c-2050-aircraft-carrier", "draw",
         "10x3 smooth white uncrewed-deck carrier with minimal low sensor island and empty/damaged deck states for 5 Strike Drone Jets (`NV11`). " + _GOS_CLEAN,
         "T4 `naval` `10x3` carrying 5 Strike Drone Jets (`SY13`, `EX03`, `NV11`).", _CARRIER_2050, ["Q13"]),
        ("food-harvester", "GOS Autonomous Agri-Combine", "vehicle", 1, "c-2050-food-harvester", "draw",
         "1x clean white autonomous wheeled/tracked combine with enclosed hopper and copper trim. " + _GOS_CLEAN,
         "1x T1 `crewed: false` food harvester (`EC14`).", [], ["Q54"]),
        ("mine-truck", "GOS Automated 8-Wheel Ore Hauler", "vehicle", 1, "c-2050-mine-truck", "draw",
         "2x cabless white 8-wheel electric ore hauler with deep flush tipper and empty/full ore states. " + _GOS_CLEAN,
         "2x T1 `crewed: false` ore hauler for `EC18` & `Q80` asteroid craters.", [], ["Q54"]),
        ("mobile-mine", "GOS Uncrewed Tracked Asteroid/Seam Miner", "vehicle", 1, "c-2050-mobile-mine", "draw",
         "2x white tracked automated seam excavator with compact folded rotary cutter, stabiliser jacks and spent state. " + _GOS_CLEAN,
         "2x T1 one-way deploying miner (`Q63`, `EC13`), mines `Q80` asteroid craters.", ["EC13"], ["Q54", "Q63"]),
        ("oil-rig", "GOS White Automated Bore Rig", "vehicle", 2, "c-2050-oil-rig", "draw",
         "2x white automated drilling rig with folding truss derrick and compact helium recovery pod. " + _GOS_CLEAN,
         "2x T2 one-way deploying onshore oil & helium rig (`Q68`, `Q69`).", ["EC16"], ["Q54", "Q68"]),
        ("offshore-oil-rig", "GOS Autonomous Catamaran Drilling Rig", "vehicle", 3, "c-2050-offshore-oil-rig", "draw",
         "2x white twin-hull amphibious jack-up drilling barge with deployed legs, sleek derrick and helium pod. " + _GOS_CLEAN,
         "2x T3 marine oil seep rig (`Q68`, `Q69`).", ["EC16"], ["Q68"]),
        ("tanker-barge", "GOS Autonomous Twin-Hull Tanker", "vehicle", 3, "c-2050-tanker-barge", "draw",
         "2x white cabless amphibious twin-hull tanker with recessed crude cylinders and helium spheres. " + _GOS_CLEAN,
         "2x T3 offshore oil & helium hauler (`Q68`).", ["EC16"], ["Q68"]),
        ("supply-truck", "GOS Mobile Battery & Coolant Truck", "vehicle", 1, "c-2050-supply-truck", "draw",
         "1x smooth white 6x6 autonomous battery-bank truck with charging cable boom and charge indicator. " + _GOS_CLEAN,
         "1x T1 field clean-energy/coolant resupply (`FU01`).", [], ["Q54"]),
        ("train", "GOS Autonomous White Mag-Traction Railcar", "vehicle on rails", 1, "c-2050-train", "draw",
         "3x1 sleek windowless white electric rail locomotive + enclosed goods car (empty/loaded) on 14 px gauge. " + _GOS_CLEAN,
         "3x1 `EC22` rail consist spawned by 2050 rail stations.", [], []),
        ("sabotage-team", "GOS Sabotage Team", "infantry", 2, "c-2050-sabotage-team", "CU02", "",
         "T2 stealth two-person sabotage team (`CU01`): switches off enemy buildings for 60 s.", [], []),
    ],
}

BUILDINGS_2050 = {
    "A": [
        ("hq", "NCZM Construction Yard", 5, 5, 1, "a-hq", "reuse", "", "5x5 HQ (`Q56`).", [], []),
        ("power", "NCZM Power Plant", 2, 2, 1, "a-power", "reuse", "", "T1 power (`Q16`).", [], ["Q16"]),
        ("power-adv", "NCZM Advanced Power Plant", 2, 3, 2, "a-power-adv", "reuse", "", "T2 clean power (`Q16`).", [], ["Q16"]),
        ("refinery", "NCZM Cherenkovite Refinery", 4, 4, 1, "a-2050-refinery", "draw",
         "4x4 heavy armoured refinery based on `a-refinery`. " + _BLUE_CRYSTAL,
         "4x4 T1 ore / T2 Cherenkovite drop-off (`Q56`, `Q59`).", [], []),
        ("barracks", "NCZM Barracks", 2, 2, 1, "a-barracks", "reuse", "", "Trains NCZM infantry.", [], []),
        ("factory", "NCZM Weapons Factory", 5, 5, 1, "a-factory", "reuse", "", "5x5 vehicle factory (`Q56`).", [], []),
        ("radar", "NCZM Communications Center", 2, 2, 2, "a-radar", "reuse", "", "Minimap, stealth detect, A-10II uplink & Ion Storm relay.", [], []),
        ("repair", "NCZM Repair Facility", 5, 5, 2, "a-repair", "reuse", "", "5x5 repair bay (`Q46`, `Q56`).", [], ["Q46"]),
        ("tech", "NCZM Tech Center", 2, 2, 3, "a-tech", "reuse", "", "Unlocks T3/T4 & superweapon.", [], []),
        ("turret", "NCZM Guard Tower", 1, 1, 1, "a-turret", "reuse", "", "T1 perimeter turret.", [], []),
        ("aa-site", "NCZM Advanced Guard Tower", 1, 1, 2, "a-aa-site", "reuse", "", "T2 ground/AA missile tower.", [], ["Q12"]),
        ("wall", "NCZM Sandbag Wall", 1, 1, 1, "a-wall", "reuse", "", "Blocks Tier 1 crystal creep.", [], []),
        ("airfield", "NCZM Orca VTOL Pad", 3, 2, 3, "a-2050-orca-pad", "draw",
         "3x2 armoured concrete VTOL deck with recessed blast grates, re-arm cradle, beacon lights and storm tie-downs for Orcas (keep `a-airfield` untouched).",
         "3x2 produces, re-arms & shelters Orca Wing during Ion Storms (`EX02`).", ["EX02"], ["Q12"]),
        ("superweapon", "NCZM Thermobaric Barrage Bunker", 3, 3, 4, "a-superweapon", "reuse", "", "T4 *Thermobaric Quarantine Barrage* (`Q14`, `EX11`).", ["EX11"], ["Q14"]),
        ("silo", "NCZM Cherenkovite Silo", 2, 2, 1, "a-2050-silo", "draw",
         "2x2 armoured silo apron based on `a-silo`. " + _BLUE_CRYSTAL,
         "2x2 extra storage; spills value if destroyed.", [], []),
        ("concrete-wall", "NCZM Composite Concrete Wall & Gate", 1, 1, 1, "a-concrete-wall", "reuse", "", "Heavy wall & gate blocking Tier 1 creep.", [], []),
        ("obelisk", "NCZM Vulcan-Rail Bastion", 2, 2, 3, "a-2050-obelisk", "draw",
         "2x2 heavy olive-slate armoured bunker tower mounting twin elevating rail-assisted rotary cannons and capacitor fins.",
         "T3-4 high-power `etc-railgun` base defence (`Q16`).", [], ["Q16"]),
        ("reclamation-post", "NCZM Thermal Purge & Coastal Sensor Post", 2, 2, 2, "a-2050-reclamation-post", "draw",
         "2x2 reinforced NBC sensor post with thermal burner exhaust stacks and coastal radar bar.",
         "T2 pushes back Yellow creep & coastal defence beacon (`EX04`).", ["EX04"], []),
        ("farm", "NCZM Agro-Compound", 3, 3, 1, "a-farm", "reuse", "", "3x3 food supply (`EC14`).", [], []),
        ("petrochem", "NCZM Petrochemical Plant", 3, 3, 3, "a-petrochem", "reuse", "", "3x3 plastics & oil-rig techs (`Q69`).", [], ["Q69"]),
        ("naval-yard", "NCZM Naval Shipyard", 6, 4, 1, "a-naval-yard", "reuse", "", "6x4 coastal yard, builds `N01`-`N05` (`EX03`).", ["EX03"], ["Q13"]),
        ("pier", "NCZM Coastal Pier", 2, 6, 1, "a-pier", "reuse", "", "2x6 coastal loading pier (`NV03`).", ["EX03"], ["Q13"]),
        ("substation", "NCZM 2050 Power Substation", 2, 2, 2, "a-2050-substation", "draw",
         "2x2 enclosed composite switchgear yard with armoured transformer cells, busbar gantry (14 px+) and live/unpowered looks.",
         "2x2 extends `EC21` power range 60 tiles.", [], []),
        ("pylon", "NCZM 2050 High-Voltage Pylon", 1, 1, 2, "a-2050-pylon", "draw",
         "1x1 bolted galvanised composite lattice pylon with cross-arm ending 8 px left/right, 14 px up for game-drawn wires.",
         "1x1 carries `EC21` overhead lines.", [], []),
        ("rail-station", "NCZM 2050 Intermodal Rail Terminal", 3, 2, 1, "a-2050-rail-station", "draw",
         "3x2 concrete composite loading platform, overhead container hoist and open straight rail bed through the middle.",
         "3x2 loads/unloads 2050 `train` consists (`EC22`).", [], []),
    ],
    "B": [
        ("hq", "ERF Construction Yard", 5, 5, 1, "b-hq", "reuse", "", "5x5 HQ (`Q56`).", [], []),
        ("power", "ERF Power Plant", 2, 2, 1, "b-power", "reuse", "", "T1 power (`Q16`).", [], ["Q16"]),
        ("power-adv", "ERF Advanced Power Plant", 2, 3, 2, "b-power-adv", "reuse", "", "T2 clean power (`Q16`).", [], ["Q16"]),
        ("refinery", "ERF Cherenkovite Refinery", 4, 4, 1, "b-2050-refinery", "draw",
         "4x4 faceted obsidian-slate refinery based on `b-refinery`. " + _BLUE_CRYSTAL,
         "4x4 T1 ore / T2 Cherenkovite drop-off (`Q56`, `Q59`).", [], []),
        ("barracks", "ERF Barracks", 2, 2, 1, "b-barracks", "reuse", "", "Trains ERF infantry.", [], []),
        ("factory", "ERF Airstrip", 5, 5, 1, "b-factory", "reuse", "", "5x5 vehicle factory (`Q56`, C-17 drop-off).", [], []),
        ("radar", "ERF Communications Center", 2, 2, 2, "b-radar", "reuse", "", "Minimap, stealth detect & Ion Storm relay.", [], []),
        ("repair", "ERF Repair Facility", 5, 5, 2, "b-repair", "reuse", "", "5x5 repair bay & salvage/hijack recycling (`Q46`, `Q56`).", [], ["Q46"]),
        ("tech", "ERF Bio-Acoustic Reclamation Lab", 2, 2, 3, "b-tech", "reuse", "", "Unlocks T3/T4 & superweapon (assay vat from Panel 1.2).", [], []),
        ("turret", "ERF Gun Turret", 1, 1, 1, "b-turret", "reuse", "", "T1 perimeter turret.", [], []),
        ("aa-site", "ERF SAM Site", 1, 1, 2, "b-aa-site", "reuse", "", "T2 pop-up AA/C-UAS missile bunker.", [], ["Q12"]),
        ("wall", "ERF Chain-Link & Composite Wall", 1, 1, 1, "b-wall", "reuse", "", "Blocks Tier 1 crystal creep.", [], []),
        ("airfield", "ERF Helipad", 3, 2, 3, "b-airfield", "reuse", "", "Produces, re-arms & shelters Goliath quads/aircraft (`EX02`).", ["EX02"], ["Q12"]),
        ("superweapon", "ERF Missile Bunker", 3, 3, 4, "b-superweapon", "reuse", "", "T4 *Catalytic Dead-Lattice Pulse* (`Q14`, `EX11`).", ["EX11"], ["Q14"]),
        ("silo", "ERF Cherenkovite Silo", 2, 2, 1, "b-2050-silo", "draw",
         "2x2 obsidian-slate silo apron based on `b-silo`. " + _BLUE_CRYSTAL,
         "2x2 extra storage; spills value if destroyed.", [], []),
        ("obelisk", "ERF Obelisk of Light Mk.III", 2, 2, 3, "b-obelisk", "reuse", "", "T3-4 high-power catalytic laser tower (`Q16`).", [], ["Q16"]),
        ("reclamation-post", "ERF Sonic Inhibitor & Reclamation Post", 2, 2, 2, "b-2050-reclamation-post", "draw",
         "2x2 tan/slate acoustic dish mast on triangular pad emitting concentric cyan wave rings when active.",
         "T2 pushes back Yellow creep & coastal defence beacon (`EX04`).", ["EX04"], []),
        ("farm", "ERF Reclaimed-Soil Agro-Compound", 3, 3, 1, "b-farm", "reuse", "", "3x3 food supply (`EC14`).", [], []),
        ("petrochem", "ERF Petrochemical Plant", 3, 3, 3, "b-petrochem", "reuse", "", "3x3 plastics & oil-rig techs (`Q69`).", [], ["Q69"]),
        ("naval-yard", "ERF Naval Shipyard", 6, 4, 1, "b-naval-yard", "reuse", "", "6x4 coastal yard, builds `N01`-`N05` (`EX03`).", ["EX03"], ["Q13"]),
        ("pier", "ERF Coastal Pier", 2, 6, 1, "b-pier", "reuse", "", "2x6 coastal loading pier (`NV03`).", ["EX03"], ["Q13"]),
        ("substation", "ERF 2050 Power Substation", 2, 2, 2, "b-2050-substation", "draw",
         "2x2 weathered slate/tan modular substation with solar trim, ceramic insulators, gantry (14 px+) and live/unpowered looks.",
         "2x2 extends `EC21` power range 60 tiles.", [], []),
        ("pylon", "ERF 2050 High-Voltage Pylon", 1, 1, 2, "b-2050-pylon", "draw",
         "1x1 angular dark-steel lattice mast with cross-arm ending 8 px left/right, 14 px up for game-drawn wires.",
         "1x1 carries `EC21` overhead lines.", [], []),
        ("rail-station", "ERF 2050 Intermodal Rail Terminal", 3, 2, 1, "b-2050-rail-station", "draw",
         "3x2 low corrugated-slate freight deck with container crane and open straight rail bed through the middle.",
         "3x2 loads/unloads 2050 `train` consists (`EC22`).", [], []),
    ],
    "C": [
        ("hq", "GOS Construction Yard", 5, 5, 1, "c-2050-hq", "draw",
         "5x5 clean rectangular white-ceramic corporate command complex with sunken gantry bay & flat helo/relay pad. " + _GOS_CLEAN,
         "5x5 HQ (`Q56`, replaces Voltaic `c-hq` in 2050).", [], []),
        ("power", "GOS Power Plant", 2, 2, 1, "c-2050-power", "draw",
         "2x2 sleek white turbine hall with dark photovoltaic roof louvers & copper heat-exchanger fins. " + _GOS_CLEAN,
         "2x2 T1 power (`+170`, `Q16`).", [], ["Q16"]),
        ("power-adv", "GOS Advanced Power Plant", 2, 3, 2, "c-2050-power-adv", "draw",
         "2x3 linear supercapacitor hall with recessed blue Cherenkovite busbar strips and copper radiator banks. " + _GOS_CLEAN,
         "2x3 T2 clean power (`+360`, +25% in Ion Storms, `EX02`).", ["EX02"], ["Q16"]),
        ("refinery", "GOS Cherenkovite Refinery", 4, 4, 1, "c-2050-refinery", "draw",
         "4x4 white clean-room magnetic-separator plant with vehicle bay & blue crystal level window. " + _GOS_CLEAN + " " + _BLUE_CRYSTAL,
         "4x4 T1 ore / T2 Cherenkovite drop-off (`Q56`, `Q59`).", [], []),
        ("barracks", "GOS Barracks", 2, 2, 1, "c-2050-barracks", "draw",
         "2x2 crisp white modular contractor dispatch building with sliding security bay door. " + _GOS_CLEAN,
         "Trains GOS contractors & `sabotage-team` (`CU01`).", [], []),
        ("factory", "GOS Vehicle Factory", 5, 5, 1, "c-2050-factory", "draw",
         "5x5 wide automated white-ceramic assembly hangar with twin sliding blast doors sized for 3x Crawler Factory. " + _GOS_CLEAN,
         "5x5 automated vehicle factory (`Q56`).", [], []),
        ("radar", "GOS Communications Center", 2, 2, 2, "c-2050-radar", "draw",
         "2x2 low white telemetry bunker with rotating flat phased-array radar panel. " + _GOS_CLEAN,
         "Minimap, stealth detect & hardened Ion Storm relay.", [], []),
        ("repair", "GOS Repair Bay", 5, 5, 2, "c-2050-repair", "draw",
         "5x5 flush white automated service pad with dual articulated gantry arms (sized for 3x Crawler Factory). " + _GOS_CLEAN,
         "5x5 automated repair bay (`Q46`, `Q56`).", [], ["Q46"]),
        ("tech", "GOS LINAC Accelerator Hall", 2, 2, 3, "c-2050-tech", "draw",
         "2x2 sleek white research pavilion containing a straight glass-topped linear accelerator channel with copper fins. " + _GOS_CLEAN,
         "Unlocks T3/T4, capital ships & `SY18` Asteroid Uplink.", [], []),
        ("turret", "GOS Compact ETC Railgun Turret", 1, 1, 1, "c-2050-turret", "draw",
         "1x1 low white armored pedestal with rotating flat-sided square ETC railgun turret. " + _GOS_CLEAN,
         "T1 perimeter `etc-railgun` turret (offline in brownout).", [], []),
        ("aa-site", "GOS HPM & SAM Battery", 1, 1, 2, "c-2050-aa-site", "draw",
         "1x1 white armored mount carrying a tilting flat square microwave panel and twin recessed AA missile boxes. " + _GOS_CLEAN,
         "T2 `hpm-cuas` / `aa-missile` battery (`2.0x` vs `drone`).", [], ["Q12"]),
        ("wall", "GOS Composite Barrier Wall", 1, 1, 1, "c-2050-wall", "draw",
         "1x1 smooth white beveled composite blast-wall segment with dark base curb. " + _GOS_CLEAN,
         "Blocks movement and Tier 1 crystal creep.", [], []),
        ("airfield", "GOS Automated Drone-Jet VTOL Deck", 3, 2, 3, "c-2050-airfield", "draw",
         "3x2 clean white deck with flush lift-fan blast circle, robotic re-arm arm & low telemetry cabin. " + _GOS_CLEAN,
         "Produces, re-arms & shelters Strike Drone Jets / Solar Wing Bombers (`EX02`).", ["EX02"], ["Q12"]),
        ("superweapon", "GOS Orbital Asteroid Uplink", 3, 3, 4, "c-2050-superweapon", "SY18", "",
         "T4 *Orbital Asteroid Drop* (`Q14`, `Q80`, `EX11`), guides mining asteroid destroying enemies & creating steel/copper seam.", ["EX11"], ["Q14", "Q80"]),
        ("silo", "GOS Cherenkovite Silo", 2, 2, 1, "c-2050-silo", "draw",
         "2x2 sleek white twin-cell sealed vault silo with blue level strips. " + _GOS_CLEAN + " " + _BLUE_CRYSTAL,
         "2x2 extra storage; spills value if destroyed.", [], []),
        ("obelisk", "GOS LINAC Particle-Beam Bastion", 2, 2, 3, "c-2050-obelisk", "draw",
         "2x2 tall sleek white vertical accelerator bastion with straight recessed beam emitter slot & copper fins (replaces `c-spore-tower`; keep untouched). " + _GOS_CLEAN,
         "T3-4 `linac-particle-beam` charging defence tower (`Q16`).", [], ["Q16"]),
        ("reclamation-post", "GOS Piezoelectric Storm-Harvest Post", 2, 2, 2, "c-2050-reclamation-post", "draw",
         "2x2 white concrete pad with flat vertical grounding fins, capacitor cabinets & coastal telemetry bar. " + _GOS_CLEAN,
         "T2 harvests bonus storm power (+25%) & coastal sensor post (`EX02`, `EX04`).", ["EX02", "EX04"], []),
        ("farm", "GOS Hydroponic Agro-Complex", 3, 3, 1, "c-2050-farm", "draw",
         "3x3 clean white solar-glass hydroponic bays with flat water tanks and copper plumbing. " + _GOS_CLEAN,
         "3x3 food supply (`EC14`).", [], []),
        ("petrochem", "GOS Polymer Synthesis Plant", 3, 3, 3, "c-2050-petrochem", "draw",
         "3x3 white modular cracking towers, flat piping racks & sealed storage cylinders. " + _GOS_CLEAN,
         "3x3 plastics & oil-rig techs (`Q69`).", [], ["Q69"]),
        ("naval-yard", "GOS Automated Naval Shipyard", 6, 4, 1, "c-2050-naval-yard", "draw",
         "6x4 (4 shore facings) sleek white covered drydock hall, gantry crane and catamaran slipway. " + _GOS_CLEAN,
         "6x4 coastal yard, builds `N01`-`N05` (`EX03`).", ["EX03"], ["Q13"]),
        ("pier", "GOS Automated Coastal Pier", 2, 6, 1, "c-2050-pier", "draw",
         "2x6 (4 shore facings) clean white concrete pier on dark pilings with robotic cargo crane. " + _GOS_CLEAN,
         "2x6 coastal loading pier (`NV03`).", ["EX03"], ["Q13"]),
        ("substation", "GOS 2050 Power Substation", 2, 2, 2, "c-2050-substation", "draw",
         "2x2 enclosed white capacitor-switchgear block with clean overhead gantry (14 px+) and live/unpowered looks. " + _GOS_CLEAN,
         "2x2 extends `EC21` power range 60 tiles.", [], []),
        ("pylon", "GOS 2050 High-Voltage Pylon", 1, 1, 2, "c-2050-pylon", "draw",
         "1x1 slim white/titanium tapered monopole pylon with flat cross-arm ending 8 px left/right, 14 px up for game-drawn wires. " + _GOS_CLEAN,
         "1x1 carries `EC21` overhead lines.", [], []),
        ("rail-station", "GOS 2050 Intermodal Rail Terminal", 3, 2, 1, "c-2050-rail-station", "draw",
         "3x2 sleek white automated transfer canopy, robotic container arm and open straight rail bed through the middle. " + _GOS_CLEAN,
         "3x2 loads/unloads 2050 `train` consists (`EC22`).", [], []),
    ],
}

GA_X_IDS, GB_X_IDS, GC_X_IDS = [], [], []
SA_X_IDS, SB_X_IDS, SC_X_IDS = [], [], []
GA_Y_IDS, GB_Y_IDS, GC_Y_IDS = [], [], []
SA_Y_IDS, SB_Y_IDS, SC_Y_IDS = [], [], []
_GFX_X_BY_KEY, _STAT_X_BY_KEY = {}, {}
_GFX_Y_BY_KEY, _STAT_Y_BY_KEY = {}, {}
_TIER_2050 = {}

for _fk, _name, _pre, _gx_list, _sx_list, _gy_list, _sy_list in (
    ("A", "NCZM", "a", GA_X_IDS, SA_X_IDS, GA_Y_IDS, SA_Y_IDS),
    ("B", "ERF", "b", GB_X_IDS, SB_X_IDS, GB_Y_IDS, SB_Y_IDS),
    ("C", "GOS", "c", GC_X_IDS, SC_X_IDS, GC_Y_IDS, SC_Y_IDS),
):
    _gn, _sn = 0, 0
    for _uid, _uname, _cls, _tier, _sprite, _mode, _anote, _snote, _edeps, _edec in UNITS_2050[_fk]:
        _sn += 1
        _sid = f"S{_fk}-X{_sn:02d}"
        _sx_list.append(_sid)
        _STAT_X_BY_KEY[(_fk, _uid)] = _sid
        _art_deps = []
        if _mode == "draw":
            _gn += 1
            _gid = f"G{_fk}-X{_gn:02d}"
            _gx_list.append(_gid)
            _GFX_X_BY_KEY[(_fk, _uid)] = _gid
            _TIER_2050[_gid] = _tier
            _art_deps = [_gid]
            _gdeps = ["EX19", "DS-OK", "F09"] + (["SY01"] if _fk == "C" else [])
            J(_gid, f"2050 {_name} unit graphics: {_uname} (`{_sprite}`)", "2050 expansion",
              f"scripts/art/hd/models/{_sprite}.mjs, art/units/{_sprite}, art/cameos/cameo-{_sprite}", "M" if _tier >= 3 else "S", _gdeps,
              read=_READ_2050_U + ([SY_PARTS] if _fk == "C" else []),
              goal=f"2050 HD PBR sprite and cameo for {_name}'s {_uname} (`{_uid}`, {_cls}, tier {_tier}) under `{_sprite}`.",
              do=[_anote,
                  f"Render via `node scripts/art/hd/render-hd-units.mjs {_sprite}` with every facing, animations per DS13, team-colour mask, shadow and DS10 cameo (`EX19`).",
                  "Keep all existing `<prefix>-<role>` and `<prefix>-1950-*` sprites untouched in the repo."],
              gate=f"`?debug=roster` (2050 mode) shows `{_sprite}` at every facing with 0 clipped cells and matching `getUnitRenderSpec` size/density; screenshot in PR.",
              decisions=list(_edec))
        elif _mode != "reuse":
            _art_deps = [_mode]
        J(_sid, f"2050 {_name} unit stats: {_uname} (`{_uid}`)", "2050 expansion",
          "public/assets/data/units-2050.json", "S", ["EX20"] + _art_deps + list(_edeps),
          read=_READ_2050_U[:2],
          goal=f"2050 data entry for {_name}'s {_uname} (`{_uid}`, {_cls}, tier {_tier}, sprite `{_sprite}`): no art.",
          do=[_snote,
              f"Add `{_uid}` under `faction{_fk}` in `public/assets/data/units-2050.json` inside DS20 / `units-buildings-and-naval-2050.md` envelopes with `sprite: \"{_sprite}\"`, `costs` using only resources unlocked at tier {_tier} (`Q59`), HP, armour class, weapon archetype, speed, sight, fuel and veterancy.",
              "Wire build prerequisites and production building menu so skirmish and AI players can field it in `era: '2050'` matches."],
          gate=f"Schema valid; unit test spawns `{_name}` `{_uid}` in `era: '2050'` with sprite `{_sprite}` and verifies role stats inside envelope.",
          decisions=["Q49", "Q59"] + list(_edec))

    _gn, _sn = 0, 0
    for _bid, _bname, _bw, _bh, _tier, _sprite, _mode, _anote, _snote, _edeps, _edec in BUILDINGS_2050[_fk]:
        _sn += 1
        _sid = f"S{_fk}-Y{_sn:02d}"
        _sy_list.append(_sid)
        _STAT_Y_BY_KEY[(_fk, _bid)] = _sid
        _art_deps = []
        if _mode == "draw":
            _gn += 1
            _gid = f"G{_fk}-Y{_gn:02d}"
            _gy_list.append(_gid)
            _GFX_Y_BY_KEY[(_fk, _bid)] = _gid
            _TIER_2050[_gid] = _tier
            _art_deps = [_gid]
            _gdeps = ["EX19", "DS-OK", "F09"] + (["SY01"] if _fk == "C" else [])
            J(_gid, f"2050 {_name} building graphics: {_bname} (`{_sprite}`, {_bw}x{_bh})", "2050 expansion",
              f"scripts/art/hd/buildings/{_sprite}.mjs, art/buildings/{_sprite}, art/cameos/cameo-{_sprite}", "M" if _bw * _bh >= 12 else "S", _gdeps,
              read=_READ_2050_B + ([SY_PARTS] if _fk == "C" else []),
              goal=f"2050 HD PBR building sprite and cameo for {_name}'s {_bname} (`{_bid}`, {_bw}x{_bh}, tier {_tier}) under `{_sprite}`.",
              do=[_anote,
                  f"Render via `node scripts/art/hd/render-hd-buildings.mjs {_sprite}` with build-up stages, idle, active, unpowered, damaged, critical, destroyed rubble, team-colour mask and DS10 cameo (`EX19`).",
                  "Keep all existing `<prefix>-<role>` and `<prefix>-1950-*` sprites untouched in the repo."],
              gate=f"`?debug=roster` (2050 mode) shows every state of `{_sprite}` aligned to the {_bw}x{_bh} grid with 0 clipped cells; screenshot in PR.",
              decisions=list(_edec))
        elif _mode != "reuse":
            _art_deps = [_mode]
        J(_sid, f"2050 {_name} building stats: {_bname} (`{_bid}`)", "2050 expansion",
          "public/assets/data/buildings-2050.json", "S", ["EX20"] + _art_deps + list(_edeps),
          read=_READ_2050_B[:2],
          goal=f"2050 data entry for {_name}'s {_bname} (`{_bid}`, {_bw}x{_bh}, tier {_tier}, sprite `{_sprite}`): no art.",
          do=[_snote,
              f"Add `{_bid}` under `faction{_fk}` in `public/assets/data/buildings-2050.json` inside DS20 / `units-buildings-and-naval-2050.md` envelopes with `sprite: \"{_sprite}\"`, footprint {_bw}x{_bh}, `costs` using only resources unlocked at tier {_tier} (`Q59`), HP, power, prerequisites and build menu."],
          gate=f"Schema valid; test places `{_name}` `{_bid}` in `era: '2050'` with sprite `{_sprite}` and checks power, footprint and build menu.",
          decisions=["Q49", "Q59"] + list(_edec))

J("GN-X01", "2050 neutral creature graphics: Vitrified Crystal Fauna (`n-2050-vitrified-fauna`)", "2050 expansion",
  "scripts/art/hd/models/n-2050-vitrified-fauna.mjs, art/units/n-2050-vitrified-fauna, art/cameos/cameo-n-2050-vitrified-fauna", "M", ["EX19", "DS-OK", "F09"],
  read=_READ_2050_U,
  goal="Draw non-sentient crystal-carapace wild fauna (`n-2050-vitrified-fauna`, small pack & larger alpha variants) nesting around Red Hyper-Cores (`EX12`, `Q66`).",
  do=["Organic translucent cyan-and-obsidian mineral-carapace predators (never humanoids, never tamed, never faction-owned); idle, move, lunge-attack and shatter-death animations.",
      "Render via `node scripts/art/hd/render-hd-units.mjs n-2050-vitrified-fauna` with DS10 cameo (`EX19`)."],
  gate="`?debug=roster` (2050 mode) shows both fauna forms at every facing with 0 clipped cells; screenshot in PR.", decisions=["Q66"])
J("SN-X01", "2050 neutral creature stats: Vitrified Crystal Fauna (`vitrified-fauna`)", "2050 expansion",
  "public/assets/data/units-2050.json", "S", ["EX20", "GN-X01"],
  read=_READ_2050_U[:2],
  goal="2050 neutral data entry for `vitrified-fauna` (`EX12`, `Q66`).",
  do=["Add `vitrified-fauna` (small & alpha variants) to `public/assets/data/units-2050.json` with neutral ownership, vibration-aggro leash (6 tiles around live Red Hyper-Cores), vent-stampede flag and XP bounty."],
  gate="Schema valid; unit test spawns neutral fauna and verifies leash and neutral hostility.", decisions=["Q66"])
J("SN-X02", "2050 neutral creature stats: 2050 Wild Visceroid (`visceroid`)", "2050 expansion",
  "public/assets/data/units-2050.json", "S", ["EX20", "GN-U01"],
  read=_READ_2050_U[:2],
  goal="2050 neutral data entry for wild `visceroid` (small & merged large, `EX02`, `Q66`).",
  do=["Add `visceroid` (small & large merge stats) to `public/assets/data/units-2050.json` referencing `n-visceroid` (`GN-U01`), roaming near Amber/Red crystal, attacking all factions and never tamable (`Q66`)."],
  gate="Schema valid; unit test verifies spawn, hostility and two-small-to-large merge.", decisions=["Q66"])
J("GN-Y01", "2050 neutral capturable tech buildings: Trauma Clinic, Bio-Reclamation Lab & Automated Derrick", "2050 expansion",
  "scripts/art/hd/buildings, art/buildings, art/cameos", "M", ["EX19", "DS-OK", "F09"],
  read=_READ_2050_B,
  goal="2050 HD PBR sprites for neutral capturable tech buildings: `n-2050-trauma-clinic` (2x2, zero red cross), `n-2050-bio-reclamation-lab` (2x2) and `n-2050-automated-derrick` (2x2).",
  do=["Model and render all three 2x2 buildings via `render-hd-buildings.mjs` with idle, active, unpowered, damaged, critical, rubble, team-colour flag panels and DS10 cameos.",
      "Use clean pale-blue/white medical markings on `n-2050-trauma-clinic` (never a red cross)."],
  gate="`?debug=roster` (2050 mode) shows all states aligned to 2x2 grids with 0 clipped cells; screenshots in PR.", decisions=["Q48"])
J("GN-Y02", "2050 neutral world structures: 2050 Towns, Five Junctions, Fuel Depot & Rail Bridge / Tunnel Portals", "2050 expansion",
  "scripts/art/hd/buildings, art/shared, art/buildings", "M", ["EX19", "DS-OK", "F09"],
  read=_READ_2050_B,
  goal="2050 visual variants of Storyboard II towns (clean-zone & bypass-rigged states), the five junctions, supercapacitor/fuel depot and composite rail bridge / tunnel portals.",
  do=["Render 2050 variants under `n-2050-*` matching `GT10` and `GT11` footprints, including powered/dark/bypass-rigged town housing states (`EX18`, `CU01`) and composite rail bridges/tunnel mouths."],
  gate="`?debug=roster` (2050 mode) shows all states cleanly with 0 clipped cells; screenshots in PR.")
J("SN-Y01", "2050 neutral building stats: capturable 2050 tech buildings, desalination plant and Helios-4", "2050 expansion",
  "public/assets/data/buildings-2050.json", "S", ["EX20", "GN-Y01", "CU03"],
  read=_READ_2050_B[:2],
  goal="2050 data entries for neutral capturable structures (`trauma-clinic`, `bio-reclamation-lab`, `automated-derrick`, `desalination-plant` `CU03`, `orbital-uplink-rig` *Helios-4* `EX12`/`CU05`).",
  do=["Add neutral ownership, capture rules (`M13`), passive bonuses/income, `CU01` switch-off/bypass flags and `sprite` ids in `public/assets/data/buildings-2050.json`."],
  gate="Schema valid; test captures each building with an engineer in `era: '2050'` and verifies its effect.", decisions=["Q48"])

# Faction integration & VRAM verification sign-off milestones (replace the old omnibus L rows EX05-EX08).
EX("EX05", "2050 NCZM Orca Air Wing integration & Ion Storm pad-shelter verification",
   "src/ecs/air, public/assets/data", "S",
   ["EX01", "U13",
    _GFX_X_BY_KEY[("A", "air")], _GFX_X_BY_KEY[("A", "bomber")], _GFX_X_BY_KEY[("A", "chinook-carryall")],
    _GFX_Y_BY_KEY[("A", "airfield")],
    _STAT_X_BY_KEY[("A", "air")], _STAT_X_BY_KEY[("A", "bomber")], _STAT_X_BY_KEY[("A", "chinook-carryall")],
    _STAT_Y_BY_KEY[("A", "airfield")]],
   goal="Verify the full 2050 NCZM Orca Air Wing (`a-2050-orca`, `a-2050-orca-bomber`, `a-2050-orca-carryall` and `a-2050-orca-pad`) works together in matches after its individual graphics and stats rows land.",
   do=["Confirm hover-strafe, pad re-arming, carryall underslung vehicle lift, Ion Storm auto-landing shelter (`EX02`) and preserved `a-air`/`a-bomber`/`a-airfield` files remain untouched."],
   gate="`?debug=roster` shows all 3 Orcas and pad side by side; live hover/re-arm/storm-landing test and screenshot in PR.", decisions=["Q12"])
EX("EX06", "2050 NCZM (factionA) complete roster integration, build-tree & VRAM verification",
   "public/assets/data, src/data", "S", ["EX03", "EX05"] + GA_X_IDS + GA_Y_IDS + SA_X_IDS + SA_Y_IDS,
   goal="Sign off the complete 2050 NCZM (`factionA`) roster once all individual `GA-X*`/`GA-Y*`/`SA-X*`/`SA-Y*` rows land.",
   do=["Verify all 38 units and 25 buildings load cleanly in `era: '2050'`, every build menu prerequisite resolves, zero green `#39FF14` crystal sprites appear, preserved `a-*` files remain untouched, and texture memory stays <= 256 MB per faction (`SZ01`, `P02`)."],
   gate="`?debug=roster` (2050 NCZM) shows every unit/building with 0 clipped cells; schema & VRAM report in PR.")
EX("EX07", "2050 ERF (factionB) complete roster integration, build-tree & VRAM verification",
   "public/assets/data, src/data", "S", ["EX03", "EX04"] + GB_X_IDS + GB_Y_IDS + SB_X_IDS + SB_Y_IDS,
   goal="Sign off the complete 2050 ERF (`factionB`) roster once all individual `GB-X*`/`GB-Y*`/`SB-X*`/`SB-Y*` rows land.",
   do=["Verify all 38 units and 24 buildings load cleanly in `era: '2050'`, T1 ranged infantry (`b-2050-rifle`, `b-2050-rocket`) and T2-3 Catalyst Purger (`b-2050-grenadier-chem`) work, zero green `#39FF14` crystal sprites appear, preserved `b-*` files remain untouched, and texture memory stays <= 256 MB per faction (`SZ01`, `P02`)."],
   gate="`?debug=roster` (2050 ERF) shows every unit/building with 0 clipped cells; schema & VRAM report in PR.")
EX("EX08", "2050 GOS (factionC) complete wheeled/tracked/winged roster integration, zero-coil audit & VRAM verification",
   "public/assets/data, src/data", "S", ["EX03", "EX04"] + [f"SY{i:02d}" for i in range(1, 19)] + GC_X_IDS + GC_Y_IDS + SC_X_IDS + SC_Y_IDS,
   goal="Sign off the complete 2050 GOS (`factionC`) roster once `SY01`-`SY18` and all individual `GC-X*`/`GC-Y*`/`SC-X*`/`SC-Y*` rows land.",
   do=["Verify all 39 units and 24 buildings resolve to `c-2050-*` sprites with zero Voltaic coils, domes, pods, hover skirts, legs, airships or green crystal, all preserved `c-*` files remain untouched, and texture memory stays <= 256 MB per faction (`SZ01`, `P02`)."],
   gate="`?debug=roster` (2050 GOS) shows every unit/building with 0 clipped cells; schema, zero-coil/zero-pod audit & VRAM report in PR.", decisions=["Q54", "Q80"])
J("EX09", "2050 unmanned autonomy: morale immunity, fiber-optic spools, relay links and 2x HPM vulnerability when unhardened", "2050 expansion",
  "src/ecs", "M", ["EX01", "EX02", "EX04", "EM04"], decisions=["Q64"],
  goal="Implement 2050 uncrewed vehicle, winged relay/strike drone, quadcopter, fiber-optic FPV and USV rules from Storyboard II panels 2.3-3.3, 4.2 and factions-and-xeno-ecology-2050.md section 4.",
  read=["docs/expansion-2050/README.md", "docs/expansion-2050/storyboard-2050-reclamation-war.md", "docs/expansion-2050/units-buildings-and-naval-2050.md", "docs/expansion-2050/factions-and-xeno-ecology-2050.md"],
  do=["Add `crewed: false` and `linkType: 'rf' | 'fiber-optic' | 'autonomous'` to 2050 unit schema: unmanned units never accumulate fear, panic or morale penalties (`EM04`).",
      "Apply `2.0x` damage multiplier plus brief flight-controller/capacitor reboot stun from `hpm-cuas` High-Power Microwave weapons against `drone` and unmanned hulls that are not hardened. Fiber-optic FPVs are shielded: they take `1.0x` and no stun, as in Storyboard II panel 2.4, where they get through the pulse that knocks the unhardened wave down. Flak and `aps` are what stops them.",
      "During active piezoelectric Ion Storms (`EX02`) or enemy RF-jamming umbrellas (`EX04`), unhardened `rf`-linked drones (`ERF` quads, `GOS` winged `c-2050-drone`s) outside friendly `ew-rig`, `Relay and Battery Truck` (`SY10`), winged relay drone or `radar` radius lose target lock and enter holding pattern, whereas `ERF` `fiber-optic` spool FPVs retain full guidance."],
  gate="Deterministic sim tests verify unmanned panic immunity, 2x HPM damage/stun on unhardened drones and neither on fiber-optic ones, Ion Storm RF link loss inside vs outside relay aura, and fiber-optic jam immunity.")
# What the three 2050 campaigns need on the map (Markus, 27 Dec 2026, picked "Yes, after the First War campaigns" when asked whether to
# build them: nobody starts them until the First War campaigns can be played, so every row waits for QA11, the full play-through).
CU_READ = ["docs/expansion-2050/storyboard-2050-reclamation-war.md", "docs/expansion-2050/units-buildings-and-naval-2050.md",
           "docs/design-system/unit-art-spec.md"]
J("CU01", "2050 sabotage team and bypass rig: switch a building off, and keep it running", "2050 expansion", "src/ecs", "M", ["QA11", "EX08", "U14"],
  read=CU_READ[:2],
  goal="The Syndicate's quiet war (Storyboard II panels 2.1 and 2.5) works in every 2050 match: its Sabotage Team switches buildings off, and engineers of the other two sides answer with a home-made bypass rig.",
  do=["`sabotage-team` (Syndicate only, tier 2, two people, no guns): in plain work clothes it stays unseen until an enemy unit is within 3 tiles, a detector covers it, or it starts to work. It can't walk through walls or closed gates.",
      "Its one action takes 8 s beside an enemy building and switches it off for 60 s: no production, power, radar or shots. The building takes no damage, its owner gets an alert, and the same building can't be switched off again for 3 minutes.",
      "`bypass rig`: an action of the Mandate's and the Front's engineers, 5 s and a little copper. The building then ignores a switch-off, from a team or from a mission script, but works 10% slower. It switches a dark building back on at once. Heavy damage breaks the rig, and the owner can take it off.",
      "Computer players guard their power plants against teams and fit rigs after the first switch-off. Every number is data, so that balance runs can change it."],
  gate="Deterministic tests for being seen, the 8 s and 60 s timers, the 3 minute pause, the rig before and after a switch-off, the rig breaking, and save and reload; GIF.")
J("CU02", "2050 Syndicate drawing: Sabotage Team and hired guards without a badge", "2050 expansion",
  "scripts/art/hd/models, art/units/c-2050-sabotage-team, art/units/c-2050-hired-guard", "S", ["QA11", "SY01", "EX19", "F09"], read=CU_READ,
  goal="The people the Syndicate sends before its white machines (Storyboard II panel 2.1).",
  do=["`c-2050-sabotage-team`: two people in plain dark work overalls with a tool bag and a tablet, no weapons and no helmets. `idle`, `move`, `work` (kneeling at a cabinet), `death` and a cameo.",
      "`c-2050-hired-guard`: a guard in a new grey jacket with a short rifle and no badge. It is the Corporate Security Guard with other clothes and the same stats, for missions only.",
      "They carry no side's colour in missions that call for it. In normal matches the team shows its owner's colour to its owner and to anyone who has spotted it."],
  gate="`?debug=roster` shows both at every facing with 0 clipped cells, told apart from each other and from civilians at 100% zoom; screenshot in the PR.")
J("CU03", "2050 neutral building: desalination plant", "2050 expansion",
  "public/assets/data, art/buildings/n-2050-desalination-plant, src/mapgen", "S", ["QA11", "EX01", "EX19", "M13", "F09"],
  read=CU_READ[:2] + ["docs/design-system/building-art-spec.md"],
  goal="A plant on the coast that turns sea water into drinking and field water. Whoever holds it feeds the towns (Storyboard II panel 2.5), in missions and on normal 2050 maps with a coast.",
  do=["Draw `n-2050-desalination-plant`, 3x2 tiles: a white hall with rows of filter tubes, two round water tanks and a pipe into the sea. States: working, dark (switched off, doors shut), damaged and ruin.",
      "Nobody can build it. An engineer captures it like the other neutral buildings (M13), and it then brings its owner a small steady amount of food. It can be switched off and fitted with a bypass rig (CU01).",
      "The map generator places at most one per start position, always on a shore, the same number for every player."],
  gate="Tests for capture, food income and placement on a shore; screenshot of all four states on a coast map.")
J("CU04", "2050 civilians: evacuation bus, refugee boat, families and dockworkers", "2050 expansion",
  "public/assets/data, art/units", "M", ["QA11", "CM10", "EX03", "EX19", "F09"], read=CU_READ,
  goal="The people whom the three campaigns are about. Missions only: no side builds them, and they never appear in normal matches.",
  do=["`n-2050-evacuation-bus`: an ordinary high-wheeled electric bus with snow chains and a yellow light, for up to 12 civilians. Unarmed, thin sheet metal, roads twice as fast as snow (Mandate mission 2, panel 2.2).",
      "`n-2050-refugee-boat`: a small open fishing boat full of people, without a flag. Slow, unarmed and on no side: units never fire at it by themselves, only on an order (Mandate mission 3, panel 3.3).",
      "`n-2050-family`, `n-2050-dockworker` and `n-2050-farmer`: groups in winter and in summer clothes. They reuse the evacuee rules of CM10: walk, board, flee and get off."],
  gate="Tests: board, drive, unload, and no unit fires at the boat without an order; every drawing in `?debug=roster`; screenshots in the PR.")
J("CU05", "2050 mission pieces: aiming beacon, first dish, Catalyst Array, Helios-4 and the wall's sensors", "Graphics: shared",
  "art/shared, scripts/art/hd", "M", ["QA11", "DS-OK", "F09"],
  read=CU_READ[:2] + ["docs/design-system/building-art-spec.md"],
  goal="The things that the 2050 missions are fought over and that nobody can build. EX14 gives them their rules.",
  do=["`Aiming beacon`: a white crate on a pallet that comes down by parachute and unfolds into a low tripod with a flat antenna and its own battery. States: crate, unfolding, on, locked, off and broken. It guides the Syndicate's superweapon (panels 4.2 and 4.3), in its last mission and in normal matches (EX11).",
      "`Bypass rig`: a small add-on drawn on top of any building: a car battery, a circuit board, loose cable and tape (CU01).",
      "`Alvarez's shed and first dish` (panels 1.2 and 2.1: running, dark), and the `Catalyst Array` at the crater, one large dish ring with cables and masts (panels 4.1 to 4.3: charging, firing, damaged).",
      "`Helios-4`: the steel platform at sea with sea walls, landing ramps, mast and vault deck (panels 3.4 and 3.5: working, boarded, dark), as the drawing for the `orbital-uplink-rig` of EX12.",
      "`Wall sensor mast` with ice on it, for the frozen wall (panel 1.1: on, off, broken)."],
  gate="Every piece and state previews in `?debug=roster` with 0 clipped cells, beside a main tank for size; screenshots in the PR.")
EX("EX10", "2050 modern combat systems: hard-kill APS, 35mm airburst C-UAS, MRSI bursts and UGV remote override",
   "src/ecs/combat", "M", ["EX01", "C04", "EX04"],
   goal="Implement 2050 weapon and countermeasure mechanics from Storyboard II panels 2.2-2.4, 3.3 and units-buildings-and-naval-2050.md.",
   do=["Add deterministic roof Active Protection System (`aps`) charges on heavy 2050 armour/APCs that intercept incoming `atgm` / `fpv-loitering` projectiles on cooldown (with anti-FPV cage splash reduction), overwhelmed by coordinated salvo saturation.",
       "Add 35mm programmable airburst C-UAS flak splash against `drone` swarms and `MRSI` (Multiple Round Simultaneous Impact) 4-round rapid burst + shoot-and-scoot cooldown for 2050 rail-howitzers (`U23`).",
       "Add `GOS` Neural-Link Remote Override ability (`U22` specialist) that hijacks/redirects an enemy unmanned UGV (`crewed: false`) after a channelled link timer while having no effect on crewed `NCZM` tanks."],
   gate="Unit tests cover APS intercept & saturation, airburst C-UAS splash, MRSI 4-round timing and Remote Override vs unmanned and crewed targets.")
J("EX11", "2050 superweapons and GOS parachute drops from cargo jets", "2050 expansion",
  "src/ecs/combat, src/ecs/air", "M", ["EX02", "EX04", "C10", "EC13", "U22", "SY17"], decisions=["Q14", "Q80"],
  goal="Implement the three asymmetric 2050 superweapons and the parachute drop of GOS machines from Storyboard II panels 1.4, 2.3, 4.2 and 4.3.",
  read=["docs/expansion-2050/README.md", "docs/expansion-2050/storyboard-2050-reclamation-war.md", "docs/expansion-2050/units-buildings-and-naval-2050.md", "docs/expansion-2050/factions-and-xeno-ecology-2050.md"],
  do=["`NCZM` *Thermobaric Quarantine Barrage*: cluster rail-munitions that strip fortifications, sterilise Yellow/Amber crystal tiles into barren scorched firebreaks (90 s regrowth lock, partial salvage) and leave a brief heat/smoke hazard.",
      "`ERF` *Catalytic Dead-Lattice Pulse*: continent-calibrated sonic wave collapsing Cherenkovite tiles in radius into clean fertile earth (granting reclamation bounty), capping spore-vents and disrupting `GOS` crystal-powered structures/capacitors.",
      "`GOS` *Orbital Asteroid Drop* (`Q80`): Tier-4 `Orbital Asteroid Uplink` (`c-2050-superweapon`) steers a captured mineral asteroid down onto the target with a `6 s` global warning and growing ground entry/shadow ellipse. Impact deals heavy kinetic + crater shockwave damage (destroying/crippling enemy buildings and units in the blast radius and chain-detonating live Red Hyper-Cores; overlapping `ERF` EW/Catalyst domes scatter terminal landing coordinates by `2-3` tiles as in Panel 4.3 *Falling Rock, Rising Pulse*), pushes surviving outer-rim units clear, clears destroyed rubble/trees/crystal on valid passable land at the crater floor, and spawns a fresh rich `steel` + `copper` strip-mine seam pocket (`EC13`/`EC18`/`EC23`) that any `Mobile Mine` and `Metal Truck` can immediately unpack on and mine. The story's fourth limit holds in every match: the call is refused while an Ion Storm (EX02) covers the target, and it needs a powered `aiming beacon` within 6 tiles of the target from the order to the impact. The beacon is a crate that a white cargo jet drops where the player has sight; it has its own battery, everyone can see and shoot it, and losing it cancels the call and gives half the charge back. A storm that arrives after the order also cancels it. Use a plain crate until CU05 draws the beacon (water, cliff, bridge or map-border hits deal full kinetic/tsunami splash damage without spawning invalid land seams or impassable traps).",
      "Add the `GOS` parachute drop as a support call: a white cargo jet (SY17) flies in from the map edge and drops three uncrewed vehicles on pallets under parachutes. Everyone sees the jet and the landing spots 6 s ahead. The jet and the falling pallets can be shot down, and a landing does no damage."],
  gate="Deterministic sim tests for all three 2050 superweapons, GOS asteroid enemy destruction + new mineable steel/copper seam creation (verifying a Mobile Mine unpacks and hauls from the asteroid crater), no call into an Ion Storm or without a beacon, cancelling when the beacon falls, water/edge tile safety, EW terminal scatter, Hyper-Core chain blast, and the parachute drop with the jet or a pallet shot down on the way; GIF of each.")
J("EX12", "2050 vitrified crystal fauna and capturable offshore orbital-uplink platforms", "2050 expansion",
  "src/ecs, src/mapgen", "M", ["EX02", "EX03", "M13"], decisions=["Q48", "Q66"],
  goal="Implement territorial non-sentient vitrified crystal fauna around Red Hyper-Cores and capturable offshore orbital-uplink sea-platforms (Helios-4) from Storyboard II Acts III-IV.",
  read=["docs/expansion-2050/README.md", "docs/expansion-2050/storyboard-1950-first-war.md", "docs/expansion-2050/storyboard-2050-reclamation-war.md", "docs/expansion-2050/units-buildings-and-naval-2050.md", "docs/expansion-2050/factions-and-xeno-ecology-2050.md"],
  do=["Spawn non-sentient crystal-carapace `vitrified-fauna` nests strictly within 6 tiles of live Red Hyper-Cores (`Hostile` ecology toggle): aggro only on nearby harvesting/combat vibration, stampede outward into nearby flanks when an adjacent seismic spore-vent erupts (Panel 4.2), never capture buildings or march on bases, and grant veterancy XP when cleared.",
      "Add capturable offshore mega-platforms (`orbital-uplink-rig` like *Helios-4*, Panel 3.4) in deep-water maps that amphibious landing transports (`N02`) and engineers can board and capture for orbital sensor vision, clean power and downloading the `1956-B` deep-core resonance magnetic-tape vault locked by the GEC Chairman in 1956 (Storyboard I Panel 5.4, Storyboard II Panels 3.4-3.5)."],
  gate="Deterministic sim tests for fauna nest leash, vent-eruption stampede and offshore platform amphibious boarding & capture.")
J("EX13", "2050 Reclamation War Chronicle panels and skirmish scenario presets", "2050 expansion",
  "src/campaign, src/ui, art/story", "M", ["EX06", "EX07", "EX08", "EX09", "EX11", "EX12", "EX18", "GN-X01", "GN-Y01", "GN-Y02", "SN-X01", "SN-X02", "SN-Y01", "CM08", "GM05"],
  goal="Add the 19-panel Storyboard II (2050: The Reclamation War) visual pack to the CM08 War Chronicle & Codex viewer plus 4 playable 2050 Skirmish Scenario presets matching Acts I-IV.",
  read=["docs/expansion-2050/README.md", "docs/expansion-2050/storyboard-1950-first-war.md", "docs/expansion-2050/storyboard-2050-reclamation-war.md", "docs/expansion-2050/units-buildings-and-naval-2050.md", "docs/expansion-2050/factions-and-xeno-ecology-2050.md"],
  do=["Generate the 19 Storyboard II keyframe & orbital/drone-HUD telemetry plates (cover tagline *\"Ninety-four years after the Station One catastrophe\"*; including Panel 1.3 *The Tin Behind the Brick* in Basel, Panel 1.4 coastal hangars loading rows of factory-new white cargo jets & the 1954 Splinter Missile dart display case, Panel 2.1 *The Quiet Audit*, Panel 2.3 *White Jets Over the Proving Ground*, Panel 2.5 *The Town That Lives From the Crystal*, Panel 3.2 *The Coat on the Chair*, Panel 3.3 `NCZM Orca Carrier` vs `GOS White Jet Carrier` behind the strait battle lines, Panel 3.4 `ERF Converted Drone Carrier` delivering three landing craft to *Helios-4*, Panel 3.5 *The Vault Opens* 12 steel gauges & 1956 Chairman magnetic-tape reel, Panel 4.2 parachute drops of tracked rail tanks and eight-wheeled carriers linking to winged relay drones, Panel 4.3 *Falling Rock, Rising Pulse* `Q80` mining asteroid deflection `(+7 min 57 sec, 3 s before completion)` with compass settling north, Panel 4.4 `\"Look. It's morning.\" / \"For real this time.\"` payoff, and distinct ending plates: **`Ending 2050-A`** *Tell the World* (*three chairs in grey dust*, compass settled north) vs **`Ending 2050-B`** *Keep it Quiet* (*`2050-B` steel locker* matching `1956-B` & white coat over empty chair)) and wire them with `AU09` cues into the `CM08` Chronicle & Codex viewer under the `2050 Reclamation War` tab.",
      "Build both endings of panel 4.4 and the ERF player's choice in panel 3.5, to tell the world about 1956 or keep it quiet (Markus, 27 Dec 2026). Save the choice with the match and in persistent profile storage (sharing the exact key with `EX14`/`E10`). The Chronicle viewer shows both endings side by side; the `Primary Crater Convergence` preset asks an ERF player before the battle, applies the table under panel 4.4 and plays the matching ending; when launched as `NCZM` or `GOS`, it does not prompt and instead reads the player's latest persisted `ERF` choice from profile state (defaulting to `2050-B` *Keep it Quiet* if never decided).",
      "Add 4 selectable 2050 Skirmish Scenario presets (`50th Parallel Frost Breach`, `Scorched Border & Proving Ground`, `Gibraltar & Helios-4 Sea-Platform`, `Primary Crater Convergence`) configuring map biome, sea mode, Xeno-Ecosystem intensity and starting forces as single battles beside the 2050 campaigns (EX15 to EX17)."],
  gate="All 19 2050 panels and both endings play in Chronicle viewer; tests cover the choice, its saving, cross-faction (`NCZM`/`GOS`) profile inheritance and each ending; all 4 2050 scenario presets launch and complete cleanly in headless/browser tests; screenshots in PR.")

J("EX21", "2050 campaign characters (23 characters) and 2050 civilian archetype kit, portraits and voices", "2050 expansion",
  "src/campaign, public/assets/data, art/story, art/shared, scripts/art", "L",
  ["QA11", "CM12", "GV30", "GV31", "VO07", "EX13", "CU02", "CU04"],
  read=[PEOPLE, "docs/expansion-2050/campaign-scripts-2050-reclamation-war.md", "docs/expansion-2050/storyboard-2050-reclamation-war.md"],
  goal="Extend the civilian archetype kit to 2050 towns and add all 23 Reclamation War campaign characters with telemetry portraits, on-map mission presences, Gemini voice profiles and 2050-A/2050-B bio states (strictly after QA11).",
  do=["Extend `public/assets/data/civilian-archetypes.json` and the `GV30` modular 3D wardrobe/cloth-tint kit to 2050 towns (`CV10`–`CV11`, `CV19`–`CV20`: solar hats, patched utility coveralls, insulated jackets, respirators on neck, zero red cross and zero horizontal mirroring).",
      "Add all 23 Reclamation War characters (`6` NCZM, `6` GOS, `7` ERF, `4` townspeople, skippers and independent witnesses — incl. `Sadyk`, `Voronov`, `Weller`, `Vaucher`, `Alvarez`, `Nour`, `Kofi Mensah`, `Mayor Adama Diallo`, `Moussa Traoré`, `Sgt. Timur Bekov`, `Skipper Zahra`, `Dr. Henrik Lindqvist`) to `campaign-characters.json` with digital telemetry portrait states (`live`, `storm-static`, `offline`), bespoke on-map mission sprites, `VO05` Gemini voice profiles and `2050-A`/`2050-B` Codex bio states."],
  gate="Schema, canon and UI tests verify all 23 2050 characters and 24 2050 archetype variants, `2050-A`/`2050-B` bio switching, portraits/masks/voices and zero First War regressions; screenshots in `?debug=ui` and `?debug=roster`.")

EX_STORY = ["docs/expansion-2050/storyboard-2050-reclamation-war.md", "docs/expansion-2050/campaign-scripts-2050-reclamation-war.md", PEOPLE, "docs/expansion-2050/README.md", "docs/expansion-2050/units-buildings-and-naval-2050.md"]
# Markus, 27 Dec 2026, on a card: the 2050 campaigns are built "after the First War campaigns", so all of them wait for
# QA11, the play-through that proves the First War missions. "Please ensure the first campaign is playable before starting the second campaign" (Markus, same day).
J("EX14", "2050 campaign rules: a shared choice, sabotage unseen, families to move and guns that refuse", "2050 expansion",
  "src/campaign, src/ecs", "M", ["QA11", "CM10", "CM11", "EX09", "EX11", "EX12", "EX13", "EX21", "NV11", "CU01", "CU02", "CU03", "CU04", "CU05", "SY18"],
  goal="Add the mission rules that only the three 2050 campaigns need, on top of CM01 to CM04 and CM10.",
  read=EX_STORY,
  do=["Keep one answer for all three campaigns: whether the Front told the world about 1956 (panel 3.5). The last missions of the Mandate and the Syndicate read it from the player's latest Front campaign, or use 'kept quiet' if there is none. Let the player see which answer counts.",
      "Sabotage without open war (panel 2.1): copy data, cut power and leave. Being seen raises an alarm, and too many alarms lose the mission.",
      "Families who leave slowly: every bus sent costs time, and burning ground with people still near it lowers the trust of nearby towns.",
      "Scripted refusal: named batteries stop firing at a set moment, and the player picks one of three ways to go on. It is an event of the mission file. In all other play units disobey only when they panic (Q64; Markus, 26 Dec 2026).",
      "The Syndicate's superweapon fires once per campaign, since moving a rock takes weeks. The clear sky and the aiming beacon are already rules of EX11.",
      "Rationed supplies: a mission can lower the ammunition and fuel that arrive as time runs."],
  gate="Deterministic tests for each rule: both answers and no answer reach the last missions, an alarm count loses, a bus arrives late, a battery refuses and each way on works, the superweapon fires once and only with its beacon.")
_EX_CAMPAIGNS = (
    ("EX15", "A", "Mandate", "The Frozen Line: Crack in the Frost, The Fifty-Kilometre Ash, Chokepoint Gibraltar, Ridge Above the Crater", "holding ground with crewed heavy armour and guns, and moving people out of the way", ["EX14", "EX06"]),
    ("EX16", "C", "Syndicate", "Market Correction: Quiet Audit, White Drop, Helios-4 Blackout, Falling Rock", "sabotage and money first, then few, costly machines without crews on wheels, tracks and wings", ["EX15", "EX08"]),
    ("EX17", "B", "Reclamation Front", "Soil and Signal: First Frequency, Glass Thread, Ninety Seconds, Eight Minutes to Dust", "cheap drones, hovercraft and landing craft, on borrowed power", ["EX16", "EX07"]))
for cid, fk, fname, part, side, cdeps in _EX_CAMPAIGNS:
    J(cid, f"2050 campaign of Faction {fk}, the {fname}: 4 missions", "2050 expansion", "src/campaign", "L", cdeps,
      goal=f"{part}. Four missions on one map that doubles before each new mission (CM02), as told at the end of Storyboard II.",
      read=EX_STORY,
      do=["Read the section 'The three campaigns' in Storyboard II and docs/expansion-2050/campaign-scripts-2050-reclamation-war.md for each mission's `growMap` direction, `CM03` base-damage transition, SDR channel-flip briefing cutscene, three-channel live radio cues and rival post-mission media feeds.",
          f"Let the missions suit how the side plays: {side}.",
          "The base, ranked units and part of the stockpile carry over by the same rules as in the First War campaigns (CM01, CM02).",
          "Give the last mission both versions, for a truth that was told and one that was kept quiet."],
      gate="All 4 missions won in a browser play-through, carrying the base from one to the next, with both versions of the last one; 60 FPS on the last and largest map with a full base; screenshots at the start of each mission.",
      decisions=["Q57", "Q58"])

J("EX18", "2050 crystal-dependent towns and selective maritime strait blockades", "2050 expansion",
  "src/ecs/economy, src/ecs", "M", ["EX01", "EX03", "EX04", "CU03", "GM05", "EC24", "NV06"],
  goal="Implement the two remaining 2050 economic-geography rules from Storyboard II Panels 2.5 ('The Town That Lives From the Crystal') and 3.3 ('Blue-Water Chokepoint').",
  read=["docs/expansion-2050/storyboard-2050-reclamation-war.md", "docs/gameplay/towns-and-happiness.md", "docs/expansion-2050/units-buildings-and-naval-2050.md"],
  do=["Support `crystalDependent: true` mining/harbour towns whose families earn their living loading Cherenkovite (Panel 2.5): when `ERF` or `NCZM` clears or sterilises Cherenkovite tiles inside the town's work radius (`U17` Reclamation Rig or superweapon), the town suffers a temporary livelihood/trust dip (*\"You clean my fields on Monday. What do they eat on Tuesday?\"*) and pauses militia/bounty cooperation until the reclaimer links clean power (`EC24`) or supplies the town via a captured coastal `desalination plant` (`CU03`) or food delivery (`GM05`).",
      "Add selective maritime sea-lane interdiction on coastal/strait maps (Panel 3.3): holding a marked sea-lane chokepoint with warships or carriers lets the blockading side turn back or intercept rival `tanker-barge` / sea-convoy deliveries (`NV06`) without firing on neutral/unflagged civilian boats (`CU04`) or ports under contract (`EC24`), putting blockaded coastal bases and towns on a visible fuel/water supply timer until escorts or `USV` wolfpacks reopen the lane."],
  gate="Deterministic sim tests verify crystal-dependent town trust dip on field reclamation, recovery via clean power or CU03 desalination/food supply, and selective strait sea-lane interdiction sparing neutral boats.")

J("QA14", "Play through all 12 missions of the 2050 campaigns", "Quality", "tests/campaign", "M", ["EX15", "EX16", "EX17", "QA11", "QA18"],
  goal="Prove that every 2050 mission can be won and lost, from start to finish, with both answers to the Front's choice.",
  read=EX_STORY,
  do=["Extend the QA11 runner to EX15, EX16 and EX17. Play the last mission of each side with the truth told, kept quiet and never decided.",
      "Repeat QA18 checkpoint and difficulty tests in 2050. Check that a base, ranked units and stockpile carry over, and that a new Front campaign replaces the old answer. Verify both ending cards and the no-answer default per docs/work-queue/certification.md."],
  gate="The runner finishes all 12 missions and every version of the last ones without errors or dead ends; summary table in the PR.")

# Player unit review, 28 Dec 2026. IDs are stable even when the roster grows.
# Reviewed asset, descriptive name and prerequisite drawing. The current role wins over the old silhouette.
UNIT_REVIEWS = [
    ("UR01", "a-1950-builder", "Construction Crawler", "GA-V01",
     "The blue roof slabs dominate the crane. Restrict paint to cab corners, lift the folded boom clear of the deck and leave concrete dust on the forms and track tops."),
    ("UR02", "a-1950-line-tank", "Line Tank", "GA-V09",
     "The rounded turret is a useful anchor for the whole army. Give the gun a substantial mantlet, darken the gap under the turret and polish only the outer track cleats."),
    ("UR03", "a-1950-containment-rifleman", "Containment Rifleman", "GA-V03",
     "The helmet reads well. Angle the stock into the shoulder and bring the muzzle beyond the torso. Break the straight dark legs with a bent knee and dusty gaiters."),
    ("UR04", "b-1950-harvester", "Fast Harvester", "GB-V02",
     "The arched tarp resembles the troop truck. Lower the nose, expose a scuffed scoop and let a thin blue line escape under the tied tarp only as the bin fills."),
    ("UR05", "c-1950-precision-tank", "Precision Rangefinder Tank", "GC-V11",
     "The smooth dome needs an optical baseline. Give it two short shaded rangefinder ends, a cast mantlet and a darker lower turret rim to retain its shape against snow."),
    ("UR06", "a-1950-bazooka-soldier", "Bazooka Soldier", "GA-V04",
     "The tube disappears behind the blue helmet. Carry it across one shoulder with a visible open rear rim and a weight shift onto the forward boot. Use dull steel so the rim catches daylight."),
    ("UR07", "a-1950-crystal-burner", "Crystal Burner", "GA-V06",
     "The square hood is distinctive but the body looks like a silver block. Separate the two bottles with a dark gap, bend a hose to the wand and stain its tip with soot."),
    ("UR08", "a-1950-field-engineer", "Field Engineer", "GA-V05",
     "Keep the instantly readable loop. Lower it parallel to the soil, offset the tool bag to counterbalance the shaft and give the boots a wider searching stance."),
    ("UR09", "a-1950-harvester", "Armoured Harvester", "GA-V02",
     "The hatch and bin look like two closed roofs. Define a worn intake lip and a narrow blue inspection slit that brightens with load. Pack local soil into the track recesses."),
    ("UR10", "a-1950-liaison-officer", "Liaison Officer", "GA-V23",
     "The round beret alone cannot carry the role. Tuck a buff clipboard under one elbow and extend the empty hand. Keep the khaki lighter than the rifleman’s tunic."),
    ("UR11", "a-1950-patrol-car", "Six-Wheel Patrol Car", "GA-V07",
     "The little turret makes this look like a scaled-down tank from above. Expose daylight between the three wheel arches and add a pale angled windscreen with a dusty lower edge."),
    ("UR12", "a-1950-recovery-tank", "Recovery Tank", "GA-V15",
     "The folded lifting gear blends into the open deck. Raise its triangular outline slightly, hang a hook against the empty well and scrape paint off the rear tow points."),
    ("UR13", "a-1950-spotter-plane", "Spotter Plane", "GA-V16",
     "The high wing hides the cockpit. Add a skylight over the observer and distinguish fabric ribs from the metal nose. Let the cast shadow soften with altitude."),
    ("UR14", "a-1950-troop-carrier", "Tracked Troop Carrier", "GA-V08",
     "The long plain lid hides the passenger space. Cut a rear ramp seam and two roof hatch outlines, then wear a path through the paint where boots cross the ramp."),
    ("UR15", "a-1950-twin-flak-tank", "Twin Flak Tank", "GA-V13",
     "The open ring and two blue helmets are worth keeping. Separate the barrel tips against the ground and pick out the breeches in gunmetal so the crew looks seated behind them."),
    ("UR16", "a-1950-un-doctor", "UN Doctor", "GA-V22",
     "The coat and helmet merge with the burner in pale terrain. Give the doctor a warm canvas bag with a top flap and show a bare forearm reaching out in the aid pose."),
    ("UR17", "a-1950-wall-layer", "Wall Layer", "GA-V14",
     "Six identical bright shapes read like ammunition. Make the slabs chalky with chipped corners, put a sling over the last one and dust the deck beneath the stack."),
    ("UR18", "a-1950-wreck-cutter", "Wreck Cutter", "GA-V24",
     "The orange ring is too small to explain the vehicle. Lay a cutting arm diagonally over the bin and put black scoring and exposed steel only on the working edge."),
    ("UR19", "b-1950-armed-trainer", "Armed Trainer", "GB-V20",
     "Keep the long glazed canopy and wing bands. Reduce the saturated blue panes to one sky reflection, expose the underwing stores at the leading edge and add a short exhaust stain."),
    ("UR20", "b-1950-builder", "Camouflaged Workshop Truck", "GB-V01",
     "The exposed machinery is the best part. Give the rolled cover an irregular tied edge and let oily workbench metal contrast with the sun-faded cab and dusty tyres."),
    ("UR21", "b-1950-courier-motorcycle", "Sidecar Motorcycle", "GB-V08",
     "The red sidecar competes with the rider. Reveal a seat recess and connecting rails, draw the rider leaning over the bars and let the small third wheel kick up its own faint dust."),
    ("UR22", "b-1950-decoy-truck", "Decoy Truck", "GB-V18",
     "The rectangular load could be ordinary freight. Show folded timber outlines through slack canvas and add a rolled dummy barrel. Keep the deployed disguise convincing at match zoom."),
    ("UR23", "b-1950-gun-jeep", "Recoilless Gun Jeep", "GB-V10",
     "The gun lies almost entirely inside the wheelbase in some views. Lift it above the windscreen on a visible pivot, with the open rear vent projecting clear of the crew."),
    ("UR24", "b-1950-militia-fighter", "Militia Fighter", "GB-V03",
     "The matching head wrap and pack make the volunteers look uniform. Keep a common scarf, vary the rolled sleeves and canvas bag, and show the wooden stock against the dark torso."),
    ("UR25", "b-1950-mortar-gunner", "Mortar Gunner", "GB-V07",
     "The upright idle silhouette looks like another rifleman. Put the circular baseplate on the pack, show the tube diagonally in transit and settle onto one knee when emplaced."),
    ("UR26", "b-1950-quad-gun-truck", "Quad Gun Truck", "GB-V16",
     "The four dark barrels merge over the bonnet. Separate them into two pairs with a clear centre gap and put pale ammunition boxes either side of the greasy turntable."),
    ("UR27", "b-1950-recoilless-gunner", "Recoilless Gunner", "GB-V04",
     "The shoulder weapon is hard to distinguish from a short rifle. Extend a flared breech behind the head and balance it with a long canvas ammunition bag on the opposite hip."),
    ("UR28", "b-1950-saboteur", "Saboteur", "GB-V06",
     "The dark cap works in daylight but the torso vanishes in shade. Hang a flat demolition satchel low on one side and use a slightly lighter rolled collar to separate head and shoulders."),
    ("UR29", "b-1950-salvage-mechanic", "Salvage Mechanic", "GB-V05",
     "The tool looks like a short firearm. Put a copper cable loop across the back, expose the rolled sleeves and concentrate grease on gloves and knees."),
    ("UR30", "b-1950-scrap-truck", "Scrap Truck", "GB-V24",
     "Keep the excellent triangular hoist. Give its cable a hanging weight and put a few irregular salvage shapes low in the bed. Wear the rails where the hook drags across them."),
    ("UR31", "b-1950-smoke-truck", "Smoke Truck", "GB-V17",
     "The black cylinder identifies a tanker. Add paired rear-facing outlet elbows with pale residue and a heat-darkened exhaust so its role is clear before it starts laying smoke."),
    ("UR32", "b-1950-street-speaker", "Street Speaker", "GB-V23",
     "The horn is clearest when side-on. Angle its bell out past the shoulder, brighten the inner lip and run a strap to a battered amplifier case at the hip."),
    ("UR33", "b-1950-troop-truck", "Troop Truck", "GB-V11",
     "The partial cover already helps. Expose two bench backs and a lowered step at the rear, with mud rubbed away down the centre where troops climb aboard."),
    ("UR34", "b-1950-wedge-raider-car", "Wedge Raider Car", "GB-V09",
     "Protect the pointed nose and fin. Expose the front suspension arms, seat the driver deeper and put grit on the lower leading edges so it feels built for rough tracks."),
    ("UR35", "c-1950-alloy-reclaimer", "Alloy Reclaimer", "GC-V25",
     "The sorted racks read clearly but the shear disappears against them. Fold the jaws over one side, leave a bright worn cutting edge and show sorted metal accumulating in the bins."),
    ("UR36", "c-1950-alpine-guard", "Alpine Security Guard", "GC-V03",
     "The dark uniform loses the rifle in shadow. Let a light wooden stock cross the chest and use a narrow roll of grey wool across the pack to break the shoulder line."),
    ("UR37", "c-1950-alpine-halftrack", "Alpine Half-Track Carrier", "GC-V09",
     "The ivory rectangle hides its unusual running gear. Open a visible gap behind the front wheel and add a dark rear bench well. Carry road grime up the lower white panels."),
    ("UR38", "c-1950-builder", "Expedition Builder Tractor", "GC-V01",
     "The twin roof blocks resemble the UN crawler when tinted alike. Give this one a long folded survey mast, narrow side lockers and levelling feet with soil on their pads."),
    ("UR39", "c-1950-harvester", "Sealed-Drum Harvester", "GC-V02",
     "The paired blue drums are a strong cue. Make most of each cylinder brushed steel, reserve blue for the sight glasses and bring the rotary jaws out beyond the front plate."),
    ("UR40", "c-1950-hazmat-trooper", "Alpine Hazmat Trooper", "GC-V13",
     "The pale suit is close to the survey engineer. Use a single sealed hood with a dark visor band and a conspicuous corrugated hose. Dull the knees and glove cuffs."),
    ("UR41", "c-1950-oerlikon-flak-track", "Oerlikon Twin-Flak Track", "GC-V12",
     "Preserve the long paired tubes. Expose the elevation hinges and side magazines against the white deck, with soot confined to the tips and a dark recess under the mount."),
    ("UR42", "c-1950-oscillating-light-tank", "Oscillating Light Tank", "GC-V10",
     "The rear drums distinguish it from the precision tank. Add a strong curved seam through the turret at the elevation joint and a dark canvas gaiter that flexes with the gun."),
    ("UR43", "c-1950-rangefinder-car", "Rangefinder Recon Car", "GC-V08",
     "The crossbar is promising but can resemble a gun. Widen it symmetrically, give both ends small glass faces and put a fold-down travel cradle on the roof."),
    ("UR44", "c-1950-recoilless-guard", "Recoilless AT Guard", "GC-V04",
     "Separate the launcher from the helmet with a pale sight hood. Strap two cylindrical reloads high on the pack and brace the rear foot under their weight."),
    ("UR45", "c-1950-sales-representative", "Sales Representative", "GC-V24",
     "Keep the brimmed hat. Swing the sample case away from the coat, give it a tan lid visible from above and open it into a small warm pool of light during demonstrations."),
    ("UR46", "c-1950-survey-engineer", "Chemical Survey Engineer", "GC-V05",
     "The wand resembles the UN detector. Give it a narrow probe tip, route a hose to an ivory assay case and pitch the body forward as the probe nears the ground."),
    ("UR47", "c-1950-volatile-sapper", "Volatile Charge Sapper", "GC-V06",
     "The tiny amber accent is easy to miss. Show two separated amber and cyan flask shoulders in a padded rack, with restrained glass highlights and a protective hunched stance."),
    ("UR48", "a-aa", "Missile carrier", "GA-U11",
     "The launcher looks like a sealed shipping box. Expose a recessed grid of tube ends and a lifting cradle, with dusty wheel arches and a clean swept arc around the pivot."),
    ("UR49", "a-air", "Twin-duct attack aircraft", "GA-X04",
     "The fan rings are excellent. Give them load-bearing roots and recessed blades, tone down the blue canopy and show downwash only close to the ground."),
    ("UR50", "a-apc", "Tracked APC", "GA-U07",
     "The small gun sits on a broad plain lid. Cut in two troop hatches and a rear ramp with rubbed anti-slip strips. Darken the track recess to give the hull weight."),
    ("UR51", "a-artillery", "Self-propelled howitzer", "GA-U10",
     "Keep the clearly exposed barrel. Add recoil cylinders parallel to it and a folding ground spade, with disturbed soil behind the spade when deployed."),
    ("UR52", "a-bomber", "Quad-duct bomber", "GA-X06",
     "The wing markings overpower the fans. Open four dark rotor wells, add a recessed centre bay and make the shadow communicate a larger wingspan than the attack craft."),
    ("UR53", "a-builder", "Mobile construction vehicle", "GA-U01",
     "The folded equipment reads as a short gun. Show nested boom sections, a hook pocket and paired outriggers with clay on their feet."),
    ("UR54", "a-engineer", "Engineer", "GA-U05",
     "Yellow helmet and body merge in sand. Keep the hard hat, switch the torso to muted work cloth and hang a high-contrast tool case off one hip."),
    ("UR55", "a-harvester", "Harvester", "GA-X01",
     "Bright green shards look loose in an open tipper. Put blue mineral below a screened rim, show the fill level and polish the loading lip where rock slides over it."),
    ("UR56", "a-heavy-tank", "Twin-gun heavy tank", "GA-X05",
     "The four track blocks are excellent identifiers. Add a shadowed suspension link between each pair and deep separate recoil sleeves where the barrels enter the turret."),
    ("UR57", "a-light-tank", "Light tank", "GA-U08",
     "The square painted roof nearly matches the main tank. Narrow the turret, move it forward and expose the rear engine grille. Keep the gun visibly slender against sand."),
    ("UR58", "a-main-tank", "Main tank", "GA-X02",
     "Give the turret wider sloping cheeks and a rear bustle. Restrict colour to the hatch surround so the bevels and dusty engine deck remain legible."),
    ("UR59", "a-rifle", "Rifle infantry", "GA-U03",
     "The rectangular head and pack merge. Round the helmet rim, tuck the stock into a shoulder and show a sliver of sunlit sleeve between the gun and vest."),
    ("UR60", "a-rocket", "Rocket infantry", "GA-U04",
     "The dark green equipment vanishes against grass. Raise the tube past one shoulder with a pale end ring and let the loaded side of the harness sit lower."),
    ("UR61", "a-scout", "Scout 4×4", "GA-U06",
     "The roof gun draws attention away from the car. Separate bonnet, smoked windscreen and cabin with distinct slopes, then expose more tyre beneath each corner."),
    ("UR62", "a-special-1", "Siege rail tank", "RA06",
     "The painted top swallows the gun mount. Expose two parallel rails, a recessed breech and broad cooling grilles. Stain only the outlet side of the deck."),
    ("UR63", "a-special-2", "Repair and command vehicle", "GA-X03",
     "The portrait shows a dish but the tinted overhead view flattens it into a patch. Leave the dish neutral, separate its shadow from the mast and add a side tool locker. On the Bastion, separate the sensor head and CIWS from the roof using neutral metal and a readable mount. Keep the service locker."),
    ("UR64", "b-aa", "Recon bike", "GB-U11",
     "The red mass conceals rider and wheels. Expose the fork, tuck the rider forward and split the panniers around the seat. Leave one narrow tyre trace on soft soil."),
    ("UR65", "b-air", "Attack helicopter", "GB-X05",
     "The rotor cross is bright enough to eclipse the fuselage. Use restrained blade-tip markings, a darker hub and a translucent running disc with a faint moving shadow."),
    ("UR66", "b-apc", "Six-wheel APC", "RA06",
     "The huge red roof looks solid. Break it with two recessed hatches and a rear hinge line. Expose a narrow band of tyre dust under the side armour."),
    ("UR67", "b-artillery", "Siege gun", "RA06",
     "The lean barrel is good but the mount resembles the main tank. Move the breech rearward, open a recoil channel and expose the supports that take its weight."),
    ("UR68", "b-bomber", "Flying-wing bomber", "RA06",
     "Keep the angular silhouette. Integrate the coloured panels into flush access doors, recess the intakes and leave a subtle heat stain behind the exhaust slots."),
    ("UR69", "b-builder", "Construction vehicle", "RA06",
     "The team panel turns the machinery into a red lid. Restore separate folded arms over a dark equipment trench, mark only their tips and scuff the support pads."),
    ("UR70", "b-engineer", "Field technician", "GB-U05",
     "The black torso disappears against rock. Use a grey tool harness with one insulated case carried clear of the leg. Put the strongest colour on the helmet stripe."),
    ("UR71", "b-harvester", "Harvester", "GB-X01",
     "The upright green spikes look like markers. Use irregular blue fragments under a sliding shield with a cool reflection inside the bed and dusty abrasion along the feed roller."),
    ("UR72", "b-heavy-tank", "Twin-cannon heavy tank", "RA06",
     "The four coloured slabs overpower the twin guns. Expose the metal suspension gaps and give the barrels independent mantlets with a pale worn edge."),
    ("UR73", "b-light-tank", "Light tank", "GB-U08",
     "Keep the small red fittings and visible hatches as the paint reference for this faction. Lower the turret profile and brighten road-wheel rims slightly in shadow."),
    ("UR74", "b-main-tank", "Main tank", "RA06",
     "The flat red square conceals the turret angles. Wrap a narrow stripe around the rear bustle and give one cheek a protected sight with an angled reflection."),
    ("UR75", "b-rifle", "Chemical infantry", "GB-X02",
     "The green pack is the main cue. Keep a small fluid gauge, run a thick hose to the sprayer and add a sealed mask. Use a separate rifle silhouette if deployed as ordinary infantry. Use the harness and mask cues on the rifleman with a clearly shouldered rifle. Reserve chemical equipment for chemical troops."),
    ("UR76", "b-rocket", "Flame infantry", "GB-X03",
     "The bright red suit hides the fuel gear. Separate two dark bottles and a scorched nozzle against muted protective cloth. A rocket role needs its own visible launcher. Give the anti-tank raider a clear shoulder tube and reload case. Reserve scorched equipment for a flame role."),
    ("UR77", "b-scout", "Scout buggy", "GB-U06",
     "The roll cage is one of the strongest designs. Preserve the open gaps, lower the gunner into the seat and put road dust on the rear wheels and lower tubes only."),
    ("UR78", "b-special-1", "Stealth tank", "GB-U12",
     "The faceted wedge already reads well. Introduce a thin shadow below the skirts and a recessed sensor slit to establish front and ground clearance without decorating the facets."),
    ("UR79", "b-special-2", "Flame tank", "GB-X04",
     "Keep the twin cylinders. Add armoured saddles, short shielded feed pipes and blackened front ports. Leave the tank bodies relatively clean behind the shields. For the disruption tank, retain paired protected housings, saddles and shielded feeds around the sonic emitter. Keep its ports free of flame effects."),
    ("UR80", "c-aa", "Air-defence vehicle", "SY08",
     "The upright poles merge from above. For the story-aligned variant, put two tilted radar panels on a rotating yoke with a dark cooling bank between them."),
    ("UR81", "c-air", "Twin-fan aircraft", "SY13",
     "The circular fans work well but the body looks suspended between them. Expose structural spars, blade hubs and an underslung sensor, with dust pushed out under each fan near landing. On the Strike Drone Jet, show intake spars, recessed fan faces, a belly sensor and low-altitude jet wash."),
    ("UR82", "c-apc", "Domed carrier", "SY06",
     "The uninterrupted egg shape gives no clue where passengers enter. Split it into a low armoured cabin with a rear ramp, roof escape hatch and dark vision blocks. Use the cabin and ramp cues on the eight-wheel carrier."),
    ("UR83", "c-artillery", "Tracked artillery", "SY07",
     "The glowing rod lacks a visible load path. Fit a raised gun cradle with a solid breech and two rear braces. Show soil on the spade faces when stowed."),
    ("UR84", "c-bomber", "Rigid airship", "SY14",
     "The envelope is attractive but reads as a small projectile in isolation. Add a keel gondola, paired propulsors and rib shadows. Use a broad soft shadow to suggest its size. On the Solar Wing Bomber, show solar cell ribs, a distinct payload bay, propulsion and a broad soft shadow."),
    ("UR85", "c-builder", "Mobile foundry", "SY12",
     "The dome and cylinders suggest another heavy tank. Replace the crown with folded gantry arms over a fabrication bay, leaving one small copper heat exchanger and four jack pads."),
    ("UR86", "c-engineer", "Engineer", "GC-X03",
     "The head and tool merge with the rifle unit. Put an open diagnostic screen on the forearm and carry a rigid insulated case, with graphite gloves against pale sleeves."),
    ("UR87", "c-harvester", "Mineral collector", "SY11",
     "The open circular vat reads like a burner. Enclose it with a ribbed lid and one blue sight window, then expose the front cutting teeth with bright abrasion on their tips."),
    ("UR88", "c-heavy-tank", "Heavy tank", "SY05",
     "The twin tubes distinguish it well. Retain the spacing, house the rings inside substantial cooled gun jackets and widen the track shoulders beneath the heavy turret."),
    ("UR89", "c-light-tank", "Light tank", "SY03",
     "The circular cap hides the turret’s direction. Offset a small optical block beside a slim conventional gun and expose more of the narrow track run, especially against snow. Apply the offset sight and slender gun to the flat remote turret."),
    ("UR90", "c-main-tank", "Main tank", "SY04",
     "The copper side drums overpower the cannon. Recess them as guarded heat exchangers and give the turret a wedge-shaped forward face with a recessed gun collar. Use the guarded cooling, wedge turret and recessed collar on the Rail Combat Vehicle."),
    ("UR91", "c-rifle", "Security infantry", "GC-X01",
     "The luminous short weapon blends with the technician’s tool. Give it a shoulder stock and long matte barrel, with a compact sight and a distinct two-handed aiming pose."),
    ("UR92", "c-rocket", "Anti-armour infantry", "GC-X02",
     "The striped lance resembles a staff. Use an enclosed shoulder launcher with a dark bore and a protected sight. Show its weight with a bent front knee."),
    ("UR93", "c-scout", "Sensor scout", "SY02",
     "The small dome has no obvious forward face. Cut a dark panoramic window into its front and mount a short retractable camera above it, keeping the chassis low and dusty. Use a shielded sensor slit and retractable LiDAR on the six-wheel scout."),
    ("UR94", "c-special-1", "Heavy siege vehicle", "SY09",
     "The tall spire overlaps its own base from the game camera. Use a long shielded beam director on a hinged bed with side radiators and broad deployed stabilisers."),
    ("UR95", "c-special-2", "Field relay", "SY10",
     "The ring disappears against the painted top. Tilt a segmented communications array off-centre above a dark equipment bay, with a visible cable run and folding mast feet."),
]
UNIT_REFS = ["UR01", "UR02", "UR03", "UR04", "UR05"]
UNIT_READ = ["docs/design-system/unit-art-spec.md", "docs/work-queue/art-redraws.md"]
UNIT_LOOK = {
    "A": "UNCC: heavy olive cast armour, canvas and restrained blue markings.",
    "B": "NALF: faded salvaged panels, field repairs, rope and mismatched canvas.",
    "C": "GEC: brushed aluminium, enamel, protected optics and industrial instruments.",
    "a": "NCZM: layered composite armour, believable mechanisms and varied surface finishes.",
    "b": "ERF: angular armour, narrow red marks and visible detail on dark sides.",
    "c": "GOS: enclosed scientific instruments, optics and cooling on wheels, tracks or wings. No domes, pods, coils, lightning or airships.",
}
for review, source, label, drawing, advice in UNIT_REVIEWS:
    classic = "-1950-" in source
    side = source[0].upper()
    role = source.split("-", 1)[1]
    era = "1950" if classic else "2050"
    target = source
    if "-X" in drawing or drawing.startswith("SY") or drawing == "RA06":
        active_role = {"a-air": "orca", "a-bomber": "orca-bomber"}.get(source, role)
        target = f"{source[0]}-2050-{active_role}"
    deps = [drawing, "DS-OK"] + ([] if review in UNIT_REFS else UNIT_REFS)
    steps = []
    if target != source:
        steps.append(f"Keep {source} intact. Apply only compatible details to {target} after {drawing}. Its approved equipment, propulsion and role take precedence over the old model below. Check what the new drawing already fixes.")
    steps.extend([f"Review of {source}: {advice}", UNIT_LOOK[side if classic else source[0]],
                  "Use the HD model pipeline. Match the field sprite, team mask and production portrait. Check separate turrets, pivots and moving equipment where fitted. Keep gameplay, scale and existing art sources intact."])
    if review == "UR01":
        steps.append("Compare the current travel silhouette beside three Line Tanks with a mock-up about two tank lengths long. Check turning, selection and deployment. Keep approved SZ01 scale, Q55 clearance and deployed footprint in the game. Fold equipment inward to reduce visual bulk.")
    J(review, f"{era} field art: {label} (review of {source})", f"Graphics: Faction {side} units" if classic else "2050 expansion",
      f"scripts/art/hd/models/{target}.mjs, art/units/{target}, art/cameos/cameo-{target}", "M", deps,
      goal=f"Make {target} recognisable by equipment, stance and materials at match zoom, including against local terrain.",
      read=UNIT_READ + (["docs/gameplay/units-1950.md", "docs/expansion-2050/storyboard-1950-first-war.md"] if classic else
                        ["docs/expansion-2050/units-buildings-and-naval-2050.md", "docs/expansion-2050/storyboard-2050-reclamation-war.md"]),
      do=steps, gate=REDRAW_GATE + " Check all facings in idle, motion and the role action where applicable. Compare the portrait and two player colours at normal zoom.",
      decisions=["Q55"] if review == "UR01" else [])

def unit_field_job(uid, title, deps, goal, steps, gate, area="scripts/art/hd, src/rendering"):
    J(uid, title, "Graphics: shared", area, "M", ["DS-OK", *deps], goal=goal, read=UNIT_READ,
      do=steps, gate=REDRAW_GATE + " " + gate)

unit_field_job("UR96", "Surface wear that follows the terrain under each unit", UNIT_REFS,
    "Make boots, tyres and treads belong to the ground without tinting whole units.",
    ["Use warm dust on sand, damp earth on grass and cool compacted snow on winter treads. Keep upper paint clean. Distinguish rubber, cloth, glass, enamel, worn metal and grime by roughness and wear at contact points.",
     "Reuse GV11 ground marks and GV37 work effects where available. Keep surface response local as units move, avoid duplicate trails and extra full atlas sets. Follow the terrain-tile-fitting skill for ground work."],
    "Show the same vehicles and infantry crossing surfaces and stopping. Check effect cleanup, draw calls and texture use.")
unit_field_job("UR97", "Ground contact, sky fill and cast shadows at match zoom", UNIT_REFS,
    "Seat units on the terrain under the same sun as nearby vegetation and buildings.",
    ["Keep DS13 light direction and dark contact at boots and tracks. Soften far shadow edges, preserve detail on near-black sides with subtle surface bounce, and avoid double shadows.",
     "Separate airborne shadows from ground contact. Vary softness with altitude and limit rotor or jet wash to near-ground flight."],
    "Show parked, turning, landing and airborne examples with adjacent vegetation. Check for floating feet and shadow seams.")
unit_field_job("UR98", "Readable team markings and production portraits", UNIT_REFS,
    "Keep ownership clear without hiding hatches, tools, guns or silhouettes.",
    ["Compare the crawler crane and ERF light tank versus builder. Test separated top and flank markings, stripes and hatch surrounds within DS13. Keep paint off optics, running gear and working parts.",
     "Check all eight colours through rotation. Match portrait equipment and tint to the field unit. Frame dark tools against lighter backgrounds and add soft fill to shadowed faces."],
    "Show same-faction opponents and the corresponding portraits. Verify mask alignment, contrast and unclipped tools.")
unit_field_job("UR99", "Infantry weight, stance and role recognition", UNIT_REFS + ["GB-V03", "GB-V04", "GB-V07"],
    "Distinguish the militia, recoilless and mortar troops in a single team colour.",
    ["Improve shared human proportions, shoulder contact, grip and foot planting. Vary posture with load, balance and equipment. Keep the identifying item visible above or beside the torso.",
     "Exercise carry, walk, kneel, fire and work poses where appropriate. Coordinate shared rig fixes with individual model reviews."],
    "Show the trio side by side without labels. Verify no sliding boots, disconnected hands or gear passing through bodies in any facing.")

# Existing first-drawing jobs own the models. Verify their in-game use and finish the missing details.
for uid, role, original, detail in [
    ("UR100", "mobile-mine", ["GA-U23", "GB-U25", "GC-U23"],
     "Make the stowed digging gear readable before deployment. Show the folded mast on a drill, jack pads and short conveyor where fitted. Keep the steam shovel and bucket excavator distinct. Show the transition into a working mine."),
    ("UR101", "mine-truck", ["GA-U22", "GB-U24", "GC-U22"],
     "Show a deep tipping bed, dusty empty state and visible load below the rim. Match actual cargo, using blue only for Cherenkovite, never for steel or copper. Show tipping at the receiver."),
    ("UR102", "supply-truck", ["GA-U31", "GB-U33", "GC-U31"],
     "Separate the supply silhouette from the mine tipper. Use a high canvas bow and strapped crates for dry stores, with hose reels, tanks or secured cans for the actual fuel variants."),
    ("UR103", "train", ["GA-U32", "GB-U34", "GC-U32"],
     "Show locomotive or powered railcar bogies, connected freight cars and rail grime. Check wheel alignment, couplings on curves and loading beside the platform."),
]:
    unit_field_job(uid, f"Field art and live sprite resolution for {role}", original,
        f"Finish the three 1950s {role} variants and resolve their real sprites in a match.",
        [detail, "Reuse the original faction drawings. Fix missing atlas keys, role mapping or fallback rectangles in the live scene. Coordinate with QA09 for the starting mine and truck. Preserve vehicle sizes and cargo rules."],
        "Capture all factions in travel and working states. Verify real atlas frames, team colours and selection. Cover missing mappings with a regression test.",
        "art/units, src/data, src/rendering")

J("UR104", "Compare the finished unit artwork across eras and climates", "Quality", "art/units, art/cameos, src/dev/rosterViewer.js", "M",
  [row[0] for row in UNIT_REVIEWS] + [f"UR{i}" for i in range(96, 104)],
  goal="Catch remaining discrepancies in the 95 reviewed designs and four logistics roles after the field passes.",
  read=UNIT_READ, do=["Compare the active successors and portraits by era with the five references. Inspect team colours, silhouettes, materials, animation, turret alignment and scale beside buildings in all three climates.",
                      "Use game-check for actual groups in each era. Fix remaining mismatches and confirm blue Cherenkovite, era separation and preserved original assets."],
  gate=REDRAW_GATE + " Account for every reviewed ID and its active successor. Verify no placeholder rectangles or cross-era substitutions for completed designs.")

# ---------------------------------------------------------------- Markus's answers
# Q01-Q52 copied from the tracker on 15 Dec 2026; Q53 answered in a Claude session the same day. "walkers" was taken out of Q53 on
# 26 Dec 2026, when Markus ruled out walking machines. Only Markus changes an answer. The text
# must match one of the question's options; seed.py checks that.
ANSWERS = {
    # Q66, Q67: decision cards in the project thread "Remove GDI, Nod and mutants", 26 Dec 2026
    "Q66": "Keep them as wild creatures nobody controls",
    "Q67": "A human sniper with a long-range rifle",
    "Q01": "Alternate-history dieselpunk (1950s tech gone wild)",
    "Q02": "Fully asymmetric rosters and mechanics",
    "Q03": "Three",
    "Q04": "Heavy armour and fortification: slow, tough, expensive",
    "Q05": "Speed and stealth: raiders, hit-and-run, cloaking",
    "Q06": "Named faction units and buildings per era mapped onto stable internal role ids",  # updated by Markus, 27 Dec 2026
    "Q07": "Glowing crystal fields",
    "Q08": "Both: some fields regrow, rich ones don't",
    "Q09": "Three-quarter oblique (classic RTS)",
    "Q10": "Pre-rendered low-poly 3D to sprites",
    "Q11": "Classic right-hand sidebar with build tabs",
    "Q12": "Full air layer with AA counters",
    # Markus, 27 Dec 2026: "We need ships as well and a pier and a naval yard" (it was "Later, after launch" until then)
    "Q13": "Yes, in the base game, with a naval yard and a pier",
    "Q14": "One per faction, toggle in skirmish setup",
    "Q15": "Yes",
    "Q16": "Yes: low power slows production and disables defences",
    "Q17": "Four tiers",
    "Q18": "No cap",  # Markus, 28 Dec 2026: "It is too limiting and is removing our ability to build a realistic game"
    "Q19": "One size per player count",
    "Q20": "Generated plus a hand-made map editor",
    "Q21": "Temperate, desert and winter",
    "Q22": "Up to 8",
    "Q23": "Teams plus in-game alliances",
    "Q24": "Pick per match",
    "Q25": "Easy / Normal / Hard / Brutal (cheats)",
    "Q26": "Adjustable in setup, medium default",
    "Q27": "Five ranks",
    "Q28": "Offline base plus light live adaptation",
    "Q29": "Badge plus a small 'learned' glow and per-unit stats tooltip",
    "Q30": "Advice plus one-click 'do it' build orders",
    "Q31": "Either, configurable",
    "Q32": "Deterministic lockstep",
    "Q33": "Self-hosted Node/Colyseus server",
    "Q34": "Lobby codes only",
    "Q35": "No, guest names",
    "Q36": "Desktop browsers only",
    "Q37": "Procedural / adaptive",
    "Q38": "Text-to-speech generated lines",
    "Q39": "Free and open source",
    "Q40": "GitHub Pages",
    "Q41": "Black shroud for unexplored plus grey fog for out of sight",
    "Q42": "No, leave history as is",
    "Q43": "Both",
    "Q44": "English only",
    "Q45": "Short interactive tutorial skirmish",
    "Q46": "Both, plus a repair bay for vehicles",
    "Q47": "Yes",
    "Q48": "Yes",
    "Q49": "Full asymmetric two-era rosters (~33-39 units and ~22-25 buildings per faction, plus civilian towns)",  # updated by Markus, 27 Dec 2026
    "Q50": "Claude Code",
    "Q51": "Faction-coloured: each faction skins the HUD",
    "Q52": "16",
    "Q54": "Ordinary wheels, tracks and wings (no legs and no pods)",  # updated by Markus, 27 Dec 2026
    # Q55-Q61: decision cards in the project thread "Grill me on the game design", 26 Dec 2026
    "Q61": "128 x 128 tiles",  # card of 27 Dec 2026, once maps doubled; before that 256 x 256 areas
    "Q62": "Steel, copper and concrete",
    "Q63": "No, it stays once unpacked",  # decision cards of 26 Dec 2026, for mines and oil rigs
    "Q68": "Mobile Drilling Rig unpacks on land seeps (Metal Truck hauls); amphibious Hover-Barge Rig unpacks on marine seeps (Hover-Tanker Barge hauls)",
    "Q69": "Full Tier 3 commodities: Petrochemical Plant cracks diesel into plastics and researches 6 oil techs; Oil Rig separators co-extract helium",
    "Q70": "Organic, variable-shape terraced terrain excavations (minimum 12x12 tiles) holding the seams",
    "Q71": "Start with 1 free Mobile Mine and 1 Metal Truck alongside the MCV, plus 40 concrete and 35 steel",
    "Q64": "Only when they panic",  # decision card in the project thread "Give units full emotions", 26 Dec 2026
    "Q65": "Coloured ring on the ground",  # decision card in the same thread, 26 Dec 2026
    "Q60": "Three campaigns of 4 missions",
    "Q59": "Unlock them with the tech tiers",
    "Q55": "Real size: they need wide gaps",
    "Q56": "Grow a lot: HQ and factory 5x5, refinery 4x4",
    "Q57": "Each mission picks the direction, and the map doubles",
    "Q58": "Veterans and part of the stockpile",
    # Q72-Q78: decision cards in the project thread "Grill me on the game plan", 27 Dec 2026
    "Q72": "Two hours or more",
    "Q73": "A slow climb through the tiers",
    "Q74": "Research it with resources",
    "Q75": "Basic ships from the start",
    "Q76": "Follow a standing order you set",
    "Q77": "A different 1950s weapon per side",
    "Q78": "Save it and resume together",
    # Q79: project chat, 27 Dec 2026: "Everything but cut off"
    "Q79": "Everything but Cut off",
    "Q80": "Throw an asteroid down: destroys enemies and creates a new resource mine",
    "Q81": "Ship a self-hosted Docker/Compose server + configurable wss:// server URL in settings (CI tests locally; no paid host needed until you point a domain at it)",
    "Q82": "Local export only: remove network crash/telemetry submission from R05 and R11 completely",
    "Q83": "MIT License",
    "Q84": "Have agents build the in-game feedback/replay export & playtest checklist in QA05, and move human playtest sign-off to Markus's manual v1.0.0 release approval alongside R10",
    "Q85": "Auto-deploy every master merge to GitHub Pages (with the 2050 era selectable and badged 'Preview' until R12 passes), and cut semver git tags for v1.0.0 / v2.0.0",
    "Q53": "Precision physics & crystal energetics (no Tesla coils): 1950s GEC early computers/batteries/guided weapons; 2050 GOS uncrewed rail, LINAC particle-beam & HPM machines",  # updated by Markus, 27 Dec 2026
}

# Jobs his answers rule out. They stay listed but must not be picked up.
NOT_NEEDED = {
    "EC07": "Q18: no cap and no upkeep (Markus, 28 Dec 2026).",
    "F03": "Q42: leave git history as is.",
    "UI15": "Q44: English only.",
    "UI16": "Q36: desktop browsers only.",
}

# Choices agents made themselves because no answer above settled them (Markus, 24 Dec 2026). seed.py lists them in
# decisions.md. Markus can overrule any of them. Example:
# {"date": "2026-12-24", "job": "E01", "question": "...", "chose": "...", "instead_of": ["..."], "why": "..."}
RUN_CHOICES = [
    {
        "date": "2026-12-28", "job": "QA03", "question": "How should the 50-match balance gate account for starting position?",
        "chose": "Play 25 fixed seeds twice with swapped starts, measuring each faction over its own games.",
        "instead_of": ["Randomly draw all 50 starts", "Divide each side's wins by the entire suite"],
        "why": "Paired games reveal spawn bias. Three factions cannot each win 45 to 55 percent of all games.",
    },
    {
        "date": "2026-12-28", "job": "QA18", "question": "When does the UN spotter clear the guns to fire?",
        "chose": "04:01:05 starts the sabotage sequence. The spotter waits for the dome to open and confirms impact only after shell flight.",
        "instead_of": ["Clear the guns at 04:00:12", "Resolve every event on one tick"],
        "why": "Storyboard I 5.1 shows illumination. In 5.2 cooling failure causes the opening. All sides must see the same order even after reload.",
    },
    {
        "date": "2026-12-28", "job": "B20", "question": "What becomes of the airfield building that exists?",
        "chose": "It stays as the heart of the airfield, with its tower, first hangar and first 6 tiles of runway; parts are added to it",
        "instead_of": ["Take it out and start from empty ground"],
        "why": "Markus asked not to remove anything that is built, and an airfield works from its first building on.",
    },
    {
        "date": "2026-12-28", "job": "U37", "question": "How long must a runway be?",
        "chose": "6 tiles for light planes, 12 for attack and cargo planes, 18 for jets, 24 for the four-engine bomber",
        "instead_of": ["The real proportions, where a jet needs kilometres", "Three sizes of airfield"],
        "why": "The order is real, the numbers fit a base on a 256-tile map. They are data and easy to change.",
    },
    {
        "date": "2026-12-28", "job": "B22", "question": "Who flies helicopters, and when?",
        "chose": "Geneva from tier 2 with a light one, and a crewed four-rotor lifter in tier 3; the UN its Tandem-Rotor late in tier 3; the Front none in the 1950s",
        "instead_of": ["All three from the same tier", "The UN only in tier 4"],
        "why": "Markus: Geneva has the light, strong materials before the others can dream of it. The UN's stays in tier 3 because its third mission needs it. The Front's gap fits its other gaps.",
    },
    {
        "date": "2026-12-28", "job": "B24", "question": "Do more halls let a factory build several things at once?",
        "chose": "No, they make it faster; a second factory builds beside it",
        "instead_of": ["One more vehicle at a time per hall"],
        "why": "Markus, 27 Dec 2026: buildings can only build one at a time.",
    },
    {
        "date": "2026-12-28", "job": "EC07", "question": "Does \"no limit on units\" include the heroes?",
        "chose": "No, each side still has one hero at a time",
        "instead_of": ["Any number of heroes"],
        "why": "Markus picked \"One of each at a time\" on a card on 27 Dec 2026, and his message is about the size of armies.",
    },
    {
        "date": "2026-12-28", "job": "P10", "question": "What if thousands of units are too much for a computer?",
        "chose": "Lower the graphics level first, then slow the match evenly; never a limit on units",
        "instead_of": ["A hidden limit"],
        "why": "Markus, 28 Dec 2026: a limit takes away the realistic game.",
    },
    {
        "date": "2026-12-28", "job": "AI33", "question": "How do easy computer players stay easy without a largest army?",
        "chose": "They add to it more slowly: easy half a unit a minute, normal one and a half",
        "instead_of": ["No difference between the levels"],
        "why": "They still grow for the whole match, so a long one gets hard in the end.",
    },
    {
        "date": "2026-12-27", "job": "UI34", "question": "Which remaining AAA menu-review items go in alongside PR #421's UI28-UI33, M27 and F21?",
        "chose": "Add UI34-UI37 (shared kit control fixes & multi-resource cameos, Skirmish Setup tech tier & persistence, DS21 failure recovery & load-race protection, and `?debug=ui` gallery sync), expand UI13/UI14/UI17/UI29/QA09/QA10, and prioritise UI28, UI29 and UI34 in FIRST",
        "instead_of": ["Re-open or duplicate PR #423's UI28-UI32 rows", "Leave disabled-tooltip, dropdown-scrollbar, tech-tier and `?debug=ui` gaps unqueued"],
        "why": "PR #421 and PR #426 already landed UI28-UI33, M27, F21 and the Ships tab on master; adding only the missing rows keeps zero duplication while closing every remaining gap from the menu review.",
    },
    {
        "date": "2026-12-27", "job": "VO05", "question": "Which voice engine split does the offline voice pipeline use?",
        "chose": "Hybrid: Google Gemini 3.8 TTS (gemini-3.8-flash-tts, fallback gemini-3.8-flash-lite-tts on 429) for radio broadcasts, HQ announcer, and featured commanders, plus local Kokoro-82M ONNX for bulk soldiers, tank crews, engineers, and townspeople",
        "instead_of": ["Gemini 3.8 TTS for every line", "Local Kokoro-82M for every line"],
        "why": "Markus chose Hybrid on 27 Dec 2026 after auditioning both engines: Gemini delivers expressive multi-speaker 1950s radio shows within Free Tier quota, while Kokoro-82M provides unlimited, $0, Apache-2.0 bulk unit and civilian lines.",
    },
    {
        "job": "AI18",
        "question": "How does a computer player find you?",
        "chose": "It knows the starting places of the map, as every player does, and sends one unit to look",
        "instead_of": ["It always knows where you are", "It searches the whole map square by square"],
        "why": "It plays by the same fog as you, and still attacks within about five minutes.",
        "date": "2026-12-27",
    },
    {
        "date": "2026-12-27", "job": "AI18", "question": "Which of the review's findings come first in the queue?",
        "chose": "What makes a match playable (an opponent that fights, cancelling and training units), then what looks wrong most often, then speed and size",
        "instead_of": ["In the order they were found", "Speed and size first"],
        "why": "Markus asked for the changes to be a priority, not for an order. An opponent that stands still spoils a match more than any picture. The list is FIRST in queue_data.py.",
    },
    {
        "date": "2026-12-27", "job": "C22", "question": "Can shots miss?",
        "chose": "Yes: by distance and movement, with the same fight length as before",
        "instead_of": ["Shots always hit", "Only shells can miss, as now"],
        "why": "Markus wants the game to lean on realism. Even odds and the same length keep a fight fair.",
    },
    {
        "date": "2026-12-27", "job": "M40", "question": "How do shadows change with the time of day?",
        "chose": "They fade out at dusk and come back at dawn, in the same direction",
        "instead_of": ["Leave them as they are", "Turn and stretch them with the sun"],
        "why": "The pictures are lit from one side, so shadows that turn would not match the light on the walls, and every picture would have to be drawn again.",
    },
    {
        "date": "2026-12-27", "job": "M28", "question": "How do players see units that are hidden behind a building or tree?",
        "chose": "A faint shape in the owner's colour over the hidden part",
        "instead_of": ["Hide them completely", "Make the building or tree see-through"],
        "why": "Units stay easy to find and command, and the buildings keep their look. Tried in a running match before it was queued.",
    },
    {
        "date": "2026-12-27", "job": "M28", "question": "How often are units, buildings and trees put in order?",
        "chose": "Every second step of the game, about 7 times a second",
        "instead_of": ["Every step", "Every frame"],
        "why": "A unit moves about 7 px in that time, so nobody sees it, and a new order makes the graphics card's list new each time.",
    },
    {
        "date": "2026-12-27", "job": "U27", "question": "What happens to steel income now that mining trucks have to turn?",
        "chose": "Trucks drive a little faster (speed 25 instead of 22), so income stays as it was",
        "instead_of": ["Keep the speed and accept about 9% less steel", "Bigger loads for each truck"],
        "why": "The prices were set with the old income. Five trucks on three maps now bring in about as much as before.",
    },
    {
        "date": "2026-12-27", "job": "U27", "question": "How fast do vehicles turn and speed up?",
        "chose": "The numbers the design system already gives per class (gameplay-feel.md, section 3)",
        "instead_of": ["Keep turning at once", "New numbers"],
        "why": "They were agreed with the design system but never built.",
    },
    {
        "date": "2026-12-27", "job": "C15", "question": "Are turrets drawn as pictures of their own?",
        "chose": "Yes, 16 for the hull and 16 for the turret",
        "instead_of": ["Every pair of hull and turret in one picture (256)", "The whole vehicle turns towards the target"],
        "why": "It is the same answer as for ground marks: parts that change separately are drawn separately. It needs an eighth of the pictures.",
    },
    {
        "date": "2026-12-27", "job": "P09", "question": "Which picture format do matches load?",
        "chose": "WebP, without loss where a difference shows; packed graphics card formats only for what passes a test",
        "instead_of": ["Stay with PNG", "Packed formats for everything"],
        "why": "WebP cuts the download by more than half at quality 90, but packed formats can make fine 2D drawing noisy.",
    },
    {
        "date": "2026-12-27", "job": "FW04", "question": "Which enemies does the radar map show?",
        "chose": "Only those that one of the player's units or buildings can see right now: 4 tiles for units, 6 for buildings, and always as far as they shoot",
        "instead_of": ["Every enemy on the map", "Everything near the radar building"],
        "why": "Q41 hides what is out of sight, so the radar must not give it away. The words \"an enemy was spotted\" (Markus, 27 Dec 2026) only make sense that way.",
    },
    {
        "date": "2026-12-27", "job": "FW04", "question": "When does the radar say that an enemy was spotted?",
        "chose": "When one comes into view: a red ring closes in on the place for 4 seconds, with a label on the map and the radar sound. A group is one ping, and the same enemy counts again after 10 seconds out of sight. Without a working radar there is none",
        "instead_of": ["A ping for every enemy", "A message in the middle of the screen"],
        "why": "Markus asked for a little indicator, and a ping per tank would never stop.",
    },
    {
        "date": "2026-12-27", "job": "B08", "question": "What is in the minimap's place while the player has no working radar?",
        "chose": "Nothing: the map and its frame go away, and clicks there reach the battlefield",
        "instead_of": ["A black square, as the interface design said"],
        "why": "Markus, 27 Dec 2026: radar is only visible when the building exists.",
    },
    {
        "date": "2026-12-27", "job": "AU06", "question": "How is the soundtrack made, with the original Command & Conquer's as the inspiration?",
        "chose": "Eleven new songs written as notes in the code and played by a band of made-up instruments: industrial beats, funk and rock bass, distorted guitar, brass and choir",
        "instead_of": ["An AI music service", "Free recordings from the internet"],
        "why": "Follows Q37 (procedural and adaptive). It costs nothing, needs no account or licence, adds nothing to download, and the instruments can join in as a battle heats up.",
    },
    {
        "date": "2026-12-27", "job": "AU03", "question": "Where do the sound effects come from?",
        "chose": "Made by the game itself from recipes, in several versions each, while the menu shows",
        "instead_of": ["Recorded sound libraries"],
        "why": "No files, no licences to track in a public repo, and a new weapon gets a sound by changing a few numbers.",
    },
    {
        "date": "2026-12-27", "job": "AU06", "question": "When does the music change?",
        "chose": "Up within a bar once shots fall on screen or at the player's own units, up again in a great battle, and back down after 8 to 10 quiet seconds, at the end of a phrase",
        "instead_of": ["A playlist that ignores the match"],
        "why": "The design system asks for it (DS18). A duel far away between others changes nothing.",
    },
    {
        "date": "2026-12-27", "job": "M12", "question": "Who makes the many trees, bushes and ground details?",
        "chose": "Code grows them as 3D models from random seeds, in the thread where Markus asked. Rocks, ruins, burnt and felled trees stay in RA02",
        "instead_of": ["Queue all of it for drawing by hand"],
        "why": "A seed gives as many different trees as wanted, all in the same light, and raising a number makes more.",
    },
    {
        "date": "2026-12-27", "job": "M12", "question": "Are tiles and trees mirrored or turned to get more versions?",
        "chose": "No. Each version is drawn on its own, and trees differ a little in size, place and tint",
        "instead_of": ["Mirror and turn them"],
        "why": "The sun always comes from the same side, so a mirrored tree would throw its shadow the wrong way.",
    },
    {
        "date": "2026-12-27", "job": "M12", "question": "How busy is open ground?",
        "chose": "About one tile in four has something small on it, more in meadows and beside forests, and nothing beside roads and water",
        "instead_of": ["Something on every tile"],
        "why": "Markus's notes ask for quiet ground on most tiles, so that units stand out.",
    },
    {
        "date": "2026-12-27", "job": "RA11", "question": "When is the Western Australia set for bonus missions made?",
        "chose": "After the first campaign can be played",
        "instead_of": ["Now, beside the first campaign"],
        "why": "Markus asked for the first campaign to be playable before the second is started, and bonus missions come later still.",
    },
    {
        "date": "2026-12-27", "job": "P06", "question": "New renders for the five graphics levels, or downscaled copies?",
        "chose": "Downscaled copies, made automatically from today's full-size pictures, which stay the top level",
        "instead_of": ["Five separate renders of every unit and building"],
        "why": "Markus named both. Copies need no drawing work, can't differ from the original, and new art gets all five sizes by itself.",
    },
    {
        "date": "2026-12-27", "job": "P07", "question": "How does the game judge a computer, when browsers hide much of its specs?",
        "chose": "A first guess from the specs the browser gives, corrected by a one to two second drawing test",
        "instead_of": ["Specs only", "Drawing test only"],
        "why": "Browsers don't tell the graphics memory and may hide the card's name, so specs alone would often pick wrong.",
    },
    {
        "date": "2026-12-26", "job": "LM01", "question": "How is the ground of a very large map laid out?",
        "chose": "One wedge mirrored round the centre for every player, with a paved road from each start, a ring road and clear lanes to every crystal field",
        "instead_of": ["Wave function collapse in blocks", "Different ground for each player"],
        "why": "Every player gets the same chances, the largest vehicle can reach everything, and a 512x512 map takes about a second. Wave function collapse can promise none of these.",
    },
    {
        "date": "2026-12-26", "job": "LM01", "question": "How far apart do players start?",
        "chose": "As before, on a circle at 35% of the map: 134 to 188 tiles between neighbours, or 3 to 4.5 minutes for a main tank",
        "instead_of": ["Closer together, with empty land behind"],
        "why": "The first crystal field is 6 tiles away and the next two 26, so nobody drives for minutes to earn anything, and big maps still feel big.",
    },
    {
        "date": "2026-12-26", "job": "LM02", "question": "What happens when a cliff or water walls off the area being added?",
        "chose": "The game opens the shortest pass three tiles wide: a bridge over water, cleared ground through cliffs and trees, ramps between heights",
        "instead_of": ["Refuse the area", "Leave it to each mission"],
        "why": "Maps are generated from a seed, so nobody checks every edge by hand. It never cuts through a building.",
    },
    {
        "date": "2026-12-26", "job": "U03", "question": "How is a vehicle's width measured when it turns?",
        "chose": "As a square: a builder of 4 x 2.5 tiles needs 3 free tiles in every direction",
        "instead_of": ["Its real outline, turning with it"],
        "why": "The outline would let a long vehicle into a lane it can't turn round in, and a square keeps route planning fast on 1024x1024 maps.",
    },
    {
        "date": "2026-12-26", "job": "DS08", "question": "What text colour goes on accent buttons?",
        "chose": "color-void",
        "instead_of": ["color-ink-inverse from DS03", "White"],
        "why": "color-ink-inverse on the Slipstream red is 4.45:1, just under the 4.5:1 that DS22 asks for. color-void passes on all three skins.",
    },
    {
        "date": "2026-12-26", "job": "DS09", "question": "How wide is the sidebar?",
        "chose": "240 px, or 268 px on windows 1600 px and wider, with three build columns",
        "instead_of": ["Two wide columns", "One fixed width"],
        "why": "Eleven vehicles fit without scrolling at 1280 x 720, and the battlefield keeps over 80% of the width.",
    },
    {
        "date": "2026-12-26", "job": "DS10", "question": "How does a build tile show progress?",
        "chose": "Colour rises from the bottom like a gauge, with the percentage",
        "instead_of": ["A clock-style sweep", "A thin bar"],
        "why": "It reads at 69 x 52 px, suits the dial-and-gauge look and is the game's own.",
    },
    {
        "date": "2026-12-26", "job": "DS12", "question": "Are range circles round or flattened like selection rings?",
        "chose": "Round",
        "instead_of": ["Flattened to 62%"],
        "why": "Tiles are square on screen, so only a round circle shows where a weapon really reaches.",
    },
    {
        "date": "2026-12-26", "job": "DS14", "question": "Does a tall building cover the tiles behind it?",
        "chose": "Only its ground plate marks taken tiles; height goes up into head room",
        "instead_of": ["Keep every building inside its footprint"],
        "why": "Outlines stay different between factions, and players still see exactly which tiles are taken.",
    },
    {
        "date": "2026-12-26", "job": "DS15", "question": "How do two ground materials blend?",
        "chose": "By tile corners: 16 pictures for each pair",
        "instead_of": ["By whole tiles: 47 pictures for each pair"],
        "why": "A third of the art for each of the three biomes, with no visible seams.",
    },
    {
        "date": "2026-12-26", "job": "DS24", "question": "How are the DS04 fonts shipped, given they are over its 120 KB aim?",
        "chose": "Seven full files from the game itself, 140 KB in all",
        "instead_of": ["Trim them further", "Load them from a font service"],
        "why": "The IBM Plex licence reserves its name, so a trimmed copy would have to be renamed. A font service would send players' addresses elsewhere.",
    },
    {
        "date": "2026-12-26", "job": "DS26", "question": "How do the docs pages show live previews?",
        "chose": "The page draws the gallery section itself",
        "instead_of": ["Embed the gallery in a frame", "Screenshots"],
        "why": "The nginx settings forbid frames, and that is a security setting. Screenshots go out of date.",
    },
    {
        "date": "2026-12-26", "job": "F16", "question": "Should originality restrictions block classic C&C-style units and aesthetics?",
        "chose": "Remove all originality restrictions and rebuild all 48 unit models with the Three.js WebGL HD PBR pipeline",
        "instead_of": ["Keep originality bans and flat 2D low-poly canvas units"],
        "why": "Explicit directive from Markus on 26 Dec 2026: he prefers the feel of the older HD PBR units and asked to remove originality requirements that get in the way.",
    },
    {
        "date": "2026-12-26", "job": "EC01", "question": "How do classic Tiberium and the eight resources fit together?",
        "chose": "Tiberium is the crystal resource, one of the eight; costs are recipes, not credits",
        "instead_of": ["Tiberium and credits only", "Tiberium as a ninth resource"],
        "why": "Markus asked for the original C&C roster and, the same day, for more resources than three, unlocked with the tech tiers (Q59).",
    },
    {
        "date": "2026-12-26", "job": "LM01", "question": "How large are maps for more than two players?",
        "chose": "384x384 tiles for 3 to 4 players, 512x512 for 5 to 8",
        "instead_of": ["256x256 for everyone"],
        "why": "Markus had set 256x256 for one area (Q61, since 27 Dec 2026 only the first campaign mission, at 128x128). More players need more room, and Q19 asks for one size per player count.",
    },
    {
        "date": "2026-12-26", "job": "GA-B08", "question": "Does the repair bay grow with the HQ and factory?",
        "chose": "Yes, to 5x5", "instead_of": ["Keep it at 3x3"],
        "why": "Markus set the HQ, factory and refinery (Q56). A builder about 4 tiles long can't be repaired on a 3x3 pad.",
    },
    {
        "date": "2026-12-26", "job": "CM01", "question": "How much of the stockpile carries over?",
        "chose": "25% of each resource, up to a cap, both in rules.json", "instead_of": ["50%", "A fixed amount"],
        "why": "Markus chose a capped share (Q58) without a number. A quarter rewards saving without deciding the next mission.",
    },
    {
        "date": "2026-12-26", "job": "HM04", "question": "What does the metal truck carry?",
        "chose": "Solid ore from mobile mines (steel, copper, concrete) plus onshore diesel and helium from unpacked oil rigs; offshore oil and helium use the amphibious Hover-Tanker Barge",
        "instead_of": ["Only steel and copper, with separate trucks for every resource", "Mobile mines digging diesel seeps"],
        "why": "Markus kept one land hauler for solid seams and onshore oil rigs while adding a dedicated Oil Rig and amphibious Tanker Barge for offshore marine seeps (Q68).",
    },
    {
        "date": "2026-12-26", "job": "EC13", "question": "What can the mobile mine do?",
        "chose": "It is 2x, runs off-grid (0 base power), digs solid strip-mine seams only (steel, copper, concrete), several can share one organic pit (one per patch of seam), and it stays once unpacked (Q63)",
        "instead_of": ["Packs back up to move to another seam", "Digs diesel seeps too"],
        "why": "Markus chose on decision cards that mines and oil rigs stay where they unpack, and separated liquid oil extraction onto dedicated onshore/offshore Oil Rigs (Q68) on 26 Dec 2026.",
    },
    {
        "date": "2026-12-26", "job": "SZ02", "question": "Which units are rendered again at higher resolution?",
        "chose": "Every unit of each faction",
        "instead_of": ["Only the builder and harvesters"],
        "why": "Sharp big vehicles beside soft tanks would look like two different games.",
    },
    {
        "date": "2026-12-26", "job": "C02", "question": "How do the original armour classes and warheads fit the approved DS20 damage table?",
        "chose": "Armour is none, wood, light, heavy, concrete and aircraft. Six warheads hold the DS20 values, and a weapon can replace single ones where DS20 lists it apart",
        "instead_of": ["The original five classes and one table per warhead only", "Keep the DS20 table per weapon without warheads"],
        "why": "Markus approved the DS20 numbers and later asked for the original classes. DS20's one building class is wood here; walls and defences are concrete. Aircraft stay apart because DS20 gives anti-air fire its own strength.",
    },
    {
        "date": "2026-12-26", "job": "B01", "question": "What opens each tech tier?",
        "chose": "Tier 2: refinery and vehicle factory. Tier 3: radar. Tier 4: tech centre and repair bay. Since Markus's answer Q74 (27 Dec 2026) these buildings only allow the research; B10 adds the research that opens the tier",
        "instead_of": ["Tier 4 with the tech centre alone", "Pay for a tier upgrade at the headquarters"],
        "why": "It follows the original game, where buildings open the next step. DS20 lets the tech centre open both tier 3 units and tier 4, so without the repair bay the last two tiers would arrive together.",
    },
    {
        "date": "2026-12-26", "job": "B01", "question": "When do diesel, copper, crystal and clean energy come in?",
        "chose": "All four at tier 2, with none in the starting stockpile. The crystal harvester moves from tier 1 (DS20) to tier 2 with them",
        "instead_of": ["Diesel and copper at tier 2, crystal and clean energy at tier 3"],
        "why": "Tier 2 vehicles and the radar already need all four, and Q59 says the vehicle that gathers a resource unlocks with it.",
    },
    {
        "date": "2026-12-26", "job": "F17", "question": "How should the queue adopt original Command & Conquer units, buildings and names while keeping merged work?",
        "chose": "Keep Faction A/B/C slot ids, all 144 merged rows and NW01-NW14 intact, and add the missing classic C&C units, buildings and mechanics rows. The faction names and mutants it brought in are out again: see the next F17 choice",
        "instead_of": ["Rename every GA-/GB-/GC- row id and discard merged progress", "Keep generic role-only names"],
        "why": "Explicit directive from Markus on 26 Dec 2026: build the real C&C (Tiberian Dawn) units and buildings across 3 factions on top of the existing merged progress.",
    },
    {
        "date": "2026-12-26", "job": "F17", "question": "What are the units called once GDI, Nod, The Forgotten and mutants are out?",
        "chose": "UNCC, NALF and GEC in front of the names; NCZM, ERF and GOS in 2050. GEC units follow the design sheet Markus approved (DS02) and the 16 models already built. The Shard Thrower and Hijacker become ordinary soldiers, and nobody heals in Tiberium",
        "instead_of": ["Only swap the faction name and keep the scrap-and-scavenger units", "Drop every unit that was a mutant"],
        "why": "Markus, 26 Dec 2026: \"No mutants\" and \"No gdi nod and forgotten\". Throwing charges and stealing vehicles need no mutant; the sniper hero (Q67) and Visceroids (Q66) were his to decide. Tiberium, Orca, Mammoth Tank and other C&C names were not part of it and stay.",
    },
    {
        "date": "2026-12-26", "job": "EX05", "question": "How should original Command & Conquer units (especially the Orca) appear in the 2050 edition?",
        "chose": "Evolve every original Tiberian Dawn unit into the 2050 expansion roster (U01-U26 + N01-N04, incl. Missile Gunboat Mk.III) with a dedicated 3-airframe Orca Air Wing (Orca Mk.IV Gunship, Orca Strike Bomber, Orca Carryall) and queue EX01-EX08",
        "instead_of": ["Keep the 2050 docs generic without C&C names or Orca", "Put 2050 units ahead of base-game Engine/Map work"],
        "why": "Markus asked on 26 Dec 2026 to add all original C&C units — especially the Orca — to the 2050 edition; putting EX01-EX08 in the final PRIORITY tier keeps base-game milestones unblocked.",
    },
    {
        "date": "2026-12-26", "job": "EM01", "question": "Does the game use an emotion package?",
        "chose": "No: our own rules in whole numbers, built on Gamygdala's idea of goals and events",
        "instead_of": ["Gamygdala", "Yuka"],
        "why": "Gamygdala fades feelings by the computer's clock, so players' games would drift apart in lockstep, and it loops over every unit for each event. Yuka has no emotions.",
    },
    {
        "date": "2026-12-26", "job": "EM04", "question": "Which units feel, and how long can panic last?",
        "chose": "Everyone with a crew, harvesters and builders included. Panic lasts 8 seconds at most, then 20 seconds without another. Commandos and heroes never panic",
        "instead_of": ["Only infantry", "Panic until safe"],
        "why": "Markus asked for full emotions, and that only panic breaks an order, for a few seconds.",
    },
    {
        "date": "2026-12-26", "job": "EM05", "question": "Can units with no loyalty desert or change sides?",
        "chose": "No. Low loyalty only makes them panic sooner",
        "instead_of": ["They leave the battle", "They join the enemy"],
        "why": "Markus answered that units disobey only when they panic (Q64).",
    },
    {
        "date": "2026-12-26", "job": "C03", "question": "What does a unit shoot first when several enemies are in range?",
        "chose": "Whatever can shoot back at it, then other units, then buildings. Between equals, the one its weapon hurts most for the distance. It stays on a target until that is gone, unless something more dangerous comes up. Walls only on orders",
        "instead_of": ["Always the nearest", "Always the weakest"],
        "why": "Tanks no longer waste shots on a power plant while a turret fires at them, and rockets go for tanks and rifles for infantry, as the damage values intend.",
    },
    {
        "date": "2026-12-26", "job": "C03", "question": "Where is the range to a building measured to?",
        "chose": "Its nearest edge",
        "instead_of": ["Its centre"],
        "why": "The HQ and factory grow to 5x5 tiles, so a rifle with a range of 3 tiles could not hit them from a corner.",
    },
    {
        "date": "2026-12-26", "job": "C05", "question": "Who does an explosion hurt?",
        "chose": "Everyone in reach, the shooter's own side included, but never the shooter itself",
        "instead_of": ["Only enemies", "Own side at reduced damage"],
        "why": "The original Command & Conquer works this way, so where you aim artillery and bombs matters. `friendlyFire` in rules.json turns it off for the whole game.",
    },
    {
        "date": "2026-12-26", "job": "C05", "question": "How does an explosion's damage fall off, and what is spared?",
        "chose": "In a straight line from full damage at the centre to the weapon's `edgeDamage` at the edge. Crystals, herds and other resources are spared, and ground explosions spare aircraft",
        "instead_of": ["Halving with distance", "Explosions destroy crystals"],
        "why": "weapons.json already gives each weapon a radius and a share at the edge, and fighting near a field should not cost anyone their income.",
    },
    {
        "date": "2026-12-26", "job": "M14", "question": "What does a road look like where it crosses a beach or runs beside water?",
        "chose": "The road stays whole and the ground beside it steps up to meet it. Within three tiles of water it narrows to earth, because water always keeps its place",
        "instead_of": ["Let the beach cover the road, as the blending did before", "Draw new road-on-sand tiles"],
        "why": "Units drive faster on roads, so a player has to see them. The approved art only blends road with earth.",
    },
    {
        "date": "2026-12-26", "job": "EC18", "question": "Where does cargo go before a refinery stands?",
        "chose": "To the headquarters, and to the refinery as soon as there is one",
        "instead_of": ["Nowhere until a refinery stands"],
        "why": "Matches can't build a refinery yet, and a first load should always count for something.",
    },
    {
        "date": "2026-12-26", "job": "EC18", "question": "How does the player tell a vehicle to unpack?",
        "chose": "Key U, or the Unpack button in the resource bar",
        "instead_of": ["A double click on the vehicle"],
        "why": "One order for the builder, the headquarters and the mobile mine, and U clashes with no other key.",
    },
    {
        "date": "2026-12-26", "job": "EC18", "question": "What if a mine isn't exactly on a seam tile?",
        "chose": "It unpacks on the nearest free seam tile within one tile of its middle",
        "instead_of": ["Refuse the order"],
        "why": "The mine is 2.7 x 1.7 tiles and a seam tile is 1, so a player can't be expected to aim that well.",
    },
    {
        "date": "2026-12-26", "job": "EC18", "question": "What does a truck or harvester do when the player sends it somewhere?",
        "chose": "It drives there first, then goes back to work",
        "instead_of": ["It stays there until told to work again", "It ignores the player"],
        "why": "The player's order always counts, and no vehicle is left idle by mistake.",
    },
    {
        "date": "2026-12-26", "job": "EC18", "question": "Do unarmed units guard the place where they were made?",
        "chose": "No, only units with a weapon do",
        "instead_of": ["All units, as before"],
        "why": "Guarding pulls a unit back when it goes too far, so trucks and harvesters never reached their work.",
    },
    {
        "date": "2026-12-26", "job": "EC20", "question": "What happens to what a spent mine still has in its store?",
        "chose": "Trucks fetch it, then look for another mine",
        "instead_of": ["It is lost"],
        "why": "The seam was dug and paid for with a mine.",
    },
    {
        "date": "2026-12-27", "job": "NV01", "question": "Which ships does each side get?",
        "chose": "Four each: gunboat, landing craft, frigate and cruiser",
        "instead_of": ["Two each: a gunboat and a landing craft", "A different set of ships per side"],
        "why": "It covers the four jobs a navy has (raid, carry, protect, shell the shore) and matches the four ships planned for 2050. Each side still gets its own designs.",
    },
    {
        "date": "2026-12-27", "job": "NV01", "question": "When can you build ships?",
        "chose": "Overruled by Markus on 27 Dec 2026 (Q75): naval yard, gunboat and landing craft are tier 1. Still standing: pier at tier 2, frigate at tier 3, cruiser at tier 4",
        "instead_of": ["Everything at tier 3"],
        "why": "Island maps need a way across early on, and the strongest ship should come last.",
    },
    {
        "date": "2026-12-27", "job": "NV06", "question": "What is the pier for?",
        "chose": "Fast loading of units onto ships, and a drop-off for tanker barges",
        "instead_of": ["Only decoration beside the naval yard", "A second place to build ships"],
        "why": "It gives players a reason to build one, and the naval yard stays the place for ships.",
    },
    {
        "date": "2026-12-27", "job": "NV05", "question": "Can an army land without a pier?",
        "chose": "Yes, on any beach, but slower",
        "instead_of": ["Only at a pier"],
        "why": "Otherwise you could never land on an enemy's coast.",
    },
    {
        "date": "2026-12-27", "job": "NV08", "question": "Does every map get a sea?",
        "chose": "No, players choose Land, Coast or Islands when they set up a match",
        "instead_of": ["Every map has a sea"],
        "why": "Land maps stay as they are, and nobody pays for ships that have nowhere to sail.",
    },
    {
        "date": "2026-12-27", "job": "NV02", "question": "Can ships pass under bridges?",
        "chose": "No, bridges stop ships, and no map puts a bridge across its sea",
        "instead_of": ["Small ships can"],
        "why": "The map code already treats bridges as blocked for ships, and it is easy for players to read.",
    },
    {
        "date": "2026-12-26", "job": "U06", "question": "What happens when a unit's way is blocked by another unit?",
        "chose": "It slides past, keeping right. A standing friend steps aside, an enemy or an unpacked mine does not. If that fails it waits and after a moment looks for a way round. When two friends meet where neither can pass, the one with the later order backs off",
        "instead_of": ["Units drive through each other when stuck", "Units push enemies away too"],
        "why": "Nobody ever stands on anybody, lines of enemies really block a way, and in the tests every group still arrives.",
    },
    {
        "date": "2026-12-26", "job": "U06", "question": "How much room does a unit take?",
        "chose": "A circle: vehicles their width in tiles less 2 pixels a side, infantry 18 pixels across. Aircraft only keep clear of other aircraft",
        "instead_of": ["A rectangle that turns with the vehicle"],
        "why": "A circle can turn on the spot without hitting its neighbours, and tanks can park one to a tile. SZ05 sets the size of the big vehicles.",
    },
    {
        "date": "2026-12-26", "job": "SZ05", "question": "How do the big vehicles take their room?",
        "chose": "Each has a length and width in tiles in units.json. Its width, rounded up, is the gap it needs: the builder takes 3 tiles, the mine, the metal truck and the crystal harvester 2. Other units keep off a circle as wide as that gap, so the nose of a long vehicle can still reach over a neighbour",
        "instead_of": ["A circle as long as the vehicle", "A long shape that turns with the vehicle"],
        "why": "Two metal trucks have to pass each other on a 4 tile pit ramp, and vehicles must be able to turn on the spot without getting stuck.",
    },
    {
        "date": "2026-12-26", "job": "SZ05", "question": "What if units stand where the headquarters unpacks?",
        "chose": "Units of its own side drive off first and the builder waits up to 8 seconds. An enemy on the site stops it, and the player is told why",
        "instead_of": ["Refuse until the player has moved them", "Unpack on top of them"],
        "why": "The truck and the mine start right beside the builder, so refusing would spoil the first move of every match.",
    },
    {
        "date": "2026-12-26", "job": "FU01", "question": "What uses fuel, and how much is in a tank?",
        "chose": "Every ground vehicle has one tank for driving and shooting. A main tank drives 200 tiles or fires 80 shots on it; people need none and aircraft keep rearming on their pads",
        "instead_of": ["Separate fuel and ammunition"],
        "why": "One bar is easy to read, and it covers both halves of the request.",
    },
    {
        "date": "2026-12-26", "job": "FU01", "question": "What do vehicles run on?",
        "chose": "Diesel for the UN Command and the Liberation Front, clean energy for Geneva",
        "instead_of": ["Diesel for everyone"],
        "why": "Geneva has no use for oil in its story.",
    },
    {
        "date": "2026-12-26", "job": "FU01", "question": "What happens at a base with no diesel or clean energy?",
        "chose": "It still refuels, for free, at a quarter of the speed",
        "instead_of": ["No fuel at all"],
        "why": "Every side starts with none, so otherwise a match could get stuck for good.",
    },
    {
        "date": "2026-12-26", "job": "FU01", "question": "Do vehicles look after their own fuel?",
        "chose": "Idle ones below a quarter go to the base and come back, working trucks keep enough for the way home, and vehicles on your orders only warn you",
        "instead_of": ["The player sends every vehicle", "Vehicles break off their orders to refuel"],
        "why": "It saves clicks and never takes a unit away from an order.",
    },
    {
        "date": "2026-12-26", "job": "FU01", "question": "What does an air drop need?",
        "chose": "A headquarters (every 3 minutes) or an airfield (every 90 seconds), and 5 steel",
        "instead_of": ["Only with an airfield"],
        "why": "A side with stranded vehicles can always get help, and an airfield is still worth building.",
    },
    {
        "date": "2026-12-26", "job": "EC21", "question": "How far does power reach?",
        "chose": "8 tiles from a power plant or substation and 12 from an advanced power plant, measured to the edge of a building",
        "instead_of": ["5 tiles", "15 tiles"],
        "why": "The first plant covers a starting base with its 5x5 headquarters and factory, and a second base needs its own power or a line.",
    },
    {
        "date": "2026-12-26", "job": "EC21", "question": "How far does one power line go?",
        "chose": "60 tiles from substation to substation, a pylon about every 6 tiles, and gaps of up to 14 tiles over water, cliffs and woods",
        "instead_of": ["Any length", "Only over open ground"],
        "why": "It reaches a second crystal field, and rivers can be crossed, but lakes need a way round.",
    },
    {
        "date": "2026-12-26", "job": "EC21", "question": "What happens when a pylon is shot?",
        "chose": "The line stops carrying at once. Laying the same line again costs only the missing pylons",
        "instead_of": ["Pylons can't be hit", "The whole line falls"],
        "why": "Raiding a line is worth it, and mending it is cheap and quick.",
    },
    {
        "date": "2026-12-26", "job": "EC21", "question": "When does the substation come in?",
        "chose": "Tier 2, for 3 concrete, 3 steel and 2 copper",
        "instead_of": ["Tier 1"],
        "why": "Copper only comes into play in tier 2 (Q59), and the first base doesn't need one.",
    },
    {
        "date": "2026-12-26", "job": "EC21", "question": "Does a dark refinery still take cargo?",
        "chose": "Yes for now, and the headquarters needs no power at all",
        "instead_of": ["Trucks wait until the power is back"],
        "why": "A player who loses the last power plant could otherwise never earn the steel for a new one.",
    },
    {
        "date": "2026-12-26", "job": "EC22", "question": "What is one base?",
        "chose": "A headquarters or refinery with everything within 20 tiles; two that are nearer than that share one stock",
        "instead_of": ["Every building has a stock", "The player draws the borders"],
        "why": "It needs no managing, and a base is where trucks can unload.",
    },
    {
        "date": "2026-12-26", "job": "EC22", "question": "Who pays for a building or a line?",
        "chose": "The headquarters of the base in view, or the oldest one; a line is paid by the base where the player starts it",
        "instead_of": ["The nearest base to where it is put"],
        "why": "The player sees that stock on the bar while ordering.",
    },
    {
        "date": "2026-12-26", "job": "EC22", "question": "Is energy kept per base too?",
        "chose": "No. Clean and dirty energy stay one pool for all bases",
        "instead_of": ["Every base makes its own energy"],
        "why": "Markus's list of what lines carry has no energy, so a new base could never build anything.",
    },
    {
        "date": "2026-12-26", "job": "EC22", "question": "What happens to the goods of a lost base?",
        "chose": "They are gone when it is destroyed. The last base's goods are kept for the next one, and a packed-up base hands its goods on",
        "instead_of": ["They move to another base"],
        "why": "Raids matter, but nobody is locked out of the match.",
    },
    {
        "date": "2026-12-26", "job": "EC22", "question": "How does a train refuel vehicles?",
        "chose": "It carries 8 units of fuel besides its goods, filled at its stations. It refuels within 3 tiles of the track, stops for an empty vehicle, and goes out for one when it has no goods to carry",
        "instead_of": ["Fuel takes the place of goods", "Trains refuel only at stations"],
        "why": "Markus named trains among the resupply vehicles, and an empty vehicle can't come to a station.",
    },
    {
        "date": "2026-12-26", "job": "EC22", "question": "Which base pays for an air drop?",
        "chose": "The oldest base that can pay all of it",
        "instead_of": ["All bases together"],
        "why": "A base spends only its own stock, and the player calls the drop without choosing a base.",
    },
    {
        "date": "2026-12-26", "job": "EC22", "question": "What does a train cost?",
        "chose": "It comes with the track. A destroyed one loses its cargo, and a new one comes after 30 seconds for free",
        "instead_of": ["Trains are built in the factory"],
        "why": "The track is the investment, and an enemy still gains time and goods.",
    },
    {
        "date": "2026-12-26", "job": "EC22", "question": "Can tracks and pipes be crossed?",
        "chose": "Vehicles drive over them, nothing can be built on them, and they go round buildings",
        "instead_of": ["They block the way like a wall"],
        "why": "A long line would cut the map in two.",
    },
    {
        "date": "2026-12-26", "job": "EC22", "question": "What do the transport upgrades do?",
        "chose": "Faster: 1.5 times. Longer: 1.5 times. UN Command: trains take 3 times the damage and lines are a third longer. Liberation Front: power lines and pipelines can't be seen or hit. Geneva: substations join within 40 tiles",
        "instead_of": ["Smaller steps of 10 to 20 percent"],
        "why": "Few steps that can be felt; the numbers are in rules.json.",
    },
    {
        "date": "2026-12-27", "job": "F18", "question": "Which units belong to the 1950s, and which to 2050?",
        "chose": "All 48 drawings that exist are the 2050 set. The 1950s base game gets a new drawing for each of those roles, and the units nobody has drawn yet become 1950s designs",
        "instead_of": ["Keep Geneva's drawings in both eras", "Rename the drawings and keep them in the 1950s"],
        "why": "Markus, 27 Dec 2026: the units suit 2050, not the 1950s; keep them for part two. Until a 1950s drawing exists, matches show today's.",
    },
    {
        "date": "2026-12-27", "job": "GT09", "question": "What is the crystal called?",
        "chose": "Cherenkovite, or Blueglass in everyday speech, as in the story. It replaces the name Tiberium everywhere, and the crystal turns blue",
        "instead_of": ["Blueglass only", "Keep green fields"],
        "why": "Markus asked for the storyline's name, and there it is named after its blue glow. Fields that regrow and rich fields stay two different blues, so Q08 still holds.",
    },
    {
        "date": "2026-12-27", "job": "F19", "question": "What do the three sides have in the 1950s?",
        "chose": "A list of its own per side, from its philosophy and from real equipment of 1947 to 1956: 21 units for the UNCC, 22 for the NALF, 19 for the GEC, and 20 to 23 buildings each. Each side lacks things on purpose: the UNCC has nothing hidden or fast, the NALF no heavy tank, heavy bomber, concrete wall or radar, the GEC no ordinary tanks or jets",
        "instead_of": ["A 1950s counterpart for each of the 16 roles", "One shared list with different looks"],
        "why": "Markus, 27 Dec 2026: don't make them match the existing ones; time, faction, philosophy and realism matter more. Counts, sizes and tiers are easy to change in roster_1950.py.",
    },
    {
        "date": "2026-12-27", "job": "AB12", "question": "What happens to the UN's siege guns from the story, now that its superweapon is the atom bomb?",
        "chose": "Keep both. The railway gun is a tier 4 building that shells half the map, and the story's ending stays (Markus picked this on a card)",
        "instead_of": ["Rewrite the ending with the atom bomb", "Guns instead of the atom bomb"],
        "why": "Giant railway guns are real for the time, and the final story panels need them.",
    },
    {
        "date": "2026-12-27", "job": "F19", "question": "May a side lack whole kinds of units the others have?",
        "chose": "Yes, big gaps on purpose (Markus picked this on a card)",
        "instead_of": ["Small gaps only", "Gaps you can fill by capturing"],
        "why": "It follows each side's philosophy, and every side still has an answer to tanks, aircraft, soldiers and buildings.",
    },
    {
        "date": "2026-12-27", "job": "GC-V11", "question": "How far may Geneva's inventions go beyond the real 1950s?",
        "chose": "Real laboratory machines made mobile, each with a real device of the time behind it (Markus picked this on a card)",
        "instead_of": ["Only the story's weapons", "Go wilder"],
        "why": "It keeps Geneva strange but believable.",
    },
    {
        "date": "2026-12-27", "job": "GB-V12", "question": "How do the Front's machines look?",
        "chose": "Both, by machine: tanks and guns are patched war surplus, cars and raiders are its own low, slate and chrome builds (Markus picked this on a card)",
        "instead_of": ["War surplus only", "Its own streamlined builds only"],
        "why": "It fits the story's wedge raiders and how such armies got their tanks.",
    },
    {
        "date": "2026-12-27", "job": "U17", "question": "Do the UN and the Front get a hero too?",
        "chose": "Yes, one human hero per side: Wall Commander, Raid Leader and Alpine Marksman, first called Arc Sniper (Markus picked this on a card)",
        "instead_of": ["Only Geneva has one", "No heroes in the 1950s"],
        "why": "Both speak in the story, and they fit the feelings of units.",
    },
    {
        "date": "2026-12-27", "job": "GA-V01", "question": "Which 1950s drawings come first?",
        "chose": "Tier 1 for all three sides, then tiers 2, 3 and 4 (Markus picked this on a card)",
        "instead_of": ["One side at a time", "The signature machines first"],
        "why": "Tier 1 is what you see in every match, whichever side you play.",
    },
    {
        "date": "2026-12-27", "job": "SB-V01", "question": "Does the Front still get chemical and flame soldiers?",
        "chose": "No. The UNCC Crystal Burner has the flamethrower, and crystal gas comes only from the Front's rocket",
        "instead_of": ["Keep both as extra Front infantry"],
        "why": "The Front fights for its own farmland, so spraying it with crystal dust goes against what it stands for.",
    },
    {
        "date": "2026-12-27", "job": "EC16", "question": "How do the offshore rig and tanker cross land and water in the 1950s?",
        "chose": "As big amphibious barges on wheels or tracks, like the US Army's 60 ton lighter of 1952. The rules stay as Markus chose them (Q68)",
        "instead_of": ["Hover skirts"],
        "why": "The first hovercraft sailed in 1959, after this war, and Markus asked for realism.",
    },
    {
        "date": "2026-12-27", "job": "GA-U21", "question": "Do harvesters, rigs, ships and power lines differ per side?",
        "chose": "Their rules, ids and sizes are shared; the machine is different, for example a steam shovel, a drill and blast truck and a bucket-wheel digger as the mobile mine",
        "instead_of": ["One look for all", "Separate rules per side"],
        "why": "The economy runs in matches already and is balanced as one system.",
    },
    {
        "date": "2026-12-27", "job": "GC-V11", "question": "What doctrine and technology does Geneva (GEC) use in the 1950s base game?",
        "chose": "Grounded 1950s European chemical-energetics & Swiss/French precision armour (Panzer 58, AMX-13 oscillating autoloader, G-13 Hetzer, Oerlikon flak, optical rangefinders), burning diesel (+35% efficiency) at Tiers 1–2 with a Tier 3 synthetic catalytic fuel upgrade, plus deterministic volatile chemical cook-offs, misfires and blasts. Later the same morning Markus picked \"A mix of both\" on a card, which let coils and arcs back into tiers 3 and 4, and later that morning he took them out again: see the last entry on GC-V20",
        "instead_of": ["Tesla coil and arc lightning tanks in 1950", "Electric clean-energy fuel from Tier 1"],
        "why": "Markus, 27 Dec 2026 (/grill-me Q1–Q17): less electric zip, more chemical explosions, advanced efficiency and speed, precision rather than brute power, and zero crystal power at Tier 0/1.",
    },
    {
        "date": "2026-12-27", "job": "EC15", "question": "When do Cherenkovite harvesters and crystal combat costs unlock?",
        "chose": "All three factions' Cherenkovite harvesters unlock at Tier 2 (zero Tier 1 crystal power or harvesting); Tier 2 combat tanks/AA run on steel, diesel, copper and dirty energy; Tier 3–4 items spend plastics and helium",
        "instead_of": ["Tier 1 Cherenkovite harvesters", "Tier 2 tanks costing crystal and clean energy"],
        "why": "Markus, 27 Dec 2026 (/grill-me Q11 & Q15): aligns with Q59 and eliminates Tier 0/1 crystal power leaks.",
    },
    {
        "date": "2026-12-27", "job": "U14", "question": "How does the NALF Mirage Ambush Car conceal itself in the 1950s?",
        "chose": "Reversible sun-glare slats, sand-painted disruptive camouflage nets and exhaust oil-smoke baffles — concealed in ambush until it fires",
        "instead_of": ["Unfolding six-sided optical cloaking mirror plates"],
        "why": "Markus, 27 Dec 2026 (/grill-me Q16): keeps 1950s desert warfare grounded in real wartime camouflage tricks.",
    },
    {
        "date": "2026-12-27", "job": "GC-V11", "question": "Which 1950s Geneva do the lists follow: precise chemistry, or laboratory machines?",
        "chose": "A mix of both: chemical tanks and precision guns in tiers 1 and 2; the lab machines and the arc storm only appear in tiers 3 and 4 (Markus picked this on a card)",
        "instead_of": ["Precise chemistry only, with a chemical shockwave", "Laboratory machines from tier 1"],
        "why": "It starts out real and gets stranger as the war goes on, as in the story.",
    },
    {
        "date": "2026-12-27", "job": "GC-V15", "question": "Which late chemical vehicles give way to the laboratory machines?",
        "chose": "The Twin-Drum Experimental Tank. The Pressurized Chemical Projector first gave way too, but came back when the beam weapons went out. The Casemate Tank Destroyer, the Rocket-Assisted Chemical Mortar and the Heavy Hypergolic Casemate stay",
        "instead_of": ["Keep all of them beside the laboratory machines"],
        "why": "It did the same job as the Storm Generator. It was not drawn yet. Both vehicles are back since the electric machines went out (GC-V20).",
    },
    {
        "date": "2026-12-27", "job": "C10", "question": "Does the arc storm match the story?",
        "chose": "No, so it is out. Geneva's superweapon is the chemical shockwave of its Catalytic Resonance Tower, as in panels 4.6 and 5.1",
        "instead_of": ["Keep the arc storm and change the story to fit it"],
        "why": "Markus, 27 Dec 2026: \"Please check the story, if arc storm does not match then don't add\" it. The laboratory machines of tiers 3 and 4 stay.",
    },
    {
        "date": "2026-12-27", "job": "GC-V15", "question": "Does Geneva have a beam weapon in the 1950s?",
        "chose": "No. The Crystal Beam Rig is out, and the Pressurized Chemical Projector does its job against armour and bunkers again. Beam weapons belong to 2050",
        "instead_of": ["Keep the Crystal Beam Rig in tier 3", "Leave its place empty"],
        "why": "Markus, 27 Dec 2026: \"Update the artifacts, it still mentions beam weapons for 1950s\". It was not drawn yet.",
    },
    {
        "date": "2026-12-27", "job": "GC-V20", "question": "Do Geneva's electric machines stay in the 1950s?",
        "chose": "No. The Coil Tank becomes the Squash-Head Tank, the Marx Cannon the Liquid-Propellant Cannon, the Magnet Tractor the Foam Tender, and the Storm Generator the Twin-Drum Experimental Tank again",
        "instead_of": ["Take out only the Coil Tank", "Leave the four places empty"],
        "why": "Markus, 27 Dec 2026: \"No coil, that is unrealistic\", answering whether to drop all four. The story never shows the other three either. None was drawn yet. This ends the \"mix of both\" of GC-V11.",
    },
    {
        "date": "2026-12-27", "job": "GC-V07", "question": "What happens to Geneva's 1950s hero, the Arc Sniper?",
        "chose": "Same sniper, realistic rifle: the Alpine Marksman, with a precision rifle like the Swiss ZfK 55 of 1955 (Markus picked this on a card; the name is Claude's)",
        "instead_of": ["Keep the arc rifle", "A different hero"],
        "why": "The rifle was electric, like the machines that went out. The hero keeps the job Markus chose.",
    },
    {
        "date": "2026-12-27", "job": "GM04", "question": "Are the new ways to win on in a normal match?",
        "chose": "No, the player ticks them at match setup. Destroying the rival stays the default",
        "instead_of": ["All on from the start"],
        "why": "A new player shouldn't lose to a clock they have never heard of.",
    },
    {
        "date": "2026-12-27", "job": "AI10", "question": "What is built first for the new ways to win?",
        "chose": "Computer players that lay lines, then the shared wins, then each side's own",
        "instead_of": ["The wins first"],
        "why": "Computer players can't lay lines yet, so most of these wins would be hollow against them.",
    },
    {
        "date": "2026-12-27", "job": "M16", "question": "How long are day and night?",
        "chose": "24 minutes for a round, 6 of them night, so about five nights in two hours. It can be switched off at match setup",
        "instead_of": ["One long night per match", "As long night as day"],
        "why": "Night comes often enough to plan for, and most of a match is still played in full light.",
    },
    {
        "date": "2026-12-27", "job": "B12", "question": "What does it cost to turn the lights off?",
        "chose": "Work in that base runs about 25% slower at night, and its guards see less far",
        "instead_of": ["Nothing", "Only the guards' sight"],
        "why": "Without a price everybody would leave the lights off all night and there would be nothing to decide.",
    },
    {
        "date": "2026-12-27", "job": "C12", "question": "What happens to bombs aimed at a dark base?",
        "chose": "They fall wide and hit whatever is there. Flares, fires, searchlights and spotters give the base away again",
        "instead_of": ["Aircraft can't attack a dark base at all", "A plain chance to miss"],
        "why": "It follows what happened in 1941 and leaves the attacker an answer: mark first, then bomb.",
    },
    {
        "date": "2026-12-27", "job": "U20", "question": "Does the player have to relieve tired guards by hand?",
        "chose": "No. Three or more guards at one post take turns by themselves, which halves what they lose over a night",
        "instead_of": ["The player relieves each post", "Tiredness has no cure before morning"],
        "why": "Matches are long and maps are large. The decision is how many guards and which ones, not when to wake them.",
    },
    {
        "date": "2026-12-27", "job": "GM11", "question": "When does a town send free soldiers?",
        "chose": "Every 4 minutes a squad of three while the town is fed, lit and guarded, and as long as it has young people to send",
        "instead_of": ["One payment when the town joins", "A fixed number of squads per town"],
        "why": "It stays a deal: guards tied down in the town are the price, and one town can't feed a whole army.",
    },
    {
        "date": "2026-12-27", "job": "CM08", "question": "How are the two 16-panel storyboards delivered in the game?",
        "chose": "An interactive in-game War Chronicle briefing player with animated theater maps, offline TTS/foley (AU09) and a persistent Lore Codex (CM08, GV10, EX13)",
        "instead_of": ["External MP4 video files", "Docs-only markdown"],
        "why": "Keeps bundle size compact, crisp at all UI scales and deterministic with Reduced Motion support.",
    },
    {
        "date": "2026-12-27", "job": "EC28", "question": "How do Storyboard I Panel 2.2 convoy raids and Panel 2.3 overgrown concrete walls work in gameplay?",
        "chose": "Loaded destroyed haulers/harvesters drop recoverable haulage crates (EC28, with UNCC Armoured Harvester retaining most cargo) and Blossom Tree crystal creep gradually cracks unmaintained walls unless repaired or burned back (EC29)",
        "instead_of": ["Decorative-only story text"],
        "why": "Turns narrative beats into tangible RTS mechanics that reward escorting convoys and maintaining containment lines.",
    },
    {
        "date": "2026-12-27", "job": "U22", "question": "How should 1950s runway, loitering and hovering aircraft plus fighter interception enter matches given U13 is already Done?",
        "chose": "Leave Done row U13 untouched and add U22 (wiring AirUnitSystem into GameScene with data-driven runway/loiter/hover modes and fighter interception) and U23 (helicopter infantry airlift & Carryall vehicle lift)",
        "instead_of": ["Reopening or rewriting Done row U13"],
        "why": "Per game-queue-change rules, Done rows are never edited; follow-up rows wire the completed system into live matches.",
    },
    {
        "date": "2026-12-27", "job": "EX13", "question": "How should Storyboard II (2050: The Reclamation War) be playable before a separate 2050 campaign is approved?",
        "chose": "Ship all 16 Storyboard II panels in the War Chronicle Codex plus 4 playable 2050 Skirmish Scenario presets matching Acts I-IV (EX13), and sync open rows EX06-EX08 with the Peace-Merger units-buildings-and-naval-2050.md spec",
        "instead_of": ["Queueing an unapproved 2050 growing-map campaign", "Leaving EX06-EX08 out of sync with the 2050 roster doc"],
        "why": "Respects the scope note in docs/expansion-2050/README.md requiring Markus's go-ahead for a full 2050 campaign while keeping Storyboard II playable.",
    },
    {
        "date": "2026-12-27", "job": "R10", "question": "How is the AAA Game SDLC structured in the queue?",
        "chose": "Twelve concrete automated engineering, reliability, endurance, visual/a11y, campaign, security, netcode-load, staging/offline/ops and Gold Master/LiveOps gates (F20, E10, P05, QA07-QA12, MP12, R06-R11) integrated into CI and npm run release:verify",
        "instead_of": ["Manual prose release checklists alone"],
        "why": "Makes every deployment gate repeatable, measurable and verifiable in CI before tagging v1.0.0.",
    },
    {
        "date": "2026-12-27", "job": "GC-V21", "question": "How do Geneva's lists show that it is ahead with electronics?",
        "chose": "The Liquid-Propellant Cannon becomes the Wire-Guided Missile Carrier, a Computing Truck is new, the half-track gets a crystal battery, the Catalytic Synthesis Reactor becomes the Crystal Ring Power Station and the Energetics Synthesis Hall the Crystal Electronics Laboratory",
        "instead_of": ["Only change the descriptions", "Replace the chemical vehicles too"],
        "why": "Markus, 27 Dec 2026: Geneva works the crystal out like a small superconductor at room temperature, so it has computers, chips, batteries and clean fuel first, and it is never an electric zapping machine. None of these rows was drawn yet. The unstable compounds stay, as in panel 4.1.",
    },
    {
        "date": "2026-12-27", "job": "GA-V22", "question": "What do the UN and the Front get from the new story?",
        "chose": "A UN Doctor and a Field Hospital that treat crystal sickness, a Council Tent for the many faiths of the Front, and a little crystal in the fuel of both",
        "instead_of": ["Only change the descriptions"],
        "why": "Markus, 27 Dec 2026: the UN protects everyone after its doctors find people getting sick, the Front is a group of religions together that want their land back, and both use the crystal as a catalyst they don't understand.",
    },
    {
        "date": "2026-12-27", "job": "CM09", "question": "Does the end of the campaign follow the new power towers?",
        "chose": "Yes, as in panels 4.6 to 5.2. The superweapon (C10, GC-W17) and Geneva's own win (GM10) stay as they are until Markus has chosen Geneva's new big weapon",
        "instead_of": ["Change all of them now"],
        "why": "The story already says how the war ends. The weapon and the win are his to choose.",
    },
    {
        "date": "2026-12-27", "job": "CM05", "question": "In which order are the three campaigns played, and when does Geneva join the war?",
        "chose": "UN first (it builds the walls), then the Front, seen by the townspeople, against the UN and the Geneva tanks that serve under its flag. The three-way war begins when the Front's photographs reach a newspaper and the UN throws Geneva out (Markus, in his own words). Geneva's four missions come last, and the player switches the towers on (Markus picked this on a card)",
        "instead_of": ["Each campaign retells the whole war, one mission per act", "Geneva attacks the UN in 1951"],
        "why": "Markus, 27 Dec 2026: the story went too quickly to Geneva's tanks attacking the UN.",
    },
    {
        "date": "2026-12-27", "job": "CM05", "question": "How are the three campaigns of the First War split?",
        "chose": "Each side plays the whole war: UN, then Front, then Geneva, each from its first scene to 4:01 on the last night (Markus picked this on a card). It replaces the order above, but not when Geneva joins the war",
        "instead_of": ["One story told in order: UN to 1951, Front to 1952, Geneva to the end"],
        "why": "The player sees how each side got there, Geneva last shows the full truth, and the 2050 story is built the same way. It stays 12 missions.",
    },
    {
        "date": "2026-12-27", "job": "C10", "question": "What is Geneva's superweapon in the 1950s?",
        "chose": "The Splinter Missile: it splits into 24 darts that each hit one building, vehicle or soldier, and leaves crystal that harvesters must clear (the idea is Markus's; the name and numbers are Claude's)",
        "instead_of": ["The chemical shockwave of the Catalytic Resonance Tower"],
        "why": "Markus, 27 Dec 2026: a missile that splits and hits multiple buildings, bullets that directly hit and kill soldiers and tanks, precision in a mass single event, and crystal left behind that hurts infrastructure and needs harvesters to clean it up.",
    },
    {
        "date": "2026-12-27", "job": "GC-W22", "question": "What becomes of Geneva's tower, now that it is no weapon?",
        "chose": "An ordinary tier 4 power building, the Crystal Power Tower",
        "instead_of": ["No tower outside the campaign"],
        "why": "Markus, 27 Dec 2026: the towers are just big power generators that make a lot of electricity.",
    },
    {
        "date": "2026-12-27", "job": "GM10", "question": "How does Geneva win in its own way, now that its towers make power?",
        "chose": "Three Crystal Power Towers at full load for 90 seconds",
        "instead_of": ["Keep the pressure pipes that turn all crystal inert", "Drop the win"],
        "why": "It is the full-load run of the story's last act, and it fits a side that wants everyone as its customer. It also needs no new kind of line.",
    },
    {
        "date": "2026-12-27", "job": "CM10", "question": "How should the queue handle the new non-base and stealth campaign missions in Storyboard I (evacuating Marsa Zarqa, starting outside the gate with nothing, photographing the night trucks and running the film to Cairo)?",
        "chose": "Add CM10 for squad-only (`allowNoBase`) phases, civilian evacuation, compass-aided night stealth photography, droppable film-courier extraction and truce zones, and add GT12 so art agents draw Station One, cooling stations, smokeless furnaces, UN-banded turrets, truce tents and evacuees separately from Claude mechanics rows",
        "instead_of": ["Leave CM03 rejecting no-base missions and make CM05-CM07 improvise stealth/evacuation rules and placeholder art"],
        "why": "CM03 currently refuses mission files without an HQ/refinery or immediate builder, and house rules separate mechanics rows from art rows.",
    },
    {
        "date": "2026-12-27", "job": "AI14", "question": "How do computer opponents in skirmish and the 12-mission campaign use the new 1950s story units, superweapons and town power contracts?",
        "chose": "Add AI14 covering UN Doctors/Field Hospitals, Crystal Burners, Council Tents, Canvas Decoys soaking Splinter Missile darts, Computing Trucks, silent half-track batteries, Foam Tenders, Splinter Missile crystal cleanup and EC24 free-to-billed town switches",
        "instead_of": ["Leave computer opponents using only generic AI04/AI13 unit roles"],
        "why": "Without AI behaviours for AB13-AB22, C10 and EC24, AI factions in skirmish and campaign missions would ignore their signature story tools.",
    },
    {
        "date": "2026-12-27", "job": "SY01", "question": "What do the Syndicate's 2050 machines look like without pods?",
        "chose": "Long, low, smooth white machines on ordinary tracks, six or eight wheels, or wings, with no crew hatches",
        "instead_of": ["Keep the domes and only lower the tracks", "Copy the Mandate's heavy tanks in white"],
        "why": "Markus wants wheels, tracks and wings, and a side that only has more money. Clean, precise machines show the money, and the outline stays different from the other two sides.",
    },
    {
        "date": "2026-12-27", "job": "SY13", "question": "What replaces the Syndicate's aircraft that fly without wings?",
        "chose": "A strike jet with lift fans in its wings, a solar flying wing instead of the airship, and a cargo jet instead of drop pods",
        "instead_of": ["Keep the quadcopter and the airship", "A normal jet that needs a runway"],
        "why": "All three fly on wings. The lift fans keep the helipad that is already drawn useful, and a solar wing can stay up as long as the airship could.",
    },
    {
        "date": "2026-12-27", "job": "SY06", "question": "Do the Syndicate's new wheeled machines still cross razor-veins unharmed?",
        "chose": "Only its tracked machines do; its wheeled ones are hurt like everyone's",
        "instead_of": ["All of them stay immune"],
        "why": "The rule came from the raised tracks, which are gone. Steel tracks can still take it, tyres can't.",
    },
    {
        "date": "2026-12-27", "job": "RA10", "question": "What happens to the spores and the blue glow when the spore trees become diseased, leafless trees?",
        "chose": "Both stay, but small: thin glowing veins in split bark, and dust from a few growths on the trunk",
        "instead_of": ["No glow at all", "Keep the glowing pods and only take the leaves away"],
        "why": "Markus asked for diseased and leafless trees (27 Dec 2026). A player must still see which tree spreads crystal.",
    },
    {
        "date": "2026-12-27", "job": "RA08", "question": "How much should the barbed wire change to look like a chain-link fence?",
        "chose": "A full chain-link fence with three strands of barbed wire on top; it keeps its name, size and rules",
        "instead_of": ["Keep the coils and put a fence behind them", "Rename it and make it stop vehicles"],
        "why": "Markus said the wire should look more like a chain-link fence (27 Dec 2026). The strands on top keep the name true, and nothing was said about its rules.",
    },
    {
        "date": "2026-12-27", "job": "RA01", "question": "Which existing drawings are poor enough to be drawn again?",
        "chose": "All soldiers, everything flat on the ground (trees, rocks, crystals, mines, wrecks), and seven very plain 2050 vehicles",
        "instead_of": ["Draw every unit and building again", "Only the pictures on the art page"],
        "why": "Markus called many pictures terrible (27 Dec 2026). Seen large, the 1950s vehicles and most buildings hold up; these don't. Old files stay in the repo.",
    },
    {
        "date": "2026-12-27", "job": "BR03", "question": "May ships pass a lifting bridge, although bridges stop ships?",
        "chose": "Yes, it is the one exception. It opens by itself for whoever comes first, and its owner can lock it",
        "instead_of": ["It is only a drawing and never opens", "Small ships pass under every bridge"],
        "why": "Markus said yes to a lifting bridge (27 Dec 2026), and opening for ships is what it is for. All other bridges keep the rule of NV02.",
    },
    {
        "date": "2026-12-27", "job": "BR02", "question": "Who lays a pontoon bridge?",
        "chose": "The engineers that every side already has",
        "instead_of": ["A new bridge-laying truck for each side"],
        "why": "No new unit to draw and balance, and every side can cross a river. A truck can be added later.",
    },
    {
        "date": "2026-12-27", "job": "CV21", "question": "How are about 170 civilian buildings made without modelling each one?",
        "chose": "Four kits of walls, roofs, fronts and signs on shared blocks, as Markus's roster suggests; 2050 reuses the 1950s blocks",
        "instead_of": ["A model of its own for every building", "A shorter list"],
        "why": "One three-storey block can be a bank, a clinic, a newspaper office or a hotel. It saves drawing time and picture memory.",
    },
    {
        "date": "2026-12-27", "job": "CV21", "question": "In which order are the civilian buildings drawn?",
        "chose": "First the desert town, refugee camp and small harbour of the first missions, then villages, then big towns, then major cities, then 2050",
        "instead_of": ["Major cities first", "One building of each size at a time"],
        "why": "Markus wants the first campaign playable first (27 Dec 2026), and its first missions play in Marsa Zarqa and the camp.",
    },
    {
        "date": "2026-12-27", "job": "CV12", "question": "How do everyday city buildings such as a car yard, zoo and ferry port come into the game?",
        "chose": "In both eras, drawn realistically, as one city per large map that sides fight in, protect and supply",
        "instead_of": ["Scattered single buildings on every map", "Only in 2050", "A toy look"],
        "why": "Markus asked for the range of buildings of a toy city, and for realism that fits the time. A laundromat or zoo in every desert village would not be believable, and one city keeps the picture memory small.",
    },
    {
        "date": "2026-12-27", "job": "CV18", "question": "Do city buildings give bonuses of their own?",
        "chose": "No. A city helps like a big town; only petrol stations and fuel tanks do something, they burn when hit",
        "instead_of": ["A bonus for each kind of building"],
        "why": "Dozens of small bonuses would be hard to remember in a match. More can be added later.",
    },
    {
        "date": "2026-12-27", "job": "CV01", "question": "What happens to the ten civilian pictures that are already drawn?",
        "chose": "They stay in the repo, and new realistic drawings with names of their own (`n-1950-...`, `n-2050-...`) take their place in the game",
        "instead_of": ["Keep using them and only add what is missing", "Draw over them"],
        "why": "They are flat and European, and the hospital shows a red cross. Markus asked that nothing already built is removed, and that units and buildings match the time.",
    },
    {
        "date": "2026-12-27", "job": "CV10", "question": "When are the towns of 2050 drawn?",
        "chose": "After the First War campaigns can be played from start to finish",
        "instead_of": ["Together with the 1950s towns"],
        "why": "Markus: 'Please ensure the first campaign is playable before starting the second campaign' (27 Dec 2026).",
    },
    {
        "date": "2026-12-27", "job": "CU01", "question": "Which people and things of the 2050 campaigns also appear in normal matches?",
        "chose": "The Sabotage Team, the bypass rig and the desalination plant. The guards without badges, bus, boat and civilians stay in missions. The aiming beacon was on that list until the story became the source of truth (see EX11)",
        "instead_of": ["All of them in normal matches", "None of them"],
        "why": "The first three give both sides something to decide in any match. The others only make sense inside the story.",
    },
    {
        "date": "2026-12-27", "job": "CU01", "question": "What does the Syndicate's Sabotage Team do to a building?",
        "chose": "It switches it off for 60 seconds without damage, and engineers of the other sides can protect a building with a bypass rig",
        "instead_of": ["It blows the building up", "It steals money"],
        "why": "The Syndicate fights with switches and contracts before it fights with weapons (panels 2.1 and 2.5), and the 2050 lists already have commandos with explosives.",
    },
    {
        "date": "2026-12-27", "job": "NV11", "question": "Which sides get an aircraft carrier, and in which era?",
        "chose": "All three sides, in the 1950s game and in 2050, each with a ship and planes of its own",
        "instead_of": ["Only UN Command, the richest navy", "Only in 2050"],
        "why": "Markus asked for aircraft carriers in general. All three kinds existed around 1950: fleet carriers, cargo ships with a flight deck, and small carriers with propeller planes.",
    },
    {
        "date": "2026-12-27", "job": "NV11", "question": "What does an aircraft carrier do that an airfield doesn't?",
        "chose": "It is an airfield that sails: planes bought at the airfield move aboard and return to it",
        "instead_of": ["It builds its own planes", "It launches planes that the player can't control"],
        "why": "One set of planes and rules works on land and at sea, and airfields stay worth building.",
    },
    {
        "date": "2026-12-27", "job": "NV11", "question": "When does the aircraft carrier come, and how big is it?",
        "chose": "Tier 4, 10x3 tiles, the biggest unit in the game",
        "instead_of": ["Tier 3 with the first jets"],
        "why": "Markus wants the biggest units only at the end of a match (27 Dec 2026). It is as wide as the cruiser, so every channel that fits a cruiser fits it too.",
    },
    {
        "date": "2026-12-27", "job": "AI15", "question": "How do computer opponents in 2050 skirmish and Storyboard II scenarios handle the new wheeled/tracked/winged Syndicate rules and xeno-ecology?",
        "chose": "Add AI15 teaching 2050 AI factions SY06 tracked-vs-wheeled razor-vein routing, Ion Storm aircraft grounding & SY10/EW relay positioning, White Cargo Jet parachute drops, Reclamation Rig roles and sea-platform boarding",
        "instead_of": ["Rely on 1950s AI13/AI14 behaviours in 2050 matches"],
        "why": "2050 introduces wheeled-vs-tracked razor-vein hazards, Ion Storms, uncrewed relay links and cargo-jet drops that 1950s AI trees never see.",
    },
    {
        "date": "2026-12-27", "job": "QA13", "question": "How should the AAA SDLC enforce the updated two-era story canon (no coils/red-cross in 1950s, no pods/rotors/airships on 2050 Syndicate, 45 Chronicle panels and two 2050 endings)?",
        "chose": "Update E10, P05, QA07, QA09-QA11 and R09-R11 for two-era isolation and story state, add QA13 for automated canon/no-pod lint + 45-panel Chronicle sync + 2050 two-ending E2E certification (`2050-A`/`2050-B`), and add R12 as the v2.0-rc 2050 Expansion Gold Master gate alongside R10 (v1.0-rc)",
        "instead_of": ["Block v1.0-rc R10 on 2050 expansion rows", "Rely on manual prose reviews to catch era or pod/coil drift"],
        "why": "Keeps the 1950s base-game v1.0.0 release path unblocked while giving the 2050 expansion and full two-era story automated CI and Gold Master certification.",
    },
    {
        "date": "2026-12-27", "job": "EX14", "question": "Are the three 2050 campaigns built, and when?",
        "chose": "Yes, after the First War campaigns can be played (Markus picked this on a card): EX14 to EX17 and QA14 wait for QA11, which plays all 12 First War missions from start to finish. The 2050 release (R12) waits for them too, which was Claude's choice",
        "instead_of": ["Alongside the First War campaigns", "Keep them as story for now", "Release 2050 without its campaigns"],
        "why": "The First War missions test the growing map and saved bases, and 2050 needs the same parts to work first.",
    },
    {
        "date": "2026-12-27", "job": "EX11", "question": "What kind of mineable resource does the 2050 Syndicate Orbital Asteroid Drop create, and what happens on invalid terrain?",
        "chose": "A rich neutral steel + copper strip-mine seam pocket on valid passable land for Mobile Mines (EC13) and Metal Trucks, clearing rubble and pushing surviving rim units clear so nothing traps; water, cliff, bridge and map-border hits deal full splash damage without spawning invalid land seams",
        "instead_of": ["Spawn a Cherenkovite crystal field instead of solid ore seams", "Allow mining seams on water or impassable cliffs"],
        "why": "A metallic asteroid naturally exposes rich iron/steel and copper seams that fit the existing EC13 Mobile Mine loop directly and avoid soft-locks or invalid terrain states.",
    },
    {
        "date": "2026-12-27", "job": "SY18", "question": "How is the 2050 Syndicate superweapon building drawn now that it guides asteroid drops instead of firing an arc storm?",
        "chose": "Add SY18 to draw a 3x3 Orbital Asteroid Uplink (`c-2050-superweapon`) in the SY01 white-ceramic/copper aesthetic while keeping the already-drawn `c-superweapon` untouched in the repo",
        "instead_of": ["Overwrite `c-superweapon` in place", "Keep the Resonance Storm Spire model for an asteroid uplink"],
        "why": "Preserves the first 60 drawn 2050 buildings as required while giving the 2050 GOS asteroid superweapon a readable, coil-free tracking dish and telemetry bunker.",
    },
    {
        "date": "2026-12-27", "job": "EX18", "question": "How should Storyboard II's crystal-loading towns (Panel 2.5), selective strait blockade (Panel 3.3) and parallel PR seams (`Q80`, `CU01`-`CU05`, `EX14`-`EX17`) fit together?",
        "chose": "Add `EX18` for `crystalDependent` town reclamation friction and selective sea-lane interdiction, connect `EX14` to `SY18`, share persistent `2050-A`/`2050-B` profile state across `EX13`/`EX14`/`E10`, and script `Station One`'s open-dome chain in `GT12`/`CM09`",
        "instead_of": ["Leave `crystalDependent` towns and selective blockades as prose only"],
        "why": "Honours Markus's `CU01`/`Q80` choices while turning the last two live Storyboard II map rules into playable, testable systems.",
    },
    {
        "date": "2026-12-27", "job": "QA13", "question": "How should the AAA SDLC certify `NV11` aircraft carriers, role-based unit sprite sizing, `CU01`-`CU05` and the 2050 campaigns across both eras?",
        "chose": "Wire `NV11` across `EX03`, `NV10`, `AI13`, `AI15`, `E10`, `P05`, `QA07`, `R09` and `R12`, and extend `QA13`, `R10` and `R12` to enforce `getUnitRenderSpec(role)` `sprite.json` dimensions/density/scale across all 1950s and 2050 units, aircraft, ships and `10x3` carriers",
        "instead_of": ["Keep role-size checks limited to `ROSTER_1950` infantry/vehicles only", "Leave carrier AI, deck-loss fuzzing and sea-only VRAM budgets implicit"],
        "why": "Catches mis-sized sprites and carrier/sabotage/asteroid regressions automatically across both `v1.0-rc` and `v2.0-rc`.",
    },
    {
        "date": "2026-12-27", "job": "QA15", "question": "How should the hardcoded-data pre-release audit apply to Command & Independent Thought?",
        "chose": "Keep rules/stats/build-orders/win-conditions in `public/assets/data/*.json` (removing JS mirrors like `AIRCRAFT_SPECS`, `DEFAULT_BUILD_ORDERS`, `START_CREDIT_OPTIONS` and dead `startingCredits`), keep player preferences & `Q81`/`Q31` endpoints in `SettingsScreen`, add an optional schema-validated Custom Rules JSON import in Skirmish Setup with hash stamping in `E10`/`MP01`, and wire `QA15` into `R10` and `R12`",
        "instead_of": ["Build an in-game database/CRUD rules editor (inner-platform effect)", "Leave JS fallback mirrors and dead `startingCredits` beside JSON files"],
        "why": "Matches the Configuration Complexity Clock for a static GitHub Pages RTS: zero-code balance tuning via validated JSON override while preventing silent config drift and preserving replay/save history integrity.",
    },
    {
        "date": "2026-12-27", "job": "EX19", "question": "How should all units and buildings be updated for the 2050 version without breaking the preserved 48 unit and 63 building drawings?",
        "chose": "Add `EX19` to extend the HD renderers, catalogs, atlas packer and `matchSpriteIds` for `<prefix>-2050-<id>` and blue Cherenkovite materials; reuse 10 `a-*`/11 `b-*` unit sprites and 17 `a-*`/18 `b-*` building sprites directly while creating individual `G{A,B,C,N}-X*` / `G{A,B,C,N}-Y*` rows for missing roles, Peace-Merger swaps, green-#39FF14-crystal fixes, 2050 economy/naval/grid/rail assets and all GOS `c-2050-*` units and buildings",
        "instead_of": ["Overwrite existing `a-*`, `b-*` or `c-*` sprites in place", "Reuse 1950s steam-shovel/timber-pole art in 2050 matches"],
        "why": "Keeps all first-drawn 2050 assets untouched in the repo while ensuring zero neon-green crystals, zero Voltaic coils/domes/pods on 2050 GOS and zero 1950s equipment leaking into 2050.",
    },
    {
        "date": "2026-12-27", "job": "EX20", "question": "How should 2050 unit and building stats and integration rows be structured in the work queue?",
        "chose": "Add `EX20` (`units-2050.json`, `buildings-2050.json`, 8-armour x 13-weapon matrix) with one `S` row per unit and building (`SA/B/C/N-X*`, `SA/B/C/N-Y*`), and shrink `EX05`-`EX08` from `L` grab-bags into `S` faction sign-off milestones",
        "instead_of": ["Keep four large omnibus `L` rows (`EX05`-`EX08`) writing into 1950s `units.json`/`buildings.json`"],
        "why": "Follows the one-row-per-PR rule, allows `queue_tool.py` to batch up to 8 small stats rows cleanly per PR without colliding with 1950s data rows, and tracks every 2050 asset individually.",
    },
    {
        "date": "2026-12-27", "job": "EX11", "question": "Does the Syndicate's asteroid need a clear sky and an aiming beacon in normal matches too?",
        "chose": "Yes. The fourth limit in Storyboard II says so 'for the game rules that come from it', and Markus made the story the source of truth. Once per campaign stays a rule of the missions, normal matches keep the 5 minute wait",
        "instead_of": ["Only in the campaign, as chosen before on the same day"],
        "why": "It gives the other two sides an answer to the weapon: shoot the beacon or fight under a storm. If balance runs show it too weak, make the beacon tougher or the wait shorter.",
    },
    {
        "date": "2026-12-27", "job": "EX09", "question": "Do microwaves knock down drones on a glass thread?",
        "chose": "No: they take normal damage and are not stunned. Drones on a radio link take double and are stunned",
        "instead_of": ["Double damage and a stun for every drone"],
        "why": "Storyboard II panel 2.4 and the Front's second mission are built on it: the unhardened wave falls, the drones on threads get through.",
    },
    {
        "date": "2026-12-27", "job": "EX08", "question": "What is the Mandate's superweapon building called?",
        "chose": "Thermobaric Barrage Bunker, with the drawing it already has",
        "instead_of": ["Ion Cannon Uplink"],
        "why": "In the story only the Syndicate owns a weapon in orbit. The weapon itself was already the Thermobaric Quarantine Barrage.",
    },
    {
        "date": "2026-12-27", "job": "GT09", "question": "Which blues do common and rich crystal fields get on the map and in the interface?",
        "chose": "Light blue #4CB8FF for the fields that regrow and violet-blue #7B61FF for the rich ones, everywhere",
        "instead_of": ["Green and blue on the map, green and amber in the menus, as before"],
        "why": "The crystal glows blue in the story, and the map and the menus used different colours for the same rich field.",
    },
    {
        "date": "2026-12-27", "job": "C17", "question": "The largest explosion (`huge`) was never drawn. What does a big building show when it falls?",
        "chose": "The large explosion at almost twice its size, with two to five more over the building just after it",
        "instead_of": ["Wait for a drawing of its own"],
        "why": "It reads as a big building going up in parts, and a drawing can take its place later in one line.",
    },
    {
        "date": "2026-12-27", "job": "C17", "question": "A bullet hits at once in the engine. How is it seen?",
        "chose": "A streak from the gun for at most 0.12 seconds, and the spark when it arrives",
        "instead_of": ["Only the flash and the spark"],
        "why": "The player sees who shoots at whom, and the rules of the fight stay as they were.",
    },
    {
        "date": "2026-12-27", "job": "B03", "question": "When does a building go through its stages: while the headquarters builds it, or after it is put down?",
        "chose": "After it is put down, for 1.2 to 2.4 seconds by its size (DS14). It can be hit from the start and works at the end",
        "instead_of": ["Over the whole build time, on the ground"],
        "why": "This is what the building art plan says, and the build list already shows the longer wait.",
    },
    {
        "date": "2026-12-27", "job": "EC06", "question": "What guards against selling a building by mistake, and what if it is shot down while it is sold?",
        "chose": "The Sell button asks for a second click. The refund comes when the building is down, so one that is destroyed first gives nothing",
        "instead_of": ["Sell on the first click", "Pay the refund at once"],
        "why": "Selling can't be undone, and paying at once would let a player save half of a building that is already lost.",
    },
    {
        "date": "2026-12-27", "job": "C08", "question": "What does a repair cost, and how long does it take?",
        "chose": "Half of the concrete, steel, copper and plastics in the recipe for a full repair, in 30 seconds for a building and 20 for a vehicle in a repair bay. It waits while something is missing",
        "instead_of": ["Free", "The full recipe, with food, fuel and energy"],
        "why": "Cheaper than building again, so saving something hurt pays off, but not for nothing. With fuel in the price, a side without oil could not mend a tank.",
    },
    {
        "date": "2026-12-27", "job": "C08", "question": "How does an engineer repair, when the repair button does the same?",
        "chose": "Free, but three times as slow (90 seconds), by standing beside the building. The engineer is not used up",
        "instead_of": ["Full health at once, and the engineer is gone"],
        "why": "The engineer is worth taking along when materials are short, and nobody loses one by a wrong click. Both work at the same time.",
    },
    {
        "date": "2026-12-27", "job": "C08", "question": "What does a repair look like? Nothing was drawn or designed for it.",
        "chose": "Welding sparks on it, and the green plus of the repair cursor above it, which turns into an amber pause sign while materials are missing",
        "instead_of": ["Scaffolding, which needs a drawing for every building"],
        "why": "It uses signs the design system already has, and it works for every building and vehicle at once.",
    },
    {
        "date": "2026-12-27", "job": "EC14", "question": "How do farms breed animals, and what stops them from filling the map?",
        "chose": "Each tier has room for a number of animals and a pace of birth: 5 and 90 seconds, 10 and 45, 18 and 30. When a farm is full, the oldest animal becomes food for the base",
        "instead_of": ["Endless growth", "Births stop when the farm is full"],
        "why": "Markus wants herds to replicate by the farm's upgrades. A limit keeps the game fast, and the surplus makes a full farm worth having.",
    },
    {
        "date": "2026-12-27", "job": "EC14", "question": "Where do the animals of a farm live?",
        "chose": "Tier 1 has open fields where wild animals wander in. Tiers 2 and 3 have a fenced pasture with one gate on the south and east sides, and wheat on the others. The fence stops animals, not vehicles",
        "instead_of": ["A fence that the player draws", "A fence that also blocks vehicles"],
        "why": "One piece of ground can have one fence, and a base stays easy to drive through.",
    },
    {
        "date": "2026-12-27", "job": "EC14", "question": "Who brings the food in while there is no food harvester (HM03)?",
        "chose": "The farm sends its harvest and its surplus meat to the nearest base by itself",
        "instead_of": ["Food waits on the fields until HM03 is built"],
        "why": "A farm would do nothing in a match until then. HM03 can take this over.",
    },
    {
        "date": "2026-12-27", "job": "EC14", "question": "How does hunting work now that the free food button is gone?",
        "chose": "Hunt (H) sends the selected units with guns after the nearest wild herd until it is gone. A right click shoots one animal. The food goes to the hunter's nearest base",
        "instead_of": ["Units shoot animals by themselves", "A hunter has to carry the meat home"],
        "why": "Units that shoot by themselves would wipe out the herds that farms need.",
    },
    {
        "date": "2026-12-27", "job": "EC14", "question": "Which animals come with a ranch? The plan named cattle, sheep and horses.",
        "chose": "Cattle only, beside the sheep, pigs and hens of tier 2",
        "instead_of": ["Horses too"],
        "why": "There is no drawing of a horse yet.",
    },
    {
        "date": "2026-12-27", "job": "RA12", "question": "Which animal species are drawn in 3D, and how do they face?",
        "chose": "12 species (`deer`, `gazelle`, `reindeer`, `kangaroo`, `sheep`, `pig`, `hen`, `goat`, `cow`, `horse`, `camel`, `dog`) in 16 clockwise facings with `graze`, `idle`, `walk`, `run` and `death` animations under `art/shared/n-animal-<species>`, keeping old `art/shared/livestock` untouched",
        "instead_of": ["7 species mirrored horizontally from 1 facing"],
        "why": "Mirroring inverted the global sunlight and shadow direction; 16-facing 3D PBR sheets match vehicles and trees and cover all biomes, farm tiers, Western Australia (`RA11`) and storyboard village animals.",
    },
    {
        "date": "2026-12-27", "job": "RA12", "question": "Do Tier 3 ranches bring horses now that a horse sprite exists?",
        "chose": "Yes: 3 cattle and 2 horses on Tier 3 ranches (`FARM_TIERS[3].livestock`)",
        "instead_of": ["Cattle only"],
        "why": "The EC14 entry only held horses back because no horse drawing existed yet, and 6 + 5 = 11 animals still sits comfortably inside the Tier 3 room of 18.",
    },
    {
        "date": "2026-12-27", "job": "GV12", "question": "Which look do the new explosions, fires and smoke have?",
        "chose": "Realistic: a rolling orange fireball that turns into black smoke, and brown earth thrown up where shells hit the soil",
        "instead_of": ["Mostly earth, with little fire", "Bright and simple, with more fire and thin smoke"],
        "why": "It fits the realistic buildings. The other two can be made with the same scripts.",
    },
    {
        "date": "2026-12-27", "job": "GV12", "question": "Where do the effects come from: ready-made free art, a particle library or our own simulation?",
        "chose": "Our own simulation in Blender, made once and saved as short animations. The game only adds thrown pieces and firelight live, in its own few lines",
        "instead_of": ["Unity's or Kenney's free effect pictures (CC0)", "A particle library such as RevoltFX (MIT)", "Simulating fire live in the browser"],
        "why": "Ours match the camera and sunlight of the buildings, and take no graphics power away from the battle.",
    },
    {
        "date": "2026-12-27", "job": "GV13", "question": "How high do shells of tank guns fly in the picture? The engine lets them climb like artillery.",
        "chose": "Almost flat. Only artillery shells and bombs climb high, with a shadow on the ground. Where and when shells hit stays the same",
        "instead_of": ["Every shell in a high arc, as before"],
        "why": "Real tank guns shoot almost straight, and it tells tanks and artillery apart.",
    },
    {
        "date": "2026-12-27", "job": "B03", "question": "How does a building rise smoothly with only eight pictures of it going up?",
        "chose": "Each picture fades into the next one, all the way up and also when it is sold",
        "instead_of": ["Draw 24 pictures per building", "Keep the eight steps"],
        "why": "It works at once for all buildings, and adds nothing to the download. More pictures would triple that part of the building art.",
    },
    {
        "date": "2026-12-27", "job": "M19", "question": "Which changes of the ground affect play, and which only change its look?",
        "chose": "Only mud affects play: it slows wheels most, soldiers a little and tracks least. Burns, craters, crystal-touched ground, tracks and trails change the look only",
        "instead_of": ["Craters slow or block vehicles and give soldiers cover", "Trails make units faster", "Nothing affects play"],
        "why": "M15 already planned that rain slows wheels. Players can learn one rule quickly, and craters never close off a base.",
    },
    {
        "date": "2026-12-27", "job": "M21", "question": "Does fire spread by itself across grass and wheat?",
        "chose": "No. Only what is hit by fire burns",
        "instead_of": ["Fire spreads over dry grass until it meets a road, water or wet ground"],
        "why": "One flame thrower could burn down a whole map by accident. Changed the same evening, when Markus asked for grass and bush fires: M32 and M33 add them, with limits.",
    },
    {
        "date": "2026-12-27", "job": "M23", "question": "How long do marks on the ground stay?",
        "chose": "Tracks about 5 minutes, trails and crystal-touched ground about 10, mud about 3 after the rain, craters until something is built there",
        "instead_of": ["Everything fades within a minute", "Everything stays for the whole match"],
        "why": "Matches last two hours or more, so the ground should tell what happened lately without turning brown everywhere.",
    },
    {
        "date": "2026-12-27", "job": "GV11", "question": "Are marks on the ground part of the tile pictures, or separate pictures on top?",
        "chose": "Separate pictures, painted into the cached ground a moment later. Mud, burns, crystal and trails follow a number per tile; tracks, footprints and craters lie exactly where they were made",
        "instead_of": ["Ground tiles drawn again with marks in them", "Every mark stays a picture of its own on top", "Marks only painted on, with no note of them"],
        "why": "Tracks in tiles turn in steps and need thousands of pictures. With 10,000 marks on the screen, separate pictures took 13 times as long to draw as painted ones in a test with the game's own ground. Paint alone is lost when a chunk is thrown away.",
    },
    {
        "date": "2026-12-27", "job": "M26", "question": "Which marks can weather and water take away?",
        "chose": "Footprints and tyre tracks go quickly, tank tracks only under snow or blown sand. Craters always stay until something is built there, and burns must grow back",
        "instead_of": ["Rain and snow clear everything", "Weather only changes the look, and soldiers still spot covered tracks"],
        "why": "Weather becomes a way to hide a move, while a big battle still shows long after. What players see and what soldiers notice stay the same thing.",
    },
    {
        "date": "2026-12-27", "job": "B04", "question": "What does a second headquarters or factory do, now that a building makes one thing at a time?",
        "chose": "It has its own line of up to 5 and builds at the same time as the first, each at normal speed. When a building is lost, its unfinished orders go to the end of the oldest one's line",
        "instead_of": ["Every extra building makes the one shared line 50% faster, as before", "Unfinished orders are lost with their building"],
        "why": "Markus's rule is about each building. With one shared line, a headquarters short of materials also stopped the other base, although each base has its own stock.",
    },
    {
        "date": "2026-12-27", "job": "U26", "question": "Whose tracks make soldiers more vigilant?",
        "chose": "Only fresh tracks that neither their own side nor an ally made",
        "instead_of": ["Any tracks, their own side's too"],
        "why": "Troops near their own base would be on alert all the time, and tiredness at night would mean nothing.",
    },
    {
        "date": "2026-12-27", "job": "EC31", "question": "Which vehicle comes with a refinery and a mine, and does the first mine get a second truck?",
        "chose": "A crystal harvester with each refinery and a metal truck with each mine. The free truck at the start of a match is the first mine's",
        "instead_of": ["A food harvester with the refinery", "A second truck for the first mine"],
        "why": "The crystal harvester is the refinery's own vehicle, and food harvesters belong to farms. The start already gives a mine and its truck as a pair.",
    },
    {
        "date": "2026-12-27", "job": "QA16", "question": "How should loopable duplicate-concept detection, grouping and UI-to-sink propagation verification extend QA15?",
        "chose": "Add QA16 with a layered scanner (glossary tokenization, jscpd Types 1-3, fallback-operator scan, schema/pipeline diff) emitting a SARIF-style grouped fault-register baseline (`partialFingerprints`, `relatedLocations`, `baselineState`), metamorphic `V1 -> V2` UI-to-sink propagation tests (Skirmish Setup Custom Rules JSON import and SettingsScreen), static def-use checks and AST fallback-literal bans on canonical keys",
        "instead_of": ["Merge every concept into one global super-model across eras and client preferences", "Emit raw ungrouped line-scanner warnings without baselines or runtime propagation checks"],
        "why": "Eliminates structural Connascence of Value and Meaning while suppressing noise across audit iterations, blocking Iteration 2+ shadow fallbacks and verifying live propagation end to end.",
    },
    {
        "date": "2026-12-27", "job": "QA16", "question": "Which similar-looking definitions are intentional-separation or historical-snapshot boundaries that QA16 must preserve rather than merge?",
        "chose": "Keep five explicit `intentional-separation` boundaries: (1) `classic` vs `2050` bounded-context tables (`units.json`/`buildings.json` vs `EX20` `*-2050.json`), (2) `E10` hybrid `rulesHash` + immutable `customRulesPatch` snapshots in saves/replays/`CM01` carry-overs/`R05`/`R11` exports rather than live mutable rule joins, (3) client-local `settingsStore.js` preferences vs deterministic lockstep `rules.json`, (4) independent `supply.baseRadius` (5, `FU01`) vs `economy.baseStockRadius` (20, `EC22`) knobs, and (5) `rules.json` simulation mechanics vs `src/theme/colors.js` (`DS03`/`DS27`) WCAG colour tokens",
        "instead_of": ["Collapse `classic` and `2050` into conditional-sprawl records", "Replace historical save/replay rule snapshots with live foreign-key joins to mutable rules"],
        "why": "Prevents over-consolidation (wrong abstractions), protects asymmetric era rosters (`F19`) and determinism, and ensures editing rules later never retroactively rewrites or desyncs historical saves and replays.",
    },
    {
        "date": "2026-12-27", "job": "B17", "question": "When does a building count as unmaintained, and does moss harm it?",
        "chose": "When it stays damaged, lacks power or stands empty for about 10 minutes. It only changes the look, and a repair cleans it",
        "instead_of": ["Every old building gets moss", "Neglected buildings also lose health"],
        "why": "Moss then tells the player something, and matches last two hours or more, so every base would turn green otherwise.",
    },
    {
        "date": "2026-12-27", "job": "M24", "question": "Do trees that grow back close a way that was blown through a forest?",
        "chose": "No. Only small young trees grow there, and vehicles drive over them",
        "instead_of": ["The forest closes again", "Nothing grows there"],
        "why": "A base or an army could otherwise be shut in by a wood that grew around it.",
    },
    {
        "date": "2026-12-27", "job": "AU11", "question": "How many songs does each of the two new soundtrack rows make?",
        "chose": "At least 11 each, as many as there are now, so at least 33 in the end",
        "instead_of": ["AU12 doubles whatever AU11 left, so at least 44 in the end"],
        "why": "Markus asked for as many as the current soundtrack has, and it had 11 songs that day.",
    },
    {
        "date": "2026-12-27", "job": "UI25", "question": "How do the panels lie when a player has not changed anything?",
        "chose": "Classic right: map and build on the right, resources at the top, nothing hides by itself",
        "instead_of": ["Bottom deck: map, selection and build along the bottom", "Open field: everything hides"],
        "why": "Follows Q11, and new players see everything. The other two are one click away in the settings.",
    },
    {
        "date": "2026-12-27", "job": "UI26", "question": "Does an extra browser window run the match too?",
        "chose": "No. The first window runs it and the others only look and give orders",
        "instead_of": ["Every window runs its own copy in step"],
        "why": "Copies need several times the memory on very large maps, and one that falls behind would show a different battle.",
    },
    {
        "date": "2026-12-27", "job": "UI12", "question": "Do W, A, S and D scroll the map or give orders?",
        "chose": "Orders and build tabs; the arrows, the screen edge and the middle button scroll",
        "instead_of": ["WASD scrolls, as today"],
        "why": "A and S are attack-move and stop in most strategy games, and both can't be true at once. Scroll with WASD is one click away as a ready-made set.",
    },
    {
        "date": "2026-12-27", "job": "UI12", "question": "Which key opens the big map?",
        "chose": "M, and mute moves to Shift and M",
        "instead_of": ["N, so that mute keeps M"],
        "why": "M for map is what most players try first, and muting is rare.",
    },
    {
        "date": "2026-12-27", "job": "UI27", "question": "What does a left click on the small radar do now?",
        "chose": "It opens the big map; dragging still moves the camera",
        "instead_of": ["A click moves the camera as before and a button opens the big map"],
        "why": "Markus asked for the map to open on a click. A click inside the big map goes to that place.",
    },
    {
        "date": "2026-12-27", "job": "GU-RES", "question": "How do the resource icons look?",
        "chose": "B, solid: small flat pictures of the thing itself",
        "instead_of": ["A, lines, as in the design system now", "C, painted: with shading and a dark outline"],
        "why": "The easiest to recognise at the 20 px of the top bar. Shown side by side in the mock-up, and Markus can still change it.",
    },
    {
        "date": "2026-12-27", "job": "UI28", "question": "Which parts of the big menu review of 27 Dec go in the queue?",
        "chose": "What was true in the code and not planned yet: UI28 to UI33, M27, F21, and additions to UI02, UI04, UI07, UI11, UI13 and GU-LOGO",
        "instead_of": ["Everything in it", "Only the faults"],
        "why": "Diplomacy (GM16), standing orders (B11), the advisor (LL01, LL03), saving (UI10, UI20) and replays (UI22) had jobs already. F1 to F5 for the tabs and a fixed right-hand sidebar don't fit the movable panels Markus asked for the same evening and the key map made for it.",
    },
    {
        "date": "2026-12-27", "job": "UI32", "question": "What replaces the start credits on the setup screen?",
        "chose": "Few, Normal or Plenty of starting materials",
        "instead_of": ["An amount for each of the ten materials"],
        "why": "Nothing costs credits any more, and one choice is quicker than ten numbers.",
    },
    {
        "date": "2026-12-27", "job": "UI01", "question": "Does a resource show while there is stock of it but no income?",
        "chose": "Yes, until the last of it is spent",
        "instead_of": ["Only with income, to the letter of what Markus asked"],
        "why": "At the start of a match nothing comes in yet, and the player builds from starting materials. Without this the bar would be empty.",
    },
    {
        "date": "2026-12-27", "job": "M32", "question": "How far may fires spread?",
        "chose": "By themselves over dry grass and woods, with the wind, with a limit per fire and per match, and a switch at setup",
        "instead_of": ["Only what is hit burns, as M21 had it", "No limit"],
        "why": "Markus asked for grass and bush fires. The limits and roads, water and dug strips keep one flamethrower from deciding a match.",
    },
    {
        "date": "2026-12-27", "job": "U28", "question": "Do units fire flares by themselves?",
        "chose": "Yes, unless the player tells them to hold flares",
        "instead_of": ["Only by order"],
        "why": "Markus asked for units that use them when in trouble or on guard. Holding them keeps ambushes possible, since a flare shows its owner too.",
    },
    {
        "date": "2026-12-27", "job": "C18", "question": "Who has poison gas?",
        "chose": "The Front's rocket, Geneva's mortar and hazmat troopers, and accidents at crystal stores of every side. Not the UN",
        "instead_of": ["Every side", "Only the superweapon"],
        "why": "These units and buildings already have it in the 1950s lists, and the UN of the story stands for protecting people.",
    },
    {
        "date": "2026-12-27", "job": "C19", "question": "How deadly is a gas leak, and can a player do something about it?",
        "chose": "It kills an unprotected soldier in about 8 seconds, after a 10 second warning, and running sideways saves him",
        "instead_of": ["It only hurts", "It kills at once without warning"],
        "why": "Markus wants it to seriously injure or kill. The warning and the way out make it something to play around, not bad luck.",
    },
    {
        "date": "2026-12-27", "job": "C20", "question": "Can fire destroy a building by itself?",
        "chose": "Wood and brick yes, if nobody puts it out. Concrete and steel only stop working until the fire is out",
        "instead_of": ["Every building burns down", "Fire is only a picture"],
        "why": "A base of concrete doesn't vanish because of one fire, but towns, timber yards and fuel depots are really in danger.",
    },
    {
        "date": "2026-12-27", "job": "U29", "question": "What can a civilian airport not do for military planes?",
        "chose": "It fuels and repairs them at half speed, but loads no weapons and builds no planes",
        "instead_of": ["Everything that an own airfield does"],
        "why": "Markus asked for fuel and repairs. Without a difference nobody would build an airfield of his own.",
    },
    {
        "date": "2026-12-27", "job": "TW02", "question": "Are townspeople units, or only decoration?",
        "chose": "Between the two: nobody commands them and they block nobody, but shelling a street costs the town residents and trust",
        "instead_of": ["Full units", "Only decoration without any effect"],
        "why": "Hundreds of full units would slow a match, and people who don't matter would make protecting a town pointless.",
    },
    {
        "date": "2026-12-27", "job": "TW05", "question": "Can a player's own vehicles have car accidents?",
        "chose": "No, only civilian cars",
        "instead_of": ["Yes, rarely"],
        "why": "Losing a truck to chance in a long match feels unfair, and players would take it for a fault.",
    },
    {
        "date": "2026-12-27", "job": "TW11", "question": "Does every side do liaison, propaganda and advertising, or one each?",
        "chose": "One each: the UN liaison, the Front propaganda, Geneva advertising, each with a building and an unarmed soldier",
        "instead_of": ["All three for every side", "One shared unit for all sides"],
        "why": "It fits the story: the UN's 'Everyone is important', the Front that is heroes to its own people, and Geneva's 'Free power for all'. Markus also chose big gaps between the sides on purpose.",
    },
    {
        "date": "2026-12-27", "job": "TW09", "question": "What happens when a player ignores a town that asks for help?",
        "chose": "Little or nothing: helping earns trust, ignoring hardly costs any",
        "instead_of": ["Losing a lot of trust"],
        "why": "In a match of two hours, requests that punish would pull the player away from the war all the time.",
    },
    {
        "date": "2026-12-27", "job": "M35", "question": "How dangerous are wild animals to an army?",
        "chose": "Dangerous for one or two soldiers alone, driven off by four together, by engines, fire and shots; off or few can be chosen at setup",
        "instead_of": ["As strong as units of an army", "Only for show"],
        "why": "Realistic, and scouts and lone guards get a reason to be careful, without animals deciding a match.",
    },
    {
        "date": "2026-12-27", "job": "M37", "question": "Where do alligators and panthers live, when maps are temperate, desert or winter?",
        "chose": "A new wetland and jungle region",
        "instead_of": ["Leave them out", "Put them on temperate maps"],
        "why": "Markus asked for the animals and for what is appropriate to each region.",
    },
    {
        "date": "2026-12-27", "job": "C23", "question": "How long does a broken pipeline burn?",
        "chose": "As long as diesel comes: it shuts itself after 20 seconds, or at once when the player stops the line",
        "instead_of": ["Until the whole stock is gone", "A short flame that only looks like fire"],
        "why": "It costs something and spreads fire, but one unseen shot doesn't empty a base.",
    },
    {
        "date": "2026-12-27", "job": "WL11", "question": "What can a player do with prisoners?",
        "chose": "Guard and feed, swap or let go; no option to harm them",
        "instead_of": ["Everything, with a heavy penalty", "Prisoners just disappear"],
        "why": "It fits a game where no side is the villain, and gives mercy a use.",
    },
    {
        "date": "2026-12-27", "job": "WL15", "question": "Do thirst and breakdowns need attention from the player?",
        "chose": "Hardly: units look after themselves near a base, a town or a truck, and one switch at setup turns them off with fuel",
        "instead_of": ["The player gives every order for it"],
        "why": "A match lasts two hours or more, and there is already much to watch.",
    },
    {
        "date": "2026-12-27", "job": "PL01", "question": "Does pollution need more bars and numbers on the screen?",
        "chose": "No: the smog icon stays the only one, with a map view and plain sentences",
        "instead_of": ["A bar each for air, water, ground and warmth"],
        "why": "Markus asked for a top bar that takes up less room.",
    },
    {
        "date": "2026-12-27", "job": "PL08", "question": "How can global warming matter in a match of two hours?",
        "chose": "A little in very long and dirty matches, much more between matches and from the 1950s to 2050",
        "instead_of": ["Leave it out", "Strong effects in every match"],
        "why": "It stays believable, and gives the two wars a link that the player caused.",
    },
    {
        "date": "2026-12-27", "job": "PL05", "question": "Can the towns' council forbid a player to pollute?",
        "chose": "No, breaking a rule costs trust, volunteers and trade",
        "instead_of": ["Buildings are switched off", "Votes only for show"],
        "why": "The player keeps the choice and carries what follows, which is the theme of the story: who decides for everyone.",
    },
    {
        "date": "2026-12-27", "job": "EC33", "question": "How do reclamation vehicles differ from the salvage that was already planned?",
        "chose": "A new vehicle for each side that clears whole battlefields like a harvester; soldiers and the Recovery Tank still strip or tow single wrecks",
        "instead_of": ["Give the job to the Recovery Tank", "One shared vehicle for all sides"],
        "why": "Markus asked for vehicles that do this, and the sides should play differently.",
    },
    {
        "date": "2026-12-27", "job": "VO05", "question": "Are voices made beforehand or while playing?",
        "chose": "Beforehand, as files made with Gemini by Antigravity",
        "instead_of": ["Call Gemini while the match runs"],
        "why": "No key in the browser, no cost per player, no waiting, and it works without a network.",
    },
    {
        "date": "2026-12-27", "job": "CM11", "question": "How are campaign briefings, in-mission radio chatter and post-mission press reactions presented across both eras?",
        "chose": "C&C-inspired three-beat channel-surfing desk briefings (shortwave/SDR dial montage, second-person briefing with physical desk props, growMap seam zoom), a three-channel live in-mission radio strip ([COMMAND NET], [INTERCEPT], [PUBLIC WAVE]) and rival post-mission newspaper front pages with period ephemera and dynamic town-trust variants",
        "instead_of": ["Static single-voice text briefings only", "Single-faction news summaries without rival viewpoints"],
        "why": "Markus asked to use Command & Conquer games as inspiration for cutscenes, radio broadcasts and news articles while preserving Storyboard I and II's rule that no side sees the whole truth alone.",
    },
    {
        "date": "2026-12-27", "job": "CM08", "question": "How is the 1956-2050 century bridged, and which 1950s characters get names?",
        "chose": "Six archival interwar radio and press dispatches (1958 Ash Hearings, 1962 Lisbon Truce Article 19, 1974 Basel coat custom, 1984 Northern Grid Pact, 1998 Basel Acoustic Walkout, 2026 Winter Nationalisations firmware trap) in the Codex, while keeping the Young Chemist, Child from the Roof and Fisherman unnamed alongside named commanders, editors and broadcasters",
        "instead_of": ["Leave 1956-2050 as a single map time-lapse caption", "Retroactively name the Young Chemist and Child from the Roof"],
        "why": "Storyboard I explicitly keeps the Young Chemist unnamed; adding supporting named voices plus six short archival dispatches makes both wars' continuity tangible without contradicting canon.",
    },
    {
        "date": "2026-12-27", "job": "TW13", "question": "Should the game add lots of campaign characters or varied standard civilian archetypes?",
        "chose": "Both on one shared modular rig and voice-print kit: 24 standard civilian archetypes across 4 regions and 2 eras with deterministic (matchSeed, townId, residentIndex) variations, plus 57 campaign characters (34 First War in CM12/GV31, 23 Reclamation War in EX21 gated after QA11)",
        "instead_of": ["Campaign characters only, leaving town crowds uniform", "Generic civilian archetypes only, leaving campaign landmarks unpopulated"],
        "why": "One modular wardrobe rig (GV30) and voice matrix (VO07) serves both at low VRAM/download cost, keeping the Young Chemist, Child from the Roof and Fisherman unnamed per Storyboard I while making towns feel alive.",
    },
    {
        "date": "2026-12-27", "job": "VO07", "question": "How should every townsperson sound unique without blowing VO06's 15 MB voice-load cap?",
        "chose": "Six regional Gemini TTS accent families x 3 adult age timbres x 5 temperaments (light adult voices for schoolchildren) plus deterministic per-resident Web Audio voicePrint shaping (±60 cents pitch/formant, 0.94x-1.06x rate, pause trim, ±2.5 dB 2-band EQ tilt, matched AU14 murmur pitch)",
        "instead_of": ["Generate a separate full voice bank per resident", "Reuse identical unvaried voices across every neighbour"],
        "why": "Combines natural Gemini vocal diversity with zero download bloat and persistent per-resident vocal identity inside the -1.0 dBFS limiter.",
    },
    {
        "date": "2026-12-27", "job": "U31", "question": "What does a harvester do when it is shot at?",
        "chose": "It flees to the nearest guns of its side and returns 20 seconds after the last shot",
        "instead_of": ["Go on working until it is destroyed", "Only warn the player"],
        "why": "Matches last two hours over huge maps, so the player is often looking elsewhere. An order from the player still wins.",
    },
    {
        "date": "2026-12-27", "job": "U30", "question": "What does Stop do to a harvester?",
        "chose": "It parks until its next order",
        "instead_of": ["It goes back to work after a moment, as now"],
        "why": "Otherwise there is no way to keep one out of a battle.",
    },
    {
        "date": "2026-12-27", "job": "GV32", "question": "How is a full vehicle drawn?",
        "chose": "The empty vehicle once, and the load above it as a layer of its own in four steps",
        "instead_of": ["A whole set of pictures for each step", "Only empty and full"],
        "why": "A whole set for each step would multiply the memory, and weaker computers are already short of it.",
    },
    {
        "date": "2026-12-27", "job": "EC37", "question": "Do goods in a store go bad?",
        "chose": "No, resources only differ when they are carried, hit or seen",
        "instead_of": ["Food spoils and crystal decays with time"],
        "why": "Matches last two hours. Goods that go bad would be a chore that nobody asked for.",
    },
    {
        "date": "2026-12-27", "job": "GV44", "question": "Do 1950s nurses wear scrubs?",
        "chose": "Plain cotton ones in the operating theatre, dress, apron and cap on the ward, and coloured scrubs everywhere in 2050",
        "instead_of": ["Coloured scrubs for everybody in both eras"],
        "why": "Markus asked for scrubs and also for the look of the time; this gives both.",
    },
    {
        "date": "2026-12-27", "job": "TW16", "question": "Can civil aircraft be shot down?",
        "chose": "Yes, but only on purpose, after a warning, and it costs trust in every town",
        "instead_of": ["They can't be hit at all", "Guns shoot at them like at any other aircraft"],
        "why": "It is the rule that fire engines and towns already have.",
    },
    {
        "date": "2026-12-28", "job": "TW18", "question": "Who plays the civilian side?",
        "chose": "The computer, in every match; a person can take the seat once GM18 is built",
        "instead_of": ["Only a person", "Only the computer"],
        "why": "Markus wrote \"player\" in quotation marks. Orders go through the same commands as a player's, so both work.",
    },
    {
        "date": "2026-12-28", "job": "TW18", "question": "Can the civilian side fight or win?",
        "chose": "No. It builds, protects its people and bargains",
        "instead_of": ["It raises a militia and can win by survival"],
        "why": "Towns are neutral in the story and in the rules so far, and volunteers for a trusted side exist already (GM11).",
    },
    {
        "date": "2026-12-28", "job": "EC38", "question": "How much smog should one base make?",
        "chose": "About 15 of 100 on the smallest map; haze from three bases, acid smog from five, and it clears in about 20 minutes",
        "instead_of": ["Smog that only ever rises", "No damage from smog at all"],
        "why": "Matches last two hours or more, so smog has to stop somewhere. Buildings keep at least 65% of their health.",
    },
    {
        "date": "2026-12-28", "job": "M41", "question": "Are generated maps still mirrored?",
        "chose": "No. Starts are fair by measured distances and amounts; mirrored maps stay as an option",
        "instead_of": ["Keep mirrored maps", "Mirror only two ways"],
        "why": "A mirrored map is easy to make fair, but nobody believes it is a place.",
    },
    {
        "date": "2026-12-28", "job": "GM19", "question": "What happens when two players choose the same faction?",
        "chose": "It is allowed, and each is a side of its own",
        "instead_of": ["Forbid it at setup, which limits a match to three players", "Leave it as it is"],
        "why": "The setup screen offers 8 players and there are three factions. It is placed near the front of the queue because it breaks skirmish matches today.",
    },
    {
        "date": "2026-12-28", "job": "CM13", "question": "How does difficulty work in campaigns?",
        "chose": "The four levels of skirmish, chosen at the start and changeable between missions; story, goals and unit strength stay the same",
        "instead_of": ["One fixed difficulty", "Weaker or stronger units by level"],
        "why": "One meaning of each level in the whole game, and nobody gets stuck in a campaign.",
    },
    {
        "date": "2026-12-28", "job": "MP13", "question": "Can computer players join online matches?",
        "chose": "Yes, in any open slot, each with its own level",
        "instead_of": ["Only people online"],
        "why": "Friends can play together against the computer. The level applies to computer players only; people get no handicap.",
    },
    {
        "date": "2026-12-28", "job": "U39", "question": "Which roofs can soldiers go up on?",
        "chose": "Flat, solid ones, civilian and a side's own; never mosques, churches, hospitals, tiled roofs, domes or tents",
        "instead_of": ["Every building", "Only bunkers and towers"],
        "why": "Markus asked for some buildings. The player can see from the picture which ones, and places of faith and medicine stay out of the war.",
    },
    {
        "date": "2026-12-28", "job": "U39", "question": "What is the roof good for beside the inside of a building?",
        "chose": "More sight and range, but little cover and none from above",
        "instead_of": ["The same cover as inside", "Sight only"],
        "why": "Then going in or going up is a real choice.",
    },
    {
        "date": "2026-12-28", "job": "UI13", "question": "Does the cursor job wait for new drawings?",
        "chose": "No. It uses the 25 that are drawn, and nine more follow in GU-CURSORS and UI40",
        "instead_of": ["Wait for GU-CURSORS as before"],
        "why": "Markus sees none today, and the approved drawings only have to be connected.",
    },
    {
        "date": "2026-12-28", "job": "TW23", "question": "Is a packed bazaar street one large picture or many houses?",
        "chose": "Many small houses that share walls, each a building of its own",
        "instead_of": ["One large picture per block", "Single houses with gaps, as in the plan so far"],
        "why": "Every street looks different, houses can be damaged and entered one by one, and lanes can bend and climb.",
    },
    {
        "date": "2026-12-28", "job": "U40", "question": "How does a player see soldiers between tall houses?",
        "chose": "Houses in front turn see-through where the player's soldiers are",
        "instead_of": ["Only low houses beside lanes", "Only an outline of the soldier through the wall"],
        "why": "The houses may stand high and close, as Markus asked, and the lane stays playable.",
    },
    {
        "date": "2026-12-28", "job": "CV32", "question": "How do many different houses come from one model?",
        "chose": "Shapes and roofs are drawn from recipes, colours are painted by the game",
        "instead_of": ["Draw every colour as a picture of its own", "Draw variants by hand per row"],
        "why": "A roof changes the outline and has to be drawn, but a colour doesn't, so 12 pictures give over 100 looks without more memory.",
    },
    {
        "date": "2026-12-28", "job": "B26", "question": "Are staff units with a price, or people who come with the building?",
        "chose": "People who come with the building, free, not commanded and not counted",
        "instead_of": ["Workers a player trains and assigns", "Only pictures painted on the building"],
        "why": "Markus wrote that they appear automatically. They bring a base to life without more to manage.",
    },
    {
        "date": "2026-12-28", "job": "B28", "question": "Does a building work slower when its staff are hit?",
        "chose": "No. New people come after two minutes; only damage, power, supplies and smog slow a building",
        "instead_of": ["Each person lost slows the building"],
        "why": "Otherwise players would hunt cooks and mechanics, and would have to watch every one of theirs.",
    },
    {
        "date": "2026-12-28", "job": "B28", "question": "Can the pair of guards at headquarters fight?",
        "chose": "Yes, a little: they spot saboteurs, warn, and shoot as one rifleman, but stay at the door",
        "instead_of": ["Only for show", "Full units that can be sent away"],
        "why": "Guards who watch a saboteur walk in would look wrong, and every side has the same pair.",
    },
    {
        "date": "2026-12-28", "job": "M44", "question": "May tanks crush everything small in a town?",
        "chose": "Yes, for a little trust, except gravestones, monuments and places of worship, which they drive round",
        "instead_of": ["Everything without a price", "Small things block vehicles"],
        "why": "Markus asked for fences that tanks crush. A small price keeps villages worth sparing.",
    },
    {
        "date": "2026-12-28", "job": "EC45", "question": "How does Geneva give a town street lights?",
        "chose": "An offer that costs Geneva copper and steel, put up by fitters, under the same contract and bill as its power",
        "instead_of": ["Lights appear by themselves with Geneva's power", "A building the player places in the town"],
        "why": "It follows the story's free light that later costs money, and gives the others something to stop or copy.",
    },
]

# ---------------------------------------------------------------- What queue_tool.py offers
# Groups in the order they are offered, tier by tier. "*" stands for every group not named. Inside a tier, rows that
# free the most other rows come first. Markus chose this order on 24 Dec 2026; only he changes it.
# What Claude sessions may take (Markus, 26 Dec 2026): engine and gameplay mechanics, never units, buildings or their art and stats.
# `queue_tool.py next --mechanics` offers only these groups.
MECHANICS = ["Engine", "Map", "Unit behaviour", "Combat", "Economy", "Base building", "Game modes", "Campaign", "Fog of war",
             "AI opponent", "Performance"]

PRIORITY = [
    ["Design system", "Engine", "Map"],
    ["*"],
    ["Foundation", "Multiplayer", "Unit learning (ML)", "Ollama advisor", "2050 expansion", "Release"],
]

# Rows that come before everything else, in this order, each with the open rows it waits for. Markus, 27 Dec 2026, on the
# reviews of what is built inefficiently or unbelievably: "queue all issues found and make it a priority to apply queue changes".
# A row drops out by itself once it is done.

# Markus, 28 Dec 2026: "do we have difficulty settings for all game modes?" Only skirmish had them. Seen in real matches of that day.
J("GM19", "Several players can choose the same faction", "Game modes", "src/game, src/ecs, src/ai, src/ui, src/scenes", "L", ["UI08", "AI18"],
  read=["src/ai/SkirmishMatchAI.js", "src/ui/skirmishSetupModel.js", "src/scenes/GameScene.js", "src/game/matchState.js"],
  goal="Every player in a match is a side of its own, whichever faction they chose. The setup screen offers 8 players, but there are three factions and the match tells sides apart by faction. Seen on 28 Dec 2026: an opponent with your faction never becomes an opponent, whatever its level, and its builder, mine and truck are created as yours. Two opponents with one faction become one side, run at the level of the first (Easy and Brutal together played as one Easy).",
  do=["Give every player an id of its own. Owner, stock, power, sight, tech, orders, winning and losing go by that id; the faction only decides what a player can build and how it looks.",
      "Teams decide who is an enemy, also between two players with the same faction. Units show the player's colour.",
      "Each computer player gets its own `SkirmishMatchAI` controller at its own level.",
      "Older saves load: a side that was saved by faction becomes the player with that faction."],
  gate="Real `GameScene` matches without drawing: you against your own faction at Brutal, and Easy and Brutal with one faction. Each has its own units, stock and level, each builds, and beating one doesn't beat the other. 8 players with random factions; older saves; same seed, same result. Screenshot of two players with one faction in two colours.")
J("M42", "A working opponent in matches from the map editor", "Map", "src/editor, src/scenes/menuScenes.js", "S", ["M10", "AI18"],
  read=["src/scenes/menuScenes.js", "src/editor/MapEditorScreen.js", "src/ui/skirmishSetupModel.js"], decisions=["Q25"],
  goal="A map can be tried against somebody. Today Play in the editor starts a match without a list of players: the enemy gets a builder, a mine and a truck, and nobody gives them orders (seen on 28 Dec 2026: no order in 4 minutes).",
  do=["Play asks for your faction and for the level of the opponents: Easy, Normal, Hard, Brutal, or none for a quiet look at the map. It remembers the last choice; Normal at first.",
      "It hands over the same list of players as the skirmish setup does, one for each start. Until GM19 is done, no two players get the same faction, so at most two opponents play.",
      "Leaving the match goes on working as before."],
  gate="Tests: the chosen level reaches the match, the opponent builds within 4 minutes, `none` starts without one. Screenshot of the choice.")
J("CM13", "Difficulty for campaigns", "Campaign", "src/campaign, src/ui, public/assets/data", "M", ["CM04", "AI07"],
  read=["src/ai/difficulty/AIDifficulty.js", "docs/expansion-2050/campaign-scripts-1950-first-war.md"], decisions=["Q25", "Q60"],
  goal="A player chooses how hard a campaign is. Used by the First War campaigns and later by those of 2050.",
  do=["Easy, Normal, Hard or Brutal when a campaign starts, Normal at first. It can be changed between missions and when a lost mission starts again. The save keeps it, and the mission list shows the level each mission was won at.",
      "Computer players in a mission play at that level by the rules of AI07, with Brutal's extra goods.",
      "A mission file can give a number per level for what is scripted: size and time of attacks, time limits, starting goods. What it leaves out comes from one shared table in `rules.json`.",
      "The story, the goals and the health and damage of units are the same at every level."],
  gate="Tests: the level reaches computer players and scripted attacks, a change between missions, saves, a mission file without numbers. The CM03 test mission at all four levels, with a table of enemy units over time. Screenshot of the choice.")
J("MP13", "Computer players with levels in online matches", "Multiplayer", "game-server, src/net, src/ai, src/ui", "M", ["MP03", "MP04", "AI07", "GM19"],
  read=["src/ui/skirmishSetupModel.js", "src/ai/SkirmishMatchAI.js", "src/ai/difficulty/AIDifficulty.js"], decisions=["Q25", "Q32"],
  goal="Friends can play together against the computer, or fill empty places with it.",
  do=["The host can put a computer player in any open slot, with faction, colour, team and level as in skirmish. Everyone in the lobby sees it, and someone who joins can take its place before the start.",
      "Computer players run the same on every computer from the match seed and the match step, so no extra orders go over the network and lockstep holds.",
      "They stay in saved matches (MP11) and go on when a person drops out."],
  gate="Two headless clients play together against an Easy and a Brutal computer player for 15 minutes with the same state hash throughout, and once more after reconnecting. Screenshot of the lobby.")

FIRST = ["GM02", "UI13", "EC23", "GM19", "EC39", "AI30", "B15", "B16", "C06", "C15", "C22", "U34", "U36", "C25", "C26", "B18", "B19", "B20", "U22", "U37", "B21", "U23", "B22", "U38", "P10", "M41", "U07", "M29", "M30", "P08", "CM02", "P09", "E11", "RA04", "RA03",
         "RA10", "FW02", "M40", "GA-U22", "GA-U23", "UI28", "UI29", "UI34", "F23", "EC40", "F20", "F24"]

# 1950s drawings go by tier for all three sides, tier 1 first (Markus, 27 Dec 2026, on a card). Row id -> tier.
SHARED_TIER = {"food-harvester": 1, "mine-truck": 1, "mobile-mine": 1, "supply-truck": 1, "gunboat": 1, "landing-craft": 1, "oil-rig": 2,
               "offshore-oil-rig": 3, "tanker-barge": 3, "frigate": 3, "cruiser": 4, "aircraft-carrier": 4, "substation": 2, "pylon": 2,
               "train": 1, "rail-station": 1}
DRAW_TIER = {f"G{f}-{kind}{i:02d}": entry["tier"] for kind, lists in (("V", UNITS_1950), ("W", BUILDINGS_1950)) for f in "ABC"
             for i, entry in enumerate(lists[f], 1) if entry}
DRAW_TIER.update({f"G{f}-{kind}{i:02d}": SHARED_TIER[entry[0]] for kind, lists in (("U", FACTION_UNITS), ("B", FACTION_BUILDINGS)) for f in "ABC"
                  for i, entry in enumerate(lists[f], 1) if entry and entry[0] in SHARED_TIER})
DRAW_TIER.update(_TIER_2050)

# Rows not to offer yet: "E05": {"reason": "why, with PR links", "until": "E04"}. The hold ends by itself when the
# `until` row is done; with "until": None it stays until someone removes the entry. Use it when a row was handed back
# twice for the same reason.
HOLDS = {}

# Rows finished without a job PR of their own: "DS-OK": "Markus signed off on <date>, <where>".
CLOSED = {
    "EC38": "PR #494",
    "F22": "PR #494",
    # Built together for "please also add sound track and sound effect generation" (Markus, 27 Dec 2026).
    **dict.fromkeys(["AU02", "AU03", "AU06", "AU07"], "the PR \"AU02, AU03, AU06, AU07: Soundtrack and sound effects\""),
    "DS-OK": "Markus signed off on 26 Dec 2026, on a decision card in the project thread \"Do all design system rows\"",
    # The 13 below were built together in PR #53, merged on Markus's word.
    "DS07": "PR #53",
    "DS08": "PR #53",
    "DS09": "PR #53",
    "DS10": "PR #53",
    "DS12": "PR #53",
    "DS14": "PR #53",
    "DS15": "PR #53",
    "DS16": "PR #53",
    "DS17": "PR #53",
    "DS21": "PR #53",
    "DS24": "PR #53",
    "DS25": "PR #53",
    "DS26": "PR #53",
    # Built in project threads, whose pull requests come from claude/ branches
    "U03": "PR \"U03: Pathfinding by vehicle width, shared group routes and sector planning\"",
    "LM02": "PR \"LM02: Grow a map on any side\"",
    "LM01": "PR \"LM01: Very large maps\"",
    "M14": "PR \"M14: Draw the real terrain tiles in matches\"",
    "F14": "PR \"F14, F15: Vite 8, coverage off by default, unused packages out\"",
    "F15": "PR \"F14, F15: Vite 8, coverage off by default, unused packages out\"",
    "C05": "Area damage and friendly fire, built on a project thread's claude/ branch",
    "EC18": "PR \"EC18, EC20, EC19: Mining, hauling and harvesting run in a match\"",
    "EC20": "PR \"EC18, EC20, EC19: Mining, hauling and harvesting run in a match\"",
    "EC19": "PR \"EC18, EC20, EC19: Mining, hauling and harvesting run in a match\"",
    "U06": "Built in the project thread \"Stop units overlapping\", from a claude/ branch",
    "F18": "PR \"Two eras: 1950s unit list from the story, and Cherenkovite instead of Tiberium\"",
    "FU01": "Built in the project thread \"Add vehicle fuel and resupply\", from a claude/ branch",
    "SZ05": "Built in the project thread \"Give big vehicles their real size\", from a claude/ branch",
    "EC21": "Built in the project thread \"Add power range and transport networks\", from a claude/ branch",
    "EC22": "Built in the project thread \"Add power range and transport networks\", from a claude/ branch",
    "P02": "PR \"P02: Load only the art a match can show\"",
    "C17": "PR \"C17, B03, EC06: Shots, explosions, building stages, damage and selling in a match\"",
    "B03": "PR \"C17, B03, EC06: Shots, explosions, building stages, damage and selling in a match\"",
    "EC06": "PR \"C17, B03, EC06: Shots, explosions, building stages, damage and selling in a match\"",
    "C08": "PR \"C08: Repair buildings and vehicles\"",
    "EC14": "Farms with herds that walk, breed and are hunted",
    "GV12": "PR \"GV12: Realistic explosions, fire and smoke, in many versions\"",
    "GV13": "PR \"GV13: Realistic gun flashes, shells and rockets\"",
    "AI18": "the PR \"AI18, M28: The computer player attacks, and units go behind buildings and trees\"",
    "M28": "the PR \"AI18, M28: The computer player attacks, and units go behind buildings and trees\"",
    "U27": "the PR \"U27: Vehicles turn, speed up and brake\"",
    "M12": "Built in the project thread \"Stop terrain and trees looking repeated\", from a claude/ branch",
}
