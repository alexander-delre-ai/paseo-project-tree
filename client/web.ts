import { Platform, type View } from "react-native";

declare const window: EventTarget & {
  innerWidth: number;
  innerHeight: number;
  matchMedia(query: string): { matches: boolean };
};

export function hasHoverPointer() {
  return Platform.OS === "web" && window.matchMedia("(hover: hover) and (pointer: fine)").matches;
}

type WebView = View & {
  style: Record<string, string>;
  popover: string;
  showPopover?: () => void;
  hidePopover: () => void;
  getBoundingClientRect(): { right: number; top: number; height: number };
};

export function showWorkspacePreview(anchor: View, preview: View, close: () => void) {
  if (Platform.OS !== "web") return;
  const card = preview as WebView;
  const row = (anchor as WebView).getBoundingClientRect();
  // The browser's top layer escapes both the scrolling list and the sidebar's clipping boundary.
  Object.assign(card.style, {
    position: "fixed",
    inset: "auto",
    left: `${row.right}px`,
    maxWidth: `${Math.max(0, window.innerWidth - row.right - 4)}px`,
    maxHeight: `${window.innerHeight - 8}px`,
    overflowY: "auto",
  });
  if (card.showPopover) {
    card.popover = "manual";
    card.showPopover();
  }
  const height = card.getBoundingClientRect().height;
  card.style.top = `${Math.max(4, Math.min(row.top, window.innerHeight - height - 4))}px`;
  const onKey = (event: Event) => {
    if ((event as Event & { key: string }).key === "Escape") close();
  };
  const onScroll = (event: Event) => {
    const target = event.target as { contains?: (node: View) => boolean } | null;
    if (target?.contains?.(anchor)) close();
  };
  window.addEventListener("scroll", onScroll, true);
  window.addEventListener("resize", close);
  window.addEventListener("blur", close);
  window.addEventListener("keydown", onKey);
  return () => {
    window.removeEventListener("scroll", onScroll, true);
    window.removeEventListener("resize", close);
    window.removeEventListener("blur", close);
    window.removeEventListener("keydown", onKey);
    if (card.showPopover) card.hidePopover();
  };
}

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
