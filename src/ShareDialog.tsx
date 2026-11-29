import { useMemo, useState } from "react";
import { encodeView } from "./shareView";
import { Sheet, Workbook } from "./types";

export default function ShareDialog({ wb, sheet, onClose, onDone }: { wb: Workbook; sheet: Sheet; onClose(): void; onDone(msg: string): void }) {
  const [scope, setScope] = useState<"all" | "sheet">("all");
  const { hash, removed } = useMemo(() => encodeView(wb, scope === "all" ? null : [sheet.id]), [wb, sheet.id, scope]);
  const base = location.origin + location.pathname;
  const link = base + hash;
  const embedLink = base + "?embed=1" + hash;
  const code = `<iframe src="${embedLink}" width="100%" height="600" style="border:0;border-radius:12px" allowfullscreen loading="lazy"></iframe>`;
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
            Siapa pun yang membuka tautan ini langsung bisa melihat dan mempresentasikan materi, tanpa impor dan tanpa akun. Isi materi dibawa di dalam tautan, bukan disimpan di server.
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

          <label className="share-label">Tautan</label>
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
