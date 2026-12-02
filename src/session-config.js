// Immutable session-configuration, vehicle-persistence identity validation, and
// R3/R4 mode-boundary seam.
//
// Keeps vehicle/handling resolution, strict storage identity rules (distinguishing safe
// preference fallback from strict record-write validation), and remaining R4-deferred
// mode/medal calibration boundaries in one pure module.
import { DEFAULT_HANDLING_ID, handlingById } from './handling.js';
import { DEFAULT_VEHICLE_ID, MUSCLE_VEHICLE, VEHICLE_IDS, isValidVehicleId, vehicleById } from './vehicles.js';

export const PERSISTENCE_VEHICLE_ID = DEFAULT_VEHICLE_ID;

// Production non-Muscle vehicle identifiers that use R3 vehicle-partitioned storage namespaces.
export const NON_MUSCLE_VEHICLE_IDS = Object.freeze(VEHICLE_IDS.filter((id) => id !== DEFAULT_VEHICLE_ID));

// Modes whose sessions lock to Muscle:
//   - tutorial : scripted prompts & verification remain pinned to Muscle + Classic.
//   - tour     : R3 adds vehicle identity to Tour persistence; entry stays Muscle-only until R4
//                calibrates per-vehicle PAR and rival competition balance.
export const MUSCLE_ONLY_MODES = Object.freeze(['tutorial', 'tour']);

// Safe preference fallback (menus & garage preferences only — NEVER use for record writes).
export function normalizeVehicleId(id) {
  return typeof id === 'string' && isValidVehicleId(id) ? id : DEFAULT_VEHICLE_ID;
}

// Strict storage READ vehicle identity resolver:
//   - omitted (`undefined`) defaults to 'muscle' for backward compatibility with v0.10.0 callers.
//   - explicit valid production vehicle ID returns that exact ID.
//   - explicit unknown, retired, null, or malformed ID returns null (NEVER falls back to Muscle).
export function resolveStorageReadVehicleId(vehicleId) {
  if (vehicleId === undefined) return DEFAULT_VEHICLE_ID;
  return typeof vehicleId === 'string' && isValidVehicleId(vehicleId) ? vehicleId : null;
}

// Strict storage WRITE vehicle identity resolver for run events:
//   - if `vehicleId` property is omitted (legacy v0.10.0 unit-test events), resolves to 'muscle'.
//   - if `vehicleId` property is present (even if undefined/null/empty/retired/unknown),
//     it MUST be a valid production vehicle ID; otherwise returns null so the write is rejected
//     and can never silently overwrite Muscle records.
export function resolveEventWriteVehicleId(event) {
  if (!event || typeof event !== 'object') return null;
  if (!Object.hasOwn(event, 'vehicleId')) return DEFAULT_VEHICLE_ID;
  return typeof event.vehicleId === 'string' && isValidVehicleId(event.vehicleId) ? event.vehicleId : null;
}

// Verifies a follow-up event ('lap', 'ghost', 'finish', 'challenge') matches a session's locked vehicleId.
// Events omitting `vehicleId` match legacy Muscle sessions only (never Roadster/Street/Sport).
export function matchesEventVehicleId(event, sessionVehicleId) {
  if (!event || typeof event !== 'object' || !isValidVehicleId(sessionVehicleId)) return false;
  if (!Object.hasOwn(event, 'vehicleId')) return sessionVehicleId === DEFAULT_VEHICLE_ID;
  return event.vehicleId === sessionVehicleId;
}

// R3: All four accepted production vehicles have qualified independent record & reference-ghost persistence.
// Explicit unknown or retired vehicle IDs return false; omitted defaults to true (Muscle).
export function isPersistenceEnabledForVehicle(vehicleOrId) {
  if (vehicleOrId === undefined) return true;
  const id = typeof vehicleOrId === 'string' ? vehicleOrId : vehicleOrId?.identity?.id;
  return typeof id === 'string' && isValidVehicleId(id);
}

// R4 boundary: Circuit Tour entry stays Muscle-only until R4 qualifies per-vehicle PAR & rivals.
export function isTourUnlockedForVehicle(vehicleOrId) {
  const id = typeof vehicleOrId === 'string' ? vehicleOrId : vehicleOrId?.identity?.id;
  return !id || id === DEFAULT_VEHICLE_ID;
}

// R4 boundary: Gymkhana & Getaway Showmanship medal thresholds are calibrated for Muscle only in R3.
// Non-Muscle runs save and display raw personal bests independently without misleading Muscle medals.
export function isMedalCalibratedForVehicle(vehicleOrId) {
  const id = typeof vehicleOrId === 'string' ? vehicleOrId : vehicleOrId?.identity?.id;
  return !id || id === DEFAULT_VEHICLE_ID;
}

export function persistenceRestrictionNotice(vehicleOrId) {
  const v = typeof vehicleOrId === 'string' ? vehicleById(vehicleOrId) : vehicleOrId;
  if (!v || isPersistenceEnabledForVehicle(v)) return '';
  return 'Records and reference ghosts cannot be saved for an unrecognized vehicle.';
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
    persistenceEnabled: mode !== 'practice' && isPersistenceEnabledForVehicle(vehicle),
    lockedToMuscle: false,
  });
}
