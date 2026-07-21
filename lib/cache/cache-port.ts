export interface CachePort {
  get(key: string): Promise<string | null>;
  set(key: string, value: string, ttlMs: number): Promise<void>;
  delete(key: string): Promise<void>;
  acquireLock(key: string, token: string, ttlMs: number): Promise<boolean>;
  releaseLock(key: string, token: string): Promise<void>;
}

export class NoopCache implements CachePort {
  async get(): Promise<null> { return null; }
  async set(): Promise<void> {}
  async delete(): Promise<void> {}
  async acquireLock(): Promise<boolean> { return true; }
  async releaseLock(): Promise<void> {}
}

interface MemoryValue { value: string; expiresAt: number }

export class MemoryCache implements CachePort {
  private readonly values = new Map<string, MemoryValue>();
  private readonly locks = new Map<string, MemoryValue>();

  constructor(private readonly now: () => number = Date.now) {}

  async get(key: string): Promise<string | null> {
    const item = this.values.get(key);
    if (!item) return null;
    if (item.expiresAt <= this.now()) {
      this.values.delete(key);
      return null;
    }
    return item.value;
  }

  async set(key: string, value: string, ttlMs: number): Promise<void> {
    if (ttlMs > 0) this.values.set(key, { value, expiresAt: this.now() + ttlMs });
  }

  async delete(key: string): Promise<void> { this.values.delete(key); }

  async acquireLock(key: string, token: string, ttlMs: number): Promise<boolean> {
    const current = this.locks.get(key);
    if (current && current.expiresAt > this.now()) return false;
    this.locks.set(key, { value: token, expiresAt: this.now() + ttlMs });
    return true;
  }

  async releaseLock(key: string, token: string): Promise<void> {
    if (this.locks.get(key)?.value === token) this.locks.delete(key);
  }
}
