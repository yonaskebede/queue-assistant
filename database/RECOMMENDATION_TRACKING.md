# Recommendation tracking and linked-playlist synchronization

## Scope
- Existing discovery sessions, feedback, and generated prompts remain intact. Quick queue behavior is unchanged, including intentionally queueing a track already in a playlist.
- Track Crated-originated matched/queued/player-opened/save/remove actions separately. A player opening is not evidence of playback. A successful playlist write is a confirmed save; retries of an activity upload are idempotent. History's Recommendations kept count reflects distinct Crated-saved recordings still present in the current linked playlist after a complete successful Spotify refresh. Removal in Crated or externally lowers the count; re-adding a previously saved recording restores it without inflating the metric. Lifetime save/removal events remain in the ledger. The count is not total playlist size or actual listens. If Spotify membership is unavailable or incomplete, display an unknown count, not zero. Existing sessions cannot establish past saves.
- History checks linked playlist content on opening, returning to the tab, and explicit Refresh; checks are read-only and in memory. Pagination is bracketed by Spotify snapshot IDs. Unknown or unavailable results are not treated as absent. Legacy free-text recommendations with no recorded Spotify ID remain unknown until matched. Exact URI/relinked-ID membership is displayed; duplicate save checks also use ISRC and possible title/artist matches. No Spotify music or playlist data is sent to an AI model. Existing native AI previews and Stats placeholder are unchanged.
- Adds to newly created linked playlists are recorded for each acknowledged chunk; removal events do not erase earlier saves or feedback. Pending activity uses account-specific local storage; cloud activity is fetched independently of existing project synchronization. A storage or network failure is surfaced in History. Existing JSON project backups do not include the separate activity ledger; do not delete pending activity storage before it syncs.
- Spotify has no atomic read-and-add transaction; a concurrent external playlist edit after the check is still possible. No write is automatically retried after an uncertain Spotify result; check Spotify first.

## Database deployment — required before production release
1. Review `database/recommendation-events.sql` with the project owner; confirm project composite PK and authenticated role grants in the target environment.
2. Resume the Crated UAT Supabase project, then apply the reviewed SQL through the environment-specific Supabase migration workflow. **Completed in UAT on Dec 29, 2026** (migration `20261229225157_recommendation_events`). Do not use production as a disposable test environment.
3. Verify the table, constraints, SELECT/INSERT grants, and owner-only RLS with two different disposable UAT users, including attempted select and cross-owner insert; unauthenticated access must be denied. Confirm duplicate insert replay doesn't create duplicate events.
4. Deploy the reviewed app branch in UAT. Run the checklist below; only promote after accepted UAT. Verify existing cloud sync and Spotify credentials are unchanged. Apply the reviewed additive migration separately in production before the owner merges the app PR.
5. There is no backfill or alteration of existing user data. The reviewed additive schema is installed in UAT and, after owner approval, in production. Existing tables and records are unchanged.

## UAT checklist
- [ ] Existing projects and all prior sessions/feedback load; Discover animation and 2×2 actions unchanged.
- [ ] Open linked History: refresh shows current playlist item count; a previously resolved matching track shows In Spotify playlist and a checkmark.
- [ ] Add a recommendation through History: after confirmed Spotify success, count increases once; refresh shows item present. Repeating a save of the same recording does not insert another track or raise the count.
- [ ] Queue a recommendation and open Spotify player: neither increases Recommendations kept. Existing feedback toggles work.
- [ ] Remove a saved track in Spotify Tracks; Recommendations kept decreases, membership becomes absent after refresh, and history remains. Remove all saved tracks (on Spotify or in Crated) and verify zero. Re-add one saved track externally and verify one retained recommendation after refresh.
- [ ] Legacy text-only history has no false membership claim; match/listen/save to establish Spotify ID.
- [ ] Check a playlist with >50 items, an episode, and an unavailable item; incomplete/read-denied snapshots never falsely report zero retained recommendations or say a track is absent, and a save cannot bypass the duplicate check.
- [ ] Create a linked playlist from liked recommendations; successful additions track individually. Empty creation records no saves.
- [ ] Simulate unavailable cloud sync: prior history and Spotify actions continue, pending activity remains local, retry synchronizes once. Reopen another device to verify confirmed activity is shared.
- [ ] Sign out and switch accounts while a refresh is running; no stale playlist or activity is shown to another account.
- [ ] Verify native AI preview remains labeled pending; prompts unchanged; Stats remains forthcoming.

## Rollback
Revert the app PR through a new reviewed commit. Leave the additive ledger and its RLS intact to preserve collected history; removing its table requires separate owner approval and data retention review. Spotify adds/removals are not undone by rollback.

## UAT database verification — Dec 29, 2026
- UAT project status ACTIVE_HEALTHY; existing composite project key verified before migration.
- Confirmed migration `20261229225157_recommendation_events` recorded; SELECT and INSERT granted to authenticated, UPDATE/DELETE denied, anonymous SELECT/INSERT denied, RLS enabled.
- Transactional tests with two temporary UAT accounts passed: owner read/write, cross-owner read/insert denial, foreign-key ownership isolation, idempotent duplicate replay, required playlist ID, append-only grants, and anonymous read/write denial. Fixtures rolled back.
- Advisors: no table security findings. Existing leaked-password-protection warning and unused-index notices (including the new, not-yet-used index) are nonblocking for this release; no auth setting changes made.
- Existing local checks: 25/25 pass. GitLab MR !39 merged to UAT main at `549469ff35678f5dfe5ede633a519d3d7a6af72f` after reconciling previously approved shared app assets. [UAT pipeline #3261978000](https://gitlab.com/ykstudio-group/queue-assistant/-/pipelines/3261978000) passed, including 25/25 test results and Pages artifact publishing. UAT config.js and backend preserved. Signed-in Spotify acceptance is pending; track results in [UAT work item #36](https://gitlab.com/ykstudio-group/queue-assistant/-/work_items/36). Production remained unmigrated at this initial UAT checkpoint.

## UAT feedback — count retained recommendations, not lifetime saves
User found a confirmed save count did not decrease when a song was removed. The prior metric was intentional lifetime event history, but does not represent acceptance. The revised UI uses live playlist membership for only Crated-saved tracks. Existing ledger and database migration unchanged. Historical event count remains available internally; no additional schema change or backfill required.

## Release approval and production readiness — Dec 29, 2026
- User approved proceeding after the retained-count correction was deployed to UAT. This is owner acceptance; individual manual checklist outcomes were not independently observed.
- UAT fix MR !40, merge commit `5b11675604f564c36e4601c995c73f5d740a9e15`, pipeline #3262088056 succeeded; 30/30 automated tests, including retained-count corrections.
- Production migration `20261230000744_recommendation_events` applied after checking environment configuration, existing composite PK and absence of the ledger. Only new table/index/policies/grants added. Production counts unchanged before/after: 18 crates, 73 sessions, 286 recommendation rows; ledger starts empty.
- Verified production RLS, owner-only SELECT/INSERT policies, authenticated SELECT/INSERT grants, denied authenticated UPDATE/DELETE and anonymous SELECT/INSERT, and PK/FK/check constraints. No table security findings in advisors; existing leaked-password-protection warning is unrelated and not changed. No disposable test writes in production.
- PR #57 ready for owner merge; post-deployment production smoke checks pending. No historical save backfill.
