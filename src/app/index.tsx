import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { TRACKING_PROFILES } from '../domain/profiles';
import type { TrackingProfileId } from '../domain/types';
import { useExperiment } from '../ui/useExperiment';

const COLORS = {
  navy: '#10212B',
  green: '#2F7D64',
  greenDark: '#235F4C',
  sky: '#DCEEF2',
  paper: '#F5F7F6',
  white: '#FFFFFF',
  amber: '#D79B32',
  ink: '#182126',
  muted: '#5C6B70',
  line: '#CDD7D9',
  danger: '#A4433F',
};

const formatElapsed = (milliseconds: number) => {
  const seconds = Math.max(0, Math.floor(milliseconds / 1000));
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const remainder = seconds % 60;
  return [hours, minutes, remainder]
    .map((part) => String(part).padStart(2, '0'))
    .join(':');
};

const confirmDeletion = () =>
  new Promise<boolean>((resolve) => {
    Alert.alert(
      'Excluir sessão?',
      'As amostras serão removidas permanentemente deste aparelho.',
      [
        { text: 'Cancelar', style: 'cancel', onPress: () => resolve(false) },
        { text: 'Excluir', style: 'destructive', onPress: () => resolve(true) },
      ],
      { cancelable: true, onDismiss: () => resolve(false) },
    );
  });

export default function ExperimentScreen() {
  const experiment = useExperiment();
  const [now, setNow] = useState(0);

  useEffect(() => {
    if (!experiment.activeSession) return;
    const timer = setInterval(() => setNow(Date.now()), 1_000);
    return () => clearInterval(timer);
  }, [experiment.activeSession]);

  const activeProfile = TRACKING_PROFILES.find(
    (profile) => profile.id === experiment.selectedProfileId,
  );
  const elapsed = experiment.activeSession
    ? formatElapsed(now - experiment.activeSession.startedAtMs)
    : '00:00:00';

  const readinessItems = [
    ['Serviço de localização', experiment.readiness.servicesEnabled],
    ['Permissão durante o uso', experiment.readiness.foregroundGranted],
    ['Localização precisa', experiment.readiness.foregroundPrecise],
    ['Permissão em segundo plano', experiment.readiness.backgroundGranted],
    ['Notificação da coleta', experiment.readiness.notificationGranted],
    ['Executor em segundo plano', experiment.readiness.taskManagerAvailable],
  ] as const;

  return (
    <View style={styles.root}>
      <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
        <ScrollView
          contentContainerStyle={styles.content}
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.header}>
            <View>
              <Text style={styles.eyebrow}>PROTOCOLO 01 · ANDROID</Text>
              <Text style={styles.title}>Localização{`\n`}em campo</Text>
            </View>
            <View
              accessibilityLabel={
                experiment.activeSession ? 'Coleta em andamento' : 'Coleta parada'
              }
              style={[
                styles.statusPill,
                experiment.activeSession && styles.statusPillActive,
              ]}
            >
              <View
                style={[
                  styles.statusDot,
                  experiment.activeSession && styles.statusDotActive,
                ]}
              />
              <Text
                style={[
                  styles.statusText,
                  experiment.activeSession && styles.statusTextActive,
                ]}
              >
                {experiment.activeSession ? 'GRAVANDO' : 'PRONTO'}
              </Text>
            </View>
          </View>

          <View style={styles.readinessPanel}>
            <View style={styles.sectionHeadingRow}>
              <Text style={styles.sectionLabel}>PREPARAÇÃO</Text>
              <Text
                style={[
                  styles.readinessSummary,
                  experiment.readiness.ready && styles.readinessSummaryReady,
                ]}
              >
                {experiment.readiness.ready ? '6/6 liberado' : 'ação necessária'}
              </Text>
            </View>
            <View style={styles.readinessGrid}>
              {readinessItems.map(([label, ready]) => (
                <View key={label} style={styles.readinessItem}>
                  <Text style={[styles.checkMark, ready && styles.checkMarkReady]}>
                    {ready ? '✓' : '—'}
                  </Text>
                  <Text style={styles.readinessText}>{label}</Text>
                </View>
              ))}
            </View>
            {!experiment.readiness.ready && (
              <Pressable
                accessibilityRole="button"
                onPress={experiment.requestPermissions}
                style={({ pressed }) => [
                  styles.permissionButton,
                  pressed && styles.pressed,
                ]}
              >
                <Text style={styles.permissionButtonText}>Liberar permissões</Text>
              </Pressable>
            )}
          </View>

          <View style={styles.section}>
            <View style={styles.sectionHeadingRow}>
              <Text style={styles.sectionLabel}>PERFIL DE AMOSTRAGEM</Text>
              {experiment.activeSession && (
                <Text style={styles.lockedLabel}>BLOQUEADO DURANTE A COLETA</Text>
              )}
            </View>
            <View style={styles.profileList}>
              {TRACKING_PROFILES.map((profile) => (
                <ProfileOption
                  key={profile.id}
                  profileId={profile.id}
                  name={profile.name}
                  intervalSeconds={profile.timeIntervalMs / 1_000}
                  distanceMeters={profile.distanceIntervalM}
                  description={profile.description}
                  selected={profile.id === experiment.selectedProfileId}
                  disabled={Boolean(experiment.activeSession)}
                  onPress={experiment.selectProfile}
                />
              ))}
            </View>
          </View>

          <View style={styles.consolePanel}>
            <View style={styles.consoleHeader}>
              <View>
                <Text style={styles.consoleLabel}>SESSÃO ATUAL</Text>
                <Text style={styles.consoleProfile}>
                  {activeProfile?.name ?? 'Moderado'}
                </Text>
              </View>
              <Text style={styles.timer}>{elapsed}</Text>
            </View>
            <View style={styles.metricsRow}>
              <Metric label="AMOSTRAS" value={String(experiment.sampleCount)} />
              <View style={styles.metricDivider} />
              <Metric
                label="INTERVALO ALVO"
                value={`${(activeProfile?.timeIntervalMs ?? 0) / 1_000}s`}
              />
              <View style={styles.metricDivider} />
              <Metric
                label="DISTÂNCIA"
                value={`${activeProfile?.distanceIntervalM ?? 0}m`}
              />
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={
                experiment.activeSession ? 'Encerrar coleta' : 'Iniciar coleta'
              }
              disabled={experiment.loading}
              onPress={
                experiment.activeSession ? experiment.stop : experiment.start
              }
              style={({ pressed }) => [
                styles.primaryButton,
                experiment.activeSession && styles.stopButton,
                pressed && styles.primaryButtonPressed,
                experiment.loading && styles.disabled,
              ]}
            >
              {experiment.loading ? (
                <ActivityIndicator color={COLORS.white} />
              ) : (
                <>
                  <View style={styles.buttonGlyph} />
                  <Text style={styles.primaryButtonText}>
                    {experiment.activeSession
                      ? 'ENCERRAR COLETA'
                      : 'INICIAR COLETA'}
                  </Text>
                </>
              )}
            </Pressable>
          </View>

          {experiment.error && (
            <View accessibilityRole="alert" style={styles.errorPanel}>
              <Text style={styles.errorTitle}>{experiment.error}</Text>
              {experiment.errorDetails !== experiment.error && (
                <Text style={styles.errorDetails}>{experiment.errorDetails}</Text>
              )}
            </View>
          )}

          <View style={styles.actionsRow}>
            <Pressable
              accessibilityRole="button"
              disabled={!experiment.latestSessionId}
              onPress={experiment.exportLatest}
              style={({ pressed }) => [
                styles.secondaryButton,
                (!experiment.latestSessionId || pressed) && styles.disabled,
              ]}
            >
              <Text style={styles.secondaryButtonText}>EXPORTAR CSV</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              disabled={
                !experiment.latestSessionId || Boolean(experiment.activeSession)
              }
              onPress={() => experiment.deleteLatest(confirmDeletion)}
              style={({ pressed }) => [
                styles.deleteButton,
                (!experiment.latestSessionId ||
                  Boolean(experiment.activeSession) ||
                  pressed) &&
                  styles.disabled,
              ]}
            >
              <Text style={styles.deleteButtonText}>EXCLUIR DADOS</Text>
            </Pressable>
          </View>

          <Text style={styles.footerNote}>
            As coordenadas ficam somente neste aparelho até a exportação. Os
            intervalos observados podem variar conforme as políticas do Android.
          </Text>
        </ScrollView>
      </SafeAreaView>
    </View>
  );
}

type ProfileOptionProps = {
  profileId: TrackingProfileId;
  name: string;
  intervalSeconds: number;
  distanceMeters: number;
  description: string;
  selected: boolean;
  disabled: boolean;
  onPress(profileId: TrackingProfileId): void;
};

function ProfileOption({
  profileId,
  name,
  intervalSeconds,
  distanceMeters,
  description,
  selected,
  disabled,
  onPress,
}: ProfileOptionProps) {
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ checked: selected, disabled }}
      onPress={() => onPress(profileId)}
      style={({ pressed }) => [
        styles.profileOption,
        selected && styles.profileOptionSelected,
        pressed && !disabled && styles.pressed,
      ]}
    >
      <View style={[styles.radio, selected && styles.radioSelected]}>
        {selected && <View style={styles.radioCore} />}
      </View>
      <View style={styles.profileCopy}>
        <View style={styles.profileTitleRow}>
          <Text style={styles.profileName}>{name}</Text>
          <Text style={styles.profileSpec}>
            {intervalSeconds}s · {distanceMeters}m
          </Text>
        </View>
        <Text style={styles.profileDescription}>{description}</Text>
      </View>
    </Pressable>
  );
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.metric}>
      <Text style={styles.metricValue}>{value}</Text>
      <Text style={styles.metricLabel}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: COLORS.navy },
  safeArea: { flex: 1 },
  content: {
    paddingHorizontal: 20,
    paddingTop: 18,
    paddingBottom: 36,
    backgroundColor: COLORS.paper,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    marginBottom: 24,
  },
  eyebrow: {
    color: COLORS.green,
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1.6,
    marginBottom: 7,
  },
  title: {
    color: COLORS.navy,
    fontSize: 36,
    lineHeight: 38,
    fontWeight: '800',
    letterSpacing: -1.2,
  },
  statusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    borderRadius: 99,
    paddingHorizontal: 11,
    paddingVertical: 8,
    backgroundColor: COLORS.sky,
  },
  statusPillActive: { backgroundColor: '#E5F2EB' },
  statusDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: COLORS.muted,
  },
  statusDotActive: { backgroundColor: COLORS.green },
  statusText: {
    color: COLORS.muted,
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 1,
  },
  statusTextActive: { color: COLORS.greenDark },
  readinessPanel: {
    borderTopWidth: 3,
    borderTopColor: COLORS.green,
    backgroundColor: COLORS.white,
    padding: 16,
    marginBottom: 26,
  },
  section: { marginBottom: 26 },
  sectionHeadingRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  sectionLabel: {
    color: COLORS.navy,
    fontSize: 12,
    fontWeight: '900',
    letterSpacing: 1.3,
  },
  readinessSummary: { color: COLORS.amber, fontSize: 11, fontWeight: '800' },
  readinessSummaryReady: { color: COLORS.green },
  readinessGrid: { gap: 9 },
  readinessItem: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  checkMark: {
    width: 20,
    height: 20,
    textAlign: 'center',
    lineHeight: 20,
    borderRadius: 10,
    color: COLORS.muted,
    backgroundColor: '#E9EDEE',
    fontWeight: '900',
  },
  checkMarkReady: { color: COLORS.white, backgroundColor: COLORS.green },
  readinessText: { color: COLORS.ink, fontSize: 14 },
  permissionButton: {
    marginTop: 15,
    alignItems: 'center',
    paddingVertical: 12,
    borderWidth: 1,
    borderColor: COLORS.green,
  },
  permissionButtonText: {
    color: COLORS.greenDark,
    fontSize: 12,
    fontWeight: '900',
    letterSpacing: 0.7,
  },
  lockedLabel: {
    color: COLORS.muted,
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 0.6,
  },
  profileList: { gap: 9 },
  profileOption: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 72,
    paddingHorizontal: 14,
    paddingVertical: 12,
    backgroundColor: COLORS.white,
    borderWidth: 1,
    borderColor: COLORS.line,
  },
  profileOptionSelected: {
    borderWidth: 2,
    borderColor: COLORS.green,
    paddingHorizontal: 13,
    paddingVertical: 11,
  },
  radio: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 2,
    borderColor: COLORS.line,
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioSelected: { borderColor: COLORS.green },
  radioCore: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: COLORS.green,
  },
  profileCopy: { flex: 1 },
  profileTitleRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'baseline',
    gap: 8,
  },
  profileName: { color: COLORS.ink, fontSize: 16, fontWeight: '800' },
  profileSpec: {
    color: COLORS.greenDark,
    fontSize: 12,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  profileDescription: {
    color: COLORS.muted,
    fontSize: 12,
    lineHeight: 17,
    marginTop: 3,
  },
  consolePanel: {
    backgroundColor: COLORS.navy,
    padding: 18,
    marginBottom: 16,
  },
  consoleHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-end',
    marginBottom: 18,
  },
  consoleLabel: {
    color: '#9DB5BC',
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 1.4,
  },
  consoleProfile: {
    color: COLORS.white,
    fontSize: 17,
    fontWeight: '800',
    marginTop: 4,
  },
  timer: {
    color: COLORS.white,
    fontSize: 27,
    fontWeight: '700',
    letterSpacing: 0.7,
    fontVariant: ['tabular-nums'],
  },
  metricsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 18,
    paddingVertical: 13,
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: '#314852',
  },
  metric: { flex: 1, alignItems: 'center' },
  metricValue: {
    color: COLORS.white,
    fontSize: 18,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  metricLabel: {
    color: '#9DB5BC',
    fontSize: 8,
    fontWeight: '800',
    letterSpacing: 0.7,
    marginTop: 4,
  },
  metricDivider: { width: 1, height: 30, backgroundColor: '#314852' },
  primaryButton: {
    minHeight: 56,
    flexDirection: 'row',
    gap: 12,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.green,
  },
  stopButton: { backgroundColor: COLORS.danger },
  primaryButtonPressed: { transform: [{ scale: 0.985 }] },
  buttonGlyph: {
    width: 12,
    height: 12,
    borderRadius: 6,
    borderWidth: 2,
    borderColor: COLORS.white,
  },
  primaryButtonText: {
    color: COLORS.white,
    fontSize: 13,
    fontWeight: '900',
    letterSpacing: 1.4,
  },
  errorPanel: {
    borderLeftWidth: 3,
    borderLeftColor: COLORS.amber,
    backgroundColor: '#FFF5E2',
    padding: 13,
    marginBottom: 16,
  },
  errorTitle: {
    color: COLORS.ink,
    fontSize: 13,
    fontWeight: '700',
    lineHeight: 18,
  },
  errorDetails: {
    color: COLORS.muted,
    fontSize: 11,
    lineHeight: 16,
    marginTop: 4,
  },
  actionsRow: { flexDirection: 'row', gap: 10 },
  secondaryButton: {
    flex: 1,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: COLORS.green,
  },
  secondaryButtonText: {
    color: COLORS.greenDark,
    fontSize: 11,
    fontWeight: '900',
    letterSpacing: 0.9,
  },
  deleteButton: {
    flex: 1,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  deleteButtonText: {
    color: COLORS.danger,
    fontSize: 11,
    fontWeight: '900',
    letterSpacing: 0.9,
  },
  footerNote: {
    color: COLORS.muted,
    fontSize: 11,
    lineHeight: 16,
    marginTop: 20,
  },
  pressed: { opacity: 0.72 },
  disabled: { opacity: 0.42 },
});
