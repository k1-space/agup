# Changelog

## [0.5.0-rc.5](https://github.com/k1-space/agup/compare/v0.5.0-rc.4...v0.5.0-rc.5) (2027-01-02)

### Features

* **codex:** add surgical plan application and strict post-condition checks ([#175](https://github.com/k1-space/agup/issues/175)) ([05eb984](https://github.com/k1-space/agup/commit/05eb984feb2c5eeef7a32015b168f1b3babfbe0b)), references [#164](https://github.com/k1-space/agup/issues/164)

## [0.5.0-rc.4](https://github.com/k1-space/agup/compare/v0.5.0-rc.3...v0.5.0-rc.4) (2027-01-02)

### Features

* **codex:** add TOML lexical scanner, parser, and value formatter ([#174](https://github.com/k1-space/agup/issues/174)) ([eb189ba](https://github.com/k1-space/agup/commit/eb189ba50a03b9862e683e8f5feeca72f56af7d0)), references [#164](https://github.com/k1-space/agup/issues/164)

## [0.5.0-rc.3](https://github.com/k1-space/agup/compare/v0.5.0-rc.2...v0.5.0-rc.3) (2027-01-02)

### Features

* **settings:** support nested must-match prefixes, silent agent-only, and Codex secret redaction ([#173](https://github.com/k1-space/agup/issues/173)) ([b2708c8](https://github.com/k1-space/agup/commit/b2708c8eeff6acfa585c41bf94daa0d52bc82f78)), references [#164](https://github.com/k1-space/agup/issues/164)

## [0.5.0-rc.2](https://github.com/k1-space/agup/compare/v0.5.0-rc.1...v0.5.0-rc.2) (2027-01-01)

### Bug Fixes

* **sync:** stop writing a policy file Antigravity never reads ([d8a3bef](https://github.com/k1-space/agup/commit/d8a3bef6fbc96d1bec5b324c9fb41b1c7427e75d)), references [#170](https://github.com/k1-space/agup/issues/170)

## [0.5.0-rc.1](https://github.com/k1-space/agup/compare/v0.5.0-rc.0...v0.5.0-rc.1) (2027-01-01)

### ⚠ BREAKING CHANGES

* **sync:** `agup sync` no longer targets Gemini CLI and
  `--agent gemini` is rejected as an unknown agent. Files written by
  earlier versions are not removed; delete them by hand:
  ~/.gemini/GEMINI.md, ~/.gemini/settings.json, the agup-written files in
  ~/.gemini/agents/ and ~/.gemini/hooks/, ~/.gemini/policies/agup.toml,
  and ~/.cache/agup/.out/gemini/. Keep everything else in ~/.gemini:
  AGENTS.md, antigravity-cli/, config/ and policies/agup-antigravity.toml
  belong to Antigravity.

### Features

* **sync:** drop Gemini CLI support ([1139652](https://github.com/k1-space/agup/commit/11396520df08b7b3e03b1ad8100b8828665b0af2))
* **sync:** keep and report outside changes to Claude's settings ([f4f546b](https://github.com/k1-space/agup/commit/f4f546b32c309809a10982a8a755a30301c39f12))
* **sync:** restore and report drift in Antigravity's settings ([#167](https://github.com/k1-space/agup/issues/167)) ([4e56721](https://github.com/k1-space/agup/commit/4e567210cb4c547de87be79cdf36a71793082326)), references [#165](https://github.com/k1-space/agup/issues/165)

### Bug Fixes

* **sync:** report only real changes in a dry run ([c6cc06b](https://github.com/k1-space/agup/commit/c6cc06befddad46636c59dfe752f308ec8c555b7))
* **sync:** say what changed since the last sync ([b70f733](https://github.com/k1-space/agup/commit/b70f7339aaa0868894f3f3961e9109ecc74543c6))

## [0.5.0-rc.0](https://github.com/k1-space/agup/compare/v0.4.0...v0.5.0-rc.0) (2026-12-31)

### Features

* **sync:** resolve $HOME and $XDG_CACHE_HOME in owned settings ([#153](https://github.com/k1-space/agup/issues/153)) ([5bedf9c](https://github.com/k1-space/agup/commit/5bedf9c3387bc8c64a623bdf9c28c85fd646a58a))

## [0.4.0](https://github.com/snhasani/agup/compare/v0.4.0-rc.3...v0.4.0) (2026-08-19)

## [0.4.0-rc.3](https://github.com/snhasani/agup/compare/v0.4.0-rc.2...v0.4.0-rc.3) (2026-08-19)

### Features

* **adapter:** register antigravity adapter and nested subagent materialization ([fec3b29](https://github.com/snhasani/agup/commit/fec3b29811b0431ac842808bb85f39dd5712f6ee))
* **adapter:** support surgical JSON settings merge for antigravity ([2597697](https://github.com/snhasani/agup/commit/2597697ddd3477f2185aa5881f086296b933a667))
* **subagent:** add antigravity subagent transformer and target support ([d54d769](https://github.com/snhasani/agup/commit/d54d7691b1154b403b419f725beb0688f9b4f3a3))

### Bug Fixes

* **adapter:** isolate antigravity policy target ([17c25b7](https://github.com/snhasani/agup/commit/17c25b7c061b858467fac2e7d96316f2d8ad629e))

## [0.4.0-rc.2](https://github.com/snhasani/agup/compare/v0.4.0-rc.1...v0.4.0-rc.2) (2026-08-18)

### Features

* **codex:** tag agup-managed config.toml entries with provenance markers ([1d6a958](https://github.com/snhasani/agup/commit/1d6a958067f52634e2493f788aab4ef5d283ab85))

### Bug Fixes

* **codex:** limit legacy hook-block removal to one match per canonical ([420a5ec](https://github.com/snhasani/agup/commit/420a5ec39a579850e58821e81f281f21e9f05e73))
* **codex:** never remove an unmarked hook block, even on canonical match ([b8c314c](https://github.com/snhasani/agup/commit/b8c314cf665d4461ba727c0a5fdaecb05d0f4428))
* **codex:** pair opening hook annotations across comments ([87344e4](https://github.com/snhasani/agup/commit/87344e4ee3ba2429d02271a1dfa24af325e4b06c))
* **codex:** scope hook-block removal to agup-marked blocks and clean orphaned closing markers ([a936026](https://github.com/snhasani/agup/commit/a936026015f03e5e88501ec8703081dbcf6145da))
* **sync:** inject the merge instant via SyncConfig instead of reading the clock inline ([fcec9e8](https://github.com/snhasani/agup/commit/fcec9e8a73122063ce5eaf1ab4fa318cead4206d))

## [0.4.0-rc.1](https://github.com/snhasani/agup/compare/v0.4.0-rc.0...v0.4.0-rc.1) (2026-08-17)

### Features

* **subagents:** support target-scoped metadata ([bf8b16a](https://github.com/snhasani/agup/commit/bf8b16aa6848adf353134f4ac0efc971f8a09ee0))

### Bug Fixes

* **subagents:** complete target metadata validation ([2857ded](https://github.com/snhasani/agup/commit/2857ded810e2b2e47aedb6058e99d98e575f75a0))
* **subagents:** validate and clean global agent mappings ([6c9c4ed](https://github.com/snhasani/agup/commit/6c9c4ed8693a4e7480e0f2b520a0f2932aa0f068))

## [0.4.0-rc.0](https://github.com/snhasani/agup/compare/v0.3.0...v0.4.0-rc.0) (2026-08-17)

### Features

* **hooks:** distribute shared RTK hooks ([083cd54](https://github.com/snhasani/agup/commit/083cd54bb0fc88087a8ac7bbdbcc8a49f3cf42b6))

### Bug Fixes

* **gemini:** allow RTK rewrites without prompt ([0b4a7d2](https://github.com/snhasani/agup/commit/0b4a7d22c44f93b76caf25a55226a843334019e3))

## [0.3.0](https://github.com/snhasani/agup/compare/v0.3.0-rc.9...v0.3.0) (2026-07-15)

## [0.3.0-rc.9](https://github.com/snhasani/agup/compare/v0.3.0-rc.8...v0.3.0-rc.9) (2026-07-15)

### Bug Fixes

* **codex:** surgical config.toml removal via provenance footprint ([#127](https://github.com/snhasani/agup/issues/127)) ([9345797](https://github.com/snhasani/agup/commit/9345797ca95452bde586535000b48713e2fc2b50)), closes [#117](https://github.com/snhasani/agup/issues/117)

## [0.3.0-rc.8](https://github.com/snhasani/agup/compare/v0.3.0-rc.7...v0.3.0-rc.8) (2026-07-13)

### Bug Fixes

* **sync:** fully own claude/gemini settings — replace, not merge ([#116](https://github.com/snhasani/agup/issues/116)) ([8d508dd](https://github.com/snhasani/agup/commit/8d508dd0693e24e2f365da1e526075d6d9a67cc6)), closes [#117](https://github.com/snhasani/agup/issues/117)

## [0.3.0-rc.7](https://github.com/snhasani/agup/compare/v0.3.0-rc.6...v0.3.0-rc.7) (2026-07-10)

## [0.3.0-rc.6](https://github.com/snhasani/agup/compare/v0.3.0-rc.5...v0.3.0-rc.6) (2026-07-10)

### Features

* **codex:** warn when subagent frontmatter fields are dropped ([#113](https://github.com/snhasani/agup/issues/113)) ([f27a253](https://github.com/snhasani/agup/commit/f27a253ef83aa048db5ffd731b3f1a473508b784)), closes [#98](https://github.com/snhasani/agup/issues/98) [#106](https://github.com/snhasani/agup/issues/106)

## [0.3.0-rc.5](https://github.com/snhasani/agup/compare/v0.3.0-rc.4...v0.3.0-rc.5) (2026-07-10)

### Features

* **sync:** verbosity levels and richer sync output ([#110](https://github.com/snhasani/agup/issues/110)) ([fe79416](https://github.com/snhasani/agup/commit/fe79416c2af588bae193e5b2a715128e4a63809c)), closes [#109](https://github.com/snhasani/agup/issues/109) [#109](https://github.com/snhasani/agup/issues/109)

## [0.3.0-rc.4](https://github.com/snhasani/agup/compare/v0.3.0-rc.3...v0.3.0-rc.4) (2026-07-10)

### Bug Fixes

* **sync:** reject unrecognized arguments instead of silently ignoring ([#107](https://github.com/snhasani/agup/issues/107)) ([6a1cb5d](https://github.com/snhasani/agup/commit/6a1cb5d7c223590d7670018cb5cc0ebfc14a0798))

## [0.3.0-rc.3](https://github.com/snhasani/agup/compare/v0.3.0-rc.2...v0.3.0-rc.3) (2026-07-10)

### Features

* **sync:** guard foreign subagent/policy files and warn on stripped Gemini fields ([#105](https://github.com/snhasani/agup/issues/105)) ([dc44abd](https://github.com/snhasani/agup/commit/dc44abde6988ac5760f6f0250716e18b271fd123)), closes [#96](https://github.com/snhasani/agup/issues/96) [#98](https://github.com/snhasani/agup/issues/98) [#96](https://github.com/snhasani/agup/issues/96) [#98](https://github.com/snhasani/agup/issues/98) [#98](https://github.com/snhasani/agup/issues/98)

## [0.3.0-rc.2](https://github.com/snhasani/agup/compare/v0.3.0-rc.1...v0.3.0-rc.2) (2026-07-10)

### Bug Fixes

* **sync:** isolate per-adapter failures and error on unknown --agent ([#103](https://github.com/snhasani/agup/issues/103)) ([e5f48b1](https://github.com/snhasani/agup/commit/e5f48b17197ebae9d8d7b69293863dba21218364)), closes [#93](https://github.com/snhasani/agup/issues/93) [#95](https://github.com/snhasani/agup/issues/95)
* **sync:** refuse to delete a pre-existing regular instructions file ([#101](https://github.com/snhasani/agup/issues/101)) ([4c7abfc](https://github.com/snhasani/agup/commit/4c7abfc0c6bde23880165732493df7773726d0c4)), closes [#92](https://github.com/snhasani/agup/issues/92)
* **sync:** warn on missing rule/subagent dirs and recurse into nested rules ([#104](https://github.com/snhasani/agup/issues/104)) ([3a9b8d4](https://github.com/snhasani/agup/commit/3a9b8d42f19f48780751602299141866e55aed87)), closes [pre-#42](https://github.com/snhasani/pre-/issues/42) [#91](https://github.com/snhasani/agup/issues/91) [#97](https://github.com/snhasani/agup/issues/97) [#97](https://github.com/snhasani/agup/issues/97) [#97](https://github.com/snhasani/agup/issues/97) [#91](https://github.com/snhasani/agup/issues/91) [#97](https://github.com/snhasani/agup/issues/97) [#42](https://github.com/snhasani/agup/issues/42) [#97](https://github.com/snhasani/agup/issues/97) [#97](https://github.com/snhasani/agup/issues/97)

## [0.3.0-rc.1](https://github.com/snhasani/agup/compare/v0.3.0-rc.0...v0.3.0-rc.1) (2026-07-09)

### Bug Fixes

* **sync:** resolve relative --out/AGUP_OUT to an absolute path ([#90](https://github.com/snhasani/agup/issues/90)) ([19a08a6](https://github.com/snhasani/agup/commit/19a08a66582214f40140aa3eb608b05108abbcd7)), closes [#89](https://github.com/snhasani/agup/issues/89)

## [0.3.0-rc.0](https://github.com/snhasani/agup/compare/v0.2.1...v0.3.0-rc.0) (2026-07-09)

### Features

* **cli:** distinguish local/dev builds in --version output ([#88](https://github.com/snhasani/agup/issues/88)) ([a0eea55](https://github.com/snhasani/agup/commit/a0eea5540a78b44e76cb886dc48c414e7b58f5a1)), closes [#84](https://github.com/snhasani/agup/issues/84) [#84](https://github.com/snhasani/agup/issues/84)
* **codex-config:** deliver Codex hook sync via array-of-tables merge ([#72](https://github.com/snhasani/agup/issues/72)) ([7b00ac4](https://github.com/snhasani/agup/commit/7b00ac408f4576e4ac2ae93657c7abcf96a550f6)), closes [#69](https://github.com/snhasani/agup/issues/69) [65/#66](https://github.com/65/agup/issues/66) [#69](https://github.com/snhasani/agup/issues/69) [#69](https://github.com/snhasani/agup/issues/69) [#69](https://github.com/snhasani/agup/issues/69)
* **codex:** surgically merge global ~/.codex/config.toml ([#48](https://github.com/snhasani/agup/issues/48)) ([#60](https://github.com/snhasani/agup/issues/60)) ([b3976ff](https://github.com/snhasani/agup/commit/b3976ffd79a8129982525571d9871d040825d917))
* **gemini:** deep-merge global ~/.gemini/settings.json ([#47](https://github.com/snhasani/agup/issues/47)) ([#59](https://github.com/snhasani/agup/issues/59)) ([b60cf61](https://github.com/snhasani/agup/commit/b60cf616fdf0efe90365a51a069c4b50220683b7)), closes [#46](https://github.com/snhasani/agup/issues/46)
* **gemini:** transform subagents to strict reduced schema, materialize locally ([#45](https://github.com/snhasani/agup/issues/45)) ([#56](https://github.com/snhasani/agup/issues/56)) ([28feae7](https://github.com/snhasani/agup/commit/28feae760b0b644b4ee16c3d82f45d65864b8ff3)), closes [#43](https://github.com/snhasani/agup/issues/43) [#44](https://github.com/snhasani/agup/issues/44)
* **sync-local:** materialize Claude subagents into the workspace ([#43](https://github.com/snhasani/agup/issues/43)) ([#55](https://github.com/snhasani/agup/issues/55)) ([5c5c1c9](https://github.com/snhasani/agup/commit/5c5c1c93bd10881c416ea91eaca684e0fc3bac08)), closes [#42](https://github.com/snhasani/agup/issues/42)
* **sync:** add --out / $AGUP_OUT flag for write-target override ([#86](https://github.com/snhasani/agup/issues/86)) ([c5aa9bc](https://github.com/snhasani/agup/commit/c5aa9bc80e64890b483b6b6e3ff43ed181c1f9fc)), closes [#82](https://github.com/snhasani/agup/issues/82)
* **sync:** deliver Codex subagents as global TOML with per-target effort validation ([#44](https://github.com/snhasani/agup/issues/44)) ([#57](https://github.com/snhasani/agup/issues/57)) ([70c4190](https://github.com/snhasani/agup/commit/70c419078ffe372d0d76654a9f0c95efd7bc2f05)), closes [#45](https://github.com/snhasani/agup/issues/45)
* **sync:** deliver global permissions parity across Claude/Codex/Gemini ([#71](https://github.com/snhasani/agup/issues/71)) ([9f3b519](https://github.com/snhasani/agup/commit/9f3b51979ec4edc0e44982a66f84856819813895)), closes [#66](https://github.com/snhasani/agup/issues/66) [#66](https://github.com/snhasani/agup/issues/66)
* **sync:** deliver global subagent parity, remove local-delivery machinery ([#68](https://github.com/snhasani/agup/issues/68)) ([f506a66](https://github.com/snhasani/agup/commit/f506a6601301a35f278a344927a1b8b6cd127a4e)), closes [#64](https://github.com/snhasani/agup/issues/64) [#63](https://github.com/snhasani/agup/issues/63) [#42-52](https://github.com/snhasani/agup/issues/42-52) [#63-66](https://github.com/snhasani/agup/issues/63-66) [#64](https://github.com/snhasani/agup/issues/64)
* **sync:** warn on Codex override-shadow and byte-budget truncation ([#46](https://github.com/snhasani/agup/issues/46)) ([#58](https://github.com/snhasani/agup/issues/58)) ([0f993e3](https://github.com/snhasani/agup/commit/0f993e3af1d251d4cb500e375b4b4b6365429928))

### Bug Fixes

* **codex:** remove false-positive byte-budget truncation warning ([#81](https://github.com/snhasani/agup/issues/81)) ([9ad3502](https://github.com/snhasani/agup/commit/9ad3502e22050c868d185d21b2e5844bdeb1784b)), closes [#79](https://github.com/snhasani/agup/issues/79)
* **fs:** dedupe hook objects structurally on JSON settings merge ([#70](https://github.com/snhasani/agup/issues/70)) ([ef3276e](https://github.com/snhasani/agup/commit/ef3276ebd4c9d3bd95ffbb94bca804500aafb8d5)), closes [#66](https://github.com/snhasani/agup/issues/66) [#65](https://github.com/snhasani/agup/issues/65) [#69](https://github.com/snhasani/agup/issues/69) [#65](https://github.com/snhasani/agup/issues/65) [#66](https://github.com/snhasani/agup/issues/66) [#69](https://github.com/snhasani/agup/issues/69) [#65](https://github.com/snhasani/agup/issues/65)

### Reverts

* Revert "docs(plans): pivot v0.3 to global-only delivery (#61)" (#62) ([222d06a](https://github.com/snhasani/agup/commit/222d06a3c59016e70a335e674e8bc8d25ee37bce)), closes [#61](https://github.com/snhasani/agup/issues/61) [#62](https://github.com/snhasani/agup/issues/62)

## [0.2.1](https://github.com/snhasani/agup/compare/v0.2.1-rc.0...v0.2.1) (2026-07-06)

## [0.2.1-rc.0](https://github.com/snhasani/agup/compare/v0.2.0...v0.2.1-rc.0) (2026-07-06)

### Bug Fixes

* **release:** don't force pre-release flag on stable releases ([9e0aa65](https://github.com/snhasani/agup/commit/9e0aa65a20a75ab8fb2267d914ba35462e1c7a51))

## [0.2.0](https://github.com/snhasani/agup/compare/v0.2.0-rc.2...v0.2.0) (2026-07-06)

## [0.2.0-rc.2](https://github.com/snhasani/agup/compare/v0.2.0-rc.1...v0.2.0-rc.2) (2026-05-01)

### Bug Fixes

* **cli:** add sync --help subcommand and document --local flag ([5f17097](https://github.com/snhasani/agup/commit/5f17097edcb5398c56c317f3eddc2bdf77658924))
* **sync-local:** error on missing agentsHome instead of silent 0-rule success ([afd9f55](https://github.com/snhasani/agup/commit/afd9f555b1f0475a393170e2b8a1c9104978a660)), closes [#29](https://github.com/snhasani/agup/issues/29)

## [0.2.0-rc.1](https://github.com/snhasani/agup/compare/v0.2.0-rc.0...v0.2.0-rc.1) (2026-05-01)

### Features

* **sync:** agup sync --local — copy rules into .claude/rules/ ([#27](https://github.com/snhasani/agup/issues/27)) ([b5e9ed7](https://github.com/snhasani/agup/commit/b5e9ed7295b05c727e2e847922e8c13c1d2491e7)), closes [#26](https://github.com/snhasani/agup/issues/26) [#28](https://github.com/snhasani/agup/issues/28)

## [0.2.0-rc.0](https://github.com/snhasani/agup/compare/v0.3.0-rc.0...v0.2.0-rc.0) (2026-04-20)

### Features

* **compose:** annotation refactor — HTML comment sentinels ([#24](https://github.com/snhasani/agup/issues/24)) ([e4a2c71](https://github.com/snhasani/agup/commit/e4a2c71ad73502587d6e09a6fab146928a855c20)), closes [#13](https://github.com/snhasani/agup/issues/13) [#22](https://github.com/snhasani/agup/issues/22) [#25](https://github.com/snhasani/agup/issues/25)

## [0.3.0-rc.0](https://github.com/snhasani/agup/compare/v0.1.0...v0.3.0-rc.0) (2026-04-20)

### Features

* **adapter:** add AgentAdapter type and CLAUDE_ADAPTER ([286dead](https://github.com/snhasani/agup/commit/286dead5aba271ddff9bf7242a1ecbf5a65fda5c))
* **ci:** trigger check on approved label from reviewer agent ([5a3850b](https://github.com/snhasani/agup/commit/5a3850bbfeda5987458fe28d860094b39a9302b3))
* **compose:** add composeInstructions pure function ([be1ce1c](https://github.com/snhasani/agup/commit/be1ce1c5c74088de5811fafac2ccb58bf3d8f017))
* **reviewer:** check CI status as fast path before reviewing ([33befdf](https://github.com/snhasani/agup/commit/33befdf9c1e94b1ba7e5e949ee2e2cf50c353ae0))
* **reviewer:** check off PR test plan boxes on LGTM ([124158e](https://github.com/snhasani/agup/commit/124158e3e2f6c32a66bb521d8db7c62484761e96))
* **sync:** rewrite sync with compose+cache+symlink ([8fe1300](https://github.com/snhasani/agup/commit/8fe13008a718395c11f8e5274853158cf4e07ab0))

### Bug Fixes

* **adapter:** export AgentAdapter type (MOD-2) ([0553145](https://github.com/snhasani/agup/commit/0553145e2a78d0539a2aa07190055166ec4c06d0))
* **agents:** reviewer posts comment instead of request-changes ([e8d3fa7](https://github.com/snhasani/agup/commit/e8d3fa7a01b545b27540aad9db517f6f1d03d04a))
* **clean:** update sentinel to # agup: composed ([8ca8d57](https://github.com/snhasani/agup/commit/8ca8d5793bb0b8c27749a858fc493406aae2bfdb))
* **cli:** read VERSION from package.json instead of hardcoding ([cc0a1c2](https://github.com/snhasani/agup/commit/cc0a1c2dd16582e82839ca4ca5b40a1a1f2d725d))
* **package:** bump version to 0.2.0 to match cli.ts VERSION constant ([7d8c3d3](https://github.com/snhasani/agup/commit/7d8c3d37966ea233ddaa6d589fe95ea22d909ebb))
* **sync:** destructure force, skip foreign symlinks, remove dead dryRun guard ([387351c](https://github.com/snhasani/agup/commit/387351cbda347e8f4d26cb88f2c62a692c11d65a))
