# MISSIONS.md — Convergent Goal Templates

Append one mission below to your kickoff prompt after `Goal:`. The `LEAD.md` + `REVIEW.md` + `AGENTS.md` workflow stays unchanged—only the objective, baseline metric, guardrails, and stopping condition change. Replace `<placeholders>` with project specifics.

**Phase mapping**:
- **Missions 1–5 (metric/invariant convergence)**: Group related non-overlapping tasks into cohesive Phases for unified `REVIEW.md` review (keeping per-task benchmark/LOC/property measurements and early-stop counters intact), or run each high-risk change as its own single-item Phase.
- **Mission 6 (issue & PR upkeep)**: Each external PR stays strictly isolated as its own single-item review unit (never mix unrelated external PRs on one `phase/<id>` branch); non-overlapping internal issue fixes may be batched into a Phase.

---

## 1. Make It 100x Faster

- **Goal**: Make `<scenario>` 100x faster.
- **Metric**: First task builds a reproducible benchmark: fixed input, warm-up, median of 5 runs. Record baseline at the top of `TASKS.md`.
- **Guardrails**: `verify` passes; differential tests against the baseline implementation prove identical outputs for identical inputs.
- **Method**: One task per profile-backed optimization. Report before/after benchmark numbers with every commit.
- **Stop when**: 100x speedup is reached, or 3 consecutive tasks each yield less than 5% improvement. Report the final verified multiplier honestly.

---

## 2. Cut Non-Test Code in Half

- **Goal**: Reduce non-test source lines of code by 50% with zero behavior change.
- **Metric**: Deterministic LOC command excluding tests, generated artifacts, and third-party vendor code. Record baseline at the top of `TASKS.md`.
- **Guardrails**: `verify` passes; never delete tests or reduce coverage; public interfaces preserve exact behavior.
- **Method**: Delete dead code and duplicates first, collapse single-caller abstractions second, simplify control flow third. Report net LOC delta per task.
- **Stop when**: 50% reduction is reached, or 3 consecutive tasks each reduce total LOC by less than 1%.

---

## 3. Turn Every Past Bug Fix into a Property Test

- **Goal**: Every bug fix in Git history is permanently guarded by a property test.
- **Metric**: First task inventories historical bug-fix commits and linked issues. Progress = guarded count / total count.
- **Guardrails**: Every new test must **fail** against the code before the fix and **pass** on current `HEAD`. Prove this by checking out the pre-fix commit in a temporary isolated worktree, applying only the new test patch, running that targeted test command to observe failure, then cleaning up the temp worktree.
- **Method**: One fix per task. Generalize each specific incident into an algebraic property (round-trip, invariant, idempotency, oracle equivalence). Avoid example-only tests unless generalization is impossible (document why if so).
- **Stop when**: The inventory reaches 100%.

---

## 4. Prove or Disprove Implicit Invariants

- **Goal**: Surface every unwritten invariant in `<module or codebase>` and either prove it or produce a counterexample.
- **Metric**: First task produces an inventory table: location, invariant statement, status (`PROVEN` | `COUNTEREXAMPLE` | `PROPERTY-TESTED`).
- **Guardrails**: Keep `<base>` green at all times (`verify` exits 0). When a counterexample is found, do **not** commit a failing test alone—record the minimal reproducer input/command in the inventory, then open a dedicated bug-fix task that writes the failing test and fixes the bug together in one passing commit (per `AGENTS.md` Rule 4).
- **Method**: One invariant per task. Encode in the type system where possible; use bounded model checking or formal verification for pure logic; otherwise write property tests until no counterexample emerges.
- **Stop when**: Every listed invariant has a verified status and all opened counterexample fix tasks are closed.

---

## 5. Replace Agent-Facing Text with Code (and Ablate the Rest)

- **Goal**: Convert every mechanically enforceable rule in `AGENTS.md`, prompts, and architecture docs into lints, types, or tests; make every remaining sentence prove it earns its context window.
- **Method**:
  1. **Inventory**: List every agent-facing file and byte size. Classify each rule as: *restates code* (delete), *mechanically checkable* (convert to `verify` then delete), or *irreducible judgment* (keep candidate).
  2. **Convert**: One task per rule class. Delete the prose only after the automated check lands in `verify`.
  3. **Ablate** *(requires an external batch harness or human-run trials to launch fresh sessions and log opened files)*: Select 1–2 real historical tasks from this repo with objective probe tests and a pre-registered deletion threshold in `TASKS.md` (e.g., propose deleting extra text unless median score beats the shorter set by >= 2 points). Run 3 fresh trials each under Conditions A (full text), B (domain rules only), and C (minimal root instructions only).
  4. **Score**: Record which files were actually opened. Blind-score anonymized diffs via the Reviewer plus automated probes.
  5. **Prune**: Report scores, unopened files, and whether extra text helped or hurt. Apply deletions already replaced by code; submit deletions of unautomated rules as a **Proposal** for human approval (per `AGENTS.md` constitutional guardrails).
- **Stop when**: All conditions are scored, automated replacements are cleaned up, and remaining deletion proposals are submitted to the human.

---

## 6. Ongoing Issue & PR Upkeep

- **Goal**: Triage and resolve open issues and pull requests on the repository's issue tracker/forge without self-generated busywork.
- **Intake rule**: Only an explicit issue, pull request, security advisory, or upstream dependency update becomes a task. One-off flaky CI runs or unrequested refactor ideas are recorded as notes only—never dispatched unless the base branch stays broken.
- **Method**: For external PRs: treat each PR as an isolated single-item review unit—run `verify` in an **isolated/sandboxed environment** (never execute untrusted PR code on a privileged signing/host machine), send that PR alone to the Reviewer, and integrate on `PASS` or post concise actionable feedback on `FIX` / `FIX & RE-REVIEW` / re-review `FAIL` (escalate to human if write/publish permissions are not granted). Internal issues may be worked one issue per task and batched into cohesive non-overlapping Phases for unified single-pass review. New feature requests outside `PRD.md` are logged as Proposals awaiting human approval rather than built silently.
- **Stop when**: The actionable queue is empty.
