/* WildGet prototype: snap an animal, the AI names it, it goes in your library.
   Screens use the same letters as the user journey map (A to J). */
const app = $("#app"), fileInput = $("#file");
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const pad = n => "#" + String(n).padStart(3, "0");

/* ---------- Saved game: on this device for guests, in the database for accounts ---------- */
const KEY = "wildget-v1", TUTORIAL = "wildget-tutorial";
let library_ = [], account = null, accountsOn = false;
try { library_ = JSON.parse(localStorage.getItem(KEY))?.library || []; } catch {}
const game = { get library() { return library_; }, get xp() { return library_.reduce((n, c) => n + c.xp, 0); }, get level() { return Math.floor(this.xp / 100) + 1; } };
const owned = sci => library_.find(e => e.sci === sci);
function saveLocal() {
  try { localStorage.setItem(KEY, JSON.stringify({ library: library_ })); }
  catch { if (!account) toast("Your browser storage is full or blocked, so this catch may be lost when you close the page."); }
}
// GitHub Pages has no server, so there the game talks to iNaturalist directly and accounts are off.
const SERVER = !location.hostname.endsWith("github.io") && location.protocol !== "file:";
async function call(method, path, data) {
  let r; try { r = await fetch(path, { method, headers: data ? { "Content-Type": "application/json" } : {}, body: data && JSON.stringify(data) }); }
  catch { throw Error("No connection. Check your internet and try again."); }
  const out = await r.json().catch(() => ({}));
  if (r.status === 401 && account && path !== "/api/login") { account = null; }
  if (!r.ok) throw Error(out.error || "Something went wrong. Try again.");
  return out;
}
async function keep(c) { saveLocal(); if (account) try { await call("POST", "/api/catches", c); } catch (e) { toast("Saved on this device only. " + e.message); } }
async function remove(sci) { if (account) await call("DELETE", "/api/catches?sci=" + encodeURIComponent(sci)); library_ = library_.filter(c => c.sci !== sci); saveLocal(); }
async function sync() {
  if (!SERVER) return;
  const me = await call("GET", "/api/me"); accountsOn = me.accounts; if (!me.email) return;
  account = me.email;
  for (const c of library_) if (!me.library.some(m => m.sci === c.sci)) { await call("POST", "/api/catches", c); me.library.push(c); }
  library_ = me.library; saveLocal();
}
let toastTimer;
function toast(t) { const el = $("#toast"); el.textContent = t; el.classList.add("on"); clearTimeout(toastTimer); toastTimer = setTimeout(() => el.classList.remove("on"), 4500); }

/* ---------- Location and rarity (our server asks iNaturalist for sightings within 50 km) ---------- */
let where = null, whereAsked = null;
function askLocation() {
  return whereAsked ??= new Promise(done => {
    if (!navigator.geolocation) return done(null);
    navigator.geolocation.getCurrentPosition(async p => {
      // Rounded to about 10 km before it leaves the device.
      where = { lat: p.coords.latitude.toFixed(1), lng: p.coords.longitude.toFixed(1), name: "Near you" };
      try { where.name = await placeName(where) || where.name; } catch {}
      done(where);
    }, () => done(null), { timeout: 8000, maximumAge: 6e5 });
  });
}
const seen = new Map();
async function inat(path) {
  if (seen.has(path)) return seen.get(path);
  const r = await fetch("https://api.inaturalist.org/v1/" + path, { signal: AbortSignal.timeout(6000) });
  if (!r.ok) throw Error("iNaturalist " + r.status);
  const data = await r.json(); seen.set(path, data); return data;
}
async function sightings(sci, at) {
  if (SERVER) return call("GET", `/api/rarity?sci=${encodeURIComponent(sci)}&lat=${at.lat}&lng=${at.lng}`);
  const q = `lat=${at.lat}&lng=${at.lng}&radius=50&per_page=0`;
  const [one, all] = await Promise.all([inat(`observations?taxon_id=${window.WILDGET_TAXA[sci]}&${q}`), inat(`observations?taxon_id=1&${q}`)]);
  return { sightings: one.total_results, total: all.total_results };
}
async function placeName(at) {
  if (SERVER) return (await call("GET", `/api/place?lat=${at.lat}&lng=${at.lng}`)).name;
  const a = +at.lat, o = +at.lng;
  return (await inat(`places/nearby?nelat=${a + .05}&nelng=${o + .05}&swlat=${a - .05}&swlng=${o - .05}`)).results?.standard?.at(-1)?.display_name;
}
async function rarity(s) {
  if (s.pet) return { rare: false, why: "Pets are always common" };
  const at = where || { lat: "41.4", lng: "2.2" };
  try {
    const r = await sightings(s.sci, at), n = r.sightings;
    if (r.total > 500) return { rare: n / r.total < .0012, live: true, why: `${n.toLocaleString("en")} sighting${n === 1 ? "" : "s"} within 50 km of ${where ? "you" : "Barcelona"}` };
  } catch {}
  return { rare: s.rare, why: s.rare ? "Hard to find around Barcelona" : "Easy to find around Barcelona" };
}

/* ---------- Photos ---------- */
let stream = null;
function stopCamera() { stream?.getTracks().forEach(t => t.stop()); stream = null; }

/* ---------- Screens ---------- */
let screenId = 0;
function show(html, on = {}, cls = "") {
  stopCamera(); screenId++;
  const tab = cls.match(/tab-(\w+)/)?.[1];
  app.innerHTML = `<section class="screen ${cls}">${html}</section>${tab ? nav(tab) : ""}`;
  for (const b of app.querySelectorAll("nav button")) b.onclick = () => ({ home, scan: camera, library, help: tutorial, account: accountScreen })[b.dataset.t]();
  for (const [q, fn] of Object.entries(on)) app.querySelectorAll(q).forEach((el, i) => el.onclick = () => fn(el, i));
  const h = $("h1", app); if (h) { h.tabIndex = -1; h.focus({ preventScroll: true }); }
  return screenId;
}

const ICON = {
  home: '<path d="M4 11l8-7 8 7v9h-5v-6H9v6H4z"/>', scan: '<path d="M4 8h4l2-3h4l2 3h4v11H4z"/><circle cx="12" cy="13" r="3.5"/>',
  library: '<path d="M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z"/>', help: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.7.3-1 .8-1 1.7M12 16.8v.1"/>', account: '<circle cx="12" cy="8" r="4"/><path d="M4 20c1-5 15-5 16 0"/>'
};
const nav = tab => `<nav aria-label="Main">${[["home", "Home"], ["scan", "Scan"], ["library", "Library"], ["help", "How to play"], ...(accountsOn ? [["account", "Account"]] : [])].map(([k, t]) =>
  `<button data-t="${k}" ${k === tab ? 'aria-current="page"' : ""}><svg viewBox="0 0 24 24" aria-hidden="true">${ICON[k]}</svg>${t}</button>`).join("")}</nav>`;

function tutorial() {
  try { localStorage.setItem(TUTORIAL, "1"); } catch {}
  show(`<h1>How to play</h1>
    <ol class="steps"><li><h2>Find an animal</h2><p class="soft">Go for a walk. Birds, cats, snails and bees all count.</p></li>
    <li><h2>Scan it</h2><p class="soft">Take a photo. The AI tells you the species.</p></li>
    <li><h2>Earn XP</h2><p class="soft">Common animals give 25 XP. Rare animals give 100 XP. You go up a level every 100 XP.</p></li>
    <li><h2>Fill your library</h2><p class="soft">Collect all ${S.length} species. You can remove one if the AI got it wrong.</p></li></ol>
    <div class="grow"></div><a class="center small" href="evals.html">How good is the AI? See the test</a><button class="main ok">Start playing</button>`, { ".ok": home }, "tab-help");
}

function home() { // A
  const n = library_.length, into = game.xp % 100;
  show(`
    <h1>WildGet</h1>
    <div class="level"><div class="badge" aria-hidden="true">${game.level}</div><div class="grow"><p><b>Level ${game.level}</b></p><div class="bar"><i style="width:${into}%"></i></div><p class="small soft">${game.xp} XP. ${100 - into} XP to level ${game.level + 1}</p></div></div>
    <div class="grow"></div>
    <button class="scan">Scan</button>
    <p class="center soft">${n ? `${n} of ${S.length} species collected` : "See an animal? Tap Scan to catch it."}</p>
    <div class="grow"></div>
    <p id="ai" class="center small soft"></p>`, { ".scan": camera }, "tab-home");
  showProgress();
}

async function camera() { // B
  const id = show(`
    <h1>Camera</h1>
    <div class="view"><p class="soft" id="cam">Starting your camera...</p><div class="corners"></div></div>
    <p class="center soft">Point at the animal and tap the button</p>
    <button class="shutter" aria-label="Take photo" disabled></button>
    <button class="up">Upload a photo</button>
    <div><p class="small soft">No animal around? Tap a practice photo:</p>
    <div class="practice">${D.practice.map((p, i) => `<button aria-label="Practice photo ${i + 1}"><img src="${p.src}" alt=""></button>`).join("")}</div></div>`, {
    ".up": () => fileInput.click(),
    ".shutter": () => { const v = $("video"); if (v?.videoWidth) scan(square(v, v.videoWidth, v.videoHeight)); },
    ".practice button": async (_, i) => { const im = await loadImg(D.practice[i].src); scan(square(im, im.naturalWidth, im.naturalHeight), true); }
  }, "tab-scan");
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
  catch { toast("This file could not be opened. Try a JPG or PNG photo."); }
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
  await Promise.race([askLocation(), new Promise(r => setTimeout(r, 3000))]);
  const r = await rarity(s);
  if (id !== screenId) return;
  newSpecies({ sci: s.sci, photo, rare: r.rare, why: r.why, live: r.live, xp: r.rare ? 100 : 25, date: new Date().toISOString(), place: practice ? "Practice photo" : where?.name || "Location off" }, s);
}

function caught(old, s, photo) { // I
  let choice = "new";
  show(`<h1>Already caught!</h1><p class="soft">${s.name} is ${pad(game.library.indexOf(old) + 1)} in your library. No XP this time.</p>
    <p>Pick the better photo:</p>
    <div class="row"><button class="pick" data-k="old" aria-pressed="false"><img src="${old.photo}" alt=""><span>Old photo</span></button>
    <button class="pick" data-k="new" aria-pressed="true"><img src="${photo}" alt=""><span>New photo</span></button></div>
    <div class="grow"></div><button class="main keep">Keep this photo</button>`, {
    ".pick": el => { choice = el.dataset.k; app.querySelectorAll(".pick").forEach(b => b.setAttribute("aria-pressed", b === el)); },
    ".keep": () => { if (choice === "new") { old.photo = photo; keep(old); } library(old.sci); }
  });
}

function newSpecies(c, s) { // D
  show(`<div class="grow"></div><h1 class="new-title">New species!</h1>
    <img class="round" src="${c.photo}" alt="Your photo of a ${s.name}"><div class="xp">+${c.xp} XP</div>
    <div class="center"><h2>${s.name}</h2><p style="color:var(--${c.rare ? "gold" : "green"})"><b>${c.rare ? "Rare" : "Common"}</b></p><p class="small soft">${esc(c.why)}</p>${c.live ? `<p class="small soft">Live data from iNaturalist</p>` : ""}</div>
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
    ".add": () => { const before = game.level;
      if (!owned(c.sci)) { library_.push(c); keep(c); }
      library(c.sci); if (game.level > before) toast(`Level up! You are now level ${game.level}.`); }
  });
}

function library(fresh) { // F
  const L = game.library, i = L.findIndex(e => e.sci === fresh), blanks = Math.max(L.length ? 0 : 6, (3 - L.length % 3) % 3 + 3);
  show(`<h1>Library</h1>
    <p class="soft">${L.length} of ${S.length} species collected. ${game.xp} XP.</p>
    ${i >= 0 ? `<p class="note">${S.find(s => s.sci === fresh).name} is saved as ${pad(i + 1)} with photo, date and place.</p>` : ""}
    ${L.length ? "" : `<p class="note">Your library is empty. Scan an animal to catch your first species.</p>`}
    <div class="thumbs">${L.map((e, j) => `<button class="thumb ${e.rare ? "rare" : ""} ${j === i ? "new" : ""}" aria-label="${S.find(s => s.sci === e.sci).name}, ${pad(j + 1)}"><img src="${e.photo}" alt=""><b>${pad(j + 1)}</b></button>`).join("")}${`<div class="thumb empty"></div>`.repeat(blanks)}</div>
    <div class="grow"></div><button class="main again">Scan ${L.length ? "another" : "an"} animal</button>`,
    { ".again": camera, "button.thumb": (_, j) => entry(j) }, "tab-library");
}
function entry(j) {
  const e = game.library[j], s = S.find(s => s.sci === e.sci);
  show(`<div class="top"><h1>${pad(j + 1)}</h1><button class="link back">Library</button></div><img class="hero" style="aspect-ratio:1" src="${e.photo}" alt="${s.name}">
    <div><h2>${s.name}</h2><p class="soft small"><i>${s.sci}</i> · ${e.rare ? "Rare" : "Common"} · +${e.xp} XP</p></div>
    <p class="note">${new Date(e.date).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" })} · ${esc(e.place)}</p>
    <ul>${s.facts.map(f => `<li>${f}</li>`).join("")}</ul><button class="danger del">Remove from library</button>`,
    { ".back": () => library(), ".del": () => confirmBox(`Remove ${s.name}?`, `Your photo will be deleted and you will lose ${e.xp} XP.`, "Remove", async () => { await remove(e.sci); library(); toast(`${s.name} removed.`); }) }, "tab-library");
}
function confirmBox(title, text, yes, fn) {
  const d = document.createElement("dialog");
  d.innerHTML = `<h2>${title}</h2><p class="soft">${text}</p><div class="row"><button class="no">Keep</button><button class="danger yes">${yes}</button></div>`;
  app.append(d); d.onclose = () => d.remove(); d.querySelector(".no").onclick = () => d.close();
  d.querySelector(".yes").onclick = async () => { try { await fn(); } catch (e) { toast(e.message); } d.close(); };
  d.showModal();
}

function accountScreen(mode = "signup") {
  if (account) return show(`<h1>Account</h1><p class="note">Signed in as <b>${esc(account)}</b></p>
    <p class="soft">Level ${game.level}, ${game.xp} XP, ${library_.length} of ${S.length} species. Your library is saved to your account, so you can open it on any device.</p>
    <div class="grow"></div><button class="out">Sign out</button><button class="danger gone">Delete account</button>`, {
    ".out": async () => { try { await call("POST", "/api/logout", {}); signedOut(); toast("Signed out."); } catch (e) { toast(e.message); } },
    ".gone": () => confirmBox("Delete your account?", "Your email, library and photos will be deleted. You cannot undo this.", "Delete", async () => { await call("DELETE", "/api/account"); signedOut(); toast("Account deleted."); })
  }, "tab-account");
  if (!accountsOn) return show(`<h1>Account</h1><p class="note">Accounts are not available right now. You can keep playing as a guest. Your library is saved on this device.</p>`, {}, "tab-account");
  const up = mode === "signup";
  show(`<h1>${up ? "Create account" : "Sign in"}</h1><p class="soft">${up ? "You are playing as a guest. Create an account to keep your library on any device." : "Welcome back."}</p>
    <form><label>Email<input name="email" type="email" autocomplete="email" required maxlength="200"></label>
    <label>Password<input name="password" type="password" minlength="8" maxlength="200" autocomplete="${up ? "new-password" : "current-password"}" required></label>
    ${up ? `<p class="small soft">At least 8 characters. This is a student demo, so use a password you do not use anywhere else. Your email and catch photos are stored until you delete the account.</p>` : ""}
    <p class="err" role="alert"></p><button class="main">${up ? "Create account" : "Sign in"}</button></form>
    <button class="link swap">${up ? "I already have an account" : "Create a new account"}</button>`, { ".swap": () => accountScreen(up ? "login" : "signup") }, "tab-account");
  const f = $("form", app);
  f.onsubmit = async ev => {
    ev.preventDefault(); const b = $("button", f); b.disabled = true; $(".err", f).textContent = "";
    try { await call("POST", up ? "/api/signup" : "/api/login", Object.fromEntries(new FormData(f))); await sync(); accountScreen(); toast(up ? "Account created. Your library is saved." : "Signed in."); }
    catch (e) { $(".err", f).textContent = e.message; b.disabled = false; }
  };
}
function signedOut() { account = null; library_ = []; saveLocal(); accountScreen("login"); }

// Open the page with ?reset to start a new guest from zero.
if (new URLSearchParams(location.search).has("reset")) { localStorage.removeItem(KEY); localStorage.removeItem(TUTORIAL); library_ = []; history.replaceState(null, "", location.pathname); }
let played; try { played = localStorage.getItem(TUTORIAL); } catch {}
played ? home() : tutorial();
sync().then(() => { if ($(".tab-home")) home(); }).catch(() => {});
loadAI().then(loadBio).catch(() => { const el = $("#ai"); if (el) el.textContent = "The animal AI did not load. It will try again when you scan."; });
