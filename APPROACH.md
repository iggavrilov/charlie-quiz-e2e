# Charlie Quiz Automation Approach

## Goal

The stable contract for this flow is its business outcome:

- the registration flow can be completed;
- an account is created; and
- a trial lesson or request is created or booked.

The quiz UI is not the stable contract. It is intentionally dynamic and can change through concurrent A/B tests, including the number and order of questions, routes, wording, layouts, and controls. The permanent automation should therefore prove the outcome without assuming that one currently visible funnel is permanent.

## Deterministic coverage

The test should verify deterministically:

- that the UI reaches a recognized terminal state;
- that account creation succeeded;
- that no critical `/api/` response returned a 5xx status;
- that a trial lesson or request was created once the supported backend contract is confirmed; and
- where identifiers are available, that the account and trial/request belong to the same test run.

Success text alone is insufficient. Text can change with localization, copy experiments, or redesigns, and a success screen can render even when a downstream operation has failed. UI completion and business verification are therefore separate concerns: the navigator reports where the UI ended, while API evidence verifies the created entities.

## What should not be hardcoded

The permanent E2E test should not assert:

- an exact number of quiz steps;
- a fixed step order;
- an exact route sequence;
- exact question wording;
- a particular A/B variant; or
- an exact DOM structure.

Hardcoding these details would make the test report product experiments and harmless copy/layout changes as regressions. Selectors should prefer semantic roles and stable input attributes, with route hints used only to classify the current interaction rather than encode the whole journey.

## Adaptive navigation

The implemented navigator reacts to the currently visible interaction type instead of following a numbered script. It provides:

- explicit handling for child name, parent name, phone, and email fields;
- conservative answer selection scoped to the active quiz content;
- handling for dialogs and modal choices;
- handling for informational screens with a Continue action;
- progress detection for both automatic navigation and same-route UI transitions;
- a bounded interaction loop to prevent infinite navigation; and
- safe failure with a screenshot and a concise description of visible controls when the state is unknown.

Generic navigation does not click the first button on the page. It excludes navigation, header, support, media, close, and skip controls and operates within the active quiz container.

The first real staging exercise navigated 22 interactions through the current variant without using a fixed 21-step script. The additional interactions came from actual control behavior such as dialogs and multi-select progression, demonstrating why screen counts should not be the test contract.

## AI-agent usage

An AI navigation agent could complement deterministic automation by exploring future variants whose controls have not yet been modeled. It could classify an unknown screen, suggest a selector, or provide broader exploratory coverage.

AI should not determine the final PASS/FAIL result. Account and trial/request verification must remain deterministic and based on supported system evidence. The current implementation intentionally has no LLM dependency so that it remains small, explainable, and reliable within the assignment's 4–6 hour scope.

## A/B strategy

The suite should not attempt every combination of concurrent experiments in every run. That would create an expensive and potentially unbounded matrix.

A practical strategy is to:

- let scheduled tests naturally exercise assigned variants over time;
- record non-sensitive experiment metadata when the platform exposes it;
- aggregate which variants have been observed; and
- add focused, forced-variant tests for high-risk experiments if the platform supports deterministic assignment.

This provides useful breadth without turning one business smoke test into exhaustive experiment testing.

## CI/CD

Recommended execution layers are:

- lightweight deterministic checks on every relevant pull request;
- selective execution of the full side-effecting business smoke for changes affecting registration or booking when appropriate;
- one full business smoke test after a staging deployment; and
- a scheduled full-flow smoke several times per day.

The full flow creates real staging entities and depends on deployed services. It should not run blindly for every unrelated pull request, which would add latency, consume test data, and introduce failures caused by shared-environment availability rather than the proposed code change. Selective PR execution can be controlled by affected paths or an explicit label, while post-deployment and scheduled runs provide continuous end-to-end coverage.

## Test data and side effects

Each run generates a unique, automation-labelled child, parent, and plus-address email identity. The base email and phone are supplied through local or CI environment variables; private values are never stored in the repository.

Generated accounts and requests should ideally carry an automation marker and have a supported cleanup or expiry policy. Staging creates real entities, so successful end-to-end executions should be controlled. One successful run is normally sufficient for a diagnostic task; repeated executions should be reserved for scheduled coverage or verification of a relevant change.

## Diagnostics

Failures retain evidence needed for investigation:

- Playwright trace;
- failure screenshot;
- failure video;
- sanitized interaction history containing route and handler type;
- monitoring of critical `/api/` 5xx responses; and
- sanitized metadata from the successful account-creation response, including the created user ID when returned.

Authorization headers, cookies, access or refresh tokens, request bodies, phone numbers, and email addresses are not logged.

## Risks and limitations

- **A/B nondeterminism:** scheduled runs may encounter different funnels and make failures harder to reproduce without experiment metadata.
- **External dependencies:** shared staging APIs, analytics, scheduling services, and other integrations can affect the flow independently of the application change.
- **Test-data pollution:** each completed run can create persistent users or requests unless cleanup is available.
- **CAPTCHA or OTP:** these controls require a supported test-environment bypass or test provider; automation should not attempt to defeat production protections.
- **Unknown controls:** a future interaction type can stop navigation. The current design fails safely and captures diagnostics instead of clicking randomly.
- **AI nondeterminism:** if an AI navigation layer is added, its decisions may vary and must remain separate from deterministic business assertions.
- **Trial verification contract:** the supported API or data contract for proving the trial/request relationship has not yet been confirmed.

## Current implementation findings

Non-sensitive findings from exploration and the first real automated staging exercise are:

- the live staging flow differed from the visible 21-step assumption;
- the adaptive navigator handled 22 interactions;
- one observed automated run finished at `/uk/app/dashboard`;
- another manually observed flow finished at `/uk/app/request-gotten`;
- `POST /api/v1/users` succeeded during the automated run;
- its response returned a created user ID, providing deterministic evidence of account creation;
- no critical `/api/` 5xx responses occurred;
- the correct backend contract for trial/request verification still requires clarification.

Reaching either the dashboard or request-gotten route proves only that the UI flow reached a recognized terminal state. It does not, by itself, prove the complete business outcome or that a trial/request was created.
