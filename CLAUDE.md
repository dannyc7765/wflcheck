# CLAUDE.md

## Purpose
I'm using this project to learn and to get hired. Treat it as a portfolio piece I'll need to explain in interviews.

## Rules

### Explain decisions
- Briefly explain every non-obvious decision (library choice, data structure, architecture, trade-off) so I can defend it in an interview.
- Keep it short: what you chose, why, and the main alternative you rejected.

### Decision log
- Maintain `docs/DECISIONS.md`. For every meaningful technical choice, add a short entry in the same commit as the change: decision, alternatives considered, why, tradeoffs.
- If a later change reverses a decision, don't delete the old entry. Mark it "Superseded by #N" and add the new one.

### Keep it simple
- Only add a feature, library or abstraction if the current milestone needs it.
- Prefer the standard library and plain code over frameworks and patterns "for later".

### Tests
- Write tests for core logic (calculations, data transforms, business rules).
- Run the tests before saying a task is done, and report the result honestly.

### Commits
- Commit after each working step, with a clear message (e.g. `feat: add player value calculation`).
- Never commit broken code on purpose.

### Secrets
- Never commit secrets (API keys, tokens, passwords).
- Read config from environment variables. Keep `.env` in `.gitignore`.
- Keep a `.env.example` with every variable name and a placeholder value, updated whenever a variable is added.

### UI
- Mobile-first: design for small screens first, then scale up.
- The core feature must work without logging in. Add auth only if it's truly necessary, and explain why.
