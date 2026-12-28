# Campaign and match certification

These are acceptance criteria for queued work. A generated tracker proves only that the dependency graph is valid.

## Which build passes

R10 runs the classic checks below against a production build. R12 repeats them and adds the 2050 cases. Record commit, rules hash, era, scenario, seed, difficulty, input log and first failing tick locally. Missing, skipped, stale or wrong-era evidence fails the relevant gate. Keep the preview and manual tag decisions in [Q84 and Q85](decisions.md).

## One event, three witnesses (CM09, QA11, QA18)

Use [Storyboard I, panels 5.1 and 5.2](../expansion-2050/storyboard-1950-first-war.md) as the clock. Times mark the start of a beat. Simulation events drive dialogue, captions and objectives even with audio muted.

| UTC on 7 May 1956 | World event | What the player can know or do |
|---|---|---|
| 04:00:00 | Geneva reaches full load after the override. | Resolve Geneva's defence objective. Its subsequent scripted losses cannot reverse victory. |
| 04:00:12 | The valleys light up. The shutters remain closed. | UN spotter holds fire. The Front still holds both stations. Only Geneva sees the warning strip. |
| 04:01:05 | The Front can detonate both charges. | Require both stations. Resolve the Front's objective on detonation. Losing one beforehand must not trigger the success scene. |
| After detonation | Cooling fails, rings heat up and shutters open. | Require the open dome and spotter visibility before the UN fire cue. An early shot cannot count as the winning hit. |
| After shell flight | Impact breaks the hot rings. | Resolve the UN strike and play the flash once. Show only the player's newspaper until Geneva reveals the chain. |

Drive off-screen actions from the same sequence when another side is playable. Test each prerequisite missing and restored. Skipping a scene may advance presentation only. Never manufacture a successful player action.

Compare exact panel IDs from the two storyboards with the unlock manifests, namespaced by era. Treat IDs as strings. Across all First War routes expect 28, including the 1954 flashbacks 4.5b (Front) and 4.5c (UN). Test the allowed subset after each route. A second picture for 4.2 and three newspapers for 5.4 are variants. QA13 checks 19 further panels and both 4.4 ending cards after EX21 provides the cast.

## Interruptions (QA18 and QA14)

Run each campaign on Normal through three map expansions. At each boundary compare uninterrupted play with a fresh process restored from a save immediately before and after the transition. Replay identical commands to the same tick. Compare owner, translated base positions, damage, veteran rank, capped stockpile, objectives, rewards and unlocked media. Apply damage and carry-over once. Retry a loss on another difficulty and confirm previous medals and scripted outcomes survive. Exercise each difficulty on a mission with scripted overrides.

Repeat around the plunger, opening and impact. Include a skipped briefing and a reload during shell flight. A corrupt checkpoint must fail visibly without overwriting the last good save.

For [Storyboard II](../expansion-2050/storyboard-2050-reclamation-war.md), save on both sides of the Front mission 3 choice. On disclosure, check the loss of two towns' support and Battery One going silent. On silence, check full support and continued fire. Play the other two finales with each answer and with a clean profile (silence). A new Front run must replace the old choice. Verify the resulting table of participants and ending card, with the crater crystal dead in every case.

## Player ownership (QA17)

Use separate slot IDs for a human and two opponents of the same faction on Easy and Brutal. Repeat in skirmish, editor Play and a two-client lobby with AI. Include an allied pair and a hostile mirror. Exercise all eight slots in the soak. For editor Play verify the configured opponents actually issue orders.

Check starting assets, selection, spending, orders, diplomacy, fog under the chosen sharing rules, combat credit and elimination by slot. Attempt to order a hostile builder. It must stay put and its queue must remain unchanged. After an agreed multiplayer save, reconnect in reverse order and compare slot ownership, AI levels and state hashes before resuming. Compare again after the first command.

## Balance (QA03, R10, R12)

Use 25 fixed map seeds per era, each played twice with starting positions swapped and equal Normal AI settings. Assign 9, 8 and 8 seeds to the three distinct faction pairings. Include land and coastal or island maps in every pairing. Publish the schedule before tuning.

For each faction divide wins by its own starts (34, 34 and 32), counting draws as half a win and reporting them separately. A timeout or crash fails the run. Report matchup, terrain and spawn splits alongside the existing 45–55% aggregate target per faction. A passing sample is a regression check. It cannot establish balance for human players. Include lopsided seeds in the QA05 playtest checklist.
