## Verification

Run `pnpm run check:ci` (about 25 seconds with Chromium cached). It skips hosted artifact uploads and deployment checks. On Linux, run `pnpm run test:browser:install --with-deps` first if system libraries are missing.

## Conventions

- **Scripts:** before adding a script file, or a package script that runs one, try in order: an existing tool's flag, its declarative config, a maintained plugin, a one-line package.json command, a Vitest test. A custom script is only for repo-specific behavior: its first comment names the native option it couldn't use and why, it has a test, and the PR quotes that comment.
- **Libraries:** prefer a maintained, typed library over hand-written general-purpose code, starting with existing dependencies. A PR that adds one says why it was picked; a PR that hand-writes what a library covers names the library and why it didn't fit. Use `planck` for physics and collisions, and `zod` for saved progress and scores.
- **Tests:** before adding one, name the behavior, a credible mistake it catches, and an independently justified expected result. Assert on observable contracts, and do not mirror implementation logic in assertions or mocks. Use integration/E2E tests only for interactions isolated tests cannot establish. Remove temporary scaffolding.
- Never delete or weaken a failing test just to make the suite pass.
