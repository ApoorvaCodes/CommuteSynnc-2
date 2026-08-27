/**
 * Email Verification screen — magic-link flow.
 *
 * After registration the backend sends a verification email. The link in that
 * email opens `commutesync://auth/verified?email=...`, which deep-link routing
 * lands on `(auth)/login?verified=1`. This screen is the holding pattern between
 * register and the inbox tap.
 */
import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Linking,
  Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';

import Button from '../../components/ui/Button';
import { useAuthStore } from '../../store/authStore';
import * as authService from '../../services/auth';
import { palette, typography, spacing, radius } from '../../lib/theme';

export default function VerifyScreen() {
  const router = useRouter();
  const { user } = useAuthStore();
  const [resending, setResending] = useState(false);
  const [resentAt, setResentAt] = useState<number | null>(null);

  const handleResend = async () => {
    if (!user?.email) return;
    setResending(true);
    try {
      await authService.resendVerification(user.email);
      setResentAt(Date.now());
    } catch {
      // best-effort; backend silently succeeds anyway
    } finally {
      setResending(false);
    }
  };

  const openInbox = async () => {
    try {
      await Linking.openURL('mailto:');
    } catch {
      // ignored
    }
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <TouchableOpacity onPress={() => router.back()} style={styles.backBtn}>
        <Ionicons name="arrow-back" size={24} color={palette.onSurface} />
      </TouchableOpacity>

      <View style={styles.content}>
        <View style={styles.iconCircle}>
          <Ionicons name="mail-outline" size={36} color={palette.secondary} />
        </View>

        <Text style={styles.title}>Check your{'\n'}campus inbox</Text>
        <Text style={styles.subtitle}>
          We sent a verification link to{'\n'}
          <Text style={styles.emailHighlight}>{user?.email ?? 'your email'}</Text>
        </Text>

        <Text style={styles.bodyText}>
          Tap the link in that email to verify your account. It brings you
          straight back here — no codes to copy.
        </Text>

        <Button
          title="Open Mail App"
          onPress={openInbox}
          variant="primary"
          fullWidth
          icon={<Ionicons name="mail-open-outline" size={18} color="#fff" />}
        />

        <TouchableOpacity
          style={styles.resendLink}
          onPress={handleResend}
          disabled={resending}
        >
          <Text style={styles.resendText}>
            {resending ? 'Resending…' : `Didn't receive the email? `}
            {!resending && <Text style={styles.resendBold}>Resend</Text>}
          </Text>
        </TouchableOpacity>

        {resentAt && (
          <View style={styles.successBanner}>
            <Ionicons name="checkmark-circle" size={20} color={palette.tertiary} />
            <Text style={styles.successText}>
              Sent. Check your inbox in a moment.
            </Text>
          </View>
        )}

        {Platform.OS === 'web' && (
          <Text style={styles.devHint}>
            Dev: open Mailpit at http://localhost:8025
          </Text>
        )}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: palette.background,
    paddingHorizontal: spacing.xl,
  },
  backBtn: {
    marginTop: spacing.lg,
    width: 40,
    height: 40,
    borderRadius: radius.full,
    backgroundColor: palette.surfaceContainerLow,
    alignItems: 'center',
    justifyContent: 'center',
  },
  content: {
    flex: 1,
    paddingTop: spacing.xxxl,
  },
  iconCircle: {
    width: 72,
    height: 72,
    borderRadius: radius.full,
    backgroundColor: palette.secondaryFixed,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.xl,
  },
  title: {
    ...typography.displaySm,
    color: palette.primary,
    fontWeight: '700',
    lineHeight: 44,
    marginBottom: spacing.sm,
  },
  subtitle: {
    ...typography.bodyLg,
    color: palette.onSurfaceVariant,
    marginBottom: spacing.lg,
    lineHeight: 24,
  },
  bodyText: {
    ...typography.bodyMd,
    color: palette.onSurfaceVariant,
    marginBottom: spacing.xxl,
    lineHeight: 22,
  },
  emailHighlight: {
    color: palette.secondary,
    fontWeight: '600',
  },
  resendLink: {
    alignItems: 'center',
    marginTop: spacing.xl,
  },
  resendText: {
    ...typography.bodyMd,
    color: palette.onSurfaceVariant,
  },
  resendBold: {
    color: palette.secondary,
    fontWeight: '600',
  },
  successBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: palette.tertiaryContainer,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    borderRadius: radius.sm,
    marginTop: spacing.xl,
  },
  successText: {
    ...typography.bodyMd,
    color: palette.tertiary,
    fontWeight: '500',
  },
  devHint: {
    ...typography.labelSm,
    color: palette.onSurfaceVariant,
    textAlign: 'center',
    marginTop: spacing.xxl,
  },
});
