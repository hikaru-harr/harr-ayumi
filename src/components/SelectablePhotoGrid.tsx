import {
  View,
  StyleSheet,
  Pressable,
  Text,
  SectionList,
  ScrollView,
  ActivityIndicator,
  Modal,
  useWindowDimensions,
} from "react-native";
import { useState, useRef, type ReactElement } from "react";
import { Ionicons } from "@expo/vector-icons";
import { deleteMemories } from "@/lib/memories";
import {
  listShares,
  addMemoriesToShare,
  removeMemoriesFromShare,
  type Share,
} from "@/lib/shares";
import { COLUMNS, buildSections, type Photo } from "@/lib/timeline";
import { PhotoCell } from "@/components/PhotoCell";
import { log, errMsg } from "@/lib/logger";

const GAP = 2;
const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
// 月バーの現在月判定用（VirtualizedList は identity 不変が必要なのでモジュール定数）
const VIEW_CONFIG = { itemVisiblePercentThreshold: 10 };

type Props = {
  photos: Photo[];
  onPressPhoto: (photo: Photo) => void; // 非選択時のタップ（詳細へ遷移など）
  onRetry?: (id: string) => void; // アップロード失敗の再試行（タイムラインのみ）
  onDeleted?: (ids: string[]) => void; // 削除成功後、親のデータから除く
  onSelectingChange?: (selecting: boolean) => void; // 親のFAB出し分け等に
  emptyComponent?: ReactElement; // 一覧が空のときの表示
  headerComponent?: ReactElement; // 一覧上部に差し込む（共有詳細のリンク設定など）
  // shareId を渡すと「共有詳細モード」：下部アクションは「共有から外す」1つになる
  shareId?: string;
  onRemovedFromShare?: (ids: string[]) => void; // 外した後、親のデータから除く
  // true で上部に横スクロールの月バー（タップでジャンプ）＋スクロール中の中央月ピル
  showMonthBar?: boolean;
};

// 長押しで選択モードに入り、下部メニューから共有/削除できるグリッド。
// タイムライン・検索など複数画面で共通利用する。
export function SelectablePhotoGrid({
  photos,
  onPressPhoto,
  onRetry,
  onDeleted,
  onSelectingChange,
  emptyComponent,
  headerComponent,
  shareId,
  onRemovedFromShare,
  showMonthBar,
}: Props) {
  const { width } = useWindowDimensions();
  const cellSize = (width - GAP * (COLUMNS + 1)) / COLUMNS;

  // 月バー用：SectionList への参照・現在月・スクロール中フラグ
  const listRef = useRef<SectionList<Photo[]>>(null);
  const hideTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [activeMonth, setActiveMonth] = useState("");
  const [scrolling, setScrolling] = useState(false);

  // 先頭に見えているセクションの月を現在月にする（React Compiler が identity を安定化）
  const handleViewable = (info: {
    viewableItems: { section?: { title: string } }[];
  }) => {
    const s = info.viewableItems.find((v) => v.section)?.section;
    if (s) setActiveMonth(s.title);
  };

  const showPill = () => {
    if (hideTimer.current) clearTimeout(hideTimer.current);
    setScrolling(true);
  };
  const hidePillSoon = () => {
    if (hideTimer.current) clearTimeout(hideTimer.current);
    hideTimer.current = setTimeout(() => setScrolling(false), 600);
  };

  const jumpToMonth = (sectionIndex: number) => {
    listRef.current?.scrollToLocation({
      sectionIndex,
      itemIndex: 0,
      animated: true,
      viewPosition: 0,
    });
  };

  const [selecting, setSelectingRaw] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [shareModalOpen, setShareModalOpen] = useState(false);
  const [shares, setShares] = useState<Share[]>([]);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<{
    deletable: string[];
    skipped: number;
  } | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const setSelecting = (b: boolean) => {
    setSelectingRaw(b);
    onSelectingChange?.(b);
  };
  const notify = (msg: string) => {
    setNotice(msg);
    setTimeout(() => setNotice(null), 3000);
  };

  const toggleSelect = (id: string) =>
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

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
      log.warn("grid", `listShares failed: ${errMsg(e)}`);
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
      log.warn("grid", `addMemoriesToShare failed: ${errMsg(e)}`);
    }
  };

  // 削除の確認を開く（Alert は web で無効なため、アプリ内モーダルで確認する）
  const requestDelete = () => {
    // 仮ID（アップロード直後の ${now}-${i}）は DB を消せないので UUID のみ対象
    const all = [...selectedIds];
    const deletable = all.filter((id) => UUID_RE.test(id));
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
      onDeleted?.(deletable);
      setConfirmOpen(false);
      setPendingDelete(null);
      exitSelect();
      notify(
        skipped > 0
          ? `${deletable.length}件を削除しました（${skipped}件は再読込後に削除できます）`
          : `${deletable.length}件を削除しました`,
      );
    } catch (e: any) {
      log.warn("grid", `deleteMemories failed: ${errMsg(e)}`);
      notify("削除に失敗しました");
    } finally {
      setDeleting(false);
    }
  };

  // 共有詳細モード：選択した写真をこの共有から外す（写真自体は消さない）
  const removeFromShare = async () => {
    if (!shareId) return;
    const ids = [...selectedIds];
    try {
      await removeMemoriesFromShare(shareId, ids);
      onRemovedFromShare?.(ids);
      exitSelect();
      notify(`${ids.length}件を共有から外しました`);
    } catch (e: any) {
      log.warn("grid", `removeMemoriesFromShare failed: ${errMsg(e)}`);
    }
  };

  const sections = buildSections(photos);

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

      {/* 上部：横スクロールの月バー（タップでその月へジャンプ） */}
      {showMonthBar && sections.length > 0 && (
        <View style={styles.monthBarWrap}>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.monthBar}
            keyboardShouldPersistTaps="handled"
          >
            {sections.map((s, i) => (
              <Pressable
                key={s.title}
                onPress={() => jumpToMonth(i)}
                style={[
                  styles.monthChip,
                  activeMonth === s.title && styles.monthChipOn,
                ]}
              >
                <Text
                  style={[
                    styles.monthChipText,
                    activeMonth === s.title && styles.monthChipTextOn,
                  ]}
                >
                  {s.title}
                </Text>
              </Pressable>
            ))}
          </ScrollView>
        </View>
      )}

      {/* スクロール中だけ中央に現在月のピルを出す（月バー有効時） */}
      {showMonthBar && scrolling && activeMonth !== "" && (
        <View style={styles.floatingPill} pointerEvents="none">
          <Text style={styles.sectionHeaderText}>{activeMonth}</Text>
        </View>
      )}

      <SectionList
        ref={listRef}
        sections={sections}
        keyExtractor={(row) => row.map((p) => p.id).join("-")}
        contentContainerStyle={[styles.grid, selecting && styles.gridSelecting]}
        stickySectionHeadersEnabled={!showMonthBar}
        ListHeaderComponent={headerComponent}
        ListEmptyComponent={emptyComponent}
        onViewableItemsChanged={showMonthBar ? handleViewable : undefined}
        viewabilityConfig={VIEW_CONFIG}
        scrollEventThrottle={16}
        onScrollBeginDrag={showMonthBar ? showPill : undefined}
        onScrollEndDrag={showMonthBar ? hidePillSoon : undefined}
        onMomentumScrollBegin={showMonthBar ? showPill : undefined}
        onMomentumScrollEnd={showMonthBar ? hidePillSoon : undefined}
        onScrollToIndexFailed={() => {}}
        renderSectionHeader={({ section }) =>
          showMonthBar ? null : (
            <View style={styles.sectionHeader} pointerEvents="none">
              <Text style={styles.sectionHeaderText}>{section.title}</Text>
            </View>
          )
        }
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
                  onPressPhoto(p);
                }}
                onLongPress={() => {
                  if (p.status === "done" && !selecting) enterSelectWith(p.id);
                }}
                onRetry={() => onRetry?.(p.id)}
              />
            ))}
          </View>
        )}
      />

      {/* 選択中の下部アクションメニュー（暗転させず、上の写真を選び続けられる） */}
      {selecting && (
        <View style={styles.actionCard}>
          <Text style={styles.actionCount}>{selectedIds.size}件を選択中</Text>
          <View style={styles.actionRow}>
            {shareId ? (
              // 共有詳細モード：この共有から外すのみ
              <Pressable
                onPress={removeFromShare}
                disabled={selectedIds.size === 0}
                style={styles.actionItem}
                hitSlop={8}
              >
                <Ionicons
                  name="remove-circle-outline"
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
                  共有から外す
                </Text>
              </Pressable>
            ) : (
              <>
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
              </>
            )}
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
  gridSelecting: {
    paddingBottom: 200, // 選択中はタブバーの上に出るアクションカード分も空ける
  },
  rowContainer: {
    flexDirection: "row",
    gap: GAP,
    marginBottom: GAP,
  },
  // 上部の横スクロール月バー
  monthBarWrap: {
    borderBottomWidth: 1,
    borderBottomColor: "#f0f0f0",
  },
  monthBar: {
    paddingHorizontal: 10,
    paddingVertical: 8,
    gap: 8,
  },
  monthChip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
    backgroundColor: "#f1f1f3",
  },
  monthChipOn: {
    backgroundColor: "#208AEF",
  },
  monthChipText: {
    fontSize: 13,
    color: "#555",
    fontWeight: "600",
  },
  monthChipTextOn: {
    color: "#fff",
  },
  // スクロール中に中央上部へ出す現在月ピル
  floatingPill: {
    position: "absolute",
    top: 60,
    left: 0,
    right: 0,
    alignItems: "center",
    zIndex: 5,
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
  toolbarBtn: {
    color: "#208AEF",
    fontSize: 15,
    fontWeight: "600",
  },
  actionCard: {
    position: "absolute",
    left: 16,
    right: 16,
    bottom: 88, // フローティングタブバー(bottom16+高さ60)の上に重ならず出す
    backgroundColor: "rgba(255,255,255,0.96)",
    borderRadius: 20,
    paddingVertical: 12,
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
});
