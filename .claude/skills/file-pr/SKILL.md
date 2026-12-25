---
name: file-pr
description: Deliver a finished, authorized change through proportional validation, then push straight to the default branch; a review only when the owner asks, one by a different model provider included. Pull requests only where the task or repository requires one; no auto-merge or standing watchers.
disable-model-invocation: true
---

# Deliver a Finished Change

Follow the repository's authorized delivery policy. The default here is a direct push once the change is validated; no routine pull request and no review unless the owner asks, a review by a different model provider included.

1. **Prepare.** Start from the latest default branch and work on it. Keep only changes that belong to the requested outcome and preserve unrelated work. When the task or the repository's own delivery rules require a pull request, use the pull-request exception below instead of step 4.
2. **Validate.** Run the project's checks that this change and its real risks need, and inspect the result the user will see. Stop once further checks would not change the decision.
3. **Commit.** Write a plain-language message: what changes for the user and what was checked. End with one short provenance line naming the harness and model when available.
4. **Push.** Push straight to the default branch with a normal fast-forward push. If the remote moved, reconcile safely and rerun the affected checks before pushing. Never force-push the default branch. A cloud thread that starts on its own side branch commits as it goes and pushes that branch before every turn ends, pushing more often only where a push starts no build; the default branch moves when the work is done, and the side branch is deleted once the default branch holds it. A deployment that the push triggers automatically is part of this delivery.
## Owner gates

Check authorization before any dependent step: spending, account changes, irreversible actions, external messages, publishing, trading, production deployment, publicly listing a product, ongoing monitoring, new recurring automation and human-only sign-in, passwords, codes, approval prompts or credential/permission grants need authorization covering that action. Authorized read-only account checks do not require a new approval. An authorized push covers its automatic deployment. State the precise need and continue unaffected work.

## Pull-request exception

Only when the task or the repository requires a pull request: update an existing one rather than opening a duplicate, wait for required checks inside the session with a bounded wait, and merge only where the owner has authorized agents to merge, applying the owner gate. Otherwise leave it open and say why. No auto-merge, no subscribing to pull-request activity, no standing watcher.

Report the pushed commit, or the pull request and its final state. Use `babysit-pr` only after the user explicitly asks to watch a specific pull request.
