import { defineConfig } from "vitest/config";
import path from "node:path";

// 純粋関数（RN 非依存）のユニットテスト用。node 環境で軽く回す。
// @/* エイリアスは tsconfig と揃える（src/* を指す）。
export default defineConfig({
  test: {
    environment: "node",
    include: ["src/**/*.test.ts"],
  },
  resolve: {
    alias: {
      "@": path.resolve(import.meta.dirname, "src"),
    },
  },
});
