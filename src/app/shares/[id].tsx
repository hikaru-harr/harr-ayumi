import { useState, useEffect } from "react";
import {
  View,
  Text,
  FlatList,
  Pressable,
  TextInput,
  Modal,
  StyleSheet,
  useWindowDimensions,
} from "react-native";
import { Image } from "expo-image";
import { Stack, useLocalSearchParams } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { listShareMemories, type MemoryItem } from "@/lib/memories";
import {
  getShare,
  publishShare,
  unpublishShare,
  type Share,
} from "@/lib/shares";

const GAP = 2;
const COLUMNS = 3;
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
  const { width } = useWindowDimensions();
  const cellSize = (width - GAP * (COLUMNS + 1)) / COLUMNS;

  const [items, setItems] = useState<MemoryItem[]>([]);
  const [share, setShare] = useState<Share | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [days, setDays] = useState(7);
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    if (!id) return;
    listShareMemories(id)
      .then(setItems)
      .catch((e) => console.warn("listShareMemories failed:", e?.message ?? e));
    getShare(id)
      .then(setShare)
      .catch((e) => console.warn("getShare failed:", e?.message ?? e));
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
      console.warn("publishShare failed:", e?.message ?? e);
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
      console.warn("unpublishShare failed:", e?.message ?? e);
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
      console.warn("copy failed:", e?.message ?? e);
    }
  };

  const expiryLabel =
    share?.expiresAt == null
      ? "無期限"
      : `${new Date(share.expiresAt).toLocaleDateString()} まで有効`;

  const header = (
    <View style={styles.linkSection}>
      <Text style={styles.linkTitle}>共有リンク</Text>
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
            <Pressable onPress={copyUrl} style={styles.btn}>
              <Text style={styles.btnText}>コピー</Text>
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
      <FlatList
        data={items}
        keyExtractor={(m) => m.id}
        numColumns={COLUMNS}
        columnWrapperStyle={styles.row}
        contentContainerStyle={styles.grid}
        ListHeaderComponent={header}
        ListEmptyComponent={
          <Text style={styles.empty}>この共有にはまだ写真がありません</Text>
        }
        renderItem={({ item }) => (
          <Image
            source={{ uri: item.uri }}
            style={[styles.cell, { width: cellSize, height: cellSize }]}
            contentFit="cover"
          />
        )}
      />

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
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  grid: { padding: GAP },
  row: { gap: GAP, marginBottom: GAP },
  cell: { borderRadius: 4, backgroundColor: "#eee" },
  empty: { textAlign: "center", marginTop: 24, color: "#888" },
  linkSection: {
    padding: 16,
    borderBottomWidth: 1,
    borderBottomColor: "#eee",
    gap: 10,
  },
  linkTitle: { fontSize: 15, fontWeight: "700" },
  meta: { fontSize: 12, color: "#888" },
  unpublishBtn: {
    alignItems: "center",
    paddingVertical: 8,
  },
  unpublishText: { color: "#d00", fontSize: 13 },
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
  btnRow: { flexDirection: "row", gap: 8 },
  btn: {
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
