import { useState } from "react";
import { FlatList, Modal, Pressable, StatusBar, StyleSheet, useWindowDimensions, View } from "react-native";
import { Image } from "expo-image";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Animated, { runOnJS, useAnimatedStyle, useSharedValue, withSpring, withTiming } from "react-native-reanimated";
import { X } from "lucide-react-native";
import { Text } from "./primitives";

/** One zoomable page: pinch, double-tap to 2.5×, pan while zoomed, swipe down to close when not zoomed. */
function Zoomable({ uri, onClose, onZoomChange }: { uri: string; onClose: () => void; onZoomChange: (z: boolean) => void }) {
  const { width, height } = useWindowDimensions();
  const scale = useSharedValue(1), saved = useSharedValue(1);
  const tx = useSharedValue(0), ty = useSharedValue(0), stx = useSharedValue(0), sty = useSharedValue(0);
  const dismiss = useSharedValue(0);

  const clamp = (v: number, s: number, size: number) => {
    "worklet";
    const max = ((s - 1) * size) / 2;
    return Math.min(max, Math.max(-max, v));
  };
  const reset = () => {
    "worklet";
    scale.value = withSpring(1); saved.value = 1; tx.value = withSpring(0); ty.value = withSpring(0); stx.value = 0; sty.value = 0;
    runOnJS(onZoomChange)(false);
  };

  const pinch = Gesture.Pinch()
    .onUpdate((e) => { scale.value = Math.max(0.8, Math.min(5, saved.value * e.scale)); })
    .onEnd(() => {
      if (scale.value <= 1.02) reset();
      else { saved.value = scale.value; runOnJS(onZoomChange)(true); }
    });
  const doubleTap = Gesture.Tap().numberOfTaps(2).onEnd((e) => {
    if (saved.value > 1) reset();
    else {
      scale.value = withTiming(2.5); saved.value = 2.5;
      tx.value = withTiming(clamp((width / 2 - e.x) * 1.5, 2.5, width)); ty.value = withTiming(clamp((height / 2 - e.y) * 1.5, 2.5, height));
      stx.value = tx.value; sty.value = ty.value;
      runOnJS(onZoomChange)(true);
    }
  });
  const pan = Gesture.Pan()
    .averageTouches(true)
    .onUpdate((e) => {
      if (saved.value > 1) {
        tx.value = clamp(stx.value + e.translationX, scale.value, width);
        ty.value = clamp(sty.value + e.translationY, scale.value, height);
      } else if (e.translationY > 0) dismiss.value = e.translationY;
    })
    .onEnd((e) => {
      if (saved.value > 1) { stx.value = tx.value; sty.value = ty.value; return; }
      if (e.translationY > 140 || e.velocityY > 900) runOnJS(onClose)();
      else dismiss.value = withSpring(0);
    });
  const gesture = Gesture.Simultaneous(pinch, pan, doubleTap);
  const style = useAnimatedStyle(() => ({
    transform: [{ translateX: tx.value }, { translateY: ty.value + dismiss.value }, { scale: scale.value * (1 - Math.min(dismiss.value, 300) / 1500) }],
    opacity: 1 - Math.min(dismiss.value, 300) / 450,
  }));
  return (
    <GestureDetector gesture={gesture}>
      <Animated.View style={[{ width, height, alignItems: "center", justifyContent: "center" }, style]}>
        <Image source={{ uri }} style={{ width, height: width }} contentFit="contain" accessibilityLabel="Product image, pinch or double-tap to zoom" />
      </Animated.View>
    </GestureDetector>
  );
}

export function Lightbox({ images, index = 0, visible, onClose, title }: { images: string[]; index?: number; visible: boolean; onClose: () => void; title?: string }) {
  const { width } = useWindowDimensions();
  const [page, setPage] = useState(index);
  const [zoomed, setZoomed] = useState(false);
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <StatusBar barStyle="light-content" />
      <View style={[StyleSheet.absoluteFill, { backgroundColor: "rgba(6,10,11,0.97)" }]}>
        <FlatList
          data={images}
          horizontal
          pagingEnabled
          scrollEnabled={!zoomed && images.length > 1}
          initialScrollIndex={index}
          getItemLayout={(_, i) => ({ length: width, offset: width * i, index: i })}
          onMomentumScrollEnd={(e) => setPage(Math.round(e.nativeEvent.contentOffset.x / width))}
          keyExtractor={(u, i) => `${u}-${i}`}
          showsHorizontalScrollIndicator={false}
          renderItem={({ item }) => <Zoomable uri={item} onClose={onClose} onZoomChange={setZoomed} />}
        />
        <View style={{ position: "absolute", top: 52, left: 20, right: 20, flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
          <Text variant="caption" style={{ color: "#F4F2EA", flex: 1 }} numberOfLines={1}>{title}{images.length > 1 ? `  ·  ${page + 1}/${images.length}` : ""}</Text>
          <Pressable onPress={onClose} hitSlop={16} accessibilityRole="button" accessibilityLabel="Close image viewer" style={{ width: 42, height: 42, borderRadius: 21, backgroundColor: "rgba(255,255,255,0.12)", alignItems: "center", justifyContent: "center" }}>
            <X size={20} color="#F4F2EA" />
          </Pressable>
        </View>
        <Text variant="caption" style={{ position: "absolute", bottom: 44, alignSelf: "center", color: "rgba(244,242,234,0.6)" }}>Pinch or double-tap to zoom · swipe down to close</Text>
      </View>
    </Modal>
  );
}
