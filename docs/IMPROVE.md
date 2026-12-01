# Improve the harness

Run this at Deploy, after the review fixes and before the merge.

1. Look at what went wrong on this change: the review's findings, what the person corrected, what the checks caught, and what a session noticed but left undone. If they aren't in this conversation, look in the conversations where the change was built and reviewed. A risk that the plan named and handled isn't a mistake.
   - Claude Code keeps each conversation as a `.jsonl` file in `~/.claude/projects/`, in the folder named after the repo's path. Match them to the change by date against `git log main..<branch>`.
   - They run to megabytes, so search them with a short script rather than reading them. The person's own messages are the `"type":"user"` entries that aren't tool results. The Stop hook's failures are the `"subtype":"stop_hook_summary"` entries whose `hookErrors` isn't empty. Each session's last message says what it couldn't do and what it noticed.
2. For a mistake that has happened twice, in this change or an earlier one, add the correction to AGENTS.md or docs/REVIEW.md, or suggest a change to docs/STANDARDS.md for the person to make. If a tool can catch it, add it to the checks instead. Earlier changes' mistakes are listed under "Seen once" in docs/STATUS.md. If a correction is already there and the mistake came back, find out why it didn't work, and strengthen it rather than repeat it.
3. Add each mistake that has happened only once to "Seen once" in this change's section of docs/STATUS.md: what went wrong, how it was caught, and the correction to make if it happens again.
4. Remove anything out of date in AGENTS.md, docs/REVIEW.md, docs/STATUS.md and this file.
5. Improve this file, so that the next round makes a better change. Keep this as the last step.
