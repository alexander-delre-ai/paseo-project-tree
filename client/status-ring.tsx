import { useEffect } from "react";
import { Animated, Easing, Platform, View } from "react-native";

// Stock geometry: a 6px status dot, a 1.5px gap, and a 1.5px ring; the track is faint and a
// brighter quarter turns once every 900ms.
const DOT = 6;
const STROKE = 1.5;
const RING = DOT + (1.5 + STROKE) * 2;
const PERIOD_MS = 900;

// One rotation shared by every ring, so rows that mount mid-turn stay in step with the rest.
// It only runs while at least one ring is mounted.
const clock = new Animated.Value(0);
const loop = Animated.loop(
  Animated.timing(clock, {
    toValue: 1,
    duration: PERIOD_MS,
    easing: Easing.linear,
    useNativeDriver: Platform.OS !== "web",
  }),
);
let mounted = 0;
const rotate = clock.interpolate({ inputRange: [0, 1], outputRange: ["0deg", "360deg"] });

const circle = { position: "absolute", width: RING, height: RING, borderRadius: RING / 2, borderWidth: STROKE } as const;

export function RunningRing({ color }: { color: string }) {
  useEffect(() => {
    if (mounted++ === 0) loop.start();
    return () => {
      if (--mounted === 0) loop.stop();
    };
  }, []);
  return (
    <View style={{ width: RING, height: RING, alignItems: "center", justifyContent: "center" }}>
      <View style={[circle, { borderColor: color, opacity: 0.3 }]} />
      <Animated.View
        style={[
          circle,
          { borderColor: "transparent", borderTopColor: color, opacity: 0.9, transform: [{ rotate }] },
        ]}
      />
      <View style={{ width: DOT, height: DOT, borderRadius: DOT / 2, backgroundColor: color }} />
    </View>
  );
}

// Stock "waiting": the running ring's stroke and color, dashed, smaller, no dot and no motion.
// shortcut: a dashed border approximates the stock 8-dash SVG ring; exact dash count varies by platform.
export function WaitingRing({ color }: { color: string }) {
  return (
    <View style={{ width: RING, height: RING, alignItems: "center", justifyContent: "center" }}>
      <View style={{ width: 10, height: 10, borderRadius: 5, borderWidth: STROKE, borderStyle: "dashed", borderColor: color }} />
    </View>
  );
}
