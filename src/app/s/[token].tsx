import { useState, useEffect } from "react";
import {
  View,
  Text,
  TextInput,
  FlatList,
  Pressable,
  StyleSheet,
  useWindowDimensions,
} from "react-native";
import { Image } from "expo-image";
import { Stack, useLocalSearchParams } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import JSZip from "jszip";
import { fetchPublicShare, type PublicShareItem } from "@/lib/shares";

const GAP = 2;
const COLUMNS = 3;

type State = {
  loading: boolean;
  name?: string;
  items?: PublicShareItem[];
  error?: string;
};

// Web: 署名URLをダウンロード（別ホストのため新規タブでも開く）
function download(item: PublicShareItem) {
  if (typeof document === "undefined") return;
  const a = document.createElement("a");
  a.href = item.url;
  a.download = item.originalName ?? "";
  a.target = "_blank";
  document.body.appendChild(a);
  a.click();
  a.remove();
}

// 全写真を1つのzipにまとめてダウンロード（クライアント側）
async function downloadAll(items: PublicShareItem[], zipName: string) {
  if (typeof document === "undefined") return;
  const zip = new JSZip();
  for (const [i, item] of items.entries()) {
    const res = await fetch(item.url);
    const blob = await res.blob();
    const ext = item.type === "video" ? "mp4" : "jpg";
    const fname =
      item.originalName || `${String(i + 1).padStart(3, "0")}.${ext}`;
    zip.file(fname, blob);
  }
  const content = await zip.generateAsync({ type: "blob" });
  const url = URL.createObjectURL(content);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${zipName}.zip`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export default function PublicShare() {
  const { token } = useLocalSearchParams<{ token: string }>();
  const { width } = useWindowDimensions();
  const cellSize = (width - GAP * (COLUMNS + 1)) / COLUMNS;

  const [state, setState] = useState<State>({ loading: true });
  const [needPassword, setNeedPassword] = useState(false);
  const [pwError, setPwError] = useState(false);
  const [password, setPassword] = useState("");
  const [zipping, setZipping] = useState(false);

  const load = (pw?: string) => {
    setState({ loading: true });
    fetchPublicShare(token, pw)
      .then((r) => {
        if (r.ok) {
          setNeedPassword(false);
          setState({ loading: false, name: r.name, items: r.items });
        } else if (
          r.error === "password_required" ||
          r.error === "wrong_password"
        ) {
          setNeedPassword(true);
          setPwError(r.error === "wrong_password");
          setState({ loading: false });
        } else {
          setState({ loading: false, error: r.error });
        }
      })
      .catch(() => setState({ loading: false, error: "network" }));
  };

  const handleDownloadAll = async () => {
    if (!state.items?.length) return;
    setZipping(true);
    try {
      await downloadAll(state.items, state.name ?? "share");
    } catch (e: any) {
      console.warn("zip failed:", e?.message ?? e);
    }
    setZipping(false);
  };

  useEffect(() => {
    if (token) load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  if (state.loading) {
    return (
      <View style={styles.center}>
        <Text style={styles.muted}>読み込み中...</Text>
      </View>
    );
  }

  // パスワード入力ゲート
  if (needPassword) {
    return (
      <View style={styles.center}>
        <View style={styles.pwBox}>
          <Ionicons name="lock-closed" size={28} color="#555" />
          <Text style={styles.pwTitle}>パスワードが必要です</Text>
          <TextInput
            style={styles.pwInput}
            placeholder="パスワード"
            secureTextEntry
            autoCapitalize="none"
            value={password}
            onChangeText={setPassword}
            onSubmitEditing={() => load(password.trim())}
          />
          {pwError && <Text style={styles.error}>パスワードが違います</Text>}
          <Pressable style={styles.pwBtn} onPress={() => load(password.trim())}>
            <Text style={styles.pwBtnText}>表示する</Text>
          </Pressable>
        </View>
      </View>
    );
  }

  if (state.error) {
    const msg =
      state.error === "not_found"
        ? "リンクが無効です"
        : state.error === "expired"
          ? "リンクの有効期限が切れています"
          : "表示できませんでした";
    return (
      <View style={styles.center}>
        <Text style={styles.error}>{msg}</Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <Stack.Screen options={{ title: state.name ?? "Ayumi" }} />
      <Pressable
        style={styles.allBtn}
        onPress={handleDownloadAll}
        disabled={zipping || !state.items?.length}
      >
        <Ionicons name="download-outline" size={18} color="#fff" />
        <Text style={styles.allBtnText}>
          {zipping
            ? "準備中..."
            : `すべてダウンロード (${state.items?.length ?? 0})`}
        </Text>
      </Pressable>
      <FlatList
        data={state.items}
        keyExtractor={(m) => m.id}
        numColumns={COLUMNS}
        columnWrapperStyle={styles.row}
        contentContainerStyle={styles.grid}
        ListEmptyComponent={<Text style={styles.muted}>写真がありません</Text>}
        renderItem={({ item }) => (
          <View style={[styles.cell, { width: cellSize, height: cellSize }]}>
            <Image
              source={{ uri: item.url }}
              style={styles.image}
              contentFit="cover"
            />
            <Pressable
              style={styles.dl}
              onPress={() => download(item)}
              hitSlop={8}
            >
              <Ionicons name="download-outline" size={16} color="#fff" />
            </Pressable>
          </View>
        )}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  center: { flex: 1, alignItems: "center", justifyContent: "center", padding: 24 },
  muted: { color: "#888" },
  error: { color: "#c00", fontSize: 14 },
  title: { fontSize: 18, fontWeight: "700", padding: 16 },
  grid: { paddingHorizontal: GAP, paddingBottom: GAP },
  row: { gap: GAP, marginBottom: GAP },
  cell: { borderRadius: 4, backgroundColor: "#eee", overflow: "hidden" },
  image: { flex: 1 },
  dl: {
    position: "absolute",
    right: 4,
    bottom: 4,
    backgroundColor: "rgba(0,0,0,0.55)",
    borderRadius: 14,
    padding: 5,
  },
  // パスワードゲート
  pwBox: {
    width: "100%",
    maxWidth: 320,
    alignItems: "center",
    gap: 12,
  },
  pwTitle: { fontSize: 16, fontWeight: "600" },
  pwInput: {
    width: "100%",
    borderWidth: 1,
    borderColor: "#ccc",
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 15,
  },
  pwBtn: {
    width: "100%",
    backgroundColor: "#208AEF",
    borderRadius: 8,
    paddingVertical: 12,
    alignItems: "center",
  },
  pwBtnText: { color: "#fff", fontWeight: "600" },
  allBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    backgroundColor: "#208AEF",
    margin: 12,
    paddingVertical: 12,
    borderRadius: 8,
  },
  allBtnText: { color: "#fff", fontWeight: "600" },
});
