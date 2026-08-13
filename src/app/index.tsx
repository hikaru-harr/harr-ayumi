import {
  View,
  StyleSheet,
  Pressable,
  Text,
  SectionList,
  ActivityIndicator,
  Modal,
  useWindowDimensions,
} from "react-native";
import { useState, useEffect } from "react";
import { router } from "expo-router";
import { Image } from "expo-image";
import * as ImagePicker from "expo-image-picker";
import { Ionicons } from "@expo/vector-icons";
import {
  uploadMemory,
  listMemories,
  hashOfUri,
  existingHashes,
} from "@/lib/memories";
import { listShares, addMemoriesToShare, type Share } from "@/lib/shares";

const GAP = 2; // セル間・外周の余白
const COLUMNS = 3;

type Photo = {
  id: string;
  uri: string;
  type: "image" | "video";
  originalName: string | null;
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
  const [notice, setNotice] = useState<string | null>(null);
  const [selecting, setSelecting] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [shareModalOpen, setShareModalOpen] = useState(false);
  const [shares, setShares] = useState<Share[]>([]);
  const sections = buildSections(photos);

  // 起動時に保存済みの memories を読み込んで表示（リロードしても残る）
  useEffect(() => {
    listMemories()
      .then((items) =>
        setPhotos(
          items.map((m) => ({
            id: m.id,
            uri: m.uri,
            type: m.type,
            originalName: m.originalName,
            takenAt: m.takenAt,
            status: "done" as const,
          })),
        ),
      )
      .catch((e) => console.warn("listMemories failed:", e?.message ?? e));
  }, []);

  const setStatus = (id: string, status: Photo["status"]) =>
    setPhotos((prev) =>
      prev.map((p) => (p.id === id ? { ...p, status } : p)),
    );

  // Storageへアップロードし memories に保存（完了/失敗でステータス更新）
  const runUpload = (photo: Photo) => {
    uploadMemory({
      uri: photo.uri,
      type: photo.type,
      originalName: photo.originalName,
      takenAt: photo.takenAt,
    })
      .then(() => setStatus(photo.id, "done"))
      .catch((e) => {
        console.warn("upload failed:", e?.message ?? e);
        setStatus(photo.id, "failed");
      });
  };

  const retryUpload = (id: string) => {
    const photo = photos.find((p) => p.id === id);
    if (!photo) return;
    setStatus(id, "uploading");
    runUpload(photo);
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
    // 内容が同じファイル(SHA-256一致)は、登録済みなら静かにスキップ
    const existing = await existingHashes();
    const picked: Photo[] = [];
    let skipped = 0;
    for (const [i, a] of result.assets.entries()) {
      const hash = await hashOfUri(a.uri);
      if (existing.has(hash)) {
        skipped++;
        continue;
      }
      existing.add(hash); // 同じ選択内の重複も弾く
      picked.push({
        id: `${now}-${i}`,
        uri: a.uri,
        type: a.type === "video" ? "video" : "image",
        originalName: a.fileName ?? null,
        takenAt: parseExifDate(a.exif?.DateTimeOriginal) ?? now,
        status: "uploading",
      });
    }
    // 楽観的更新: 選んだ瞬間に先頭へ即追加し、裏でアップロード
    if (picked.length > 0) {
      setPhotos((prev) => [...picked, ...prev]);
      picked.forEach((p) => runUpload(p));
    }
    if (skipped > 0) {
      setNotice(`${skipped}件は登録済みのためスキップしました`);
      setTimeout(() => setNotice(null), 3000);
    }
  };

  const notify = (msg: string) => {
    setNotice(msg);
    setTimeout(() => setNotice(null), 3000);
  };

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const exitSelect = () => {
    setSelecting(false);
    setSelectedIds(new Set());
  };

  const openShareModal = async () => {
    try {
      setShares(await listShares());
      setShareModalOpen(true);
    } catch (e: any) {
      console.warn("listShares failed:", e?.message ?? e);
    }
  };

  const addToShare = async (shareId: string) => {
    const ids = [...selectedIds];
    try {
      await addMemoriesToShare(shareId, ids);
      setShareModalOpen(false);
      exitSelect();
      notify(`${ids.length}件を共有に追加しました`);
    } catch (e: any) {
      console.warn("addMemoriesToShare failed:", e?.message ?? e);
    }
  };

  return (
    <View style={styles.container}>
      {notice && (
        <View style={styles.notice} pointerEvents="none">
          <Text style={styles.noticeText}>{notice}</Text>
        </View>
      )}
      <View style={[styles.toolbar, selecting && styles.toolbarSpread]}>
        {selecting ? (
          <>
            <Pressable onPress={exitSelect} hitSlop={8}>
              <Text style={styles.toolbarBtn}>キャンセル</Text>
            </Pressable>
            <Pressable
              onPress={openShareModal}
              disabled={selectedIds.size === 0}
              hitSlop={8}
            >
              <Text
                style={[
                  styles.toolbarBtn,
                  selectedIds.size === 0 && styles.toolbarDisabled,
                ]}
              >
                共有に追加 ({selectedIds.size})
              </Text>
            </Pressable>
          </>
        ) : (
          <Pressable onPress={() => setSelecting(true)} hitSlop={8}>
            <Text style={styles.toolbarBtn}>選択</Text>
          </Pressable>
        )}
      </View>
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
                  if (selecting) {
                    toggleSelect(p.id);
                    return;
                  }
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
                {selecting && p.status === "done" && (
                  <View style={styles.checkOverlay} pointerEvents="none">
                    <Ionicons
                      name={
                        selectedIds.has(p.id)
                          ? "checkmark-circle"
                          : "ellipse-outline"
                      }
                      size={24}
                      color="#fff"
                    />
                  </View>
                )}
                {p.status === "done" && p.type === "video" && (
                  <View style={styles.playBadge} pointerEvents="none">
                    <Ionicons name="play" size={22} color="#fff" />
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
                      <Ionicons name="refresh" size={13} color="#fff" />
                      <Text style={styles.retryText}>再試行</Text>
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
        <Ionicons name="add" size={32} color="#fff" />
      </Pressable>

      <Modal
        visible={shareModalOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setShareModalOpen(false)}
      >
        <Pressable
          style={styles.modalBackdrop}
          onPress={() => setShareModalOpen(false)}
        >
          <View style={styles.modalSheet}>
            <Text style={styles.modalTitle}>追加する共有を選択</Text>
            {shares.length === 0 ? (
              <Text style={styles.modalEmpty}>
                共有がありません（「共有」画面で作成してください）
              </Text>
            ) : (
              shares.map((s) => (
                <Pressable
                  key={s.id}
                  style={styles.modalRow}
                  onPress={() => addToShare(s.id)}
                >
                  <Text style={styles.modalRowText}>{s.name}</Text>
                </Pressable>
              ))
            )}
          </View>
        </Pressable>
      </Modal>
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
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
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
  notice: {
    position: "absolute",
    top: 8,
    left: 0,
    right: 0,
    alignItems: "center",
    zIndex: 10,
  },
  noticeText: {
    color: "#fff",
    fontSize: 13,
    backgroundColor: "rgba(0,0,0,0.75)",
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 20,
    overflow: "hidden",
  },
  toolbar: {
    flexDirection: "row",
    justifyContent: "flex-end",
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: "#eee",
  },
  toolbarSpread: {
    justifyContent: "space-between",
  },
  toolbarBtn: {
    color: "#208AEF",
    fontSize: 15,
    fontWeight: "600",
  },
  toolbarDisabled: {
    color: "#aaa",
  },
  checkOverlay: {
    position: "absolute",
    top: 4,
    right: 4,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.4)",
    justifyContent: "flex-end",
  },
  modalSheet: {
    backgroundColor: "#fff",
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
    padding: 20,
    paddingBottom: 40,
    gap: 4,
  },
  modalTitle: {
    fontSize: 16,
    fontWeight: "700",
    marginBottom: 8,
  },
  modalEmpty: {
    color: "#888",
    paddingVertical: 12,
  },
  modalRow: {
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: "#eee",
  },
  modalRowText: {
    fontSize: 16,
  },
});
