import { useEffect, useState } from "react";
import { Stack } from "expo-router";
import type { Session } from "@supabase/supabase-js";
import { supabase } from "@/lib/supabase";
import { log } from "@/lib/logger";

// ディープリンク/リロードで詳細に直接入っても (tabs) をアンカーにして戻れるようにする
export const unstable_settings = {
  initialRouteName: "(tabs)",
};

export default function RootLayout() {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    log.info("app", "started");
    // 起動時に現在のセッションを取得
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setLoading(false);
    });
    // ログイン/ログアウトの変化を監視
    const { data: sub } = supabase.auth.onAuthStateChange((_event, s) => {
      log.info("auth", s ? "signed in" : "signed out");
      setSession(s);
    });
    return () => sub.subscription.unsubscribe();
  }, []);

  if (loading) return null; // セッション判定中はちらつき防止で何も出さない

  return (
    <Stack screenOptions={{ headerTitleAlign: "center" }}>
      {/* ログイン済みのみアクセス可能。主要ナビは (tabs) の下部タブに集約 */}
      <Stack.Protected guard={!!session}>
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        {/* 詳細はタブ外のフルスクリーンでプッシュ（タブバー無し） */}
        <Stack.Screen
          name="photo"
          options={{ title: "写真", headerBackTitle: "戻る" }}
        />
        <Stack.Screen
          name="shares/[id]"
          options={{ title: "共有", headerBackTitle: "戻る" }}
        />
        <Stack.Screen
          name="logs"
          options={{ title: "ログ", headerBackTitle: "戻る" }}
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
