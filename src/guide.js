import "./guide.css";
import { loadGuideData, filterGuideSymbols, guideDisplayText } from "./guide-data.js";

const $ = id => document.getElementById(id);
const labels = { core: "utama", supplemental: "tambahan" };
const standardNotes = {
  core: "Simbol perawatan utama berdasarkan standar internasional (ISO 3758:2023).",
  supplemental: "Variasi simbol pada sebagian label Amerika Utara (ASTM). Ikuti petunjuk pada label Anda karena aturan atau batas suhu dapat berbeda."
};
const state = { standard: "core", category: "all", query: "" };
let data;
let controller;

function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function countsForStandard() {
  const counts = new Map([...data.categories.keys()].map(key => [key, 0]));
  for (const symbol of data.symbols) {
    if (symbol.status === state.standard) counts.set(symbol.category, (counts.get(symbol.category) || 0) + 1);
  }
  return counts;
}

function buildCategories() {
  const buttons = [];
  const options = [["all", "Semua"], ...data.categories.entries()];
  for (const [category, title] of options) {
    const button = element("button", "guide-category", category === "professional" ? "Profesional" : title);
    button.type = "button";
    button.dataset.category = category;
    if (category === "professional") button.setAttribute("aria-label", title);
    button.setAttribute("aria-pressed", String(category === state.category));
    button.addEventListener("click", () => {
      state.category = category;
      updateControls();
      render();
    });
    buttons.push(button);
  }
  $("guideCategories").replaceChildren(...buttons);
}

function updateControls() {
  const counts = countsForStandard();
  if (state.category !== "all" && !counts.get(state.category)) state.category = "all";
  for (const button of $("guideStandards").querySelectorAll("button[data-standard]")) {
    button.setAttribute("aria-pressed", String(button.dataset.standard === state.standard));
  }
  for (const button of $("guideCategories").querySelectorAll("button[data-category]")) {
    const cat = button.dataset.category;
    button.disabled = cat !== "all" && !counts.get(cat);
    button.setAttribute("aria-pressed", String(cat === state.category));
  }
  const note = $("guideStandardNote");
  note.textContent = standardNotes[state.standard];
  note.classList.toggle("supplemental", state.standard === "supplemental");
  $("guideClear").hidden = !state.query;
}

function symbolCard(symbol) {
  const card = element("article", "guide-card");
  card.dataset.symbolId = symbol.id;
  card.dataset.standard = symbol.status;
  const symbolBox = element("div", "guide-card-symbol");
  const image = element("img");
  image.alt = "Simbol " + guideDisplayText(symbol.title);
  image.loading = "lazy";
  image.decoding = "async";
  image.addEventListener("error", () => {
    symbolBox.replaceChildren(element("small", "guide-symbol-unavailable", "Gambar tidak tersedia"));
  }, { once: true });
  image.src = "/catalog/" + symbol.svgPath;
  symbolBox.append(image);

  const body = element("div", "guide-card-body");
  body.append(element("h4", "guide-card-title", guideDisplayText(symbol.title)));
  body.append(element("p", "guide-card-meaning", guideDisplayText(symbol.meaning)));
  const meta = element("div", "guide-card-meta");
  if (symbol.prohibited === true) meta.append(element("span", "guide-tag prohibited", "Larangan"));
  if (typeof symbol.temperatureC === "number" && typeof symbol.temperatureType === "string" && symbol.temperatureType) {
    const kind = guideDisplayText(symbol.temperatureType);
    const description = kind.charAt(0).toUpperCase() + kind.slice(1) + ": " + symbol.temperatureC + "°C";
    meta.append(element("span", "guide-tag temperature", description));
  }
  if (meta.childElementCount) body.append(meta);
  if (typeof symbol.note === "string" && symbol.note.trim()) body.append(element("p", "guide-card-note", guideDisplayText(symbol.note)));
  card.append(symbolBox, body);
  return card;
}

function render() {
  const matches = filterGuideSymbols(data.symbols, data.categories, state);
  const standardCount = data.symbols.filter(symbol => symbol.status === state.standard).length;
  $("guideCount").textContent = matches.length + " dari " + standardCount + " simbol " + labels[state.standard];
  $("guideEmpty").hidden = matches.length !== 0;
  const grouped = new Map([...data.categories.keys()].map(key => [key, []]));
  for (const symbol of matches) grouped.get(symbol.category).push(symbol);
  const sections = [];
  for (const [category, items] of grouped) {
    if (!items.length) continue;
    const section = element("section", "guide-group");
    const header = element("div", "guide-group-heading");
    const title = element("h3", "", data.categories.get(category));
    title.id = "guide-group-" + category;
    section.setAttribute("aria-labelledby", title.id);
    header.append(title, element("small", "", items.length + " simbol"));
    const list = element("div", "guide-card-list");
    for (const symbol of items) list.append(symbolCard(symbol));
    section.append(header, list);
    sections.push(section);
  }
  $("guideResults").replaceChildren(...sections);
}

function resetFilters() {
  state.category = "all";
  state.query = "";
  $("guideSearch").value = "";
  updateControls();
  render();
}

async function initialize(retrying = false) {
  controller?.abort();
  controller = new AbortController();
  const signal = controller.signal;
  $("guideLoading").hidden = false;
  $("guideError").hidden = true;
  $("guideContent").hidden = true;
  try {
    const catalog = await loadGuideData({ signal });
    if (signal.aborted) return;
    data = catalog;
    $("isoCount").textContent = String(data.symbols.filter(symbol => symbol.status === "core").length);
    $("astmCount").textContent = String(data.symbols.filter(symbol => symbol.status === "supplemental").length);
    buildCategories();
    updateControls();
    render();
    $("guideContent").hidden = false;
    $("guideLoading").hidden = true;
    if (retrying) $("guideSearch").focus();
  } catch {
    if (signal.aborted) return;
    $("guideLoading").hidden = true;
    $("guideError").hidden = false;
    $("guideErrorTitle").focus();
  }
}

for (const button of $("guideStandards").querySelectorAll("button[data-standard]")) {
  button.addEventListener("click", () => {
    if (!data) return;
    state.standard = button.dataset.standard;
    updateControls();
    render();
  });
}
$("guideSearch").addEventListener("input", event => {
  if (!data) return;
  state.query = event.target.value;
  updateControls();
  render();
});
$("guideClear").addEventListener("click", () => {
  state.query = "";
  $("guideSearch").value = "";
  updateControls();
  render();
  $("guideSearch").focus();
});
$("guideReset").addEventListener("click", () => {
  resetFilters();
  $("guideSearch").focus();
});
$("guideRetry").addEventListener("click", () => initialize(true));
initialize();
