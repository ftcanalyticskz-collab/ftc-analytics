/** Today's date where the event is held; UTC when FIRST gives no usable zone. */
export function todayAt(timezone: string | null | undefined, now = new Date()): string {
  try {
    return new Intl.DateTimeFormat('en-CA', { timeZone: timezone || 'UTC' }).format(now);
  } catch {
    return now.toISOString().slice(0, 10);
  }
}
