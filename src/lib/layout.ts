import { useWindowDimensions } from 'react-native';

/** Kenar menüsü + yan panel düzenine geçilen genişlik (tablet yatay, masaüstü web). */
export const WIDE_BREAKPOINT = 900;

export function useLayout() {
  const { width, height } = useWindowDimensions();
  const isWide = width >= WIDE_BREAKPOINT;
  return {
    width,
    height,
    isWide,
    /** Liste + ayrıntı paneli yan yana sığıyor mu */
    hasDetailPane: width >= 1100,
  };
}
