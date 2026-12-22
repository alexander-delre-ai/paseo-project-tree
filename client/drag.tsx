import type { WorkspaceRef } from "@getpaseo/plugin/client";
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { PanResponder, Text, View, type StyleProp, type TextStyle, type ViewStyle } from "react-native";
import { pickTarget, type DropRect } from "../shared/drop";

// A workspace moves between groups; a group moves within its project's group order.
export type DragItem =
  | { kind: "workspace"; reference: WorkspaceRef; projectKey: string; from: string | null; label: string }
  | { kind: "group"; projectKey: string; projectId: string; from: string; shown: string[]; label: string };

export const dragKey = (item: DragItem) => (item.kind === "workspace" ? item.reference.key : `group:${item.from}`);

interface Target {
  projectKey: string;
  stack: string | null;
  node: View;
}

type Point = { x: number; y: number };

export interface DragApi {
  register(id: string, projectKey: string, stack: string | null, node: View | null): void;
  start(item: DragItem): void;
  move(x: number, y: number): void;
  end(): void;
  cancel(): void;
}

// Positions come from PanResponder (page coordinates) and measureInWindow; both are
// relative to the app window, so they compare directly.
export function useDrag(onDrop: (item: DragItem, stack: string | null) => void) {
  const root = useRef<View>(null);
  const targets = useRef(new Map<string, Target>());
  const rects = useRef<DropRect[]>([]);
  const origin = useRef<Point>({ x: 0, y: 0 });
  const item = useRef<DragItem | null>(null);
  const hoverRef = useRef<string | null>(null);
  const setGhost = useRef<((p: Point | null) => void) | null>(null);
  const dropRef = useRef(onDrop);
  dropRef.current = onDrop;
  const [active, setActive] = useState<DragItem | null>(null);
  const [hover, setHover] = useState<string | null>(null);

  const api = useMemo<DragApi>(() => {
    const reset = () => {
      item.current = null;
      hoverRef.current = null;
      setActive(null);
      setHover(null);
      setGhost.current?.(null);
    };
    return {
      register(id, projectKey, stack, node) {
        if (node) targets.current.set(id, { projectKey, stack, node });
        else targets.current.delete(id);
      },
      start(next) {
        item.current = next;
        setActive(next);
        rects.current = [];
        root.current?.measureInWindow((x, y) => (origin.current = { x, y }));
        // Scrolling is off while dragging, so rects measured now stay valid until drop.
        for (const [id, t] of targets.current) {
          if (t.projectKey !== next.projectKey) continue; // stacks never span projects
          t.node.measureInWindow((x, y, w, h) =>
            rects.current.push({ id, stack: t.stack, x, y, w, h }),
          );
        }
      },
      move(x, y) {
        if (!item.current) return;
        setGhost.current?.({ x: x - origin.current.x, y: y - origin.current.y });
        const id = pickTarget(rects.current, x, y)?.id ?? null;
        if (id !== hoverRef.current) {
          hoverRef.current = id;
          setHover(id);
        }
      },
      end() {
        const dragged = item.current;
        const target = rects.current.find((r) => r.id === hoverRef.current);
        reset();
        if (dragged && target && target.stack !== dragged.from) dropRef.current(dragged, target.stack);
      },
      cancel: reset,
    };
  }, []);

  return { api, active, hover, root, setGhost };
}

export function DropTarget({
  api,
  id,
  projectKey,
  stack,
  style,
  children,
}: {
  api: DragApi;
  id: string;
  projectKey: string;
  stack: string | null;
  style?: StyleProp<ViewStyle>;
  children: ReactNode;
}) {
  const ref = useCallback(
    (node: View | null) => api.register(id, projectKey, stack, node),
    [api, id, projectKey, stack],
  );
  return (
    <View ref={ref} style={style}>
      {children}
    </View>
  );
}

// Owns the pointer position so a drag re-renders only this label, not every row.
export function Ghost({
  setGhost,
  label,
  style,
  textStyle,
}: {
  setGhost: { current: ((p: Point | null) => void) | null };
  label: string | null;
  style: StyleProp<ViewStyle>;
  textStyle: StyleProp<TextStyle>;
}) {
  const [pos, setPos] = useState<Point | null>(null);
  useEffect(() => {
    setGhost.current = setPos;
    return () => {
      setGhost.current = null;
    };
  }, [setGhost]);
  if (!pos || !label) return null;
  return (
    <View pointerEvents="none" style={[style, { left: pos.x + 12, top: pos.y - 10 }]}>
      <Text numberOfLines={1} style={textStyle}>
        {label}
      </Text>
    </View>
  );
}

// Grip gesture shared by workspace rows and group headers. The responder is created once, so it
// reads the current item through a ref.
export function useDragHandle(api: DragApi, item: DragItem | null) {
  const latest = useRef(item);
  latest.current = item;
  return useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: () => true,
        // Keep the gesture when the ScrollView asks for it mid-drag.
        onPanResponderTerminationRequest: () => false,
        onPanResponderGrant: () => latest.current && api.start(latest.current),
        onPanResponderMove: (_, g) => api.move(g.moveX, g.moveY),
        onPanResponderRelease: () => api.end(),
        onPanResponderTerminate: () => api.cancel(),
      }).panHandlers,
    [api],
  );
}
