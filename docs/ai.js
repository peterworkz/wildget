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

/* ---------- Photos ---------- */
function square(src, w, h, size = 480) {
  const c = document.createElement("canvas"), m = Math.min(w, h); c.width = c.height = size;
  c.getContext("2d").drawImage(src, (w - m) / 2, (h - m) / 2, m, m, 0, 0, size, size); return c;
}
const loadImg = src => new Promise((ok, no) => { const i = new Image; i.onload = () => ok(i); i.onerror = no; i.src = src; });
