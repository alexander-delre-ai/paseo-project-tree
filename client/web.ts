import { Platform, type View } from "react-native";

declare const window: EventTarget;

export function dismissOnOutsidePress(menu: View, close: () => void) {
  if (Platform.OS !== "web") return;

  const onPress = (event: Event) => {
    const path: readonly unknown[] = event.composedPath();
    if (!path.includes(menu)) close();
  };
  window.addEventListener("pointerdown", onPress, true);
  // Clicks inside embedded frames move focus without sending a pointer event to the parent.
  window.addEventListener("blur", close);
  return () => {
    window.removeEventListener("pointerdown", onPress, true);
    window.removeEventListener("blur", close);
  };
}
