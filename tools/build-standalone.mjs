// Puts everything in one file, WildGet.html, that can be attached and opened without a server.
import { readFileSync as r, writeFileSync } from "node:fs";
const inline = s => s.replaceAll("</script", "<\\/script");
const html = r("../index.html", "utf8")
  .replace('<link rel="stylesheet" href="style.css">', () => `<style>${r("../style.css", "utf8")}</style>`)
  .replace('<script src="data.js"></script>', () => `<script>${inline(r("../data.js", "utf8"))}</script>`)
  .replace('<script src="app.js"></script>', () => `<script>${inline(r("../app.js", "utf8"))}</script>`);
writeFileSync("../WildGet.html", html);
