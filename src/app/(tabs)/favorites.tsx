import {
  View,
  StyleSheet,
  Text,
  SectionList,
  useWindowDimensions,
} from "react-native";
import { useState, useCallback } from "react";
import { router, useFocusEffect } from "expo-router";
import { listFavorites } from "@/lib/memories";
import { COLUMNS, buildSections, type Photo } from "@/lib/timeline";
import { PhotoCell } from "@/components/PhotoCell";

const GAP = 2;

// お気に入り（is_favorite=true）だけをタイムラインと同じグリッドで表示する。
// アップロード/選択は無し。タップで詳細へ。★の変更に追従するためフォーカス毎に再取得。
export default function Favorites() {
  const { width } = useWindowDimensions();
  const cellSize = (width - GAP * (COLUMNS + 1)) / COLUMNS;
  const [photos, setPhotos] = useState<Photo[]>([]);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      listFavorites()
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
        .catch((e) => console.warn("listFavorites failed:", e?.message ?? e));
      return () => {
        active = false;
      };
    }, []),
  );

  const sections = buildSections(photos);

  return (
    <View style={styles.container}>
      <SectionList
        sections={sections}
        keyExtractor={(row) => row.map((p) => p.id).join("-")}
        contentContainerStyle={styles.grid}
        stickySectionHeadersEnabled
        ListEmptyComponent={
          <Text style={styles.empty}>
            まだお気に入りがありません（写真の詳細で★をタップ）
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
  grid: {
    padding: GAP,
    paddingBottom: 96, // フローティングタブバーに最後の行が隠れないよう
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
});
