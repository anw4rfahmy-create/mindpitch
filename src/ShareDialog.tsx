import { useMemo, useState } from "react";
import { uploadShare } from "./shareRemote";
import { encodeView } from "./shareView";
import { Sheet, Workbook } from "./types";

// Unggah lampiran ke server (Vercel Blob) dimatikan agar tidak menghabiskan kuota; gunakan lampiran tautan.
const UPLOAD_ENABLED = false;

export default function ShareDialog({ wb, sheet, onClose, onDone }: { wb: Workbook; sheet: Sheet; onClose(): void; onDone(msg: string): void }) {
  const [scope, setScope] = useState<"all" | "sheet">("all");
  const { hash, removed } = useMemo(() => encodeView(wb, scope === "all" ? null : [sheet.id]), [wb, sheet.id, scope]);
  const base = location.origin + location.pathname;
  const link = base + hash;
  const embedLink = base + "?embed=1" + hash;
  const code = `<iframe src="${embedLink}" width="100%" height="600" style="border:0;border-radius:12px" allowfullscreen loading="lazy"></iframe>`;
  const [up, setUp] = useState<{ done: number; total: number; label: string } | null>(null);
  const [shortId, setShortId] = useState<string | null>(null);
  const [err, setErr] = useState("");
  const doUpload = async () => {
    setErr("");
    setShortId(null);
    setUp({ done: 0, total: 1, label: "" });
    try {
      const id = await uploadShare(wb, scope === "all" ? null : [sheet.id], (done, total, label) => setUp({ done, total, label }));
      setShortId(id);
    } catch (e: any) {
      setErr(String(e?.message || e));
    }
    setUp(null);
  };
  const sLink = shortId ? `${base}?s=${shortId}` : "";
  const sEmbed = shortId ? `${base}?embed=1&s=${shortId}` : "";
  const sCode = shortId ? `<iframe src="${sEmbed}" width="100%" height="600" style="border:0;border-radius:12px" allowfullscreen loading="lazy"></iframe>` : "";
  const kb = Math.round(link.length / 102.4) / 10;
  const long = link.length > 8000;

  const copy = async (text: string, msg: string) => {
    try {
      await navigator.clipboard.writeText(text);
      onDone(msg);
    } catch {
      window.prompt("Salin teks ini:", text);
    }
  };
  const canShare = typeof navigator.share === "function";

  return (
    <div className="modal-back" onPointerDown={onClose}>
      <div className="modal share-modal" onPointerDown={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <b>🔗 Bagikan</b>
          <div className="spacer" />
          <button className="btn small icon" onClick={onClose} aria-label="Tutup">
            ✕
          </button>
        </div>
        <div className="share-body">
          <p className="small muted">
            Siapa pun yang membuka tautan langsung bisa melihat dan mempresentasikan materi, tanpa impor dan tanpa akun. Isi materi dibawa di dalam tautan itu sendiri, tanpa server. Lampiran berupa tautan (Drive, YouTube) ikut terbawa; berkas yang diunggah ke perangkat tidak.
          </p>
          {wb.sheets.length > 1 && (
            <div className="seg">
              <button className={scope === "all" ? "on" : ""} onClick={() => setScope("all")}>
                Semua lembar ({wb.sheets.length})
              </button>
              <button className={scope === "sheet" ? "on" : ""} onClick={() => setScope("sheet")}>
                Lembar ini saja
              </button>
            </div>
          )}

          {UPLOAD_ENABLED ? (
          <div className="share-pro">
            <b>Tautan pendek + lampiran</b>
            <span className="small muted">
              Mengunggah materi dan semua lampiran/gambarnya ke server Map It, lalu membuat tautan pendek. Cocok untuk materi seperti Al-Qiyas yang punya lampiran PDF/PPT.
            </span>
            {!shortId && (
              <button className="btn primary" disabled={!!up} onClick={doUpload}>
                {up ? `Mengunggah ${up.done}/${up.total}… ${up.label}` : "Unggah & buat tautan pendek"}
              </button>
            )}
            {err && <div className="warn small">Gagal: {err}</div>}
            {shortId && (
              <>
                <input className="share-field" readOnly value={sLink} onFocus={(e) => e.currentTarget.select()} />
                <div className="share-row">
                  <button className="btn primary" onClick={() => copy(sLink, "Tautan disalin")}>Salin tautan</button>
                  <button className="btn" onClick={() => copy(sCode, "Kode sematan disalin")}>Salin kode sematan</button>
                  <button className="btn" onClick={() => copy(sEmbed, "Tautan sematan disalin")}>Salin tautan sematan</button>
                  <button className="btn" onClick={() => window.open(sLink, "_blank", "noopener")}>Coba buka</button>
                </div>
                <span className="small muted">Siapa pun yang memegang tautan ini dapat melihat materi dan lampirannya. Tautan tidak ikut berubah bila Anda mengedit.</span>
              </>
            )}
          </div>

          ) : (
            <div className="share-pro">
              <b>Lampiran file besar (PDF, PPT)</b>
              <span className="small muted">
                Unggah berkasnya ke Google Drive Anda (atur "siapa saja yang memiliki link"), lalu di jendela 📎 Lampiran pilih <b>🔗 Tambah tautan</b> dan tempel tautan Drive-nya. Tautan lampiran ikut terbawa di tautan Bagikan di bawah dan tampil sebagai pratinjau. Tidak memakai kuota Vercel.
              </span>
            </div>
          )}

          <label className="share-label">Tautan tanpa server (tanpa lampiran)</label>
          <input className="share-field" readOnly value={link} onFocus={(e) => e.currentTarget.select()} />
          <div className="share-row">
            <button className="btn primary" onClick={() => copy(link, "Tautan disalin")}>
              Salin tautan
            </button>
            {canShare && (
              <button className="btn" onClick={() => navigator.share({ title: wb.title, url: link }).catch(() => {})}>
                Bagikan…
              </button>
            )}
            <button className="btn" onClick={() => window.open(link, "_blank", "noopener")}>
              Coba buka
            </button>
          </div>

          <label className="share-label">Tempel di aplikasi lain (sematan)</label>
          <textarea className="share-field" readOnly rows={3} value={code} onFocus={(e) => e.currentTarget.select()} />
          <div className="share-row">
            <button className="btn" onClick={() => copy(code, "Kode sematan disalin")}>
              Salin kode sematan
            </button>
          </div>
          <p className="small muted">Untuk Notion, Google Sites, LMS, atau blog: tempel kode di blok HTML/embed, atau tempel tautan sematan saja:</p>
          <input className="share-field" readOnly value={embedLink} onFocus={(e) => e.currentTarget.select()} />
          <div className="share-row">
            <button className="btn small" onClick={() => copy(embedLink, "Tautan sematan disalin")}>
              Salin tautan sematan
            </button>
          </div>

          <div className="share-note small">
            <div>Ukuran tautan: ±{kb} KB.</div>
            {long && <div className="warn">Tautan cukup panjang; sebagian aplikasi chat bisa memotongnya. Bagikan per lembar, atau lewat sematan/email.</div>}
            {removed > 0 && <div className="warn">{removed} gambar/lampiran tidak ikut dibagikan (hanya teks, tabel, dan tata letak).</div>}
            <div>Tautan tidak bisa dicabut dan tidak ikut berubah bila Anda mengedit; untuk versi baru, buat tautan baru.</div>
          </div>
        </div>
      </div>
    </div>
  );
}
