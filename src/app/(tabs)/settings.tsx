import { View, Text, Pressable, StyleSheet } from "react-native";
import { router } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { supabase } from "@/lib/supabase";

// 設定タブ。ログ確認・ログアウト（今後アカウント/表示設定などをここに集約）。
export default function Settings() {
  return (
    <View style={styles.container}>
      <Pressable
        style={styles.row}
        onPress={() => router.push("/logs")}
        accessibilityRole="button"
      >
        <Ionicons name="document-text-outline" size={22} color="#333" />
        <Text style={styles.rowText}>ログ</Text>
        <Ionicons
          name="chevron-forward"
          size={18}
          color="#bbb"
          style={styles.chevron}
        />
      </Pressable>

      <Pressable
        style={styles.row}
        onPress={() => supabase.auth.signOut()}
        accessibilityRole="button"
      >
        <Ionicons name="log-out-outline" size={22} color="#c00" />
        <Text style={[styles.rowText, styles.danger]}>ログアウト</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#fff",
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 20,
    paddingVertical: 16,
    borderBottomWidth: 1,
    borderBottomColor: "#eee",
  },
  rowText: {
    fontSize: 16,
    color: "#333",
    fontWeight: "600",
  },
  danger: {
    color: "#c00",
  },
  chevron: {
    marginLeft: "auto",
  },
});
