import { describe, it, expect } from "vitest";
import {
  parseExifDate,
  monthTitle,
  chunk,
  statusRank,
  buildSections,
  matchesQuery,
  filterPhotos,
  COLUMNS,
  type Photo,
} from "@/lib/timeline";

// テスト用の Photo を作るヘルパー（必要な項目だけ指定）
function photo(over: Partial<Photo> & Pick<Photo, "id">): Photo {
  return {
    uri: "u",
    type: "image",
    originalName: null,
    takenAt: 0,
    status: "done",
    tags: [],
    ...over,
  };
}

describe("parseExifDate", () => {
  it("EXIF文字列をローカル時刻のepochに変換する", () => {
    // ローカルTZ依存を避けるため、同じ引数のDateと突き合わせる
    const expected = new Date(2026, 7, 16, 13, 5, 9).getTime();
    expect(parseExifDate("2026:08:16 13:05:09")).toBe(expected);
  });

  it("末尾に余分な文字があっても先頭一致で解釈する", () => {
    const expected = new Date(2020, 0, 1, 0, 0, 0).getTime();
    expect(parseExifDate("2020:01:01 00:00:00.123")).toBe(expected);
  });

  it("null / undefined / 空文字は null", () => {
    expect(parseExifDate(null)).toBeNull();
    expect(parseExifDate(undefined)).toBeNull();
    expect(parseExifDate("")).toBeNull();
  });

  it("フォーマット不一致は null", () => {
    expect(parseExifDate("2026-08-16 13:05:09")).toBeNull(); // ハイフン区切り
    expect(parseExifDate("not a date")).toBeNull();
  });
});

describe("monthTitle", () => {
  it("epochを「YYYY年M月」にする（月は0埋めしない）", () => {
    const t = new Date(2026, 0, 5).getTime(); // 1月
    expect(monthTitle(t)).toBe("2026年1月");
  });

  it("12月も正しく出す", () => {
    const t = new Date(2025, 11, 31).getTime();
    expect(monthTitle(t)).toBe("2025年12月");
  });
});

describe("chunk", () => {
  it("size ごとに分割する", () => {
    expect(chunk([1, 2, 3, 4, 5], 2)).toEqual([[1, 2], [3, 4], [5]]);
  });

  it("割り切れる場合", () => {
    expect(chunk([1, 2, 3, 4], 2)).toEqual([[1, 2], [3, 4]]);
  });

  it("空配列は空配列", () => {
    expect(chunk([], 3)).toEqual([]);
  });
});

describe("statusRank", () => {
  it("failed < uploading < done の順位", () => {
    expect(statusRank("failed")).toBe(0);
    expect(statusRank("uploading")).toBe(1);
    expect(statusRank("done")).toBe(2);
  });
});

describe("buildSections", () => {
  const jan = (day: number) => new Date(2026, 0, day).getTime();
  const feb = (day: number) => new Date(2026, 1, day).getTime();

  it("月ごとにまとめ、各月をCOLUMNS枚ずつの行に割る", () => {
    // 1月に4枚 → 3枚+1枚の2行になるはず
    const photos = [1, 2, 3, 4].map((d) =>
      photo({ id: `p${d}`, takenAt: jan(d) }),
    );
    const sections = buildSections(photos);
    expect(sections).toHaveLength(1);
    expect(sections[0].title).toBe("2026年1月");
    expect(sections[0].data.map((row) => row.length)).toEqual([COLUMNS, 1]);
  });

  it("月をまたぐと別セクションになり、出現順（新しい月が先）を保つ", () => {
    const photos = [
      photo({ id: "b", takenAt: feb(1) }),
      photo({ id: "a", takenAt: jan(1) }),
    ];
    const titles = buildSections(photos).map((s) => s.title);
    expect(titles).toEqual(["2026年2月", "2026年1月"]);
  });

  it("同一セクション内は failed→uploading→done、同状態は新しい順", () => {
    const photos = [
      photo({ id: "done-old", takenAt: jan(1), status: "done" }),
      photo({ id: "done-new", takenAt: jan(20), status: "done" }),
      photo({ id: "failed", takenAt: jan(5), status: "failed" }),
      photo({ id: "uploading", takenAt: jan(3), status: "uploading" }),
    ];
    const ids = buildSections(photos)[0].data.flat().map((p) => p.id);
    expect(ids).toEqual(["failed", "uploading", "done-new", "done-old"]);
  });

  it("入力を破壊的に並べ替えない（sortはコピーに対して行う）", () => {
    const photos = [
      photo({ id: "x", takenAt: jan(1), status: "done" }),
      photo({ id: "y", takenAt: jan(2), status: "failed" }),
    ];
    const before = photos.map((p) => p.id);
    buildSections(photos);
    expect(photos.map((p) => p.id)).toEqual(before);
  });

  it("空配列は空セクション", () => {
    expect(buildSections([])).toEqual([]);
  });
});

describe("matchesQuery", () => {
  const p = photo({ id: "a", tags: ["旅行", "海"], originalName: "Trip.JPG" });

  it("空クエリは常に一致", () => {
    expect(matchesQuery(p, "")).toBe(true);
    expect(matchesQuery(p, "   ")).toBe(true);
  });

  it("タグの部分一致（大文字小文字無視）", () => {
    expect(matchesQuery(p, "旅")).toBe(true);
    expect(matchesQuery(p, "海")).toBe(true);
  });

  it("ファイル名の部分一致（大文字小文字無視）", () => {
    expect(matchesQuery(p, "trip")).toBe(true);
    expect(matchesQuery(p, "TRIP")).toBe(true);
  });

  it("前後空白は無視して一致", () => {
    expect(matchesQuery(p, "  海 ")).toBe(true);
  });

  it("一致しないクエリは false", () => {
    expect(matchesQuery(p, "山")).toBe(false);
  });

  it("originalName が null でもタグで一致する/しない", () => {
    const q = photo({ id: "b", tags: ["家族"], originalName: null });
    expect(matchesQuery(q, "家族")).toBe(true);
    expect(matchesQuery(q, "友人")).toBe(false);
  });
});

describe("filterPhotos", () => {
  const list = [
    photo({ id: "1", tags: ["旅行"] }),
    photo({ id: "2", tags: ["料理"] }),
    photo({ id: "3", tags: ["旅行", "海"] }),
  ];

  it("空クエリは同じ配列（参照そのまま）を返す", () => {
    expect(filterPhotos(list, "")).toBe(list);
  });

  it("クエリで絞り込む", () => {
    expect(filterPhotos(list, "旅行").map((p) => p.id)).toEqual(["1", "3"]);
  });

  it("一致なしは空配列", () => {
    expect(filterPhotos(list, "存在しない")).toEqual([]);
  });
});
