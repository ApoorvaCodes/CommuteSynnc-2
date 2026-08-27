/**
 * Register Screen — New account creation
 *
 * Implements:
 *  - Name, email (@bmsce.ac.in), password, department
 *  - Domain validation
 *  - Device fingerprint on registration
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
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import Button from '../../components/ui/Button';
import Input from '../../components/ui/Input';
import { useAuthStore } from '../../store/authStore';
import { palette, typography, spacing, radius } from '../../lib/theme';

const DEPARTMENTS = [
  'Computer Science & Engineering',
  'Information Science & Engineering',
  'Electronics & Communication',
  'Mechanical Engineering',
  'Civil Engineering',
  'Electrical & Electronics',
  'Chemical Engineering',
  'Biotechnology',
  'Telecommunication Engineering',
  'Industrial Engineering',
  'Medical Electronics',
];

export default function RegisterScreen() {
  const router = useRouter();
  const { register, isLoading, error, clearError } = useAuthStore();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');  // v2 (V2-5): mobile number
  const [password, setPassword] = useState('');
  const [department, setDepartment] = useState('');
  const [showDepts, setShowDepts] = useState(false);

  const emailValid = email.endsWith('@bmsce.ac.in');
  const canSubmit = name.length > 0 && emailValid && password.length >= 6 && department.length > 0;

  const handleRegister = async () => {
    if (!canSubmit) return;
    const sent = await register(name, email, password, department, phone || undefined);
    if (sent) {
      router.push('/(auth)/verify');
    }
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={styles.flex}
      >
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          {/* Back button */}
          <TouchableOpacity onPress={() => router.back()} style={styles.backBtn}>
            <Ionicons name="arrow-back" size={24} color={palette.onSurface} />
          </TouchableOpacity>

          <Text style={styles.title}>Join your{'\n'}campus network</Text>
          <Text style={styles.subtitle}>
            Create your verified BMSCE account
          </Text>

          <View style={styles.form}>
            <Input
              label="Full Name"
              placeholder="e.g., Arya Singh"
              value={name}
              onChangeText={(t) => { setName(t); clearError(); }}
              autoCapitalize="words"
            />

            <Input
              label="Institutional Email"
              placeholder="yourname@bmsce.ac.in"
              value={email}
              onChangeText={(t) => { setEmail(t); clearError(); }}
              keyboardType="email-address"
              autoCapitalize="none"
              error={email.length > 5 && !emailValid ? 'Must be @bmsce.ac.in' : undefined}
            />

            {/* v2 (V2-5): Phone number */}
            <Input
              label="Mobile Number"
              placeholder="+91 XXXXX XXXXX"
              value={phone}
              onChangeText={(t) => { setPhone(t); clearError(); }}
              keyboardType="phone-pad"
            />

            <Input
              label="Password"
              placeholder="Min. 6 characters"
              value={password}
              onChangeText={(t) => { setPassword(t); clearError(); }}
              secureTextEntry
              error={password.length > 0 && password.length < 6 ? 'Too short' : undefined}
            />

            {/* Department selector */}
            <TouchableOpacity
              onPress={() => setShowDepts(!showDepts)}
              style={styles.deptSelector}
            >
              <Text style={[styles.deptLabel, !department && styles.deptPlaceholder]}>
                {department || 'Select Department'}
              </Text>
              <Ionicons
                name={showDepts ? 'chevron-up' : 'chevron-down'}
                size={20}
                color={palette.onSurfaceVariant}
              />
            </TouchableOpacity>

            {showDepts && (
              <View style={styles.deptList}>
                {DEPARTMENTS.map((dept) => (
                  <TouchableOpacity
                    key={dept}
                    onPress={() => {
                      setDepartment(dept);
                      setShowDepts(false);
                      clearError();
                    }}
                    style={[
                      styles.deptItem,
                      department === dept && styles.deptItemSelected,
                    ]}
                  >
                    <Text
                      style={[
                        styles.deptItemText,
                        department === dept && styles.deptItemTextSelected,
                      ]}
                    >
                      {dept}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
            )}

            {error && (
              <View style={styles.errorBanner}>
                <Ionicons name="alert-circle" size={16} color={palette.error} />
                <Text style={styles.errorText}>{error}</Text>
              </View>
            )}

            <Button
              title="Create Account"
              onPress={handleRegister}
              variant="primary"
              loading={isLoading}
              disabled={!canSubmit}
              fullWidth
              style={{ marginTop: spacing.lg }}
            />

            <TouchableOpacity
              onPress={() => router.back()}
              style={styles.loginLink}
            >
              <Text style={styles.loginText}>
                Already have an account?{' '}
                <Text style={styles.loginTextBold}>Sign in</Text>
              </Text>
            </TouchableOpacity>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: palette.background,
  },
  flex: { flex: 1 },
  scrollContent: {
    flexGrow: 1,
    paddingHorizontal: spacing.xl,
    paddingBottom: spacing.xxxl,
  },
  backBtn: {
    marginTop: spacing.lg,
    marginBottom: spacing.xl,
    width: 40,
    height: 40,
    borderRadius: radius.full,
    backgroundColor: palette.surfaceContainerLow,
    alignItems: 'center',
    justifyContent: 'center',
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
    marginBottom: spacing.xxl,
  },
  form: {
    flex: 1,
  },
  deptSelector: {
    backgroundColor: palette.surfaceContainerHighest,
    borderRadius: radius.full,
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.md + 4,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: spacing.lg,
  },
  deptLabel: {
    ...typography.bodyLg,
    color: palette.onSurface,
  },
  deptPlaceholder: {
    color: palette.outline,
  },
  deptList: {
    backgroundColor: palette.surfaceContainerLowest,
    borderRadius: radius.md,
    marginBottom: spacing.lg,
    overflow: 'hidden',
    maxHeight: 300,
  },
  deptItem: {
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.md,
  },
  deptItemSelected: {
    backgroundColor: palette.secondaryFixed,
  },
  deptItemText: {
    ...typography.bodyMd,
    color: palette.onSurface,
  },
  deptItemTextSelected: {
    color: palette.secondary,
    fontWeight: '600',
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
  loginLink: {
    alignItems: 'center',
    marginTop: spacing.xl,
    paddingVertical: spacing.md,
  },
  loginText: {
    ...typography.bodyMd,
    color: palette.onSurfaceVariant,
  },
  loginTextBold: {
    color: palette.secondary,
    fontWeight: '600',
  },
});
