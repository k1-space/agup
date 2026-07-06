# Changelog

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
