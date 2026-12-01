import { useState } from "react";
import { View, type StyleProp, type ViewStyle } from "react-native";
import { Image } from "expo-image";
import { ImageOff } from "lucide-react-native";
import { productImageUri } from "@/lib/config";
import { useTheme } from "@/providers/theme";

export function ProductImage({ p, style, rounded = 18 }: { p: { image?: string; imageUrl?: string | null; name?: string }; style?: StyleProp<ViewStyle>; rounded?: number }) {
  const { theme } = useTheme();
  const [failed, setFailed] = useState(false);
  const uri = productImageUri(p);
  return (
    <View style={[{ backgroundColor: theme.imageBg, borderRadius: rounded, overflow: "hidden", alignItems: "center", justifyContent: "center" }, style]}>
      {uri && !failed ? (
        <Image source={{ uri }} style={{ width: "100%", height: "100%" }} contentFit="cover" transition={260} cachePolicy="memory-disk" accessibilityLabel={p.name} onError={() => setFailed(true)} />
      ) : (
        <ImageOff size={26} color="#8a908c" accessibilityLabel="Image unavailable" />
      )}
    </View>
  );
}
