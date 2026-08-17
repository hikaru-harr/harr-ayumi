import { useState, useEffect } from "react";
import { View, Text, FlatList, Pressable, StyleSheet } from "react-native";
import { Stack } from "expo-router";
import {
  getLogs,
  clearLogs,
  subscribeLogs,
  type LogEntry,
  type LogLevel,
} from "@/lib/logger";

const LEVEL_COLOR: Record<LogLevel, string> = {
  debug: "#888",
  info: "#208AEF",
  warn: "#C77700",
  error: "#E5484D",
};

function hhmmss(t: number): string {
  const d = new Date(t);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
}

// アプリ内ログビュー。直近のログ（新しい順）を端末上で確認できる。
export default function Logs() {
  const [logs, setLogs] = useState<LogEntry[]>(getLogs());

  // 新規ログで再描画
  useEffect(() => subscribeLogs(() => setLogs(getLogs())), []);

  return (
    <View style={styles.container}>
      <Stack.Screen
        options={{
          title: "ログ",
          headerRight: () => (
            <Pressable onPress={() => clearLogs()} hitSlop={8}>
              <Text style={styles.clear}>クリア</Text>
            </Pressable>
          ),
        }}
      />
      <FlatList
        data={logs}
        keyExtractor={(_, i) => String(i)}
        contentContainerStyle={styles.list}
        ListEmptyComponent={
          <Text style={styles.empty}>ログはまだありません</Text>
        }
        renderItem={({ item }) => (
          <View style={styles.row}>
            <Text style={styles.time}>{hhmmss(item.t)}</Text>
            <Text style={[styles.level, { color: LEVEL_COLOR[item.level] }]}>
              {item.level}
            </Text>
            <Text style={styles.tag}>{item.tag}</Text>
            <Text style={styles.msg}>{item.msg}</Text>
          </View>
        )}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#fff" },
  list: { padding: 12 },
  empty: { textAlign: "center", marginTop: 48, color: "#888" },
  row: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "baseline",
    gap: 6,
    paddingVertical: 6,
    borderBottomWidth: 1,
    borderBottomColor: "#f0f0f0",
  },
  time: { fontSize: 11, color: "#999", fontVariant: ["tabular-nums"] },
  level: { fontSize: 11, fontWeight: "700", width: 40 },
  tag: { fontSize: 12, color: "#555", fontWeight: "600" },
  msg: { fontSize: 12, color: "#222", flex: 1, minWidth: 120 },
  clear: { color: "#208AEF", fontSize: 15, fontWeight: "600" },
});
