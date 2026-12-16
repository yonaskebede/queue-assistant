# Crated — Release Process

## 1. Purpose
Develop and validate changes in GitLab UAT before promoting approved changes to GitHub production. The project owner approves and merges production pull requests.

## 2. Environments

| Setting | UAT | Production |
| --- | --- | --- |
| Repository | GitLab queue-assistant | GitHub yonaskebede/queue-assistant |
| Website | https://queue-assistant-7f081e.gitlab.io/ | https://yonaskebede.github.io/queue-assistant/ |
| Database | crated-uat | queue assistant |
| Spotify application | Crated UAT | Production Spotify app |
| Environment banner | Visible | Hidden |
| Deployment branch | main | main |

Each environment maintains its own configuration, authentication settings and backend secrets. Never copy secrets into source code.

## 3. Development and release lifecycle

1. Planning: create a GitLab work item with objective, requirements, acceptance criteria, dependencies and test cases. Assign a milestone and move to Ready.
2. Development: move to In progress and create a feature branch from current UAT main. Keep changes scoped to the work item.
3. Review: open a GitLab merge request targeting main. Review the diff, document risks, tests and rollback. Resolve blocking issues.
4. UAT deployment: merge after review and confirm the deployment pipeline passes. Move the work item to UAT.
5. Acceptance: execute feature acceptance criteria and relevant regression tests. Record pass/fail results and evidence. Fix blocking failures and retest. Move to Ready for release only after acceptance.
6. Promotion: identify the accepted UAT commit and approved file changes. Compare with current GitHub main, reconcile differences, and create a production feature branch and pull request. Record the GitLab work item, merge request, commit, pipeline and test results.
7. Production release: owner reviews the pull request, checks mergeability and approves the merge. Confirm GitHub Pages deployment.
8. Production validation: execute targeted regression tests, including environment isolation. Record results.
9. Closure: close work items only after production validation and documentation are complete. Track deferred issues separately.

## 4. File protection and promotion rules

- Shared application files currently eligible for promotion: index.html and favicon.svg. Review any new shared assets explicitly.
- Preserve each repository's config.js. Do not copy UAT settings into production or production settings into UAT.
- Preserve environment-specific deployment files, including .gitlab-ci.yml and GitHub workflow settings.
- Backend functions, database migrations, authentication settings and secrets require separate environment-specific review and deployment plans. Do not blindly copy or deploy them.
- Compare the approved UAT changes against production; do not overwrite unrelated production changes. Prefer exact reviewed source or patches over reconstruction from screenshots.
- Documentation may be synchronized independently of application releases.
- Never merge an entire UAT repository into production without reviewing the environment-specific differences.

## 5. Release gates

Before UAT merge: scope reviewed, configuration protected, available automated checks passed or their absence documented.
Before production merge: UAT deployment passed, acceptance and regression results recorded, blocking defects resolved, production diff reviewed, rollback plan documented and owner approval obtained.
After production merge: deployment successful, targeted browser checks passed and production data intact.

For configuration changes, test startup, banner visibility, session retention, existing data, Spotify read access, track search, write access, cloud synchronization, authentication and environment isolation. Use disposable UAT data; production writes must be intentional. For other changes, select relevant regression cases and document coverage.

## 6. Rollback

If a release causes a blocking failure, stop further promotion and record the incident. Identify the last known-good commit. Revert the offending merge or pull request through a reviewed change in the affected repository, then confirm deployment and repeat relevant regression checks. Revert means creating a new commit that reverses prior code changes, preserving history. Database changes and external Spotify writes are not automatically reversed by a code rollback; assess those separately before taking action. Do not reset shared history or restore a database blindly.

## 7. Release record template

- Work item / milestone:
- GitLab merge request / accepted commit:
- UAT pipeline:
- UAT acceptance and regression results:
- Approved files / environment-specific exclusions:
- GitHub pull request / production commit:
- Production deployment:
- Production regression results:
- Known defects / deferred tests:
- Rollback plan:
- Owner approval / closure date:

## 8. Initial infrastructure release record

- Baseline: Build 34.0 (v1.7.6).
- Original UAT acceptance: 57/57 manual tests passed.
- GitLab MR !38: separate application code from environment configuration; merge commit 5ba996a9.
- GitLab pipeline #3208101659: passed.
- UAT configuration regression: 10/10 passed.
- GitHub PR #37: production environment configuration; owner reported merged.
- Production configuration regression: 10/10 passed.
- Cumulative manual test executions: 77 passed, zero reported failures. These are not 77 distinct automated tests.
- Production configuration release accepted based on owner-reported browser tests.

## 9. Known limitations and follow-up

- Release promotion is manual. The initial production change was reconstructed from reviewed UAT changes, not compared byte-for-byte with GitLab source.
- GitLab deployment checks currently run on main after merge. Automated functional regression and pre-merge validation remain outstanding.
- Separate-user access isolation requires a second authorized test account.
- Both environments use the same Spotify account for current testing; playlists and playback queue are shared even though Crated databases are separate.
- Successful UAT token renewal requests were independently observed, but the exact Round 6 renewal invocation was not correlated.
- Persistent playlist membership indicators and recommendation row alignment are deferred to interface refinement.

Update this guide whenever the release process or environment architecture changes.
