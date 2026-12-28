// A small model of how a town grows, to check the first numbers of docs/gameplay/play-as-civilians.md.
// Run: node docs/gameplay/town-model.mjs   No randomness; one step is half a minute of match time.
// It is no game code: TW33 to TW40 build the real thing.
export const DAY = 24; // minutes of one day in the game (M16). For people it counts as eight years.
export const STEPS = ['Camp', 'Village', 'Small town', 'Big town', 'City'];
const BUILDINGS_FOR = [0, 8, 12, 20, 60];
const MOST = [16, 24, 36, 66, 90]; // above this a new home or works replaces the poorest one
const PEOPLE_FOR = [0, 24, 45, 100, 300];
const POINTS_FOR = [0, 8, 26, 70, 180]; // learning points for four of the plans of the step before
const ROOF = [5, 5, 5, 12, 30]; // people in a home, by step
const HOME = { cost: [2, 6, 8, 20, 45], time: [0.4, 1.5, 1.5, 2.5, 4] };
const WORKS = { jobs: [3, 4, 6, 10, 20], cost: [4, 8, 14, 30, 60], time: [1, 1.5, 2, 3, 5] };
const CARE = { jobs: [1, 2, 4, 6, 14], cost: [3, 8, 14, 30, 70], time: [0.5, 1.5, 2, 4, 5], reach: [25, 30, 45, 80, 200] };
const FARM = { jobs: 4, cost: 8, time: 1.5, food: [4, 4, 7, 11, 11] };
const GATHER = { jobs: 4, cost: 4, time: 1, material: 6 };
const MINE = { jobs: [0, 0, 12, 24, 24], cost: 24, time: 5, material: [0, 0, 20, 45, 45], most: [0, 0, 1, 1, 2] }; // the town's own mine (TW44)
const CREWS = [1, 1, 2, 3, 5];
const EAT = 0.04; // food per person per minute
const ROAD = [4, 6, 8, 16, 24]; // people a minute that road, bus or railway can bring
const BORN = (24.1 / 1000) * 8 / DAY, DIE = (9.6 / 1000) * 8 / DAY; // US rates of 1950, eight years a day

export function run({ homes = true, work = true, care = true, food = true, railway = true, roads = true, mine = false, births = true, arrivals = true, minutes = 150 } = {}) {
  const t = { child: 4, pupil: 3, adult: 12, old: 1 };
  const b = { home: [4, 0, 0, 0, 0], works: [], care: [], farm: 0, gather: 0, mine: 0 };
  let step = 0, material = 40, store = 40, points = 0, mood = 70, sites = [], born = 0, came = 0, left = 0, died = 0;
  const total = () => sum(b.home) + b.works.length + b.care.length + b.farm + b.gather + b.mine;
  const log = [], reached = [0];
  const sum = (a) => a.reduce((x, y) => x + y, 0);
  const dt = 0.5;
  for (let m = 0; m <= minutes; m += dt) {
    const people = t.child + t.pupil + t.adult + t.old;
    const beds = sum(b.home.map((n, i) => n * ROOF[i]));
    const jobs = sum(b.works.map((s) => WORKS.jobs[s])) + sum(b.care.map((s) => CARE.jobs[s])) + (b.farm * FARM.jobs) + (b.gather * GATHER.jobs) + (b.mine * MINE.jobs[step]);
    const staffed = Math.min(1, t.adult / Math.max(1, jobs));
    const grows = (b.farm * FARM.food[step] * staffed) + 0.6, eats = people * EAT;
    store = Math.max(0, Math.min(store + ((grows - eats) * dt), 40 + (people * 0.4)));
    const hungry = store <= 0 ? Math.max(0, 1 - (grows / eats)) : 0;
    const idle = Math.max(0, 1 - (jobs / Math.max(1, t.adult)));
    const roofless = Math.max(0, 1 - (beds / Math.max(1, people)));
    const cared = Math.min(1, sum(b.care.map((s) => CARE.reach[s])) / Math.max(1, people));
    const want = 100 - (60 * hungry) - (45 * idle) - (50 * roofless) - (45 * (1 - cared));
    mood += (want - mood) * 0.12 * dt;
    // money buys what the gatherers don't bring: a coin a minute for each worker who sells outside
    material += (((b.gather * GATHER.material) + (b.mine * MINE.material[step]) + (sum(b.works.map((s) => WORKS.jobs[s])) * 0.25) + (people * 0.03)) * staffed * dt);
    points += ((1 + (b.care.length * 0.25)) * dt);
    // people: born, grown up, died, arrived, left
    const nb = births ? people * BORN * (mood > 50 && !hungry ? 1 : 0.4) * dt : 0;
    const nd = people * DIE * (1 + (2 * hungry) + (1.5 * (1 - cared))) * dt;
    const up1 = t.child / DAY * dt, up2 = t.pupil / DAY * dt, up3 = t.adult / (6 * DAY) * dt;
    const road = !roads ? ROAD[0] : railway || step < 3 ? ROAD[step] : ROAD[2];
    const room = Math.max(0, beds - people), work4 = Math.max(0, jobs - t.adult);
    const pull = Math.max(0, Math.min(1, (mood - 45) / 30));
    const na = arrivals ? Math.min(room, road * dt * pull, Math.max(work4 / 0.55, 0.3 * dt)) : 0;
    const nl = people * (0.03 * Math.max(0, (50 - mood) / 50) + 0.05 * Math.max(0, idle - 0.1) + 0.05 * hungry) * dt;
    const s = (k) => t[k] / people;
    const gone = Object.fromEntries(Object.keys(t).map((k) => [k, s(k) * nl]));
    t.child += nb - up1 + (na * 0.2) - gone.child - (nd * 0.1);
    t.pupil += up1 - up2 + (na * 0.2) - gone.pupil;
    t.adult += up2 - up3 + (na * 0.55) - gone.adult - (nd * 0.2);
    t.old += up3 + (na * 0.05) - gone.old - (nd * 0.7);
    for (const k of Object.keys(t)) t[k] = Math.max(0, t[k]);
    born += nb; died += nd; came += na; left += nl;
    // building
    sites = sites.filter((x) => { x.time -= dt; if (x.time > 0) return true;
      if (x.kind === 'home') { b.home[x.step] += 1; const low = b.home.findIndex((n) => n > 0);
        if (low < x.step && total() > MOST[step]) b.home[low] -= 1; } else if (x.kind === 'works' || x.kind === 'care') { b[x.kind].push(x.step); b[x.kind].sort((p, q) => p - q);
        if (b[x.kind][0] < x.step && total() > MOST[step]) b[x.kind].shift(); } else b[x.kind] += 1; return false; });
    const soon = (k) => sites.filter((x) => x.kind === k).length;
    const count = sum(b.home) + b.works.length + b.care.length + b.farm + b.gather + b.mine + sites.length;
    const open = work4 + sum(sites.map((x) => (x.kind === 'works' ? WORKS.jobs[x.step] : x.kind === 'mine' ? MINE.jobs[x.step] : x.kind === 'farm' || x.kind === 'gather' ? 4 : 0)));
    const order = [];
    if (food && (b.farm + soon('farm')) * FARM.food[step] < eats * 1.3) order.push(['farm', FARM.cost, FARM.time]);
    if (b.gather + soon('gather') < [1, 2, 3, 5, 8][step]) order.push(['gather', GATHER.cost, GATHER.time]);
    if (mine && b.mine + soon('mine') < MINE.most[step]) order.push(['mine', MINE.cost, MINE.time]);
    if (care && cared < 1 && !soon('care')) order.push(['care', CARE.cost[step], CARE.time[step]]);
    if (homes && (total() < MOST[step] || b.home.slice(0, step).some((n) => n > 0)) && room + (soon('home') * ROOF[step]) < Math.max(ROOF[step], people * 0.08)) order.push(['home', HOME.cost[step], HOME.time[step]]);
    if (work && (total() < MOST[step] || (b.works[0] ?? step) < step) && open < Math.max(3, t.adult * 0.08)) order.push(['works', WORKS.cost[step], WORKS.time[step]]);
    if (homes && order.length === 0 && (total() < MOST[step] || b.home.slice(0, step).some((n) => n > 0))) order.push(['home', HOME.cost[step], HOME.time[step]]);
    for (const [kind, cost, time] of order) if (sites.length < CREWS[step] && material >= cost && (kind !== 'home' || room < people * 0.5 + 8)) { material -= cost; sites.push({ kind, time, step }); }
    if (step < 4 && count - sites.length >= BUILDINGS_FOR[step + 1] && people >= PEOPLE_FOR[step + 1] && points >= POINTS_FOR[step + 1]) { step += 1; reached[step] = m; }
    if (Number.isInteger(m)) log.push({ m, people: Math.round(people), step, mood: Math.round(mood), idle: Math.round(idle * 100), buildings: count - sites.length, homes: sum(b.home), farms: b.farm, works: b.works.length, care: b.care.length, gather: b.gather, mines: b.mine, workers: Math.round(t.adult), material: Math.round(material) });
    if (people < 1) break;
  }
  return { log, reached, born: Math.round(born), came: Math.round(came), left: Math.round(left), died: Math.round(died) };
}

if (typeof process !== 'undefined' && process.argv[1]?.endsWith('town-model.mjs')) {
  const cases = { 'All in balance': {}, 'Homes, but no work': { work: false }, 'Work, but no doctor or school': { care: false }, 'No fields': { food: false }, 'No railway': { railway: false }, 'Only cart tracks': { roads: false }, 'With a mine of its own': { mine: true }, 'Births only, nobody arrives': { arrivals: false } };
  for (const [name, set] of Object.entries(cases)) {
    const r = run(set), at = (m) => r.log.find((x) => x.m === m)?.people ?? 0, end = r.log.at(-1);
    console.log(name.padEnd(30), 'people at 15/30/60/90/120/150:', [15, 30, 60, 90, 120, 150].map(at).join(' '), '| steps at', r.reached.map((x) => Math.round(x)).join(' '), '| born', r.born, 'came', r.came, 'left', r.left, 'died', r.died, '| end', JSON.stringify(end));
  }
}
