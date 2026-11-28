// Health bar colors shared by units and buildings.

/** Green when healthy, yellow when hurt, red when nearly dead. */
export function healthColor(fraction: number): number {
  if (fraction > 0.6) return 0x5ad65a;
  if (fraction > 0.3) return 0xe8c040;
  return 0xe04848;
}
