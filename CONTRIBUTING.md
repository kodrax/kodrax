# Contributing

Work is planned on the overseer board: every change belongs to a task (`TASK-…`) or a bug (`BUG-…`). One item gets one branch, one pull request and one squash commit on `main`. Nothing is pushed to `main` directly.

## Workflow

1. Pick a task or bug and create a worktree on its branch:

   ```sh
   overseer worktree start TASK-0013 --type ci --slug required-checks --json
   ```

   It creates `ci/TASK-0013-required-checks` from `origin/main` in `../kodrax.worktrees/TASK-0013-required-checks` and moves the item to in progress.
2. Commit as often as you like. The pull request is squash-merged, so its title becomes the commit on `main`.
3. Push and open a pull request with `overseer pr draft` as the body, then record it from the worktree: `overseer pr opened --url <url>`.
4. The pull request needs an approving review and these checks:
   - `check (node 22.18)` and `check (node 24)`: `node scripts/check-docs.mjs`, which checks every SRS requirement against the format of [section 1.2 of the SRS](docs/requirements/srs.md#12-requirement-format) and every relative link in the Markdown files.
   - `conventions`: the branch name and the pull request title.
5. After the merge, clean up with the pull request's head commit: `overseer worktree finish TASK-0013 --merged-head <sha> --pr <url>`.

If a task needs another task that is not merged yet, branch from that task's branch and set it as the pull request's base.

## Branch names

`<type>/<item-ID>-<slug>`: a type from the table, the board item ID, and a short lowercase slug with hyphens.

| Type | Use for | Example |
|---|---|---|
| `feat` | New behaviour | `feat/TASK-0032-ship-skill` |
| `fix` | Bug fixes (every `BUG-…` item) | `fix/BUG-0010-node-minimum` |
| `docs` | Documentation only | `docs/TASK-0012-srs-review` |
| `test` | Tests only | `test/TASK-0002-board-spa` |
| `ci` | CI workflows and repository automation | `ci/TASK-0013-required-checks` |
| `refactor` | Code changes without behaviour change | `refactor/TASK-0123-split-service` |
| `perf` | Performance work | `perf/TASK-0124-faster-search` |
| `build` | Build setup and dependencies | `build/TASK-0125-bump-mastra` |
| `chore` | Anything else | `chore/TASK-0126-tidy-scripts` |

Dependabot and Renovate branches are exempt.

## Pull request titles

`<type>: <summary> (<item-ID>)`, following [Conventional Commits](https://www.conventionalcommits.org/). The type and item ID must match the branch. An optional scope and `!` for breaking changes are allowed: `feat(cli)!: rename the --json output fields (TASK-0123)`.

Check before pushing:

```sh
.github/scripts/check-conventions.sh ci/TASK-0013-required-checks "ci: add the required checks (TASK-0013)"
node scripts/check-docs.mjs
```
