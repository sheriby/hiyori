import {
  createPinia,
  getActivePinia,
  setActivePinia,
  type Pinia,
} from "pinia";

export const pinia: Pinia = createPinia();

export function ensurePinia(): Pinia {
  const active = getActivePinia();
  if (active) return active;
  setActivePinia(pinia);
  return pinia;
}
