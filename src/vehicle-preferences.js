// The player's last chosen vehicle, so a returning player starts in the car they picked.
// Like the handling preference it is a small value under a key of its own, separate from
// all records and ghosts. Only a public vehicle's stable id is ever saved or restored:
// anything else, such as a retired research candidate, a typo or a hostile value, reads
// as Muscle. A storage failure costs only the memory of the choice, never the game.
import { DEFAULT_VEHICLE_ID, isValidVehicleId } from './vehicles.js';

export const VEHICLE_PREFERENCE_KEY = 'mini-drifters-vehicle';

export function readVehiclePreference(storage) {
  let saved = null;
  try { saved = storage?.getItem(VEHICLE_PREFERENCE_KEY) ?? null; } catch { /* fall back to default */ }
  return typeof saved === 'string' && isValidVehicleId(saved) ? saved : DEFAULT_VEHICLE_ID;
}

export function writeVehiclePreference(storage, id) {
  if (!storage || !isValidVehicleId(id)) return false;
  try {
    storage.setItem(VEHICLE_PREFERENCE_KEY, id);
    return true;
  } catch {
    return false;
  }
}
