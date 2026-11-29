import { useEffect, useState } from "react";
import Editor from "./Editor";
import Home from "./Home";
import { isEmbed, isViewHash, readViewHash } from "./shareView";
import Viewer from "./Viewer";
import { Workbook } from "./types";

export default function App() {
  const [doc, setDoc] = useState<Workbook | null>(null);
  const [view, setView] = useState<Workbook | null>(null);
  const [bad, setBad] = useState(false);
  const embed = isEmbed();
  useEffect(() => {
    const run = () => {
      if (!isViewHash(location.hash)) return;
      const wb = readViewHash(location.hash);
      setBad(!wb);
      setView(wb);
    };
    run();
    window.addEventListener("hashchange", run);
    return () => window.removeEventListener("hashchange", run);
  }, []);
  const leaveView = () => {
    history.replaceState(null, "", location.pathname);
    setView(null);
  };
  if (view) return <Viewer key={view.id} initial={view} embed={embed} onExit={leaveView} />;
  if (bad)
    return (
      <div className="viewer-bad">
        <p>Tautan ini tidak valid atau terpotong (mungkin dipotong oleh aplikasi chat).</p>
        <button className="btn primary" onClick={() => (history.replaceState(null, "", location.pathname), setBad(false))}>
          Buka Map It
        </button>
      </div>
    );
  return doc ? (
    <Editor key={doc.id} initial={doc} onBack={() => setDoc(null)} />
  ) : (
    <Home onOpen={setDoc} />
  );
}
