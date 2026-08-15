import { expect, test } from '@playwright/test';
import { BusinessVerifier } from '../src/api/business-verifier';
import { createTestUser } from '../src/data/test-user';
import { NetworkMonitor } from '../src/diagnostics/network-monitor';
import { navigateQuiz, type QuizNavigationResult } from '../src/quiz/navigator';

test('Charlie registration creates user and trial lesson', async ({ page }) => {
  const testUser = createTestUser();
  const monitor = new NetworkMonitor(page);
  let result: QuizNavigationResult | undefined;

  monitor.start();
  try {
    await page.goto('/uk/app/sign-up/long/charlie/age-range');
    result = await navigateQuiz(page, testUser);
  } finally {
    await monitor.stop();
  }

  if (!result) throw new Error('Quiz navigation did not return a result');

  const criticalFailures = monitor.getCriticalFailures();
  const accountVerification = new BusinessVerifier(monitor).verifyAccountCreation();
  console.info(`Charlie run: ${testUser.runId}`);
  console.info(`Handled interactions: ${result.interactions.length}`);
  console.info(`Final URL: ${result.finalUrl}`);
  console.info(`Terminal state: ${result.terminalState}`);
  console.info(`Critical API failures: ${criticalFailures.length}`);
  console.info(
    'Interaction history:',
    result.interactions.map(({ url, type, description }) => ({
      path: new URL(url).pathname,
      type,
      description,
    })),
  );
  console.info(
    'Successful user API responses:',
    monitor.getSuccessfulUserResponses().map(({ method, url, status }) => ({
      method,
      path: new URL(url).pathname.replace(
        /\/api\/v1\/users\/[^/]+/,
        '/api/v1/users/{userId}',
      ),
      status,
    })),
  );

  expect(result.completed).toBe(true);
  expect(['request-gotten', 'dashboard']).toContain(result.terminalState);
  expect(criticalFailures).toEqual([]);
  expect(accountVerification.created).toBe(true);
  expect(accountVerification.userId).toBeDefined();
});
