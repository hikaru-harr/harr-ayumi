import { useState, useEffect } from "react";
import {
  View,
  Text,
  FlatList,
  StyleSheet,
  useWindowDimensions,
} from "react-native";
import { Image } from "expo-image";
import { Stack, useLocalSearchParams } from "expo-router";
import { listShareMemories, type MemoryItem } from "@/lib/memories";

const GAP = 2;
const COLUMNS = 3;

export default function ShareDetail() {
  const { id, name } = useLocalSearchParams<{ id: string; name?: string }>();
  const { width } = useWindowDimensions();
  const cellSize = (width - GAP * (COLUMNS + 1)) / COLUMNS;
  const [items, setItems] = useState<MemoryItem[]>([]);

  useEffect(() => {
    if (!id) return;
    listShareMemories(id)
      .then(setItems)
      .catch((e) => console.warn("listShareMemories failed:", e?.message ?? e));
  }, [id]);

  return (
    <View style={styles.container}>
      <Stack.Screen options={{ title: name ?? "共有" }} />
      <FlatList
        data={items}
        keyExtractor={(m) => m.id}
        numColumns={COLUMNS}
        columnWrapperStyle={styles.row}
        contentContainerStyle={styles.grid}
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
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  grid: { padding: GAP },
  row: { gap: GAP, marginBottom: GAP },
  cell: { borderRadius: 4, backgroundColor: "#eee" },
  empty: { textAlign: "center", marginTop: 48, color: "#888" },
});
