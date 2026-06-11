import { useEffect } from 'react';
import {
  View, Text, StyleSheet, FlatList, TouchableOpacity,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../constants/Theme';
import { useLedgerStore } from '../stores/ledgerStore';
import { useMeshStore } from '../stores/meshStore';
import { useAuthStore } from '../stores/authStore';
import { LedgerTransaction } from '../index/types';

function relTime(ts: number): string {
  const diff = Date.now() - ts;
  const mins = Math.floor(diff / 60000);
  if (mins < 1)  return 'just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24)  return `${hrs}h ago`;
  return `${Math.floor(hrs / 24)}d ago`;
}

export default function LedgerScreen() {
  const router = useRouter();
  const { colors, spacing, radius, fontSize } = useTheme();
  const insets = useSafeAreaInsets();

  const { transactions, loadTransactions, getBalance } = useLedgerStore();
  const { peers } = useMeshStore();
  const { currentUser } = useAuthStore();
  const { connectionStatus } = useMeshStore();

  useEffect(() => { loadTransactions(); }, []);

  const balance      = currentUser ? getBalance(currentUser.id) : '0.00';
  const connectedPeers = peers.filter(p => p.is_connected).length;
  const dataIn   = (transactions.filter(t => t.receiver_device_id === currentUser?.id).length * 0.2).toFixed(1);
  const dataOut  = (transactions.filter(t => t.sender_device_id   === currentUser?.id).length * 0.2).toFixed(1);

  function renderTx({ item }: { item: LedgerTransaction }) {
    const isSend  = item.sender_device_id === currentUser?.id;
    const status  = item.status;
    const statusColor =
      status === 'confirmed' ? colors.statusConnected :
      status === 'disputed'  ? colors.error :
      colors.statusWeak;

    return (
      <View style={[styles.txRow, {
        backgroundColor: colors.surfaceContainer,
        borderColor: colors.outlineVariant + '25',
        borderRadius: radius.lg,
      }]}>
        <View style={[styles.txIcon, { backgroundColor: colors.primaryContainer + '33', borderRadius: radius.md }]}>
          <Ionicons name="terminal-outline" size={18} color={colors.onPrimaryContainer} />
        </View>
        <View style={styles.txInfo}>
          <Text style={[styles.txId, { color: colors.secondary, fontSize: fontSize.bodyMd }]}>
            {item.id.substring(0, 8).toUpperCase()}
          </Text>
          <Text style={[styles.txBlock, { color: colors.onSurfaceVariant, fontSize: fontSize.statusLabel }]}>
            {isSend ? 'SENT' : 'RECV'}  •  {relTime(item.timestamp)}
          </Text>
        </View>
        <View style={styles.txRight}>
          <Text style={[styles.txAmount, { color: isSend ? colors.error : colors.statusConnected, fontSize: fontSize.bodyLg }]}>
            {isSend ? '-' : '+'}{item.amount} {item.currency}
          </Text>
          <View style={[styles.txStatus, { backgroundColor: statusColor + '22', borderRadius: radius.full }]}>
            <Text style={[styles.txStatusText, { color: statusColor, fontSize: fontSize.statusLabel }]}>
              {status.toUpperCase()}
            </Text>
          </View>
        </View>
      </View>
    );
  }

  return (
    <View style={[styles.root, { backgroundColor: colors.surface }]}>
      {/* Header */}
      <View style={[styles.header, {
        paddingTop: insets.top,
        backgroundColor: colors.surface,
        borderBottomColor: colors.outlineVariant + '25',
      }]}>
        <View style={[styles.headerInner, { height: 56, paddingHorizontal: spacing.gutter }]}>
          <TouchableOpacity onPress={() => router.back()} style={styles.backBtn}>
            <Ionicons name="arrow-back" size={22} color={colors.onSurface} />
          </TouchableOpacity>
          <View style={styles.headerCenter}>
            <Ionicons name="shield-checkmark-outline" size={16} color={colors.secondary} />
            <Text style={[styles.headerTitle, { color: colors.secondary, fontSize: fontSize.headlineMd }]}>
              MESH LEDGER
            </Text>
          </View>
          <View style={[styles.syncBadge, { backgroundColor: colors.surfaceContainer, borderRadius: radius.full }]}>
            <View style={[styles.syncDot, { backgroundColor: colors.statusSearching }]} />
            <Text style={[styles.syncText, { color: colors.onSurfaceVariant, fontSize: fontSize.statusLabel }]}>
              Syncing
            </Text>
          </View>
        </View>
      </View>

      <FlatList
        data={transactions}
        keyExtractor={t => t.id}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[styles.list, { paddingBottom: insets.bottom + 24 }]}
        ListHeaderComponent={
          <View style={styles.listHeader}>
            {/* Metrics grid */}
            <View style={styles.metricsRow}>
              <Text style={[styles.metricsLabel, { color: colors.onSurfaceVariant, fontSize: fontSize.labelCaps }]}>
                SYSTEM METRICS
              </Text>
              <Text style={[styles.liveLabel, { color: colors.outline, fontSize: fontSize.statusLabel }]}>
                LIVE_BUFFER: 0.2ms
              </Text>
            </View>
            <View style={[styles.metricsCard, {
              backgroundColor: colors.surfaceContainer,
              borderColor: colors.outlineVariant + '33',
              borderRadius: radius.xl,
            }]}>
              <View style={styles.metricCol}>
                <Text style={[styles.metricKey, { color: colors.onSurfaceVariant, fontSize: fontSize.statusLabel }]}>DATA_IN</Text>
                <View style={styles.metricVal}>
                  <Text style={[styles.metricNum, { color: colors.primary, fontSize: fontSize.headlineSm }]}>{dataIn}</Text>
                  <Text style={[styles.metricUnit, { color: colors.onSurfaceVariant, fontSize: fontSize.statusLabel }]}>KB</Text>
                </View>
              </View>
              <View style={[styles.metricCol, { borderLeftWidth: 1, borderLeftColor: colors.outlineVariant + '33', paddingLeft: 16 }]}>
                <Text style={[styles.metricKey, { color: colors.onSurfaceVariant, fontSize: fontSize.statusLabel }]}>DATA_OUT</Text>
                <View style={styles.metricVal}>
                  <Text style={[styles.metricNum, { color: colors.primary, fontSize: fontSize.headlineSm }]}>{dataOut}</Text>
                  <Text style={[styles.metricUnit, { color: colors.onSurfaceVariant, fontSize: fontSize.statusLabel }]}>KB</Text>
                </View>
              </View>
              <View style={[styles.metricCol, { borderLeftWidth: 1, borderLeftColor: colors.outlineVariant + '33', paddingLeft: 16 }]}>
                <Text style={[styles.metricKey, { color: colors.onSurfaceVariant, fontSize: fontSize.statusLabel }]}>NODES</Text>
                <View style={styles.metricVal}>
                  <Text style={[styles.metricNum, { color: colors.statusConnected, fontSize: fontSize.headlineSm }]}>{connectedPeers}</Text>
                  <Text style={[styles.metricUnit, { color: colors.onSurfaceVariant, fontSize: fontSize.statusLabel }]}>ACTIVE</Text>
                </View>
              </View>
            </View>

            {/* Propagation map placeholder */}
            <View style={[styles.propagationMap, {
              backgroundColor: colors.primaryContainer,
              borderColor: colors.outlineVariant + '33',
              borderRadius: radius.xl,
            }]}>
              <View style={styles.propagationLabel}>
                <Text style={[styles.propagationText, { color: colors.inversePrimary, fontSize: fontSize.statusLabel }]}>
                  REAL-TIME PROPAGATION MAP
                </Text>
              </View>
              {/* Animated nodes visualization */}
              {[...Array(connectedPeers || 3)].map((_, i) => (
                <View
                  key={i}
                  style={[styles.nodeBlip, {
                    backgroundColor: colors.statusSearching,
                    borderRadius: radius.full,
                    left: `${15 + i * 25}%` as any,
                    top: `${20 + (i % 2) * 40}%` as any,
                  }]}
                />
              ))}
            </View>

            {/* Balance */}
            <View style={[styles.balanceCard, {
              backgroundColor: colors.primaryContainer + '22',
              borderColor: colors.outlineVariant + '44',
              borderRadius: radius.xl,
            }]}>
              <Text style={[styles.balanceLabel, { color: colors.onSurfaceVariant, fontSize: fontSize.labelCaps }]}>
                MESH BALANCE
              </Text>
              <Text style={[styles.balanceValue, { color: colors.primary, fontSize: fontSize.headlineLg }]}>
                {balance} mesh-coin
              </Text>
              <Text style={[styles.balanceNote, { color: colors.outline, fontSize: fontSize.statusLabel }]}>
                Simulated trust ledger  •  Not real currency
              </Text>
            </View>

            <Text style={[styles.txLabel, { color: colors.onSurfaceVariant, fontSize: fontSize.labelCaps }]}>
              RECENT TRANSACTIONS
            </Text>
          </View>
        }
        renderItem={renderTx}
        ItemSeparatorComponent={() => <View style={{ height: 8 }} />}
        ListEmptyComponent={
          <View style={styles.empty}>
            <Ionicons name="receipt-outline" size={36} color={colors.outlineVariant} />
            <Text style={[styles.emptyText, { color: colors.onSurfaceVariant, fontSize: fontSize.bodyMd }]}>
              No transactions yet. Payments appear here
              when you exchange with nearby peers.
            </Text>
          </View>
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root:             { flex: 1 },
  header:           { borderBottomWidth: 1 },
  headerInner:      { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  backBtn:          { width: 32, height: 32, justifyContent: 'center' },
  headerCenter:     { flexDirection: 'row', alignItems: 'center', gap: 6, flex: 1, marginLeft: 8 },
  headerTitle:      { fontWeight: '700', letterSpacing: -0.3 },
  syncBadge:        { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 8, paddingVertical: 4 },
  syncDot:          { width: 8, height: 8, borderRadius: 4 },
  syncText:         { fontWeight: '700', letterSpacing: 0.8, textTransform: 'uppercase' },
  list:             { paddingHorizontal: 16, gap: 0 },
  listHeader:       { gap: 14, paddingBottom: 8 },
  metricsRow:       { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 16 },
  metricsLabel:     { fontWeight: '700', letterSpacing: 1, textTransform: 'uppercase' },
  liveLabel:        { fontWeight: '700', letterSpacing: 0.5, fontFamily: 'monospace' },
  metricsCard:      { flexDirection: 'row', padding: 14, borderWidth: 1, gap: 0 },
  metricCol:        { flex: 1, gap: 4 },
  metricKey:        { fontWeight: '700', letterSpacing: 0.8, textTransform: 'uppercase' },
  metricVal:        { flexDirection: 'row', alignItems: 'baseline', gap: 3 },
  metricNum:        { fontWeight: '700', letterSpacing: -0.5 },
  metricUnit:       { fontWeight: '700', textTransform: 'uppercase' },
  propagationMap:   { height: 120, borderWidth: 1, justifyContent: 'center', alignItems: 'center', position: 'relative', overflow: 'hidden' },
  propagationLabel: { position: 'absolute', bottom: 8, left: 0, right: 0, alignItems: 'center' },
  propagationText:  { fontWeight: '700', letterSpacing: 1, textTransform: 'uppercase', backgroundColor: 'rgba(0,0,0,0.3)', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 4 },
  nodeBlip:         { position: 'absolute', width: 8, height: 8, opacity: 0.8 },
  balanceCard:      { padding: 16, borderWidth: 1, gap: 4, alignItems: 'center' },
  balanceLabel:     { fontWeight: '700', letterSpacing: 1, textTransform: 'uppercase' },
  balanceValue:     { fontWeight: '700', letterSpacing: -0.5 },
  balanceNote:      { fontWeight: '500', letterSpacing: 0.5, textTransform: 'uppercase' },
  txLabel:          { fontWeight: '700', letterSpacing: 1, textTransform: 'uppercase' },
  txRow:            { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderWidth: 1 },
  txIcon:           { width: 40, height: 40, justifyContent: 'center', alignItems: 'center' },
  txInfo:           { flex: 1, gap: 3 },
  txId:             { fontWeight: '700', letterSpacing: 0.5, fontFamily: 'monospace' },
  txBlock:          { fontWeight: '700', letterSpacing: 0.5, textTransform: 'uppercase' },
  txRight:          { alignItems: 'flex-end', gap: 4 },
  txAmount:         { fontWeight: '700', letterSpacing: -0.3 },
  txStatus:         { paddingHorizontal: 7, paddingVertical: 2 },
  txStatusText:     { fontWeight: '700', letterSpacing: 0.8 },
  empty:            { alignItems: 'center', paddingTop: 32, gap: 10, paddingHorizontal: 24 },
  emptyText:        { textAlign: 'center', lineHeight: 22 },
});
