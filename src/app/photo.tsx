import { useLocalSearchParams } from "expo-router";
import { Image } from "expo-image";
import { useVideoPlayer, VideoView } from "expo-video";
import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { getMemoryTags, updateMemoryTags } from "@/lib/memories";

export default function PhotoScreen() {
  const { id, uri, type } = useLocalSearchParams<{
    id: string;
    uri: string;
    type: string;
  }>();
  const isVideo = type === "video";

  // Hooks は常に呼ぶ。動画でないときは source を null にして再生しない
  const player = useVideoPlayer(isVideo ? uri : null, (p) => {
    p.loop = true;
    p.play();
  });

  const [tags, setTags] = useState<string[]>([]);
  // id が無ければ取得しない＝最初からロード完了扱い
  const [loading, setLoading] = useState(() => !!id);
  const [modalOpen, setModalOpen] = useState(false);
  const [draft, setDraft] = useState<string[]>([]);
  const [newTag, setNewTag] = useState("");
  const [saving, setSaving] = useState(false);

  // マウント時に現在のタグを取得（タグ付けは非同期なので都度サーバから読む）
  useEffect(() => {
    if (!id) return;
    let active = true;
    getMemoryTags(id)
      .then((t) => {
        if (active) setTags(t);
      })
      .catch((e) => console.warn("getMemoryTags failed:", e?.message ?? e))
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [id]);

  const openModal = () => {
    setDraft([...tags]);
    setNewTag("");
    setModalOpen(true);
  };

  const editDraft = (index: number, value: string) =>
    setDraft((prev) => prev.map((t, i) => (i === index ? value : t)));

  const removeDraft = (index: number) =>
    setDraft((prev) => prev.filter((_, i) => i !== index));

  const addDraft = () => {
    const v = newTag.trim();
    if (!v) return;
    setDraft((prev) => [...prev, v]);
    setNewTag("");
  };

  const save = async () => {
    if (!id) return;
    // 追加入力に打ちかけの文字が残っていたら畳み込む
    const pending = newTag.trim();
    const next = pending ? [...draft, pending] : draft;
    setSaving(true);
    try {
      const saved = await updateMemoryTags(id, next);
      setTags(saved);
      setModalOpen(false);
    } catch (e: any) {
      console.warn("updateMemoryTags failed:", e?.message ?? e);
    } finally {
      setSaving(false);
    }
  };

  if (!uri) return <View style={styles.container} />;

  const tagDisabled = loading || tags.length === 0;

  return (
    <View style={styles.container}>
      {isVideo ? (
        <VideoView
          player={player}
          style={styles.media}
          contentFit="contain"
          nativeControls
        />
      ) : (
        <Image source={{ uri }} style={styles.media} contentFit="contain" />
      )}

      {/* 右下の操作ボタン列（今後お気に入り等をここに縦積みする） */}
      <View style={styles.actions} pointerEvents="box-none">
        <Pressable
          onPress={openModal}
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
        </Pressable>
      </View>

      <Modal
        visible={modalOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setModalOpen(false)}
      >
        <Pressable
          style={styles.backdrop}
          onPress={() => {
            if (!saving) setModalOpen(false);
          }}
        >
          {/* シート内タップで閉じないよう伝播を止める */}
          <Pressable style={styles.sheet} onPress={() => {}}>
            <Text style={styles.sheetTitle}>タグ</Text>

            <ScrollView style={styles.list} keyboardShouldPersistTaps="handled">
              {draft.length === 0 ? (
                <Text style={styles.empty}>タグがありません</Text>
              ) : (
                draft.map((t, i) => (
                  <View key={i} style={styles.row}>
                    <TextInput
                      value={t}
                      onChangeText={(v) => editDraft(i, v)}
                      style={styles.input}
                      placeholder="タグ名"
                    />
                    <Pressable onPress={() => removeDraft(i)} hitSlop={8}>
                      <Ionicons name="close-circle" size={22} color="#c00" />
                    </Pressable>
                  </View>
                ))
              )}

              <View style={styles.row}>
                <TextInput
                  value={newTag}
                  onChangeText={setNewTag}
                  onSubmitEditing={addDraft}
                  style={styles.input}
                  placeholder="タグを追加"
                  returnKeyType="done"
                />
                <Pressable onPress={addDraft} hitSlop={8}>
                  <Ionicons name="add-circle" size={22} color="#208AEF" />
                </Pressable>
              </View>
            </ScrollView>

            <View style={styles.footer}>
              <Pressable
                onPress={() => setModalOpen(false)}
                disabled={saving}
                hitSlop={8}
              >
                <Text style={styles.cancel}>キャンセル</Text>
              </Pressable>
              <Pressable onPress={save} disabled={saving} hitSlop={8}>
                {saving ? (
                  <ActivityIndicator color="#208AEF" />
                ) : (
                  <Text style={styles.save}>保存</Text>
                )}
              </Pressable>
            </View>
          </Pressable>
        </Pressable>
      </Modal>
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
    maxHeight: "70%",
  },
  sheetTitle: {
    fontSize: 16,
    fontWeight: "700",
    marginBottom: 12,
  },
  list: {
    flexGrow: 0,
  },
  empty: {
    color: "#888",
    paddingVertical: 12,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingVertical: 6,
  },
  input: {
    flex: 1,
    fontSize: 16,
    paddingVertical: 8,
    paddingHorizontal: 10,
    borderWidth: 1,
    borderColor: "#ddd",
    borderRadius: 8,
  },
  footer: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginTop: 16,
  },
  cancel: {
    color: "#888",
    fontSize: 15,
    fontWeight: "600",
  },
  save: {
    color: "#208AEF",
    fontSize: 15,
    fontWeight: "700",
  },
});
