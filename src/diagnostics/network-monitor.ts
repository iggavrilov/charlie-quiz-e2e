import type { Page, Response } from '@playwright/test';

export interface MonitoredResponse {
  method: string;
  url: string;
  status: number;
}

function sanitizedUrl(rawUrl: string): string {
  const url = new URL(rawUrl);
  return `${url.origin}${url.pathname}`;
}

function stringId(value: unknown): string | undefined {
  if (typeof value === 'string' && value.trim()) return value;
  if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  return undefined;
}

function createdUserId(payload: unknown): string | undefined {
  if (!payload || typeof payload !== 'object') return undefined;

  const body = payload as Record<string, unknown>;
  const user = body.user as Record<string, unknown> | undefined;
  const data = body.data as Record<string, unknown> | undefined;
  const dataUser = data?.user as Record<string, unknown> | undefined;

  return (
    stringId(body.id) ??
    stringId(body.userId) ??
    stringId(user?.id) ??
    stringId(data?.id) ??
    stringId(dataUser?.id)
  );
}

export class NetworkMonitor {
  private readonly criticalFailures: MonitoredResponse[] = [];
  private readonly successfulUserResponses: MonitoredResponse[] = [];
  private readonly pendingResponses = new Set<Promise<void>>();
  private capturedCreatedUserId?: string;
  private responseError?: unknown;
  private started = false;

  constructor(private readonly page: Page) {}

  private async processResponse(response: Response): Promise<void> {
    const rawUrl = response.url();
    const url = sanitizedUrl(rawUrl);
    const method = response.request().method();
    const status = response.status();
    const record: MonitoredResponse = { method, url, status };

    if (rawUrl.includes('/api/') && status >= 500) {
      this.criticalFailures.push(record);
    }

    const pathname = new URL(rawUrl).pathname;
    const isAccountCreation =
      method === 'POST' && /^\/api\/v1\/users\/?$/.test(pathname);
    const isUserRequest =
      /^\/api\/v1\/users(?:\/|$)/.test(pathname) ||
      pathname.includes('/update-email');

    if (isUserRequest && response.ok()) {
      this.successfulUserResponses.push(record);
    }

    if (!isAccountCreation || !response.ok()) return;

    const payload = await response.json().catch(() => undefined);
    const userId = createdUserId(payload);
    if (!userId) return;

    if (this.capturedCreatedUserId && this.capturedCreatedUserId !== userId) {
      throw new Error('Multiple distinct created user IDs were observed');
    }

    this.capturedCreatedUserId = userId;
  }

  private readonly handleResponse = (response: Response): void => {
    const pending = this.processResponse(response).catch((error: unknown) => {
      this.responseError ??= error;
    });
    this.pendingResponses.add(pending);
    void pending.then(() => this.pendingResponses.delete(pending));
  };

  start(): void {
    if (this.started) return;
    this.page.on('response', this.handleResponse);
    this.started = true;
  }

  async stop(): Promise<void> {
    if (this.started) {
      this.page.off('response', this.handleResponse);
      this.started = false;
    }

    await Promise.all(this.pendingResponses);
    if (this.responseError) throw this.responseError;
  }

  getCriticalFailures(): MonitoredResponse[] {
    return [...this.criticalFailures];
  }

  getSuccessfulUserResponses(): MonitoredResponse[] {
    return [...this.successfulUserResponses];
  }

  getCreatedUserId(): string | undefined {
    return this.capturedCreatedUserId;
  }
}
