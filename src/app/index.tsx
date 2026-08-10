import {
  View,
  StyleSheet,
  Pressable,
  Text,
  SectionList,
  ActivityIndicator,
  useWindowDimensions,
} from "react-native";
import { useState } from "react";
import { router } from "expo-router";
import { Image } from "expo-image";
import * as ImagePicker from "expo-image-picker";

const GAP = 2; // セル間・外周の余白
const COLUMNS = 3;

type Photo = {
  id: string;
  uri: string;
  type: "image" | "video";
  takenAt: number; // 撮影日(EXIF)。取得できなければ追加日にフォールバック
  status: "uploading" | "done" | "failed";
};

type Section = { title: string; data: Photo[][] };

// EXIF の "YYYY:MM:DD HH:MM:SS" を epoch(ms) に変換。失敗時は null
function parseExifDate(s?: string | null): number | null {
  if (!s) return null;
  const n = s.match(/^(\d{4}):(\d{2}):(\d{2})\s(\d{2}):(\d{2}):(\d{2})/);
  if (!n) return null;
  const [, y, mo, d, h, mi, se] = n.map(Number);
  const t = new Date(y, mo - 1, d, h, mi, se).getTime();
  return Number.isNaN(t) ? null : t;
}

function monthTitle(t: number): string {
  const d = new Date(t);
  return `${d.getFullYear()}年${d.getMonth() + 1}月`;
}

function chunk<T>(arr: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < arr.length; i += size) out.push(arr.slice(i, i + size));
  return out;
}

// 再試行(失敗) → 進行中 → 完了 の順。同じ状態内は新しい順
function statusRank(s: Photo["status"]): number {
  return s === "failed" ? 0 : s === "uploading" ? 1 : 2;
}

// 写真を月ごとにまとめ、各月を横COLUMNS枚ずつの行に分割
function buildSections(photos: Photo[]): Section[] {
  const sorted = [...photos].sort(
    (a, b) => statusRank(a.status) - statusRank(b.status) || b.takenAt - a.takenAt,
  );
  const groups: Record<string, Photo[]> = {};
  const order: string[] = [];
  for (const p of sorted) {
    const key = monthTitle(p.takenAt);
    if (!groups[key]) {
      groups[key] = [];
      order.push(key);
    }
    groups[key].push(p);
  }
  return order.map((title) => ({ title, data: chunk(groups[title], COLUMNS) }));
}

export default function Index() {
  const { width } = useWindowDimensions();
  const cellSize = (width - GAP * (COLUMNS + 1)) / COLUMNS;

  const [photos, setPhotos] = useState<Photo[]>([]);
  const sections = buildSections(photos);

  // 擬似バックグラウンドアップロード: 一定時間後に done / failed へ
  // TODO(次ステップ): ここを実際の R2 アップロードに差し替える
  const uploadInBackground = (id: string) => {
    setTimeout(() => {
      const ok = Math.random() > 0.3; // 擬似: 3割の確率で失敗
      setPhotos((prev) =>
        prev.map((p) =>
          p.id === id ? { ...p, status: ok ? "done" : "failed" } : p,
        ),
      );
    }, 1500);
  };

  const retryUpload = (id: string) => {
    setPhotos((prev) =>
      prev.map((p) => (p.id === id ? { ...p, status: "uploading" } : p)),
    );
    uploadInBackground(id);
  };

  const handleAdd = async () => {
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images", "videos"],
      allowsMultipleSelection: true,
      quality: 1,
      exif: true,
    });
    if (result.canceled) return;

    const now = Date.now();
    const picked: Photo[] = result.assets.map((a, i) => ({
      id: `${now}-${i}`,
      uri: a.uri,
      type: a.type === "video" ? "video" : "image",
      takenAt: parseExifDate(a.exif?.DateTimeOriginal) ?? now,
      status: "uploading",
    }));
    // 楽観的更新: 選んだ瞬間に先頭へ即追加し、裏でアップロード
    setPhotos((prev) => [...picked, ...prev]);
    picked.forEach((p) => uploadInBackground(p.id));
  };

  return (
    <View style={styles.container}>
      <SectionList
        sections={sections}
        keyExtractor={(row) => row.map((p) => p.id).join("-")}
        contentContainerStyle={styles.grid}
        stickySectionHeadersEnabled
        ListEmptyComponent={
          <Text style={styles.empty}>右下の＋から思い出を追加できます</Text>
        }
        renderSectionHeader={({ section }) => (
          <Text style={styles.sectionHeader}>{section.title}</Text>
        )}
        renderItem={({ item: row }) => (
          <View style={styles.rowContainer}>
            {row.map((p) => (
              <Pressable
                key={p.id}
                onPress={() => {
                  if (p.status !== "done") return;
                  router.push({
                    pathname: "/photo",
                    params: { uri: p.uri, type: p.type },
                  });
                }}
                style={[styles.cell, { width: cellSize, height: cellSize }]}
              >
                <Image
                  source={{ uri: p.uri }}
                  style={styles.image}
                  contentFit="cover"
                />
                {p.status === "done" && p.type === "video" && (
                  <View style={styles.playBadge} pointerEvents="none">
                    <Text style={styles.playIcon}>▶</Text>
                  </View>
                )}
                {p.status === "uploading" && (
                  <View style={styles.overlay}>
                    <ActivityIndicator color="#fff" />
                  </View>
                )}
                {p.status === "failed" && (
                  <View style={styles.overlay}>
                    <Pressable
                      onPress={() => retryUpload(p.id)}
                      hitSlop={8}
                      style={styles.retryBtn}
                    >
                      <Text style={styles.retryText}>↻ 再試行</Text>
                    </Pressable>
                  </View>
                )}
              </Pressable>
            ))}
          </View>
        )}
      />

      <Pressable
        style={styles.fab}
        onPress={handleAdd}
        accessibilityRole="button"
        accessibilityLabel="思い出を追加"
        hitSlop={8}
      >
        <Text style={styles.fabIcon}>＋</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  grid: {
    padding: GAP,
  },
  rowContainer: {
    flexDirection: "row",
    gap: GAP,
    marginBottom: GAP,
  },
  sectionHeader: {
    fontSize: 16,
    fontWeight: "600",
    color: "#333",
    backgroundColor: "#fff",
    paddingVertical: 8,
  },
  empty: {
    textAlign: "center",
    marginTop: 48,
    color: "#888",
  },
  cell: {
    borderRadius: 4,
    backgroundColor: "#eee",
    overflow: "hidden",
  },
  image: {
    flex: 1,
  },
  overlay: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(0,0,0,0.35)",
  },
  retryBtn: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 4,
    backgroundColor: "rgba(0,0,0,0.6)",
  },
  retryText: {
    color: "#fff",
    fontSize: 11,
    fontWeight: "600",
  },
  playBadge: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: "center",
    justifyContent: "center",
  },
  playIcon: {
    color: "#fff",
    fontSize: 22,
    textShadowColor: "rgba(0,0,0,0.6)",
    textShadowRadius: 4,
  },
  fab: {
    position: "absolute",
    right: 24,
    bottom: 32,
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: "#208AEF",
    alignItems: "center",
    justifyContent: "center",
    // 影（iOS / Android）
    shadowColor: "#000",
    shadowOpacity: 0.25,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 2 },
    elevation: 4,
  },
  fabIcon: {
    color: "#fff",
    fontSize: 28,
    lineHeight: 30,
    fontWeight: "600",
  },
});
