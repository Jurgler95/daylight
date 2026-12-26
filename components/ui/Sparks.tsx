import { Ionicons } from '@expo/vector-icons';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, type SharedValue } from 'react-native-reanimated';

const PARTICLES = 18;
/** Warm sparks around something worth celebrating; decorative, the words carry the news. */
const SPARK_COLORS = ['#FFB300', '#FF7043', '#1A5FC2', '#00897B'] as const;

/** Sparks flying out from the point `style` puts them at, while `burst` goes from 0 to 1; unseen at both ends. */
export function Sparks({ burst, style }: { burst: SharedValue<number>; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={[styles.origin, style]} pointerEvents="none" importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
      {Array.from({ length: PARTICLES }, (_, index) => (
        <Particle key={index} index={index} burst={burst} />
      ))}
    </View>
  );
}

/** One spark, each on its own angle, distance and colour. */
function Particle({ index, burst }: { index: number; burst: SharedValue<number> }) {
  const angle = (index / PARTICLES) * Math.PI * 2;
  const reach = 90 + (index % 3) * 28;
  const color = SPARK_COLORS[index % SPARK_COLORS.length]!;
  const style = useAnimatedStyle(() => {
    const distance = 20 + burst.value * reach;
    return {
      opacity: burst.value === 0 ? 0 : 1 - burst.value,
      transform: [{ translateX: Math.cos(angle) * distance }, { translateY: Math.sin(angle) * distance }, { rotate: `${burst.value * 180}deg` }, { scale: 1 - burst.value * 0.4 }],
    };
  });
  return (
    <Animated.View style={[styles.particle, style]}>
      <Ionicons name={index % 2 === 0 ? 'star' : 'sparkles'} size={12 + (index % 3) * 4} color={color} />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  origin: { position: 'absolute' },
  particle: { position: 'absolute' },
});
