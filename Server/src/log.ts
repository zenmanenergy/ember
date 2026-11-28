/** Timestamped console logging (systemd's journal keeps these). */
export function log(message: string, ...details: unknown[]): void {
  const time = new Date().toISOString();
  console.log(`[${time}] ${message}`, ...details);
}
