import { createReadStream, existsSync, statSync } from "node:fs";
import { createServer } from "node:http";
import { extname, join, normalize, resolve } from "node:path";
import serverEntry from "./dist/server/server.js";

const port = Number(process.env.PORT || 3000);
const publicDir = resolve("dist/client");

const contentTypes = {
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".html": "text/html; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".gif": "image/gif",
  ".webp": "image/webp",
  ".ico": "image/x-icon",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
};

function sendStatic(req, res) {
  const url = new URL(req.url || "/", `http://${req.headers.host || "localhost"}`);
  const pathname = decodeURIComponent(url.pathname);
  const filePath = normalize(join(publicDir, pathname));

  if (!filePath.startsWith(publicDir) || !existsSync(filePath) || !statSync(filePath).isFile()) {
    return false;
  }

  res.writeHead(200, {
    "Content-Type": contentTypes[extname(filePath)] || "application/octet-stream",
    "Cache-Control": pathname.startsWith("/assets/") ? "public, max-age=31536000, immutable" : "public, max-age=300",
  });
  createReadStream(filePath).pipe(res);
  return true;
}

async function readBody(req) {
  if (req.method === "GET" || req.method === "HEAD") return undefined;

  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  return Buffer.concat(chunks);
}

function writeResponse(res, response) {
  res.statusCode = response.status;
  response.headers.forEach((value, key) => res.setHeader(key, value));

  if (!response.body) {
    res.end();
    return;
  }

  const reader = response.body.getReader();

  function pump() {
    reader.read().then(({ done, value }) => {
      if (done) {
        res.end();
        return;
      }

      if (!res.write(Buffer.from(value))) {
        res.once("drain", pump);
      } else {
        pump();
      }
    }).catch((error) => {
      console.error("Response stream failed", error);
      res.destroy(error);
    });
  }

  pump();
}

createServer(async (req, res) => {
  try {
    if (sendStatic(req, res)) return;

    const protocol = req.headers["x-forwarded-proto"] || "https";
    const host = req.headers["x-forwarded-host"] || req.headers.host || `localhost:${port}`;
    const request = new Request(`${protocol}://${host}${req.url || "/"}`, {
      method: req.method,
      headers: req.headers,
      body: await readBody(req),
    });

    const response = await serverEntry.fetch(request);
    writeResponse(res, response);
  } catch (error) {
    console.error("Render server failed", error);
    res.writeHead(500, { "Content-Type": "text/plain; charset=utf-8" });
    res.end("Internal Server Error");
  }
}).listen(port, "0.0.0.0", () => {
  console.log(`Render server listening on 0.0.0.0:${port}`);
});
