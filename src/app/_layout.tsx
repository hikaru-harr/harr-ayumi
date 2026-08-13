import { useEffect, useState } from "react";
import { Stack, router } from "expo-router";
import { Pressable, Text } from "react-native";
import type { Session } from "@supabase/supabase-js";
import { supabase } from "@/lib/supabase";

// ディープリンク/リロードで photo に直接入っても index をアンカーにして戻れるようにする
export const unstable_settings = {
  initialRouteName: "index",
};

export default function RootLayout() {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    // 起動時に現在のセッションを取得
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setLoading(false);
    });
    // ログイン/ログアウトの変化を監視
    const { data: sub } = supabase.auth.onAuthStateChange((_event, s) => {
      setSession(s);
    });
    return () => sub.subscription.unsubscribe();
  }, []);

  if (loading) return null; // セッション判定中はちらつき防止で何も出さない

  return (
    <Stack screenOptions={{ headerTitleAlign: "center" }}>
      {/* ログイン済みのみアクセス可能 */}
      <Stack.Protected guard={!!session}>
        <Stack.Screen
          name="index"
          options={{
            title: "タイムライン",
            headerLeft: () => (
              <Pressable onPress={() => router.push("/shares")} hitSlop={8}>
                <Text style={{ color: "#208AEF", fontSize: 15 }}>共有</Text>
              </Pressable>
            ),
            headerRight: () => (
              <Pressable onPress={() => supabase.auth.signOut()} hitSlop={8}>
                <Text style={{ color: "#208AEF", fontSize: 15 }}>
                  ログアウト
                </Text>
              </Pressable>
            ),
          }}
        />
        <Stack.Screen
          name="photo"
          options={{ title: "写真", headerBackTitle: "戻る" }}
        />
        <Stack.Screen
          name="shares"
          options={{ title: "共有", headerBackTitle: "戻る" }}
        />
        <Stack.Screen
          name="shares/[id]"
          options={{ title: "共有", headerBackTitle: "戻る" }}
        />
      </Stack.Protected>

      {/* 未ログインのみアクセス可能 */}
      <Stack.Protected guard={!session}>
        <Stack.Screen name="login" options={{ headerShown: false }} />
      </Stack.Protected>

      {/* 公開共有ページ（ログイン有無に関わらずアクセス可） */}
      <Stack.Screen name="s/[token]" options={{ title: "Ayumi" }} />
    </Stack>
  );
}
