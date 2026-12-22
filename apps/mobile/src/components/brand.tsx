import React from 'react';
import { View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';

/**
 * Tata EV Care monogram — an open "C" (Care) wrapped around an electric bolt,
 * completed by an orbital dot. Rendered with react-native-svg.
 */
export function BrandMark({ size = 36, onDark = true }: { size?: number; onDark?: boolean }) {
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: Math.round(size * 0.26),
        backgroundColor: onDark ? 'rgba(255,255,255,0.12)' : '#0D9488',
        alignItems: 'center',
        justifyContent: 'center',
        overflow: 'hidden',
      }}
    >
      <Svg width={size * 0.74} height={size * 0.74} viewBox="0 0 40 40" fill="none">
        <Path d="M29.2 12.2A12.4 12.4 0 1 0 29.2 27.8" stroke="#FFFFFF" strokeWidth={2.6} strokeLinecap="round" />
        <Path d="M22.6 12.6 15.4 21.2h4.4l-1.8 6.2 7.4-8.9h-4.6l1.8-5.9z" fill={onDark ? '#5EEAD4' : '#CCFBF1'} />
        <Circle cx={30.6} cy={20} r={1.9} fill={onDark ? '#5EEAD4' : '#CCFBF1'} />
      </Svg>
    </View>
  );
}
