import Svg, { Path } from 'react-native-svg';

/**
 * Uygulama ikonundaki hilal + tik işareti (arka plansız). Geometri assets/icon.png ile aynı:
 * dış daire (462.6, 512) r=264.6, iç daire (510.8, 512) r=235.8, uçlar (637, 313) ve (637, 711).
 */
export function Logo({ size = 24, color }: { size?: number; color: string }) {
  return (
    <Svg width={size * 1.12} height={size} viewBox="185 238 625 556">
      <Path d="M637 313 A264.6 264.6 0 1 0 637 711 A235.8 235.8 0 1 1 637 313 Z" fill={color} />
      <Path
        d="M572 494 L638 562 L770 418"
        fill="none"
        stroke={color}
        strokeWidth={40}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}
