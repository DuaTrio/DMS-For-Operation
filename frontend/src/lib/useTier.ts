import { useEffect, useState } from "react";

const STEPS = [680, 860, 1180];
const read = () => STEPS.filter((w) => innerWidth > w).length;

/** Tingkat lebar layar: 0 ponsel, 1 tablet, 2 laptop kecil, 3 desktop. Batasnya sama dengan styles.css. */
export function useTier(): number {
  const [tier, setTier] = useState(read);
  useEffect(() => {
    const update = () => setTier(read());
    window.addEventListener("resize", update);
    return () => window.removeEventListener("resize", update);
  }, []);
  return tier;
}
