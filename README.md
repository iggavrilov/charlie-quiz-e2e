# Charlie Quiz E2E

Playwright and TypeScript automation for the dynamic Charlie registration quiz on the All Right staging environment. The project navigates changing quiz variants adaptively and separates UI completion from deterministic verification of backend business effects.

See [APPROACH.md](./APPROACH.md) for the full test strategy, A/B coverage model, CI/CD recommendations, risks, and findings from staging exploration.

## Status

Account creation verification is implemented. Trial lesson/request verification is pending confirmation of the supported backend contract and is intentionally not inferred from `/request-gotten` or `/app/dashboard`.

## Architecture

- `src/quiz/navigator.ts` reacts to visible inputs, choices, dialogs, and Continue controls without assuming a fixed route sequence.
- `src/data/test-user.ts` creates a unique automation identity for every run.
- `src/diagnostics/network-monitor.ts` records sanitized API diagnostics and captures successful account creation.
- `src/api/business-verifier.ts` verifies that account creation returned a user ID.
- `tests/registration.spec.ts` composes navigation, diagnostics, and deterministic assertions.

## Repository structure

```text
charlie-quiz-e2e/
├── src/
│   ├── api/business-verifier.ts
│   ├── data/test-user.ts
│   ├── diagnostics/network-monitor.ts
│   └── quiz/navigator.ts
├── tests/registration.spec.ts
├── .env.example
├── APPROACH.md
├── playwright.config.ts
├── package.json
└── tsconfig.json
```

## Prerequisites

- Node.js and npm
- Access to the staging environment
- Private test phone and email values suitable for staging

## Installation

```bash
npm install
npx playwright install chromium
```

## Environment configuration

Copy `.env.example` to `.env` and provide private test values locally:

```dotenv
CHARLIE_BASE_URL=https://stage.allright.com
CHARLIE_TEST_PHONE=
CHARLIE_TEST_EMAIL=
```

`CHARLIE_TEST_EMAIL` is used as the base for a unique plus-address alias on each run. `.env` is ignored by Git and must not be committed.

## Commands

```bash
npm test
npm run test:headed
npm run test:debug
npm run report
```

## Current verification

The test currently verifies that:

- the adaptive UI flow reaches a recognized terminal state (`/request-gotten` or `/app/dashboard`);
- no critical `/api/` 5xx response was observed; and
- a successful `POST /api/v1/users` response returned a created user ID.

Trial lesson/request verification is intentionally pending clarification of the supported backend contract. A terminal UI route alone is not treated as proof that a trial or request was created.

## Diagnostics and artifacts

On failure, Playwright retains a trace, screenshot, and video under `test-results/`. The test also produces sanitized interaction and API metadata. It does not log private contact data, request bodies, authorization headers, cookies, or tokens.

Use the HTML report after a test run with:

```bash
npm run report
```
