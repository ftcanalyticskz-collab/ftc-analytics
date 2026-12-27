/** The heavy season tables are built when the server starts, so the first visitor does not wait for them. */
export async function register() {
  // The import stays inside this check: it keeps the database code out of the edge build.
  if (process.env.NEXT_RUNTIME === 'nodejs' && process.env.NEXT_PHASE !== 'phase-production-build') {
    const { warmSeason } = await import('./lib/warm');
    setTimeout(() => void warmSeason(), 1000);
  }
}
