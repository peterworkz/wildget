/* The animal AI, shared by the game and the test page. */
const D = window.WILDGET_DATA, S = D.species;
const $ = (q, el = document) => el.querySelector(q);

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
/* ---------- BioCLIP 2: names the species on computers. It is about 300 MB, so phones keep using CLIP. ---------- */
const BIG = !/Android|iPhone|iPad|Mobile/i.test(navigator.userAgent) && !(navigator.maxTouchPoints > 1 && /Mac/.test(navigator.userAgent)) && new URLSearchParams(location.search).get("ai") !== "small";
let bio = null, bioLoad = null, bioProgress = 0, bioFailed = false;
function loadBio() {
  if (!BIG) return Promise.resolve(null);
  return bioLoad ??= (async () => {
    await loadAI();
    const base = new URL("bioclip2/", document.baseURI), info = await (await fetch(new URL("info.json", base))).json();
    const store = await caches.open("wildget-bioclip2-v1").catch(() => null), model = new Uint8Array(info.bytes);
    let got = 0, at = 0;
    for (let i = 0; i < info.parts; i++) { // kept on this computer, so the next visit is fast
      const url = new URL(`model-${i}.bin`, base).href; let r = await store?.match(url);
      if (!r) {
        r = await fetch(url); if (!r.ok) throw Error("BioCLIP 2 part " + i + ": " + r.status);
        const copy = r.clone(); store?.put(url, copy).catch(() => {});
      }
      for (const reader = r.body.getReader(); ;) { const { done, value } = await reader.read(); if (done) break; model.set(value, at); at += value.length; got = Math.round(at / info.bytes * 95); if (got !== bioProgress) { bioProgress = got; showProgress(); } }
    }
    if (at !== info.bytes) throw Error("BioCLIP 2 download is incomplete");
    const species = new Float32Array(await (await fetch(new URL("species.bin", base))).arrayBuffer());
    const ort = await import("https://cdn.jsdelivr.net/npm/onnxruntime-web@1.22.0/dist/ort.wasm.min.mjs");
    ort.env.wasm.wasmPaths = "https://cdn.jsdelivr.net/npm/onnxruntime-web@1.22.0/dist/"; ort.env.wasm.numThreads = 1; ort.env.wasm.proxy = true;
    const session = await ort.InferenceSession.create(model, { executionProviders: ["wasm"] });
    const b = { ort, session, species }; await bioScores(b, document.createElement("canvas")); // warm up
    bio = b; bioProgress = 100; showProgress(); return b;
  })().catch(e => { console.error(e); bioLoad = null; bioFailed = true; showProgress(); return null; });
}
async function bioScores(b, canvas) {
  const c = document.createElement("canvas"); c.width = c.height = 224;
  const x = c.getContext("2d", { willReadFrequently: true }); x.imageSmoothingQuality = "high"; if (canvas.width) x.drawImage(canvas, 0, 0, 224, 224);
  const px = x.getImageData(0, 0, 224, 224).data, a = new Float32Array(3 * 224 * 224), M = [.48145466, .4578275, .40821073], D3 = [.26862954, .26130258, .27577711];
  for (let i = 0; i < 224 * 224; i++) for (let k = 0; k < 3; k++) a[k * 224 * 224 + i] = (px[i * 4 + k] / 255 - M[k]) / D3[k];
  const v = (await b.session.run({ x: new b.ort.Tensor("float32", a, [1, 3, 224, 224]) })).e.data, dim = v.length;
  return S.map((_, r) => { let s = 0; for (let i = 0; i < dim; i++) s += v[i] * b.species[r * dim + i]; return 100 * s; });
}
function showProgress() {
  const el = $("#ai"); if (!el) return;
  if (aiProgress >= 100 && BIG && !bio && !bioFailed) { el.textContent = `Ready to play. Getting the stronger AI: ${bioProgress}%`; return; }
  el.textContent = aiProgress >= 100 ? (bio ? "Animal AI is ready (BioCLIP 2)" : "Animal AI is ready") : `Getting the animal AI ready: ${aiProgress}%`;
}
async function identify(canvas) {
  const { T, processor, model } = await loadAI();
  const { image_embeds } = await model(await processor(await T.RawImage.fromURL(canvas.toDataURL("image/jpeg", .92))));
  const v = image_embeds.data, n = Math.hypot(...v), scores = [];
  for (let r = 0; r < ROWS; r++) { let s = 0; for (let i = 0; i < DIM; i++) s += v[i] * textVectors[r * DIM + i]; scores.push(100 * s / n); }
  const max = Math.max(...scores), e = scores.map(s => Math.exp(s - max)), all = e.reduce((a, b) => a + b);
  const animal = e.slice(0, S.length).reduce((a, b) => a + b);
  // Step 1, CLIP: is there an animal? Step 2, BioCLIP 2 if it is loaded: which species?
  const isAnimal = animal / all >= .5; let share = S.map((_, i) => e[i] / animal), model2 = "CLIP";
  if (isAnimal && bio) try {
    const b = await bioScores(bio, canvas), m = Math.max(...b), f = b.map(x => Math.exp(x - m)), t = f.reduce((p, q) => p + q);
    share = f.map(x => x / t); model2 = "BioCLIP 2";
  } catch (err) { console.error(err); bio = null; bioFailed = true; }
  const top = S.map((s, i) => ({ s, p: share[i] })).sort((a, b) => b.p - a.p).slice(0, 3);
  return { isAnimal, sure: top[0].p >= .75, top, model: model2 };
}

/* ---------- Photos ---------- */
function square(src, w, h, size = 480) {
  const c = document.createElement("canvas"), m = Math.min(w, h); c.width = c.height = size;
  c.getContext("2d").drawImage(src, (w - m) / 2, (h - m) / 2, m, m, 0, 0, size, size); return c;
}
const loadImg = src => new Promise((ok, no) => { const i = new Image; i.onload = () => ok(i); i.onerror = no; i.src = src; });
