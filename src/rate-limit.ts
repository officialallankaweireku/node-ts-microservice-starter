interface Bucket {
  count: number;
  resetAt: number;
}

export class SlidingWindowRateLimiter {
  private readonly buckets = new Map<string, Bucket>();

  constructor(
    private readonly maxRequests: number,
    private readonly windowMs: number,
  ) {}

  allow(clientKey: string, now = Date.now()): { allowed: boolean; remaining: number; resetAt: number } {
    const existing = this.buckets.get(clientKey);
    if (!existing || now >= existing.resetAt) {
      const resetAt = now + this.windowMs;
      this.buckets.set(clientKey, { count: 1, resetAt });
      return { allowed: true, remaining: Math.max(0, this.maxRequests - 1), resetAt };
    }

    if (existing.count >= this.maxRequests) {
      return { allowed: false, remaining: 0, resetAt: existing.resetAt };
    }

    existing.count += 1;
    return { allowed: true, remaining: this.maxRequests - existing.count, resetAt: existing.resetAt };
  }
}
