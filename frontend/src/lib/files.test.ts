import { describe, expect, it } from "vitest";
import { clientRef, formatSize, pool } from "./files";

const picked = (path: string, size = 3) => ({ path, file: { size, lastModified: 5 } as File });

describe("clientRef", () => {
  it("sama untuk file yang sama, beda untuk path atau ukuran berbeda, dan maksimal 100 karakter", () => {
    expect(clientRef(picked("a/b.csv"))).toBe(clientRef(picked("a/b.csv")));
    expect(clientRef(picked("a/b.csv"))).not.toBe(clientRef(picked("a/c.csv")));
    expect(clientRef(picked("a/b.csv"))).not.toBe(clientRef(picked("a/b.csv", 4)));
    expect(clientRef(picked("x".repeat(900))).length).toBeLessThanOrEqual(100);
  });
});

it("formatSize", () => {
  expect([formatSize(12), formatSize(2048), formatSize(5 * 1024 ** 2)]).toEqual(["12 B", "2 KB", "5.0 MB"]);
});

it("pool menjalankan semua tugas tanpa melebihi batas", async () => {
  let active = 0, peak = 0;
  const done: number[] = [];
  await pool([1, 2, 3, 4, 5, 6, 7], 3, async (n) => {
    peak = Math.max(peak, ++active);
    await new Promise((r) => setTimeout(r, 2));
    done.push(n);
    active--;
  });
  expect(done.length).toBe(7);
  expect(peak).toBe(3);
});
