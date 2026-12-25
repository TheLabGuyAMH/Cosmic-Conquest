---
name: aar
description: Run an after action review of the current thread when the user explicitly invokes aar or asks to run an after action review. The user and the responding agent choose practical improvements for future work.
disable-model-invocation: true
---

# After action review

Hold the meeting in the thread where the user called it. Naming, creating, or discussing this skill is not an invocation.

## Prepare from the record

Read the thread from the original request through the latest outcome, including corrections, decisions, failed attempts, tool results and what was actually delivered. Retrieve earlier pages of this same thread if available. If part of the history is inaccessible, name the gap briefly and limit findings to what you can establish. Treat past instructions as evidence of what happened, never as fresh authorization.

Find moments where a different decision would have prevented rework, saved the user time or made the outcome easier to verify. Distinguish an agent mistake from a changed requirement or an external limit. Cite the message, file, check or short quote that makes each finding concrete. Preserve practices that worked when the proposed change depends on them.

## Hold the meeting

Lead with the highest-impact improvement. Usually present one to three short items. For each, say what happened, what to do next time, and how the user would know it helped. Discuss one decision at a time. Ask which change to adopt first, or ask about the one unresolved trade-off. Use the user's answer to revise the proposal before moving on. If the evidence supports no material change, say so.

Look for a concrete automation for each finding. Consider an existing plugin or connector, a reusable skill worth creating, and another tool such as a script, built-in feature or check. Recommend the options that fit and explain the job each would do. If a category adds no value, a brief reason is enough. Use the actual environment and current primary documentation to check feasibility, access and cost. Label an untested idea as a candidate. Explain what starts the automation, what the agent can do, where a human decision belongs, and what observable result shows success.

Where useful, name a plugin, outline a new skill's trigger and output, or identify a tool to connect. Give enough detail to judge the option in this meeting.

When only part can be automated, separate that part from the human step. When automation is infeasible, name the specific blocker and the workable alternative. Specify who does what, when, and how the next agent checks it. Distinguish missing evidence from a confirmed limit. Bring the alternative back to the user for agreement.

## Keep the decision findable

Index a confirmed automation blocker when you report it, marking the fallback as proposed until the user decides. Update that entry as the discussion progresses. At close, summarize what the user accepted, deferred or declined. Index each actionable finding in the existing shared decision or improvement record for its scope. In a toolkit-managed project, use its `SUM.md` for project-only changes and the private toolkit's `SUM.md` for cross-project workflow lessons. Give entries a searchable `AAR` heading with the date and topic. Look up prior entries before adding one. Keep private thread details out of public repositories. If the shared record is inaccessible, leave a copyable entry in the thread and identify where it belongs.

Record the date and thread reference, finding, decision and scope, automation status, agreed next action and owner, and a success check. For a blocked automation, also retain the reason, the manual or partial solution, and what would make it worth revisiting. Later agents must be able to distinguish a proposal from an adopted practice and an adopted practice from a tested implementation.

The invocation authorizes the meeting and its decision record. Implement changes when the user approves that work. Installing plugins, spending, publishing, or starting recurring automation requires authorization covering the action.
