import { View, Text, Pressable, StyleSheet } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { supabase } from "@/lib/supabase";

// 設定タブ。まずはログアウトのみ（今後アカウント/表示設定などをここに集約）。
export default function Settings() {
  return (
    <View style={styles.container}>
      <Pressable
        style={styles.row}
        onPress={() => supabase.auth.signOut()}
        accessibilityRole="button"
      >
        <Ionicons name="log-out-outline" size={22} color="#c00" />
        <Text style={styles.rowText}>ログアウト</Text>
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
    color: "#c00",
    fontWeight: "600",
  },
});
