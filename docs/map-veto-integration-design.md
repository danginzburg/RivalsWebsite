# Map veto integration — design

Once a match is scheduled, the live veto on its match page unlocks. Each team's captain, or an active roster member named as stand-in for that match, readies up. When both teams are ready, the server flips a coin. The winner chooses which team takes the first manual turn, then the veto starts. Admins can ready a team or force the flip. Everyone, including spectators, can watch the board live. Rescheduling keeps the ready check, coin flip and veto run; clearing the time pauses the veto until a new one is set. Editing the season pool clears any ready check or coin flip that has yet to start a run. A run already in progress keeps the pool it started with. This builds on `docs/map-veto-design.md`, which covers the VCT sequence, side picks and the stored run.

## Terms

- **Ready check**: the state before the veto starts. The server flips the coin after both teams mark themselves ready. _Avoid:_ lobby, check-in.
- **Coin flip**: the server's random choice of which team gets to choose the opener. The result is stored in `matches.veto_prep`. _Avoid:_ toss, seed.
- **Team A**: a slot in the turn order. The opening turn can belong to slot A or B, depending on the format and map pool.
- **Stand-in**: a rostered player who acts as the team's captain for the veto of one match only. _Avoid:_ sub captain, co-captain.
- **Legacy veto**: veto lines that were imported from Discord or typed in by an admin, stored in `map_vetoes` and match metadata. _Avoid:_ old veto.

## Why

> "When a match is initially scheduled, I believe we have to enter the maps in the veto manually from our old process. When its scheduled the veto process should be unlocked and available for admins and both captains to look and start. As well as spectators to look at the current veto process. Right now its not integrated as well as there is no process of a 'coin flip' to decide whos team 1 or team 2 in the process."

What exists today: `loadVeto` opens the run when the match page is read, so the first page view after scheduling silently flips the coin and starts the veto. Nobody sees the flip happen.

## Locked decisions

### 1. Ready check, then the coin flip (Q1)

Each team's captain marks their team ready. When both teams are ready, the server flips the coin and waits for the winner to choose the opening team. Loading the page leaves the veto in its current state.

- _Rejected A (auto-flip on first load):_ the flip happens unseen, and any visitor's page view starts the veto.
- _Rejected B (one-sided "Flip coin" button):_ one team could start the veto before the other is present.
- _Rejected C (flip when the match is scheduled):_ same problem: the flip happens unseen and long before anyone is there.

### 2. Per-match stand-in captain (Q7 → B)

A captain or an admin can name a rostered player as the team's stand-in for one match. The stand-in can ready up and take veto turns while they remain active on that team's roster.

- _Rejected A (rely on admins acting for the team):_ admins would become the bottleneck for every veto where a captain is subbed out.
- _Rejected C (permanent co-captain role):_ broader than what was asked for.

### 3. Rescheduling keeps the veto (Q8 → A, revised 2026-12-04)

A change to `scheduled_at` keeps the ready check, coin flip, veto run and stand-ins. Clearing the time pauses the veto ("The veto resumes once the match is scheduled") until a new one is set. A change of format, either team or the season still clears the run.

- _Rejected B (clean redo on every reschedule):_ originally chosen, then reversed: moving a match by a few minutes threw away a finished veto with no record of it.

## Routine choices

- **Q2 → A:** a completed site veto provides the match history. After the match has been played, a captain who vetoed off-site can submit the log with their results and replace an unfinished site run. An admin can reset a run before editing the legacy log. Discord imports yield to site runs. For older matches that closed with both legacy lines and an unfinished run, the page shows the legacy lines.
- **Q3 → A:** anyone can view the live board read-only. Action buttons appear only for the acting team's captain or stand-in, and for admins.
- **Q4 → A:** an admin can ready either team or force-start the veto, which flips immediately. Log this with `logAdminAction`.
- **Q5 → A:** a captain can switch their team's ready mark on and off until both teams are ready. An admin reset or a match configuration change clears the flip.
- **Q6 → A:** readying up uses the same captain check as the veto actions, extended to the stand-in (decision 2).

## Verified facts

- `src/lib/server/matches/veto.ts`: `openVeto` already does the random flip and stores `teamAId`, `teamBId` and `flippedAt`. `prepareVeto` blocks the veto until `scheduled_at` is set and a map pool exists.
- `VetoPanel.svelte` is already rendered on `src/routes/matches/[id]/+page.svelte` and shows "X won the coin flip". The panel can reset a veto and flip again.
- `/api/matches/[id]/veto` handles changes with optimistic locking on `veto_revision`.

## Risks

- The ready state needs to be stored somewhere before the run exists. Either `veto_run` gains a pre-flip state, or a new field is added. This affects the `veto_revision` locking and the Realtime payload.
- A stand-in field adds a permission path, so it needs tests for: a stand-in from the wrong team, a stand-in after the match has ended, and the stand-in being cleared.

## Deferred

None.

## Implementation notes

- The ready check and stand-ins are stored in `matches.veto_prep` (`supabase/migrations/20261201_001_match_veto_ready_check.sql`).
- A season pool edit bumps the revision of affected open matches in the same database transaction. Reads fetch that revision and season pool together.
- A database trigger (`update_match_veto_revision`) clears the veto when the format, a team or the season changes, so every code path that edits those is covered. A reschedule only bumps the revision (`supabase/migrations/20261203_001_version_match_veto_pool.sql`).
- The stand-in is picked on the veto panel, by the team's captain or an admin.
- The veto runs on `resolveVetoPool`: the season's `map_pool` minus `map_pool_retired`. `map_pool` stays the record of every map played that season, which the event page and stats use. A competitive pool's retired list follows the ranked rotation: the daily sync and each save retire maps that left it and restore maps that came back. A custom pool's retired list is set by the admin, and the pool editor tags maps that are out of the live ranked rotation. Retiring a map bumps open matches' revisions the same way a pool edit does (`supabase/migrations/20261204_001_veto_pool_retired_maps.sql`).
