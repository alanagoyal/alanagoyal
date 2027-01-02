---
name: daily-improvement
description: choose and verify one website experiment for the daily automation or an explicit improvement sweep. rotate across apps and desktop features, weighing macos fidelity, usability, bugs, performance, and code health.
---

# daily improvement

aim for one ambitious, specific result that a reviewer can verify in a focused change. for a targeted request, follow the requested scope and use the applicable verification steps.

## rotate before investigating code

1. review the last seven daily improvement prs, including open ones. use bb automation run history to identify them when titles or branches vary. inspect each outcome and classify by the primary experience. finder recents, repository browsing, and file listings all count as finder (including #412), even when only a shared api changed. count each pr once across follow-ups.
2. exclude every primary area represented in those seven prs unless the owner explicitly requests it. check the app registry in `lib/app-config.ts` and desktop features such as the dock, window management, menu bar, lock screen, and notification center. check recent default-branch changes and open prs for overlap. revisit rejected ideas only with new evidence.
3. investigate three eligible areas, starting with the least recently covered. consider different kinds of improvements. for each, identify the current behavior or maintenance cost, the proposed gain, what must stay the same, and a reproducible way to tell the difference.
4. choose the strongest demonstrated benefit relative to risk. favor neglected areas and simpler changes when benefits are comparable. if none qualifies, investigate another eligible area or report the candidates and why they fell short. skip cosmetic churn and placeholder prs.

## establish evidence before editing

start from the latest default branch, preserve unrelated work, and read applicable repo instructions and living docs. exercise the unchanged flow first. use the evidence that fits the experiment.

- **macos fidelity and usability** — look for missing interactions, cross-app handoffs, accessibility barriers, or empty and offline states. ground macos claims in direct observation or apple documentation and record the source. define desktop and touch behavior, including adjacent actions such as a card and its nested controls. use only personal facts and assets supplied by the owner or already in the repo.
- **bugs** — reproduce the failure and write a focused regression test that fails before the fix. check related lifecycle, async, error, and restore paths where relevant.
- **performance** — record a baseline on representative input. repeat the same workload after the change, compare outputs for correctness, and report operation counts or repeated timings with units and conditions.
- **code health** — identify a responsibility that can disappear. prioritize competing state owners, duplicated rules, redundant effects, and obsolete paths. trace readers, writers, persistence, cleanup, and async completions. test observable behavior before refactoring. before deleting apparently unused code, check indirect callers, registries, framework entrypoints, scripts, side effects, and history. moving code, matching type shapes, or reducing line count alone is insufficient.

## implement and verify

- keep one coherent change. reuse existing patterns and preserve user data, saved state, routes, and app availability. read `docs/design-system.md` before ui work. update living docs when their guidance changes.
- for affected interactions, compare the same flows before and after in a desktop browser and with mobile touch emulation. replay adjacent actions and relevant empty, error, accessibility, dark mode, and reload states. for desktop-only apps, verify the existing mobile fallback.
- for ui changes, capture matched before-and-after screenshots or video against the current version. include desktop and mobile evidence, label native references accurately, and attach reviewer-accessible media to the pr. keep review captures outside the repo.
- run focused tests and `npm run check`. review the diff for unrelated changes. investigate failures against the baseline without weakening checks. report any verification blocker precisely.
- close only task-created tabs, windows, and servers, even on failure. preserve the owner's workspace.

## report the outcome

for a verified scheduled improvement, open one concise lowercase pr on a dedicated branch. explain what changed, how to reproduce the comparison, what stayed intact, and the checks performed. for cleanup, name the maintenance burden removed. include relevant measurements, sources, and visual evidence. verify the pr link and leave merging to the owner.

include the primary area and pr link in the lowercase run summary so the next run can reconstruct rotation. if nothing shipped, summarize the evidence and any useful follow-up.
