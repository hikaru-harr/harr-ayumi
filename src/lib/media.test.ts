import { describe, it, expect } from "vitest";
import { guessExt, type UploadInput } from "@/lib/media";

function input(over: Partial<UploadInput>): UploadInput {
  return {
    uri: "file://x",
    type: "image",
    originalName: null,
    takenAt: 0,
    ...over,
  };
}

describe("guessExt", () => {
  it("元ファイル名の拡張子を小文字で返す", () => {
    expect(guessExt(input({ originalName: "IMG_0001.JPG" }))).toBe("jpg");
    expect(guessExt(input({ originalName: "clip.MP4", type: "video" }))).toBe(
      "mp4",
    );
  });

  it("複数ドットは最後の拡張子を採用する", () => {
    expect(guessExt(input({ originalName: "my.photo.final.png" }))).toBe("png");
  });

  it("拡張子なしのファイル名は種別から推定（image→jpg）", () => {
    expect(guessExt(input({ originalName: "noext", type: "image" }))).toBe(
      "jpg",
    );
  });

  it("ファイル名が null のとき種別から推定（video→mp4）", () => {
    expect(guessExt(input({ originalName: null, type: "video" }))).toBe("mp4");
    expect(guessExt(input({ originalName: null, type: "image" }))).toBe("jpg");
  });
});
