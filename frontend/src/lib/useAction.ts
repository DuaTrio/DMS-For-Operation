import { useState } from "react";
import { errorText } from "../api";

/** Menjalankan aksi ke server dan menampung pesan berhasil atau gagalnya. */
export function useAction() {
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);

  async function run(action: () => Promise<string | void>): Promise<boolean> {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      setNotice((await action()) || "");
      return true;
    } catch (e) {
      setError(errorText(e));
      return false;
    } finally {
      setBusy(false);
    }
  }
  return { error, notice, busy, run };
}
