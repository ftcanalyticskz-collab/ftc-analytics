/**
 * Что показывать, пока страница готовится на сервере.
 *
 * Без этого файла нажатие на пункт меню не делало ничего видимого: браузер
 * оставался на старой странице, пока сервер собирал новую, и три секунды
 * выглядели как зависшая кнопка. Теперь переход виден сразу -- на месте
 * содержимого появляется его разметка, а шапка и меню остаются на месте.
 *
 * Это не ускоряет сервер. Это убирает ощущение, что нажатие не сработало, --
 * ровно то, на что жалуются. Саму скорость лечит кэш, а он упирается в то,
 * что страницы пока собираются на каждый заход.
 */
export default function Loading() {
  return (
    <main className="px-3 py-5 sm:px-5" aria-busy="true">
      <span className="sr-only">Загрузка</span>

      {/* Заголовок страницы. */}
      <div className="mb-4 space-y-2">
        <div className="h-4 w-32 animate-pulse rounded bg-panel2" />
        <div className="h-8 w-64 animate-pulse rounded bg-panel2" />
      </div>

      {/* Полоса показателей: четыре плитки, как почти на каждой странице. */}
      <div className="mb-4 grid grid-cols-2 gap-2 sm:grid-cols-4 sm:gap-3">
        {[0, 1, 2, 3].map((index) => (
          <div key={index} className="panel h-20 animate-pulse" />
        ))}
      </div>

      {/* И сама таблица или список под ними. */}
      <div className="panel space-y-2 p-3">
        {[0, 1, 2, 3, 4, 5, 6, 7].map((index) => (
          <div
            key={index}
            className="h-9 animate-pulse rounded bg-panel2"
            style={{ opacity: 1 - index * 0.1 }}
          />
        ))}
      </div>
    </main>
  );
}
