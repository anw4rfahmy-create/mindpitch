// Tautan Bagikan: isi materi dibawa di dalam tautan itu sendiri (#view=...), tanpa server.
import { deflateSync, inflateSync, strFromU8, strToU8 } from "fflate";
import { normalizeWorkbook, uid } from "./model";
import { readShareHash } from "./shareLink";
import { Sheet, Workbook } from "./types";

const b64url = (u: Uint8Array) => {
  let s = "";
  for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000));
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
};
const unb64url = (t: string) => {
  const b = t.replace(/-/g, "+").replace(/_/g, "/");
  return Uint8Array.from(atob(b + "=".repeat((4 - (b.length % 4)) % 4)), (c) => c.charCodeAt(0));
};

/** Salinan tanpa berkas biner (gambar, lampiran, audio) karena berkas itu hanya ada di perangkat pembuat. */
export function stripFiles(sheets: Sheet[]): { sheets: Sheet[]; removed: number } {
  let removed = 0;
  const out = (JSON.parse(JSON.stringify(sheets)) as Sheet[]).map((s) => {
    if (s.bg?.imageId) (removed++, (s.bg.imageId = undefined));
    if (s.pitch?.bgImageId) (removed++, (s.pitch.bgImageId = undefined));
    if (s.floats?.length) (removed += s.floats.length, (s.floats = []));
    const keepLinks = (l: any[]) => l.filter((a) => a.url);
    if (s.table)
      for (const k in s.table.style) {
        const l = s.table.style[k].att;
        if (!l?.length) continue;
        const kept = keepLinks(l);
        removed += l.length - kept.length;
        if (kept.length) s.table.style[k].att = kept;
        else delete s.table.style[k].att;
      }
    for (const id in s.nodes) {
      const n = s.nodes[id];
      if (n.image) (removed++, delete n.image);
      if (n.attachments?.length) {
        const kept = keepLinks(n.attachments);
        removed += n.attachments.length - kept.length;
        if (kept.length) n.attachments = kept;
        else delete n.attachments;
      }
      if (n.audio) (removed++, delete n.audio);
    }
    return s;
  });
  return { sheets: out, removed };
}

export function encodeView(wb: Workbook, sheetIds: string[] | null): { hash: string; removed: number } {
  const picked = sheetIds ? wb.sheets.filter((s) => sheetIds.includes(s.id)) : wb.sheets;
  const { sheets, removed } = stripFiles(picked);
  const slim = { title: wb.title, activeId: sheets[0]?.id, sheets };
  const bytes = deflateSync(strToU8(JSON.stringify(slim)), { level: 9 });
  return { hash: "#view=" + b64url(bytes), removed };
}

/** Baca `#view=` (atau `#import=` dari konektor); kembalikan berkas siap lihat atau null. */
export function readViewHash(hash: string): Workbook | null {
  const m = /^#view=([A-Za-z0-9_-]+)$/.exec(hash);
  if (!m) return hash.startsWith("#import=") ? readShareHash(hash) : null;
  try {
    const raw = JSON.parse(strFromU8(inflateSync(unb64url(m[1]), { size: 20_000_000 } as any)));
    const wb = normalizeWorkbook({ ...raw, id: uid() });
    return wb;
  } catch {
    return null;
  }
}

export const isViewHash = (h: string) => h.startsWith("#view=") || h.startsWith("#import=");
export const isEmbed = () => new URLSearchParams(location.search).has("embed");
