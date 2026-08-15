import { mkdir } from 'node:fs/promises';
import type { Locator, Page } from '@playwright/test';
import type { TestUser } from '../data/test-user';

export interface QuizInteraction {
  url: string;
  type: string;
  description?: string;
}

export type QuizTerminalState = 'request-gotten' | 'dashboard';

export interface QuizNavigationResult {
  completed: boolean;
  finalUrl: string;
  terminalState: QuizTerminalState;
  interactions: QuizInteraction[];
}

const MAX_INTERACTIONS = 40;
const QUIZ_ROOT_SELECTOR = 'main, [role="main"], form, .liquid-container';
const CONTINUE_LABEL = /continue|next|продовжити|далі/i;
const UNSAFE_CHOICE =
  /back|назад|skip|пропуст|chat|support|help|logo|close|закрити|sound|mute|video|звук|відео|continue|next|продовжити|далі/i;
const PARENT_CHOICE = /parent|mother|father|guardian|мам|тат|батьк|мати|родител/i;

type FieldKind = 'email' | 'phone' | 'child name' | 'parent name';

function terminalState(url: string): QuizTerminalState | undefined {
  const pathname = new URL(url).pathname;
  if (pathname.includes('/request-gotten')) return 'request-gotten';
  if (pathname.includes('/app/dashboard')) return 'dashboard';
  return undefined;
}

async function firstVisibleEnabled(locator: Locator): Promise<Locator | null> {
  for (let index = 0; index < (await locator.count()); index += 1) {
    const candidate = locator.nth(index);
    if (await candidate.isVisible().catch(() => false)) {
      if (await candidate.isEnabled().catch(() => false)) {
        return candidate;
      }
    }
  }

  return null;
}

async function firstVisible(locator: Locator): Promise<Locator | null> {
  for (let index = 0; index < (await locator.count()); index += 1) {
    const candidate = locator.nth(index);
    if (await candidate.isVisible().catch(() => false)) return candidate;
  }

  return null;
}

async function controlName(control: Locator): Promise<string> {
  const text = await control.innerText().catch(() => '');
  return (
    text ||
    (await control.getAttribute('aria-label')) ||
    (await control.getAttribute('title')) ||
    ''
  ).trim();
}

async function classifyField(input: Locator, url: string): Promise<FieldKind | null> {
  const attribute = (name: string): Promise<string | null> =>
    input.getAttribute(name, { timeout: 500 }).catch(() => null);
  const metadata = [
    await attribute('type'),
    await attribute('name'),
    await attribute('id'),
    await attribute('autocomplete'),
    await attribute('placeholder'),
    await attribute('aria-label'),
    url,
  ]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();

  if (/email|e-mail|пошт/.test(metadata)) return 'email';
  if (/phone|tel|mobile|телефон/.test(metadata)) return 'phone';
  if (/child|kid|pupil|student|дит|ребен/.test(metadata)) return 'child name';
  if (/parent|mother|father|guardian|мам|тат|батьк|родител/.test(metadata)) {
    return 'parent name';
  }

  return null;
}

async function currentQuizRoot(page: Page): Promise<Locator | null> {
  const roots = page.locator(QUIZ_ROOT_SELECTOR);
  for (let index = (await roots.count()) - 1; index >= 0; index -= 1) {
    const root = roots.nth(index);
    if (await root.isVisible().catch(() => false)) return root;
  }

  return null;
}

async function quizMarkup(page: Page): Promise<string> {
  const root = await currentQuizRoot(page);
  return root?.evaluate((element) => element.innerHTML).catch(() => '') ?? '';
}

async function waitForProgress(
  page: Page,
  previousMarkup: string,
  interactedControl: Locator,
): Promise<void> {
  await Promise.race([
    page.waitForFunction(
      (markup) => {
        const roots = Array.from(
          document.querySelectorAll('main, [role="main"], form, .liquid-container'),
        ).filter((element) => (element as HTMLElement).offsetParent !== null);
        const root = roots.at(-1);
        return Boolean(root && root.innerHTML !== markup);
      },
      previousMarkup,
      { timeout: 4_000 },
    ),
    interactedControl.waitFor({ state: 'hidden', timeout: 4_000 }),
  ]).catch(() => undefined);
}

async function clickContinue(page: Page, input: Locator): Promise<boolean> {
  const form = input.locator('xpath=ancestor::form[1]');
  const scope = (await form.count()) > 0 ? form : await currentQuizRoot(page);
  if (!scope) return false;
  const labelled = await firstVisible(scope.getByRole('button', { name: CONTINUE_LABEL }));
  const button = labelled ?? (await firstVisible(scope.locator('button[type="submit"]')));

  if (!button) return false;

  const previousMarkup = await quizMarkup(page);
  try {
    await button.click({ timeout: 4_000 });
  } catch (error) {
    const dialog = await firstVisible(
      page.locator('dialog[open], [role="dialog"], [aria-modal="true"]'),
    );
    if (dialog) return false;
    throw error;
  }
  await waitForProgress(page, previousMarkup, button);
  return true;
}

async function handleKnownField(
  page: Page,
  testUser: TestUser,
): Promise<FieldKind | null> {
  const dialog = await firstVisible(
    page.locator('dialog[open], [role="dialog"], [aria-modal="true"]'),
  );
  if (dialog) return null;

  const inputs = page.locator(
    'input:not([type="hidden"]):not([type="radio"]):not([type="checkbox"]), textarea',
  );

  for (let index = 0; index < (await inputs.count()); index += 1) {
    const input = inputs.nth(index);
    if (!(await input.isVisible().catch(() => false))) continue;
    if (!(await input.isEnabled().catch(() => false))) continue;

    const kind = await classifyField(input, page.url());
    if (!kind) continue;

    const value = {
      email: testUser.email,
      phone: testUser.phone,
      'child name': testUser.childName,
      'parent name': testUser.parentName,
    }[kind];

    try {
      if (kind === 'phone') {
        await input.fill('', { timeout: 1_000 });
        await input.pressSequentially(value, { timeout: 1_000 });
      } else {
        await input.fill(value, { timeout: 1_000 });
      }
      await input.blur({ timeout: 1_000 });
    } catch {
      return null;
    }
    if (!(await clickContinue(page, input))) {
      const openedDialog = await firstVisible(
        page.locator('dialog[open], [role="dialog"], [aria-modal="true"]'),
      );
      if (openedDialog) return null;
      throw new Error(`No enabled Continue button found for ${kind} at ${page.url()}`);
    }
    return kind;
  }

  return null;
}

async function handleDialog(page: Page): Promise<boolean> {
  const dialogs = page.locator(
    'dialog[open], [role="dialog"], [aria-modal="true"]',
  );
  const dialog = await firstVisible(dialogs);
  if (!dialog) return false;

  const buttons = dialog.locator('button, [role="button"], .btn');
  let fallback: Locator | null = null;

  for (let index = 0; index < (await buttons.count()); index += 1) {
    const button = buttons.nth(index);
    if (!(await button.isVisible().catch(() => false))) continue;
    if (!(await button.isEnabled().catch(() => false))) continue;

    const name = await controlName(button);
    if (!name || UNSAFE_CHOICE.test(name)) continue;
    if (PARENT_CHOICE.test(name)) {
      const previousMarkup = await quizMarkup(page);
      await button.click();
      await waitForProgress(page, previousMarkup, button);
      return true;
    }
    fallback ??= button;
  }

  if (!fallback) return false;
  const previousMarkup = await quizMarkup(page);
  await fallback.click();
  await waitForProgress(page, previousMarkup, fallback);
  return true;
}

async function handleStandaloneContinue(
  page: Page,
  waitTimeout = 0,
): Promise<boolean> {
  const root = await currentQuizRoot(page);
  if (!root) return false;
  const buttons = root.getByRole('button', { name: CONTINUE_LABEL });
  if (waitTimeout > 0) {
    await buttons
      .first()
      .waitFor({ state: 'visible', timeout: waitTimeout })
      .catch(() => undefined);
  }
  const button = await firstVisibleEnabled(buttons);
  if (!button) return false;

  const previousMarkup = await quizMarkup(page);
  await button.click();
  await waitForProgress(page, previousMarkup, button);
  return true;
}

async function handleGenericChoice(page: Page): Promise<boolean> {
  const root = await currentQuizRoot(page);
  if (!root) return false;
  const choices = root.locator(
    'button:not([type="submit"]), [role="button"], [role="radio"], label:has(input[type="radio"])',
  );

  for (let index = 0; index < (await choices.count()); index += 1) {
    const choice = choices.nth(index);
    if (!(await choice.isVisible().catch(() => false))) continue;
    if (!(await choice.isEnabled().catch(() => false))) continue;
    if (await choice.evaluate((element) => Boolean(element.closest('header, nav')))) continue;

    const name = await controlName(choice);
    if (!name || UNSAFE_CHOICE.test(name)) continue;

    const previousMarkup = await quizMarkup(page);
    await choice.click();
    await waitForProgress(page, previousMarkup, choice);
    return true;
  }

  return false;
}

async function visibleControls(page: Page): Promise<string> {
  const controls = page.locator('input, textarea, button, [role="button"], [role="radio"]');
  const descriptions: string[] = [];

  for (let index = 0; index < Math.min(await controls.count(), 30); index += 1) {
    const control = controls.nth(index);
    if (!(await control.isVisible().catch(() => false))) continue;

    const tag = await control.evaluate((element) => element.tagName.toLowerCase());
    const type = await control.getAttribute('type');
    const name = (await controlName(control)).replace(/\s+/g, ' ').slice(0, 80);
    descriptions.push(`${tag}${type ? `[type=${type}]` : ''}${name ? ` "${name}"` : ''}`);
  }

  return descriptions.length > 0 ? descriptions.join(', ') : 'none';
}

async function failUnknownState(page: Page, interactionCount: number): Promise<never> {
  await mkdir('test-results', { recursive: true });
  await page.screenshot({ path: 'test-results/unknown-quiz-state.png', fullPage: true });
  const controls = await visibleControls(page);
  throw new Error(
    `Unknown quiz state at ${page.url()} after ${interactionCount} interactions. ` +
      `Visible controls: ${controls}`,
  );
}

export async function navigateQuiz(
  page: Page,
  testUser: TestUser,
): Promise<QuizNavigationResult> {
  const interactions: QuizInteraction[] = [];

  for (let count = 0; count < MAX_INTERACTIONS; count += 1) {
    const state = terminalState(page.url());
    if (state) {
      return {
        completed: true,
        finalUrl: page.url(),
        terminalState: state,
        interactions,
      };
    }

    const interactionUrl = page.url();
    const field = await handleKnownField(page, testUser);
    if (field) {
      interactions.push({ url: interactionUrl, type: 'text-input', description: field });
      continue;
    }

    if (await handleDialog(page)) {
      interactions.push({ url: interactionUrl, type: 'dialog-choice' });
      continue;
    }

    if (await handleStandaloneContinue(page)) {
      interactions.push({ url: interactionUrl, type: 'continue' });
      continue;
    }

    if (await handleGenericChoice(page)) {
      interactions.push({ url: interactionUrl, type: 'choice' });
      continue;
    }

    if (await handleStandaloneContinue(page, 1_500)) {
      interactions.push({ url: interactionUrl, type: 'continue' });
      continue;
    }

    await failUnknownState(page, interactions.length);
  }

  const state = terminalState(page.url());
  if (state) {
    return {
      completed: true,
      finalUrl: page.url(),
      terminalState: state,
      interactions,
    };
  }

  return failUnknownState(page, interactions.length);
}
