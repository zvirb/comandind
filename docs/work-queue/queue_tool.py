#!/usr/bin/env python3
"""Find, claim and measure queue work. A row's state comes from GitHub, never from a copy.

  python3 docs/work-queue/queue_tool.py next              the row(s) to take now
  python3 docs/work-queue/queue_tool.py next --mechanics  the same, engine and gameplay mechanics only: for Claude sessions
  python3 docs/work-queue/queue_tool.py claim E01 --run "worker 3pm"
  python3 docs/work-queue/queue_tool.py show E01          one row's full prompt with Markus's answers
  python3 docs/work-queue/queue_tool.py release E01       give back a claim that holds no work yet
  python3 docs/work-queue/queue_tool.py status            counts, live and dead claims, rows that free the most
  python3 docs/work-queue/queue_tool.py stats --days 7    finished, added, handed back, waiting times

Exit codes: 0 done, 1 nothing to take or claim refused, 2 the state could not be read (never guess it).
"""
import argparse, collections, datetime as dt, json, pathlib, re, subprocess, sys, urllib.request
from zoneinfo import ZoneInfo

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import queue_data  # noqa: E402

REPO = "zvirb/comandind"
DEAD_HOURS = 6        # a claim with no PR and no push for this long is dead
MAX_OPEN_PRS = 6      # job PRs not yet merged; those waiting for Markus's approval don't count
MAX_TRAIN = 8


class StateError(Exception):
    pass


# ---------------------------------------------------------------- reading GitHub
def git(*args, cwd=None):
    r = subprocess.run(["git", *args], cwd=cwd or HERE, capture_output=True, text=True, encoding="utf-8")
    if r.returncode:
        raise StateError(f"git {args[0]} failed: {r.stderr.strip()}")
    return r.stdout


def api(path):
    try:
        r = subprocess.run(["gh", "api", path], capture_output=True, text=True, encoding="utf-8")
        if r.returncode == 0:
            return json.loads(r.stdout)
        why = r.stderr.strip()
    except FileNotFoundError:
        why = "gh is not installed"
    try:  # the repository is public, so reading works without gh
        with urllib.request.urlopen(f"https://api.github.com/{path}", timeout=30) as f:
            return json.load(f)
    except Exception as e:
        raise StateError(f"GitHub could not be read: {why}; {e}")


def fetch_prs():
    prs = []
    for page in range(1, 100):
        batch = api(f"repos/{REPO}/pulls?state=all&per_page=100&page={page}")
        for p in batch:
            if ((p["head"].get("repo") or {}).get("full_name")) != REPO:
                continue  # a fork can use any branch name and title
            prs.append(dict(number=p["number"], title=p["title"], state=p["state"], draft=p["draft"],
                            ref=p["head"]["ref"], created=p["created_at"], closed=p["closed_at"], merged=p["merged_at"]))
        if len(batch) < 100:
            return prs


def fetch_branches(cwd=None):
    git("fetch", "-q", "--prune", "origin", "+refs/heads/master:refs/remotes/origin/master",
        "+refs/heads/job/*:refs/remotes/origin/job/*", cwd=cwd)
    out = git("for-each-ref", "--format=%(refname:strip=3)\t%(committerdate:iso-strict)", "refs/remotes/origin/job/", cwd=cwd)
    # A branch with no commit of its own shows master's date, not the claim's, so its age is unknown.
    empty = set(git("for-each-ref", "--merged=refs/remotes/origin/master", "--format=%(refname:strip=3)",
                    "refs/remotes/origin/job/", cwd=cwd).split())
    return {n: None if n in empty else d for n, d in (l.split("\t") for l in out.splitlines())}


# ---------------------------------------------------------------- working out each row's state
def when(s):
    return dt.datetime.fromisoformat(s.replace("Z", "+00:00")) if s else None


def load_rows():
    return {t["id"]: t for t in json.loads((HERE / "tasks.json").read_text(encoding="utf-8"))["tasks"]}


def title_ids(title, rows):
    """'SA-U01, SA-U02: ...' -> both ids. Anything before the colon that is not a row id means no ids."""
    ids = re.split(r"\s*[,+&]\s*", title.split(":")[0].strip()) if ":" in title else []
    return ids if ids and all(i in rows for i in ids) else []


def branch_id(ref, rows):
    name = ref[4:] if ref.startswith("job/") else ""
    return max((i for i in rows if name == i or name.startswith(i + "-")), key=len, default=None)


SIDE_ART = re.compile(r"G[ABC]-[VW]\d")  # the three sides' 1950s units (V) and buildings (W)


def files_of(row):
    """Single files a row names. Folders are not locked: git merges edits to different files."""
    return {a for a in re.split(r",\s*", row["area"]) if re.search(r"\.\w+$", a) and "*" not in a}


def needs_approval(i):
    return i.startswith("DS")


class Queue:
    def __init__(self, rows, prs, branches, now, data=queue_data):
        self.rows, self.now, self.prs = rows, now, prs
        self.closed = getattr(data, "CLOSED", {})
        self.holds = getattr(data, "HOLDS", {})
        self.priority = getattr(data, "PRIORITY", [])
        self.draw_tier = getattr(data, "DRAW_TIER", {})
        self.first = {}  # row -> its place in FIRST; the rows it waits for share it
        for n, i in enumerate(getattr(data, "FIRST", [])):
            todo = [i]
            while todo:
                j = todo.pop()
                if j not in self.first:
                    self.first[j] = n
                    todo += rows[j]["dependsOn"]
        self.only = ()  # groups to offer; empty means all
        self.done_at, self.open_pr, self.handed_back = {}, {}, collections.defaultdict(list)
        for p in prs:
            if not p["ref"].startswith("job/"):
                continue
            for i in title_ids(p["title"], rows) or filter(None, [branch_id(p["ref"], rows)]):
                if p["merged"]:
                    self.done_at[i] = max(self.done_at.get(i, ""), p["merged"])
                elif p["state"] == "open":
                    self.open_pr[i] = p
                else:
                    self.handed_back[i].append(p)
        refs_done = {p["ref"] for p in prs if p["state"] == "closed"}
        self.claims = {}
        for ref, pushed in branches.items():
            i = branch_id(ref, rows)
            if i and i not in self.done_at and ref not in refs_done:
                self.claims.setdefault(i, []).append((ref, pushed))
        self.state = {}
        for i in rows:
            self._state(i)
        self.kids = collections.defaultdict(set)
        for i, r in rows.items():
            if self.is_open(i):
                for d in r["dependsOn"]:
                    self.kids[d].add(i)

    def _state(self, i):
        if i in self.state:
            return self.state[i]
        r = self.rows[i]
        waits = [d for d in r["dependsOn"] if self._state(d) not in ("Done", "Not needed")]
        hold = self.holds.get(i)
        if r["kind"] == "question":
            s = "Done" if r.get("answer") else "Markus"
        elif r.get("notNeeded"):
            s = "Not needed"
        elif i in self.done_at or i in self.closed or (i == "ST-ALL" and not waits):
            s = "Done"
        elif i in self.open_pr:
            s = "Approval" if needs_approval(i) and not self.open_pr[i]["draft"] else "PR open"
        elif any(not self.is_dead(p) for _, p in self.claims.get(i, [])):
            s = "In progress"
        elif waits:
            s = "Waiting"
        elif hold and (hold.get("until") is None or self._state(hold["until"]) != "Done"):
            s = "Held"
        else:
            s = "Markus" if i == "DS-OK" else "Ready"
        self.state[i] = s
        return s

    def is_dead(self, pushed):
        return pushed is not None and self.now - when(pushed) > dt.timedelta(hours=DEAD_HOURS)

    def is_open(self, i):
        return self.state[i] not in ("Done", "Not needed")

    def frees(self, i):
        seen, todo = set(), [i]
        while todo:
            for k in self.kids[todo.pop()] - seen:
                seen.add(k)
                todo.append(k)
        return len(seen)

    def locked_by(self, i):
        for j, s in self.state.items():
            if j != i and s in ("In progress", "PR open", "Approval") and files_of(self.rows[i]) & files_of(self.rows[j]):
                return j

    def rank(self, i):
        g = self.rows[i]["group"]
        tiers = {name: n for n, groups in enumerate(self.priority) for name in groups}
        tier = tiers.get(g, tiers.get("*", len(self.priority)))
        return (len(self.handed_back[i]) >= 2, self.first.get(i, len(self.first)), tier, -self.frees(i), self.draw_tier.get(i, 0), self.rows[i]["order"])

    def ready(self):
        return sorted((i for i, s in self.state.items() if s == "Ready" and (not self.only or self.rows[i]["group"] in self.only)),
                      key=self.rank)

    def takeable(self):
        return [i for i in self.ready() if not self.locked_by(i)]

    def art_before(self, i):
        """1950s drawings of an earlier tier that are free. Markus picked "Tier 1 for all three sides" first (27 Dec 2026)."""
        if not SIDE_ART.match(i) or i not in self.draw_tier:
            return []
        return [j for j in self.takeable() if SIDE_ART.match(j) and self.draw_tier.get(j, 9) < self.draw_tier[i]
                and len(self.handed_back[j]) < 2]

    def train(self, i):
        """Small free rows of the same group that change the same file: one run takes them in one PR."""
        r = self.rows[i]
        if r["size"] != "S" or needs_approval(i):
            return [i]
        more = [j for j in self.takeable() if j != i and self.rows[j]["size"] == "S" and not needs_approval(j)
                and self.rows[j]["group"] == r["group"] and files_of(self.rows[j]) & files_of(r)]
        return [i] + more[:MAX_TRAIN - 1]

    def blocked_reason(self):
        n = len({p["number"] for i, p in self.open_pr.items() if self.state[i] == "PR open"})
        if n >= MAX_OPEN_PRS:
            return f"{n} job PRs are open: get those merged first"
        if not self.takeable():
            return "every Ready row changes a file that a live claim is changing" if self.ready() else "no row is Ready"


def branch_name(row, attempt=1):
    """The same for every agent, so two agents claiming one row always collide."""
    slug = "-".join(re.findall(r"[a-z0-9]+", row["title"].lower())[:5])
    return f"job/{row['id']}-{slug}" + (f"-r{attempt}" if attempt > 1 else "")


def claim(q, ids, run, cwd=None):
    for i in ids:
        if i not in q.rows:
            return f"{i} is not a row"
        if q.state[i] != "Ready":
            return f"{i} is {q.state[i]}, not Ready"
        if q.locked_by(i):
            return f"{i} changes a file that {q.locked_by(i)} is changing"
        if q.art_before(i):
            return (f"{i} is a tier {q.draw_tier[i]} drawing, and each tier is drawn for all three sides before the next. "
                    f"Take one of these first: {', '.join(q.art_before(i))}")
    if len(ids) > 1 and not set(ids) <= set(q.train(ids[0])):
        return "only rows that `next` offers together can be claimed together"
    head = git("rev-parse", "origin/master", cwd=cwd).strip()
    tree = git("rev-parse", "origin/master^{tree}", cwd=cwd).strip()
    refs = []
    for i in ids:
        attempt = 1 + len(q.handed_back[i]) + len(q.claims.get(i, []))
        refs.append(branch_name(q.rows[i], attempt))
    # The claim is a commit of its own, so its date is the claim's date.
    sha = git("commit-tree", tree, "-p", head, "-m", f"Claim {', '.join(ids)} ({run})", cwd=cwd).strip()
    try:  # an empty lease means: only if the branch does not exist yet. Nothing is ever overwritten.
        git("push", "-q", "--atomic", *[f"--force-with-lease=refs/heads/{r}:" for r in refs],
            "origin", *[f"{sha}:refs/heads/{r}" for r in refs], cwd=cwd)
    except StateError as e:
        return f"someone else claimed first, or the push was refused: {e}"
    others = [r for r in fetch_branches(cwd) if branch_id(r, q.rows) in ids and r not in refs
              and r not in {b for i in ids for b, _ in q.claims.get(i, [])} and r not in {p["ref"] for p in q.prs}]
    if others:  # an agent that picked its own branch name got in at the same moment
        git("push", "-q", "origin", *[f":refs/heads/{r}" for r in refs], cwd=cwd)
        return f"{others[0]} was claimed at the same moment; this claim was given back"
    return refs


def release(q, i, cwd=None):
    """Only a claim with nothing on it but its claim commit can be given back."""
    refs = [r for r, _ in q.claims.get(i, []) if i not in q.open_pr]
    if not refs:
        return f"{i} has no claim without a PR"
    ref = refs[-1]
    log = git("log", "--format=%H %s", f"origin/master..origin/{ref}", cwd=cwd).splitlines()
    if len(log) != 1 or not re.match(r"\w+ Claim ", log[0]):
        return f"{ref} holds work: open a draft PR that says what is left"
    git("push", "-q", f"--force-with-lease=refs/heads/{ref}:{log[0].split()[0]}", "origin", f":refs/heads/{ref}", cwd=cwd)
    return [ref]


# ---------------------------------------------------------------- output
def show(q, i):
    r, out = q.rows[i], [q.rows[i]["prompt"], ""]
    for d in r.get("decisions", []):
        out.append(f"- Decided, {d} {q.rows[d]['title']} {q.rows[d].get('answer', 'NOT ANSWERED: do not start')}")
    out.append(f"\nState {q.state[i]}, size {r['size']}, area {r['area']}, frees {q.frees(i)} rows")
    out += [f"Handed back before in PR #{p['number']}: read why first" for p in q.handed_back[i]]
    return "\n".join(out)


def status(q):
    n = collections.Counter(q.state.values())
    out = [f"{len(q.rows)} rows: " + ", ".join(f"{v} {k}" for k, v in n.most_common())]
    out += ["", "Ready, in the order they are offered:"] + [f"  {i:8} frees {q.frees(i):3}  {q.rows[i]['title']}" for i in q.ready()]
    out += ["", "Open rows that free the most:"]
    top = sorted((i for i in q.rows if q.is_open(i)), key=lambda i: (-q.frees(i), q.rows[i]["order"]))[:10]
    out += [f"  {i:8} frees {q.frees(i):3}  {q.state[i]:11} {q.rows[i]['title']}" for i in top]
    out += ["", "Waiting for Markus:"] + ([f"  {i} {q.rows[i]['title']}" + (f" (PR #{q.open_pr[i]['number']})" if i in q.open_pr else "")
                                           for i, s in q.state.items() if s in ("Markus", "Approval")] or ["  nothing"])
    out += ["", "Claims without a PR:"]
    lines = [f"  {ref}  " + ("DEAD, the row is offered again" if q.is_dead(p) else "live" if p else "age unknown, check it") + f"  last push {p or '?'}"
             for i, c in q.claims.items() if i not in q.open_pr for ref, p in c]
    return "\n".join(out + (lines or ["  none"]))


def rows_added(since, cwd=None):
    """(date, rows added) for every commit on master that changed the number of rows."""
    out, last = [], None
    for line in git("log", "--reverse", "--first-parent", "--format=%H %cI", "origin/master", "--", ":/docs/work-queue/tasks.json", cwd=cwd).splitlines():
        sha, date = line.split()
        n = len(json.loads(git("show", f"{sha}:docs/work-queue/tasks.json", cwd=cwd))["tasks"])
        if last is not None and n != last and when(date) >= since:
            out.append((date, n - last))
        last = n
    return out


def stats(q, days, added=()):
    since = q.now - dt.timedelta(days=days)
    done = [(i, d) for i, d in q.done_at.items() if when(d) >= since]
    waits = sorted((when(p["merged"]) - when(p["created"])).total_seconds() / 60 for p in q.prs
                   if p["merged"] and p["ref"].startswith("job/") and when(p["merged"]) >= since)
    back = [p for ps in q.handed_back.values() for p in ps if when(p["closed"]) >= since]
    per_day = collections.Counter(when(d).astimezone(ZoneInfo("Australia/Melbourne")).date().isoformat() for _, d in done)
    out = [f"Last {days} days, to {q.now.isoformat(timespec='minutes')}",
           f"Rows finished: {len(done)} ({len(done) / days:.1f} a day)", *[f"  {k}: {v}" for k, v in sorted(per_day.items())],
           f"Rows added: {sum(n for _, n in added)} ({sum(n for _, n in added) / days:.1f} a day)",
           f"Handed back (job PRs closed without merging): {len({p['number'] for p in back})}",
           f"Open rows: {sum(q.is_open(i) for i in q.rows)}"]
    if waits:
        out.append(f"Job PR opened to merged: median {waits[len(waits) // 2]:.0f} min, longest {waits[-1]:.0f} min")
    return "\n".join(out)


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("cmd", choices=["next", "claim", "show", "release", "status", "stats"])
    ap.add_argument("ids", nargs="*")
    ap.add_argument("--run", default="unnamed run")
    ap.add_argument("--mechanics", action="store_true", help="next: offer only engine and gameplay mechanics rows (Claude sessions)")
    ap.add_argument("--days", type=int, default=7)
    a = ap.parse_args(argv)
    if a.cmd in ("claim", "show", "release") and not a.ids or a.cmd == "release" and len(a.ids) > 1:
        ap.error(f"{a.cmd} needs " + ("one row id" if a.cmd == "release" else "a row id"))
    try:
        q = Queue(load_rows(), fetch_prs(), fetch_branches(), dt.datetime.now(dt.timezone.utc))
        unknown = [i for i in a.ids if i not in q.rows]
        if unknown:
            print(f"{unknown[0]} is not a row")
            return 1
        if a.cmd == "next":
            q.only = queue_data.MECHANICS if a.mechanics else ()
            why = q.blocked_reason()
            if why:
                print(f"NOTHING: {why}")
                return 1
            ids = q.train(q.takeable()[0])
            print("FREE " + " ".join(ids))
            for i in ids:
                print(f"  {i}  size {q.rows[i]['size']}  frees {q.frees(i)}  {q.rows[i]['title']}")
            print(f"Claim: python3 docs/work-queue/queue_tool.py claim {' '.join(ids)} --run \"<run name>\"")
        elif a.cmd in ("claim", "release"):
            r = claim(q, a.ids, a.run) if a.cmd == "claim" else release(q, a.ids[0])
            if isinstance(r, str):
                print(f"REFUSED: {r}")
                return 1
            print({"claim": "CLAIMED", "release": "RELEASED"}[a.cmd] + " " + " ".join(r))
            if a.cmd == "claim":
                print(f"Work on {r[0]}; title the PR \"{', '.join(a.ids)}: <what it does>\"")
        elif a.cmd == "show":
            print("\n\n".join(show(q, i) for i in a.ids))
        elif a.cmd == "status":
            print(status(q))
        else:
            print(stats(q, a.days, rows_added(q.now - dt.timedelta(days=a.days))))
        return 0
    except StateError as e:
        print(f"STOP: {e}", file=sys.stderr)
        return 2


if __name__ == "__main__":
    sys.exit(main())
