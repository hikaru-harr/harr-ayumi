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
  deleteShare,
  type Share,
} from "@/lib/shares";

export default function SharesScreen() {
  const [shares, setShares] = useState<Share[]>([]);
  const [name, setName] = useState("");
  const [confirmShare, setConfirmShare] = useState<Share | null>(null);
  const [deleting, setDeleting] = useState(false);

  const reload = () => {
    listShares()
      .then(setShares)
      .catch((e) => console.warn("listShares failed:", e?.message ?? e));
  };

  // タブに戻るたび最新化（共有の作成/削除に追従）
  useFocusEffect(
    useCallback(() => {
      reload();
    }, []),
  );

  const handleDelete = async () => {
    if (!confirmShare) return;
    setDeleting(true);
    try {
      await deleteShare(confirmShare.id);
      setConfirmShare(null);
      reload();
    } catch (e: any) {
      console.warn("deleteShare failed:", e?.message ?? e);
    } finally {
      setDeleting(false);
    }
  };

  const handleCreate = async () => {
    const trimmed = name.trim();
    if (!trimmed) return;
    try {
      await createShare(trimmed);
      setName("");
      reload();
    } catch (e: any) {
      console.warn("createShare failed:", e?.message ?? e);
    }
  };

  return (
    <View style={styles.container}>
      <View style={styles.createRow}>
        <TextInput
          style={styles.input}
          placeholder="共有名（例: 運動会2026・田中さん用）"
          value={name}
          onChangeText={setName}
          onSubmitEditing={handleCreate}
        />
        <Pressable style={styles.btn} onPress={handleCreate}>
          <Text style={styles.btnText}>作成</Text>
        </Pressable>
      </View>

      <FlatList
        data={shares}
        keyExtractor={(s) => s.id}
        ListEmptyComponent={
          <Text style={styles.empty}>共有はまだありません</Text>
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
  container: {
    flex: 1,
    padding: 16,
  },
  createRow: {
    flexDirection: "row",
    gap: 8,
    marginBottom: 16,
  },
  input: {
    flex: 1,
    borderWidth: 1,
    borderColor: "#ccc",
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    fontSize: 15,
  },
  btn: {
    backgroundColor: "#208AEF",
    borderRadius: 8,
    paddingHorizontal: 16,
    justifyContent: "center",
  },
  btnText: {
    color: "#fff",
    fontWeight: "600",
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    borderBottomWidth: 1,
    borderBottomColor: "#eee",
  },
  rowMain: {
    flex: 1,
    paddingVertical: 14,
  },
  rowTrash: {
    padding: 8,
  },
  rowName: {
    fontSize: 16,
  },
  empty: {
    textAlign: "center",
    marginTop: 48,
    color: "#888",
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
});
