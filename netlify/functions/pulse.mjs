/**
 * Расписание: раз в пятнадцать минут дёрнуть обновление данных.
 *
 * Функция сама ничего не считает -- она вызывает `/api/pulse`, где и живёт вся
 * работа. Так сделано нарочно: логика обновления обязана быть одной и той же
 * при вызове по расписанию и вручную, а код внутри Netlify-функции не видит ни
 * модулей приложения, ни его переменных сборки.
 *
 * Пятнадцать минут -- шаг того же порядка, что и живое окно кэша. Чаще нет
 * смысла: ответы провайдера всё равно переиспользуются внутри окна. Реже --
 * значит, что «рекорд побит» появится в ленте позже, чем о нём напишут в чате
 * организаторов.
 *
 * Отказ здесь намеренно не повторяется. Следующий запуск через пятнадцать
 * минут, а слепок, снятый с ответов упавшего провайдера, хуже отсутствующего:
 * он стал бы точкой отсчёта для всех последующих сравнений.
 */
export default async () => {
  const origin = process.env.URL ?? process.env.DEPLOY_PRIME_URL ?? 'http://localhost:3000';
  const secret = process.env.CRON_SECRET ?? '';

  try {
    const response = await fetch(`${origin}/api/pulse`, {
      headers: secret ? { authorization: `Bearer ${secret}` } : {},
    });

    const body = await response.text();
    // В журнал -- и код, и тело: по телу видно, что именно задача заметила.
    console.log(`[pulse] ${response.status} ${body.slice(0, 600)}`);

    // Отказ приложения -- это отказ задачи: иначе в журнале Netlify всё зелёное
    // при том, что слепок не записывался неделю.
    return new Response(body, { status: response.ok ? 200 : 502 });
  } catch (error) {
    console.error('[pulse] call failed:', error instanceof Error ? error.message : error);
    return new Response('pulse call failed', { status: 502 });
  }
};

export const config = {
  schedule: '*/15 * * * *',
};
