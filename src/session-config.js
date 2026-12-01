// Minimal immutable session-configuration and R2B persistence-safety seam.
//
// Keeps vehicle/handling resolution and temporary pre-R3/pre-R4 mode boundaries in one
// small pure module without refactoring unrelated coordinator logic in src/main.js.
import { DEFAULT_HANDLING_ID, handlingById } from './handling.js';
import { DEFAULT_VEHICLE_ID, MUSCLE_VEHICLE, vehicleById } from './vehicles.js';

export const PERSISTENCE_VEHICLE_ID = DEFAULT_VEHICLE_ID;

// Modes whose sessions currently lock to Muscle in R2B:
//   - tutorial : scripted prompts & verification remain pinned to Muscle + Classic.
//   - tour     : Tour saves (mini-drifters-tour-v1) & rival PAR await R3 migration & R4 balancing.
export const MUSCLE_ONLY_MODES = Object.freeze(['tutorial', 'tour']);

export function normalizeVehicleId(id) {
  return typeof id === 'string' && vehicleById(id) ? id : DEFAULT_VEHICLE_ID;
}

// Temporary R2B persistence safety rule: until R3 introduces vehicle-partitioned storage,
// only v0.10.0-compatible Muscle sessions may read/write persistent records, reference ghosts,
// Gymkhana records, Getaway records, and Circuit Tour saves.
export function isPersistenceEnabledForVehicle(vehicleOrId) {
  const id = typeof vehicleOrId === 'string' ? vehicleOrId : vehicleOrId?.identity?.id;
  return !id || id === PERSISTENCE_VEHICLE_ID;
}

export function persistenceRestrictionNotice(vehicleOrId) {
  const v = typeof vehicleOrId === 'string' ? vehicleById(vehicleOrId) : vehicleOrId;
  if (!v || isPersistenceEnabledForVehicle(v)) return '';
  return `R2B preview: ${v.identity.name} runs do not save records or reference ghosts until R3. Existing Muscle data is protected.`;
}

// Resolves an immutable session configuration for any production mode.
export function resolveSessionConfig({ vehicleId = DEFAULT_VEHICLE_ID, handlingId = DEFAULT_HANDLING_ID, mode = 'normal' } = {}) {
  if (mode === 'tutorial') {
    const handling = handlingById('classic');
    return Object.freeze({
      mode,
      vehicle: MUSCLE_VEHICLE,
      vehicleId: MUSCLE_VEHICLE.identity.id,
      handling,
      handlingId: handling.id,
      persistenceEnabled: false,
      lockedToMuscle: true,
    });
  }
  const handling = handlingById(handlingId) ?? handlingById(DEFAULT_HANDLING_ID);
  if (mode === 'tour') {
    return Object.freeze({
      mode,
      vehicle: MUSCLE_VEHICLE,
      vehicleId: MUSCLE_VEHICLE.identity.id,
      handling,
      handlingId: handling.id,
      persistenceEnabled: true,
      lockedToMuscle: true,
    });
  }
  const vehicle = vehicleById(vehicleId) ?? MUSCLE_VEHICLE;
  return Object.freeze({
    mode,
    vehicle,
    vehicleId: vehicle.identity.id,
    handling,
    handlingId: handling.id,
    persistenceEnabled: isPersistenceEnabledForVehicle(vehicle),
    lockedToMuscle: false,
  });
}
