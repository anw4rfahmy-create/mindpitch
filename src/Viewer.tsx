import { useEffect, useMemo, useRef, useState } from "react";
import Canvas, { CanvasHandle } from "./Canvas";
import { defaultExportOpts, renderSvg } from "./exportRender";
import { ensureFonts } from "./fonts";
import { computeLayout } from "./layout";
import MapPresenter from "./MapPresenter";
import AttachmentViewer from "./AttachmentViewer";
import { getFile, putFile } from "./files";
import { updateNode, usedFileIds } from "./model";
import PitchPanel from "./PitchPanel";
import { saveDoc } from "./storage";
import TablePresenter from "./TablePresenter";
import { Sheet, Workbook } from "./types";
import VennPresenter from "./VennPresenter";

const noop = () => {};

function StaticSheet({ sheet }: { sheet: Sheet }) {
  const [svg, setSvg] = useState("");
  useEffect(() => {
    let dead = false;
    renderSvg(sheet, { ...defaultExportOpts(), format: "svg" }).then((s) => !dead && setSvg(s));
    return () => {
      dead = true;
    };
  }, [sheet]);
  return <div className="view-static" dangerouslySetInnerHTML={{ __html: svg }} />;
}

/** Mode lihat: membuka materi dari tautan tanpa impor. Tidak disimpan kecuali pengguna memilih. */
export default function Viewer({ initial, embed, onExit }: { initial: Workbook; embed: boolean; onExit(): void }) {
  const [wb, setWb] = useState(initial);
  const [sheetId, setSheetId] = useState(initial.activeId);
  const sheet = wb.sheets.find((s) => s.id === sheetId) ?? wb.sheets[0];
  const [mode, setMode] = useState<null | "pitch" | "peta" | "table" | "venn">(null);
  const [saved, setSaved] = useState(false);
  const [attFor, setAttFor] = useState<string | null>(null);
  const [tick, setTick] = useState(0);
  const cv = useRef<CanvasHandle>(null);
  const [fitKey, setFitKey] = useState(0);

  useEffect(() => {
    const ids = new Set<string>();
    wb.sheets.forEach((s) => {
      ids.add(s.font);
      Object.values(s.nodes).forEach((n) => n.font && ids.add(n.font));
    });
    ensureFonts([...ids]).then(() => setTick((n) => n + 1));
  }, []);
  useEffect(() => setFitKey((k) => k + 1), [sheetId]);

  const layout = useMemo(() => (sheet.table || sheet.venn ? null : computeLayout(sheet)), [sheet, tick]);
  const isMap = !sheet.table && !sheet.venn;
  const applySheet = (fn: (s: Sheet) => Sheet) => setWb((w) => ({ ...w, sheets: w.sheets.map((s) => (s.id === sheet.id ? fn(s) : s)) }));

  const copyHere = async () => {
    // berkas dari tautan pendek ikut disalin ke perangkat
    for (const fid of usedFileIds(wb)) {
      const f = await getFile(fid).catch(() => undefined);
      if (f) await putFile(wb.id, f.blob, f.name, f.type, fid);
    }
    await saveDoc({ ...wb, id: wb.id, updatedAt: Date.now(), createdAt: Date.now() });
    setSaved(true);
  };
  const openFull = () => {
    const u = new URL(location.href);
    u.searchParams.delete("embed");
    window.open(u.toString(), "_blank", "noopener");
  };

  return (
    <div className="viewer">
      <header className="viewer-top">
        <b className="viewer-title">{wb.title}</b>
        <div className="spacer" />
        {isMap && (
          <button className="btn small" onClick={() => setMode("peta")} title="Peta terbuka bertahap, kamera mengikuti topik">
            🧭 <span className="hide-sm">Presentasi Peta</span>
          </button>
        )}
        <button className="btn small primary" onClick={() => setMode(isMap ? "pitch" : sheet.table ? "table" : "venn")}>
          ▶ <span className="hide-sm">Presentasi</span>
        </button>
        {embed ? (
          <button className="btn small" onClick={openFull} title="Buka di tab baru dengan Map It penuh">
            ↗ <span className="hide-sm">Buka penuh</span>
          </button>
        ) : (
          <>
            <button className="btn small" onClick={copyHere} disabled={saved} title="Simpan salinan materi ini di perangkat Anda agar bisa diedit">
              {saved ? "✓ Tersimpan" : "💾 Simpan salinan"}
            </button>
            <button className="btn small" onClick={onExit}>
              {saved ? "Buka Map It" : "Tutup"}
            </button>
          </>
        )}
      </header>

      <main className="viewer-body">
        {isMap && layout ? (
          <>
            <Canvas
              ref={cv}
              sheet={sheet}
              layout={layout}
              selectedId={null}
              selFloat={null}
              editingId={null}
              fitKey={fitKey}
              multiIds={[]}
              multiMode={false}
              onSelect={noop}
              onSelectFloat={noop}
              onStartEdit={noop}
              onCommitEdit={noop}
              onCancelEdit={noop}
              onMove={noop}
              onToggleCollapse={(id: string) => applySheet((s) => ({ ...s, nodes: updateNode(s.nodes, id, { collapsed: !s.nodes[id].collapsed }) }))}
              onFloatChange={noop}
              onOpenAttachments={setAttFor}
            />
          </>
        ) : (
          <StaticSheet sheet={sheet} />
        )}
      </main>

      {wb.sheets.length > 1 && (
        <nav className="viewer-tabs">
          {wb.sheets.map((s) => (
            <button key={s.id} className={"viewer-tab" + (s.id === sheet.id ? " on" : "")} onClick={() => setSheetId(s.id)}>
              {s.title}
            </button>
          ))}
        </nav>
      )}
      <div className="viewer-credit">Map It by Anwar · mode lihat</div>

      {attFor && sheet.nodes[attFor] && <AttachmentViewer title={sheet.nodes[attFor].text.split("\n")[0].slice(0, 40)} items={sheet.nodes[attFor].attachments ?? []} onClose={() => setAttFor(null)} />}
      {mode === "pitch" && <PitchPanel wb={wb} sheet={sheet} startId={null} applySheet={applySheet as any} onAttach={setAttFor} onClose={() => setMode(null)} />}
      {mode === "peta" && <MapPresenter sheet={sheet} onClose={() => setMode(null)} onAttach={setAttFor} />}
      {mode === "table" && <TablePresenter sheet={sheet} onClose={() => setMode(null)} />}
      {mode === "venn" && <VennPresenter sheet={sheet} onClose={() => setMode(null)} />}
    </div>
  );
}
