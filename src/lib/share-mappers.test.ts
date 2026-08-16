import { describe, it, expect } from "vitest";
import { toShare, type ShareRow } from "@/lib/share-mappers";

// テスト用の行を作るヘルパー（必要な項目だけ上書き）
function row(over: Partial<ShareRow> = {}): ShareRow {
  return {
    id: "s1",
    name: "旅行2026",
    created_at: "2026-08-16T12:00:00.000Z",
    share_token: null,
    expires_at: null,
    password_hash: null,
    ...over,
  };
}

describe("toShare", () => {
  it("id / name / shareToken はそのまま移す", () => {
    const s = toShare(row({ share_token: "abc123" }));
    expect(s.id).toBe("s1");
    expect(s.name).toBe("旅行2026");
    expect(s.shareToken).toBe("abc123");
  });

  it("created_at を epoch(ms) に変換する", () => {
    const s = toShare(row({ created_at: "2026-08-16T12:00:00.000Z" }));
    expect(s.createdAt).toBe(Date.parse("2026-08-16T12:00:00.000Z"));
  });

  it("expires_at 未設定(null)は無期限=null", () => {
    expect(toShare(row({ expires_at: null })).expiresAt).toBeNull();
  });

  it("expires_at ありは epoch(ms) に変換する", () => {
    const s = toShare(row({ expires_at: "2027-01-01T00:00:00.000Z" }));
    expect(s.expiresAt).toBe(Date.parse("2027-01-01T00:00:00.000Z"));
  });

  it("password_hash の有無を hasPassword に落とす（ハッシュ自体は含めない）", () => {
    expect(toShare(row({ password_hash: null })).hasPassword).toBe(false);
    expect(toShare(row({ password_hash: "deadbeef" })).hasPassword).toBe(true);
    // 変換結果に生ハッシュが漏れていないこと
    expect(JSON.stringify(toShare(row({ password_hash: "deadbeef" })))).not.toContain(
      "deadbeef",
    );
  });

  it("share_token 未発行(null)は null のまま", () => {
    expect(toShare(row({ share_token: null })).shareToken).toBeNull();
  });
});
