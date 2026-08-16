import {
  View,
  StyleSheet,
  Text,
  TextInput,
  SectionList,
  ScrollView,
  Pressable,
  useWindowDimensions,
} from "react-native";
import { useState, useCallback } from "react";
import { router, useFocusEffect } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { Ionicons } from "@expo/vector-icons";
import { listMemories } from "@/lib/memories";
import {
  COLUMNS,
  buildSections,
  filterPhotos,
  type Photo,
} from "@/lib/timeline";
import { addRecent, removeRecent } from "@/lib/search-history";
import { PhotoCell } from "@/components/PhotoCell";

const GAP = 2;
const HISTORY_KEY = "ayumi.searchHistory";
// Web(React Native Web)のTextInputに付くブラウザ既定のフォーカスアウトラインを消す。
// RN の型に無い web 専用プロパティのため any でキャストして渡す。
const NO_OUTLINE: Record<string, string> = { outlineStyle: "none" };

// 検索タブ。未入力時は「最近の検索」履歴、入力時はタグ＋ファイル名の絞り込み結果を表示。
export default function Search() {
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const cellSize = (width - GAP * (COLUMNS + 1)) / COLUMNS;
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [query, setQuery] = useState("");
  const [history, setHistory] = useState<string[]>([]);
  const [focused, setFocused] = useState(false);

  // タブに戻るたび最新化（写真とタグ、履歴を読む）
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
      AsyncStorage.getItem(HISTORY_KEY)
        .then((raw) => {
          if (active && raw) setHistory(JSON.parse(raw));
        })
        .catch(() => {});
      return () => {
        active = false;
      };
    }, []),
  );

  const persist = (next: string[]) => {
    setHistory(next);
    AsyncStorage.setItem(HISTORY_KEY, JSON.stringify(next)).catch(() => {});
  };

  const commitSearch = () => {
    if (query.trim()) persist(addRecent(history, query));
  };

  const showHistory = !query.trim();
  const sections = buildSections(filterPhotos(photos, query));

  return (
    <View style={styles.container}>
      <View
        style={[
          styles.searchBar,
          { marginTop: insets.top + 8 },
          focused && styles.searchBarFocused,
        ]}
      >
        <Ionicons
          name="search"
          size={18}
          color={focused ? "#208AEF" : "#888"}
        />
        <TextInput
          value={query}
          onChangeText={setQuery}
          onSubmitEditing={commitSearch}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          placeholder="タグ・ファイル名で検索"
          placeholderTextColor="#999"
          style={[styles.searchInput, NO_OUTLINE]}
          returnKeyType="search"
          autoCorrect={false}
        />
        {query.length > 0 && (
          <Pressable onPress={() => setQuery("")} hitSlop={8}>
            <Ionicons name="close-circle" size={18} color="#bbb" />
          </Pressable>
        )}
      </View>

      {showHistory ? (
        <ScrollView keyboardShouldPersistTaps="handled">
          {history.length === 0 ? (
            <View style={styles.emptyBox}>
              <Ionicons name="search-outline" size={40} color="#ccc" />
              <Text style={styles.empty}>タグやファイル名で検索</Text>
            </View>
          ) : (
            <>
              <View style={styles.historyHead}>
                <Text style={styles.historyTitle}>最近の検索</Text>
                <Pressable onPress={() => persist([])} hitSlop={8}>
                  <Text style={styles.clearAll}>すべて消去</Text>
                </Pressable>
              </View>
              {history.map((term) => (
                <View key={term} style={styles.historyRow}>
                  <Pressable
                    style={styles.historyTermBtn}
                    onPress={() => setQuery(term)}
                  >
                    <Ionicons name="time-outline" size={18} color="#888" />
                    <Text style={styles.historyTerm}>{term}</Text>
                  </Pressable>
                  <Pressable
                    onPress={() => persist(removeRecent(history, term))}
                    hitSlop={8}
                  >
                    <Ionicons name="close" size={18} color="#bbb" />
                  </Pressable>
                </View>
              ))}
            </>
          )}
        </ScrollView>
      ) : (
        <SectionList
          sections={sections}
          keyExtractor={(row) => row.map((p) => p.id).join("-")}
          contentContainerStyle={styles.grid}
          stickySectionHeadersEnabled
          keyboardShouldPersistTaps="handled"
          ListEmptyComponent={
            <View style={styles.emptyBox}>
              <Ionicons name="sad-outline" size={40} color="#ccc" />
              <Text style={styles.empty}>一致する写真がありません</Text>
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
                  onPress={() => {
                    commitSearch();
                    router.push({
                      pathname: "/photo",
                      params: { id: p.id, type: p.type },
                    });
                  }}
                  onLongPress={() => {}}
                  onRetry={() => {}}
                />
              ))}
            </View>
          )}
        />
      )}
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
    marginBottom: 8,
    paddingHorizontal: 14,
    height: 46,
    borderRadius: 14,
    backgroundColor: "#fff",
    borderWidth: 1,
    borderColor: "#e2e2e6",
    // 浮きすぎない微かな影
    shadowColor: "#000",
    shadowOpacity: 0.05,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
  },
  searchBarFocused: {
    borderColor: "#208AEF",
    shadowOpacity: 0.12,
  },
  searchInput: {
    flex: 1,
    fontSize: 16,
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
  historyHead: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 4,
  },
  historyTitle: {
    fontSize: 13,
    fontWeight: "700",
    color: "#666",
  },
  clearAll: {
    fontSize: 13,
    color: "#208AEF",
  },
  historyRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
  },
  historyTermBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingVertical: 12,
  },
  historyTerm: {
    fontSize: 15,
    color: "#222",
  },
});
