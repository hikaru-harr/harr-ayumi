import { useLocalSearchParams } from "expo-router";
import { Image } from "expo-image";
import { useVideoPlayer, VideoView } from "expo-video";
import { StyleSheet, View } from "react-native";

export default function PhotoScreen() {
  const { uri, type } = useLocalSearchParams<{ uri: string; type: string }>();
  const isVideo = type === "video";

  // Hooks は常に呼ぶ。動画でないときは source を null にして再生しない
  const player = useVideoPlayer(isVideo ? uri : null, (p) => {
    p.loop = true;
    p.play();
  });

  if (!uri) return <View style={styles.container} />;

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
});
