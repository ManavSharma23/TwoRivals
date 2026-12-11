export class IpConnectionTracker {
  private readonly counts = new Map<string, number>();
  constructor(private readonly maxPerIp = 5) {}

  canConnect(ip: string): boolean {
    return (this.counts.get(ip) ?? 0) < this.maxPerIp;
  }

  add(ip: string): void {
    this.counts.set(ip, (this.counts.get(ip) ?? 0) + 1);
  }

  remove(ip: string): void {
    const cur = this.counts.get(ip) ?? 0;
    if (cur <= 1) {
      this.counts.delete(ip);
    } else {
      this.counts.set(ip, cur - 1);
    }
  }

  getCount(ip: string): number {
    return this.counts.get(ip) ?? 0;
  }
}

interface Bucket {
  tokens: number;
  lastRefillMs: number;
}

export class TokenBucketLimiter {
  private readonly buckets = new Map<string, Bucket>();

  constructor(
    private readonly maxTokens: number,
    private readonly refillWindowMs: number
  ) {}

  consume(key: string, nowMs: number = Date.now()): boolean {
    const existing = this.buckets.get(key);
    if (!existing) {
      this.buckets.set(key, { tokens: this.maxTokens - 1, lastRefillMs: nowMs });
      return true;
    }

    const elapsed = Math.max(0, nowMs - existing.lastRefillMs);
    const refill = (elapsed / this.refillWindowMs) * this.maxTokens;
    const newTokens = Math.min(this.maxTokens, existing.tokens + refill);

    if (newTokens < 1) {
      existing.tokens = newTokens;
      existing.lastRefillMs = nowMs;
      return false;
    }

    existing.tokens = newTokens - 1;
    existing.lastRefillMs = nowMs;
    return true;
  }

  clear(key: string): void {
    this.buckets.delete(key);
  }
}
