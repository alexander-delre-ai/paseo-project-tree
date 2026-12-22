import type { PluginSidebarViewProps } from "@getpaseo/plugin/client";
import { Icon, ScrollView } from "@getpaseo/plugin/client/ui";
import { useState, type ReactNode } from "react";
import { Pressable, Text, View, type PressableStateCallbackType } from "react-native";

// A drill-in menu like the stock display menu: rows open pages, pages hold choices or toggles.
export type MenuItem =
  | { kind: "page"; label: string; value?: string; page: () => MenuItem[] }
  | { kind: "check"; label: string; checked: boolean; onPress: () => void; hint?: string; swatch?: string }
  | { kind: "action"; label: string; icon: string; onPress: () => void; danger?: boolean }
  | { kind: "separator" }
  | { kind: "note"; label: string };

export function Menu({
  theme,
  root,
}: {
  theme: PluginSidebarViewProps["theme"];
  root: () => MenuItem[];
}) {
  // The open pages, by label. Rebuilt from current state each render so toggles update at once.
  const [path, setPath] = useState<string[]>([]);
  const c = theme.colors;
  const base = theme.fontSize?.base ?? 14;
  const sm = theme.fontSize?.sm ?? 12;
  let items = root();
  for (const title of path) {
    const next = items.find((item) => item.kind === "page" && item.label === title);
    items = next?.kind === "page" ? next.page() : [];
  }
  const title = path[path.length - 1];
  // Margin plus padding keeps text aligned with notes; only the background changes on hover/press.
  // react-native-web adds `hovered` to the Pressable state; RN types only declare `pressed`.
  const row = (state: PressableStateCallbackType) =>
    ({
      flexDirection: "row",
      alignItems: "center",
      gap: 8,
      minHeight: 34,
      paddingHorizontal: 8,
      marginHorizontal: 4,
      borderRadius: 6,
      backgroundColor: state.pressed || (state as { hovered?: boolean }).hovered ? c.surface2 : undefined,
    }) as const;
  const label = { flex: 1, color: c.foreground, fontSize: base, userSelect: "none" } as const;
  const muted = { color: c.foregroundMuted, fontSize: base, userSelect: "none" } as const;
  return (
    <View
      style={{
        backgroundColor: c.surface1,
        borderColor: c.border,
        borderWidth: 1,
        borderRadius: 10,
        paddingVertical: 4,
        flexShrink: 1,
        maxHeight: 440,
      }}
    >
      {title ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Back"
          onPress={() => setPath(path.slice(0, -1))}
          style={(state) => [row(state), { borderBottomWidth: 1, borderColor: c.border }]}
        >
          <Icon name="ChevronLeft" size={14} color={c.foregroundMuted} />
          <Text style={[label, { fontWeight: "500" }]}>{title}</Text>
        </Pressable>
      ) : null}
      <ScrollView style={{ flexGrow: 0 }}>
        {items.map((item, i): ReactNode => {
          if (item.kind === "separator")
            return <View key={i} style={{ height: 1, backgroundColor: c.border, marginVertical: 4 }} />;
          if (item.kind === "note")
            return (
              <Text key={i} style={{ color: c.foregroundMuted, fontSize: sm, paddingHorizontal: 12, paddingVertical: 6 }}>
                {item.label}
              </Text>
            );
          if (item.kind === "action")
            return (
              <Pressable key={i} accessibilityRole="button" accessibilityLabel={item.label} onPress={item.onPress} style={row}>
                <Icon name={item.icon} size={15} color={item.danger ? c.statusDanger : c.foregroundMuted} />
                <Text style={[label, item.danger ? { color: c.statusDanger } : null]}>{item.label}</Text>
              </Pressable>
            );
          if (item.kind === "page")
            return (
              <Pressable
                key={i}
                accessibilityRole="button"
                accessibilityLabel={item.value ? `${item.label}, ${item.value}` : item.label}
                onPress={() => setPath([...path, item.label])}
                style={row}
              >
                <Text style={label}>{item.label}</Text>
                {item.value ? <Text style={muted}>{item.value}</Text> : null}
                <Icon name="ChevronRight" size={14} color={c.foregroundMuted} />
              </Pressable>
            );
          return (
            <Pressable
              key={i}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: item.checked }}
              accessibilityLabel={item.label}
              onPress={item.onPress}
              style={row}
            >
              {item.swatch ? <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: item.swatch }} /> : null}
              <Text numberOfLines={1} style={label}>
                {item.label}
              </Text>
              {item.hint ? <Text style={muted}>{item.hint}</Text> : null}
              {item.checked ? <Icon name="Check" size={14} color={c.foreground} /> : null}
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}
