/**
 * Настройки вида ставятся до первой отрисовки, без участия сервера.
 *
 * Тему раньше читали из куки при рендере, и из-за этого **каждая** страница
 * становилась динамической: сервер обязан собирать ответ заново под каждого
 * посетителя, даже если содержимое у всех одинаковое. Это и есть главная
 * причина, по которой у нас не работал кэш.
 *
 * Скрипт блокирующий и стоит в `<head>` намеренно: он выполняется до того,
 * как браузер нарисует первый кадр, поэтому вспышки чужого вида нет. Это
 * единственное место на сайте, где блокирующий скрипт оправдан -- он короче
 * трёхсот байт и не ходит в сеть.
 *
 * Здесь же восстанавливается левая колонка -- её ширина и свёрнутость. Задача
 * та же самая: без этого при каждой загрузке колонка успевала мелькнуть
 * развёрнутой на 240px, а страница -- прыгнуть на её ширину, когда React
 * доберётся до localStorage. Ширина отдаётся переменной `--ftc-sidebar`, на
 * которую опираются и колонка, и отступ содержимого.
 *
 * Куку мы по-прежнему пишем для темы, но только чтобы выбор пережил очистку
 * localStorage; при рендере её никто не читает.
 */
export function ThemeScript() {
  const code = `(function(){var e=document.documentElement;try{
var t=localStorage.getItem('ftc_theme');
if(t!=='dark'&&t!=='light'){var m=document.cookie.match(/(?:^|; )ftc_theme=(dark|light)/);t=m?m[1]:'dark';}
e.setAttribute('data-theme',t);
var c=localStorage.getItem('ftc_sidebar_collapsed')==='1';
var w=parseInt(localStorage.getItem('ftc_sidebar_w'),10);
if(!(w>=208&&w<=340))w=240;
if(c)e.setAttribute('data-sidebar-collapsed','');
e.style.setProperty('--ftc-sidebar',(c?60:w)+'px');
}catch(x){e.setAttribute('data-theme','dark');}})();`;

  return <script dangerouslySetInnerHTML={{ __html: code }} />;
}
