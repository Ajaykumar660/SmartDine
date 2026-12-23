import { readFileSync, writeFileSync, mkdirSync, readdirSync, cpSync } from "node:fs";
const files = {};
for (const name of readdirSync("src/static")) {
  const type = {
    js: "text/javascript;charset=utf-8",
    css: "text/css;charset=utf-8",
    svg: "image/svg+xml",
    png:"image/png", webmanifest:"application/manifest+json", jpg: "image/jpeg",
    woff2: "font/woff2",
  }[name.split(".").pop()];
  if (!type) throw Error(name);
  files["/static/" + name] = [type, readFileSync("src/static/" + name).toString("base64")];
}
files["/sw.js"]=["text/javascript;charset=utf-8",readFileSync("src/sw.js").toString("base64")];
files["/checkout/"]=["text/html;charset=utf-8",readFileSync("src/checkout.html").toString("base64")];
files["/"] = ["text/html;charset=utf-8", readFileSync("src/index.html").toString("base64")];
mkdirSync("dist/server", { recursive: true });
mkdirSync("dist/.openai", { recursive: true });
cpSync("drizzle", "dist/.openai/drizzle", { recursive: true });
writeFileSync(
  "dist/server/index.js",
  "const resources=" +
    JSON.stringify(files) +
    ";\nconst startingData=" +
    JSON.stringify(readFileSync("seed.json", "utf8")) +
    ";\n" +
    readFileSync("src/server.js", "utf8"),
);
