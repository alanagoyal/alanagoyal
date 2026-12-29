---
name: daily-improvement
description: select one verifiable website experiment for the daily improvement automation while rotating across apps and desktop features.
---

# daily improvement

before investigating code, review the last seven daily improvement prs, including open ones. use the automation run history to identify them when titles or branch names vary. inspect each pr's outcome to identify the primary app or desktop feature. classify work by what the user experiences: finder recents, repository browsing in finder, and finder file listings all count as finder, even when the diff is entirely in a shared api or storage helper.

exclude every primary area represented in those seven prs unless the owner explicitly asks for that area. check the app registry and desktop features, then investigate three eligible areas, starting with the least recently covered. choose one experiment with a specific benefit and a reproducible test. if none qualifies, look at another eligible area or report what you investigated. do not default to a recently featured app.

include the primary area and a link to the resulting pr in the run summary so the next run can reconstruct the rotation.
