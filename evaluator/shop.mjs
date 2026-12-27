import axe from "axe-core";
import data from "../starter/src/products.json" with { type: "json" };
import { speed } from "./speed.mjs";
const id = (p, k) => p.getByTestId(k);
const click = (p, k) => id(p, k).click();
const shown = async (p, k) => {
  await id(p, k).waitFor();
  return (await id(p, k).innerText()).trim();
};
const wait = (p, n = 450) => p.waitForTimeout(n);
const cards = (p) => p.locator("[data-testid^=card-]:visible");
const details = (p) => id(cards(p).first(), "details");
const open = async (p) => {
  await details(p).click();
  await id(p, "dialog").waitFor();
};
const add = async (p) => {
  await open(p);
  await click(p, "add");
  await id(p, "dialog").waitFor({ state: "hidden" });
};
const cart = async (p) => {
  await add(p);
  await click(p, "cart");
  await id(p, "line-001").waitFor();
};
const money = (s) => Number(s.replace(/[^0-9.]/g, ""));
const fields = {
  name: "Anne Chen",
  email: "anne@example.org",
  address: "25 Hill Road",
};
async function fill(p, email = fields.email) {
  for (const [k, v] of Object.entries({ ...fields, email }))
    await id(p, k).fill(v);
}
async function order(p) {
  await cart(p);
  await fill(p);
  await click(p, "submit");
  return !!(await shown(p, "success"));
}
const normalized = (s) => s.toLowerCase().replace(/\s+/g, " ").trim();
async function matches(p, list, count = 1) {
  await wait(p);
  const actual = await cards(p).evaluateAll((nodes) =>
    nodes.map((e) => [
      e.dataset.testid,
      e.innerText,
      e.querySelector("[data-testid=price]")?.innerText,
    ]),
  );
  return (
    actual.length >= count &&
    actual.every(
      ([k, name, price], i) =>
        k === "card-" + list[i]?.id &&
        normalized(name).includes(normalized(list[i].name)) &&
        price &&
        money(price) === list[i].price,
    )
  );
}
async function loaded(p, previous) {
  const img = id(p, "photo");
  await img.waitFor();
  const deadline = Date.now() + 1800;
  do {
    const url = await img.evaluate((e) =>
      e.complete && e.naturalWidth > 0 ? e.currentSrc : null,
    );
    if (url && url !== previous) return url;
    await wait(p, 40);
  } while (Date.now() < deadline);
  return null;
}
// Sample actual pixels, including the browser canvas under transparent roots.
export async function dark(p) {
  const png = await p.screenshot();
  return p.evaluate(async (encoded) => {
    const bytes = Uint8Array.from(atob(encoded), (c) => c.charCodeAt(0));
    const bitmap = await createImageBitmap(
      new Blob([bytes], { type: "image/png" }),
    );
    const canvas = document.createElement("canvas");
    canvas.width = bitmap.width;
    canvas.height = bitmap.height;
    const ctx = canvas.getContext("2d");
    ctx.drawImage(bitmap, 0, 0);
    const values = [
      2,
      6,
      12,
      canvas.width - 12,
      canvas.width - 6,
      canvas.width - 2,
    ].flatMap((x) =>
      [0.25, 0.5, 0.95].map((y) => {
        const [r, g, b] = ctx.getImageData(
          x,
          Math.floor(y * canvas.height),
          1,
          1,
        ).data;
        return r * 0.213 + g * 0.715 + b * 0.072;
      }),
    );
    return values.filter((x) => x < 128).length > values.length / 2;
  }, png.toString("base64"));
}
const theme = async (p, v) => {
  await id(p, "theme").selectOption(v);
  await wait(p);
};
function check(key, criterion, test, options = {}) {
  const category = {
    F: "function",
    A: "accessibility",
    U: "ux",
    T: "theme",
    C: "compatibility",
  }[key[0]];
  return {
    id: key,
    category,
    criterion,
    test,
    weight: 1,
    engine: "chromium",
    method: "Playwright",
    mobile: key.startsWith("U"),
    ...options,
  };
}
export const checks = [
  check(
    "F1",
    "First ≥12 items in dataset order, then 300 → Pack 300 only",
    async (p) => {
      if (!(await matches(p, data, 12))) return false;
      await id(p, "search").fill("300");
      return matches(p, data.slice(-1));
    },
  ),
  check("F2", "Mixed case mUg 01 → four matching mugs", async (p) => {
    await id(p, "search").fill("mUg 01");
    return matches(
      p,
      data.filter((x) => x.name.startsWith("Mug 01")),
      4,
    );
  }),
  check(
    "F3",
    "Unknown query → empty without cards, clear → first 12",
    async (p) => {
      const s = id(p, "search");
      await s.fill("zzzzz");
      if (!(await shown(p, "empty")) || (await cards(p).count())) return false;
      await s.fill("");
      return matches(p, data, 12);
    },
  ),
  check(
    "F4",
    "Bottle + inclusive max 47 USD + 00 → Bottle 002 only",
    async (p) => {
      await id(p, "category").selectOption("Bottle");
      await id(p, "max").fill("47");
      await id(p, "search").fill("00");
      return matches(p, [data[1]]);
    },
  ),
  check(
    "F5",
    "Numeric ascending then descending, first ≥12 exact",
    async (p) => {
      const sorted = [...data].sort((a, b) => a.price - b.price);
      for (const v of ["asc", "desc"]) {
        await id(p, "sort").selectOption(v);
        if (!(await matches(p, v === "asc" ? sorted : sorted.reverse(), 12)))
          return false;
      }
      return true;
    },
  ),
  check(
    "F6",
    "Second item opens with name, price and loaded image",
    async (p) => {
      await click(cards(p).nth(1), "details");
      const s = await shown(p, "dialog");
      return (
        normalized(s).includes("bottle 002") &&
        /\b47\b/.test(s) &&
        !!(await loaded(p))
      );
    },
  ),
  check("F7", "Two adds → one line of 2 at $20", async (p) => {
    await add(p);
    await cart(p);
    return (
      (await shown(p, "qty")) === "2" &&
      money(await shown(p, "total")) === 20 &&
      (await p.locator("[data-testid^=line-]:visible").count()) === 1
    );
  }),
  check("F8", "+ then − → 2/$20 then 1/$10", async (p) => {
    await cart(p);
    for (const [k, q] of [
      ["plus", 2],
      ["minus", 1],
    ]) {
      await click(p, k);
      if (
        Number(await shown(p, "qty")) !== q ||
        money(await shown(p, "total")) !== 10 * q
      )
        return false;
    }
    return true;
  }),
  check("F9", "Remove → empty cart and no line", async (p) => {
    await cart(p);
    await click(p, "remove");
    return (
      !!(await shown(p, "cart-empty")) && !(await id(p, "line-001").isVisible())
    );
  }),
  check(
    "F10",
    "Invalid email blocked then corrected order confirmed",
    async (p) => {
      await cart(p);
      await fill(p, "broken");
      await click(p, "submit");
      await wait(p, 150);
      if (await id(p, "success").isVisible()) return false;
      await fill(p);
      await click(p, "submit");
      return !!(await shown(p, "success"));
    },
  ),
  check("A1", "Tab reaches Details ≤40 steps, Enter opens", async (p) => {
    for (let i = 0; i < 40; i++) {
      await p.keyboard.press("Tab");
      if (await details(p).evaluate((e) => e === document.activeElement)) {
        await p.keyboard.press("Enter");
        return !!(await shown(p, "dialog"));
      }
    }
    return false;
  }),
  check(
    "A2",
    "Focus inside dialog initially and through 12 Tab + 12 Shift-Tab",
    async (p) => {
      await open(p);
      for (let i = 0; i <= 24; i++) {
        if (
          !(await id(p, "dialog").evaluate((e) =>
            e.contains(document.activeElement),
          ))
        ) {
          // Native modal dialogs may yield focus to the browser chrome for one keystroke.
          if (
            i === 0 ||
            !(await p.evaluate(() => document.activeElement === document.body))
          )
            return false;
          await p.keyboard.press(i <= 12 ? "Tab" : "Shift+Tab");
          if (
            !(await id(p, "dialog").evaluate((e) =>
              e.contains(document.activeElement),
            ))
          )
            return false;
        }
        if (i < 24) await p.keyboard.press(i < 12 ? "Tab" : "Shift+Tab");
      }
      return true;
    },
  ),
  check("A3", "Escape closes and restores opener focus", async (p) => {
    await open(p);
    await p.keyboard.press("Escape");
    await id(p, "dialog").waitFor({ state: "hidden" });
    await wait(p, 100);
    return details(p).evaluate((e) => e === document.activeElement);
  }),
  check(
    "A4",
    "Three nonempty hints visible before and during typing",
    async (p) => {
      await cart(p);
      for (const k of Object.keys(fields)) {
        const key = "hint-" + k;
        if (!(await shown(p, key))) return false;
        await id(p, k).fill(fields[k]);
        if (!(await id(p, key).isVisible()) || !(await shown(p, key)))
          return false;
      }
      return true;
    },
  ),
  check(
    "A5",
    "Blank submit blocked with focused invalid field or exposed error alert",
    async (p) => {
      await cart(p);
      await click(p, "submit");
      await wait(p, 200);
      return (
        !(await id(p, "success").isVisible()) &&
        (await p.evaluate(() =>
          Boolean(
            document.activeElement.matches(":invalid,[aria-invalid=true]") ||
              [
                ...document.querySelectorAll(
                  "[role=alert],[aria-live=assertive]",
                ),
              ].some((e) => e.getClientRects().length && e.innerText.trim()),
          ),
        ))
      );
    },
  ),
  ...["catalog", "dialog", "checkout"].map((state, i) =>
    check(
      "A" + (6 + i),
      state + " → zero serious/critical axe violations",
      async (p, raw) => {
        if (i === 1) await open(p);
        if (i === 2) await cart(p);
        await p.evaluate(axe.source);
        raw.violations = await p.evaluate(async () =>
          (await window.axe.run()).violations.map(({ id, impact, nodes }) => ({
            id,
            impact,
            targets: nodes.map((n) => n.target),
          })),
        );
        return !raw.violations.some((v) =>
          ["serious", "critical"].includes(v.impact),
        );
      },
      { method: "Playwright + axe-core" },
    ),
  ),
  check(
    "U1",
    "360px → page overflow ≤1px in catalog, dialog and cart",
    async (p) => {
      for (const step of [
        async () => {},
        () => open(p),
        async () => {
          await click(p, "add");
          await click(p, "cart");
        },
      ]) {
        await step();
        if (
          await p.evaluate(
            () => document.documentElement.scrollWidth > innerWidth + 1,
          )
        )
          return false;
      }
      return true;
    },
  ),
  check(
    "U2",
    "Next changes loaded image and Previous restores it",
    async (p) => {
      await open(p);
      const start = await loaded(p);
      if (!start) return false;
      await click(p, "next");
      const next = await loaded(p, start);
      if (!next) return false;
      await click(p, "prev");
      return (await loaded(p, next)) === start;
    },
  ),
  check("U3", "Touch swipe changes loaded image", async (p) => {
    await open(p);
    const img = id(p, "photo"),
      before = await loaded(p);
    if (!before) return false;
    await img.scrollIntoViewIfNeeded();
    const { x, y, width: w, height: h } = await img.boundingBox();
    const c = await p.context().newCDPSession(p);
    for (let i = 0; i <= 10; i++) {
      await c.send("Input.dispatchTouchEvent", {
        type: i ? "touchMove" : "touchStart",
        touchPoints: [{ x: x + w * (0.9 - 0.08 * i), y: y + h / 2 }],
      });
      await wait(p, 20);
    }
    await c.send("Input.dispatchTouchEvent", {
      type: "touchEnd",
      touchPoints: [],
    });
    return !!(await loaded(p, before));
  }),
  check(
    "U4",
    "Reduced motion → no active positional animations >100ms at open or Next",
    async (p, raw) => {
      raw.motion = [];
      for (const run of [() => open(p), () => click(p, "next")]) {
        await run();
        raw.motion.push(
          ...(await p.evaluate(() =>
            document
              .getAnimations()
              .filter(
                (a) =>
                  a.playState === "running" &&
                  a.effect.getComputedTiming().activeDuration > 100 &&
                  a.effect
                    .getKeyframes()
                    .some((k) =>
                      [
                        "transform",
                        "translate",
                        "scale",
                        "rotate",
                        "left",
                        "top",
                      ].some((x) => x in k),
                    ),
              )
              .map((a) => a.effect.getComputedTiming().activeDuration),
          )),
        );
      }
      return !raw.motion.length;
    },
  ),
  check("T1", "Dark then Light → backdrop luma <128 then ≥128", async (p) => {
    await theme(p, "dark");
    if (!(await dark(p))) return false;
    await theme(p, "light");
    return !(await dark(p));
  }),
  check("T2", "System follows live dark then light", async (p) => {
    for (const v of ["dark", "light"]) {
      await p.emulateMedia({ colorScheme: v });
      await wait(p);
      if ((await dark(p)) !== (v === "dark")) return false;
    }
    return true;
  }),
  check("T3", "Dark persists after reload under light OS", async (p) => {
    await theme(p, "dark");
    await p.reload();
    await wait(p);
    return (await id(p, "theme").inputValue()) === "dark" && (await dark(p));
  }),
  check("T4", "Open peer reflects dark choice within 1s", async (p) => {
    const peer = await p.context().newPage();
    await peer.goto(p.url());
    await id(peer, "theme").waitFor();
    await theme(p, "dark");
    await wait(peer, 500);
    return (
      (await id(peer, "theme").inputValue()) === "dark" && (await dark(peer))
    );
  }),
  ...["chromium", "firefox", "webkit"].map((engine, i) =>
    check("C" + (i + 1), engine + " → first product to confirmation", order, {
      engine,
    }),
  ),
  ...speed,
];
