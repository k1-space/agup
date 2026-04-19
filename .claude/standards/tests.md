# TST — Tests

**Golden rule:** a test must fail if, and only if, the intention behind the system is not met. Always ask "when does this fail?" — if the answer is "network blip" or "private helper renamed," the test is wrong.

## Structure

- **TST-1.** Three phases per test: setup → action → assertion. Universal.
- **TST-2.** Setup bears the complexity. Move fixture construction into named helpers; keep action + assertion readable.
- **TST-3.** Action mirrors real usage. If users click a button, the test clicks the button. Don't call internal handlers directly.
- **TST-4.** Test name describes WHAT, not HOW. `createUser makes user retrievable` ✓ — `createUser calls db.insert` ✗.

## Assertions

- **TST-5.** Assert external behavior through the public interface. No importing unexported symbols, no asserting private state.
- **TST-6.** Assert on output, not implementation path. `expect(mockParse).toHaveBeenCalled()` is a flag when the real question is "does the function return the right value."
- **TST-7.** One logical assertion per test. Multi-concern tests (`user + cart + checkout`) are flags.
- **TST-8.** Drop implicit-assertion redundancy. Equality check implies length; don't `expect(arr).toHaveLength(3)` before `expect(arr).toEqual([...])`.
- **TST-9.** No defensive `expect()` before an action. `fireEvent` already fails loudly if the element is missing.
- **TST-10.** For "this must never happen," use inverse assertions (waitFor + `expect(promise).rejects.toThrow()`). Plain `.not.toBe(...)` is racy — passes at t=0 even if the unwanted state appears later.

## Mocks & boundaries

- **TST-11.** Mock only at system boundaries: external APIs, time, randomness, filesystem (sometimes). Never mock your own modules or internal collaborators. Prefer real filesystem + temp dirs over mocking fs.
- **TST-12.** Test boundary = the test's intention. Unit vs integration is a choice per test. Neither is wrong; over-mocking is.
- **TST-13.** `mockClear` wipes calls; `mockReset` wipes calls + impl; `mockRestore` undoes a spy entirely. Default `mockReset: true` in vitest/bun config; `mockRestore` in `afterAll` for spies.

## Setup & teardown

- **TST-14.** Prefer disposable objects over `beforeEach`/`afterEach` when cleanup must survive failure. Return `{ instance, [Symbol.asyncDispose]() { ... } }`; use `await using x = createX()`. Colocates setup with cleanup; automatic on scope exit.
- **TST-15.** No shared state. Temp dirs via `fs.mkdtempSync` per test; cleanup in `finally`. Never touch real `~/Logbook`.
- **TST-15a.** No mutable module-scope variables reassigned in hooks (`let user; beforeEach(() => user = makeUser())`). Declare inside the test or return from a setup *function* the test calls directly.
- **TST-15b.** Reserve `beforeEach`/`afterEach` for genuine cleanup (server teardown, mock restoration). Not for setup-sharing — that's what functions are for.
- **TST-15c.** Avoid nested `describe`. One `describe` per file; tests as siblings. If you feel the urge to nest, split files instead — lets tests run in parallel and removes setup-trace burden.
- **TST-15d.** Inline arrange-act-assert inside each test. A reader should see the whole flow without jumping to hooks or upper scopes.
- **TST-15e.** AHA over DRY. Tolerate duplicated setup lines across 3 tests before abstracting. Premature helpers hurt readability more than they save keystrokes.

## Workflow

- **TST-16.** Tests survive internal refactor. If renaming a private function breaks a test, the test is wrong.
- **TST-17.** No horizontal slicing (all tests first, then all code). One test → one impl → next.
- **TST-18.** Write the test; watch it fail; then make it pass. A test that never failed is useless.
- **TST-19.** Flakes are bugs. Fix cause, don't retry.

## Process

- **TST-20.** Coverage is an audit tool, never a merge gate. Measures lines executed, not intentions verified.
- **TST-21.** Testability is design feedback. If setup dwarfs the code under test, fix the code — not the test.
- **TST-22.** Don't contort the public API for test convenience. Design for callers first.

## References

- `.claude/skills/tdd/tests.md`, `.claude/skills/tdd/mocking.md`
- Epic Web — Artem Zakharchenko posts on test anatomy, golden rule of assertions, test boundaries, inverse assertions, disposable objects, mock state, implicit assertions
- Kent C. Dodds — "Avoid Nesting when you're Testing" (kentcdodds.com/blog/avoid-nesting-when-youre-testing)
