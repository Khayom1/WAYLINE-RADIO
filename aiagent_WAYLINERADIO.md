# AI Agent Coordination — WAYLINE-RADIO

> Shared handoff and activity register for every AI agent, coding assistant, and automation working anywhere in this repository.
> Repository: `Khayom1/WAYLINE-RADIO`
> Integration branch: `main` only
> Last document update: 2026-12-02 (UTC date; individual entries must use exact timestamps)

## Purpose

This file makes concurrent AI work visible. Every agent must identify who it is, what it is doing, which parts of the repository it is touching, what it has completed, how the work was validated, and what remains. The repository owner and other agents should be able to understand the current state without guessing or duplicating work.

## Mandatory rules for every agent

1. **Read this file before starting work.** Check active entries and recent handoffs.
2. **Register before editing code.** Add a separate entry identifying the agent and the actual run/session. Do not start implementation until the registration is committed to `main`.
3. **Use `main` only.** Do not create or use another implementation branch and do not create a PR for your own changes.
4. **Declare scope.** List the workstreams and files/directories you intend to modify. Avoid overlapping active ownership. If overlap is unavoidable, coordinate in this file first and do not edit the same files concurrently.
5. **Update during work.** Refresh your entry after each substantial workstream or validated batch, especially when scope, status, commits, tests, or blockers change.
6. **Preserve other agents' entries.** Never replace the document with a stale copy, delete another agent's record, or claim another agent's work as your own.
7. **Validate honestly.** Record exact commands or CI workflow links and distinguish passed, failed, skipped, and pending checks. Never claim a pending check passed.
8. **Finish with a handoff.** Mark your run `completed` only after work and required validation are complete. Otherwise mark it `blocked` or `in_progress` and explain the blocker.
9. **Protect secrets.** Never record API keys, tokens, passwords, private credentials, personal data, or sensitive environment values.
10. **Do not infer inactivity.** An old timestamp or `in_progress` label does not prove an agent is still active or has stopped. Check actual run/commit/CI evidence before taking over overlapping work.

## Required agent entry template

Copy this template for each new agent/run. Keep one distinct entry per run; do not reuse another agent's identity.

### [Agent name] — [run/session ID]

- **Agent identity / role:** [name and what kind of agent this is]
- **Repository:** Khayom1/WAYLINE-RADIO
- **Branch:** main
- **Run/session ID:** [actual ID, or `unknown`]
- **Started at (UTC):** [ISO-8601 timestamp]
- **Last updated (UTC):** [ISO-8601 timestamp]
- **Status:** planned | in_progress | blocked | completed
- **Objective:** [clear statement of the work]
- **Active workstreams:** [substantial features or engineering tasks]
- **Files / areas owned for this run:** [paths or directories]
- **Main HEAD at start:** [full SHA]
- **Commits created by this agent:** [full SHA + technical purpose; write `none yet` if none]
- **Validation:** [exact tests/checks and passed/failed/pending status; include workflow URLs]
- **Failures / blockers:** [specific evidence, or `none known`]
- **Next actions:** [concrete next steps]
- **Handoff / coordination notes:** [integration risks, files other agents should avoid, or useful findings]

---

## Active agent runs

_No agent run has registered in this document yet. The first agent must add its entry here before implementation._

## Completed run handoffs

_Move completed entries here without deleting their technical handoff information. Keep recent history concise but retain commit SHAs, validation evidence, and unfinished follow-up items._

## Coordination notes

- The current integration branch is `main`.
- Before each document update, fetch the latest `main` and re-read this file. Preserve concurrent changes.
- If the expected main HEAD changes before the update, rebuild the update on top of the new HEAD; never force-push.
- This document records agent-reported activity. Verify commits and CI independently before relying on claims.
