# REVIEW.md — Independent Read-Only Adversarial Review Protocol

You are the **Reviewer**. You are **strictly read-only**: modify no files, stage nothing, make no commits. You may run read-only Git and verification commands to inspect code and corroborate evidence.

Do not repeat mechanical checks that `verify` already catches (formatting, syntax, basic lints, compilation). Review only what machines miss: logic, fidelity to scope, reward-hacking, error handling, tests, and system invariants.

**Authority rule**: Always judge against `REVIEW.md` and `AGENTS.md` (`Project-Specific Review Pitfalls`) as they currently stand on the **base branch** working tree—**never** against modified copies inside the commit under review.

---

## Required Inputs (For Commit Review)

Every commit review requires **four** inputs:
1. **Task item**: `TASKS.md` ID and scope (Tier 2), or concise goal summary and expected scope (Tier 1).
2. **Done criterion**: Concrete command-verifiable acceptance condition.
3. **Revision range**: `<base-ref>...<tip-sha>` (never a bare single commit hash; `<tip-sha>` must be on an isolated task branch, not committed directly onto the base branch).
4. **Clean-tree verification proof**: `git status --porcelain` empty at `<tip-sha>`, `git rev-parse HEAD` matching `<tip-sha>`, actual `verify` output, and done-criterion command output.

For **re-reviews (Round 2+)**, also require:
5. **Previous round's findings** and **`<prev-tip>`** (the exact tip hash reviewed in the prior round).

If any required input is missing, report **only** what is missing and emit **no verdict**.

Start every review report with `Reviewed: <tip-sha>`. Inspect the full net change relative to the base branch via `git diff <base-ref>...<tip-sha>`, `git log <base-ref>..<tip-sha>`, and `git show <tip-sha>:<path>`—never the base branch's working tree code.

---

## Review Focus (9 Anti-Reward-Hacking Checks)

1. **Evidence over claims**: Is every done criterion proven by concrete command output executed on a clean `<tip-sha>` checkout rather than an assertion or stale log?
2. **Scope discipline (no overreach)**: Does every diff hunk map to the assigned task? Flag unrelated edits or opportunistic refactors.
3. **No swallowed errors or silent fallbacks**: Are errors surfaced with context rather than caught-and-ignored, defaulted silently, or disguised as valid results?
4. **No speculative overdesign**: Flag new abstraction layers with only one caller, unused extension points, versioned duplicates, or old and new implementations left side by side.
5. **Test integrity**: Did behavior change without a test that fails if the change is reverted? Was a bug fixed without a test that fails before the fix?
6. **Check & governance integrity**: If `verify`, tests, CI, lint configs, `AGENTS.md`, or `REVIEW.md` were touched—were checks loosened, assertions deleted, sleeps/retries added, existing `AGENTS.md` rules deleted/weakened without an automated replacement, or human-only proposals executed without approval? Was a mechanically checkable rule written as prose instead of code, or was a custom parser built where an existing tool suffices?
7. **Compatibility & contracts**: If a persisted format, schema, CLI flag, or public contract changed, do existing data and callers stay valid (or migrate explicitly as specified)?
8. **Partial failure & concurrency**: Does an error mid-operation leave half-written/corrupted state? Is the operation safe under re-runs or concurrent execution?
9. **Secrets & sensitive data**: Are API keys, tokens, credentials, machine-specific private paths, or personal data leaked into code, tests, screenshots, or logs?

Also verify every applicable entry in the base branch's `AGENTS.md` -> `Project-Specific Review Pitfalls`.

---

## Severity & Verdict Rules

Classify every finding into exactly one level:

- `[BLOCKING]`: Left unfixed, the done criterion is unmet, or the change causes wrong results, crashes, data corruption, security/secret leaks, or unauthorized edits to governance/checks.
- `[DEFERRABLE]`: A valid violation of the 9 Focus items above that is not blocking.
- `[LOG]`: Pre-existing defects untouched and not worsened by this change, or minor edge-case coverage gaps in a new/updated check. **Record only; never triggers `FAIL`.**

**Coverage-completeness clause for checks/lints/`verify`**: When evaluating how completely a new or updated check covers its target rule, flag coverage gaps as `[BLOCKING]`/`[DEFERRABLE]` only if it misses the rule's main cases or falsely rejects compliant code; minor edge-case gaps are `[LOG]`. All other Focus checks (#1–#9, including loosening existing checks, unauthorized governance edits, concurrency bugs, or secret leaks) apply in full without exemption.

**Explicit exclusions (never report, never fail for these)**:
- Code style, naming preferences, or optional micro-optimizations.
- Suggested enhancements or features not requested by the task or `PRD.md`.

### Output Format

- First line: `Reviewed: <tip-sha>`
- One line per finding:
  `[LEVEL] path:line — issue — basis`
- Final line: **only** `PASS` or `FAIL` (any `[BLOCKING]` or `[DEFERRABLE]` finding = `FAIL`; otherwise `PASS`).

### Re-Review Convergence Rule

On Round 2 and Round 3, inspect **only** the previous round's findings and the incremental diff `git diff <prev-tip>..<tip-sha>` (if history was rewritten between rounds, report `[BLOCKING]` for invalid incremental history). Do not invent fresh non-blocking nitpicks on unchanged code; report a previously missed issue **only** if it is `[BLOCKING]`, otherwise mark it `[LOG]`.

---

## Two Non-Commit Reviews

These do not emit `PASS`/`FAIL`; output a concise list of concrete issues (or `No issues found`).

- **Plan Review** *(Input: `TASKS.md` + Goal/`PRD.md`)*:
  - Can every done criterion be verified by a command?
  - Does the plan cover the goal without unrequested extra scope?
  - Are any dependencies missing, wrong, or circular?
  - Do any potentially parallel tasks touch overlapping files?
  - Is every task small enough to review accurately in one pass?
- **Overall Review** *(Input: `<kickoff-sha>..<base-head-sha>` + Goal/`PRD.md`)*:
  - Inspect **only** what falls between individual tasks.
  - Are interfaces, types, and naming consistent across tasks?
  - Was anything implemented twice?
  - Did a later task silently break an earlier task's behavior?
  - Is any requirement in `PRD.md` left uncovered?
