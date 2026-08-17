import { useLocalSearchParams } from "expo-router";
import { Image } from "expo-image";
import { useVideoPlayer, VideoView } from "expo-video";
import { useEffect, useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import {
  getMemoryTags,
  updateMemoryTags,
  getMemoryMedia,
  setFavorite,
} from "@/lib/memories";
import { TagSheet } from "@/components/TagSheet";
import { log, errMsg } from "@/lib/logger";

export default function PhotoScreen() {
  const { id, type } = useLocalSearchParams<{ id: string; type: string }>();
  const isVideo = type === "video";

  // 表示URLは id から取り直した fresh な署名URLのみ使う（params で URL を渡すと
  // リロード時に失効/破損して FILE_NOT_FOUND になるため）。取得できるまでは空。
  const [mediaUri, setMediaUri] = useState<string>("");
  const [favorite, setFavoriteState] = useState(false);

  // Hooks は常に呼ぶ。fresh URL を replaceAsync で入れるので初期ソースは null。
  const player = useVideoPlayer(null, (p) => {
    p.loop = true;
    p.play();
  });

  // マウント時に id から fresh URL を取得。画像は state を更新、動画は player を差し替え。
  useEffect(() => {
    if (!id) return;
    let active = true;
    getMemoryMedia(id)
      .then((m) => {
        if (!active || !m) return;
        setMediaUri(m.uri);
        setFavoriteState(m.isFavorite);
        // 動画は source 差し替え後に再生開始（setup の play は空ソースに対して走るため）
        if (isVideo) {
          player
            .replaceAsync(m.uri)
            .then(() => player.play())
            .catch(() => {});
        }
      })
      .catch((e) => log.warn("photo", `getMemoryMedia failed: ${errMsg(e)}`));
    return () => {
      active = false;
    };
  }, [id, isVideo, player]);

  const [tags, setTags] = useState<string[]>([]);
  // id が無ければ取得しない＝最初からロード完了扱い
  const [loading, setLoading] = useState(() => !!id);
  const [modalOpen, setModalOpen] = useState(false);
  const [saving, setSaving] = useState(false);

  // マウント時に現在のタグを取得（タグ付けは非同期なので都度サーバから読む）
  useEffect(() => {
    if (!id) return;
    let active = true;
    getMemoryTags(id)
      .then((t) => {
        if (active) setTags(t);
      })
      .catch((e) => log.warn("photo", `getMemoryTags failed: ${errMsg(e)}`))
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [id]);

  // TagSheet から整形前の配列を受け取り、保存して表示タグを更新する
  const saveTags = async (next: string[]) => {
    if (!id) return;
    setSaving(true);
    try {
      const saved = await updateMemoryTags(id, next);
      setTags(saved);
      setModalOpen(false);
    } catch (e: any) {
      log.warn("photo", `updateMemoryTags failed: ${errMsg(e)}`);
    } finally {
      setSaving(false);
    }
  };

  // お気に入りをトグル（楽観的更新：失敗したら元に戻す）
  const toggleFavorite = () => {
    const next = !favorite;
    setFavoriteState(next);
    setFavorite(id, next).catch((e) => {
      log.warn("photo", `setFavorite failed: ${errMsg(e)}`);
      setFavoriteState(!next);
    });
  };

  // id が無ければ表示のしようがない（通常は index からの遷移で必ず付く）
  if (!id) return <View style={styles.container} />;

  // タグが無くても手動で付けられるよう、読込中以外は常に開ける
  const tagDisabled = loading;
  const hasTags = tags.length > 0;

  return (
    <View style={styles.container}>
      {isVideo ? (
        <VideoView
          player={player}
          style={styles.media}
          contentFit="contain"
          nativeControls
        />
      ) : mediaUri ? (
        <Image
          source={{ uri: mediaUri }}
          style={styles.media}
          contentFit="contain"
        />
      ) : null}

      {/* 右下の操作ボタン列（お気に入り・タグ…を縦積み） */}
      <View style={styles.actions} pointerEvents="box-none">
        <Pressable
          onPress={toggleFavorite}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel={favorite ? "お気に入りを解除" : "お気に入りに追加"}
          style={styles.actionBtn}
        >
          <Ionicons
            name={favorite ? "star" : "star-outline"}
            size={24}
            color={favorite ? "#FFC93C" : "#fff"}
          />
        </Pressable>
        <Pressable
          onPress={() => setModalOpen(true)}
          disabled={tagDisabled}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel="タグを確認・編集"
          style={[styles.actionBtn, tagDisabled && styles.actionBtnDisabled]}
        >
          <Ionicons
            name="pricetags"
            size={24}
            color={tagDisabled ? "#888" : "#fff"}
          />
          {hasTags && <View style={styles.tagDot} pointerEvents="none" />}
        </Pressable>
      </View>

      {/* 開いた時だけマウント（draft を初期タグで seed するため） */}
      {modalOpen && (
        <TagSheet
          initialTags={tags}
          saving={saving}
          onCancel={() => setModalOpen(false)}
          onSave={saveTags}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#000",
  },
  media: {
    flex: 1,
  },
  actions: {
    position: "absolute",
    right: 20,
    bottom: 32,
    gap: 12,
  },
  actionBtn: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: "rgba(0,0,0,0.6)", // 主張しすぎない黒半透明
    alignItems: "center",
    justifyContent: "center",
    // どんな写真の上でも輪郭が立つよう白リング＋影で浮かせる
    borderWidth: 2,
    borderColor: "rgba(255,255,255,0.9)",
    shadowColor: "#000",
    shadowOpacity: 0.35,
    shadowRadius: 5,
    shadowOffset: { width: 0, height: 2 },
    elevation: 5,
  },
  actionBtnDisabled: {
    backgroundColor: "rgba(0,0,0,0.4)", // 押せない＝さらに沈めてリングも暗く
    borderColor: "rgba(255,255,255,0.4)",
  },
  // タグが付いていることを示す小さな点（右上）
  tagDot: {
    position: "absolute",
    top: 8,
    right: 8,
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: "#208AEF",
    borderWidth: 1.5,
    borderColor: "#fff",
  },
});
