"""Tests for the queue tools. Run: python3 -m unittest discover -s docs/work-queue
Claims are tested against a throwaway git repository, never against GitHub."""
import datetime as dt, json, pathlib, re, shutil, subprocess, sys, tempfile, threading, types, unittest

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import queue_tool as qt  # noqa: E402

NOW = dt.datetime(2026, 12, 24, 0, 0, tzinfo=dt.timezone.utc)


def row(i, deps=(), group="Engine", area="src", size="M", **kw):
    return dict(id=i, kind="job", title=f"Title of {i}", group=group, area=area, size=size, dependsOn=list(deps),
                prompt=f"## {i}", decisions=[], **kw)


def rows(*rs):
    return {r["id"]: dict(r, order=n) for n, r in enumerate(rs)}


def pr(n, title, ref=None, state="closed", merged=True, draft=False):
    return dict(number=n, title=title, state=state, draft=draft, ref=ref or f"job/{title.split(':')[0]}-x",
                created="2026-12-22T00:00:00Z", closed=None if state == "open" else "2026-12-22T01:00:00Z",
                merged="2026-12-22T01:00:00Z" if merged and state != "open" else None)


def queue(rs, prs=(), branches=None, **data):
    return qt.Queue(rs, list(prs), branches or {}, NOW, types.SimpleNamespace(**data))


FRESH, OLD = "2026-12-23T23:00:00+00:00", "2026-12-23T12:00:00+00:00"


class State(unittest.TestCase):
    def test_merged_pr_finishes_a_row_even_though_its_branch_stays(self):
        q = queue(rows(row("E01"), row("E02", ["E01"])), [pr(1, "E01: loop")], {"job/E01-x": OLD})
        self.assertEqual((q.state["E01"], q.state["E02"]), ("Done", "Ready"))
        self.assertEqual(q.claims, {})

    def test_one_pr_can_finish_several_rows(self):
        q = queue(rows(row("E01"), row("E02"), row("E03")), [pr(1, "E01, E02: both", "job/E01-x")])
        self.assertEqual([q.state[i] for i in ("E01", "E02", "E03")], ["Done", "Done", "Ready"])

    def test_a_pr_that_is_not_from_a_job_branch_finishes_nothing(self):
        self.assertEqual(queue(rows(row("E01")), [pr(1, "E01: docs", "claude/x")]).state["E01"], "Ready")

    def test_ids_that_start_alike_are_told_apart(self):
        rs = rows(row("DS-OK"), row("SA-U01"), row("E1"), row("E12"))
        self.assertEqual([qt.branch_id(f"job/{n}", rs) for n in ("DS-OK-sign", "SA-U01-rifle", "E12-x", "E12", "alienware-tests")],
                         ["DS-OK", "SA-U01", "E12", "E12", None])

    def test_live_claim_blocks_and_dead_claim_is_offered_again(self):
        rs = rows(row("E01"))
        self.assertEqual(queue(rs, (), {"job/E01-x": FRESH}).state["E01"], "In progress")
        self.assertEqual(queue(rs, (), {"job/E01-x": OLD}).state["E01"], "Ready")

    def test_claim_of_unknown_age_is_never_called_dead(self):
        self.assertEqual(queue(rows(row("E01")), (), {"job/E01-x": None}).state["E01"], "In progress")

    def test_design_row_waits_for_markus_and_does_not_count_as_an_open_pr(self):
        rs = rows(*[row(f"DS0{n}") for n in range(1, 8)], row("E01"))
        q = queue(rs, [pr(n, f"DS0{n}: x", state="open") for n in range(1, 8)])
        self.assertEqual(q.state["DS01"], "Approval")
        self.assertIsNone(q.blocked_reason())
        self.assertIn("DS01 Title of DS01 (PR #1)", qt.status(q))

    def test_too_many_open_job_prs_stops_new_work(self):
        rs = rows(*[row(f"E0{n}") for n in range(1, 8)])
        self.assertIn("6 job PRs", queue(rs, [pr(n, f"E0{n}: x", state="open") for n in range(1, 7)]).blocked_reason())

    def test_unanswered_question_blocks_and_answered_one_does_not(self):
        ask = dict(row("Q1"), kind="question")
        self.assertEqual(queue(rows(ask, row("E01", ["Q1"]))).state["E01"], "Waiting")
        self.assertEqual(queue(rows(dict(ask, answer="Yes"), row("E01", ["Q1"]))).state["E01"], "Ready")

    def test_sign_off_is_never_offered_and_closed_list_ends_it(self):
        rs = rows(row("DS-OK"), row("G1", ["DS-OK"]))
        self.assertEqual(queue(rs).ready(), [])
        self.assertEqual(queue(rs, CLOSED={"DS-OK": "yes"}).ready(), ["G1"])

    def test_stats_milestone_finishes_by_itself(self):
        q = queue(rows(row("S1"), row("ST-ALL", ["S1"]), row("QA", ["ST-ALL"])), [pr(1, "S1: x")])
        self.assertEqual(q.ready(), ["QA"])

    def test_hold_ends_when_its_reason_is_gone(self):
        rs, hold = rows(row("E01"), row("E02")), {"E02": {"reason": "needs E01", "until": "E01"}}
        self.assertEqual(queue(rs, HOLDS=hold).state["E02"], "Held")
        self.assertEqual(queue(rs, [pr(1, "E01: x")], HOLDS=hold).state["E02"], "Ready")


class Order(unittest.TestCase):
    def test_row_that_frees_most_comes_first_then_priority_beats_it(self):
        rs = rows(row("A1", group="Audio"), row("E01"), row("E02", ["E01"]))
        self.assertEqual(queue(rs).ready(), ["E01", "A1"])
        self.assertEqual(queue(rs, PRIORITY=[["Audio"]]).ready(), ["A1", "E01"])

    def test_star_puts_named_groups_after_the_rest(self):
        rs = rows(row("R1", group="Release"), row("R2", ["R1"], group="Release"), row("A1", group="Audio"), row("E01"))
        self.assertEqual(queue(rs, PRIORITY=[["Engine"], ["*"], ["Release"]]).ready(), ["E01", "A1", "R1"])

    def test_first_beats_priority_and_brings_the_rows_it_waits_for(self):
        rs = rows(row("E01"), row("E02", ["E01"]), row("A1", group="Audio"), row("A2", ["A1"], group="Audio"), row("A3", group="Audio"))
        self.assertEqual(queue(rs, PRIORITY=[["Engine"]]).ready(), ["E01", "A1", "A3"])
        self.assertEqual(queue(rs, PRIORITY=[["Engine"]], FIRST=["A3", "A2"]).ready(), ["A3", "A1", "E01"])

    def test_row_handed_back_twice_goes_last(self):
        rs = rows(row("E01"), row("E02", ["E01"]), row("E03"))
        back = [pr(n, "E01: x", merged=False) for n in (1, 2)]
        self.assertEqual(queue(rs, back).ready(), ["E03", "E01"])

    def test_row_whose_file_is_being_changed_is_not_offered(self):
        rs = rows(row("S1", area="data/units.json"), row("S2", area="x, data/units.json"), row("S3", area="data"))
        q = queue(rs, (), {"job/S1-x": FRESH})
        self.assertEqual(q.takeable(), ["S3"])

    def test_only_the_named_groups_are_offered_when_asked(self):
        q = queue(rows(row("G1", group="Graphics: shared", area="art"), row("E01")))
        self.assertEqual(set(q.takeable()), {"G1", "E01"})
        q.only = ["Engine"]
        self.assertEqual(q.takeable(), ["E01"])

    def test_train_takes_small_rows_of_one_group_and_file(self):
        f = dict(area="data/units.json", size="S", group="Stats")
        rs = rows(*[row(f"S{n}", **f) for n in range(1, 11)], row("S11", **{**f, "group": "Other"}), row("S12", **{**f, "size": "M"}))
        t = queue(rs).train("S1")
        self.assertEqual((len(t), t[0], "S11" in t, "S12" in t), (qt.MAX_TRAIN, "S1", False, False))


class Claims(unittest.TestCase):
    def setUp(self):
        self.tmp = pathlib.Path(tempfile.mkdtemp())
        self.addCleanup(shutil.rmtree, self.tmp, ignore_errors=True)
        self.sh("git", "init", "-q", "--bare", "-b", "master", "origin.git", cwd=self.tmp)
        self.a = self.clone("a")
        self.sh("git", "commit", "-q", "--allow-empty", "-m", "start", cwd=self.a)
        self.sh("git", "push", "-q", "origin", "HEAD:refs/heads/master", cwd=self.a)
        self.b = self.clone("b")
        self.rows = rows(row("E01"), row("E02"), *[row(f"S{n}", area="u.json", size="S") for n in (1, 2)])

    def sh(self, *a, cwd):
        return subprocess.run(a, cwd=cwd, check=True, capture_output=True, text=True).stdout

    def clone(self, name):
        self.sh("git", "clone", "-q", "origin.git", name, cwd=self.tmp)
        for k, v in (("user.name", "t"), ("user.email", "t@example.com")):
            self.sh("git", "config", k, v, cwd=self.tmp / name)
        return self.tmp / name

    def q(self, cwd, prs=()):
        return qt.Queue(self.rows, list(prs), qt.fetch_branches(cwd), dt.datetime.now(dt.timezone.utc), types.SimpleNamespace())

    def test_find_claim_finish(self):
        self.assertEqual(self.q(self.a).ready()[0], "E01")
        self.assertEqual(qt.claim(self.q(self.a), ["E01"], "one", self.a), ["job/E01-title-of-e01"])
        self.assertEqual(self.q(self.b).state["E01"], "In progress")
        self.assertIn("not Ready", qt.claim(self.q(self.b), ["E01"], "two", self.b))
        self.assertEqual(self.q(self.b, [pr(1, "E01: x", "job/E01-title-of-e01")]).state["E01"], "Done")

    def test_only_one_of_two_simultaneous_claims_wins(self):
        qa, qb, got = self.q(self.a), self.q(self.b), {}
        ts = [threading.Thread(target=lambda n=n, q=q, c=c: got.update({n: qt.claim(q, ["E01"], n, c)}))
              for n, q, c in (("one", qa, self.a), ("two", qb, self.b))]
        [t.start() for t in ts]; [t.join() for t in ts]
        self.assertEqual(sorted(type(v).__name__ for v in got.values()), ["list", "str"])
        self.assertEqual(len(self.q(self.a).claims["E01"]), 1)

    def test_claim_with_a_self_chosen_branch_name_is_noticed(self):
        stale = self.q(self.a)
        self.sh("git", "push", "-q", "origin", "HEAD:refs/heads/job/E01-my-own-name", cwd=self.b)
        self.assertIn("same moment", qt.claim(stale, ["E01"], "one", self.a))
        self.assertEqual([r for r, _ in self.q(self.a).claims["E01"]], ["job/E01-my-own-name"])
        self.assertIsNone(self.q(self.a).claims["E01"][0][1])

    def test_train_is_claimed_all_or_nothing(self):
        stale = self.q(self.b)
        self.assertEqual(qt.claim(self.q(self.a), ["S2"], "one", self.a), ["job/S2-title-of-s2"])
        self.assertIsInstance(qt.claim(stale, ["S1", "S2"], "two", self.b), str)
        self.assertNotIn("S1", self.q(self.b).claims)
        self.assertIn("together", qt.claim(self.q(self.a), ["E01", "E02"], "one", self.a))

    def test_dead_claim_is_taken_over_on_a_new_branch(self):
        self.assertIsInstance(qt.claim(self.q(self.a), ["E01"], "one", self.a), list)
        q = self.q(self.b)
        q.now += dt.timedelta(hours=qt.DEAD_HOURS + 1)
        q = qt.Queue(self.rows, [], qt.fetch_branches(self.b), q.now, types.SimpleNamespace())
        self.assertEqual(qt.claim(q, ["E01"], "two", self.b), ["job/E01-title-of-e01-r2"])

    def test_release_gives_back_an_empty_claim_but_never_work(self):
        qt.claim(self.q(self.a), ["E01"], "one", self.a)
        self.assertEqual(qt.release(self.q(self.a), "E01", self.a), ["job/E01-title-of-e01"])
        self.assertEqual(self.q(self.b).state["E01"], "Ready")
        qt.claim(self.q(self.a), ["E01"], "one", self.a)
        self.sh("git", "checkout", "-q", "-b", "w", "origin/job/E01-title-of-e01", cwd=self.a)
        self.sh("git", "commit", "-q", "--allow-empty", "-m", "work", cwd=self.a)
        self.sh("git", "push", "-q", "origin", "w:refs/heads/job/E01-title-of-e01", cwd=self.a)
        self.assertIn("holds work", qt.release(self.q(self.a), "E01", self.a))
        self.assertEqual(self.q(self.b).state["E01"], "In progress")


class LiveQueue(unittest.TestCase):
    def test_generated_files_match_queue_data(self):
        with tempfile.TemporaryDirectory() as d:
            for f in ("queue_data.py", "roster_1950.py", "seed.py", "house-rules.md"):
                shutil.copy(HERE / f, d)
            subprocess.run([sys.executable, "seed.py"], cwd=d, check=True, capture_output=True)
            for f in ("jobs.md", "tasks.json", "decisions.md"):
                self.assertEqual((pathlib.Path(d) / f).read_text(encoding="utf-8"), (HERE / f).read_text(encoding="utf-8"),
                                 f"{f} is out of date: run python3 docs/work-queue/seed.py")

    def test_1950s_drawings_are_offered_by_tier_for_all_sides(self):
        tiers = qt.queue_data.DRAW_TIER
        self.assertLessEqual(set(tiers), set(qt.load_rows()))
        self.assertEqual({i[1] for i in tiers if tiers[i] == 1}, set("ABC"))
        rs = rows(row("GA-V20"), row("GC-V01"), row("GA-V01"))
        self.assertEqual(queue(rs, DRAW_TIER={"GA-V20": 4, "GC-V01": 1, "GA-V01": 1}).ready(), ["GC-V01", "GA-V01", "GA-V20"])

    def test_a_later_tier_drawing_is_refused_while_another_side_has_an_earlier_one_free(self):
        rs = rows(row("GA-V02"), row("GC-V01"), row("GC-X01"))
        q = queue(rs, DRAW_TIER={"GA-V02": 2, "GC-V01": 1, "GC-X01": 3})
        self.assertIn("Take one of these first: GC-V01", qt.claim(q, ["GA-V02"], "one"))
        self.assertEqual((q.art_before("GC-V01"), q.art_before("GC-X01")), ([], []))
        claimed = queue(rs, (), {"job/GC-V01-x": FRESH}, DRAW_TIER={"GA-V02": 2, "GC-V01": 1})
        self.assertEqual(claimed.art_before("GA-V02"), [])

    def test_roster_files_match_the_roster(self):
        import roster_1950
        for path, text in roster_1950.generated_files().items():
            self.assertEqual((HERE.parents[1] / path).read_text(encoding="utf-8"), text, f"{path} is out of date: run python3 docs/work-queue/roster_1950.py")

    def test_roster_answers_name_things_the_side_has(self):
        import roster_1950 as r
        for f, column in zip("ABC", (1, 2, 3)):
            has = {x["name"] for x in r.UNITS_1950[f] + r.BUILDINGS_1950[f] if x}
            for row in r.ANSWERS_1950[:-1]:
                for name in re.sub(r" \([^)]*\)", "", row[column]).split(", "):
                    self.assertIn(name, has, row[0])

    def test_choice_made_by_an_agent_is_listed_and_an_incomplete_one_is_refused(self):
        full = dict(date="2026-12-24", job="E01", question="Tick rate?", chose="15 Hz", instead_of=["30 Hz"], why="cheaper")
        for entry, ok in ((full, True), ({**full, "why": ""}, False)):
            with tempfile.TemporaryDirectory() as d:
                for f in ("queue_data.py", "roster_1950.py", "seed.py", "house-rules.md"):
                    shutil.copy(HERE / f, d)
                with open(pathlib.Path(d) / "queue_data.py", "a", encoding="utf-8") as f:
                    f.write(f"\nRUN_CHOICES = [{entry!r}]\n")
                r = subprocess.run([sys.executable, "seed.py"], cwd=d, capture_output=True)
                self.assertEqual(r.returncode == 0, ok)
                if ok:
                    self.assertIn("Chose: 15 Hz", (pathlib.Path(d) / "decisions.md").read_text(encoding="utf-8"))

    def test_no_old_factions_and_no_mutants(self):
        """Markus, 26 Dec 2026: "No mutants" and "No gdi nod and forgotten". F02 and F17 name them only to remove them."""
        old = re.compile(r"\bGDI\b|\bNod\b|Brotherhood|\bForgotten\b|\bmutants?\b|\bUmagon\b", re.I)
        for r in qt.load_rows().values():
            if r["kind"] == "job" and r["id"] not in ("F02", "F17"):
                self.assertIsNone(old.search(r["title"] + r["prompt"]), f"{r['id']} uses an old faction name or a mutant")

    def test_version_1_waits_for_no_job_of_the_parked_2050_war(self):
        """Markus, 2 Jan 2027: the 2050 rows are parked until version 1.0 (R10) is out. One of them in its chain would hold both for ever."""
        rs, chain, todo = qt.load_rows(), set(), ["R10"]
        while todo:
            for d in rs[todo.pop()]["dependsOn"]:
                if d not in chain:
                    chain.add(d)
                    todo.append(d)
        self.assertEqual([i for i in sorted(chain) if rs[i]["group"] == "2050 expansion"], [])

    def test_queue_never_jams(self):
        """Finish whatever is offered, over and over: every row must be reached."""
        rs, prs = qt.load_rows(), []
        for r in rs.values():  # an open question for Markus holds its rows back on purpose, so suppose he has answered
            if r["kind"] == "question":
                r.setdefault("answer", r["options"][0])
        for n in range(len(rs)):
            q = queue(rs, prs, CLOSED={"DS-OK": "test"})
            free = q.takeable()
            if not free:
                break
            prs += [pr(n * 100 + k, f"{i}: x") for k, i in enumerate(free)]
        self.assertEqual({s for s in q.state.values()} - {"Done", "Not needed", "Markus"}, set())


if __name__ == "__main__":
    unittest.main()
