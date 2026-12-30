import { ELECTRICITY_POLES, PARKED_PROP_BIKES } from './worldLayout';

export interface StreetObstacleColliderSpec {
  id: string;
  label: string;
  kind: 'guardrail' | 'cart' | 'pole' | 'prop_bike' | 'bollard' | 'stand' | 'tree_guard' | 'milestone';
  x: number;
  z: number;
  yaw: number;
  halfW: number;
  halfH: number;
  halfD: number;
}

export const CHOWK_GUARDRAILS: ReadonlyArray<{ id: string; x: number; z: number; rot: number }> = [
  { id: 'cguard_0', x: 10.2, z: -7.1, rot: 0 },
  { id: 'cguard_1', x: 10.2, z: 7.1, rot: 0 },
  { id: 'cguard_2', x: 25.8, z: -7.1, rot: 0 },
  { id: 'cguard_3', x: 25.8, z: 7.1, rot: 0 },
];

export const VENDOR_CART_SPECS: ReadonlyArray<{ id: string; x: number; z: number; accent: string }> = [
  { id: 'vendor_cart_0', x: -19.5, z: -8.3, accent: '#9c4e2f' },
  { id: 'vendor_cart_1', x: -0.5, z: -8.3, accent: '#3f6275' },
];

export const TREE_GUARD_SPOTS: ReadonlyArray<{ x: number; z: number }> = [
  { x: -16, z: 11.5 },
  { x: 11, z: 15.5 },
  { x: 24.5, z: -16.5 },
  { x: 10, z: -22 },
];

export const CHOWK_BOLLARD_SPOTS: ReadonlyArray<{ x: number; z: number; s: number; tint: number }> = [
  // North kerb line along Bazaar
  { x: -21.5, z: -5.65, s: 1.0, tint: -0.05 },
  { x: -17.8, z: -5.65, s: 0.96, tint: 0.04 },
  { x: -14.5, z: -5.65, s: 1.02, tint: -0.02 },
  { x: -8.2, z: -5.65, s: 0.98, tint: 0.06 },
  { x: -3.2, z: -5.65, s: 1.0, tint: -0.04 },
  { x: 2.2, z: -5.65, s: 0.97, tint: 0.03 },
  { x: 6.2, z: -5.65, s: 1.03, tint: -0.01 },
  // South kerb & Tea Stall / Ghanta Ghar plaza approach
  { x: -15.2, z: 5.65, s: 1.0, tint: 0.02 },
  { x: -6.8, z: 5.65, s: 0.97, tint: -0.05 },
  { x: 1.8, z: 12.1, s: 0.94, tint: 0.04 },
  { x: 7.4, z: 12.1, s: 0.95, tint: -0.03 },
  { x: 1.8, z: 17.5, s: 0.96, tint: 0.05 },
  { x: 7.4, z: 17.5, s: 0.94, tint: -0.02 },
  // East Chowk & Thana approach
  { x: 29.2, z: -5.65, s: 1.0, tint: 0.04 },
  { x: 35.5, z: 5.65, s: 0.98, tint: -0.03 },
  { x: 43.2, z: -5.65, s: 1.01, tint: 0.02 },
];

export const STREET_OBSTACLE_COLLIDERS: StreetObstacleColliderSpec[] = [
  ...CHOWK_GUARDRAILS.map((gr) => ({
    id: gr.id,
    label: 'Chowk Guardrail',
    kind: 'guardrail' as const,
    x: gr.x,
    z: gr.z,
    yaw: gr.rot,
    halfW: 1.24,
    halfH: 0.48,
    halfD: 0.14,
  })),
  ...VENDOR_CART_SPECS.map((c) => ({
    id: c.id,
    label: 'Vendor Cart',
    kind: 'cart' as const,
    x: c.x,
    z: c.z,
    yaw: 0,
    halfW: 1.16,
    halfH: 0.65,
    halfD: 0.72,
  })),
  {
    id: 'matka_stand_0',
    label: 'Matka Stand',
    kind: 'stand',
    x: -11.8,
    z: 8.9,
    yaw: 0,
    halfW: 0.5,
    halfH: 0.56,
    halfD: 0.34,
  },
  {
    id: 'milestone_0',
    label: 'Highway Milestone',
    kind: 'milestone',
    x: 9.4,
    z: -7.2,
    yaw: 0,
    halfW: 0.35,
    halfH: 0.44,
    halfD: 0.16,
  },
  ...TREE_GUARD_SPOTS.map((tg, i) => ({
    id: `tree_guard_${i}`,
    label: 'Tree Guard',
    kind: 'tree_guard' as const,
    x: tg.x,
    z: tg.z,
    yaw: 0,
    halfW: 0.45,
    halfH: 0.32,
    halfD: 0.45,
  })),
  ...ELECTRICITY_POLES.map((p, i) => ({
    id: `elec_pole_${i}`,
    label: 'Electricity Pole',
    kind: 'pole' as const,
    x: p.x,
    z: p.z,
    yaw: 0,
    halfW: 0.16,
    halfH: 3.8,
    halfD: 0.16,
  })),
  ...PARKED_PROP_BIKES.map((b, i) => ({
    id: `prop_bike_${i}`,
    label: 'Parked Bike',
    kind: 'prop_bike' as const,
    x: b.x,
    z: b.z,
    yaw: b.yaw,
    halfW: 0.42,
    halfH: 0.52,
    halfD: 0.96,
  })),
  ...CHOWK_BOLLARD_SPOTS.map((b, i) => ({
    id: `bollard_${i}`,
    label: 'Road Bollard',
    kind: 'bollard' as const,
    x: b.x,
    z: b.z,
    yaw: 0,
    halfW: 0.14,
    halfH: 0.4 * b.s,
    halfD: 0.14,
  })),
];
