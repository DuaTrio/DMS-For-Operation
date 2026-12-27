import { RefObject, useLayoutEffect } from "react";

/** Menempatkan popover dekat pemicunya dan menjaganya tetap di dalam layar, termasuk saat digulir atau isinya berubah. */
export function useFloating(anchor: RefObject<HTMLElement | null>, box: RefObject<HTMLElement | null>, open: boolean, align: "left" | "right" = "left") {
  useLayoutEffect(() => {
    if (!open || !anchor.current || !box.current) return;
    const place = () => {
      const at = anchor.current?.getBoundingClientRect(), el = box.current;
      if (!at || !el) return;
      const width = el.offsetWidth, height = el.offsetHeight;
      const left = align === "right" ? at.right - width : at.left;
      const below = at.bottom + 6 + height <= innerHeight - 8, above = at.top - 6 - height >= 8;
      el.style.left = `${Math.max(12, Math.min(left, innerWidth - 12 - width))}px`;
      el.style.top = `${below ? at.bottom + 6 : above ? at.top - 6 - height : Math.max(8, innerHeight - 8 - height)}px`;
    };
    place();
    const resized = new ResizeObserver(place);
    resized.observe(box.current);
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    return () => {
      resized.disconnect();
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
    };
  }, [anchor, box, open, align]);
}
