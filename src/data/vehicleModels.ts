import type { GameModel } from '../engine/modelAssets';
import type { VehicleCategory } from '../types/game';

type Point = [number, number, number];
type VehicleModel = {
  asset: GameModel;
  scale: Point;
  mirrorCab?: boolean;
  saddle: Point;
  control: Point;
  controlWidth: number;
  pedals: Point;
  pedalWidth: number;
  straddle?: boolean;
  steeringPivot?: Point;
  steeringRake?: number;
};

// In vehicle-forward (+Z) coordinates. The renderer turns these assets toward the game's -Z.
export const VEHICLE_MODELS: Record<VehicleCategory, VehicleModel> = {
  motorcycle: {
    asset: 'cruiser', scale: [1, 1, 1], saddle: [0, 0.87, -0.34],
    control: [0, 1.12, 0.288], controlWidth: 0.375, pedals: [0, 0.31, 0.19], pedalWidth: 0.21,
    straddle: true, steeringPivot: [0, 0.96, 0.435], steeringRake: 0.56,
  },
  scooter: {
    asset: 'scooter', scale: [1, 1, 1], saddle: [0, 0.83, -0.27],
    control: [0, 1.07, 0.34], controlWidth: 0.28, pedals: [0, 0.25, 0.19], pedalWidth: 0.13,
    straddle: true, steeringPivot: [0, 0.86, 0.32], steeringRake: 0.36,
  },
  auto: {
    asset: 'auto', scale: [0.91, 0.91, 0.96], saddle: [0, 0.76, 0.05],
    control: [0, 1.04, 0.59], controlWidth: 0.25, pedals: [0, 0.25, 0.5], pedalWidth: 0.14,
    steeringPivot: [0, 0.85, 0.77],
  },
  sedan: {
    asset: 'sedan', scale: [0.87, 0.98, 0.89], mirrorCab: true, saddle: [-0.35, 0.44, -0.49],
    control: [-0.32, 0.91, -0.025], controlWidth: 0.15, pedals: [-0.32, 0.20, 0.15], pedalWidth: 0.12,
  },
  suv: {
    asset: 'suv', scale: [0.90, 1, 1], mirrorCab: true, saddle: [-0.39, 0.53, -0.43],
    control: [-0.39, 1.01, 0.10], controlWidth: 0.16, pedals: [-0.39, 0.26, 0.17], pedalWidth: 0.12,
  },
  jeep: {
    asset: 'jeep', scale: [0.85, 0.79, 0.89], mirrorCab: true, saddle: [-0.36, 0.68, -0.45],
    control: [-0.36, 1.11, 0.04], controlWidth: 0.16, pedals: [-0.36, 0.39, 0.05], pedalWidth: 0.12,
  },
  pickup: {
    asset: 'pickup', scale: [0.88, 1, 0.92], mirrorCab: true, saddle: [-0.38, 0.64, -0.31],
    control: [-0.38, 1.10, 0.22], controlWidth: 0.16, pedals: [-0.38, 0.34, 0.27], pedalWidth: 0.12,
  },
  truck: {
    asset: 'truck', scale: [1.04, 1, 1.28], mirrorCab: true, saddle: [-0.49, 1.15, 1.59],
    control: [-0.49, 1.62, 2.10], controlWidth: 0.19, pedals: [-0.49, 0.79, 2.13], pedalWidth: 0.14,
  },
};

export const VEHICLE_STEERING_LIMIT = 0.42;
