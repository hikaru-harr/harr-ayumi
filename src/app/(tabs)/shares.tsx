import { useState, useCallback } from "react";
import {
  View,
  Text,
  TextInput,
  Pressable,
  FlatList,
  StyleSheet,
} from "react-native";
import { router, useFocusEffect } from "expo-router";
import { createShare, listShares, type Share } from "@/lib/shares";

export default function SharesScreen() {
  const [shares, setShares] = useState<Share[]>([]);
  const [name, setName] = useState("");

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
          <Pressable
            style={styles.row}
            onPress={() =>
              router.push({
                pathname: "/shares/[id]",
                params: { id: item.id, name: item.name },
              })
            }
          >
            <Text style={styles.rowName}>{item.name}</Text>
          </Pressable>
        )}
      />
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
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: "#eee",
  },
  rowName: {
    fontSize: 16,
  },
  empty: {
    textAlign: "center",
    marginTop: 48,
    color: "#888",
  },
});
