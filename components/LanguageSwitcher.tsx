import React from 'react';
import { StyleSheet, View, Text, Pressable } from 'react-native';
import { useCards } from '@/context/CardContext';
import { LANGUAGES } from '@/i18n';

/**
 * FR / EN / IT switch. `onPhoto` is the discreet text-only variant used over the
 * welcome photograph (active language white and underlined); the default is a
 * segmented control for the light pages.
 */
export function LanguageSwitcher({ onPhoto = false }: { onPhoto?: boolean }) {
  const { state, setLanguage } = useCards();

  return (
    <View style={[styles.group, onPhoto ? styles.groupOnPhoto : styles.groupOnLight]} accessibilityRole="radiogroup">
      {LANGUAGES.map((lang) => {
        const active = state.language === lang.code;
        return (
          <Pressable
            key={lang.code}
            onPress={() => setLanguage(lang.code)}
            accessibilityRole="radio"
            accessibilityState={{ selected: active }}
            accessibilityLabel={lang.name}
            hitSlop={4}
            style={({ pressed }) => [
              styles.option,
              active && (onPhoto ? styles.optionActiveOnPhoto : styles.optionActiveOnLight),
              pressed && !active && { opacity: 0.6 },
            ]}
          >
            <Text
              style={[
                styles.label,
                onPhoto ? styles.labelOnPhoto : styles.labelOnLight,
                active && (onPhoto ? styles.labelActiveOnPhoto : styles.labelActiveOnLight),
              ]}
            >
              {lang.short}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  group: {
    flexDirection: 'row',
    borderRadius: 999,
    padding: 3,
    gap: 2,
  },
  groupOnPhoto: {
    padding: 0,
    gap: 0,
  },
  groupOnLight: {
    backgroundColor: '#F1ECE6',
  },
  option: {
    minWidth: 38,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    alignItems: 'center',
  },
  optionActiveOnPhoto: {},
  optionActiveOnLight: {
    backgroundColor: '#C4956A',
  },
  label: {
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 0.5,
  },
  labelOnPhoto: {
    color: 'rgba(255,255,255,0.6)',
    textShadowColor: 'rgba(0,0,0,0.4)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 4,
  },
  labelOnLight: {
    color: '#8A6240',
  },
  labelActiveOnPhoto: {
    color: '#FFFFFF',
    textDecorationLine: 'underline',
  },
  labelActiveOnLight: {
    color: '#FFFFFF',
  },
});
