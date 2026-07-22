export class CooldownCircuit {
  private retryAt = 0;

  constructor(
    private readonly cooldownMs = 30_000,
    private readonly now: () => number = Date.now,
  ) {}

  isOpen(): boolean {
    return this.now() < this.retryAt;
  }

  trip(): boolean {
    if (this.isOpen()) return false;
    this.retryAt = this.now() + this.cooldownMs;
    return true;
  }
}
