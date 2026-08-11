import { useState } from "react";
import {
  View,
  TextInput,
  Pressable,
  Text,
  StyleSheet,
  ActivityIndicator,
} from "react-native";
import { supabase } from "@/lib/supabase";

export default function Login() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const handle = async (mode: "signin" | "signup") => {
    setLoading(true);
    setMessage(null);
    const { error } =
      mode === "signin"
        ? await supabase.auth.signInWithPassword({ email, password })
        : await supabase.auth.signUp({ email, password });
    if (error) setMessage(error.message);
    // 成功後の画面遷移は③の認証ガードで行う
    setLoading(false);
  };

  return (
    <View style={styles.container}>
      <Text style={styles.title}>Ayumi</Text>

      <TextInput
        style={styles.input}
        placeholder="メールアドレス"
        autoCapitalize="none"
        keyboardType="email-address"
        value={email}
        onChangeText={setEmail}
      />
      <TextInput
        style={styles.input}
        placeholder="パスワード"
        secureTextEntry
        value={password}
        onChangeText={setPassword}
      />

      {message && <Text style={styles.message}>{message}</Text>}

      <Pressable
        style={styles.btn}
        onPress={() => handle("signin")}
        disabled={loading}
      >
        <Text style={styles.btnText}>ログイン</Text>
      </Pressable>
      <Pressable
        style={[styles.btn, styles.btnOutline]}
        onPress={() => handle("signup")}
        disabled={loading}
      >
        <Text style={styles.btnOutlineText}>新規登録</Text>
      </Pressable>

      {loading && <ActivityIndicator style={styles.spinner} />}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: "center",
    padding: 24,
    gap: 12,
  },
  title: {
    fontSize: 32,
    fontWeight: "700",
    textAlign: "center",
    marginBottom: 12,
  },
  input: {
    borderWidth: 1,
    borderColor: "#ccc",
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 16,
  },
  message: {
    color: "#c00",
    fontSize: 13,
  },
  btn: {
    backgroundColor: "#208AEF",
    borderRadius: 8,
    paddingVertical: 12,
    alignItems: "center",
  },
  btnText: {
    color: "#fff",
    fontSize: 16,
    fontWeight: "600",
  },
  btnOutline: {
    backgroundColor: "transparent",
    borderWidth: 1,
    borderColor: "#208AEF",
  },
  btnOutlineText: {
    color: "#208AEF",
    fontSize: 16,
    fontWeight: "600",
  },
  spinner: {
    marginTop: 12,
  },
});
