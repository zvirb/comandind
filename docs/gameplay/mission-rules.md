# Mission rules

Written from [lessons-from-reviews.md](lessons-from-reviews.md) before the twelve First Cherenkovite War missions (`CM05`–`CM07`) are scripted. Eight of the twenty-six strategy games reviewed were marked down for blind ambushes, missions ending before the player was ready, or no way to save on the way.

Every campaign mission file (`CM03`, validated by `src/data/schemas/mission.schema.json`) keeps the rules on this page and must pass `checkMissionRules` in `src/campaign/missionRulesChecker.js`.

## The rules

1. **No loss the player couldn't see coming (`attack-warning`).**
   Every scripted enemy attack wave or raid is announced by sight, sound, or radio at least **60 seconds** before it strikes. Timer attacks set `warningSeconds >= 60`, non-empty `warningMessage`, and `trigger.atSeconds >= warningSeconds`. Area or goal-triggered attacks set `delayAfterWarning: true` so the warning runs for the full 60 seconds before the attackers spawn or move.

2. **Every goal says what, where, and why (`goal-text-and-place`).**
   Each goal includes clear `what`, `where`, and `why` text and points to a real place or thing: a map `area`, `targetType`, `targetSide`, `resource` (for `gather`), or a `targetTag` placed by `spawns`, `startingUnits`, `startingBuildings`, `replacements`, or a scripted event.

3. **At least two ways to reach each main goal (`goal-two-ways`).**
   Every required (`!optional`) goal lists at least **two** distinct approaches in `approaches` (for example, pushing along the main road with armour or flanking with infantry or raiders).

4. **Automatic save at every new goal, and saving at any time (`saves`).**
   `autosaveOnGoal: true` writes a checkpoint whenever a goal completes or a hidden follow-up goal opens. Manual saving stays open at any time (`allowSaveAnytime` is never `false`).

5. **The last goal asks before ending the mission (`finish-choice`).**
   Because your base carries over into the next mission (`CM01`), completing the final required goal never cuts the mission off automatically when `confirmBeforeFinish: true`. The player gets two choices: **Finish now** and **Look after my base first**. Choosing **Look after my base first** pauses victory (and ignores mission time-limit defeat) so you can repair buildings, harvest crystal, or rebuild walls until you click **Finish now**.

6. **After two losses at the same place, offer a hint and a lower level (`loss-hint`).**
   Every required goal (or the mission itself) carries a tactical `hint`. When the player loses twice at the same mission/goal, the Defeat screen shows the hint and offers a one-click option to lower the campaign difficulty (`Brutal -> Hard -> Normal -> Easy`, `CM13`) from there on. Winning the mission clears its loss counters.

7. **One or two new things, tried before they are needed (`new-things-count`, `try-before-needed`).**
   Each mission lists **1 or 2** unique items in `introduces`. The first scripted enemy attack arrives no earlier than **120 seconds** (or `practiceWindowSeconds + 60` when set), leaving at least 60 seconds of quiet trial before the 60-second attack warning window. If a timed event introduces something mid-mission via `unlocks`, any timed enemy attack at or after that event must wait at least **60 seconds** after the unlock.

## Across water (`CM15` hook)

When a future mission sets `join: "water"` between the old base and the new ground (`CM15`, [across-the-water.md](across-the-water.md)):

- The first sea crossing of each campaign is not shot at.
- A failed landing costs time and material, never the mission.
- The briefing shows the sea and the beaches known so far.

## Summary table

| Rule ID | Mission JSON fields | Checker check | Runtime behavior |
| --- | --- | --- | --- |
| `attack-warning` | `events[].warningSeconds`, `warningMessage`, `trigger.atSeconds`, `delayAfterWarning` | `warningSeconds >= 60`, non-empty message, timer `atSeconds >= warningSeconds` or `delayAfterWarning: true` | `MissionRuntime` emits `[Warning]` message 60 s ahead and delays `delayAfterWarning` spawns/attacks |
| `goal-text-and-place` | `goals[].what`, `where`, `why`, `area` / `targetTag` / `targetType` / `targetSide` / `resource` | Non-empty text (`>= 5` chars) and valid place/target tag | Briefing and HUD show goal text; `targetTag` matches live entities |
| `goal-two-ways` | `goals[].approaches` | Required goals list `>= 2` distinct strings (`>= 5` chars) | Available as alternate plans and fallback loss hints |
| `saves` | `autosaveOnGoal`, `allowSaveAnytime` | `autosaveOnGoal === true` and `allowSaveAnytime !== false` | `MissionRuntime` triggers `onAutosave` on goal completion/reveal; manual saves stay open |
| `finish-choice` | `confirmBeforeFinish`, `allowNoBase` | `confirmBeforeFinish === true` unless `allowNoBase: true` | `GameScene` displays **Finish now** and **Look after my base first** before ending |
| `loss-hint` | `goals[].hint` or `hint` | Every required goal (or mission) has a hint (`>= 10` chars) | `campaignStore` tracks `lossCountsByPlace`; `ResultsScreen` shows hint and lower-level button at 2+ losses |
| `new-things-count` | `introduces` | `1..2` unique non-empty strings | Documented on mission card and briefing |
| `try-before-needed` | `practiceWindowSeconds`, `events[].unlocks`, `trigger.atSeconds` | Timed attacks at `>= 120 s` (or `practiceWindowSeconds + 60`) and `>= 60 s` after `unlocks` | Gives players a safe minute to try new units/buildings before contact |
