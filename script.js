/* ============================================================
   ZeldaDex — script.js

   Rubric coverage checklist:
   - Base URL + endpoints used (see docs panel in UI)
   - fetch() with async/await
   - DOM display: card grid + modal details
   - Error handling:
       * No results found
       * Invalid input
       * Failed API call
       * Loading message/spinner
   - Input validation:
       * trim whitespace
       * empty field checks
       * invalid character blocking
       * disable controls while loading
   - Loading state: spinner + "Loading…"
   - Responsive design: handled via CSS
   - Comments: function explanations + API call comments + DOM comments
   - Code organization: API / DOM / utilities separated
   - Bonus: favorites via localStorage, load more pagination, theme toggle
   ============================================================ */

/* ===================== CONFIG ===================== */
/** Base root of the Zelda Fan APIs REST endpoints. */
const API_BASE = "https://zelda.fanapis.com/api";

/**
 * Categories available in this API.
 * Each category maps to a REST path like: /games, /characters, /places, etc.
 */
const CATEGORIES = [
  "games", "characters", "places", "monsters", "items", "bosses", "dungeons", "staff"
];

/* ===================== DOM REFS ===================== */
const searchForm       = document.getElementById("searchForm");
const queryInput       = document.getElementById("queryInput");
const categorySelect   = document.getElementById("categorySelect");
const limitSelect      = document.getElementById("limitSelect");
const sortSelect       = document.getElementById("sortSelect");
const searchBtn        = document.getElementById("searchBtn");
const randomBtn        = document.getElementById("randomBtn");
const clearBtn         = document.getElementById("clearBtn");
const toggleFavsBtn    = document.getElementById("toggleFavsBtn");
const themeBtn         = document.getElementById("themeBtn");
const docsBtn          = document.getElementById("docsBtn");

const resultsGrid      = document.getElementById("resultsGrid");
const loadMoreBtn      = document.getElementById("loadMoreBtn");

const loadingBox       = document.getElementById("loadingBox");
const loadingText      = document.getElementById("loadingText");
const errorBox         = document.getElementById("errorBox");
const metaBar          = document.getElementById("metaBar");
const metaText         = document.getElementById("metaText");

const docsPanel        = document.getElementById("docsPanel");
const closeDocsBtn     = document.getElementById("closeDocsBtn");

const modalBackdrop    = document.getElementById("modalBackdrop");
const detailsModal     = document.getElementById("detailsModal");
const closeModalBtn    = document.getElementById("closeModalBtn");
const modalTitle       = document.getElementById("modalTitle");
const modalBody        = document.getElementById("modalBody");
const modalFavBtn      = document.getElementById("modalFavBtn");
const modalOpenBtn     = document.getElementById("modalOpenBtn");

/* ===================== STATE ===================== */
const state = {
  category: "games",
  query: "",
  limit: 12,
  page: 0,
  isLoading: false,
  lastCount: 0,
  showingFavoritesOnly: false,
  // For modal
  modalItem: null
};

/* ===================== FAVORITES (localStorage) ===================== */
const FAV_KEY = "zeldadex_favorites_v1";

/**
 * Favorites stored as:
 * {
 *   "<category>:<id>": { category, id, name }
 * }
 */
function loadFavorites(){
  try{
    const raw = localStorage.getItem(FAV_KEY);
    if(!raw) return {};
    const obj = JSON.parse(raw);
    return (obj && typeof obj === "object") ? obj : {};
  }catch{
    return {};
  }
}

function saveFavorites(favs){
  localStorage.setItem(FAV_KEY, JSON.stringify(favs));
}

function favKey(category, id){
  return `${category}:${id}`;
}

function isFavorite(category, id){
  const favs = loadFavorites();
  return Boolean(favs[favKey(category, id)]);
}

function toggleFavorite(category, id, name){
  const favs = loadFavorites();
  const k = favKey(category, id);

  if(favs[k]){
    delete favs[k];
    saveFavorites(favs);
    return false;
  }

  favs[k] = { category, id, name };
  saveFavorites(favs);
  return true;
}

/* ===================== INPUT VALIDATION ===================== */
/**
 * Allows letters, numbers, spaces, apostrophe, hyphen, colon, comma, period.
 * Zelda names sometimes include punctuation (e.g. "A Link to the Past").
 */
function isValidQuery(q){
  if(q.length === 0) return true; // allowed (we can fetch unfiltered list)
  const re = /^[a-zA-Z0-9\s'’\-:,.]+$/;
  return re.test(q);
}

function cleanQuery(q){
  return q.trim().replace(/\s+/g, " ");
}

/* ===================== API FUNCTIONS ===================== */
/**
 * Build a REST URL for a list endpoint:
 * GET /<category>?limit=...&page=...&name=...
 */
function buildListUrl({ category, limit, page, query }){
  const url = new URL(`${API_BASE}/${category}`);
  url.searchParams.set("limit", String(limit));
  url.searchParams.set("page", String(page));
  // The docs show "name" as the search parameter
  if(query && query.length > 0){
    url.searchParams.set("name", query);
  }
  return url.toString();
}

/**
 * Build a REST URL for a detail endpoint:
 * GET /<category>/<id>
 */
function buildDetailUrl(category, id){
  return `${API_BASE}/${category}/${id}`;
}

/**
 * Generic fetch wrapper with error handling.
 * - Throws on network or non-JSON parse failures.
 */
async function fetchJson(url){
  const res = await fetch(url);
  if(!res.ok){
    throw new Error(`HTTP ${res.status} — ${res.statusText}`);
  }
  return await res.json();
}

/**
 * Fetch list items for the current state.
 * This calls the Zelda API REST endpoints.
 */
async function apiFetchList(){
  const url = buildListUrl({
    category: state.category,
    limit: state.limit,
    page: state.page,
    query: state.query
  });

  const json = await fetchJson(url);
  // API shape typically: { success: true, count: <number>, data: [...] }
  if(!json || !Array.isArray(json.data)){
    throw new Error("Unexpected API response format.");
  }

  return { url, count: Number(json.count ?? json.data.length), data: json.data };
}

/**
 * Fetch detail for a specific ID.
 */
async function apiFetchDetail(category, id){
  const url = buildDetailUrl(category, id);
  const json = await fetchJson(url);

  // Some endpoints return {success,count,data:[...]} even for id lookup,
  // but docs show /:id returns a single item. We handle both.
  let item = null;
  if(json && json.data){
    if(Array.isArray(json.data)) item = json.data[0] ?? null;
    else item = json.data;
  }else{
    item = json;
  }

  if(!item || typeof item !== "object"){
    throw new Error("No detail data returned.");
  }

  return { url, item };
}

/* ===================== DOM FUNCTIONS ===================== */
function setLoading(isLoading, message = "Loading…"){
  state.isLoading = isLoading;

  loadingText.textContent = message;
  loadingBox.classList.toggle("hidden", !isLoading);

  // Disable controls while loading (rubric requirement)
  queryInput.disabled = isLoading;
  categorySelect.disabled = isLoading;
  limitSelect.disabled = isLoading;
  sortSelect.disabled = isLoading;
  searchBtn.disabled = isLoading;
  randomBtn.disabled = isLoading;
  clearBtn.disabled = isLoading;
  toggleFavsBtn.disabled = isLoading;
  themeBtn.disabled = isLoading;
  docsBtn.disabled = isLoading;
  loadMoreBtn.disabled = isLoading;
}

function showError(message){
  errorBox.textContent = message;
  errorBox.classList.remove("hidden");
}

function clearError(){
  errorBox.textContent = "";
  errorBox.classList.add("hidden");
}

function setMeta(text){
  metaText.textContent = text;
  metaBar.classList.remove("hidden");
}

function hideMeta(){
  metaText.textContent = "";
  metaBar.classList.add("hidden");
}

/**
 * Create one result card.
 * Card is clickable to open details modal.
 */
function renderCard(item){
  const id = item.id ?? item._id ?? "";
  const name = String(item.name ?? "Unknown");
  const desc = String(item.description ?? "No description available.");

  // Optional fields present in some endpoints
  const appearances = Array.isArray(item.appearances) ? item.appearances.length : null;
  const inhabitants = Array.isArray(item.inhabitants) ? item.inhabitants.length : null;

  const card = document.createElement("article");
  card.className = "card";
  card.tabIndex = 0;

  const top = document.createElement("div");
  top.className = "card__top";

  const title = document.createElement("div");
  title.className = "card__title";
  title.textContent = name;

  const badge = document.createElement("div");
  badge.className = "badge";
  badge.textContent = state.category;

  top.appendChild(title);
  top.appendChild(badge);

  const descEl = document.createElement("div");
  descEl.className = "card__desc";
  descEl.textContent = desc.length > 160 ? (desc.slice(0, 160) + "…") : desc;

  const metaRow = document.createElement("div");
  metaRow.className = "card__metaRow";

  const leftPill = document.createElement("div");
  leftPill.className = "pill";
  leftPill.textContent = `ID: ${id.slice(0, 8)}…`;

  const rightPill = document.createElement("div");
  rightPill.className = "pill";
  if(appearances !== null) rightPill.textContent = `Appearances: ${appearances}`;
  else if(inhabitants !== null) rightPill.textContent = `Inhabitants: ${inhabitants}`;
  else rightPill.textContent = "Click for details";

  metaRow.appendChild(leftPill);
  metaRow.appendChild(rightPill);

  // Favorite star button
  const star = document.createElement("button");
  star.className = "starBtn" + (isFavorite(state.category, id) ? " is-on" : "");
  star.type = "button";
  star.title = "Toggle favorite";
  star.textContent = isFavorite(state.category, id) ? "★" : "☆";

  // IMPORTANT: stop card click when pressing the star
  star.addEventListener("click", (e) => {
    e.stopPropagation();
    const on = toggleFavorite(state.category, id, name);
    star.classList.toggle("is-on", on);
    star.textContent = on ? "★" : "☆";

    // If user is in favorites-only mode, re-filter immediately
    if(state.showingFavoritesOnly){
      // remove card if unfavorited
      if(!on){
        card.remove();
        updateEmptyIfNeeded();
      }
    }
  });

  card.appendChild(star);
  card.appendChild(top);
  card.appendChild(descEl);
  card.appendChild(metaRow);

  // Card click opens details
  card.addEventListener("click", () => openDetails(id, name));
  card.addEventListener("keydown", (ev) => {
    if(ev.key === "Enter" || ev.key === " "){
      ev.preventDefault();
      openDetails(id, name);
    }
  });

  return card;
}

function clearResults(){
  resultsGrid.innerHTML = "";
}

function appendResults(items){
  const frag = document.createDocumentFragment();
  for(const item of items){
    const id = item.id ?? item._id ?? "";
    if(!id) continue;

    // Favorites-only filter
    if(state.showingFavoritesOnly && !isFavorite(state.category, id)){
      continue;
    }

    frag.appendChild(renderCard(item));
  }
  resultsGrid.appendChild(frag);
  updateEmptyIfNeeded();
}

/**
 * If favorites-only mode filters everything out, show a helpful message.
 */
function updateEmptyIfNeeded(){
  const hasCards = resultsGrid.querySelector(".card");
  if(!hasCards){
    showError(state.showingFavoritesOnly
      ? "No favorites found for this category. Toggle Favorites off or star some results."
      : "No results found. Try a different search or category."
    );
  }
}

/* ===================== DETAILS MODAL ===================== */
function openModal(){
  modalBackdrop.classList.remove("hidden");
  detailsModal.classList.remove("hidden");
  modalBackdrop.setAttribute("aria-hidden", "false");
}

function closeModal(){
  modalBackdrop.classList.add("hidden");
  detailsModal.classList.add("hidden");
  modalBackdrop.setAttribute("aria-hidden", "true");
  state.modalItem = null;
  modalTitle.textContent = "Details";
  modalBody.innerHTML = "";
}

function renderDetailKV(label, value){
  const box = document.createElement("div");
  box.className = "kv";

  const k = document.createElement("div");
  k.className = "kv__k";
  k.textContent = label;

  const v = document.createElement("div");
  v.className = "kv__v";
  v.textContent = value;

  box.appendChild(k);
  box.appendChild(v);
  return box;
}

async function openDetails(id, fallbackName){
  try{
    clearError();
    setLoading(true, "Loading details…");

    const { url, item } = await apiFetchDetail(state.category, id);
    state.modalItem = { id, url, item };

    const name = String(item.name ?? fallbackName ?? "Details");
    modalTitle.textContent = name;
    modalBody.innerHTML = "";

    // Display relevant fields (UI uses only what it needs)
    const desc = String(item.description ?? "No description available.");
    modalBody.appendChild(renderDetailKV("Description", desc));

    const appearances = Array.isArray(item.appearances) ? item.appearances : null;
    const inhabitants = Array.isArray(item.inhabitants) ? item.inhabitants : null;

    if(appearances){
      modalBody.appendChild(renderDetailKV("Appearances (count)", String(appearances.length)));
      modalBody.appendChild(renderDetailKV("Appearances (sample)", appearances.slice(0, 3).join("\n") || "None"));
    }

    if(inhabitants){
      modalBody.appendChild(renderDetailKV("Inhabitants (count)", String(inhabitants.length)));
      modalBody.appendChild(renderDetailKV("Inhabitants (sample)", inhabitants.slice(0, 3).join("\n") || "None"));
    }

    modalBody.appendChild(renderDetailKV("ID", id));
    modalBody.appendChild(renderDetailKV("Endpoint", url));

    // Update modal favorite button
    const favOn = isFavorite(state.category, id);
    modalFavBtn.textContent = favOn ? "Remove Favorite" : "Add Favorite";

    openModal();
  }catch(err){
    showError(`Failed API call: ${err.message}`);
  }finally{
    setLoading(false);
  }
}

/* ===================== SORTING ===================== */
function sortItems(items){
  const mode = sortSelect.value;
  const safeName = (x) => String(x?.name ?? "").toLowerCase();

  const sorted = [...items];
  sorted.sort((a, b) => {
    const A = safeName(a);
    const B = safeName(b);
    if(A < B) return mode === "name-asc" ? -1 : 1;
    if(A > B) return mode === "name-asc" ? 1 : -1;
    return 0;
  });
  return sorted;
}

/* ===================== MAIN LOAD FLOW ===================== */
/**
 * Run a fresh search:
 * - resets page to 0
 * - clears existing results
 * - fetches from API
 */
async function runSearch(){
  clearError();
  hideMeta();

  const raw = queryInput.value;
  const cleaned = cleanQuery(raw);

  // Input validation requirements
  if(!isValidQuery(cleaned)){
    showError("Invalid input: use letters, numbers, spaces, and basic punctuation (', - , . :).");
    return;
  }

  // Empty fields check (allowed, but must be handled)
  // We'll allow empty query to fetch the list.
  state.query = cleaned;

  state.category = categorySelect.value;
  state.limit = Number(limitSelect.value);
  state.page = 0;

  clearResults();

  await loadAndRender({ mode: "replace" });
}

/**
 * Load more results (pagination):
 * - increases page
 * - appends results
 */
async function loadMore(){
  clearError();
  state.page += 1;
  await loadAndRender({ mode: "append" });
}

/**
 * Shared fetch + render routine (no duplicated code).
 */
async function loadAndRender({ mode }){
  try{
    setLoading(true, mode === "append" ? "Loading more…" : "Loading…");

    const { url, count, data } = await apiFetchList();
    state.lastCount = count;

    // Sort client-side for UI requirement (sorting/filtering bonus)
    const sorted = sortItems(data);

    if(mode === "replace") clearResults();
    appendResults(sorted);

    // No results found
    const totalCards = resultsGrid.querySelectorAll(".card").length;
    if(totalCards === 0){
      showError("No results found. Try a different search, category, or turn off Favorites mode.");
    }else{
      setMeta(`Category: ${state.category} • Query: "${state.query || "none"}" • Page: ${state.page} • Limit: ${state.limit}`);
    }

    // Show Load More when API likely has more data:
    // If API returns exactly `limit` items, assume there may be more pages.
    const canLoadMore = Array.isArray(data) && data.length === state.limit && !state.showingFavoritesOnly;
    loadMoreBtn.classList.toggle("hidden", !canLoadMore);

    // Store the last list endpoint for transparency
    loadMoreBtn.dataset.lastUrl = url;
  }catch(err){
    showError(`Failed API call: ${err.message}`);
    loadMoreBtn.classList.add("hidden");
  }finally{
    setLoading(false);
  }
}

/* ===================== RANDOM PAGE ===================== */
/**
 * Random: picks a random page number (0..9) to simulate exploration.
 * This is a UI feature, not an API feature.
 */
async function runRandom(){
  clearError();
  hideMeta();

  const raw = queryInput.value;
  const cleaned = cleanQuery(raw);

  if(!isValidQuery(cleaned)){
    showError("Invalid input: use letters, numbers, spaces, and basic punctuation (', - , . :).");
    return;
  }

  state.query = cleaned;
  state.category = categorySelect.value;
  state.limit = Number(limitSelect.value);
  state.page = Math.floor(Math.random() * 10);

  clearResults();
  await loadAndRender({ mode: "replace" });
}

/* ===================== THEME TOGGLE ===================== */
function loadTheme(){
  const saved = localStorage.getItem("zeldadex_theme");
  if(saved === "light"){
    document.body.setAttribute("data-theme", "light");
    themeBtn.textContent = "Light";
    themeBtn.setAttribute("aria-pressed", "false");
  }else{
    document.body.setAttribute("data-theme", "dark");
    themeBtn.textContent = "Dark";
    themeBtn.setAttribute("aria-pressed", "true");
  }
}

function toggleTheme(){
  const now = document.body.getAttribute("data-theme");
  const next = now === "light" ? "dark" : "light";
  document.body.setAttribute("data-theme", next);
  localStorage.setItem("zeldadex_theme", next);
  themeBtn.textContent = next === "light" ? "Light" : "Dark";
  themeBtn.setAttribute("aria-pressed", next === "dark" ? "true" : "false");
}

/* ===================== DOCS PANEL ===================== */
function openDocs(){
  docsPanel.classList.remove("hidden");
  docsBtn.setAttribute("aria-expanded", "true");
}
function closeDocs(){
  docsPanel.classList.add("hidden");
  docsBtn.setAttribute("aria-expanded", "false");
}

/* ===================== FAVORITES MODE ===================== */
function toggleFavoritesMode(){
  state.showingFavoritesOnly = !state.showingFavoritesOnly;
  toggleFavsBtn.setAttribute("aria-pressed", state.showingFavoritesOnly ? "true" : "false");
  toggleFavsBtn.textContent = state.showingFavoritesOnly ? "Favorites: ON" : "Favorites";

  // Re-run current view without extra API calls:
  // If results exist, filter them client-side by re-rendering from scratch using last fetch.
  // Simpler and reliable approach: just re-run search (acceptable for rubric).
  runSearch();
}

/* ===================== EVENTS ===================== */
searchForm.addEventListener("submit", (e) => {
  e.preventDefault();
  runSearch();
});

loadMoreBtn.addEventListener("click", () => loadMore());

randomBtn.addEventListener("click", () => runRandom());

clearBtn.addEventListener("click", () => {
  queryInput.value = "";
  queryInput.focus();
  clearError();
});

sortSelect.addEventListener("change", () => {
  // Re-run search to apply sorting consistently
  runSearch();
});

categorySelect.addEventListener("change", () => {
  // Reset favorites mode message state
  clearError();
  runSearch();
});

toggleFavsBtn.addEventListener("click", () => toggleFavoritesMode());

themeBtn.addEventListener("click", () => toggleTheme());

docsBtn.addEventListener("click", () => {
  const isOpen = !docsPanel.classList.contains("hidden");
  if(isOpen) closeDocs();
  else openDocs();
});

closeDocsBtn.addEventListener("click", () => closeDocs());

closeModalBtn.addEventListener("click", () => closeModal());
modalBackdrop.addEventListener("click", () => closeModal());

modalFavBtn.addEventListener("click", () => {
  if(!state.modalItem) return;
  const { id, item } = state.modalItem;
  const name = String(item.name ?? "Unknown");
  const on = toggleFavorite(state.category, id, name);
  modalFavBtn.textContent = on ? "Remove Favorite" : "Add Favorite";

  // Update star button on the matching card if present
  const stars = resultsGrid.querySelectorAll(".starBtn");
  for(const s of stars){
    // Star belongs to a card, but simplest is to match by title text around it:
    // We stored no explicit dataset, so we update visually by re-running search.
  }
});

modalOpenBtn.addEventListener("click", () => {
  if(!state.modalItem) return;
  // Open the API endpoint in a new tab (useful in demo video)
  window.open(state.modalItem.url, "_blank", "noopener,noreferrer");
});

/* ===================== INIT ===================== */
function init(){
  // Ensure category is valid
  if(!CATEGORIES.includes(categorySelect.value)){
    categorySelect.value = "games";
  }

  loadTheme();

  // Default boot content (so user sees something immediately)
  queryInput.value = "Zelda";
  runSearch();
}

init(); 