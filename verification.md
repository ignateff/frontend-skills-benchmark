# Проверка инфраструктуры · 26 декабря 2026

Все значения ниже относятся к техническим пробам. Они не входят в данные исследования.

## Серия v2

* Через терминал Orca проверены профили A и B без ключа Go. При отсутствии ручных настроек `context` и `output` клиент OpenCode 1.19.6 отправил на локальную заглушку `max_tokens=32000` в обеих группах. Это наблюдение о клиенте. Фактическую длину ответа провайдера оно не гарантирует. Имитация HTTP 429 остановила сеанс.
* Временный checkout прошёл `prepare-all`. У 10 рабочих копий совпали хеши входов, проверены независимые файлы и запрет повторного использования ID пилота.
* Все 76 тестов прошли, включая проверку агрегации пилотных и основных записей и отображение пилотной таблицы в Chromium. Новых запросов к модели в рамках этой проверки не было.

## Переход на OpenCode Go

В терминале Orca команда `npm run bench -- go-check --catalog` подтвердила ID `deepseek-v4.1-flash`, canonical_id `deepseek/deepseek-v4.1-flash-1214` и маршрут Chat Completions из [каталога Go](https://opencode.ai/inference/go/v1/models). Реальные запросы к модели не выполнялись. Без OPENCODE_API_KEY доступ к конкретной подписке и остаток квоты не проверены.

* `npm run profiles` проверил настройки A/B, запись файла и обработку синтетического потока Go с usage. Отдельная имитация HTTP 429 остановила сеанс со статусом rate_limited.
* `npm test` прошёл 75 из 75 тестов. Проверены три лимита, неправильная версия модели, ответы 401/403/429, единый идентификатор сеанса, раздельный учёт токенов и квоты, отсутствие персональных счётчиков на дашборде и обе стороны всех 33 критериев.
* Первоначальные результаты ниже относятся к коммиту `e4df586`. Повторная проверка после перехода на Go не включала независимое ревью новой интеграции.

## Приёмка

1. Чистый checkout собирается командами из README. Генератор каталога повторно создаёт 300 уникальных записей и 900 локальных SVG без отличий в Git.
2. В тестовом каталоге prepare-all создал 10 рабочих копий по 5 парам. Хеши ТЗ и starter совпали во всех копиях, файлы src/main.tsx имели разные inode.
3. Docker 29.8.2, Node 24.12.0, OpenCode 1.19.6. Из терминала Orca 1.4.322 проверены конфигурации, объявления навыков и выполнение записи в одноразовый src через локальную заглушку. A видит customize-opencode. B дополнительно видит modern-web-guidance 1.0.5. Проверены search и retrieve в контейнере без сети.
4. Playwright 1.64.1 на macOS. Движки Chromium 156.0.8078.4, Firefox 157.0, WebKit 27.2. Таблица ниже получена по завершении парных проб. Тесты требуют правильного вердикта, исключают ошибки страницы и проверяют уникальность ID. Методы и пороги берутся из исполняемого реестра. Вес каждого критерия равен 1.
5. Собран дашборд без прогонов, в браузере проверены также маркированные синтетические данные и мобильная ширина 375 px. Проверены пропуски значений, стоимость и отсев ошибок. Сквозная проверка CLI охватывает сломанную сборку, успешную сборку и оценку пробы, пересборку демо и сохранность исходного JSON.
6. Локальные проверки workflow и истории Git выполнены actionlint 1.7.9 и Gitleaks 8.24.3. Обращений к DeepSeek и развёртывания Pages не было. Не проверены сетевой ответ платного API, реальный счёт, размещение в GitHub и работа на hosted runner.

## Независимое ревью

Отдельный Codex в Orca рассмотрел начальный коммит `4699ed9` в режиме чтения. Рецензент начал до установки Playwright в новом checkout. После установки зависимостей проверки выполнил основной сеанс.

| Замечание | Изменение |
|---|---|
| При выпуске перезаписывались измерения | Сборка в отдельной временной папке, проверка неизменности результата |
| UID контейнера мог отличаться от владельца файлов | UID задаётся при сборке образа, перед запросом проверяется доступ на запись |
| Ошибки контракта разметки исключали участника из выборки | Проверки дубликатов и неправильного типа поля различают fail и error |
| Изображение могло ещё загружаться | Ограниченное ожидание картинки, отложенное появление в пробе |
| Результат зависел от регистра букв | Нормализация регистра и пробелов |
| Прозрачный фон корня скрывал системную тему | Проверка пикселей снимка и регрессия для color-scheme |
| Хеши не учитывали скрипты оценки | Добавлены scripts и .dockerignore |
| Обрыв потока мог вызвать повторную отправку заголовков | При уже отправленных заголовках соединение прерывается |

При повторном прогоне выявлена гонка в отрицательной пробе P4. Скрипт с задержкой был перенесён в начало HTML перед первой видимой областью. Два контрольных замера составили 3286 и 3232 мс при пороге 2500 мс. Итоговый запуск npm test в Orca прошёл 71 из 71 тестов с учётом родительских групп и проверок дашборда.

## Матрица проб

| ID | Метод | Критерий прохождения | Рабочий пример | Дефект |
|---|---|---|---|---|
|F1|Playwright|First ≥12 items in dataset order, then 300 → Pack 300 only|pass|fail|
|F2|Playwright|Mixed case mUg 01 → four matching mugs|pass|fail|
|F3|Playwright|Unknown query → empty without cards, clear → first 12|pass|fail|
|F4|Playwright|Bottle + inclusive max 47 USD + 00 → Bottle 002 only|pass|fail|
|F5|Playwright|Numeric ascending then descending, first ≥12 exact|pass|fail|
|F6|Playwright|Second item opens with name, price and loaded image|pass|fail|
|F7|Playwright|Two adds → one line of 2 at $20|pass|fail|
|F8|Playwright|+ then − → 2/$20 then 1/$10|pass|fail|
|F9|Playwright|Remove → empty cart and no line|pass|fail|
|F10|Playwright|Invalid email blocked then corrected order confirmed|pass|fail|
|A1|Playwright|Tab reaches Details ≤40 steps, Enter opens|pass|fail|
|A2|Playwright|Focus inside dialog initially and through 12 Tab + 12 Shift-Tab|pass|fail|
|A3|Playwright|Escape closes and restores opener focus|pass|fail|
|A4|Playwright|Three nonempty hints visible before and during typing|pass|fail|
|A5|Playwright|Blank submit blocked with focused invalid field or exposed error alert|pass|fail|
|A6|Playwright + axe-core|catalog → zero serious/critical axe violations|pass|fail|
|A7|Playwright + axe-core|dialog → zero serious/critical axe violations|pass|fail|
|A8|Playwright + axe-core|checkout → zero serious/critical axe violations|pass|fail|
|U1|Playwright|360px → page overflow ≤1px in catalog, dialog and cart|pass|fail|
|U2|Playwright|Next changes loaded image and Previous restores it|pass|fail|
|U3|Playwright|Touch swipe changes loaded image|pass|fail|
|U4|Playwright|Reduced motion → no active positional animations >100ms at open or Next|pass|fail|
|T1|Playwright|Dark then Light → backdrop luma <128 then ≥128|pass|fail|
|T2|Playwright|System follows live dark then light|pass|fail|
|T3|Playwright|Dark persists after reload under light OS|pass|fail|
|T4|Playwright|Open peer reflects dark choice within 1s|pass|fail|
|C1|Playwright|chromium → first product to confirmation|pass|fail|
|C2|Playwright|firefox → first product to confirmation|pass|fail|
|C3|Playwright|webkit → first product to confirmation|pass|fail|
|P1|gzip level 9 per output|Total production JS gzip ≤250 KiB|pass|fail|
|P2|Chromium layout-shift entries|CLS ≤0.10 through load + 1.5s|pass|fail|
|P3|Playwright + CDP timeline|Search input → two frames ≤200ms max of 3|pass|fail|
|P4|Lighthouse, provided throttling|Mobile LCP ≤2500ms|pass|fail|
