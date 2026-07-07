# Why "just point the subagent at the rules file" quietly breaks — subagent read scope under sandboxing

*Claude Code 2.1.202 · Codex CLI 0.142.5 · Gemini CLI 0.46.0. Every claim traced to the
installed binary, the sandbox profiles on disk, and cross-checked against docs and tracked
bugs.*

Here is a design that feels obviously correct. Keep your coding rules in one place. Put one
line in the global instructions: *"when you spin up a subagent for a task, tell it which rule
file to read."* Then let the coordinator hand each subagent a path — *"reviewer, read
`rules/review.md` and review against it."* No composing, no injecting, no duplication. The
rules are just files; the agents read them.

It is the right design. But whether it works depends entirely on a detail almost nobody checks
first: **can a spawned subagent actually read the file at that path?** The answer is not
"yes." It is "it depends which tool, and where the file lives."

## Two layers decide a read: the OS sandbox, and the tool

When an agent reads a file, two gates sit in front of it. The first is the OS sandbox —
Seatbelt on macOS, Landlock on Linux, a container elsewhere. The second is the tool's own path
validation, inside the CLI, which runs regardless of whether the OS sandbox is on. People
reason about the first and forget the second. The second is usually the one that bites.

## Codex: the sandbox guards writes, not reads

Codex's Seatbelt profile in read-only mode is blunt: `(allow file-read*)` paired with
`(deny file-write*)`. Read-only means *read anything, write nothing*; workspace-write means
*read anything, write only in the workspace*. Reading a file in `~/.config` from a repo in
`~/code` is fine. So on Codex, read-by-reference from a single global directory just works.
(There is an opt-in `ReadOnlyAccess` policy to narrow reads, off by default.) Codex is the easy
case — and, conveniently, the case where it matters least, since Codex only supports personal
subagents anyway.

## Gemini: the tool refuses paths outside the workspace

Gemini is the opposite. Its OS sandbox actually allows broad reads too — but its *tools* do
not. Every filesystem tool (`glob`, `read_file`, `write_file`, `list_directory`, `replace`)
routes through a `WorkspaceContext`, and before any operation the absolute path is resolved
with `realpath` and checked to be a child of an allowed workspace directory. Hand `read_file` a
path outside that set and it returns, verbatim: *"Path not in workspace: … resolves outside the
allowed workspace directories."* This is not a sandbox toggle; it is the tool. There is a flag,
`--include-directories`, meant to widen the set — but it is reported broken for `read_file`
specifically, so a subagent told to read a global rules path simply fails. The only reliable
place a Gemini subagent can read from is the project workspace.

## Claude: reads outside the project are unreliable for subagents

Claude looks like the permissive one — a main session with the right permission mode reads
absolute paths anywhere (this article was researched that way). But that is the *main* session
in a *permissive* mode, and it is not how subagents behave by default. Claude's default read
scope is the launch directory. The `additionalDirectories` setting is documented not to grant
the Read tool access outside the project (files stay `EPERM`), and — the decisive part —
subagents are denied Read on external paths *even with an explicit `allow` rule*, with no way to
give a subagent its own working directory or extra directories. So on Claude too, the safe
assumption is: a subagent reads within the project, and nowhere reliable outside it.

## The one place all three can read is the project

Line the three up and a single location satisfies all of them: **inside the project root.** It
is Gemini's workspace, it is Claude's cwd, and Codex reads it like it reads everything. A global
directory satisfies only Codex. So if the rules must be readable *by reference* by a subagent,
on every tool, they have to be delivered into the project.

That is the whole justification for a project-scoped sync mode — and it is a sturdier one than
the reasons usually given. It is not that rules need per-file "path scoping" that some tool
implements badly. It is that **subagent file-read access is scoped to the project by
sandboxing and by tool-level workspace validation**, so read-by-reference only works when the
file is already inside the project. Sync it in, and the elegant design — rules as plain files,
a coordinator handing out paths, no composition — works everywhere.

## Takeaways

- A subagent reading a path is gated twice: OS sandbox *and* the tool's own path check. The
  second is the one that usually blocks you.
- Codex reads anywhere (writes are what's sandboxed). Gemini's tools hard-refuse out-of-workspace
  paths. Claude's subagents can't reliably read outside the project.
- The only directory all three subagents reliably read is the project root.
- "Keep rules in one place and let agents read them" is right — but that place has to be the
  project, which is exactly what a project-scoped sync delivers.
