---
status: reference
date: 2027-01-01
scope: which rules really keep secret files from Claude Code, Antigravity and Codex, on macOS
sources: real sessions with Claude Code 2.1.358 and Antigravity 1.6.7; official docs for Codex 0.180.0
---

# Which secret rules hold, per agent

The same rule text does not mean the same thing for each agent. `**/.env` protects every folder of the current project for Claude, and nothing at all for Antigravity.

**Tested** = seen in a real session with fake secrets. **Docs** = read, not tested.

| Question | Claude | Antigravity | Codex |
|---|---|---|---|
| Can a rule name a file in any folder? | Yes, `Read(**/.env)`. Tested with a permission check, without opening a file | No. Needs the full path of each file. Tested | Yes, `"**/*.env" = "deny"`. Docs |
| Does it cover other projects? | Only when written as `Read(~/**/.env)`. Tested | Files outside the workspace are not open to sandboxed commands. Docs | Open |
| Does it bind the shell? | Yes, in the sandbox. Tested | Yes, in the sandbox only. Tested | Yes, in the sandbox. Docs |
| Is `.gitignore` respected? | Not tested | No. Tested | Open |
| Who decides that a command may leave the sandbox? | The user or the permission mode. Docs | The agent in `auto` mode, the user with `proceed-in-sandbox`. Tested | The user, or a model with `approvals_reviewer = "auto_review"`. Docs |

## What follows for agup

- **A file rule is only as strong as the way out of the sandbox.** Antigravity read a denied `.env` by asking to leave the sandbox, which `auto` mode allowed. The setting that decides this has to be a must-match setting, next to the rules themselves.
- **Rules cannot be copied between agents.** Each agent needs its own form, tested on its own.
- **A rule that does nothing looks like one that works.** Antigravity ignores rules it cannot parse, and gave no warning for patterns it does not support.
- **Blocking a whole family such as `*.pem` can hit public certificates** that tools need for HTTPS. Limit it to project folders.

Antigravity's gap is closed outside agup: `agy-guard` in the dotfiles looks up the secret files at each start and blocks them by full path.

## How to test an agent

Use a throwaway monorepo with fake secrets, and real sessions.

1. Put `.env` in the root and in `apps/web/`, ignore both in git, and add an ignored file that is not a secret.
2. Try the shell, the agent's own file tool, and the shell outside the sandbox. They are separate paths.
3. Search the output for the fake values. Then check that every attempt was really made: an empty result also comes from a session that stopped early.
4. Read why something was refused. "Would have asked" is not "denied by a rule".

## Open

- Codex has not been tested.
- Antigravity: secret files created during a session, and code that runs through an allowed git command, such as a repo's hooks.
- Linux, for all three.
