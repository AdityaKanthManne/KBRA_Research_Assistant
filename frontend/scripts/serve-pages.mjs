// A deliberately static preview: no API routes or SPA fallback.
import { createServer } from "node:http";
import { readFile, stat } from "node:fs/promises";
import { resolve, extname, sep } from "node:path";
const root = resolve("out");
const { basePath } = JSON.parse(
  await readFile(resolve(root, "deployment.json"), "utf8"),
);
const types = {
  ".html": "text/html",
  ".js": "text/javascript",
  ".css": "text/css",
  ".json": "application/json",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".webp": "image/webp",
  ".woff2": "font/woff2",
  ".txt": "text/plain",
};
createServer(async (req, res) => {
  try {
    const url = new URL(req.url, "http://localhost");
    if (url.pathname === basePath && basePath) {
      res.writeHead(302, { Location: basePath + "/" });
      res.end();
      return;
    }
    if (basePath && !url.pathname.startsWith(basePath + "/"))
      throw new Error("Outside project prefix");
    const filePath = decodeURIComponent(url.pathname.slice(basePath.length));
    let file = resolve(root, "." + filePath);
    if (file !== root && !file.startsWith(root + sep))
      throw new Error("Invalid path");
    if ((await stat(file)).isDirectory()) file = resolve(file, "index.html");
    const content = await readFile(file);
    res.writeHead(200, {
      "Content-Type": types[extname(file)] || "application/octet-stream",
      "Cache-Control": "no-store",
    });
    res.end(content);
  } catch {
    res.writeHead(404);
    res.end("Not found");
  }
}).listen(Number(process.env.PORT || 4173), "127.0.0.1", () =>
  console.log(`Static Pages preview: http://127.0.0.1:4173${basePath}/`),
);
