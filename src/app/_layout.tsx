import { Stack } from "expo-router";

// ディープリンク/リロードで photo に直接入っても index をアンカーにして戻れるようにする
export const unstable_settings = {
  initialRouteName: "index",
};

export default function RootLayout() {
  return (
    <Stack>
      <Stack.Screen name="index" options={{ title: "タイムライン" }} />
      <Stack.Screen
        name="photo"
        options={{ title: "写真", headerBackTitle: "戻る" }}
      />
    </Stack>
  );
}
