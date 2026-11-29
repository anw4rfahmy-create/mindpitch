import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { uid } from "./model";
import { Attachment } from "./types";
import { MAX_FILE_BYTES, downloadStored, getFile, kindOf, urlOfAsync } from "./files";

const PdfView = lazy(() => import("./PdfView"));

interface Props {
  title: string;
  items: Attachment[];
  startId?: string;
  onAdd?(files: File[]): void;
  onAddLink?(att: Attachment): void;
  onRemove?(id: string): void;
  onClose(): void;
}

const ICON: Record<string, string> = { image: "🖼", pdf: "📕", ppt: "📊", doc: "📄", sheet: "📈", audio: "🎵", video: "🎬", other: "📎" };
/** Ubah tautan Drive/Docs/YouTube menjadi alamat sematan; null bila tidak bisa disematkan. */
export function embedUrl(u: string): string | null {
  try {
    const x = new URL(u);
    const h = x.hostname.replace(/^www\./, "");
    if (h === "drive.google.com") {
      const m = /\/file\/d\/([\w-]+)/.exec(x.pathname) || /\/folders\/([\w-]+)/.exec(x.pathname);
      if (m && x.pathname.includes("/folders/")) return `https://drive.google.com/embeddedfolderview?id=${m[1]}#list`;
      const id = m?.[1] || x.searchParams.get("id");
      return id ? `https://drive.google.com/file/d/${id}/preview` : null;
    }
    if (h === "docs.google.com") {
      const m = /^\/(document|presentation|spreadsheets)\/d\/([\w-]+)/.exec(x.pathname);
      if (!m) return null;
      return m[1] === "presentation" ? `https://docs.google.com/presentation/d/${m[2]}/embed` : `https://docs.google.com/${m[1]}/d/${m[2]}/preview`;
    }
    if (h === "youtube.com" || h === "m.youtube.com") {
      const id = x.searchParams.get("v");
      return id ? `https://www.youtube.com/embed/${id}` : null;
    }
    if (h === "youtu.be") return x.pathname.length > 1 ? `https://www.youtube.com/embed/${x.pathname.slice(1)}` : null;
  } catch {}
  return null;
}
const hostOf = (u: string) => {
  try {
    return new URL(u).hostname.replace(/^www\./, "");
  } catch {
    return u;
  }
};
const fmt = (n: number) => (n > 1048576 ? (n / 1048576).toFixed(1) + " MB" : Math.max(1, Math.round(n / 1024)) + " KB");

export default function AttachmentViewer({ title, items, startId, onAdd, onAddLink, onRemove, onClose }: Props) {
  const [adding, setAdding] = useState(false);
  const [lkName, setLkName] = useState("");
  const [lkUrl, setLkUrl] = useState("");
  const [cur, setCur] = useState<string | undefined>(startId ?? items[0]?.id);
  const [url, setUrl] = useState<string>();
  const [pdfFail, setPdfFail] = useState(false);
  const att = items.find((a) => a.id === cur) ?? items[0];

  // pembatas daftar berkas ↔ pratinjau yang bisa digeser (disimpan)
  const body = useRef<HTMLDivElement>(null);
  const [listPx, setListPx] = useState<number | null>(() => {
    try {
      const v = Number(localStorage.getItem("mapit-attlist"));
      return v > 0 ? v : null;
    } catch {
      return null;
    }
  });
  const startResize = (e: React.PointerEvent) => {
    e.preventDefault();
    const el = body.current!;
    const stacked = getComputedStyle(el).flexDirection === "column";
    const move = (ev: PointerEvent) => {
      const r = el.getBoundingClientRect();
      const total = stacked ? r.height : r.width;
      const pos = stacked ? ev.clientY - r.top : ev.clientX - r.left;
      setListPx(Math.round(Math.min(total - 120, Math.max(stacked ? 56 : 120, pos))));
    };
    const up = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      setListPx((v) => {
        try {
          if (v) localStorage.setItem("mapit-attlist", String(v));
        } catch {}
        return v;
      });
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  };

  useEffect(() => {
    if (!items.find((a) => a.id === cur)) setCur(items[0]?.id);
  }, [items, cur]);

  useEffect(() => {
    setUrl(undefined);
    setPdfFail(false);
    if (att && !att.url) urlOfAsync(att.id).then(setUrl);
  }, [att?.id]);

  const kind = att ? kindOf(att.mime, att.name) : "other";

  const download = async () => {
    if (!att) return;
    const f = await getFile(att.id);
    if (f) downloadStored({ blob: f.blob, name: att.name });
  };

  return (
    <div className="modal-back" onPointerDown={onClose}>
      <div className="modal attach-modal" onPointerDown={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <b>Lampiran — {title}</b>
          <div className="spacer" />
          {onAddLink && (
            <button className="btn small" onClick={() => setAdding((v) => !v)} title="Lampirkan tautan (Google Drive, YouTube, dll.) tanpa mengunggah berkas">
              🔗 Tambah tautan
            </button>
          )}
          <label className="btn small" hidden={!onAdd} style={onAdd ? undefined : { display: "none" }}>
            ＋ Tambah berkas
            <input
              type="file"
              multiple
              hidden
              accept="image/*,.pdf,.ppt,.pptx,.doc,.docx,.xls,.xlsx,.txt,audio/*,video/*"
              onChange={(e) => {
                const fs = Array.from(e.target.files ?? []);
                e.target.value = "";
                const ok = fs.filter((f) => f.size <= MAX_FILE_BYTES);
                if (ok.length < fs.length) alert("Berkas di atas 60 MB dilewati.");
                if (ok.length) onAdd?.(ok);
              }}
            />
          </label>
          <button className="btn icon small" onClick={onClose}>
            ✕
          </button>
        </div>
        {adding && onAddLink && (
          <form
            className="attach-linkform"
            onSubmit={(e) => {
              e.preventDefault();
              let u = lkUrl.trim();
              if (!u) return;
              if (!/^https?:\/\//i.test(u)) u = "https://" + u;
              try {
                new URL(u);
              } catch {
                return alert("Tautan tidak valid.");
              }
              const a: Attachment = { id: uid(), name: lkName.trim() || hostOf(u), mime: "link", size: 0, url: u };
              onAddLink(a);
              setCur(a.id);
              setLkName("");
              setLkUrl("");
              setAdding(false);
            }}
          >
            <input placeholder="Nama (opsional), mis. Kitab Fathul Qorib bab 1" value={lkName} onChange={(e) => setLkName(e.target.value)} />
            <input placeholder="Tempel tautan Google Drive / YouTube / situs…" value={lkUrl} onChange={(e) => setLkUrl(e.target.value)} autoFocus />
            <button className="btn primary small" type="submit">Tambah</button>
          </form>
        )}
        <div className="attach-body" ref={body} style={listPx ? ({ "--lp": listPx + "px" } as React.CSSProperties) : undefined}>
          <div className="attach-list">
            {items.length === 0 && <p className="muted small pad">Belum ada lampiran. Tambahkan gambar, PDF, PPT, atau berkas lain.</p>}
            {items.map((a) => (
              <div key={a.id} className={"attach-item" + (a.id === att?.id ? " on" : "")} onClick={() => setCur(a.id)}>
                <span>{a.url ? "🔗" : ICON[kindOf(a.mime, a.name)]}</span>
                <div className="grow">
                  <div className="an">{a.name}</div>
                  <div className="muted small">{a.url ? hostOf(a.url) : fmt(a.size)}</div>
                </div>
                {onRemove && (
                  <button
                    className="btn icon small"
                    title="Hapus"
                    onClick={(e) => {
                      e.stopPropagation();
                      onRemove(a.id);
                    }}
                  >
                    🗑
                  </button>
                )}
              </div>
            ))}
          </div>
          <div className="attach-split" onPointerDown={startResize} onDoubleClick={() => (setListPx(null), localStorage.removeItem("mapit-attlist"))} title="Geser untuk mengatur ukuran (klik dua kali: kembali ke bawaan)" role="separator" />
          <div className="attach-preview">
            {!att && <div className="muted">Pilih lampiran untuk dilihat</div>}
            {att?.url && (
              <>
                {embedUrl(att.url) ? (
                  <iframe className="attach-frame" src={embedUrl(att.url)!} allow="fullscreen; autoplay" allowFullScreen sandbox="allow-scripts allow-same-origin allow-popups allow-presentation" title={att.name} />
                ) : (
                  <div className="center-note">
                    <div style={{ fontSize: 54 }}>🔗</div>
                    <b>{att.name}</b>
                    <p className="muted small">{hostOf(att.url)}<br />Tautan ini dibuka di tab baru.</p>
                  </div>
                )}
                <a className="btn small dl" href={att.url} target="_blank" rel="noopener noreferrer">↗ Buka di tab baru</a>
              </>
            )}
            {att && !att.url && !url && <div className="muted">Memuat…</div>}
            {att && !att.url && url && kind === "image" && <img src={url} alt={att.name} />}
            {att && !att.url && url && kind === "pdf" && !pdfFail && (
              <Suspense fallback={<div className="muted">Memuat…</div>}>
                <PdfView url={url} onFail={() => setPdfFail(true)} />
              </Suspense>
            )}
            {att && !att.url && url && kind === "pdf" && pdfFail && (
              <div className="center-note">
                <div style={{ fontSize: 54 }}>{ICON.pdf}</div>
                <b>{att.name}</b>
                <p className="muted small">PDF tidak dapat ditampilkan di sini.</p>
                <button className="btn primary" onClick={download}>⬇ Unduh / Buka</button>
              </div>
            )}
            {att && !att.url && url && kind === "video" && <video src={url} controls />}
            {att && !att.url && url && kind === "audio" && <audio src={url} controls />}
            {att && !att.url && url && !["image", "pdf", "video", "audio"].includes(kind) && (
              <div className="center-note">
                <div style={{ fontSize: 54 }}>{ICON[kind]}</div>
                <b>{att.name}</b>
                <p className="muted small">
                  {kind === "ppt" ? "Presentasi PowerPoint tidak bisa ditampilkan langsung di peramban." : "Berkas ini dibuka dengan aplikasi lain."}
                  <br />
                  Unduh lalu buka dengan aplikasinya.
                </p>
                <button className="btn primary" onClick={download}>
                  ⬇ Unduh / Buka
                </button>
              </div>
            )}
            {att && !att.url && url && ["image"].includes(kind) && (
              <button className="btn small dl" onClick={download}>
                ⬇ Unduh
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
