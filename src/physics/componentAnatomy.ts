import { NETWORKS_ANATOMY } from './anatomyNetworks';
import { RENEWABLES_ANATOMY } from './anatomyRenewables';
import { STORAGE_ANATOMY } from './anatomyStorage';
import { THERMAL_NUCLEAR_ANATOMY } from './anatomyThermalNuclear';
import { ComponentAnatomy } from './anatomyTypes';
import { SystemId } from './types';

export type { ComponentAnatomy, ComponentSpec, FailureMode, SubAssembly } from './anatomyTypes';

/**
 * Complete, researched cutaway anatomy, internal sub-assemblies, materials,
 * engineering specs, and failure modes for ALL 80 components across ALL 30 systems.
 */
export const COMPONENT_ANATOMY: Record<string, ComponentAnatomy> = {
  ...RENEWABLES_ANATOMY,
  ...THERMAL_NUCLEAR_ANATOMY,
  ...STORAGE_ANATOMY,
  ...NETWORKS_ANATOMY,
};

export function getComponentAnatomy(
  systemId: SystemId,
  partId: string,
): ComponentAnatomy | undefined {
  return COMPONENT_ANATOMY[`${systemId}:${partId}`];
}
