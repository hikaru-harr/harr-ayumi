import {
  View,
  StyleSheet,
  Text,
  TextInput,
  SectionList,
  Pressable,
  useWindowDimensions,
} from "react-native";
import { useState, useCallback } from "react";
import { router, useFocusEffect } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { listMemories } from "@/lib/memories";
import {
  COLUMNS,
  buildSections,
  filterPhotos,
  type Photo,
} from "@/lib/timeline";
import { PhotoCell } from "@/components/PhotoCell";

const GAP = 2;

// 検索タブ。全 memories を読み、タグ＋ファイル名の部分一致で絞り込んでグリッド表示。
export default function Search() {
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const cellSize = (width - GAP * (COLUMNS + 1)) / COLUMNS;
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [query, setQuery] = useState("");

  // タブに戻るたび最新化（タグ付けやアップロードで内容が変わるため）
  useFocusEffect(
    useCallback(() => {
      let active = true;
      listMemories()
        .then((items) => {
          if (!active) return;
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
          );
        })
        .catch((e) => console.warn("listMemories failed:", e?.message ?? e));
      return () => {
        active = false;
      };
    }, []),
  );

  const sections = buildSections(filterPhotos(photos, query));

  return (
    <View style={styles.container}>
      <View style={[styles.searchBar, { marginTop: insets.top + 8 }]}>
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

      <SectionList
        sections={sections}
        keyExtractor={(row) => row.map((p) => p.id).join("-")}
        contentContainerStyle={styles.grid}
        stickySectionHeadersEnabled
        keyboardShouldPersistTaps="handled"
        ListEmptyComponent={
          <View style={styles.emptyBox}>
            <Ionicons
              name={query.trim() ? "sad-outline" : "search-outline"}
              size={40}
              color="#ccc"
            />
            <Text style={styles.empty}>
              {query.trim()
                ? "一致する写真がありません"
                : "タグやファイル名で検索"}
            </Text>
          </View>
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
                selecting={false}
                selected={false}
                onPress={() =>
                  router.push({
                    pathname: "/photo",
                    params: { id: p.id, type: p.type },
                  })
                }
                onLongPress={() => {}}
                onRetry={() => {}}
              />
            ))}
          </View>
        )}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  searchBar: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginHorizontal: 12,
    marginTop: 8,
    marginBottom: 4,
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
  grid: {
    padding: GAP,
    paddingBottom: 96, // フローティングタブバー分
  },
  rowContainer: {
    flexDirection: "row",
    gap: GAP,
    marginBottom: GAP,
  },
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
  emptyBox: {
    alignItems: "center",
    marginTop: 80,
    gap: 10,
  },
  empty: {
    textAlign: "center",
    color: "#999",
    fontSize: 14,
  },
});
