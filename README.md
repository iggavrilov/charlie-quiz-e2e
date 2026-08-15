# Charlie Quiz E2E

Minimal Playwright and TypeScript scaffold for testing the Charlie registration quiz at `/uk/app/sign-up/long/charlie/age-range`.

The test separates completion of the registration UI from verification of its business effects. Navigation must not depend on a fixed step count, order, URL, or visible text because the quiz is dynamic and may expose multiple simultaneous A/B-test variants.

## Setup

```bash
npm install
npx playwright install chromium
```

Copy `.env.example` to `.env` and provide values appropriate for the test environment. Never commit credentials or test-user data.

## Environment variables

- `CHARLIE_TEST_PHONE`: test phone placeholder
- `CHARLIE_TEST_EMAIL`: base address used to generate unique plus-address aliases
- `CHARLIE_BASE_URL`: target base URL; defaults to `https://stage.allright.com`

## Test data

Each run generates a unique automation-labelled child, parent, and plus-address email identity. The phone number is supplied through `CHARLIE_TEST_PHONE`, while the base email address is supplied through `CHARLIE_TEST_EMAIL`. No secrets, credentials, or real user details are committed to the repository.

## Diagnostics

The network monitor captures critical `/api/` responses with 5xx statuses and successful user-related API calls. It also captures the created user ID, when present, from a successful `POST /api/v1/users` JSON response. Only sanitized response metadata and the user ID are retained; authentication headers, cookies, tokens, request bodies, phone numbers, and email addresses are intentionally not logged.

## Navigator strategy

The navigator does not assume a fixed step count or route sequence. It reacts to the interaction currently visible on the page: known identity and contact fields are handled explicitly, while answer choices are selected conservatively within the main quiz content. Dialog choices prefer a parent-related option when one is identifiable. Unknown controls produce a screenshot and a diagnostic error instead of being clicked randomly.

## Completion and verification

The first real staging run completed the Charlie UI flow at `/uk/app/dashboard`. Both `/request-gotten` and `/app/dashboard` are recognized terminal UI states, but neither URL alone proves that the business outcome succeeded.

Account creation is verified independently from a successful `POST /api/v1/users` response that returns a user ID. Trial lesson or request verification is intentionally pending clarification of the correct backend contract; no undocumented endpoint is assumed.

## Commands

```bash
npm test
npm run test:headed
npm run test:debug
npm run report
```
