import { describe, it, expect } from "vitest";
import { pushEntry, errMsg, type LogEntry } from "@/lib/logger";

const entry = (msg: string): LogEntry => ({
  t: 0,
  level: "info",
  tag: "t",
  msg,
});

describe("pushEntry", () => {
  it("新しいものを先頭に足す", () => {
    const out = pushEntry([entry("a")], entry("b"));
    expect(out.map((e) => e.msg)).toEqual(["b", "a"]);
  });

  it("最大件数で切り詰める（古いものが落ちる）", () => {
    const out = pushEntry([entry("1"), entry("2")], entry("3"), 2);
    expect(out.map((e) => e.msg)).toEqual(["3", "1"]);
  });

  it("元の配列を破壊しない", () => {
    const src = [entry("a")];
    pushEntry(src, entry("b"));
    expect(src.map((e) => e.msg)).toEqual(["a"]);
  });
});

describe("errMsg", () => {
  it("Error は message を返す", () => {
    expect(errMsg(new Error("boom"))).toBe("boom");
  });
  it("message を持つオブジェクトも拾う", () => {
    expect(errMsg({ message: "x" })).toBe("x");
  });
  it("それ以外は文字列化", () => {
    expect(errMsg("plain")).toBe("plain");
    expect(errMsg(42)).toBe("42");
  });
});
