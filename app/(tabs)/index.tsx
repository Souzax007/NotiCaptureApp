import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AppState,
  View,
  Text,
  Button,
  Switch,
  StyleSheet,
  FlatList,
  Linking,
  Platform,
  ScrollView,
  TextInput,
  Pressable,
} from 'react-native';
import RNAndroidNotificationListener from 'react-native-notification-listener';
import {
  clearHeadlessDebugEvents,
  clearStoredNotifications,
  getHeadlessDebugEvents,
  getStoredNotifications,
  type HeadlessDebugEvent,
  type NotificationItem,
} from '@/lib/notifications-store';

type PermissionStatus = 'unknown' | 'authorized' | 'denied';

type NotificationListenerModule = {
  requestPermission: () => void;
  getPermissionStatus: () => Promise<PermissionStatus>;
};

const NotificationListener: NotificationListenerModule | null =
  (RNAndroidNotificationListener as unknown as NotificationListenerModule) ?? null;

const MAX_DEBUG_LOGS = 60;

const App = () => {
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [isListening, setIsListening] = useState(false);
  const [status, setStatus] = useState('Verificando...');
  const [debugMode, setDebugMode] = useState(false);
  const [debugLogs, setDebugLogs] = useState<string[]>([]);
  const [headlessEvents, setHeadlessEvents] = useState<HeadlessDebugEvent[]>([]);
  const [lastRefreshAt, setLastRefreshAt] = useState<string>('nunca');
  const [autoRefresh, setAutoRefresh] = useState(true);
  const [showRawPayload, setShowRawPayload] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedApp, setSelectedApp] = useState('all');

  const pushDebugLog = useCallback((message: string) => {
    const timestamp = new Date().toLocaleTimeString('pt-BR');
    setDebugLogs((prev) => [`[${timestamp}] ${message}`, ...prev].slice(0, MAX_DEBUG_LOGS));
  }, []);

  const checkNotificationAccess = useCallback(async () => {
    if (Platform.OS !== 'android') {
      setIsListening(false);
      setStatus('Disponivel apenas no Android');
      pushDebugLog('Permissao indisponivel: app nao esta em Android');
      return;
    }

    if (!NotificationListener || typeof NotificationListener.getPermissionStatus !== 'function') {
      setIsListening(false);
      setStatus('Modulo nativo nao vinculado - reconstrua o app');
      pushDebugLog('Modulo nativo nao vinculado');
      return;
    }

    try {
      const permissionStatus = await NotificationListener.getPermissionStatus();
      const hasAccess = permissionStatus === 'authorized';
      setIsListening(hasAccess);
      setStatus(hasAccess ? 'Ativo' : 'Desativado - habilite em Configuracoes');
      pushDebugLog(`Permissao do listener: ${permissionStatus}`);
    } catch {
      setStatus('Erro ao verificar permissao');
      pushDebugLog('Erro ao consultar permissao do listener');
    }
  }, [pushDebugLog]);

  const refreshNotifications = useCallback(async () => {
    const [stored, backgroundEvents] = await Promise.all([
      getStoredNotifications(),
      getHeadlessDebugEvents(),
    ]);

    setNotifications(stored);
    setHeadlessEvents(backgroundEvents);
    const now = new Date().toLocaleString('pt-BR');
    setLastRefreshAt(now);
    pushDebugLog(
      `Atualizacao: ${stored.length} notificacoes | ${backgroundEvents.length} eventos headless`
    );
  }, [pushDebugLog]);

  useEffect(() => {
    pushDebugLog('Tela iniciada');
    void checkNotificationAccess();
    void refreshNotifications();
  }, [checkNotificationAccess, refreshNotifications, pushDebugLog]);

  useEffect(() => {
    const appStateSubscription = AppState.addEventListener('change', (nextState) => {
      pushDebugLog(`AppState mudou para: ${nextState}`);
      if (nextState === 'active') {
        void checkNotificationAccess();
        void refreshNotifications();
      }
    });

    return () => {
      appStateSubscription.remove();
    };
  }, [checkNotificationAccess, refreshNotifications, pushDebugLog]);

  useEffect(() => {
    if (!autoRefresh) return;

    const interval = setInterval(() => {
      void refreshNotifications();
    }, 3000);

    return () => clearInterval(interval);
  }, [autoRefresh, refreshNotifications]);

  const clearNotifications = async () => {
    await Promise.all([clearStoredNotifications(), clearHeadlessDebugEvents()]);
    setNotifications([]);
    setHeadlessEvents([]);
    setSelectedApp('all');
    pushDebugLog('Notificacoes e eventos headless apagados do armazenamento local');
  };

  const clearOnlyDebug = async () => {
    await clearHeadlessDebugEvents();
    setHeadlessEvents([]);
    setDebugLogs([]);
  };

  const formatTime = (value: string) => {
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return value;
    return date.toLocaleString('pt-BR');
  };

  const requestAccess = () => {
    if (Platform.OS !== 'android') return;

    if (NotificationListener && typeof NotificationListener.requestPermission === 'function') {
      pushDebugLog('Abrindo tela de permissao via requestPermission()');
      NotificationListener.requestPermission();
      return;
    }

    pushDebugLog('Abrindo tela de permissao via Linking.sendIntent');
    Linking.sendIntent('android.settings.ACTION_NOTIFICATION_LISTENER_SETTINGS').catch(() => {
      pushDebugLog('sendIntent falhou, abrindo configuracoes gerais');
      void Linking.openSettings();
    });
  };

  const appOptions = useMemo(() => {
    const values = Array.from(new Set(notifications.map((item) => item.app).filter(Boolean)));
    return values.sort((a, b) => a.localeCompare(b));
  }, [notifications]);

  const filteredNotifications = useMemo(() => {
    const term = searchTerm.trim().toLowerCase();

    return notifications.filter((item) => {
      const byApp = selectedApp === 'all' || item.app === selectedApp;
      if (!byApp) return false;

      if (!term) return true;

      const haystack = `${item.app} ${item.title} ${item.body}`.toLowerCase();
      return haystack.includes(term);
    });
  }, [notifications, searchTerm, selectedApp]);

  return (
    <View style={styles.container}>
      <Text style={styles.title}>NotiCapture</Text>

      <View style={styles.statusCard}>
        <Text style={styles.statusText}>Status: {status}</Text>
        <Text style={styles.statusMeta}>Ultima atualizacao: {lastRefreshAt}</Text>
        {!isListening && <Button title="Ativar Acesso a Notificacoes" onPress={requestAccess} />}
      </View>

      <View style={styles.actionsRow}>
        <Button title="Atualizar" onPress={() => void refreshNotifications()} />
        <Button title="Limpar tudo" color="#b3261e" onPress={() => void clearNotifications()} />
      </View>

      <View style={styles.actionsRow}>
        <Button title="Limpar logs" color="#a16207" onPress={() => void clearOnlyDebug()} />
      </View>

      <View style={styles.optionsCard}>
        <View style={styles.optionRow}>
          <Text style={styles.optionLabel}>Modo debug</Text>
          <Switch
            value={debugMode}
            onValueChange={(value) => {
              setDebugMode(value);
              pushDebugLog(value ? 'Modo debug ativado' : 'Modo debug desativado');
            }}
          />
        </View>

        <View style={styles.optionRow}>
          <Text style={styles.optionLabel}>Atualizacao automatica (3s)</Text>
          <Switch
            value={autoRefresh}
            onValueChange={(value) => {
              setAutoRefresh(value);
              pushDebugLog(value ? 'Auto refresh ativado' : 'Auto refresh desativado');
            }}
          />
        </View>

        <View style={styles.optionRow}>
          <Text style={styles.optionLabel}>Exibir payload bruto</Text>
          <Switch value={showRawPayload} onValueChange={setShowRawPayload} />
        </View>

        <TextInput
          style={styles.searchInput}
          placeholder="Buscar por app, titulo ou conteudo"
          placeholderTextColor="#6b7280"
          value={searchTerm}
          onChangeText={setSearchTerm}
        />

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipsRow}>
          <Pressable
            style={[styles.chip, selectedApp === 'all' && styles.chipActive]}
            onPress={() => setSelectedApp('all')}
          >
            <Text style={[styles.chipText, selectedApp === 'all' && styles.chipTextActive]}>Todos</Text>
          </Pressable>

          {appOptions.map((appName) => (
            <Pressable
              key={appName}
              style={[styles.chip, selectedApp === appName && styles.chipActive]}
              onPress={() => setSelectedApp(appName)}
            >
              <Text style={[styles.chipText, selectedApp === appName && styles.chipTextActive]}>
                {appName}
              </Text>
            </Pressable>
          ))}
        </ScrollView>
      </View>

      <Text style={styles.count}>
        Mostrando {filteredNotifications.length} de {notifications.length} notificacoes
      </Text>

      {debugMode && (
        <View style={styles.debugCard}>
          <Text style={styles.debugTitle}>Painel de Debug</Text>
          <Text style={styles.debugLine}>Plataforma: {Platform.OS}</Text>
          <Text style={styles.debugLine}>Modulo nativo: {NotificationListener ? 'ok' : 'ausente'}</Text>
          <Text style={styles.debugLine}>Listener ativo: {isListening ? 'sim' : 'nao'}</Text>
          <Text style={styles.debugLine}>Eventos headless: {headlessEvents.length}</Text>

          <Text style={styles.debugSubtitle}>Logs da interface</Text>
          <View style={styles.scrollPanel}>
            <ScrollView nestedScrollEnabled>
              {debugLogs.length === 0 ? (
                <Text style={styles.debugLogItem}>Sem logs ainda.</Text>
              ) : (
                debugLogs.map((line) => (
                  <Text key={line} style={styles.debugLogItem}>
                    {line}
                  </Text>
                ))
              )}
            </ScrollView>
          </View>

          <Text style={styles.debugSubtitle}>Eventos do listener (background)</Text>
          <View style={styles.scrollPanel}>
            <ScrollView nestedScrollEnabled>
              {headlessEvents.length === 0 ? (
                <Text style={styles.debugLogItem}>Nenhum evento headless registrado.</Text>
              ) : (
                headlessEvents.map((event) => (
                  <Text key={event.id} style={styles.debugLogItem}>
                    [{formatTime(event.time)}] {event.type.toUpperCase()}: {event.message}
                  </Text>
                ))
              )}
            </ScrollView>
          </View>
        </View>
      )}

      <FlatList
        data={filteredNotifications}
        keyExtractor={(item) => item.id}
        ListEmptyComponent={
          <Text style={styles.emptyText}>Nenhuma notificacao encontrada com os filtros atuais.</Text>
        }
        renderItem={({ item }) => (
          <View style={styles.notification}>
            <Text style={styles.appName}>{item.app}</Text>
            <Text style={styles.titleText}>{item.title}</Text>
            <Text style={styles.bodyText}>{item.body}</Text>
            {debugMode && showRawPayload && (
              <View style={styles.rawCard}>
                <Text style={styles.rawTitle}>Payload bruto</Text>
                <ScrollView horizontal>
                  <Text style={styles.rawPayloadText}>{item.rawPayload}</Text>
                </ScrollView>
              </View>
            )}
            <Text style={styles.time}>{formatTime(item.time)}</Text>
          </View>
        )}
        style={styles.list}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#1a1a2e',
    paddingHorizontal: 16,
    paddingTop: 44,
    paddingBottom: 12,
  },
  title: {
    fontSize: 28,
    fontWeight: 'bold',
    color: '#fff',
    textAlign: 'center',
    marginBottom: 12,
  },
  statusCard: {
    backgroundColor: '#16213e',
    padding: 14,
    borderRadius: 12,
    marginBottom: 10,
    alignItems: 'center',
    gap: 6,
  },
  statusText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
  },
  statusMeta: {
    color: '#cbd5e1',
    fontSize: 12,
  },
  actionsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 10,
    marginBottom: 8,
  },
  optionsCard: {
    backgroundColor: '#111827',
    borderRadius: 12,
    padding: 10,
    marginBottom: 10,
    gap: 8,
  },
  optionRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  optionLabel: {
    color: '#d1d5db',
    fontSize: 14,
    fontWeight: '600',
  },
  searchInput: {
    backgroundColor: '#0b1220',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#374151',
    color: '#e5e7eb',
    paddingHorizontal: 10,
    paddingVertical: 8,
    fontSize: 14,
  },
  chipsRow: {
    gap: 8,
    paddingRight: 8,
  },
  chip: {
    borderWidth: 1,
    borderColor: '#334155',
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 6,
    backgroundColor: '#0f172a',
  },
  chipActive: {
    backgroundColor: '#2563eb',
    borderColor: '#2563eb',
  },
  chipText: {
    color: '#cbd5e1',
    fontSize: 12,
    fontWeight: '600',
  },
  chipTextActive: {
    color: '#eff6ff',
  },
  count: {
    color: '#a5b4fc',
    fontSize: 13,
    marginBottom: 8,
    fontWeight: '600',
  },
  debugCard: {
    backgroundColor: '#111827',
    borderRadius: 12,
    padding: 10,
    marginBottom: 10,
  },
  debugTitle: {
    color: '#93c5fd',
    fontWeight: '700',
    marginBottom: 6,
  },
  debugSubtitle: {
    color: '#cbd5e1',
    fontWeight: '600',
    marginTop: 8,
    marginBottom: 4,
  },
  debugLine: {
    color: '#d1d5db',
    fontSize: 12,
    marginBottom: 2,
  },
  scrollPanel: {
    maxHeight: 130,
    borderRadius: 8,
    backgroundColor: '#0b1220',
    borderWidth: 1,
    borderColor: '#1f2937',
    padding: 8,
  },
  debugLogItem: {
    color: '#9ca3af',
    fontSize: 11,
    marginBottom: 4,
  },
  list: {
    flex: 1,
  },
  emptyText: {
    color: '#bbb',
    textAlign: 'center',
    marginTop: 24,
  },
  notification: {
    backgroundColor: '#0f3460',
    padding: 12,
    borderRadius: 10,
    marginBottom: 8,
  },
  appName: {
    color: '#e94560',
    fontSize: 12,
    fontWeight: 'bold',
    marginBottom: 4,
  },
  titleText: {
    color: '#fff',
    fontSize: 15,
    fontWeight: '700',
  },
  bodyText: {
    color: '#d1d5db',
    fontSize: 13,
    marginTop: 4,
  },
  rawCard: {
    marginTop: 8,
    backgroundColor: '#0b2447',
    borderRadius: 6,
    padding: 8,
  },
  rawTitle: {
    color: '#93c5fd',
    fontSize: 11,
    fontWeight: '700',
    marginBottom: 4,
  },
  rawPayloadText: {
    color: '#dbeafe',
    fontSize: 10,
  },
  time: {
    color: '#94a3b8',
    fontSize: 11,
    marginTop: 6,
    textAlign: 'right',
  },
});

export default App;
