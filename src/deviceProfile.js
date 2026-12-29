// Missing browser hints should not make a desktop look memory constrained.
export function useLightweightProfile() {
  const { deviceMemory, hardwareConcurrency } = navigator;
  return window.matchMedia('(max-width: 900px), (pointer: coarse)').matches ||
    (deviceMemory > 0 && deviceMemory <= 4) ||
    (hardwareConcurrency > 0 && hardwareConcurrency <= 4);
}
