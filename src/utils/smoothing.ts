/**
 * Smoothing utilities to reduce jitter in hand tracking.
 * Uses exponential moving average (EMA) for smooth interpolation.
 */

export interface SmoothingConfig {
  /** Smoothing factor: 0 = no smoothing (instant), 1 = maximum smoothing (very slow) */
  factor: number;
}

/**
 * Smooths a single scalar value over time.
 */
export class ScalarSmoother {
  private current: number = 0;
  private initialized: boolean = false;
  private factor: number;

  constructor(factor: number = 0.7) {
    this.factor = factor;
  }

  /** Feed a new value and get the smoothed result */
  update(target: number): number {
    if (!this.initialized) {
      this.current = target;
      this.initialized = true;
      return this.current;
    }
    this.current = this.current + (1 - this.factor) * (target - this.current);
    return this.current;
  }

  /** Reset to a specific value */
  reset(value: number = 0): void {
    this.current = value;
    this.initialized = false;
  }

  /** Get current smoothed value */
  getValue(): number {
    return this.current;
  }

  setFactor(factor: number): void {
    this.factor = factor;
  }
}

/**
 * Smooths a 3D vector using per-component EMA.
 */
export class Vector3Smoother {
  private x: ScalarSmoother;
  private y: ScalarSmoother;
  private z: ScalarSmoother;

  constructor(factor: number = 0.7) {
    this.x = new ScalarSmoother(factor);
    this.y = new ScalarSmoother(factor);
    this.z = new ScalarSmoother(factor);
  }

  update(target: { x: number; y: number; z: number }): { x: number; y: number; z: number } {
    return {
      x: this.x.update(target.x),
      y: this.y.update(target.y),
      z: this.z.update(target.z),
    };
  }

  reset(x: number = 0, y: number = 0, z: number = 0): void {
    this.x.reset(x);
    this.y.reset(y);
    this.z.reset(z);
  }

  setFactor(factor: number): void {
    this.x.setFactor(factor);
    this.y.setFactor(factor);
    this.z.setFactor(factor);
  }
}

/**
 * Smooths Euler rotation angles.
 */
export class RotationSmoother {
  private x: ScalarSmoother;
  private y: ScalarSmoother;
  private z: ScalarSmoother;

  constructor(factor: number = 0.85) {
    this.x = new ScalarSmoother(factor);
    this.y = new ScalarSmoother(factor);
    this.z = new ScalarSmoother(factor);
  }

  update(target: { x: number; y: number; z: number }): { x: number; y: number; z: number } {
    return {
      x: this.x.update(target.x),
      y: this.y.update(target.y),
      z: this.z.update(target.z),
    };
  }

  reset(x: number = 0, y: number = 0, z: number = 0): void {
    this.x.reset(x);
    this.y.reset(y);
    this.z.reset(z);
  }
}

/**
 * Applies momentum-based velocity decay for release animation.
 */
export class MomentumTracker {
  public velocity: { x: number; y: number; z: number } = { x: 0, y: 0, z: 0 };
  private decay: number;
  private lastPosition: { x: number; y: number; z: number } | null = null;

  constructor(decay: number = 0.92) {
    this.decay = decay;
  }

  /** Update with current position to compute velocity */
  track(position: { x: number; y: number; z: number }): void {
    if (this.lastPosition) {
      this.velocity.x = position.x - this.lastPosition.x;
      this.velocity.y = position.y - this.lastPosition.y;
      this.velocity.z = position.z - this.lastPosition.z;
    }
    this.lastPosition = { ...position };
  }

  /** Apply momentum decay and return velocity to add */
  getDecayedVelocity(): { x: number; y: number; z: number } {
    const v = { ...this.velocity };
    this.velocity.x *= this.decay;
    this.velocity.y *= this.decay;
    this.velocity.z *= this.decay;
    return v;
  }

  reset(): void {
    this.velocity = { x: 0, y: 0, z: 0 };
    this.lastPosition = null;
  }
}
