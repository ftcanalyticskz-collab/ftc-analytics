import { getConceptCountries, getConceptData, getConceptMatches, getConceptTeamsAll } from './conceptData';
import { loadSeasonEvents } from './eventList';
import { getEventStrength } from './eventStrength';
import { getSeasonForecast } from './forecast';
import { getNews } from './news';
import { CURRENT_SEASON as S } from './seasons';

/** One after another: the database pool is small and the pages already open need it too. A failed step is built on the first visit. */
export async function warmSeason(): Promise<void> {
  const steps: (() => Promise<unknown>)[] = [
    () => getConceptData(S), () => getConceptTeamsAll(S), () => loadSeasonEvents(S), () => getEventStrength(S), () => getSeasonForecast(S),
    () => getConceptCountries(S), () => getConceptMatches(S, 1, '', 'np', 100), () => getNews(S),
  ];
  for (const step of steps) await step().catch(() => {});
}
