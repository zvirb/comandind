# Weather

Weather comes and goes during a skirmish. It changes how far everyone sees, how fast vehicles drive and what can fly, and it treats all sides alike. Numbers are in `weather` of `public/assets/data/rules.json`, the plan is in `src/map/weather.js`, the effects are brought into the match by `src/ecs/WeatherSystem.js`.

| Weather | Where | What it does |
|---|---|---|
| Overcast | everywhere | Nothing by day. At night no moonlight |
| Rain | temperate, wetland | Ground gets wet within a minute, and vehicles churn it to mud. Crystal grows half as fast again. Fires and gas die down. No moonlight |
| Snow | winter | Wheels drive a fifth slower and burn a quarter more fuel, tracks about a tenth of both. Trains run as always. Covers tracks. No moonlight |
| Sandstorm | desert | Everyone sees half as far. No aircraft takes off, and those in the air turn back; no air drops, and the atomic bomber waits and stays ready. Strong wind. No moonlight |

- **When.** At most one spell in each 8 minutes, two to four minutes long, and none in the first three minutes. Which spell comes and when follows from the map's seed alone, so the same map has the same weather every time.
- **Forecast.** The top bar names the weather, and up to three minutes ahead also what comes next and when, in yellow. Point at it to read what it does.
- **On the radio.** Planned (`AU44`): hosts of [local stations](local-radio.md) mention the weather before it comes, with a caption.
- **On or off.** "Weather" at match setup, on at first. Campaign missions have none.
- **For builders.** A system that wants to know asks `world.getWeather().effects` for one number: `speed` and `burn` by movement class, `sight`, `rain`, `snow`, `overcast`, `grounded`, `crystalGrowth`, `windMin`. It writes no weather rules of its own.
- **To try it.** In the cheat console: `weather rain`, `weather auto`, `weather off`.
