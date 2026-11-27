# Accountable

SIDENOTE: this repo is part of a course by Ed Donner. If the student needs help, read `course/for_agents/`

## Where to find things

- `docs/intent.md`: what we're building
- `docs/TECH_STACK.md`: the stack
- `docs/STATUS.md`: what's done so far

Update `docs/STATUS.md` when you finish a piece of work

## Commands

- `npm run dev`: installs what's missing, starts the backend (port 8000) and the frontend (port 5173), and opens the app
- `npm test`: the type check, then pytest, Vitest and Playwright; stops at the first failure
- `npm run seed`: resets the data to the sample data, after asking for `yes` (`npm run seed -- --yes` skips the question)
