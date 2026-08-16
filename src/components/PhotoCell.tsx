import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { Image } from "expo-image";
import { Ionicons } from "@expo/vector-icons";
import type { Photo } from "@/lib/timeline";

type Props = {
  photo: Photo;
  size: number; // 正方形セルの一辺(px)
  selecting: boolean; // 選択モード中か
  selected: boolean; // この写真が選択済みか
  onPress: () => void;
  onLongPress: () => void;
  onRetry: () => void; // アップロード失敗時の再試行
};

// タイムライン1枚分のセル。画像＋選択チェック・動画バッジ・アップロード中/失敗の
// オーバーレイを状態に応じて重ねる。判定(遷移/選択トグル等)は親が渡すハンドラに委譲。
export function PhotoCell({
  photo,
  size,
  selecting,
  selected,
  onPress,
  onLongPress,
  onRetry,
}: Props) {
  const done = photo.status === "done";
  return (
    <Pressable
      onPress={onPress}
      onLongPress={onLongPress}
      delayLongPress={250}
      style={[styles.cell, { width: size, height: size }]}
    >
      <Image source={{ uri: photo.uri }} style={styles.image} contentFit="cover" />

      {selecting && done && (
        <>
          {selected && <View style={styles.selectedTint} pointerEvents="none" />}
          <View
            style={[
              styles.checkBadge,
              selected ? styles.checkBadgeOn : styles.checkBadgeOff,
            ]}
            pointerEvents="none"
          >
            {selected && <Ionicons name="checkmark" size={15} color="#fff" />}
          </View>
        </>
      )}

      {done && photo.type === "video" && (
        <View style={styles.playBadge} pointerEvents="none">
          <Ionicons name="play" size={22} color="#fff" />
        </View>
      )}

      {photo.status === "uploading" && (
        <View style={styles.overlay}>
          <ActivityIndicator color="#fff" />
        </View>
      )}

      {photo.status === "failed" && (
        <View style={styles.overlay}>
          <Pressable onPress={onRetry} hitSlop={8} style={styles.retryBtn}>
            <Ionicons name="refresh" size={13} color="#fff" />
            <Text style={styles.retryText}>再試行</Text>
          </Pressable>
        </View>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  cell: {
    borderRadius: 4,
    backgroundColor: "#eee",
    overflow: "hidden",
  },
  image: {
    flex: 1,
  },
  overlay: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(0,0,0,0.35)",
  },
  retryBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 4,
    backgroundColor: "rgba(0,0,0,0.6)",
  },
  retryText: {
    color: "#fff",
    fontSize: 11,
    fontWeight: "600",
  },
  playBadge: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: "center",
    justifyContent: "center",
  },
  selectedTint: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: "rgba(32,138,239,0.28)",
  },
  // 右上のチェックバッジ。白リング＋下地でどんな写真でも視認できる
  checkBadge: {
    position: "absolute",
    top: 6,
    right: 6,
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 1.5,
    borderColor: "#fff",
    alignItems: "center",
    justifyContent: "center",
    // 白リングを暗い写真からも分けるための影
    shadowColor: "#000",
    shadowOpacity: 0.3,
    shadowRadius: 2,
    shadowOffset: { width: 0, height: 1 },
    elevation: 3,
  },
  checkBadgeOn: {
    backgroundColor: "#208AEF",
  },
  checkBadgeOff: {
    backgroundColor: "rgba(0,0,0,0.35)",
  },
});
