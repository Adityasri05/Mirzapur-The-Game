import type { VehicleSpec } from '../types/game';

type Drive = VehicleSpec['physics'];
export function accelerate(speed:number, spec:Drive, dt:number, grip:number) {
  // Leave the launch responsive but taper available torque near the limiter.
  const fraction = Math.max(0, speed) / spec.maxForwardSpeed;
  return Math.min(spec.maxForwardSpeed, speed + spec.acceleration * grip * dt * (1 - .72 * fraction ** 2));
}
export function roadKmh(v:{x:number;z:number}) {
  return Math.round(Math.hypot(v.x, v.z) * 3.6);
}
