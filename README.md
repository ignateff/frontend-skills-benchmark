# Frontend Skills Benchmark — v3 results

[Interactive report and ten live demos](https://ignateff.github.io/frontend-skills-benchmark/) · [English summary](docs/summary-en.md) · [Protocol](protocol.md) · [Data](docs/data.json)

Published demo artifacts are byte-identical copies of the nine successful primary builds and one supplementary retry. Their SHA-256 tree hashes match the frozen result records. Main series: 10 attempts, 9 successful builds. A separate exploratory B4-R retry passed 30/33 checks and is shown separately; it is not in the primary release manifest or paired means. The two pilot pairs are not included. Source and evaluator configuration derive from frozen local commit `aba13846632754a2768d4957950173324314df39`. The release folder includes only the allowlisted app source, sanitized result records and the report. No private agent transcripts, keys, account/quota screenshots or raw logs are distributed.

# Frontend Skills Benchmark

В четырёх полных парах магазины без навыка прошли в среднем 93,9% проверок, с Modern Web Guidance — 98,5%. Время генерации выросло с 8:53 до 17:09. Выборка ограничена одной задачей и одной моделью.

Для просмотра готового отчёта с десятью демо запустите `python3 -m http.server 4173 --bind 127.0.0.1 --directory docs` и откройте [локальный сайт](http://127.0.0.1:4173/). Ниже описана работа с инструментами эксперимента.

[Протокол](protocol.md) · [Проверка инфраструктуры](verification.md) · [ТЗ для модели](prompts/task.md) · [Конфигурация](experiment.json) · [Схема](experiment.schema.json)

## Проверка без API-ключа

Работайте в корне репозитория, в обычном терминале Orca. Если zsh предлагает исправить run на runs или site на _site, отклоните замену клавишей n. Для текущей вкладки можно выполнить `unsetopt correct_all`. Нужны Node 24.12.0 с npm 11, Docker с Linux-контейнерами, Git и свободное место для браузеров. Проверено на macOS. В Linux Playwright требует системные библиотеки. На первом запуске npm, Docker и установка браузеров используют сеть.

```sh
nvm use
npm ci --ignore-scripts
npm --prefix starter ci --ignore-scripts
npm --prefix starter run build
export PLAYWRIGHT_BROWSERS_PATH="$PWD/.cache/pw"
./node_modules/.bin/playwright install chromium firefox webkit
npm run bench -- go-check --catalog
npm run profiles
npm test
node scripts/smoke.mjs
npm run bench -- criteria
npm run site
python3 -m http.server 4173 --bind 127.0.0.1 --directory _site
```

Откройте [локальный дашборд](http://127.0.0.1:4173). Для нового терминала снова задайте PLAYWRIGHT_BROWSERS_PATH. Проверка workflow выполняется командой `actionlint pages.yml.example` (проверено с 1.7.9).

* `profiles` собирает образы, сверяет фактические настройки, доступные навыки и содержимое запроса OpenCode в A и B. Локальный имитатор возвращает фиксированную команду записи без обращения к модели. Проверяется офлайн-поиск и чтение руководства в B.
* `npm test` запускает обе стороны каждого критерия в браузерах, тесты расчётов и мобильного дашборда. `smoke.mjs` проводит синтетический пример через CLI, включая ошибку компиляции, production build, evaluator и отчёт. Временные прогоны удаляются.
* Для проверки воспроизводимости данных выполните `node scripts/catalog.mjs && git diff --exit-code -- starter` в чистой копии.

## OpenCode Go

Обе группы используют `opencode-go/deepseek-v4.1-flash`. Проверка `go-check --catalog` читает публичный каталог и сверяет версию 1214 и адрес Chat Completions. Она не подтверждает доступ конкретного аккаунта.

В [OpenCode Console](https://opencode.ai/console) выберите рабочее пространство с подпиской Go. Для работы через изолированный прокси нужен персональный ключ OpenCode, покрываемый подпиской. Ключ DeepSeek не требуется. Контейнеры не используют авторизацию из глобального профиля OpenCode.

Перед серией убедитесь, что DeepSeek доступен при текущих настройках Privacy → Regions → Global. Отключите **Use balance** в настройках подписки, если допускается только расход квоты. При включённой опции провайдер может списать деньги до того, как вернёт сведения о списании. Бенчмарк не меняет настройки аккаунта. См. [правила Go](https://opencode.ai/docs/console/go/).

Для проверки подписки без генерации передайте `OPENCODE_API_KEY` через менеджер секретов или введите его скрыто в zsh. Пример действует в текущей оболочке. Не передавайте ключ в чате, файлах проекта или параметрах команды.

```zsh
read -rs 'OPENCODE_API_KEY?Ключ OpenCode Go > ' && echo
export OPENCODE_API_KEY
npm run bench -- go-check
```

Команда читает только каталог и расход за 5 часов, неделю и месяц. Если вы только проверяли подключение, выполните `unset OPENCODE_API_KEY`. Доступ к самой модели окончательно подтверждает первый реальный ответ.

## Этап 2 — основная серия v3

Первая пара прошла с ручными настройками размера контекста и ответа. Оба запуска сохранены как пилотные. Локальный дашборд отмечает их в таблице и исключает из сравнения. Для воспроизведения пилота используйте исходный коммит `8d899bd` с сохранёнными локальными артефактами в отдельном checkout.

В v2 размер контекста и ответа определяет OpenCode. Команда `npm run profiles` показывает, какой предел ответа клиент отправляет для A и B на локальной заглушке. Сеанс по-прежнему ограничен 30 минутами. Проверки квоты Go остаются включёнными.

В v3 обе записи v2 также сохранены в пилоте: B1 не использовал доступный навык. B получает явную инструкцию загрузить Modern Web Guidance, искать и читать подходящие рекомендации до реализации; A получает прежнее задание. Логи и локальный дашборд отражают загрузку, поиск и получение рекомендаций. Обе пилотные пары исключены из пяти пар v3.

Сверьте тарифы с [каталогом Go](https://opencode.ai/inference/go/v1/models). Зафиксируйте коммит. Команды подготовки требуют запущенный Docker и не обращаются к модели. Префикс fixture- зарезервирован для тестов.

```sh
npm run bench -- plan
npm run bench -- prepare-all
```

Команда `prepare-all` только создаёт рабочие копии. Запускайте по одному сеансу в порядке из `plan`. Существующие ID не перезаписываются. Для ручной подготовки одного ID вместо prepare-all доступно `npm run bench -- prepare my-id A shop flash`.

Для каждого ID открывайте отдельный **обычный терминал** Orca в проекте бенчмарка. Оператор запускает команду ниже. Не открывайте в этом проекте чат агента-разработчика. Контейнер создаёт отдельную сессию OpenCode со своим HOME. В текущей вкладке выполните проверку Go с ключом по инструкции выше.

```sh
export PLAYWRIGHT_BROWSERS_PATH="$PWD/.cache/pw"
id=v3-shop-flash-1-B
# Расходует квоту Go. Перед первым запросом повторно проверяет модель и лимиты.
npm run bench -- generate "$id" --go
unset OPENCODE_API_KEY
```

При блокировке до старта ID остаётся в состоянии prepared. После сброса квоты можно запустить его снова. Если лимит достигнут во время работы, сохраните частичный результат и приостановите серию. Не подменяйте модель и не перезапускайте начатый ID. Оценку запускайте отдельно, без других тяжёлых задач.

```sh
npm run bench -- build "$id" && npm run bench -- evaluate "$id"
npm run site -- --local
```

Для уже полученного приложения при повторном измерении нужны только последние две команды. Сначала сохраните архив прежнего отчёта. Повторный build сбрасывает текущую оценку, старые каталоги raw остаются. Сбой сборки отражается в JSON без запуска браузеров. Сбой измерителя завершает evaluate ненулевым кодом. Отдельные нарушения критериев являются результатом измерения.

Для ручного разбора скопируйте `scripts/review.example.json` в `runs/<id>/review.json`, примените рубрику и внесите подтверждённое число исправлений по протоколу. Затем выполните `npm run bench -- report "$id"` и заново соберите локальный сайт. Обзор доступен в `results/<id>/result.json`, первичные данные лежат в соседнем каталоге raw-*. Логи содержат ответы агента, храните их локально.

## Устройство

| Каталог | Назначение |
|---|---|
| starter, prompts | Неизменяемые входы, 300 записей, 900 локальных SVG и текстовая схема интерфейса |
| profiles | Dockerfile, отдельные npm-lock для OpenCode и B, локальный транспорт |
| scripts | План, хеши, запуск, сборка, расчёты, агрегация и проверка CLI |
| evaluator | Реестр критериев shop, браузеры, трассы, Lighthouse и парные пробы |
| runs, results | Приватные рабочие копии и отчёты, исключены из Git |
| dashboard, pages.yml.example | Статический сайт и ручной выпуск Pages |

## Выпуск

По умолчанию `release.json` пуст. Обычный запуск `npm run site` читает только этот список. Локальный режим читает все доступные отчёты, демо не копирует. Оба режима пересоздают служебный каталог _site. Не храните там свои файлы.

После отдельного согласования публикации проверьте исходники приложений, данные и права доступа. Включите в коммит только проверенные `runs/<id>/app`, `results/<id>/result.json` и ID в release.json. Для игнорируемых путей потребуется точечный git add -f. Не добавляйте events, usage, raw и ключи. Файл результата также проверьте на приватные заметки. Исходники будут доступны согласно настройкам репозитория. В демо не вводите персональные данные. Страницы демо делят origin с дашбордом, допускается только проверенный код.

Пример проверки сборки для PR сохранён в `pages.yml.example`. Для этого выпуска источник GitHub Pages — папка `/docs` ветки `main`. В ней сохранены исходные сборки и отдельный B4-R. Ручной режим Actions с publish=true предназначен для другого сценария выпуска по release.json и не включает дополнительный повтор. Для каждого опубликованного успешного прогона CI пересобирает код в изоляции и сверяет хеш артефакта. Деплой не запускает модели, браузерные замеры или Lighthouse. Не включайте Pages до согласования видимости сайта.
