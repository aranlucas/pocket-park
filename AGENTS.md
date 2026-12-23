## Verification

Run `pnpm run check:ci` for lint, formatting, Vitest, TypeScript, a production build, Chromium installation and browser journeys against the build. Allow about 25 seconds with Chromium cached. It skips hosted artifact uploads and deployment checks. On Linux, run `pnpm run test:browser:install --with-deps` first if system libraries are missing.

## Scripts: native first

Before adding a script file (`scripts/`, `bin/`, `tools/`, root `*.sh|*.py|*.mjs`) or a package script that runs one, take the first rung that works:

1. A flag or subcommand of a tool the repo already uses (`<tool> --help`).
2. Declarative config for that tool (`vite.config.ts`, `vitest.config.ts`, `tsconfig.json`, `oxfmt.config.ts`, `pnpm-workspace.yaml`).
3. A maintained plugin for that tool.
4. A one-line package.json script that calls a native command.
5. A test in the existing runner (Vitest), for anything that asserts.
6. A custom script, only for behavior specific to this repo. Its first comment names the native rung it couldn't use and why. It has a test in the existing runner, and the PR that adds it quotes that comment.

## Code: libraries first

Before hand-writing general-purpose code, use a well-maintained library: actively released, widely adopted, typed, and a fit for this stack. Reach for one already in the dependencies first. Write custom code for domain logic and for the glue no library covers. A PR that adds a dependency says why it was picked; a PR that hand-writes something a library covers names the library and why it didn't fit.

- Rigid-body physics, collision shapes, and stepping → `planck` (`World`, `Vec2`, `Circle`, and `Edge`).
- Saved progress and best-score validation → `zod`.

## Tests: behavior first

- Before adding a test, name the specific behavior, a credible mistake the test catches, and an independently justified expected result.
- Prefer small, fast, reliable tests with failures that identify the broken behavior. Use integration or E2E tests for interactions isolated tests cannot establish.
- Do not reproduce implementation logic in assertions or mocks.
- Protect contracts that survive behavior-preserving refactors.
- Distinguish temporary development scaffolding from maintainable checks.
- Never delete or weaken a failing test just to make the suite pass.
