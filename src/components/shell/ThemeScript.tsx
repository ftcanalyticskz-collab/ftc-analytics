/**
 * Тема ставится до первой отрисовки, без участия сервера.
 *
 * Раньше её читали из куки при рендере, и из-за этого **каждая** страница
 * становилась динамической: сервер обязан собирать ответ заново под каждого
 * посетителя, даже если содержимое у всех одинаковое. Это и есть главная
 * причина, по которой у нас не работал кэш.
 *
 * Скрипт блокирующий и стоит в `<head>` намеренно: он выполняется до того,
 * как браузер нарисует первый кадр, поэтому вспышки чужой темы нет. Это
 * единственное место на сайте, где блокирующий скрипт оправдан -- он короче
 * ста байт и не ходит в сеть.
 *
 * Куку мы по-прежнему пишем, но только чтобы выбор пережил очистку
 * localStorage; при рендере её никто не читает.
 */
export function ThemeScript() {
  const code = `(function(){try{
var t=localStorage.getItem('ftc_theme');
if(t!=='dark'&&t!=='light'){var m=document.cookie.match(/(?:^|; )ftc_theme=(dark|light)/);t=m?m[1]:'dark';}
document.documentElement.setAttribute('data-theme',t);
}catch(e){document.documentElement.setAttribute('data-theme','dark');}})();`;

  return <script dangerouslySetInnerHTML={{ __html: code }} />;
}
