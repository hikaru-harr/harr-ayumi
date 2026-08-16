import { describe, it, expect } from "vitest";
import { editTagAt, removeTagAt, appendTag } from "@/lib/tags";

describe("editTagAt", () => {
  it("指定 index だけを置き換える", () => {
    expect(editTagAt(["旅行", "家族", "海"], 1, "友人")).toEqual([
      "旅行",
      "友人",
      "海",
    ]);
  });

  it("範囲外の index では変化しない", () => {
    expect(editTagAt(["a", "b"], 5, "x")).toEqual(["a", "b"]);
  });

  it("元の配列を破壊しない", () => {
    const src = ["a", "b"];
    editTagAt(src, 0, "z");
    expect(src).toEqual(["a", "b"]);
  });
});

describe("removeTagAt", () => {
  it("指定 index を取り除く", () => {
    expect(removeTagAt(["a", "b", "c"], 1)).toEqual(["a", "c"]);
  });

  it("範囲外の index では変化しない", () => {
    expect(removeTagAt(["a", "b"], 9)).toEqual(["a", "b"]);
  });

  it("元の配列を破壊しない", () => {
    const src = ["a", "b"];
    removeTagAt(src, 0);
    expect(src).toEqual(["a", "b"]);
  });
});

describe("appendTag", () => {
  it("前後空白を除去して1件追加する", () => {
    expect(appendTag(["旅行"], "  家族  ")).toEqual(["旅行", "家族"]);
  });

  it("空文字・空白のみは追加しない（元の配列のまま）", () => {
    expect(appendTag(["a"], "")).toEqual(["a"]);
    expect(appendTag(["a"], "   ")).toEqual(["a"]);
  });

  it("空配列にも追加できる", () => {
    expect(appendTag([], "初")).toEqual(["初"]);
  });

  it("追加時は元の配列を破壊しない", () => {
    const src = ["a"];
    appendTag(src, "b");
    expect(src).toEqual(["a"]);
  });
});
