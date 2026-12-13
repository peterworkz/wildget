/* WildGet prototype: snap an animal, the AI names it, it goes in your library.
   Screens use the same letters as the user journey map (A to J). */
const D = window.WILDGET_DATA, S = D.species;
const $ = (q, el = document) => el.querySelector(q);
const app = $("#app"), fileInput = $("#file");
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const pad = n => "#" + String(n).padStart(3, "0");

/* ---------- Saved game (stays on this device) ---------- */
const KEY = "wildget-v1";
let game = { xp: 0, library: [] };
try { game = JSON.parse(localStorage.getItem(KEY)) || game; } catch {}
function save() {
  try { localStorage.setItem(KEY, JSON.stringify(game)); }
  catch { alert("Your browser storage is full or blocked, so this catch may be lost when you close the page."); }
}
const owned = sci => game.library.find(e => e.sci === sci);

/* ---------- AI: CLIP vision model, runs in the browser ---------- */
const bytes = Uint8Array.from(atob(D.embeddings), c => c.charCodeAt(0));
const textVectors = new Float32Array(bytes.buffer), DIM = 512, ROWS = textVectors.length / DIM;
let aiProgress = 0, ai;
function loadAI() {
  return ai ??= (async () => {
    const T = await import("https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.8.1");
    const progress_callback = p => {
      if (p.status === "progress" && p.file.endsWith(".onnx")) { aiProgress = Math.round(p.progress); showProgress(); }
    };
    const [processor, model] = await Promise.all([
      T.AutoProcessor.from_pretrained(D.model),
      T.CLIPVisionModelWithProjection.from_pretrained(D.model, { dtype: "q8", progress_callback })
    ]);
    aiProgress = 100; showProgress();
    return { T, processor, model };
  })().catch(e => { ai = null; throw e; });
}
function showProgress() {
  const el = $("#ai"); if (!el) return;
  el.textContent = aiProgress >= 100 ? "Animal AI is ready" : `Getting the animal AI ready: ${aiProgress}%`;
}
async function identify(canvas) {
  const { T, processor, model } = await loadAI();
  const { image_embeds } = await model(await processor(await T.RawImage.fromURL(canvas.toDataURL("image/jpeg", .92))));
  const v = image_embeds.data, n = Math.hypot(...v), scores = [];
  for (let r = 0; r < ROWS; r++) { let s = 0; for (let i = 0; i < DIM; i++) s += v[i] * textVectors[r * DIM + i]; scores.push(100 * s / n); }
  const max = Math.max(...scores), e = scores.map(s => Math.exp(s - max)), all = e.reduce((a, b) => a + b);
  const animal = e.slice(0, S.length).reduce((a, b) => a + b);
  const top = S.map((s, i) => ({ s, p: e[i] / animal })).sort((a, b) => b.p - a.p).slice(0, 3);
  return { isAnimal: animal / all >= .5, sure: top[0].p >= .75, top };
}

/* ---------- Location and rarity (iNaturalist sightings within 50 km) ---------- */
let where = null, whereAsked = null;
function askLocation() {
  return whereAsked ??= new Promise(done => {
    if (!navigator.geolocation) return done(null);
    navigator.geolocation.getCurrentPosition(async p => {
      // Rounded to about 10 km before it leaves the device.
      where = { lat: p.coords.latitude.toFixed(1), lng: p.coords.longitude.toFixed(1), name: "Near you" };
      try {
        const [a, o] = [+where.lat, +where.lng];
        const r = await inat(`places/nearby?nelat=${a + .05}&nelng=${o + .05}&swlat=${a - .05}&swlng=${o - .05}`);
        where.name = r.results.standard.at(-1)?.display_name || where.name;
      } catch {}
      done(where);
    }, () => done(null), { timeout: 8000, maximumAge: 6e5 });
  });
}
async function inat(path) {
  const r = await fetch("https://api.inaturalist.org/v1/" + path, { signal: AbortSignal.timeout(6000) });
  if (!r.ok) throw Error(r.status);
  return r.json();
}
async function rarity(s, practice) {
  if (s.pet) return { rare: false, why: "Pets are always common" };
  if (where && !practice) try {
    const q = `lat=${where.lat}&lng=${where.lng}&radius=50&per_page=0`;
    const [one, all] = await Promise.all([inat(`observations?taxon_name=${encodeURIComponent(s.sci)}&${q}`), inat(`observations?taxon_id=1&${q}`)]);
    if (all.total_results > 500) return {
      rare: one.total_results / all.total_results < .0003,
      why: `${one.total_results.toLocaleString("en")} sightings within 50 km of you`
    };
  } catch {}
  return { rare: s.rare, why: s.rare ? "Hard to find around Barcelona" : "Easy to find around Barcelona" };
}

/* ---------- Photos ---------- */
function square(src, w, h, size = 480) {
  const c = document.createElement("canvas"), m = Math.min(w, h); c.width = c.height = size;
  c.getContext("2d").drawImage(src, (w - m) / 2, (h - m) / 2, m, m, 0, 0, size, size); return c;
}
const loadImg = src => new Promise((ok, no) => { const i = new Image; i.onload = () => ok(i); i.onerror = no; i.src = src; });
let stream = null;
function stopCamera() { stream?.getTracks().forEach(t => t.stop()); stream = null; }

/* ---------- Screens ---------- */
let screenId = 0;
function show(html, on = {}, cls = "") {
  stopCamera(); screenId++;
  app.innerHTML = `<section class="screen ${cls}">${html}</section>`;
  for (const [q, fn] of Object.entries(on)) app.querySelectorAll(q).forEach((el, i) => el.onclick = () => fn(el, i));
  const h = $("h1", app); if (h) { h.tabIndex = -1; h.focus({ preventScroll: true }); }
  return screenId;
}

function home() { // A
  const n = game.library.length;
  show(`
    <div class="top"><h1>WildGet</h1><span class="display" style="color:var(--gold)">${game.xp} XP</span></div>
    <div><p><b>${n}</b> of ${S.length} species collected</p><div class="bar" style="margin-top:8px"><i style="width:${n / S.length * 100}%"></i></div></div>
    <div class="grow"></div>
    <button class="scan">Scan</button>
    <p class="center soft">${n ? "See an animal? Tap Scan." : "See an animal? Tap Scan to catch your first one."}</p>
    <div class="grow"></div>
    <p id="ai" class="center small soft"></p>
    <button class="lib">My library</button>`,
    { ".scan": camera, ".lib": () => library() });
  showProgress();
}

async function camera() { // B
  const id = show(`
    <div class="top"><h1>Camera</h1><button class="link home">Home</button></div>
    <div class="view"><p class="soft" id="cam">Starting your camera...</p><div class="corners"></div></div>
    <p class="center soft">Point at the animal and tap the button</p>
    <button class="shutter" aria-label="Take photo" disabled></button>
    <button class="up">Upload a photo</button>
    <div><p class="small soft">No animal around? Tap a practice photo:</p>
    <div class="practice">${D.practice.map((p, i) => `<button aria-label="Practice photo ${i + 1}"><img src="${p.src}" alt=""></button>`).join("")}</div></div>`, {
    ".home": home, ".up": () => fileInput.click(),
    ".shutter": () => { const v = $("video"); if (v?.videoWidth) scan(square(v, v.videoWidth, v.videoHeight)); },
    ".practice button": async (_, i) => { const im = await loadImg(D.practice[i].src); scan(square(im, im.naturalWidth, im.naturalHeight), true); }
  });
  askLocation();
  try {
    const s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment", width: { ideal: 1280 } } });
    if (id !== screenId) return s.getTracks().forEach(t => t.stop());
    stream = s;
    const v = document.createElement("video"); v.playsInline = v.muted = true; v.srcObject = s;
    $(".view").prepend(v); await v.play(); $("#cam")?.remove(); const b = $(".shutter"); if (b) b.disabled = false;
  } catch { if (id === screenId && $("#cam")) $("#cam").textContent = "Your camera is off or blocked. Upload a photo or tap a practice photo below."; }
}
fileInput.onchange = async () => {
  const f = fileInput.files[0]; fileInput.value = ""; if (!f) return;
  const url = URL.createObjectURL(f);
  try { const im = await loadImg(url); scan(square(im, im.naturalWidth, im.naturalHeight)); }
  catch { alert("This file could not be opened. Try a JPG or PNG photo."); }
  finally { URL.revokeObjectURL(url); }
};

async function scan(canvas, practice = false) { // C
  const photo = canvas.toDataURL("image/jpeg", .8);
  const id = show(`
    <h1>Identifying...</h1><div class="grow"></div>
    <div class="spin"><img class="round" src="${photo}" alt="Your photo"></div>
    <p class="center">Finding the species and checking your library</p>
    <p id="ai" class="center small soft"></p>
    <p class="center small soft">The AI runs on your device. Your photo is not uploaded.</p>
    <div class="grow"></div><button class="stop">Cancel</button>`, { ".stop": camera });
  showProgress();
  let r;
  try { [r] = await Promise.all([identify(canvas), new Promise(r => setTimeout(r, 900))]); }
  catch (e) {
    console.error(e); if (id !== screenId) return;
    return show(`<div class="grow"></div><h1 class="center">The animal AI did not load</h1><p class="center soft">Check your internet connection, then try again.</p><div class="grow"></div><button class="main again">Try again</button><button class="home">Home</button>`, { ".again": () => scan(canvas, practice), ".home": home });
  }
  if (id !== screenId) return;
  if (!r.isAnimal) return noAnimal(photo);
  r.sure ? found(r.top[0].s, photo, practice) : guesses(r.top, photo, practice);
}

function noAnimal(photo) { // G
  show(`<h1>No animal found</h1><div class="view"><img src="${photo}" alt="Your photo"></div>
    <p class="soft">The photo is blurry, empty or not an animal. Get closer and try again.</p><div class="grow"></div>
    <button class="main re">Retake</button><button class="home">Home</button>`, { ".re": camera, ".home": home });
}

function guesses(top, photo, practice) { // H
  show(`<h1>Which one is it?</h1><img class="hero" src="${photo}" alt="Your photo"><p class="soft">The AI is not sure. Pick the one you saw.</p>
    ${top.map(g => `<button class="guess"><span>${g.s.name}</span><b>${Math.max(1, Math.round(g.p * 100))}%</b></button>`).join("")}
    <div class="grow"></div><button class="re">None of these, retake</button>`,
    { ".guess": (_, i) => found(top[i].s, photo, practice), ".re": camera });
}

async function found(s, photo, practice) {
  const old = owned(s.sci);
  if (old) return caught(old, s, photo);
  const id = screenId;
  if (!practice) await Promise.race([askLocation(), new Promise(r => setTimeout(r, 3000))]);
  const r = await rarity(s, practice);
  if (id !== screenId) return;
  newSpecies({ sci: s.sci, photo, rare: r.rare, why: r.why, xp: r.rare ? 100 : 25, date: new Date().toISOString(), place: practice ? "Practice photo" : where?.name || "Location off" }, s);
}

function caught(old, s, photo) { // I
  let keep = "new";
  show(`<h1>Already caught!</h1><p class="soft">${s.name} is ${pad(game.library.indexOf(old) + 1)} in your library. No XP this time.</p>
    <p>Pick the better photo:</p>
    <div class="row"><button class="pick" data-k="old" aria-pressed="false"><img src="${old.photo}" alt=""><span>Old photo</span></button>
    <button class="pick" data-k="new" aria-pressed="true"><img src="${photo}" alt=""><span>New photo</span></button></div>
    <div class="grow"></div><button class="main keep">Keep this photo</button>`, {
    ".pick": el => { keep = el.dataset.k; app.querySelectorAll(".pick").forEach(b => b.setAttribute("aria-pressed", b === el)); },
    ".keep": () => { if (keep === "new") { old.photo = photo; save(); } library(old.sci); }
  });
}

function newSpecies(c, s) { // D
  show(`<div class="grow"></div><h1 class="new-title">New species!</h1>
    <img class="round" src="${c.photo}" alt="Your photo of a ${s.name}"><div class="xp">+${c.xp} XP</div>
    <div class="center"><h2>${s.name}</h2><p style="color:var(--${c.rare ? "gold" : "green"})"><b>${c.rare ? "Rare" : "Common"}</b></p><p class="small soft">${c.why}</p></div>
    <div class="grow"></div><div class="row"><button class="share">Share</button><button class="main go">Continue</button></div>
    <button class="link wrong">Wrong animal? Retake</button>`,
    { ".share": () => share(c, s), ".go": () => facts(c, s), ".wrong": camera }, c.rare ? "rare-catch" : "");
}

async function share(c, s) { // J
  const card = await shareCard(c, s), blob = await (await fetch(card)).blob();
  const file = new File([blob], "wildget-catch.jpg", { type: "image/jpeg" });
  const text = `I caught a ${s.name} in WildGet! ${c.rare ? "Rare" : "Common"}, +${c.xp} XP.`;
  const canShare = !!navigator.canShare?.({ files: [file] });
  show(`<h1>Share your catch</h1><img class="card-img" src="${card}" alt="${esc(text)}"><p id="msg" class="center small soft" role="status"></p><div class="grow"></div>
    ${canShare ? `<button class="main send">Share with friends</button>` : `<button class="main copy">Copy message</button>`}
    <button class="dl">Save image</button><button class="next">Go to fun facts</button>`, {
    ".send": () => navigator.share({ files: [file], text }).then(() => { const m = $("#msg"); if (m) m.textContent = "Shared!"; }).catch(() => {}),
    ".copy": async () => { try { await navigator.clipboard.writeText(text); $("#msg").textContent = "Message copied. Paste it in any chat."; } catch { $("#msg").textContent = text; } },
    ".dl": () => { const a = document.createElement("a"); a.href = card; a.download = "wildget-catch.jpg"; a.click(); $("#msg").textContent = "Image saved."; },
    ".next": () => facts(c, s)
  });
}
async function shareCard(c, s) {
  await document.fonts?.ready;
  const k = document.createElement("canvas"), x = k.getContext("2d"); k.width = 600; k.height = 760;
  x.fillStyle = "#16402D"; x.fillRect(0, 0, 600, 760); x.drawImage(await loadImg(c.photo), 30, 30, 540, 540);
  x.fillStyle = c.rare ? "#F2B84B" : "#8FD16A"; x.font = "700 30px Fredoka, sans-serif"; x.fillText(`${c.rare ? "RARE" : "COMMON"}  +${c.xp} XP`, 32, 622);
  x.fillStyle = "#EEF5EE"; x.font = "700 46px Fredoka, sans-serif"; x.fillText(s.name, 30, 676, 540);
  x.fillStyle = "#B9D3C2"; x.font = "24px Inter, sans-serif"; x.fillText("Caught in WildGet", 32, 722);
  return k.toDataURL("image/jpeg", .9);
}

function facts(c, s) { // E
  show(`<h1>Fun facts</h1><img class="hero" src="${c.photo}" alt="Your photo"><div><h2 style="color:var(--green)">${s.name}</h2><p class="small soft"><i>${s.sci}</i></p></div>
    <ul>${s.facts.map(f => `<li>${f}</li>`).join("")}</ul><div class="grow"></div><button class="main add">Add to library</button>`, {
    ".add": () => { if (!owned(c.sci)) { game.library.push(c); game.xp += c.xp; save(); } library(c.sci); }
  });
}

function library(fresh) { // F
  const L = game.library, i = L.findIndex(e => e.sci === fresh), blanks = Math.max(L.length ? 0 : 6, (3 - L.length % 3) % 3 + 3);
  show(`<div class="top"><h1>Library</h1><button class="link home">Home</button></div>
    <p class="soft">${L.length} of ${S.length} species collected. ${game.xp} XP.</p>
    ${i >= 0 ? `<p class="note">${S.find(s => s.sci === fresh).name} is saved as ${pad(i + 1)} with photo, date and place.</p>` : ""}
    ${L.length ? "" : `<p class="note">Your library is empty. Scan an animal to catch your first species.</p>`}
    <div class="thumbs">${L.map((e, j) => `<button class="thumb ${e.rare ? "rare" : ""} ${j === i ? "new" : ""}" aria-label="${S.find(s => s.sci === e.sci).name}, ${pad(j + 1)}"><img src="${e.photo}" alt=""><b>${pad(j + 1)}</b></button>`).join("")}${`<div class="thumb empty"></div>`.repeat(blanks)}</div>
    <div class="grow"></div><button class="main again">Scan ${L.length ? "another" : "an"} animal</button>`,
    { ".home": home, ".again": camera, "button.thumb": (_, j) => entry(j) });
}
function entry(j) {
  const e = game.library[j], s = S.find(s => s.sci === e.sci);
  show(`<div class="top"><h1>${pad(j + 1)}</h1><button class="link back">Library</button></div><img class="hero" style="aspect-ratio:1" src="${e.photo}" alt="${s.name}">
    <div><h2>${s.name}</h2><p class="soft small"><i>${s.sci}</i> · ${e.rare ? "Rare" : "Common"} · +${e.xp} XP</p></div>
    <p class="note">${new Date(e.date).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" })} · ${esc(e.place)}</p>
    <ul>${s.facts.map(f => `<li>${f}</li>`).join("")}</ul>`, { ".back": () => library() });
}

// Open the page with ?reset to start a new tester from zero.
if (new URLSearchParams(location.search).has("reset")) { localStorage.removeItem(KEY); game = { xp: 0, library: [] }; history.replaceState(null, "", location.pathname); }
home();
loadAI().catch(() => { const el = $("#ai"); if (el) el.textContent = "The animal AI did not load. It will try again when you scan."; });
