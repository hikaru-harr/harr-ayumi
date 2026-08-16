import { useState } from "react";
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

type Props = {
  initialTags: string[]; // 開いた時点の保存済みタグ（編集の元）
  saving: boolean; // 保存中スピナー（保存は親が担当）
  onCancel: () => void;
  onSave: (tags: string[]) => void; // 打ちかけ入力を畳んだ配列を親へ渡す
};

// タグの確認・編集・削除・追加を行うボトムシート。
// 「開いた時だけマウント」する前提なので draft は useState 初期化子で seed する。
export function TagSheet({ initialTags, saving, onCancel, onSave }: Props) {
  const [draft, setDraft] = useState<string[]>(() => [...initialTags]);
  const [newTag, setNewTag] = useState("");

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

  const submit = () => {
    // 追加入力に打ちかけの文字が残っていたら畳み込んで保存に含める
    const pending = newTag.trim();
    onSave(pending ? [...draft, pending] : draft);
  };

  return (
    <Modal visible transparent animationType="slide" onRequestClose={onCancel}>
      <Pressable
        style={styles.backdrop}
        onPress={() => {
          if (!saving) onCancel();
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
            <Pressable onPress={onCancel} disabled={saving} hitSlop={8}>
              <Text style={styles.cancel}>キャンセル</Text>
            </Pressable>
            <Pressable onPress={submit} disabled={saving} hitSlop={8}>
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
  );
}

const styles = StyleSheet.create({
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
