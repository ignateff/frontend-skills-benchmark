// Source of the committed catalogue. No network or random state.
import { writeFileSync } from "node:fs";
const colors = [
  "#da785e",
  "#466c65",
  "#335b9b",
  "#bd943f",
  "#765796",
  "#945461",
];
const shapes = [
  '<path d="M52 35h96v96q0 20-20 20H72q-20 0-20-20z"/><path d="M147 60q66 24 0 55" stroke="currentColor" stroke-width="12" fill="none"/>',
  '<path d="M80 25h40v20l16 25v91H64V70l16-25z"/><path d="M79 16h42v15H79z" fill="#28292a"/>',
  '<rect x="44" y="39" width="112" height="119" rx="25"/><path d="M75 45q20-52 50 0M63 94h74v39H63z" stroke="#202020" fill="none" stroke-width="6"/>',
];
const products = Array.from({ length: 300 }, (_, i) => {
  const category = ["Mug", "Bottle", "Pack"][i % 3];
  const id = String(i + 1).padStart(3, "0");
  const images = [0, 1, 2].map((view) => {
    const src = "images/" + id + "-" + view + ".svg";
    const color = colors[Math.floor(i / 3) % 6];
    const svg =
      '<svg xmlns="http://www.w3.org/2000/svg" width="400" height="360" viewBox="0 0 200 180"><rect width="200" height="180" fill="' +
      ["#f7f3eb", "#e0ebe8", "#e8e8f6"][view] +
      '"/><g transform="rotate(' +
      [0, -15, 15][view] +
      ' 100 90)" color="' +
      color +
      '" fill="currentColor">' +
      shapes[i % 3] +
      '<text x="100" y="119" text-anchor="middle" font-size="14" font-family="sans-serif" fill="white">' +
      id +
      "</text></g></svg>";
    writeFileSync("starter/public/" + src, svg);
    return src;
  });
  return {
    id,
    name: category + " " + id,
    category,
    price: 10 + ((i * 37) % 301),
    images,
  };
});
writeFileSync(
  "starter/src/products.json",
  JSON.stringify(products, null, 2) + "\n",
);
