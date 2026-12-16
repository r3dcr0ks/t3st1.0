#!/usr/bin/env node
/*
 * Backend CNP Lab: acelasi API HTTP ca serverul cnpgenerator.ro (vezi BACKEND.md).
 * Fara dependinte: doar Node.js (>= 14).
 *
 *   node server.js            # http://localhost:3000
 *   PORT=8080 node server.js
 *
 * Rute:
 *   GET  /, /bulk-cnp-generator, /verificare-cnp, /verificare-bulk-cnp  -> paginile HTML
 *   POST /                     {Sex, DataNasterii, Roman, Judet, Cod}  -> "CNP"
 *   POST /bulk-cnp-generator   {Quantity}                               -> ["CNP", ...]
 *   POST /verificare-cnp       {Cnp}                                    -> {year, month, ..., isValid, message}
 *   POST /verificare-bulk-cnp  {Cnp}                                    -> [{cnp, valid}, ...]
 */
"use strict";

const http = require("http");
const fs = require("fs");
const path = require("path");
const cnp = require("./js/cnp.js");

const ROOT = __dirname;
const PORT = parseInt(process.env.PORT, 10) || 3000;
const MAX_BODY = 1024 * 1024; // 1 MB

const MIME = {
    ".html": "text/html; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".js": "text/javascript; charset=utf-8",
    ".png": "image/png",
    ".webp": "image/webp",
    ".ico": "image/x-icon",
    ".svg": "image/svg+xml",
    ".txt": "text/plain; charset=utf-8",
    ".md": "text/plain; charset=utf-8",
    ".webmanifest": "application/manifest+json"
};

// Rutele "curate" ale site-ului original -> fisierele .html
const PAGINI = {
    "/": "index.html",
    "/bulk-cnp-generator": "bulk-cnp-generator.html",
    "/verificare-cnp": "verificare-cnp.html",
    "/verificare-bulk-cnp": "verificare-bulk-cnp.html"
};

function trimite(res, status, type, body) {
    res.writeHead(status, { "Content-Type": type, "X-Cnp-Backend": "1" });
    res.end(body);
}

function fisierStatic(req, res, urlPath) {
    let rel = PAGINI[urlPath] || decodeURIComponent(urlPath).replace(/^\/+/, "");
    const file = path.normalize(path.join(ROOT, rel));
    // nu iesi din folderul site-ului si nu servi fisiere ascunse (.git etc.)
    if (!file.startsWith(ROOT + path.sep) || rel.split(/[\\/]/).some((p) => p.startsWith("."))) {
        return trimite(res, 404, MIME[".txt"], "Not Found");
    }
    fs.readFile(file, (err, data) => {
        if (err) return trimite(res, 404, MIME[".txt"], "Not Found");
        trimite(res, 200, MIME[path.extname(file).toLowerCase()] || "application/octet-stream", req.method === "HEAD" ? "" : data);
    });
}

const server = http.createServer((req, res) => {
    const urlPath = new URL(req.url, "http://localhost").pathname.replace(/\.html$/, "").replace(/\/index$/, "/");
    const start = Date.now();
    res.on("finish", () => console.log(`${req.method} ${req.url} -> ${res.statusCode} (${Date.now() - start} ms)`));

    if (req.method === "POST") {
        let corp = "";
        let prea_mare = false;
        req.setEncoding("utf8");
        req.on("data", (chunk) => {
            corp += chunk;
            if (corp.length > MAX_BODY) { prea_mare = true; req.destroy(); }
        });
        req.on("end", () => {
            if (prea_mare) return;
            // ca ASP.NET [FromBody]: doar JSON
            if (!/^application\/json/i.test(req.headers["content-type"] || "")) {
                return trimite(res, 400, MIME[".txt"], "Invalid model");
            }
            let r;
            try {
                r = cnp.trateaza(urlPath, corp);
            } catch (e) {
                console.error(e);
                r = { status: 500, type: MIME[".txt"], body: "Internal Server Error" };
            }
            trimite(res, r.status, r.type, r.body);
        });
        return;
    }
    if (req.method === "GET" || req.method === "HEAD") return fisierStatic(req, res, urlPath);
    trimite(res, 405, MIME[".txt"], "Method Not Allowed");
});

server.listen(PORT, () => console.log(`CNP Generator: http://localhost:${PORT}`));
