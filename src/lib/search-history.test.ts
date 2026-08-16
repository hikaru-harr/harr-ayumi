import { describe, it, expect } from "vitest";
import { addRecent, removeRecent } from "@/lib/search-history";

describe("addRecent", () => {
  it("先頭に追加する", () => {
    expect(addRecent(["b"], "a")).toEqual(["a", "b"]);
  });

  it("前後空白を除去する／空は無視して元のまま", () => {
    expect(addRecent(["b"], "  a ")).toEqual(["a", "b"]);
    expect(addRecent(["b"], "   ")).toEqual(["b"]);
  });

  it("重複は先頭へ寄せる（二重に増やさない）", () => {
    expect(addRecent(["a", "b", "c"], "c")).toEqual(["c", "a", "b"]);
  });

  it("最大件数で打ち切る", () => {
    expect(addRecent(["1", "2", "3"], "x", 3)).toEqual(["x", "1", "2"]);
  });

  it("元の配列を破壊しない", () => {
    const src = ["a", "b"];
    addRecent(src, "c");
    expect(src).toEqual(["a", "b"]);
  });
});

describe("removeRecent", () => {
  it("指定語を取り除く", () => {
    expect(removeRecent(["a", "b", "c"], "b")).toEqual(["a", "c"]);
  });

  it("無い語では変化しない", () => {
    expect(removeRecent(["a"], "z")).toEqual(["a"]);
  });
});
