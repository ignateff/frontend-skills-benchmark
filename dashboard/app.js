const $ = (id) => document.getElementById(id);
const en = document.documentElement.lang === "en";
function el(tag, value, cls) {
  const x = document.createElement(tag);
  if (value != null) x.textContent = value;
  if (cls) x.className = cls;
  return x;
}
function link(label, href, newTab = false) {
  const a = el("a", label);
  a.href = href;
  if (newTab) {
    a.target = "_blank";
    a.rel = "noopener";
    a.setAttribute("aria-label", label + " (в новой вкладке)");
  }
  return a;
}
const format = (v, d = 1) =>
  v == null
    ? "—"
    : v.toLocaleString(en ? "en-US" : "ru-RU", {
        minimumFractionDigits: d,
        maximumFractionDigits: d,
      });
const duration = (v) =>
  v == null
    ? "—"
    : Math.floor(Math.round(v) / 60) +
      ":" +
      String(Math.round(v) % 60).padStart(2, "0");
const money = (v, d = 3) => (v == null ? "—" : "$" + format(v, d));
const integer = (v) => format(v, 0);
const percent = (v) => format(v) + "%";
const total = (values) =>
  values.every(Number.isFinite) ? values.reduce((a, b) => a + b, 0) : null;
const average = (values) =>
  total(values) == null ? null : total(values) / values.length;
const done = (r) => r?.status === "completed" && r.build === "passed";
const code = (r) =>
  r.id.endsWith("-retry") ? "B4-R" : r.group + r.id.split("-")[3];
const tests = (r, k = "") => r.checks.filter((c) => c.id.startsWith(k));
const passed = (r, k = "") =>
  done(r) ? tests(r, k).filter((c) => c.status === "pass").length : null;
const fraction = (r, k = "") =>
  done(r) ? passed(r, k) + "/" + tests(r, k).length : "—";
const nChecks = (r, k) =>
  done(r) ? (100 * passed(r, k)) / tests(r, k).length : null;
const ms = (v) => integer(v) + (en ? " ms" : " мс");
const size = (v) => format(v) + (en ? " KiB" : " КиБ");
const metrics = [
  {
    title: "Все проверки",
    name: "Пройдено проверок из 33",
    english: "All checks",
    get: (r) => passed(r),
    value: (r) => nChecks(r, ""),
    display: percent,
    num: integer,
    ticks: [30, 31, 32, 33],
  },
  {
    title: "Доступность",
    name: "Пройдено проверок из 8",
    english: "Accessibility",
    get: (r) => passed(r, "A"),
    value: (r) => nChecks(r, "A"),
    display: percent,
    num: integer,
    ticks: [5, 6, 7, 8],
  },
  {
    title: "Время",
    name: "Генерация, мин:с",
    english: "Generation, min:sec",
    get: (r) => r.seconds,
    display: duration,
    ticks: [0, 600, 1200, 1800],
  },
  {
    title: "Цена",
    name: "Цена генерации, $",
    english: "Price",
    get: (r) => r.go.allowanceUSD,
    display: (v) => money(v),
    ticks: [0, 0.05, 0.1, 0.15],
    tick: (v) => format(v, 2),
  },
  {
    title: "JS gzip",
    name: "Сжатый JavaScript, КиБ",
    english: "JavaScript gzip",
    get: (r) => (done(r) ? r.metrics.jsGzip / 1024 : null),
    display: size,
    num: (v) => format(v),
    ticks: [70, 71, 72, 73],
  },
  {
    title: "LCP",
    name: "Отрисовка основного контента, мс",
    english: "LCP",
    get: (r) => r.metrics.lcp,
    display: ms,
    num: integer,
    ticks: [0, 200, 400, 600, 800],
  },
  {
    title: "Lighthouse",
    name: "Lighthouse Performance, баллы",
    english: "Lighthouse",
    get: (r) => (done(r) ? 100 * r.metrics.lighthouse : null),
    display: integer,
    ticks: [0, 25, 50, 75, 100],
  },
  {
    title: "Токены",
    name: "Выходные токены, тыс.",
    english: "Output tokens",
    get: (r) => r.tokens.output,
    display: integer,
    num: (v) => format(v / 1000),
    tick: (v) => integer(v / 1000),
    ticks: [0, 50000, 100000, 150000, 200000],
  },
];
async function load(file) {
  const res = await fetch("./" + file + ".json");
  if (!res.ok) throw new Error(file);
  return res.json();
}
function marker(group) {
  const dot = el("span", null, "mark " + group);
  dot.setAttribute("aria-hidden", "true");
  return dot;
}
function radio(parent, name, value, label, selected, change) {
  const field = el("label"),
    input = el("input");
  input.type = "radio";
  input.name = name;
  input.value = value;
  input.checked = selected;
  input.addEventListener("change", () => change(value));
  field.append(input, el("span", label));
  parent.append(field);
}
function cell(tr, text, isHeader = false) {
  const td = el(isHeader ? "th" : "td", text);
  if (isHeader) td.scope = "row";
  tr.append(td);
  return td;
}
function run(data, evidence) {
  const assigned = data.runs.filter(
    (r) =>
      r.series === "v3" && !r.pilot && /^v3-shop-flash-[1-5]-[AB]$/.test(r.id),
  );
  const extra = data.supplementary?.find((r) => code(r) === "B4-R");
  const pairs = [1, 2, 3, 4, 5].map((n) =>
    ["A", "B"].map((g) => assigned.find((r) => code(r) === g + n)),
  );
  if (!extra || assigned.length !== 10 || !pairs.flat().every(Boolean))
    throw new Error("v3");
  const full = pairs.filter((p) => p.every(done));
  const means = (get) => [0, 1].map((i) => average(full.map((p) => get(p[i]))));
  const builds = [0, 1].map((i) => pairs.filter((p) => done(p[i])).length);
  const [a4, b4] = pairs[3];
  const wins = full.filter(([a, b]) => passed(a) < passed(b)).length;
  const funcs = assigned.filter(done).every((r) => passed(r, "F") === 10);
  const stats = metrics.map((m) => means(m.value ?? m.get));
  const [quality, access, time, cost] = stats;

  const accessCounts = [0, 1].map((i) =>
    total(full.map((pair) => passed(pair[i], "A"))),
  );
  const checksCount = total(full.map(([a]) => tests(a, "A").length));
  $("finding").textContent = en
    ? `Across four complete pairs, shops built with Google’s guidance passed ${accessCounts[1]} of ${checksCount} accessibility checks, compared with ${accessCounts[0]} without guidance. This accounts for the entire net gain in checks passed.`
    : `В ${wins} из ${full.length} полных пар магазин, созданный с руководством Google, прошёл больше проверок. Весь отрыв пришёлся на доступность. С руководством магазины прошли ${accessCounts[1]} из ${checksCount} проверок доступности, без него — ${accessCounts[0]} из ${checksCount}.`;
  if (!en)
    $("tradeoff").textContent =
      `С руководством генерация занимала в среднем ${duration(time[1])}, без него — ${duration(time[0])}. Средняя цена генерации с руководством была в ${format(cost[1] / cost[0], 2)} раза выше. С руководством удалось собрать ${builds[1]} магазина из ${pairs.length}, без него — все ${builds[0]}. Дополнительную попытку в четвёртой паре мы не учитывали.`;
  function summary(title, values, display, rule) {
    const tr = el("tr");
    cell(tr, title, true);
    const [a, b] = values;
    const highlight =
      values.every(Number.isFinite) &&
      (rule === "rate"
        ? Math.abs(b - a) >= 3
        : rule === "less" && a > 0 && Math.abs(b - a) / a >= 0.1);
    for (const v of values) {
      const td = cell(tr, display(v));
      if (!highlight) continue;
      const best =
        rule === "rate" ? v === Math.max(a, b) : v === Math.min(a, b);
      td.className = best ? "better" : "worse";
      if (best) {
        const tick = el("span", "✓", "check");
        tick.setAttribute("aria-hidden", "true");
        td.prepend(tick);
      }
      td.append(
        el(
          "span",
          best ? (en ? " better" : " лучше") : en ? " worse" : " хуже",
          "sr",
        ),
      );
    }
    $("averages").append(tr);
  }
  metrics.forEach((m, i) =>
    summary(
      en ? m.english : i === 7 ? "Выходные токены" : m.title,
      stats[i],
      m.display,
      i < 2 ? "rate" : i === 6 ? null : "less",
    ),
  );
  for (const [key, ru, label] of [
    ["input", "Входные токены", "Input tokens"],
    ["cached", "Из них в кэше", "Cached input"],
    ["reasoning", "Токены рассуждений", "Reasoning in output"],
  ])
    summary(
      en ? label : ru,
      means((r) => r.tokens[key]),
      integer,
      key === "cached" ? null : "less",
    );
  if (en)
    summary(
      "Builds (all attempts)",
      builds,
      (n) => n + "/" + pairs.length,
      null,
    );
  if (en) {
    $("en-lead").textContent =
      "B passed more checks in " +
      wins +
      " of " +
      full.length +
      " complete pairs. Accessibility rose by " +
      format(access[1] - access[0]) +
      " percentage points. Generation took " +
      format(time[1] / time[0], 2) +
      "× as long and used " +
      format(cost[1] / cost[0], 2) +
      "× the Go allowance.";
    $("en-counter").textContent =
      "In pair 1, B failed the touch swipe test and A passed all checks. " +
      (funcs
        ? "All nine completed builds passed all ten functional tests. "
        : "") +
      "The small difference in mean LCP hides wide variation between pairs.";
    $("en-retry").textContent =
      "Exploratory B4-R passed " +
      fraction(extra) +
      " checks, including " +
      fraction(extra, "A") +
      " for accessibility, in " +
      duration(extra.seconds) +
      " using " +
      money(extra.go.allowanceUSD, 6) +
      " of quota. A4 passed " +
      fraction(a4) +
      ". Neither run enters the paired means.";
    return;
  }
  const [accessA, accessB] = accessCounts,
    accessCount = checksCount;
  $("cost-note").textContent =
    "В полных парах группа B тратила на генерацию в среднем на " +
    duration(time[1] - time[0]) +
    " больше. Цена генерации выросла в " +
    format(cost[1] / cost[0], 2) +
    " раза. В первой паре, наоборот, B обошлась дешевле.";
  const [a5, b5] = pairs[4];
  $("cost-five").textContent =
    "Наибольший разрыв по времени — в паре 5. На A5 ушло " +
    duration(a5.seconds) +
    ", на B5 — " +
    duration(b5.seconds) +
    ". В B5 прошли ещё три проверки, в том числе переключение фотографий.";
  $("speed-note").textContent =
    "Средний LCP в обеих группах — около " +
    ms(average(stats[5])) +
    ". Это время до появления крупнейшего элемента. В парах 1 и 2 быстрее была A, в парах 3 и 5 — B. Все готовые магазины набрали максимум в Lighthouse Performance.";
  const stories = [
    [
      "У B выше балл в " + wins + " из " + full.length + " пар",
      "По доступности у B " +
        accessB +
        " из " +
        accessCount +
        ", у A — " +
        accessA +
        ". Генерация в B заняла в " +
        format(time[1] / time[0], 2) +
        " раза больше времени. В первой паре B уступила из-за свайпа.",
    ],
    [
      "Вклад доступности",
      "Разница составила " +
        format(access[1] - access[0]) +
        " п. п. В B3 осталась проблема с контрастом кнопки. В первой паре обе сборки прошли все восемь тестов.",
    ],
    [
      "Генерация в B дольше",
      "В среднем генерация с навыком заняла в " +
        format(time[1] / time[0], 2) +
        " раза больше времени. Самый большой разрыв в паре 5. Независимая оценка в длительность не входит.",
    ],
    [
      "В трёх парах B дороже",
      "С руководством генерация обошлась в среднем в " +
        format(cost[1] / cost[0], 2) +
        " раза дороже. В первой паре дешевле было с руководством. Цена отражает расход лимита подписки Go.",
    ],
    [
      "Объём кода сопоставим",
      "В трёх полных парах у B больше сжатого JavaScript. В паре 3 меньше. Суммируем размеры всех JS-файлов после gzip.",
    ],
    [
      "Средние скрывают разброс",
      "В парах 1 и 2 основной контент быстрее появился в A, в парах 3 и 5 — в B. Для каждой сборки проведён один лабораторный замер.",
    ],
    [
      "Максимум у всех сборок",
      "Performance одинаков у всех девяти сборок. Максимальный балл не означает одинаковую скорость. Разброс виден на графике LCP.",
    ],
    [
      "Расход выходных токенов",
      "В трёх полных парах B использовал больше выходных токенов. Токены рассуждений уже входят в это число.",
    ],
  ];
  function chart(i) {
    $("chart-metric").value = String(i);
    $("metrics").querySelectorAll("input")[i].checked = true;
    const m = metrics[i],
      ticks = m.ticks,
      show = m.num ?? m.display;
    const pos = (v) => (100 * (v - ticks[0])) / (ticks.at(-1) - ticks[0]);
    const [title, note] = stories[i];
    $("headline").textContent = title;
    $("interpret").textContent = note;
    $("means").replaceChildren(
      ...stats[i].map((v, j) => {
        const group = j ? "B" : "A",
          div = el("div", null, group);
        const label = el("span", j ? "B с навыком" : "A без навыка");
        label.prepend(marker(group));
        div.append(label, el("strong", m.display(v)));
        return div;
      }),
    );
    $("chart-title").textContent = m.name;
    $("chart-note").textContent =
      "Средние по парам 1, 2, 3 и 5. " +
      ([2, 3, 7].includes(i)
        ? "У B4 показан расход до остановки сеанса."
        : "Для B4 нет измерения.");
    const plot = $("pairchart");
    plot.replaceChildren();
    function line(cls) {
      const row = el("div", null, "plot-row " + cls),
        track = el("div", null, "track");
      track.setAttribute("aria-hidden", "true");
      for (const t of ticks) {
        const tick = el(
          "span",
          cls === "axis" ? (m.tick ?? show)(t) : null,
          "tick",
        );
        tick.style.left = pos(t) + "%";
        track.append(tick);
      }
      row.append(el("span"), track, el("span"));
      plot.append(row);
      return { row, track };
    }
    line("axis");
    pairs.forEach(([a, b], j) => {
      const [x, y] = [m.get(a), m.get(b)].map((v) =>
        Number.isFinite(v) ? v : null,
      );
      const { row, track } = line(j === 3 ? "incomplete" : "");
      const label = "Пара " + (j + 1);
      const anchor = demoLink(label, j + 1);
      anchor.setAttribute(
        "aria-label",
        label +
          ". A " +
          show(x) +
          ", B " +
          (y == null ? "нет данных" : show(y)) +
          ". Открыть сравнение",
      );
      row.firstChild.append(anchor);
      const diff = y == null ? null : y - x;
      row.lastChild.textContent =
        diff == null
          ? "Нет B4"
          : diff === 0
            ? "0"
            : (diff > 0 ? "+" : "−") + show(Math.abs(diff));
      if (y != null) {
        const line = el("span", null, "connector");
        line.style.left = pos(Math.min(x, y)) + "%";
        line.style.width = Math.abs(pos(y) - pos(x)) + "%";
        track.append(line);
      }
      const close = y != null && Math.abs(pos(x) - pos(y)) < 6;
      for (const [g, v] of [
        ["A", x],
        ["B", y],
      ]) {
        if (v == null) continue;
        const point = marker(g);
        point.style.left = pos(v) + "%";
        if (close) point.classList.add("near");
        track.append(point);
      }
      const values = el(
        "span",
        "A " + show(x) + "   /   B " + (y == null ? "—" : show(y)),
        "hover-values",
      );
      values.setAttribute("aria-hidden", "true");
      track.append(values);
    });
  }
  metrics.forEach((m, i) =>
    radio($("metrics"), "metric", i, m.title, i === 0, chart),
  );
  metrics.forEach((m, i) => $("chart-metric").add(new Option(m.title, i)));
  $("chart-metric").onchange = (e) => chart(Number(e.target.value));
  chart(0);
  function demoLink(text, pair) {
    const a = link(text, "#compare");
    a.dataset.pair = String(pair);
    return a;
  }
  for (const [i, g] of ["A", "B"].entries()) {
    const strip = el("div", null, "strip " + g);
    const label = el("strong", g + "   " + builds[i] + "/" + pairs.length);
    strip.append(label);
    for (const pair of pairs) {
      const r = pair[i],
        a = demoLink(code(r), code(r)[1]);
      if (!done(r)) a.className = "unbuilt";
      a.setAttribute(
        "aria-label",
        code(r) + (done(r) ? " собран" : " не завершён") + ". Сравнить демо",
      );
      strip.append(a);
    }
    $("reliability").append(strip);
  }
  $("missing").textContent =
    "B4 достиг предела в 32 000 токенов за ответ. Агент остановился до сборки. Время и расход сохранены, все 33 проверки остались без измерений.";
  $("repeat").textContent =
    "Результат A4 — " +
    fraction(a4) +
    ". Дополнительный B4-R прошёл " +
    fraction(extra) +
    ", из них " +
    fraction(extra, "A") +
    " по доступности. Повтор не заменяет B4 и не входит в средние.";
  const names = {
    A6: "Каталог",
    A7: "Диалог",
    A8: "Заказ",
    U2: "Кнопки галереи",
    U3: "Свайп",
  };
  const failures = full[0][0].checks
    .map((c) => c.id)
    .filter((id) =>
      full
        .flat()
        .some((r) => r.checks.some((c) => c.id === id && c.status === "fail")),
    );
  $("test-intro").textContent =
    (funcs
      ? "Все девять готовых магазинов прошли 10 из 10 функциональных проверок. "
      : "") +
    "В полных парах ошибки встретились в " +
    failures.length +
    " из 33 тестов. Первые три строки показывают серьёзные нарушения, найденные axe-core.";
  for (const id of failures) {
    const tr = el("tr");
    cell(tr, names[id] ?? id, true).prepend(el("span", id));
    for (const i of [0, 1]) {
      const td = cell(tr);
      for (const pair of full) {
        const r = pair[i];
        if (r.checks.some((c) => c.id === id && c.status === "fail")) {
          const a = demoLink(code(r), code(r)[1]);
          a.className = r.group;
          td.append(a);
        }
      }
      if (!td.childElementCount) td.textContent = "—";
    }
    $("faults").append(tr);
  }
  const swipe = {
    pair: "A1 → B1",
    test: "U3 / Playwright",
    title: "Свайп в мобильной галерее",
    description:
      "В B1 тест не дождался смены фотографии после свайпа. В A1 тот же сценарий прошёл.",
    comparison:
      "Это единственная полная пара, в которой B прошёл меньше проверок.",
  };
  for (const item of [swipe, ...evidence.examples]) {
    const n = item.pair[1],
      details = el("details"),
      title = el("summary", item.title);
    details.open = n === "1";
    title.prepend(el("span", item.pair));
    details.append(
      title,
      el("p", item.description),
      el("p", item.comparison),
      demoLink("Открыть пару " + n + " · " + item.test, n),
    );
    $("evidence").append(details);
  }
  for (const audit of evidence.guidanceAudit)
    $("audit").append(el("li", audit.run + " — " + audit.skill));
  for (const r of [...pairs.flat(), extra]) {
    const tr = el(
      "tr",
      null,
      r === extra ? "supplementary" : done(r) ? "" : "failed",
    );
    const label = demoLink(code(r), r === extra ? "4R" : code(r)[1]);
    label.prepend(marker(r.group));
    cell(tr, null, true).append(label);
    for (const val of [
      r === extra ? "Доп. прогон" : done(r) ? "Готово" : "Нет сборки",
      fraction(r),
      fraction(r, "A"),
      duration(r.seconds),
      money(r.go?.allowanceUSD, 6),
      done(r) ? format(r.metrics.jsGzip / 1024, 2) : "—",
      format(r.metrics.lcp, 1),
    ])
      cell(tr, val);
    const td = cell(tr);
    if (done(r) && r.demo) td.append(link("Демо", r.demo, true));
    if (r.source) td.append(link("Код", r.source, true));
    if (!td.children.length) td.textContent = "—";
    $("rows").append(tr);
  }
  const amounts = [0, 1].map((i) =>
    money(total(pairs.map((p) => p[i].go.allowanceUSD)), 6),
  );
  $("totals").textContent =
    "Суммарная цена основных попыток, включая B4, составила " +
    amounts[0] +
    " в A и " +
    amounts[1] +
    " в B. Списание с баланса по журналу — " +
    money(total(assigned.map((r) => r.go.balanceUSD)), 2) +
    ". Подписка оплачивается отдельно. Дополнительный B4-R учитывается только в своей строке. Прочерк у B4 означает отсутствие измерений.";
  let pendingDemos;
  function selectPair(value) {
    // WebKit can stall when several outstanding iframe navigations are discarded.
    // Keep labels current, but load only the final selection during fast switches.
    clearTimeout(pendingDemos);
    const queue = [];
    $("pairs").querySelector('input[value="' + value + '"]').checked = true;
    const [a, b] = value === "4R" ? [a4, extra] : pairs[Number(value) - 1];
    $("comparison").textContent = {
      1: "A1 прошёл все проверки. В B1 проверьте свайп на мобильном экране.",
      2: "У A2 видимая подпись корзины расходится с её доступным именем. B2 прошёл все три проверки axe-core.",
      3: "В обеих сборках проверьте контраст в диалоге товара. В A3 нарушения есть и при оформлении заказа.",
      4: "B4 остановился до сборки. Чтобы посмотреть дополнительную попытку, выберите 4-R.",
      5: "Сравните кнопки галереи на узком экране и контраст элементов корзины.",
      "4R": "Дополнительное сравнение вне основной серии. В B4-R не прошли A6, A8 и U3.",
    }[value];
    $("demos").replaceChildren();
    for (const r of [a, b]) {
      const demo = el("div", null, "demo"),
        head = el("div", null, "demohead");
      const name = el(
        "h3",
        code(r) +
          (r.group === "A" ? " без навыка" : " с навыком") +
          (done(r) ? " · " + fraction(r) : ""),
      );
      name.prepend(marker(r.group));
      head.append(name);
      demo.append(head);
      if (done(r) && r.demo) {
        head.append(link("Отдельно ↗", r.demo, true));
        const frame = el("iframe");
        frame.title = "Магазин " + code(r);
        frame.src = r.demo;
        const placeholder = el(
          "div",
          "Загружается магазин " + code(r) + "…",
          "pending-demo",
        );
        demo.append(placeholder);
        queue.push(() => placeholder.replaceWith(frame));
      } else {
        const empty = el("div", null, "empty");
        empty.append(
          el("h3", "B4 не завершён"),
          el(
            "p",
            "Нет сборки и результатов 33 проверок. Расход до остановки — " +
              money(r.go.allowanceUSD, 6) +
              " за " +
              duration(r.seconds) +
              ".",
          ),
          demoLink("Посмотреть дополнительный B4-R", "4R"),
        );
        demo.append(empty);
      }
      $("demos").append(demo);
    }
    pendingDemos = setTimeout(() => queue.forEach((attach) => attach()), 220);
  }
  for (const n of ["1", "2", "3", "4", "5", "4R"])
    radio($("pairs"), "pair", n, n === "4R" ? "4-R" : n, n === "2", selectPair);
  $("compare").tabIndex = -1;
  document.addEventListener("click", (event) => {
    const a = event.target.closest("[data-pair]");
    if (!a) return;
    event.preventDefault();
    selectPair(a.dataset.pair);
    if (location.hash !== "#compare") history.pushState(null, "", "#compare");
    $("compare").focus({ preventScroll: true });
    $("compare").scrollIntoView();
  });
  $("reset").onclick = () =>
    selectPair($("pairs").querySelector(":checked").value);
  selectPair("2");
}
try {
  const [data, evidence] = await Promise.all([load("data"), load("evidence")]);
  run(data, evidence);
  $("loading").hidden = true;
  $("report").hidden = false;
  if (location.hash)
    document.getElementById(location.hash.slice(1))?.scrollIntoView();
} catch (error) {
  $("loading").textContent = en
    ? "Measurements unavailable."
    : "Не удалось загрузить данные серии v3. ";
  $("loading").append(
    link(en ? " Raw data" : "Исходные данные", "./data.json"),
  );
  console.error(error);
}

if ($("check-list")) {
  const groups = [...$("check-list").querySelectorAll("details")];
  const button = $("expand-checks");
  const allOpen = () => groups.every((group) => group.open);
  const sync = () => {
    button.textContent = allOpen()
      ? "Свернуть все проверки"
      : "Раскрыть все проверки";
  };
  button.hidden = false;
  button.addEventListener("click", () => {
    const open = !allOpen();
    groups.forEach((group) => {
      group.open = open;
    });
    sync();
  });
  groups.forEach((group) => group.addEventListener("toggle", sync));
}
