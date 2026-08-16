import {
  View,
  StyleSheet,
  Pressable,
  Text,
  TextInput,
  SectionList,
  ActivityIndicator,
  Modal,
  useWindowDimensions,
} from "react-native";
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
  deleteMemories,
} from "@/lib/memories";
import { listShares, addMemoriesToShare, type Share } from "@/lib/shares";
import {
  COLUMNS,
  buildSections,
  parseExifDate,
  filterPhotos,
  type Photo,
} from "@/lib/timeline";
import { PhotoCell } from "@/components/PhotoCell";

const GAP = 2; // セル間・外周の余白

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
  const { width } = useWindowDimensions();
  const cellSize = (width - GAP * (COLUMNS + 1)) / COLUMNS;

  const [photos, setPhotos] = useState<Photo[]>([]);
  const [notice, setNotice] = useState<string | null>(null);
  const [selecting, setSelecting] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [shareModalOpen, setShareModalOpen] = useState(false);
  const [shares, setShares] = useState<Share[]>([]);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<{
    deletable: string[];
    skipped: number;
  } | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [query, setQuery] = useState("");
  // タグ・ファイル名での絞り込み（空クエリは全件）
  const sections = buildSections(filterPhotos(photos, query));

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
      .catch((e) => console.warn("listMemories failed:", e?.message ?? e));
  }, []);

  const setStatus = (id: string, status: Photo["status"]) =>
    setPhotos((prev) =>
      prev.map((p) => (p.id === id ? { ...p, status } : p)),
    );

  // Storageへアップロードし memories に保存。成功時に仮ID→本物IDへ差し替える。
  // Promise を返すので呼び出し側で完了を待てる（allSettled → runTagging）。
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
            console.warn("makeTagImage failed:", e);
            enqueueTagging(realId);
          }
        }
      })
      .catch((e) => {
        console.warn("upload failed:", e?.message ?? e);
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
    // 楽観的更新: 選んだ瞬間に先頭へ即追加し、裏でアップロード。
    // 各アップロード成功時に自分のタグ付けをキューへ入れる（runUpload 内）。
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

  // 写真を長押ししたら選択モードに入り、その1枚を選択（Google フォト風）
  const enterSelectWith = (id: string) => {
    setSelecting(true);
    setSelectedIds(new Set([id]));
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

  // 削除の確認を開く（Alert は web で無効なため、アプリ内モーダルで確認する）
  const requestDelete = () => {
    // 仮ID（アップロード直後の ${now}-${i}）は DB を消せないので UUID のみ対象
    const uuidRe =
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    const all = [...selectedIds];
    const deletable = all.filter((id) => uuidRe.test(id));
    const skipped = all.length - deletable.length;
    if (deletable.length === 0) {
      notify("アップロード直後の項目は再読込後に削除できます");
      return;
    }
    setPendingDelete({ deletable, skipped });
    setConfirmOpen(true);
  };

  const confirmDelete = async () => {
    if (!pendingDelete) return;
    const { deletable, skipped } = pendingDelete;
    setDeleting(true);
    try {
      await deleteMemories(deletable);
      const del = new Set(deletable);
      setPhotos((prev) => prev.filter((p) => !del.has(p.id)));
      setConfirmOpen(false);
      setPendingDelete(null);
      exitSelect();
      notify(
        skipped > 0
          ? `${deletable.length}件を削除しました（${skipped}件は再読込後に削除できます）`
          : `${deletable.length}件を削除しました`,
      );
    } catch (e: any) {
      console.warn("deleteMemories failed:", e?.message ?? e);
      notify("削除に失敗しました");
    } finally {
      setDeleting(false);
    }
  };

  return (
    <View style={styles.container}>
      {notice && (
        <View style={styles.notice} pointerEvents="none">
          <Text style={styles.noticeText}>{notice}</Text>
        </View>
      )}
      {/* 選択中は上部左にキャンセルのみ（操作は下部メニューに集約）。長押しで開始 */}
      {selecting && (
        <View style={[styles.toolbar, styles.toolbarStart]}>
          <Pressable onPress={exitSelect} hitSlop={8}>
            <Text style={styles.toolbarBtn}>キャンセル</Text>
          </Pressable>
        </View>
      )}
      <SectionList
        sections={sections}
        keyExtractor={(row) => row.map((p) => p.id).join("-")}
        contentContainerStyle={[
          styles.grid,
          selecting && styles.gridSelecting,
        ]}
        stickySectionHeadersEnabled
        keyboardShouldPersistTaps="handled"
        ListHeaderComponent={
          <View style={styles.searchBar}>
            <Ionicons name="search" size={18} color="#888" />
            <TextInput
              value={query}
              onChangeText={setQuery}
              placeholder="タグ・ファイル名で検索"
              placeholderTextColor="#999"
              style={styles.searchInput}
              returnKeyType="search"
              autoCorrect={false}
            />
            {query.length > 0 && (
              <Pressable onPress={() => setQuery("")} hitSlop={8}>
                <Ionicons name="close-circle" size={18} color="#bbb" />
              </Pressable>
            )}
          </View>
        }
        ListEmptyComponent={
          <Text style={styles.empty}>
            {query.trim()
              ? "一致する写真がありません"
              : "右下の＋から思い出を追加できます"}
          </Text>
        }
        renderSectionHeader={({ section }) => (
          <View style={styles.sectionHeader} pointerEvents="none">
            <Text style={styles.sectionHeaderText}>{section.title}</Text>
          </View>
        )}
        renderItem={({ item: row }) => (
          <View style={styles.rowContainer}>
            {row.map((p) => (
              <PhotoCell
                key={p.id}
                photo={p}
                size={cellSize}
                selecting={selecting}
                selected={selectedIds.has(p.id)}
                onPress={() => {
                  if (p.status !== "done") return;
                  if (selecting) {
                    toggleSelect(p.id);
                    return;
                  }
                  router.push({
                    pathname: "/photo",
                    params: { id: p.id, type: p.type },
                  });
                }}
                onLongPress={() => {
                  if (p.status === "done" && !selecting) enterSelectWith(p.id);
                }}
                onRetry={() => retryUpload(p.id)}
              />
            ))}
          </View>
        )}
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

      {/* 選択中の下部アクションメニュー（暗転させず、上の写真を選び続けられる） */}
      {selecting && (
        <View style={styles.actionCard}>
          <Text style={styles.actionCount}>
            {selectedIds.size}件を選択中
          </Text>
          <View style={styles.actionRow}>
            <Pressable
              onPress={openShareModal}
              disabled={selectedIds.size === 0}
              style={styles.actionItem}
              hitSlop={8}
            >
              <Ionicons
                name="share-social"
                size={24}
                color={selectedIds.size === 0 ? "#bbb" : "#208AEF"}
              />
              <Text
                style={[
                  styles.actionLabel,
                  selectedIds.size === 0 && styles.actionLabelDisabled,
                ]}
              >
                共有に追加
              </Text>
            </Pressable>
            <Pressable
              onPress={requestDelete}
              disabled={selectedIds.size === 0}
              style={styles.actionItem}
              hitSlop={8}
            >
              <Ionicons
                name="trash"
                size={24}
                color={selectedIds.size === 0 ? "#bbb" : "#E5484D"}
              />
              <Text
                style={[
                  styles.actionLabel,
                  styles.actionLabelDanger,
                  selectedIds.size === 0 && styles.actionLabelDisabled,
                ]}
              >
                削除
              </Text>
            </Pressable>
          </View>
        </View>
      )}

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

      {/* 削除の確認（Alert は web で無効なためモーダルで代替） */}
      <Modal
        visible={confirmOpen}
        transparent
        animationType="fade"
        onRequestClose={() => !deleting && setConfirmOpen(false)}
      >
        <View style={styles.confirmBackdrop}>
          <View style={styles.confirmBox}>
            <Text style={styles.confirmTitle}>削除</Text>
            <Text style={styles.confirmMsg}>
              {pendingDelete?.deletable.length ?? 0}
              件を削除しますか？この操作は取り消せません。
            </Text>
            <View style={styles.confirmRow}>
              <Pressable
                onPress={() => setConfirmOpen(false)}
                disabled={deleting}
                hitSlop={8}
              >
                <Text style={styles.confirmCancel}>キャンセル</Text>
              </Pressable>
              <Pressable onPress={confirmDelete} disabled={deleting} hitSlop={8}>
                {deleting ? (
                  <ActivityIndicator color="#E5484D" />
                ) : (
                  <Text style={styles.confirmDelete}>削除</Text>
                )}
              </Pressable>
            </View>
          </View>
        </View>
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
    paddingBottom: 96, // フローティングタブバーに最後の行が隠れないよう
  },
  // 検索バー（リスト先頭：スクロールで隠れて一覧を広く使える）
  searchBar: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    margin: GAP,
    marginBottom: 8,
    paddingHorizontal: 12,
    height: 40,
    borderRadius: 20,
    backgroundColor: "#f1f1f3",
  },
  searchInput: {
    flex: 1,
    fontSize: 15,
    color: "#222",
    paddingVertical: 0,
  },
  gridSelecting: {
    paddingBottom: 200, // 選択中はタブバーの上に出るアクションカード分も空ける
  },
  confirmBackdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.4)",
    alignItems: "center",
    justifyContent: "center",
    padding: 32,
  },
  confirmBox: {
    width: "100%",
    maxWidth: 340,
    backgroundColor: "#fff",
    borderRadius: 14,
    padding: 20,
  },
  confirmTitle: {
    fontSize: 16,
    fontWeight: "700",
    marginBottom: 8,
  },
  confirmMsg: {
    fontSize: 14,
    color: "#444",
    lineHeight: 20,
    marginBottom: 20,
  },
  confirmRow: {
    flexDirection: "row",
    justifyContent: "flex-end",
    alignItems: "center",
    gap: 24,
  },
  confirmCancel: {
    color: "#888",
    fontSize: 15,
    fontWeight: "600",
  },
  confirmDelete: {
    color: "#E5484D",
    fontSize: 15,
    fontWeight: "700",
  },
  rowContainer: {
    flexDirection: "row",
    gap: GAP,
    marginBottom: GAP,
  },
  // 年月は画像に被せる小さな中央ピル（一覧のスペースを最大化）
  sectionHeader: {
    alignItems: "center",
    paddingVertical: 4,
    backgroundColor: "transparent",
  },
  sectionHeaderText: {
    fontSize: 13,
    fontWeight: "700",
    color: "#fff",
    backgroundColor: "rgba(0,0,0,0.55)",
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: 12,
    overflow: "hidden",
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
  toolbarStart: {
    justifyContent: "flex-start",
  },
  actionCard: {
    position: "absolute",
    left: 16,
    right: 16,
    bottom: 88, // フローティングタブバー(bottom16+高さ60)の上に重ならず出す
    backgroundColor: "rgba(255,255,255,0.96)",
    borderRadius: 20,
    paddingVertical: 12,
    // 影で浮かせる
    shadowColor: "#000",
    shadowOpacity: 0.15,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 8,
  },
  actionCount: {
    textAlign: "center",
    color: "#888",
    fontSize: 13,
    marginBottom: 8,
  },
  actionRow: {
    flexDirection: "row",
    justifyContent: "space-around",
  },
  actionItem: {
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 24,
  },
  actionLabel: {
    color: "#208AEF",
    fontSize: 12,
    fontWeight: "600",
  },
  actionLabelDanger: {
    color: "#E5484D",
  },
  actionLabelDisabled: {
    color: "#bbb",
  },
  toolbarBtn: {
    color: "#208AEF",
    fontSize: 15,
    fontWeight: "600",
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
