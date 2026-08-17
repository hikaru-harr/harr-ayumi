import { useState, useEffect } from "react";
import {
  View,
  Text,
  Pressable,
  TextInput,
  Modal,
  StyleSheet,
} from "react-native";
import { Stack, router, useLocalSearchParams } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { listShareMemories, type MemoryItem } from "@/lib/memories";
import {
  getShare,
  publishShare,
  unpublishShare,
  deleteShare,
  type Share,
} from "@/lib/shares";
import { SelectablePhotoGrid } from "@/components/SelectablePhotoGrid";
import { log, errMsg } from "@/lib/logger";

const DAY = 86400000;

const PRESETS = [
  { label: "7日", days: 7 },
  { label: "30日", days: 30 },
  { label: "1年", days: 365 },
];

// 公開ページのURLの土台（Webは現在のオリジン）
function origin(): string {
  return typeof window !== "undefined" ? window.location.origin : "";
}

export default function ShareDetail() {
  const { id, name } = useLocalSearchParams<{ id: string; name?: string }>();
  const insets = useSafeAreaInsets();

  const [items, setItems] = useState<MemoryItem[]>([]);
  const [share, setShare] = useState<Share | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [days, setDays] = useState(7);
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [deletingShare, setDeletingShare] = useState(false);

  useEffect(() => {
    if (!id) return;
    listShareMemories(id)
      .then(setItems)
      .catch((e) => log.warn("share", `listShareMemories failed: ${errMsg(e)}`));
    getShare(id)
      .then(setShare)
      .catch((e) => log.warn("share", `getShare failed: ${errMsg(e)}`));
  }, [id]);

  const handlePublish = async () => {
    if (!id) return;
    const expiresAt = Date.now() + days * DAY;
    const pw = password.trim(); // 前後空白を除去。空ならパスワードなし
    const wasPublished = !!share?.shareToken;
    try {
      setShare(await publishShare(id, expiresAt, pw || null));
      setModalOpen(false);
      setPassword("");
      setToast(wasPublished ? "更新しました" : "共有リンクを発行しました");
      setTimeout(() => setToast(null), 2000);
    } catch (e: any) {
      log.warn("share", `publishShare failed: ${errMsg(e)}`);
    }
  };

  const handleUnpublish = async () => {
    if (!id) return;
    try {
      setShare(await unpublishShare(id));
      setModalOpen(false);
      setToast("解除しました");
      setTimeout(() => setToast(null), 2000);
    } catch (e: any) {
      log.warn("share", `unpublishShare failed: ${errMsg(e)}`);
    }
  };

  const handleDeleteShare = async () => {
    if (!id) return;
    setDeletingShare(true);
    try {
      await deleteShare(id);
      setConfirmDeleteOpen(false);
      router.back(); // 共有一覧へ戻る
    } catch (e: any) {
      log.warn("share", `deleteShare failed: ${errMsg(e)}`);
      setDeletingShare(false);
    }
  };

  // モーダルは開くたびに入力をリセット
  const openModal = () => {
    setPassword("");
    setShowPassword(false);
    setModalOpen(true);
  };

  const shareUrl = share?.shareToken
    ? `${origin()}/s/${share.shareToken}`
    : null;

  const copyUrl = async () => {
    if (!shareUrl) return;
    try {
      await navigator.clipboard.writeText(shareUrl);
      setToast("コピーしました");
      setTimeout(() => setToast(null), 2000);
    } catch (e: any) {
      log.warn("share", `copy failed: ${errMsg(e)}`);
    }
  };

  const expiryLabel =
    share?.expiresAt == null
      ? "無期限"
      : `${new Date(share.expiresAt).toLocaleDateString()} まで有効`;

  // 共有リンクの操作は画面下部の固定バーに集約（下端に届きやすく）
  const bottomBar = (
    <View style={[styles.bottomBar, { bottom: insets.bottom + 12 }]}>
      {shareUrl ? (
        <>
          <View style={styles.metaRow}>
            <Text style={styles.meta}>{expiryLabel}</Text>
            {share?.hasPassword ? (
              <View style={styles.metaLock}>
                <Ionicons name="lock-closed" size={12} color="#888" />
                <Text style={styles.meta}>パスワードあり</Text>
              </View>
            ) : (
              <Text style={styles.meta}>パスワードなし</Text>
            )}
          </View>
          <View style={styles.btnRow}>
            <Pressable onPress={openModal} style={styles.btnOutline}>
              <Text style={styles.btnOutlineText}>設定を変更</Text>
            </Pressable>
            <Pressable onPress={copyUrl} style={styles.btnFlex}>
              <Text style={styles.btnText}>リンクをコピー</Text>
            </Pressable>
          </View>
        </>
      ) : (
        <Pressable onPress={openModal} style={styles.btn}>
          <Text style={styles.btnText}>共有リンクを発行</Text>
        </Pressable>
      )}
    </View>
  );

  return (
    <View style={styles.container}>
      <Stack.Screen options={{ title: name ?? "共有" }} />
      {toast && (
        <View style={styles.toast} pointerEvents="none">
          <Text style={styles.toastText}>{toast}</Text>
        </View>
      )}
      <SelectablePhotoGrid
        photos={items.map((m) => ({ ...m, status: "done" as const }))}
        onPressPhoto={(p) =>
          router.push({ pathname: "/photo", params: { id: p.id, type: p.type } })
        }
        shareId={id}
        onRemovedFromShare={(ids) =>
          setItems((prev) => prev.filter((m) => !ids.includes(m.id)))
        }
        emptyComponent={
          <Text style={styles.empty}>この共有にはまだ写真がありません</Text>
        }
      />
      {bottomBar}

      <Modal
        visible={modalOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setModalOpen(false)}
      >
        <Pressable style={styles.backdrop} onPress={() => setModalOpen(false)}>
          <Pressable style={styles.sheet} onPress={() => {}}>
            <Text style={styles.sheetTitle}>共有リンクの設定</Text>

            <Text style={styles.label}>有効期限</Text>
            <View style={styles.presetRow}>
              {PRESETS.map((p) => (
                <Pressable
                  key={p.label}
                  onPress={() => setDays(p.days)}
                  style={[styles.preset, days === p.days && styles.presetOn]}
                >
                  <Text
                    style={[
                      styles.presetText,
                      days === p.days && styles.presetTextOn,
                    ]}
                  >
                    {p.label}
                  </Text>
                </Pressable>
              ))}
            </View>

            <Text style={styles.label}>パスワード（任意）</Text>
            <View style={styles.passwordRow}>
              <TextInput
                style={styles.passwordInput}
                placeholder="空ならパスワードなし"
                value={password}
                onChangeText={setPassword}
                secureTextEntry={!showPassword}
                autoCapitalize="none"
              />
              <Pressable
                onPress={() => setShowPassword((v) => !v)}
                hitSlop={8}
                style={styles.eyeBtn}
              >
                <Ionicons
                  name={showPassword ? "eye-off-outline" : "eye-outline"}
                  size={20}
                  color="#555"
                />
              </Pressable>
            </View>

            <Pressable onPress={handlePublish} style={styles.btn}>
              <Text style={styles.btnText}>
                {share?.shareToken ? "更新する" : "発行する"}
              </Text>
            </Pressable>
            {share?.shareToken && (
              <Pressable onPress={handleUnpublish} style={styles.unpublishBtn}>
                <Text style={styles.unpublishText}>共有リンクを解除</Text>
              </Pressable>
            )}
            <Pressable
              onPress={() => {
                setModalOpen(false);
                setConfirmDeleteOpen(true);
              }}
              style={styles.deleteShareBtn}
            >
              <Ionicons name="trash-outline" size={16} color="#E5484D" />
              <Text style={styles.deleteShareText}>この共有を削除</Text>
            </Pressable>
          </Pressable>
        </Pressable>
      </Modal>

      {/* 共有の削除確認 */}
      <Modal
        visible={confirmDeleteOpen}
        transparent
        animationType="fade"
        onRequestClose={() => !deletingShare && setConfirmDeleteOpen(false)}
      >
        <View style={styles.confirmBackdrop}>
          <View style={styles.confirmBox}>
            <Text style={styles.confirmTitle}>共有を削除</Text>
            <Text style={styles.confirmMsg}>
              この共有を削除しますか？写真は削除されず、他の共有やタイムラインには残ります。
            </Text>
            <View style={styles.confirmRow}>
              <Pressable
                onPress={() => setConfirmDeleteOpen(false)}
                disabled={deletingShare}
                hitSlop={8}
              >
                <Text style={styles.confirmCancel}>キャンセル</Text>
              </Pressable>
              <Pressable
                onPress={handleDeleteShare}
                disabled={deletingShare}
                hitSlop={8}
              >
                <Text style={styles.confirmDelete}>削除</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  empty: { textAlign: "center", marginTop: 24, color: "#888" },
  // タブのフッターと同様、下端から浮かせた半透明の角丸バー
  bottomBar: {
    position: "absolute",
    left: 16,
    right: 16,
    // bottom はインラインで safe-area 分を足す
    backgroundColor: "rgba(255,255,255,0.92)",
    borderRadius: 24,
    paddingHorizontal: 16,
    paddingVertical: 12,
    gap: 10,
    shadowColor: "#000",
    shadowOpacity: 0.15,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 8,
  },
  meta: { fontSize: 12, color: "#888" },
  unpublishBtn: {
    alignItems: "center",
    paddingVertical: 8,
  },
  unpublishText: { color: "#E5484D", fontSize: 13 },
  deleteShareBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingVertical: 8,
    marginTop: 4,
    borderTopWidth: 1,
    borderTopColor: "#eee",
  },
  deleteShareText: { color: "#E5484D", fontSize: 14, fontWeight: "600" },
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
  confirmTitle: { fontSize: 16, fontWeight: "700", marginBottom: 8 },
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
  confirmCancel: { color: "#888", fontSize: 15, fontWeight: "600" },
  confirmDelete: { color: "#E5484D", fontSize: 15, fontWeight: "700" },
  toast: {
    position: "absolute",
    bottom: 40,
    left: 0,
    right: 0,
    alignItems: "center",
    zIndex: 20,
  },
  toastText: {
    color: "#fff",
    fontSize: 13,
    backgroundColor: "rgba(0,0,0,0.8)",
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 20,
    overflow: "hidden",
  },
  metaRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    flexWrap: "wrap",
  },
  metaLock: { flexDirection: "row", alignItems: "center", gap: 2 },
  btnRow: { flexDirection: "row", gap: 8, alignItems: "center" },
  btn: {
    backgroundColor: "#208AEF",
    borderRadius: 8,
    paddingVertical: 10,
    paddingHorizontal: 16,
    alignItems: "center",
  },
  // コピーは横幅を広めに（設定を変更の右で伸ばす）
  btnFlex: {
    flex: 1,
    backgroundColor: "#208AEF",
    borderRadius: 8,
    paddingVertical: 10,
    paddingHorizontal: 16,
    alignItems: "center",
  },
  btnText: { color: "#fff", fontWeight: "600" },
  btnOutline: {
    borderWidth: 1,
    borderColor: "#208AEF",
    borderRadius: 8,
    paddingVertical: 10,
    paddingHorizontal: 16,
    alignItems: "center",
  },
  btnOutlineText: { color: "#208AEF", fontWeight: "600" },
  // モーダル
  backdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.4)",
    justifyContent: "flex-end",
  },
  sheet: {
    backgroundColor: "#fff",
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
    padding: 20,
    paddingBottom: 40,
    gap: 10,
  },
  sheetTitle: { fontSize: 16, fontWeight: "700", marginBottom: 4 },
  label: { fontSize: 13, color: "#555", marginTop: 4 },
  presetRow: { flexDirection: "row", gap: 8 },
  preset: {
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#ccc",
  },
  presetOn: { borderColor: "#208AEF", backgroundColor: "#E6F1FE" },
  presetText: { color: "#555", fontSize: 13 },
  presetTextOn: { color: "#208AEF", fontWeight: "600" },
  passwordRow: {
    flexDirection: "row",
    alignItems: "center",
    borderWidth: 1,
    borderColor: "#ccc",
    borderRadius: 8,
    paddingRight: 8,
  },
  passwordInput: {
    flex: 1,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 15,
  },
  eyeBtn: { padding: 4 },
});
