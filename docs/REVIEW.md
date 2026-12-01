# Review policy

Every change is reviewed against this policy before it merges. The reviewer reports its findings and doesn't change any code.

## Passes

Make a separate pass over every change for each of these:

- **Bugs:** the code does what it's meant to, including when something goes wrong.
- **Security:** no secrets or personal data are exposed, and nobody can do what they shouldn't.
- **Matches the spec and plan.md:** the change does what `docs/spec.md`, the area files in `docs/specs/` and plan.md say, with nothing missing and nothing extra.
- **Described by the spec:** flag any code that neither `docs/spec.md` nor an area file in `docs/specs/` describes. A change that adds or changes behavior updates, in the same change, each area file that describes it, and `docs/spec.md` when the summary or the index changes. Flag an area file the change left out of date, an area file missing from the index, and a section or decision whose number changed. Check each limit, setting and count an area file states against the code that sets it, and flag `docs/TECH_STACK.md` if the change alters the stack and leaves it behind.
- **Follows STANDARDS.md:** the change's code and tests follow `docs/STANDARDS.md`.

## Important

An Important finding must be fixed before the change merges. A finding is Important if the change breaks behavior that should work, leaks data or breaks a rule in AGENTS.md.

## Nits

A nit is a small point, such as style or naming, that doesn't block the merge. Report at most five per review.
