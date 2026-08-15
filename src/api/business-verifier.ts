import type { NetworkMonitor } from '../diagnostics/network-monitor';

export interface AccountVerificationResult {
  created: boolean;
  userId?: string;
}

export class BusinessVerifier {
  constructor(private readonly networkMonitor: NetworkMonitor) {}

  verifyAccountCreation(): AccountVerificationResult {
    const userId = this.networkMonitor.getCreatedUserId();
    return userId ? { created: true, userId } : { created: false };
  }
}
