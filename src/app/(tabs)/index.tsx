import { View, StyleSheet, Pressable, Text } from "react-native";
import { useState, useEffect } from "react";
import { router } from "expo-router";
import * as ImagePicker from "expo-image-picker";
import { ImageManipulator, SaveFormat } from "expo-image-manipulator";
import { Ionicons } from "@expo/vector-icons";
import {
  uploadMemory,
  listMemories,
  hashOfUri,
  existingHashes,
  enqueueTagging,
} from "@/lib/memories";
import { parseExifDate, type Photo } from "@/lib/timeline";
import { SelectablePhotoGrid } from "@/components/SelectablePhotoGrid";
import { log, errMsg } from "@/lib/logger";

// タグ付け用に画像を縮小した base64 データURLを作る（原本は別途Storageに保存済み）。
// フル解像度(数MB)を関数へ送るとローカル edge-runtime のメモリ上限に達するため縮小する。
async function makeTagImage(uri: string): Promise<string> {
  const rendered = await ImageManipulator.manipulate(uri)
    .resize({ width: 1024 })
    .renderAsync();
  const out = await rendered.saveAsync({
    format: SaveFormat.JPEG,
    compress: 0.7,
    base64: true,
  });
  return `data:image/jpeg;base64,${out.base64 ?? ""}`;
}

export default function Index() {
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [notice, setNotice] = useState<string | null>(null);
  const [selecting, setSelecting] = useState(false);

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
            tags: m.tags,
          })),
        ),
      )
      .catch((e) => log.warn("timeline", `listMemories failed: ${errMsg(e)}`));
  }, []);

  const notify = (msg: string) => {
    setNotice(msg);
    setTimeout(() => setNotice(null), 3000);
  };

  const setStatus = (id: string, status: Photo["status"]) =>
    setPhotos((prev) => prev.map((p) => (p.id === id ? { ...p, status } : p)));

  // Storageへアップロードし memories に保存。成功時に仮ID→本物IDへ差し替える。
  const runUpload = (photo: Photo) =>
    uploadMemory({
      uri: photo.uri,
      type: photo.type,
      originalName: photo.originalName,
      takenAt: photo.takenAt,
    })
      .then(async (realId) => {
        setPhotos((prev) =>
          prev.map((p) =>
            p.id === photo.id ? { ...p, id: realId, status: "done" } : p,
          ),
        );
        // 本物IDが分かったので、この画像のタグ付けをキューへ（動画は対象外）。
        // 縮小版を作って送る（失敗時は image なし＝関数が原本をDLするフォールバック）。
        if (photo.type === "image") {
          try {
            enqueueTagging(realId, await makeTagImage(photo.uri));
          } catch (e) {
            log.warn("timeline", `makeTagImage failed: ${errMsg(e)}`);
            enqueueTagging(realId);
          }
        }
      })
      .catch((e) => {
        log.warn("timeline", `upload failed: ${errMsg(e)}`);
        setStatus(photo.id, "failed");
      });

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
        tags: [],
      });
    }
    // 楽観的更新: 選んだ瞬間に先頭へ即追加し、裏でアップロード（成功時にタグ付けもキュー）
    if (picked.length > 0) {
      setPhotos((prev) => [...picked, ...prev]);
      picked.forEach((p) => runUpload(p));
    }
    if (skipped > 0) notify(`${skipped}件は登録済みのためスキップしました`);
  };

  return (
    <View style={styles.container}>
      {notice && (
        <View style={styles.notice} pointerEvents="none">
          <Text style={styles.noticeText}>{notice}</Text>
        </View>
      )}

      <SelectablePhotoGrid
        photos={photos}
        onPressPhoto={(p) =>
          router.push({ pathname: "/photo", params: { id: p.id, type: p.type } })
        }
        onRetry={retryUpload}
        onDeleted={(ids) =>
          setPhotos((prev) => prev.filter((p) => !ids.includes(p.id)))
        }
        onSelectingChange={setSelecting}
        showMonthBar
        emptyComponent={
          <Text style={styles.empty}>右下の＋から思い出を追加できます</Text>
        }
      />

      {/* 追加ボタンは通常時のみ（選択中は下部アクションと入れ替え） */}
      {!selecting && (
        <Pressable
          style={styles.fab}
          onPress={handleAdd}
          accessibilityRole="button"
          accessibilityLabel="思い出を追加"
          hitSlop={8}
        >
          <Ionicons name="add" size={32} color="#fff" />
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  empty: {
    textAlign: "center",
    marginTop: 48,
    color: "#888",
  },
  fab: {
    position: "absolute",
    right: 24,
    bottom: 92, // フローティングタブバー(bottom16+高さ60)の上に出す
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: "#208AEF",
    alignItems: "center",
    justifyContent: "center",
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
});
