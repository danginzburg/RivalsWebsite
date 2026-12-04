# Map veto: 10-minute captain test

**What you're checking:** can a captain who has never seen the veto make the ban they mean to, quickly, without help?

**Setup (you, before the call)**

- Run the dev server and open `http://localhost:5173/dev/veto-demo?teams=<their team>|<an opponent>` (team names exactly as in the database, separated by `|`). The demo only runs locally, so share your screen and give the captain remote control, or sit them at your machine.
- To reset between runs, switch to **Admin**, press **Restart demo**, then **Confirm restart**.
- Switch the view to **[their tag] captain** before they look at the screen. The demo lists teams alphabetically and the first one bans first. If their team is second, ban **Pearl** as the other captain first, so it's their turn.
- Have a stopwatch and this sheet. Record the screen if they agree.

**What you say (read it word for word)**

> "This is the map veto for a Bo3. You're the captain of [team]. I'll name a map. When I say go, ban it the way you would in a real match. Think out loud if you like. I can't help once we start, and there are no wrong answers. We're testing the page, not you."

**Tasks.** Start the timer on "go" and stop it when the ban is confirmed (the map shows as banned).

| #   | Say                                                                                                                        | Correct result                                        |
| --- | -------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------- |
| 1   | "Ban **Split**. Go."                                                                                                       | Split banned by their team                            |
| 2   | Switch to the opponent's captain view, ban any map as them, then switch back. "Whose turn is it, and what are they doing?" | They name the right team and action without scrolling |
| 3   | As admin, play forward until it's their pick. "Pick **Haven**. Go."                                                        | Haven picked                                          |
| 4   | Play forward to their side choice. "Start on **defense**. Go."                                                             | Defense chosen on the right map                       |

**Record for each task**

- Time to a correct result, in seconds.
- Misclicks: any click on the wrong map, the wrong button, or anything that isn't part of the route to the right answer.
- Wrong result: they confirmed a different map or side. Stop the task and note it; an admin can undo it.
- Hesitation: pauses over 3 seconds, and what they said during them.

**Afterwards, ask:**

1. "How did you know it was your turn?"
2. "Which colour is your team?" (They should answer without hunting.)
3. "Was anything you expected missing?"

**Pass bar (my suggestion):** task 1 under 15 s with zero misclicks, task 2 answered correctly in under 5 s, and no wrong results on any task.

| Task         | Seconds | Misclicks | Correct? | Notes |
| ------------ | ------- | --------- | -------- | ----- |
| 1 Ban Split  |         |           |          |       |
| 2 Whose turn |         |           |          |       |
| 3 Pick Haven |         |           |          |       |
| 4 Defense    |         |           |          |       |
