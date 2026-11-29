// Tautan pendek dengan lampiran: berkas + materi diunggah ke Vercel Blob lewat /api/share.
import { getFile, registerRemoteFiles, RemoteFile } from "./files";
import { Sheet, Workbook } from "./types";

const rid = () => {
  const b = crypto.getRandomValues(new Uint8Array(12));
  return Array.from(b, (x) => (x % 36).toString(36)).join("") + Date.now().toString(36).slice(-4);
};

function fileIdsOf(sheets: Sheet[]): string[] {
  const used = new Set<string>();
  for (const s of sheets) {
    if (s.bg?.imageId) used.add(s.bg.imageId);
    if (s.pitch?.bgImageId) used.add(s.pitch.bgImageId);
    s.floats?.forEach((f) => used.add(f.fileId));
    if (s.table) for (const k in s.table.style) s.table.style[k].att?.forEach((a) => used.add(a.id));
    for (const id in s.nodes) {
      const n = s.nodes[id];
      if (n.image) used.add(n.image.fileId);
      n.attachments?.forEach((a) => used.add(a.id));
      if (n.audio) used.add(n.audio.id);
    }
  }
  return [...used];
}

export async function uploadShare(wb: Workbook, sheetIds: string[] | null, onProgress: (done: number, total: number, label: string) => void): Promise<string> {
  const { upload } = await import("@vercel/blob/client");
  const sheets = sheetIds ? wb.sheets.filter((s) => sheetIds.includes(s.id)) : wb.sheets;
  const ids = fileIdsOf(sheets);
  const id = rid();
  const files: Record<string, { name: string; type: string; size: number }> = {};
  const total = ids.length + 1;
  let done = 0;
  for (const fid of ids) {
    const rec = await getFile(fid);
    if (!rec) {
      done++;
      continue;
    }
    onProgress(done, total, rec.name);
    await upload(`share/${id}/${fid}`, rec.blob, { access: "public", handleUploadUrl: "/api/share", contentType: rec.type || "application/octet-stream" });
    files[fid] = { name: rec.name, type: rec.type, size: rec.size };
    done++;
  }
  onProgress(done, total, "materi");
  const doc = JSON.stringify({ title: wb.title, activeId: sheets[0]?.id, sheets, files });
  await upload(`share/${id}/doc.json`, new Blob([doc], { type: "application/json" }), { access: "public", handleUploadUrl: "/api/share", contentType: "application/json" });
  onProgress(total, total, "selesai");
  return id;
}

/** Ambil materi dari tautan pendek; berkas didaftarkan agar diunduh hanya saat dibuka. */
export async function loadShare(id: string): Promise<any | null> {
  const r = await fetch("/api/share?id=" + encodeURIComponent(id));
  if (!r.ok) return null;
  const { doc, base } = await r.json();
  const map: Record<string, RemoteFile> = {};
  for (const [fid, f] of Object.entries<any>(doc.files || {})) map[fid] = { url: base + fid, name: f.name, type: f.type, size: f.size };
  registerRemoteFiles(map);
  return doc;
}
