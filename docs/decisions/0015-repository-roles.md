# 0015. kodrax works on a project's repositories as a maintainer or a contributor

- **Status**: Accepted
- **Date**: 2026-10-24
- **Scope**: the role kodrax takes in the repositories of a project it is installed in.

## Context

kodrax is installed in projects that have their own repositories, owners and rules. The owner decided on 2026-10-24 that, in those projects, kodrax "only should manage the repos as a maintainer or contributor, not as part of the kodrax project". The monorepo decision covers only kodrax's own code ([ADR 0011](0011-monorepo.md)).

Hosts already distinguish the two roles. A contributor proposes changes through branches and pull requests; a maintainer can also merge them and manage labels, branch protection, releases and settings.

## Decision

1. kodrax keeps the repository structure a project already has. It doesn't move a project's code into a layout of its own, and the project doesn't become part of kodrax.
2. For each repository it works on, kodrax acts in one of two roles, chosen by the user:
   - **Contributor**: kodrax works on branches and delivers through pull requests. It doesn't merge, push to the base branch or change repository settings.
   - **Maintainer**: kodrax may also merge pull requests and manage labels, branch protection, releases and repository settings, each through an approval point ([ADR 0013](0013-approvals.md)).
3. kodrax never goes beyond the permissions of the identity it uses on the host, whatever its role.
4. For a new project, the repository layout (one repository or several, monorepo or not) is a decision of that project, recorded in its own decision records, not imposed by kodrax.
5. **Delivery in both roles.** Every change, in either role, goes through a task worktree, a branch and a pull request: overseer's ship flow (`worktree start`, `pr draft`, `pr opened`, `worktree finish`), which kodrax runs through overseer's command line, since harness skills don't travel through ACP ([ADR 0007](0007-harness-connection-acp-first.md)). A maintainer never pushes to the base branch directly; its extra powers start at merging. *Resolved 2026-12-22.*
6. **Identity on the host.** By default kodrax acts with the user's own credentials (`gh` or `glab` sign-in, SSH keys). The user can configure an identity of kodrax's own for a repository, such as the `kodrax-agent[bot]` GitHub App, granted the role there; kodrax then requests only the permissions that role needs. *Resolved 2026-12-22.*
7. **Default role.** Contributor, the least privilege. *Resolved 2026-12-22.*
8. **Several repositories per project.** A project with several repositories (for example a backend and a frontend) has an umbrella repository that holds the documents, `.kodrax/project.yaml` and the overseer board, and holds the component repositories as git submodules. Each component keeps its own repository, history, structure and role. One board plans every component, so a frontend task can depend on a backend task. Each task names its component; its worktree, branch and pull request are in that component's repository, and after the merge the umbrella's submodule pointer is updated through an approval point. kodrax does this only through overseer's commands, which need the action items below; there is no interim path of kodrax's own. *Resolved 2026-12-22.*

## Options considered

| Option | Result |
|---|---|
| Maintainer or contributor, per repository | **Chosen.** |
| kodrax organises every project as a monorepo of its own | Rejected by the owner on 2026-10-24. |
| One full-access mode | Rejected. It can't keep kodrax to pull requests in repositories where it shouldn't merge. |
| Several repositories: each repository a separate project | Rejected on 2026-12-22. Cross-repository dependencies and one SRS for the product need one board. |
| Several repositories: an umbrella that lists component repositories in `.kodrax/project.yaml` and clones them | Rejected on 2026-12-22 in favour of submodules, which git and the hosts already understand. |
| Several repositories: kodrax creates component worktrees with git itself until overseer supports them | Rejected on 2026-12-22. One implementation, in overseer, used by kodrax. |

## Consequences

- The contributor role works with protected branches and fork-based flows; kodrax's delivery ends at an open pull request.
- Maintainer actions are approval points, and their auto-approval follows ADR 0013.
- The role is part of the shared project settings ([ADR 0003](0003-documentation-folder-and-management-modes.md)).
- In an umbrella repository, a task delivers in two steps: the pull request in the component, then the pointer update in the umbrella.
- Tested on 2026-12-22 with git and throwaway repositories: a new worktree of an umbrella has empty submodules until `git submodule update --init`; after it, each submodule is on a detached HEAD; a commit inside a submodule shows in the umbrella only as a pointer change. overseer 0.4.0's `worktree` and `pr` commands work only on the repository that holds `.overseer/`, so for a component task they would branch, diff and open the pull request in the umbrella.

## Action items

In the overseer repository, for several repositories per project (FR-REP-007). kodrax depends on the overseer release that ships them.

1. **Component repositories.** Read the umbrella's `.gitmodules` and list each submodule as a component repository with its path, URL and default branch (for example `overseer repos list --json`). Tasks and bugs get a `repository` field, the submodule path (empty means the umbrella), settable through `create_item`, `update_item` and the CLI.
2. **Settings per repository.** `base_branch`, `branch_pattern`, `worktree_root` and `worktree_setup` per component (`overseer config set <key> <value> --repo <path>`), defaulting to the umbrella's values and to the component remote's default branch.
3. **`worktree start`.** For an item with a repository, create the worktree and branch in that component's repository, from its base branch and in its worktree root, run its setup, and return `{repository, path, branch, base}`. `--base` stacks only on an item of the same repository; an unfinished dependency in another repository is a `CONFLICT` that names it.
4. **`pr draft` and `pr opened`.** Use the component's pull request template and `Closes` lines for the item's issue in the component's repository. Read the item ID from the component branch, and record `code_refs` with the component path as prefix (`back/src/…`).
5. **`worktree finish`.** Check the merge, remove the worktree and branches and fast-forward the base in the component's repository, and return `submodule: {path, pinned, merged_head}`.
6. **Pointer update.** A command such as `overseer submodule bump [<path>…] --json` that creates a branch in the umbrella moving the named submodule pointers to their merged heads, with a commit message naming the delivered items, and returns the branch for a pull request.
7. **`worktree list` and `doctor`.** Show each worktree's repository; `doctor` reports submodules that aren't initialised.
8. **Sync.** Bind each sync connection to a repository, so a component's items become issues in that component's GitHub or GitLab repository and its pull requests close them.
