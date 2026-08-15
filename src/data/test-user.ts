import { randomBytes } from 'node:crypto';

export interface TestUser {
  runId: string;
  childName: string;
  parentName: string;
  email: string;
  phone: string;
}

function requiredEnvironmentVariable(name: string): string {
  const value = process.env[name]?.trim();

  if (!value) {
    throw new Error(`Missing required environment variable: ${name}`);
  }

  return value;
}

export function createTestUser(): TestUser {
  const timestamp = new Date()
    .toISOString()
    .replace(/[-:]/g, '')
    .replace('T', '-')
    .slice(0, 15);
  const suffix = randomBytes(3).toString('hex');
  const nameSuffix = Array.from(randomBytes(4), (byte) =>
    String.fromCharCode(97 + (byte % 26)),
  ).join('');
  const runId = `${timestamp}-${suffix}`;
  const configuredEmail = requiredEnvironmentVariable('CHARLIE_TEST_EMAIL');
  const phone = requiredEnvironmentVariable('CHARLIE_TEST_PHONE');
  const emailMatch = configuredEmail.match(/^([^@\s]+)@([^@\s]+\.[^@\s]+)$/);

  if (!emailMatch) {
    throw new Error(
      'Invalid CHARLIE_TEST_EMAIL: expected an address with a local part and domain',
    );
  }

  const [, localPart, domain] = emailMatch;

  return {
    runId,
    childName: `QAChild${nameSuffix}`,
    parentName: `QAParent${nameSuffix}`,
    email: `${localPart}+charlie-${runId}@${domain}`,
    phone,
  };
}
