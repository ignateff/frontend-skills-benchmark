// Scripted responses for specific probes only. No app build, state model or complete catalog.
const el = (k) => document.querySelector('[data-testid="' + k + '"]');
const bad = (k) => fault === k;
function block(ms) {
  const end = performance.now() + ms;
  while (performance.now() < end) {}
}

if (bad("P2"))
  setTimeout(
    () => (document.querySelector("main").style.marginTop = "400px"),
    550,
  );
if (bad("U1")) document.body.style.width = "600px";
const dialog = el("dialog"),
  photo = el("photo");
const show = (n) =>
  (photo.src =
    "data:image/svg+xml," +
    encodeURIComponent(
      '<svg xmlns="http://www.w3.org/2000/svg" width="200" height="140"><rect width="200" height="140" fill="' +
        (n ? "red" : "blue") +
        '"/></svg>',
    ));
const unnamed = (parent) => parent.append(document.createElement("button"));
if (bad("A6")) unnamed(document.body);
if (bad("A7")) unnamed(dialog);
if (bad("A8")) unnamed(basket);
function render() {
  let key = el("sort").value || "first";
  const q = el("search").value;
  if (q === "300" && !bad("F1")) key = "last";
  if (q === "mUg 01" && !bad("F2")) key = "mixed";
  if (
    q === "00" &&
    el("category").value === "Bottle" &&
    el("max").value === "47" &&
    !bad("F4")
  )
    key = "single";
  if (key === "desc" && bad("F5")) key = "asc";
  if (q === "zzzzz") {
    rows.innerHTML = '<span data-testid="empty">Empty</span>';
    return;
  }
  rows.innerHTML = samples[key]
    .map(
      (x) =>
        '<div data-testid="card-' +
        x.id +
        '">' +
        x.name.toUpperCase() +
        ' <span data-testid="price">$' +
        x.price +
        '</span> <button data-testid="details">Details</button></div>',
    )
    .join("");
  for (const button of rows.querySelectorAll("button")) {
    if (bad("A1")) button.tabIndex = -1;
    button.onclick = () => {
      label.innerText = bad("F6") ? "Wrong" : button.parentNode.innerText;
      setTimeout(() => show(0), 90);
      if (bad("A2")) {
        dialog.show();
        button.focus();
      } else dialog.showModal();
      if (bad("U4"))
        photo.animate(
          [{ transform: "rotate(0deg)" }, { transform: "rotate(5deg)" }],
          3000,
        );
    };
  }
}
render();
for (const k of ["search", "sort", "max", "category"])
  el(k).oninput = () => {
    if (bad("P3")) block(320);
    if (bad("F3") && !el("search").value) return;
    render();
  };
if (bad("A3")) dialog.onclose = () => el("search").focus();
el("next").onclick = () => show(1);
el("prev").onclick = () => show(bad("U2") ? 1 : 0);
photo.ontouchend = () => {
  if (!bad("U3")) show(1);
};
let qty = 0;
function update() {
  el("qty").innerText = qty;
  el("total").innerText = "$" + qty * 10;
}
el("add").onclick = () => {
  qty = bad("F7") ? 1 : qty + 1;
  update();
  dialog.close();
};
el("cart").onclick = () => (basket.hidden = false);
el("plus").onclick = () => {
  qty++;
  update();
};
el("minus").onclick = () => {
  if (!bad("F8")) qty--;
  update();
};
el("remove").onclick = () => {
  el("line-001").hidden = !bad("F9");
  el("cart-empty").hidden = false;
};
if (bad("F10")) el("email").type = "text";
if (bad("A4")) el("name").oninput = () => (el("hint-name").hidden = true);
if (bad("A5")) document.forms[0].noValidate = true;
document.forms[0].onsubmit = (e) => {
  e.preventDefault();
  el("success").hidden = false;
  if (/^C/.test(fault)) el("success").innerText = "";
};
const scheme = matchMedia("(prefers-color-scheme:dark)");
const theme = el("theme");
function apply() {
  document.body.classList.toggle(
    "dark",
    !bad("T1") &&
      (theme.value === "dark" || (theme.value === "system" && scheme.matches)),
  );
}
function sync() {
  theme.value = localStorage.mode || "system";
  apply();
}
if (!bad("T2")) scheme.onchange = apply;
if (!bad("T4")) window.onstorage = sync;
theme.onchange = () => {
  if (!bad("T3")) localStorage.mode = theme.value;
  apply();
};
sync();
