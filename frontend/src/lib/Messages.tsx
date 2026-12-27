import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import Icon from "../components/Icon";
import { Note } from "../components/ui";

/** Kegagalan menetap di halaman; keberhasilan cukup muncul sebentar di sudut layar. */
export default function Messages({ error, notice }: { error: string; notice: string }) {
  const [shown, setShown] = useState("");
  useEffect(() => {
    setShown(notice);
    if (!notice) return;
    const timer = setTimeout(() => setShown(""), 5000);
    return () => clearTimeout(timer);
  }, [notice]);
  return (
    <>
      {error && <Note tone="bad" icon="stop">{error}</Note>}
      {createPortal(<div role="status">{shown && <div className="toast"><Icon name="ok" /><span>{shown}</span></div>}</div>, document.body)}
    </>
  );
}
