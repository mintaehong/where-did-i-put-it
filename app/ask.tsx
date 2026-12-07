import { useAppLanguage, type Translate } from "../src/AppLanguage";
import { Redirect } from 'expo-router';
import { useHeaderHeight } from 'expo-router/react-navigation';
import { useCallback, useEffect, useRef, useState, type ComponentRef, type PropsWithChildren } from 'react';
import { ActivityIndicator, Image, Keyboard, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, useWindowDimensions, View } from 'react-native';
import { KeyboardProvider, KeyboardStickyView } from 'react-native-keyboard-controller';

import { askForItems } from '../src/db/items';
import { features } from '../src/features';
import ItemResult from '../src/ItemResult';
import TabSlide from '../src/TabSlide';
import { colors } from '../src/theme';

type Matches = Awaited<ReturnType<typeof askForItems>>;
type Turn = { question: string; results?: Matches | null };

export default function AskScreen() {
  if (!features.ask) return <Redirect href="/" />;
  if (Platform.OS === 'ios') {
    return (
      <KeyboardProvider preload={false}>
        <Conversation />
      </KeyboardProvider>
    );
  }
  return <Conversation />;
}

function Conversation() {
  const { t } = useAppLanguage();
  const headerHeight = useHeaderHeight();
  const { height: windowHeight } = useWindowDimensions();
  const screen = useRef<ComponentRef<typeof View>>(null);
  const [bottomInset, setBottomInset] = useState(0);
  const [composerHeight, setComposerHeight] = useState(0);
  const [draft, setDraft] = useState('');
  const [turns, setTurns] = useState<Turn[]>([]);
  const writing = useRef(false);
  const conversation = useRef<ComponentRef<typeof ScrollView>>(null);
  const keyboardAnimatingOrOpen = useRef(false);
  const scrollOnKeyboardOpen = useRef(false);
  const replyReadyToScroll = useRef(false);
  const lastQueuedReply = useRef(-1);
  const scrollFrame = useRef<number | null>(null);
  const pending = turns.length > 0 && turns.at(-1)?.results === undefined;
  const canSend = !pending && Boolean(draft.trim());
  const isIOS = Platform.OS === 'ios';
  const Composer = isIOS ? KeyboardStickyView : View;

  const scrollToReply = useCallback(() => {
    if (!replyReadyToScroll.current || keyboardAnimatingOrOpen.current || scrollFrame.current !== null) return;
    scrollFrame.current = requestAnimationFrame(() => {
      scrollFrame.current = null;
      if (!replyReadyToScroll.current || keyboardAnimatingOrOpen.current) return;
      replyReadyToScroll.current = false;
      conversation.current?.scrollToEnd({ animated: true });
    });
  }, []);

  const keepLastMessageVisible = useCallback(() => {
    if (!scrollOnKeyboardOpen.current) return;
    scrollOnKeyboardOpen.current = false;
    conversation.current?.scrollToEnd({ animated: true });
  }, []);

  useEffect(() => {
    const subscriptions = isIOS ? [
      Keyboard.addListener('keyboardWillShow', () => {
        keyboardAnimatingOrOpen.current = true;
        scrollOnKeyboardOpen.current = true;
      }),
      Keyboard.addListener('keyboardDidShow', keepLastMessageVisible),
      Keyboard.addListener('keyboardWillHide', () => {
        keyboardAnimatingOrOpen.current = true;
        scrollOnKeyboardOpen.current = false;
      }),
      Keyboard.addListener('keyboardDidHide', () => {
        keyboardAnimatingOrOpen.current = false;
        scrollToReply();
      }),
    ] : [];
    return () => {
      subscriptions.forEach((subscription) => subscription.remove());
      if (scrollFrame.current !== null) cancelAnimationFrame(scrollFrame.current);
      scrollFrame.current = null;
    };
  }, [isIOS, keepLastMessageVisible, scrollToReply]);

  function measureBottomInset() {
    screen.current?.measureInWindow((_x, y, _width, height) => {
      // The bottom tab bar sits outside the chat screen.
      setBottomInset(Math.max(0, windowHeight - y - height));
    });
  }

  async function send() {
    const question = draft.trim();
    if (!question || writing.current) return;

    writing.current = true;
    replyReadyToScroll.current = false;
    if (isIOS && Keyboard.isVisible()) keyboardAnimatingOrOpen.current = true;
    setTurns((previous) => [...previous, { question }]);
    setDraft('');
    Keyboard.dismiss();
    let results: Matches | null;
    try {
      results = await askForItems(question);
    } catch {
      results = null;
    } finally {
      writing.current = false;
    }
    setTurns((previous) => [...previous.slice(0, -1), { question, results }]);
  }

  return (
    <TabSlide>
      <View
        ref={screen}
        collapsable={false}
        onLayout={isIOS ? measureBottomInset : undefined}
        style={styles.screen}
      >
        <KeyboardAvoidingView
          style={styles.conversation}
          behavior={isIOS ? 'padding' : undefined}
          keyboardVerticalOffset={isIOS ? headerHeight + composerHeight : 0}
        >
          <ScrollView
            ref={conversation}
            contentContainerStyle={styles.history}
            keyboardShouldPersistTaps="never"
            onLayout={keepLastMessageVisible}
          >
            <MomReply>
              <Text style={styles.answerText}>{t("what_are_you_looking_for")}</Text>
            </MomReply>
            {turns.map(({ question, results }, index) => (
              <View key={index} style={styles.turn}>
                <View style={styles.question}>
                  <Text style={styles.questionText}>{question}</Text>
                </View>
                <MomReply
                  key={results === undefined ? 'pending' : 'answered'}
                  results={results}
                  onLayout={index === turns.length - 1 && results !== undefined ? () => {
                    if (index <= lastQueuedReply.current) return;
                    lastQueuedReply.current = index;
                    replyReadyToScroll.current = true;
                    scrollToReply();
                  } : undefined}
                >
                  {results === undefined ? (
                    <ActivityIndicator accessibilityLabel={t("looking_for_items")} style={styles.pending} />
                  ) : (
                    <Text accessibilityLiveRegion="polite" style={styles.answerText}>{answerFor(results, t)}</Text>
                  )}
                </MomReply>
              </View>
            ))}
          </ScrollView>
        </KeyboardAvoidingView>
        <Composer
          style={styles.composer}
          {...(isIOS ? { offset: { opened: bottomInset } } : {})}
          onLayout={isIOS ? (event) => setComposerHeight(event.nativeEvent.layout.height) : undefined}
        >
          <TextInput
            accessibilityLabel={t("enter_a_question")}
            placeholder={t("try_where_is_my_passport")}
            placeholderTextColor="#6D6A65"
            value={draft}
            onChangeText={setDraft}
            onSubmitEditing={send}
            returnKeyType="send"
            style={styles.input}
          />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t("ask")}
            disabled={!canSend}
            onPress={send}
            style={({ pressed }) => [styles.send, (!canSend || pressed) && styles.dimmed]}
          >
            <Text style={styles.sendText}>↑</Text>
          </Pressable>
        </Composer>
      </View>
    </TabSlide>
  );
}

function MomReply({ children, results, onLayout }: PropsWithChildren<{
  results?: Matches | null;
  onLayout?: React.ComponentProps<typeof View>['onLayout'];
}>) {
  const { t } = useAppLanguage();
  return (
    <View style={styles.replyRow} onLayout={onLayout}>
      <View style={styles.avatar}>
        <Image
          accessible
          accessibilityLabel={t("mom")}
          source={require('../assets/mom-banner.png')}
          resizeMode="contain"
          style={styles.avatarImage}
        />
      </View>
      <View style={styles.replyContent}>
        <View style={styles.answer}>{children}</View>
        {results?.map((item) => <ItemResult key={item.id} item={item} variant="conversation" />)}
      </View>
    </View>
  );
}

function answerFor(items: Matches | null, t: Translate) {
  if (items === null) return t("something_went_wrong_while_i_was_looking");
  if (items.length === 0) return t("i_couldnt_find_it_in_your_saved");
  if (items.length > 1) return t("i_found_a_few_similar_items_is");
  const item = items[0];
  const folder = item.path.at(-1);
  return folder
    ? t("found_its_in", item.name, folder.name)
    : t("i_found_but_its_location_isnt_recorded", item.name);
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.surface },
  conversation: { flex: 1 },
  history: { padding: 16, gap: 16 },
  turn: { gap: 14 },
  question: {
    alignSelf: 'flex-end', maxWidth: '85%', paddingVertical: 11, paddingHorizontal: 15,
    borderRadius: 18, backgroundColor: colors.surface, borderWidth: 1, borderColor: '#E4E0DA',
  },
  questionText: { color: '#242422', fontSize: 16, lineHeight: 22 },
  replyRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 9 },
  avatar: { width: 42, height: 42, borderRadius: 21, backgroundColor: '#FFF6E1', borderWidth: 1, borderColor: '#EADFC5', overflow: 'hidden' },
  avatarImage: { width: 40, height: 53, marginTop: 1 },
  replyContent: { flex: 1, minWidth: 0, gap: 7 },
  answer: { alignSelf: 'flex-start', maxWidth: '100%', paddingVertical: 11, paddingHorizontal: 14, borderRadius: 18, backgroundColor: colors.primary },
  answerText: { color: '#242422', fontSize: 16, lineHeight: 22 },
  pending: { alignSelf: 'flex-start' },
  composer: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 12, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: '#E5E3DE', backgroundColor: colors.surface },
  input: { flex: 1, minWidth: 0, minHeight: 46, paddingHorizontal: 14, borderRadius: 24, borderWidth: 1, borderColor: '#D9D6D1', fontSize: 16, color: '#242422' },
  send: { width: 44, height: 44, justifyContent: 'center', alignItems: 'center', backgroundColor: '#262522', borderRadius: 22 },
  sendText: { color: colors.surface, fontSize: 23, fontWeight: '600', lineHeight: 27 },
  dimmed: { opacity: 0.45 },
});
