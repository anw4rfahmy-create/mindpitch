// Bagikan dengan lampiran: berkas diunggah langsung dari browser ke Vercel Blob (token dibuat di sini),
// lalu materi dibaca lewat GET /api/share?id=... . Jalur tautan #view= tidak memakai ini sama sekali.
import { head } from "@vercel/blob";
import { handleUpload, type HandleUploadBody } from "@vercel/blob/client";

const PATH_OK = /^share\/[a-z0-9]{12,40}\/[A-Za-z0-9._-]{1,120}$/;
const MAX = 60 * 1024 * 1024;

async function readJson(req: any): Promise<any> {
  if (req.body && typeof req.body === "object") return req.body;
  const chunks: Buffer[] = [];
  for await (const c of req) chunks.push(c);
  return JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}");
}

export default async function handler(req: any, res: any) {
  const send = (code: number, body: unknown, cache = "no-store") => {
    res.statusCode = code;
    res.setHeader("Content-Type", "application/json; charset=utf-8");
    res.setHeader("Cache-Control", cache);
    res.setHeader("Access-Control-Allow-Origin", "*");
    res.end(JSON.stringify(body));
  };
  try {
    if (req.method === "OPTIONS") {
      res.setHeader("Access-Control-Allow-Origin", "*");
      res.setHeader("Access-Control-Allow-Headers", "content-type");
      res.statusCode = 204;
      return res.end();
    }
    if (req.method === "POST") {
      const body = (await readJson(req)) as HandleUploadBody;
      const out = await handleUpload({
        body,
        request: req,
        onBeforeGenerateToken: async (pathname) => {
          if (!PATH_OK.test(pathname)) throw new Error("Nama berkas tidak valid");
          return { maximumSizeInBytes: MAX, addRandomSuffix: false, allowOverwrite: false };
        },
        onUploadCompleted: async () => {},
      });
      return send(200, out);
    }
    if (req.method === "GET") {
      const id = String(new URL(req.url, "http://x").searchParams.get("id") || "");
      if (!/^[a-z0-9]{12,40}$/.test(id)) return send(400, { error: "id tidak valid" });
      const meta = await head(`share/${id}/doc.json`).catch(() => null);
      if (!meta) return send(404, { error: "Materi tidak ditemukan" });
      const r = await fetch(meta.url);
      const doc = await r.json();
      return send(200, { doc, base: meta.url.replace(/doc\.json$/, "") }, "public, max-age=60");
    }
    return send(405, { error: "Metode tidak didukung" });
  } catch (e: any) {
    return send(400, { error: String(e?.message || e) });
  }
}
