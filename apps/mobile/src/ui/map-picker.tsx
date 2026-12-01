import { forwardRef, useImperativeHandle, useRef } from "react";
import { View } from "react-native";
import { WebView } from "react-native-webview";
import { MapPin } from "lucide-react-native";

export interface MapPickerHandle { moveTo: (lat: number, lng: number) => void }

/**
 * OpenStreetMap via Leaflet inside a WebView — no API key or billing. The user pans the map under a
 * fixed centre pin; the map reports its centre on every move. Tiles © OpenStreetMap contributors.
 */
export const MapPicker = forwardRef<MapPickerHandle, { lat: number; lng: number; onMove: (lat: number, lng: number) => void; height?: number }>(function MapPicker({ lat, lng, onMove, height = 280 }, ref) {
  const web = useRef<React.ComponentRef<typeof WebView>>(null);
  useImperativeHandle(ref, () => ({ moveTo: (la, ln) => web.current?.injectJavaScript(`window.map && window.map.setView([${Number(la)}, ${Number(ln)}], 17); true;`) }));
  const html = `<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1">
<link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css"/>
<style>html,body,#m{margin:0;height:100%;background:#e8e6df}.leaflet-control-attribution{font-size:9px}</style></head>
<body><div id="m"></div><script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script><script>
window.map = L.map('m', { zoomControl: false }).setView([${lat}, ${lng}], 16);
L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '&copy; OpenStreetMap contributors' }).addTo(map);
map.on('moveend', function () { var c = map.getCenter(); window.ReactNativeWebView.postMessage(JSON.stringify({ lat: c.lat, lng: c.lng })); });
</script></body></html>`;
  return (
    <View style={{ height, borderRadius: 22, overflow: "hidden" }}>
      <WebView ref={web} originWhitelist={["*"]} source={{ html }} onMessage={(e: { nativeEvent: { data: string } }) => { try { const d = JSON.parse(e.nativeEvent.data); onMove(d.lat, d.lng); } catch {} }} setSupportMultipleWindows={false} />
      <View pointerEvents="none" style={{ position: "absolute", left: 0, right: 0, top: 0, bottom: 0, alignItems: "center", justifyContent: "center" }}>
        <View style={{ marginBottom: 34 }}><MapPin size={36} color="#101719" fill="#82DED4" /></View>
      </View>
    </View>
  );
});
