import { View, StyleSheet, Text } from "react-native";
import { useState, useCallback } from "react";
import { router, useFocusEffect } from "expo-router";
import { listFavorites } from "@/lib/memories";
import { type Photo } from "@/lib/timeline";
import { SelectablePhotoGrid } from "@/components/SelectablePhotoGrid";
import { log, errMsg } from "@/lib/logger";

// お気に入り（is_favorite=true）だけを共通グリッドで表示。長押しで選択→共有/削除も可能。
// ★の変更に追従するためフォーカス毎に再取得。
export default function Favorites() {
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
        .catch((e) => log.warn("favorites", `listFavorites failed: ${errMsg(e)}`));
      return () => {
        active = false;
      };
    }, []),
  );

  return (
    <View style={styles.container}>
      <SelectablePhotoGrid
        photos={photos}
        onPressPhoto={(p) =>
          router.push({ pathname: "/photo", params: { id: p.id, type: p.type } })
        }
        onDeleted={(ids) =>
          setPhotos((prev) => prev.filter((p) => !ids.includes(p.id)))
        }
        emptyComponent={
          <Text style={styles.empty}>
            まだお気に入りがありません（写真の詳細で★をタップ）
          </Text>
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  empty: {
    textAlign: "center",
    marginTop: 48,
    color: "#888",
  },
});
