/**
 * LocationSearchInput — Searchable location autocomplete (v2 — V2-3)
 *
 * Design System:
 *  - Pill-shaped input matching Input.tsx styling
 *  - Debounced search (300ms)
 *  - Dropdown with max 5 suggestions
 *  - Each suggestion: placeName (bold) + placeAddress (subtle)
 *  - On selection: captures lat/long + address
 *  - Dropdown: surfaceContainerLowest + shadows.elevated
 */
import React, { useState, useRef, useCallback } from 'react';
import {
  View,
  Text,
  TextInput,
  StyleSheet,
  TouchableOpacity,
  FlatList,
  ActivityIndicator,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { palette, typography, spacing, radius, shadows } from '../../lib/theme';
import {
  searchLocations,
  suggestionToLocation,
  type LocationSuggestion,
} from '../../services/locationService';
import type { Location } from '../../lib/types';

interface LocationSearchInputProps {
  label: string;
  placeholder?: string;
  value?: Location;
  onSelect: (location: Location) => void;
  icon?: 'navigate' | 'location' | 'flag';
  iconColor?: string;
}

export default function LocationSearchInput({
  label,
  placeholder = 'Search location...',
  value,
  onSelect,
  icon = 'navigate',
  iconColor = palette.secondary,
}: LocationSearchInputProps) {
  const [query, setQuery] = useState(value?.shortName ?? '');
  const [suggestions, setSuggestions] = useState<LocationSuggestion[]>([]);
  const [showDropdown, setShowDropdown] = useState(false);
  const [isFocused, setIsFocused] = useState(false);
  const [isResolving, setIsResolving] = useState(false);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const iconName =
    icon === 'navigate' ? 'navigate-outline' :
    icon === 'location' ? 'location-outline' :
    'flag-outline';

  const handleQueryChange = useCallback((text: string) => {
    setQuery(text);

    // Clear previous debounce timer
    if (debounceRef.current) {
      clearTimeout(debounceRef.current);
    }

    if (text.trim().length < 2) {
      setSuggestions([]);
      setShowDropdown(false);
      return;
    }

    // Debounce search by 300ms
    debounceRef.current = setTimeout(async () => {
      try {
        const results = await searchLocations(text);
        setSuggestions(results);
        setShowDropdown(results.length > 0);
      } catch {
        setSuggestions([]);
        setShowDropdown(false);
      }
    }, 300);
  }, []);

  const handleSelect = async (suggestion: LocationSuggestion) => {
    setQuery(suggestion.placeName);
    setSuggestions([]);
    setShowDropdown(false);
    setIsResolving(true);
    try {
      const location = await suggestionToLocation(suggestion);
      onSelect(location);
    } finally {
      setIsResolving(false);
    }
  };

  const handleClear = () => {
    setQuery('');
    setSuggestions([]);
    setShowDropdown(false);
  };

  return (
    <View style={styles.container}>
      <Text style={[styles.label, isFocused && styles.labelFocused]}>{label}</Text>

      <View style={[styles.inputRow, isFocused && styles.inputRowFocused]}>
        <Ionicons name={iconName as any} size={18} color={iconColor} />
        <TextInput
          style={styles.input}
          placeholder={placeholder}
          placeholderTextColor={palette.outline}
          value={query}
          onChangeText={handleQueryChange}
          editable={!isResolving}
          onFocus={() => setIsFocused(true)}
          onBlur={() => setIsFocused(false)}
        />
        {isResolving ? (
          <ActivityIndicator size="small" color={palette.secondary} />
        ) : query.length > 0 ? (
          <TouchableOpacity onPress={handleClear} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
            <Ionicons name="close-circle" size={18} color={palette.outline} />
          </TouchableOpacity>
        ) : null}
      </View>

      {/* Autocomplete Dropdown */}
      {showDropdown && (
        <View style={styles.dropdown}>
          {suggestions.map((s) => (
            <TouchableOpacity
              key={s.placeId}
              style={styles.suggestionItem}
              onPress={() => handleSelect(s)}
              activeOpacity={0.7}
            >
              <Ionicons name="location-outline" size={16} color={palette.onSurfaceVariant} />
              <View style={styles.suggestionText}>
                <Text style={styles.suggestionName}>{s.placeName}</Text>
                <Text style={styles.suggestionAddress} numberOfLines={1}>
                  {s.placeAddress}
                </Text>
              </View>
            </TouchableOpacity>
          ))}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    marginBottom: spacing.lg,
    zIndex: 10, // ensure dropdown renders above siblings
  },
  label: {
    ...typography.labelMd,
    color: palette.onSurfaceVariant,
    opacity: 0.6,
    marginBottom: spacing.xs,
    marginLeft: spacing.lg,
  },
  labelFocused: {
    color: palette.secondary,
    opacity: 1,
  },
  inputRow: {
    backgroundColor: palette.surfaceContainerHighest,
    borderRadius: radius.full,
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.md + 2,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  inputRowFocused: {
    backgroundColor: palette.surfaceContainerHigh,
  },
  input: {
    flex: 1,
    ...typography.bodyLg,
    color: palette.onSurface,
    paddingVertical: 0, // reset RN default
  },
  dropdown: {
    backgroundColor: palette.surfaceContainerLowest,
    borderRadius: radius.sm,
    marginTop: spacing.xs,
    overflow: 'hidden',
    ...shadows.elevated,
  },
  suggestionItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.md,
  },
  suggestionText: {
    flex: 1,
  },
  suggestionName: {
    ...typography.bodyMd,
    color: palette.onSurface,
    fontWeight: '600',
  },
  suggestionAddress: {
    ...typography.bodySm,
    color: palette.onSurfaceVariant,
    marginTop: 1,
  },
});
