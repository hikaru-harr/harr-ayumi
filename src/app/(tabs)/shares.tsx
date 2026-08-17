import { useState, useCallback } from "react";
import {
  View,
  Text,
  TextInput,
  Pressable,
  FlatList,
  Modal,
  StyleSheet,
} from "react-native";
import { router, useFocusEffect } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import {
  createShare,
  listShares,
  publishShare,
  deleteShare,
  type Share,
} from "@/lib/shares";
import { log, errMsg } from "@/lib/logger";

const DAY = 86400000;
const PRESETS = [
  { label: "7日", days: 7 },
  { label: "30日", days: 30 },
  { label: "1年", days: 365 },
];

export default function SharesScreen() {
  const [shares, setShares] = useState<Share[]>([]);
  const [confirmShare, setConfirmShare] = useState<Share | null>(null);
  const [deleting, setDeleting] = useState(false);

  // 作成モーダル
  const [createOpen, setCreateOpen] = useState(false);
  const [name, setName] = useState("");
  const [withLink, setWithLink] = useState(false);
  const [days, setDays] = useState(7);
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [creating, setCreating] = useState(false);

  const reload = () => {
    listShares()
      .then(setShares)
      .catch((e) => log.warn("shares", `listShares failed: ${errMsg(e)}`));
  };

  // タブに戻るたび最新化（共有の作成/削除に追従）
  useFocusEffect(
    useCallback(() => {
      reload();
    }, []),
  );

  const openCreate = () => {
    setName("");
    setWithLink(false);
    setDays(7);
    setPassword("");
    setShowPassword(false);
    setCreateOpen(true);
  };

  const handleCreate = async () => {
    const trimmed = name.trim();
    if (!trimmed || creating) return;
    setCreating(true);
    try {
      const id = await createShare(trimmed);
      // 共有リンクも発行する場合は続けて publish（期限＋任意パスワード）
      if (withLink) {
        await publishShare(id, Date.now() + days * DAY, password.trim() || null);
      }
      setCreateOpen(false);
      reload();
    } catch (e: any) {
      log.warn("shares", `createShare failed: ${errMsg(e)}`);
    } finally {
      setCreating(false);
    }
  };

  const handleDelete = async () => {
    if (!confirmShare) return;
    setDeleting(true);
    try {
      await deleteShare(confirmShare.id);
      setConfirmShare(null);
      reload();
    } catch (e: any) {
      log.warn("shares", `deleteShare failed: ${errMsg(e)}`);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <View style={styles.container}>
      <FlatList
        data={shares}
        keyExtractor={(s) => s.id}
        contentContainerStyle={styles.list}
        ListEmptyComponent={
          <Text style={styles.empty}>
            右下の＋から共有を作成できます
          </Text>
        }
        renderItem={({ item }) => (
          <View style={styles.row}>
            <Pressable
              style={styles.rowMain}
              onPress={() =>
                router.push({
                  pathname: "/shares/[id]",
                  params: { id: item.id, name: item.name },
                })
              }
            >
              <Text style={styles.rowName}>{item.name}</Text>
              {item.shareToken ? (
                <View style={styles.rowMeta}>
                  <Ionicons name="link" size={12} color="#888" />
                  <Text style={styles.rowMetaText}>リンク公開中</Text>
                  {item.hasPassword && (
                    <Ionicons name="lock-closed" size={12} color="#888" />
                  )}
                </View>
              ) : null}
            </Pressable>
            <Pressable
              onPress={() => setConfirmShare(item)}
              hitSlop={8}
              style={styles.rowTrash}
              accessibilityRole="button"
              accessibilityLabel={`${item.name} を削除`}
            >
              <Ionicons name="trash-outline" size={18} color="#E5484D" />
            </Pressable>
          </View>
        )}
      />

      <Pressable
        style={styles.fab}
        onPress={openCreate}
        accessibilityRole="button"
        accessibilityLabel="共有を作成"
        hitSlop={8}
      >
        <Ionicons name="add" size={32} color="#fff" />
      </Pressable>

      {/* 作成モーダル（名前＋任意で共有リンク/パスワード） */}
      <Modal
        visible={createOpen}
        transparent
        animationType="slide"
        onRequestClose={() => !creating && setCreateOpen(false)}
      >
        <Pressable
          style={styles.backdrop}
          onPress={() => !creating && setCreateOpen(false)}
        >
          <Pressable style={styles.sheet} onPress={() => {}}>
            <Text style={styles.sheetTitle}>共有を作成</Text>

            <Text style={styles.label}>共有名</Text>
            <TextInput
              style={styles.input}
              placeholder="例: 運動会2026・田中さん用"
              value={name}
              onChangeText={setName}
              autoFocus
            />

            <Pressable
              style={styles.toggleRow}
              onPress={() => setWithLink((v) => !v)}
            >
              <Ionicons
                name={withLink ? "checkbox" : "square-outline"}
                size={22}
                color={withLink ? "#208AEF" : "#aaa"}
              />
              <Text style={styles.toggleText}>共有リンクも発行する</Text>
            </Pressable>

            {withLink && (
              <>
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
              </>
            )}

            <Pressable
              onPress={handleCreate}
              disabled={!name.trim() || creating}
              style={[
                styles.btn,
                (!name.trim() || creating) && styles.btnDisabled,
              ]}
            >
              <Text style={styles.btnText}>作成</Text>
            </Pressable>
          </Pressable>
        </Pressable>
      </Modal>

      {/* 共有の削除確認 */}
      <Modal
        visible={confirmShare != null}
        transparent
        animationType="fade"
        onRequestClose={() => !deleting && setConfirmShare(null)}
      >
        <View style={styles.confirmBackdrop}>
          <View style={styles.confirmBox}>
            <Text style={styles.confirmTitle}>共有を削除</Text>
            <Text style={styles.confirmMsg}>
              「{confirmShare?.name}」を削除しますか？写真は削除されず、他の共有や
              タイムラインには残ります。
            </Text>
            <View style={styles.confirmRow}>
              <Pressable
                onPress={() => setConfirmShare(null)}
                disabled={deleting}
                hitSlop={8}
              >
                <Text style={styles.confirmCancel}>キャンセル</Text>
              </Pressable>
              <Pressable onPress={handleDelete} disabled={deleting} hitSlop={8}>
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
  list: { padding: 16, paddingBottom: 96 },
  row: {
    flexDirection: "row",
    alignItems: "center",
    borderBottomWidth: 1,
    borderBottomColor: "#eee",
  },
  rowMain: {
    flex: 1,
    paddingVertical: 14,
    gap: 4,
  },
  rowName: { fontSize: 16 },
  rowMeta: { flexDirection: "row", alignItems: "center", gap: 4 },
  rowMetaText: { fontSize: 12, color: "#888" },
  rowTrash: { padding: 8 },
  empty: { textAlign: "center", marginTop: 48, color: "#888" },
  fab: {
    position: "absolute",
    right: 24,
    bottom: 92, // フローティングタブバーの上に出す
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
  // 作成モーダル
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
  input: {
    borderWidth: 1,
    borderColor: "#ccc",
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 15,
  },
  toggleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingVertical: 6,
    marginTop: 4,
  },
  toggleText: { fontSize: 15, color: "#222" },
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
  btn: {
    backgroundColor: "#208AEF",
    borderRadius: 8,
    paddingVertical: 12,
    alignItems: "center",
    marginTop: 8,
  },
  btnDisabled: { backgroundColor: "#aaa" },
  btnText: { color: "#fff", fontWeight: "600", fontSize: 15 },
  // 削除確認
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
  confirmMsg: { fontSize: 14, color: "#444", lineHeight: 20, marginBottom: 20 },
  confirmRow: {
    flexDirection: "row",
    justifyContent: "flex-end",
    alignItems: "center",
    gap: 24,
  },
  confirmCancel: { color: "#888", fontSize: 15, fontWeight: "600" },
  confirmDelete: { color: "#E5484D", fontSize: 15, fontWeight: "700" },
});
