#!/usr/bin/env python3
"""Runs on alienware, started by run.mjs. Copies the synced project to a work folder and runs suites.json there.

Usage: runner.py <run id> [suite,suite]
Exit: 0 nothing new failed, 1 new failures, 2 the run did not work, 3 could not confine, 4 already running,
      5 the synced copy does not match tuf-boi.
Confines itself with Landlock before anything else: this machine also holds an app and data the tests must not read.
"""
import collections, ctypes, fcntl, hashlib, json, os, re, shutil, signal, subprocess, sys, time, traceback

SRC = "/srv/ba-test/projects/commandInd"     # written by Syncthing only, never by this script
BASE = "/srv/ba-test/commandInd"
READ = ["/usr", "/bin", "/lib", "/lib64", "/proc", "/sys", SRC,
        "/etc/fonts", "/etc/ssl", "/etc/alternatives", "/etc/ld.so.cache", "/etc/localtime", "/etc/timezone",
        "/etc/passwd", "/etc/group", "/etc/nsswitch.conf", "/etc/hosts", "/etc/host.conf", "/etc/resolv.conf",
        "/etc/mime.types", "/etc/os-release", "/etc/debian_version", "/run/systemd/resolve", "/var/cache/fontconfig"]
WRITE = [BASE, "/dev"]
FORBIDDEN = [os.path.expanduser("~"), "/srv/ba-test/workspace", "/srv/ba-test/data", "/etc/ssh"]
SYNC_WAIT = 180


def confine():
    libc = ctypes.CDLL(None, use_errno=True)
    if libc.syscall(444, None, ctypes.c_size_t(0), ctypes.c_uint32(1)) < 3:
        return False
    full, read, file_only = (1 << 15) - 1, 1 | 4 | 8, 1 | 2 | 4 | (1 << 14)

    class Rule(ctypes.Structure):
        _pack_ = 1
        _fields_ = [("access", ctypes.c_uint64), ("fd", ctypes.c_int32)]

    attr = ctypes.c_uint64(full)
    ruleset = libc.syscall(444, ctypes.byref(attr), ctypes.c_size_t(8), ctypes.c_uint32(0))
    if ruleset < 0:
        return False
    for paths, rights in ((READ, read), (WRITE, full)):
        for p in paths:
            if not os.path.exists(p):
                continue
            fd = os.open(p, os.O_PATH | os.O_CLOEXEC)
            rule = Rule(rights if os.path.isdir(p) else rights & file_only, fd)
            bad = libc.syscall(445, ruleset, 1, ctypes.byref(rule), ctypes.c_uint32(0))
            os.close(fd)
            if bad:
                return False
    if libc.prctl(38, 1, 0, 0, 0) or libc.syscall(446, ruleset, ctypes.c_uint32(0)):
        return False
    os.close(ruleset)
    for p in FORBIDDEN:               # prove it
        try:
            os.listdir(p)
            return False
        except OSError:
            pass
    return True


def sha(path):
    with open(path, "rb") as f:
        return hashlib.sha256(f.read()).hexdigest()


def out_of_date(manifest):
    bad = []
    for rel, want in manifest["files"].items():
        try:
            if sha(os.path.join(SRC, rel)) != want:
                bad.append(rel)
        except OSError:
            bad.append(rel + " (missing)")
    for top in manifest["inputs"]:
        for d, _, names in os.walk(os.path.join(SRC, top)):
            for n in names:
                rel = os.path.relpath(os.path.join(d, n), SRC)
                if rel not in manifest["files"] and rel not in manifest["ignored"]:
                    bad.append(rel + " (not on tuf-boi)")
    return bad


def copy_tree(manifest, work):
    for e in os.listdir(work):
        if e != "node_modules":
            p = os.path.join(work, e)
            shutil.rmtree(p) if os.path.isdir(p) and not os.path.islink(p) else os.remove(p)
    for rel, want in manifest["files"].items():
        dst = os.path.join(work, rel)
        os.makedirs(os.path.dirname(dst), exist_ok=True)
        shutil.copyfile(os.path.join(SRC, rel), dst)
        if sha(dst) != want:
            sys.exit(f"{rel} changed while it was being copied. Run again.")


def setup(work, env):
    stamp, want = os.path.join(BASE, ".deps"), sha(os.path.join(work, "package-lock.json"))
    if not (os.path.exists(stamp) and open(stamp).read() == want and os.path.isdir(os.path.join(work, "node_modules"))):
        print("Installing npm packages", flush=True)
        if os.path.exists(stamp):
            os.remove(stamp)
        subprocess.run(["npm", "ci", "--ignore-scripts", "--no-audit", "--no-fund", "--loglevel=error"],
                       cwd=work, env=env, check=True, stdin=subprocess.DEVNULL)
        # The one install script that is needed: it fetches the binary the atlas step draws with.
        subprocess.run(["npm", "rebuild", "canvas", "--loglevel=error"], cwd=work, env=env, check=True, stdin=subprocess.DEVNULL)
        open(stamp, "w").write(want)


def call(cmd, work, env, fh, timeout):
    fh.write("$ " + " ".join(cmd) + "\n"); fh.flush()
    p = subprocess.Popen(cmd, cwd=work, env=env, stdin=subprocess.DEVNULL, stdout=fh, stderr=subprocess.STDOUT, start_new_session=True)
    try:
        rc = p.wait(timeout)
    except subprocess.TimeoutExpired:
        rc = None
    try:
        os.killpg(p.pid, signal.SIGKILL)   # anything the test left behind
    except ProcessLookupError:
        pass
    p.wait()
    fh.write(f"[{'timed out' if rc is None else 'exit ' + str(rc)}]\n"); fh.flush()
    return rc


def parse(kind, rc, text, work, tmp):
    """Returns ({failure name: count}, passed count or None)."""
    fails = collections.Counter()
    rel = lambda p: os.path.relpath(p, work)
    if kind == "jest":
        d = json.load(open(f"{tmp}/jest.json"))
        for t in d["testResults"]:
            if t["status"] == "failed" and not t["assertionResults"]:
                fails[rel(t["name"]) + " > could not load"] += 1
            for a in t["assertionResults"]:
                if a["status"] == "failed":
                    fails[rel(t["name"]) + " > " + a["fullName"]] += 1
        return fails, d["numPassedTests"]
    if kind == "eslint":
        d = json.load(open(f"{tmp}/eslint.json"))
        for f in d:
            for m in f["messages"]:
                if m["severity"] == 2:
                    fails[rel(f["filePath"]) + " > " + (m["ruleId"] or "cannot parse")] += 1
        return fails, sum(1 for f in d if not f["errorCount"])
    if kind == "tsc":
        for f, code in re.findall(r"^(\S.*?)\(\d+,\d+\): error (TS\d+)", text, re.M):
            fails[f"{f} > {code}"] += 1
        return fails, None
    if kind == "mapgen":
        for n in re.findall(r"^ +❌ (.+?): ", text, re.M):
            fails[n] += 1
        for m in re.findall(r"^❌ Test suite execution failed: (.+)", text, re.M):
            fails["stopped early: " + m] += 1
        return fails, len(re.findall(r"^ +✅ ", text, re.M))
    if kind == "build" and rc:
        m = re.search(r'failed to resolve import "[^"]+"|^.*\b(?:Error|error):? .+$', text, re.M)
        fails[m[0].replace(work, "") if m else "build failed"] += 1
    if kind == "exit" and rc:
        fails["failed"] += 1
    return fails, 0 if rc else 1


def run_suite(s, work, out, tmp, env):
    started, log = time.time(), os.path.join(out, s["name"] + ".log")
    res = {"suite": s["name"], "log": s["name"] + ".log", "error": None, "passed": None, "failures": {}}
    with open(log, "w", encoding="utf-8") as fh:
        try:
            cmd = [a.replace("{tmp}", tmp) for a in s["cmd"]]
            rc = call(cmd, work, env, fh, s["timeout"])
            if rc is None:
                raise RuntimeError(f"timed out after {s['timeout']} s")
            fails, passed = parse(s["parse"], rc, open(log, encoding="utf-8", errors="replace").read(), work, tmp)
            if rc and not fails:
                raise RuntimeError(f"exit {rc}, but no failure could be read from the output")
            if not rc and not fails and passed == 0:
                raise RuntimeError("it ran no tests")
            res["failures"], res["passed"] = dict(sorted(fails.items())), passed
        except Exception as e:
            res["error"] = f"{type(e).__name__}: {e}"
            fh.write(res["error"] + "\n")
    res["seconds"] = round(time.time() - started, 1)
    return res


def compare(res, known):
    new = {k: n for k, n in res["failures"].items() if n > known.get(k, 0)}
    fixed = [] if res["error"] else [k for k, n in known.items() if res["failures"].get(k, 0) < n]
    res.update(new=new, fixed=fixed, status="ERROR" if res["error"] else "NEW" if new else "KNOWN" if res["failures"] else "PASS")


def main():
    run_id, only = sys.argv[1], [x for x in (sys.argv[2] if len(sys.argv) > 2 else "").split(",") if x]
    if not re.fullmatch(r"[0-9]{8}-[0-9]{6}", run_id):
        sys.exit("bad run id")
    os.umask(0o002)
    if not confine():
        print("REFUSED: could not confine the tests, so nothing was run."); return 3
    lock = open(f"{BASE}/run.lock", "w")
    try:
        fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
    except OSError:
        print("REFUSED: another commandInd run is in progress."); return 4
    inbox = f"{BASE}/in/{run_id}"
    manifest, config, baseline = (json.load(open(f"{inbox}/{n}", encoding="utf-8")) for n in ("manifest.json", "suites.json", "baseline.json"))
    suites = [s for s in config["suites"] if not only or s["name"] in only]
    deadline, told = time.time() + SYNC_WAIT, False
    while bad := out_of_date(manifest):
        if time.time() > deadline:
            print(f"REFUSED: {len(bad)} files on alienware do not match tuf-boi. Check Syncthing. First ones:\n  " + "\n  ".join(bad[:10]))
            return 5
        if not told:
            print(f"Waiting for Syncthing: {len(bad)} files, such as {bad[0]}", flush=True); told = True
        time.sleep(3)
    work, out, tmp = f"{BASE}/work", f"{BASE}/results/{run_id}", f"{BASE}/tmp"
    shutil.rmtree(tmp, ignore_errors=True)
    for d in (work, out, tmp):
        os.makedirs(d, exist_ok=True)
    env = {"PATH": "/usr/bin:/bin", "HOME": tmp, "TMPDIR": tmp, "LANG": "C.UTF-8", "CI": "1",
           "npm_config_cache": f"{BASE}/npm-cache", "PYTHONDONTWRITEBYTECODE": "1"}
    started, results = time.time(), []
    copy_tree(manifest, work)
    setup(work, env)
    for s in suites:
        r = run_suite(s, work, out, tmp, env)
        compare(r, baseline.get(s["name"], {}))
        results.append(r)
        n = sum(r["failures"].values())
        print(f"{r['status']:6}{r['suite']:27}{r['seconds']:6} s  " + (r["error"] or f"{n} failing, {len(r['new'])} checks new or worse"), flush=True)
        for k in list(r["new"])[:10]:
            print("        new: " + k)
        if r["fixed"]:
            print(f"        {len(r['fixed'])} known failures are fixed or fewer")
    bad = [r for r in results if r["status"] in ("NEW", "ERROR")]
    json.dump({"run": run_id, "head": manifest["head"], "uncommitted": manifest["dirty"], "seconds": round(time.time() - started, 1),
               "ok": not bad, "suites": results}, open(f"{out}/summary.json", "w"), indent=1, ensure_ascii=False)
    with open(f"{out}/summary.md", "w", encoding="utf-8") as fh:
        fh.write(f"# Run {run_id} on {os.uname().nodename}\n\nCommit {manifest['head']}{' plus uncommitted changes' if manifest['dirty'] else ''}. "
                 f"{'Nothing new failed.' if not bad else str(len(bad)) + ' suites need attention.'}\n\n"
                 "| Suite | Result | Passed | Failing | New or worse | Fixed | Seconds |\n|---|---|---|---|---|---|---|\n")
        for r in results:
            fh.write(f"| [{r['suite']}]({r['log']}) | {r['status']} | {'' if r['passed'] is None else r['passed']} | {sum(r['failures'].values())} | {len(r['new'])} | {len(r['fixed'])} | {r['seconds']} |\n")
        for r in results:
            for title, items in (("new or worse", r["new"]), ("fixed or fewer", r["fixed"])):
                if items:
                    fh.write(f"\n## {r['suite']}: {title}\n\n" + "".join(f"- {k}\n" for k in items))
            if r["error"]:
                fh.write(f"\n## {r['suite']}: error\n\n{r['error']}\n")
    shutil.rmtree(tmp, ignore_errors=True); shutil.rmtree(inbox, ignore_errors=True)
    return 1 if bad else 0


if __name__ == "__main__":
    try:
        code = main()
    except SystemExit as e:
        print(e.code); code = 2
    except Exception:
        traceback.print_exc(); code = 2
    sys.exit(code)
