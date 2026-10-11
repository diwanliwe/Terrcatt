import React, { useState } from 'react';
import {
  StyleSheet,
  View,
  Text,
  TextInput,
  Pressable,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import FontAwesome from '@expo/vector-icons/FontAwesome';
import { MAX_LAYOUT_WIDTH } from '@/components/Card';
import { useCards } from '@/context/CardContext';
import { useT } from '@/i18n';

/**
 * « Nous contacter »: a message box saved in the database (messages table),
 * instead of a mailto: link that opened the device's mail client. Reached from
 * « En savoir plus ».
 */
export default function ContactScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const t = useT();
  const { sendContactMessage } = useCards();
  const [message, setMessage] = useState('');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [status, setStatus] = useState<'idle' | 'sending' | 'sent' | 'error'>('idle');

  // Every field is mandatory: the team needs to know who to answer, and where.
  const emailValid = /^\S+@\S+\.\S+$/.test(email.trim());
  // Shown under the fields after a tap on « Envoyer » with something missing.
  const [showMissing, setShowMissing] = useState(false);
  const missing = [
    !name.trim() && t.contact.missingName,
    !emailValid && (email.trim() ? t.contact.invalidEmail : t.contact.missingEmail),
    !message.trim() && t.contact.missingMessage,
  ].filter((m): m is string => !!m);
  const canSend = status !== 'sending';

  const send = async () => {
    if (!canSend) return;
    if (missing.length > 0) {
      setShowMissing(true);
      return;
    }
    setShowMissing(false);
    setStatus('sending');
    const ok = await sendContactMessage(message.trim(), email.trim(), name.trim());
    if (ok) {
      setMessage('');
    }
    setStatus(ok ? 'sent' : 'error');
  };

  return (
    <KeyboardAvoidingView
      style={[styles.page, { paddingTop: insets.top + 10 }]}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <View style={styles.backRow}>
        <Pressable onPress={() => router.back()} style={styles.back} hitSlop={8}>
          <FontAwesome name="chevron-left" size={16} color="#2B2B2B" />
          <Text style={styles.backText}>{t.tabs.about}</Text>
        </Pressable>
      </View>
      <ScrollView
        contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 32 }]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.column}>
          <FontAwesome name="envelope-o" size={32} color="#C4956A" style={styles.icon} />
          <Text style={styles.title}>{t.contact.title}</Text>

          {status === 'sent' ? (
            <View style={styles.sentBox}>
              <FontAwesome name="check-circle" size={28} color="#5B9A6C" />
              <Text style={styles.sentTitle}>{t.contact.sentTitle}</Text>
              <Text style={styles.sentText}>{t.contact.sentText}</Text>
              <Pressable onPress={() => setStatus('idle')} hitSlop={8}>
                <Text style={styles.another}>{t.contact.another}</Text>
              </Pressable>
            </View>
          ) : (
            <>
              <Text style={styles.lead}>{t.contact.lead}</Text>

              <View style={styles.field}>
                <Text style={styles.label}>{t.contact.nameLabel}</Text>
                <TextInput
                  style={styles.input}
                  value={name}
                  onChangeText={setName}
                  placeholderTextColor="#A39E98"
                  autoComplete="name"
                  autoCorrect={false}
                  maxLength={120}
                />
              </View>

              <View style={styles.field}>
                <Text style={styles.label}>{t.contact.emailLabel}</Text>
                <TextInput
                  style={styles.input}
                  value={email}
                  onChangeText={setEmail}
                  placeholder="nom@exemple.fr"
                  placeholderTextColor="#A39E98"
                  keyboardType="email-address"
                  autoCapitalize="none"
                  autoComplete="email"
                  autoCorrect={false}
                  maxLength={254}
                />
                <Text style={styles.hint}>{t.contact.emailHint}</Text>
              </View>

              <View style={styles.field}>
                <Text style={styles.label}>{t.contact.messageLabel}</Text>
                <TextInput
                  style={[styles.input, styles.messageInput]}
                  value={message}
                  onChangeText={setMessage}
                  placeholder={t.contact.messagePlaceholder}
                  placeholderTextColor="#A39E98"
                  multiline
                  maxLength={4000}
                  textAlignVertical="top"
                />
              </View>

              {showMissing && missing.length > 0 && (
                <View style={styles.missingBox}>
                  {missing.map((m) => (
                    <Text key={m} style={styles.error}>{m}</Text>
                  ))}
                </View>
              )}

              {status === 'error' && <Text style={styles.error}>{t.contact.error}</Text>}

              <Pressable
                style={({ pressed }) => [
                  styles.sendButton,
                  !canSend && styles.sendButtonDisabled,
                  pressed && canSend && { opacity: 0.8 },
                ]}
                onPress={send}
                disabled={!canSend}
              >
                <FontAwesome name="paper-plane" size={15} color="#fff" />
                <Text style={styles.sendText}>
                  {status === 'sending' ? t.contact.sending : t.contact.send}
                </Text>
              </Pressable>
            </>
          )}
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: '#FDFCFA' },
  backRow: { width: '100%', maxWidth: MAX_LAYOUT_WIDTH, alignSelf: 'center', paddingHorizontal: 16, paddingBottom: 8 },
  back: { flexDirection: 'row', alignItems: 'center', gap: 8, alignSelf: 'flex-start', paddingVertical: 6 },
  backText: { fontSize: 15, fontWeight: '600', color: '#2B2B2B' },
  content: { paddingHorizontal: 20 },
  column: { width: '100%', maxWidth: MAX_LAYOUT_WIDTH, alignSelf: 'center', alignItems: 'center', gap: 16 },
  icon: { marginTop: 8 },
  title: { fontSize: 24, fontWeight: '700', color: '#333', textAlign: 'center' },
  lead: { fontSize: 16, lineHeight: 24, color: '#555', textAlign: 'center' },
  field: { width: '100%', gap: 6 },
  label: { fontSize: 14, fontWeight: '600', color: '#444' },
  input: {
    width: '100%',
    backgroundColor: '#FFFFFF',
    borderWidth: 1.5,
    borderColor: '#DEDDDA',
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 11,
    fontSize: 15,
    color: '#333',
  },
  messageInput: { minHeight: 150 },
  hint: { fontSize: 12, color: '#8A8580' },
  missingBox: { gap: 4 },
  error: { fontSize: 14, color: '#D9534F', textAlign: 'center' },
  sendButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    backgroundColor: '#C4956A',
    borderRadius: 10,
    paddingVertical: 14,
    minWidth: 220,
    marginTop: 4,
  },
  sendButtonDisabled: { backgroundColor: '#E0D5C9' },
  sendText: { color: '#fff', fontSize: 17, fontWeight: '600' },
  sentBox: {
    width: '100%',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#F2F7F3',
    borderRadius: 16,
    padding: 20,
  },
  sentTitle: { fontSize: 17, fontWeight: '700', color: '#2B2620', textAlign: 'center' },
  sentText: { fontSize: 15, lineHeight: 22, color: '#555', textAlign: 'center' },
  another: { fontSize: 14, fontWeight: '600', color: '#8A6240', textDecorationLine: 'underline', marginTop: 4 },
});
