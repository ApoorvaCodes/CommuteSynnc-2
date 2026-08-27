/**
 * Login Screen — Campus Login (v2 — Wireframe-aligned)
 *
 * Stitch wireframe analysis:
 *  - Top: Gradient hero area with map silhouette/illustration
 *  - "CommuteSync" wordmark + "BMS College of Engineering"
 *  - "Ride with your campus circle" tagline
 *  - Feature pills horizontally: "Women-safe", "Department verified", "Campus only"
 *  - Personalized greeting: "Welcome back, Arya" (script font)
 *  - Email + Password inputs with floating labels
 *  - Full-width gradient "Continue" CTA
 *  - "New to CommuteSync? Create account" link
 *
 * Design tokens:
 *  - primary: #0F172A, secondary gradient: #0051d5 → #316bf3
 *  - No borders — tonal layering only
 *  - Pill shapes, ambient shadows
 */
import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
  TouchableOpacity,
  Dimensions,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import Button from '../../components/ui/Button';
import Input from '../../components/ui/Input';
import Chip from '../../components/ui/Chip';
import { useAuthStore } from '../../store/authStore';
import { palette, typography, spacing, radius, shadows } from '../../lib/theme';

const { width, height: screenHeight } = Dimensions.get('window');

export default function LoginScreen() {
  const router = useRouter();
  const { login, isLoading, error, clearError } = useAuthStore();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [emailError, setEmailError] = useState('');

  const getGreeting = () => {
    const hour = new Date().getHours();
    if (hour < 12) return 'Good morning';
    if (hour < 17) return 'Good afternoon';
    return 'Good evening';
  };

  const validateEmail = (text: string) => {
    setEmail(text);
    clearError();
    if (text.length > 0 && !text.endsWith('@bmsce.ac.in')) {
      setEmailError('Only @bmsce.ac.in emails are accepted');
    } else {
      setEmailError('');
    }
  };

  const handleLogin = async () => {
    if (!email || !password) return;
    if (!email.endsWith('@bmsce.ac.in')) {
      setEmailError('Only @bmsce.ac.in emails are accepted');
      return;
    }
    await login(email, password);
  };

  return (
    <View style={styles.root}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={styles.flex}
      >
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          bounces={false}
        >
          {/* ── Hero Section with Gradient Overlay ── */}
          <LinearGradient
            colors={['#0F172A', '#1e293b', '#334155']}
            style={styles.heroGradient}
            start={{ x: 0, y: 0 }}
            end={{ x: 0.5, y: 1 }}
          >
            {/* Abstract Gradient Orbs */}
            <View style={styles.abstractContainer}>
              <LinearGradient
                colors={['#316bf3', 'transparent']}
                style={styles.orb1}
                start={{ x: 0.5, y: 0 }}
                end={{ x: 0.5, y: 1 }}
              />
              <LinearGradient
                colors={['#0051d5', 'transparent']}
                style={styles.orb2}
                start={{ x: 0.5, y: 0 }}
                end={{ x: 0.5, y: 1 }}
              />
            </View>

            {/* Branding */}
            <View style={styles.heroContent}>
              <View style={styles.logoRow}>
                <View style={styles.logoIcon}>
                  <Ionicons name="car-sport" size={22} color="#fff" />
                </View>
                <View>
                  <Text style={styles.brandName}>CommuteSync</Text>
                  <Text style={styles.collegeName}>BMS College of Engineering</Text>
                </View>
              </View>

              <Text style={styles.tagline}>
                Ride with your{'\n'}campus circle
              </Text>
              <Text style={styles.subtitle}>Verified BMSCE students only</Text>
            </View>
          </LinearGradient>

          {/* ── Feature Pills (horizontal) ── */}
          <View style={styles.pillRow}>
            <FeaturePill
              icon="shield-checkmark-outline"
              label="Women-safe"
              color="#ec4899"
            />
            <FeaturePill
              icon="school-outline"
              label="Dept verified"
              color={palette.tertiary}
            />
            <FeaturePill
              icon="people-outline"
              label="Campus only"
              color={palette.secondary}
            />
          </View>

          {/* ── Welcome Section ── */}
          <View style={styles.welcomeSection}>
            <Text style={styles.welcomeLabel}>{getGreeting()},</Text>
            <Text style={styles.welcomeName}>Commuter</Text>
          </View>

          {/* ── Login Form ── */}
          <View style={styles.formSection}>
            <Input
              label="Institutional Email"
              placeholder="yourname@bmsce.ac.in"
              value={email}
              onChangeText={validateEmail}
              error={emailError}
              keyboardType="email-address"
              autoCapitalize="none"
              autoComplete="email"
            />

            <Input
              label="Password"
              placeholder="Enter your password"
              value={password}
              onChangeText={(t) => { setPassword(t); clearError(); }}
              secureTextEntry
            />

            {error && (
              <View style={styles.errorBanner}>
                <Ionicons name="alert-circle" size={16} color={palette.error} />
                <Text style={styles.errorText}>{error}</Text>
              </View>
            )}

            <Button
              title="Continue"
              onPress={handleLogin}
              variant="primary"
              loading={isLoading}
              disabled={!email || !password || !!emailError}
              fullWidth
              icon={<Ionicons name="arrow-forward" size={18} color="#ffffff" />}
            />

            <TouchableOpacity
              onPress={() => router.push('/(auth)/register')}
              style={styles.signupLink}
            >
              <Text style={styles.signupText}>
                New to CommuteSync?{' '}
                <Text style={styles.signupBold}>Create account</Text>
              </Text>
            </TouchableOpacity>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

function FeaturePill({
  icon,
  label,
  color,
}: {
  icon: string;
  label: string;
  color: string;
}) {
  return (
    <View style={[pillStyles.pill, { backgroundColor: `${color}12` }]}>
      <Ionicons name={icon as any} size={14} color={color} />
      <Text style={[pillStyles.text, { color }]}>{label}</Text>
    </View>
  );
}

const pillStyles = StyleSheet.create({
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: radius.full,
  },
  text: {
    ...typography.labelSm,
    fontWeight: '600',
  },
});

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: palette.background,
  },
  flex: { flex: 1 },
  scrollContent: {
    flexGrow: 1,
  },
  // ── Hero ──
  heroGradient: {
    paddingTop: 40,
    paddingBottom: 40,
    paddingHorizontal: spacing.xl,
    overflow: 'hidden',
    position: 'relative',
  },
  abstractContainer: {
    ...StyleSheet.absoluteFillObject,
    overflow: 'hidden',
  },
  orb1: {
    position: 'absolute',
    width: width * 0.8,
    height: width * 0.8,
    borderRadius: width * 0.4,
    top: -50,
    right: -50,
    opacity: 0.3,
    transform: [{ scaleX: 1.2 }],
  },
  orb2: {
    position: 'absolute',
    width: width * 0.6,
    height: width * 0.6,
    borderRadius: width * 0.3,
    bottom: 20,
    left: -40,
    opacity: 0.2,
    transform: [{ scaleY: 1.5 }],
  },
  heroContent: {
    position: 'relative',
    zIndex: 1,
  },
  logoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: spacing.xxl,
  },
  logoIcon: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: 'rgba(255,255,255,0.15)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  brandName: {
    ...typography.labelLg,
    color: 'rgba(255,255,255,0.9)',
    letterSpacing: 1.2,
    textTransform: 'uppercase',
  },
  collegeName: {
    ...typography.labelSm,
    color: 'rgba(255,255,255,0.5)',
  },
  tagline: {
    fontSize: 34,
    fontWeight: '800',
    color: '#ffffff',
    lineHeight: 42,
    letterSpacing: -0.5,
  },
  subtitle: {
    ...typography.bodyMd,
    color: 'rgba(255,255,255,0.6)',
    marginTop: spacing.sm,
  },
  // ── Feature Pills ──
  pillRow: {
    flexDirection: 'row',
    gap: spacing.sm,
    paddingHorizontal: spacing.xl,
    marginTop: spacing.md,
    marginBottom: spacing.xl,
    flexWrap: 'wrap',
  },
  // ── Welcome ──
  welcomeSection: {
    paddingHorizontal: spacing.xl + spacing.xs,
    marginBottom: spacing.xl,
  },
  welcomeLabel: {
    ...typography.bodyMd,
    color: palette.onSurfaceVariant,
  },
  welcomeName: {
    fontSize: 28,
    fontWeight: '300',
    fontStyle: 'italic',
    color: palette.primary,
    letterSpacing: 1,
  },
  // ── Form ──
  formSection: {
    paddingHorizontal: spacing.xl,
    paddingBottom: spacing.xxxl,
  },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: palette.errorContainer,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    borderRadius: radius.sm,
    marginBottom: spacing.lg,
  },
  errorText: {
    ...typography.bodySm,
    color: palette.onErrorContainer,
    flex: 1,
  },
  signupLink: {
    alignItems: 'center',
    marginTop: spacing.xl,
    paddingVertical: spacing.md,
  },
  signupText: {
    ...typography.bodyMd,
    color: palette.onSurfaceVariant,
  },
  signupBold: {
    color: palette.secondary,
    fontWeight: '600',
  },
});
