import React, { useEffect, useState } from 'react';
import {
  StyleSheet,
  View,
  Text,
  TextInput,
  Pressable,
  ScrollView,
  Switch,
  useWindowDimensions,
  ImageSourcePropType,
} from 'react-native';
import { useRouter, useLocalSearchParams } from 'expo-router';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withTiming,
  withSequence,
  withDelay,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { CARDS, useCards, UserProfile, ProfileRole } from '@/context/CardContext';
import { Card, MAX_LAYOUT_WIDTH } from '@/components/Card';
import { LanguageSwitcher } from '@/components/LanguageSwitcher';
import { useT, Rich, LANGUAGES } from '@/i18n';
import { Language } from '@/i18n/language';

// Entry photograph: the Roya valley and Breil-sur-Roya seen from the Arpette summit.
// Horizon06, CC BY-SA 4.0, Wikimedia Commons (credited in « En savoir plus »).
const ENTRY_PHOTO = require('@/assets/images/roya-vallee.jpg');
// Candidate photographs from the client, for comparison only: /onboarding?photo=genets
// or ?photo=terrasses shows the welcome screen with them. Remove once the photo is settled.
const PREVIEW_PHOTOS: Record<string, ImageSourcePropType> = {
  terrasses: require('@/assets/images/roya-terrasses.jpg'),
  genets: require('@/assets/images/roya-terrasses-genets.jpg'),
};
// From this width up (tablet, computer) the welcome texts and button form one centred group.
const WIDE_SCREEN = 700;


const RATING_DOTS = [
  { score: '-2', color: '#F44336' },
  { score: '-1', color: '#FF9800' },
  { score: '0', color: '#9E9E9E' },
  { score: '+1', color: '#8BC34A' },
  { score: '+2', color: '#4CAF50' },
];

// Labels live in the translations (t.onboarding.roles / territory / sources).
interface QuestionOption {
  value: string;
  emoji: string;
}

const ROLE_OPTIONS: QuestionOption[] = [
  { value: 'owner', emoji: '🏡' },
  { value: 'public-actor', emoji: '🏛️' },
  { value: 'researcher', emoji: '🔬' },
  { value: 'agri-professional', emoji: '🚜' },
  { value: 'resident', emoji: '🏘️' },
  { value: 'curious', emoji: '👀' },
];

const TERRITORY_OPTIONS: QuestionOption[] = [
  { value: 'roya', emoji: '📍' },
  { value: 'similar-territory', emoji: '🌍' },
  { value: 'no-link', emoji: '🗺️' },
];

const SOURCE_OPTIONS: QuestionOption[] = [
  { value: 'university', emoji: '🎓' },
  { value: 'word-of-mouth', emoji: '💬' },
  { value: 'event', emoji: '🎪' },
  { value: 'social-media', emoji: '📱' },
  { value: 'press', emoji: '📰' },
  { value: 'online-search', emoji: '🔎' },
  { value: 'other', emoji: '✨' },
];

// Language names are shown in their own language, whatever the current one.
const LANGUAGE_OPTIONS: QuestionOption[] = [
  { value: 'fr', emoji: '🇫🇷' },
  { value: 'en', emoji: '🇬🇧' },
  { value: 'it', emoji: '🇮🇹' },
];
const LANGUAGE_NAMES = Object.fromEntries(LANGUAGES.map((l) => [l.code, l.name]));

const MODE_OPTIONS: { value: 'classic' | 'expert'; emoji: string }[] = [
  { value: 'classic', emoji: '🃏' },
  { value: 'expert', emoji: '🔍' },
];

const DOT_CYCLE_MS = 2200;

function AnimatedRatingDot({
  dot,
  active,
}: {
  dot: { score: string; color: string };
  active: boolean;
}) {
  const scale = useSharedValue(1);

  useEffect(() => {
    if (active) {
      // Gentle pulse: grow, hold briefly, settle back — fully done before the next dot starts.
      scale.value = withSequence(
        withTiming(1.25, { duration: 280 }),
        withDelay(350, withTiming(1, { duration: 280 }))
      );
    }
  }, [active, scale]);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  return (
    <Animated.View style={[styles.ratingDot, { backgroundColor: dot.color }, animatedStyle]}>
      <Text style={styles.ratingDotText}>{dot.score}</Text>
    </Animated.View>
  );
}

function AnimatedRatingScale() {
  const [activeIndex, setActiveIndex] = useState(0);

  useEffect(() => {
    const id = setInterval(() => {
      setActiveIndex((prev) => {
        // Random pick, but never the same dot twice in a row
        const next = Math.floor(Math.random() * RATING_DOTS.length);
        return next === prev ? (next + 1) % RATING_DOTS.length : next;
      });
    }, DOT_CYCLE_MS);
    return () => clearInterval(id);
  }, []);

  return (
    <View style={styles.ratingScaleRow}>
      {RATING_DOTS.map((dot, i) => (
        <AnimatedRatingDot key={dot.score} dot={dot} active={i === activeIndex} />
      ))}
    </View>
  );
}

// Slow "Ken Burns" push-in on the entry photograph.
const KEN_BURNS_MS = 20000;
const KEN_BURNS_SCALE = 1.1;

function DriftingPhoto({ animated, source }: { animated: boolean; source: ImageSourcePropType }) {
  const scale = useSharedValue(1);

  useEffect(() => {
    if (animated) scale.value = withTiming(KEN_BURNS_SCALE, { duration: KEN_BURNS_MS });
  }, [animated, scale]);

  const animatedStyle = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));

  return (
    <Animated.Image
      source={source}
      style={[StyleSheet.absoluteFill, styles.image, animatedStyle]}
      resizeMode="cover"
    />
  );
}

// Order asked by the client (4 Oct 2026): language right after the first image,
// the other preferences (expert mode…) after the profile questions.
type StepKey =
  | 'hook'
  | 'language'
  | 'role'
  | 'territory'
  | 'source'
  | 'preferences'
  // How the game works, one idea per page: the cards, the vote, no wrong answer.
  | 'howCards'
  | 'howVote'
  | 'howCompare';

const STEPS: StepKey[] = [
  'hook',
  'language',
  'role',
  'territory',
  'source',
  'preferences',
  'howCards',
  'howVote',
  'howCompare',
];

// "How it works" page: the cards go by one after another, as in the game, so the player
// sees there are many of them. Same slide-out / slide-in feel as RateMode.
const CAROUSEL_FIRST_HOLD_MS = 700;
const CAROUSEL_HOLD_MS = 1800;
const CAROUSEL_EXIT_MS = 260;
const CAROUSEL_ENTER_MS = 220;

function CardCarousel({ size, animated }: { size: number; animated: boolean }) {
  const [index, setIndex] = useState(0);
  const translateX = useSharedValue(0);
  const opacity = useSharedValue(1);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const advance = () => {
      if (!animated) {
        setIndex((i) => (i + 1) % CARDS.length);
        timer = setTimeout(advance, CAROUSEL_HOLD_MS);
        return;
      }
      translateX.value = withTiming(-size * 0.6, { duration: CAROUSEL_EXIT_MS });
      opacity.value = withTiming(0, { duration: CAROUSEL_EXIT_MS });
      timer = setTimeout(() => {
        setIndex((i) => (i + 1) % CARDS.length);
        translateX.value = size * 0.4;
        translateX.value = withTiming(0, { duration: CAROUSEL_ENTER_MS });
        opacity.value = withTiming(1, { duration: CAROUSEL_ENTER_MS });
        timer = setTimeout(advance, CAROUSEL_ENTER_MS + CAROUSEL_HOLD_MS);
      }, CAROUSEL_EXIT_MS);
    };
    // First change comes quickly, so players who tap through still see the cards move.
    timer = setTimeout(advance, CAROUSEL_FIRST_HOLD_MS);
    return () => clearTimeout(timer);
  }, [animated, size, translateX, opacity]);

  const animatedStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
    transform: [{ translateX: translateX.value }],
  }));

  return (
    <View style={styles.carousel}>
      <Animated.View style={animatedStyle}>
        <Card card={CARDS[index]} style={{ width: size, height: size }} />
      </Animated.View>
    </View>
  );
}

export default function OnboardingScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const { state, setProfile, setLanguage, setExpertMode, setAnimationsEnabled, completeOnboarding } = useCards();
  const t = useT();
  const { photo } = useLocalSearchParams<{ photo?: string }>();
  const entryPhoto = (photo && PREVIEW_PHOTOS[photo]) || ENTRY_PHOTO;
  const wide = width >= WIDE_SCREEN;
  const [stepIndex, setStepIndex] = useState(0);
  // Revisit from « En savoir plus » (already qualified) vs first arrival (gated).
  const isRevisit = state.onboardingCompletedAt !== null;

  // Smaller than in the game, to leave room for the text, but the same card.
  const carouselSize = Math.min(Math.min(width, MAX_LAYOUT_WIDTH) * 0.62, height * 0.36, 280);
  const step = STEPS[stepIndex];
  const isLastStep = stepIndex === STEPS.length - 1;

  const handleClose = () => {
    if (isRevisit && router.canGoBack()) {
      router.back();
    } else {
      router.replace('/');
    }
  };

  // « Autre » free text: kept locally while typing, saved once on « Valider »
  // (each profile update is logged, so not on every keystroke).
  const [sourceOther, setSourceOther] = useState(state.profile.sourceOther ?? '');

  const goNext = () => {
    if (step === 'source') {
      const text = state.profile.source === 'other' ? sourceOther.trim() : '';
      if ((state.profile.sourceOther ?? '') !== text) setProfile({ sourceOther: text || null });
    }
    if (isLastStep) {
      completeOnboarding();
      handleClose();
    } else {
      setStepIndex(stepIndex + 1);
    }
  };

  const goBack = () => {
    if (stepIndex > 0) {
      setStepIndex(stepIndex - 1);
    }
  };

  const toggleRole = (value: string) => {
    const role = value as ProfileRole;
    const roles = state.profile.roles.includes(role)
      ? state.profile.roles.filter((r) => r !== role)
      : [...state.profile.roles, role];
    setProfile({ roles });
  };

  const selectSingle = (field: 'territoryLink' | 'source', value: string) => {
    setProfile({ [field]: value } as Partial<UserProfile>);
  };

  const renderOptions = (
    options: QuestionOption[],
    labels: Record<string, string>,
    selectedValues: string[],
    onToggle: (value: string) => void
  ) => (
    <View style={styles.optionsList}>
      {options.map((option) => {
        const selected = selectedValues.includes(option.value);
        return (
          <Pressable
            key={option.value}
            style={({ pressed }) => [
              styles.optionCard,
              selected && styles.optionCardSelected,
              pressed && styles.optionCardPressed,
            ]}
            onPress={() => onToggle(option.value)}
          >
            <Text style={styles.optionEmoji}>{option.emoji}</Text>
            <Text style={[styles.optionLabel, selected && styles.optionLabelSelected]}>
              {labels[option.value]}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );

  const renderStep = () => {
    switch (step) {
      case 'hook':
        // Rendered full-screen by renderHook(), outside the padded step container.
        return null;
      case 'language':
        return (
          <View style={styles.questionPage}>
            <Text style={styles.title}>{t.onboarding.languageTitle}</Text>
            {renderOptions(LANGUAGE_OPTIONS, LANGUAGE_NAMES, [state.language], (value) => {
              if (value !== state.language) setLanguage(value as Language);
            })}
          </View>
        );
      case 'preferences':
        return (
          <View style={styles.questionPage}>
            <Text style={styles.title}>{t.onboarding.preferencesTitle}</Text>
            <Text style={styles.subtitle}>{t.onboarding.preferencesSubtitle}</Text>
            <View style={styles.optionsList}>
              {MODE_OPTIONS.map((option) => {
                const expert = option.value === 'expert';
                const selected = state.expertMode === expert;
                return (
                  <Pressable
                    key={option.value}
                    style={({ pressed }) => [
                      styles.optionCard,
                      selected && styles.optionCardSelected,
                      pressed && styles.optionCardPressed,
                    ]}
                    onPress={() => {
                      if (!selected) setExpertMode(expert);
                    }}
                  >
                    <Text style={styles.optionEmoji}>{option.emoji}</Text>
                    <View style={styles.optionTexts}>
                      <Text style={[styles.optionLabel, styles.optionLabelStacked, selected && styles.optionLabelSelected]}>
                        {t.onboarding.modes[option.value].label}
                      </Text>
                      <Text style={styles.optionHint}>{t.onboarding.modes[option.value].hint}</Text>
                    </View>
                  </Pressable>
                );
              })}
            </View>
            <View style={styles.prefRow}>
              <View style={styles.optionTexts}>
                <Text style={styles.prefLabel}>{t.about.animationsLabel}</Text>
                <Text style={styles.optionHint}>{t.about.animationsHint}</Text>
              </View>
              <Switch
                value={state.animationsEnabled}
                onValueChange={setAnimationsEnabled}
                trackColor={{ true: '#C4956A', false: '#DDD' }}
                thumbColor="#fff"
              />
            </View>
          </View>
        );
      case 'role':
        return (
          <View style={styles.questionPage}>
            <Text style={styles.title}>{t.onboarding.roleTitle}</Text>
            <Text style={styles.subtitle}>
              {t.onboarding.roleSubtitle}
            </Text>
            {renderOptions(ROLE_OPTIONS, t.onboarding.roles, state.profile.roles, toggleRole)}
            <Text style={styles.optionsHint}>{t.onboarding.roleHint}</Text>
          </View>
        );
      case 'territory':
        return (
          <View style={styles.questionPage}>
            <Text style={styles.title}>{t.onboarding.territoryTitle}</Text>
            {renderOptions(
              TERRITORY_OPTIONS,
              t.onboarding.territory,
              state.profile.territoryLink ? [state.profile.territoryLink] : [],
              (value) => selectSingle('territoryLink', value)
            )}
          </View>
        );
      case 'source':
        return (
          <View style={styles.questionPage}>
            <Text style={styles.title}>{t.onboarding.sourceTitle}</Text>
            {renderOptions(
              SOURCE_OPTIONS,
              t.onboarding.sources,
              state.profile.source ? [state.profile.source] : [],
              (value) => selectSingle('source', value)
            )}
            {state.profile.source === 'other' && (
              <TextInput
                style={styles.otherInput}
                value={sourceOther}
                onChangeText={setSourceOther}
                placeholder={t.onboarding.sourceOtherPlaceholder}
                placeholderTextColor="#A39E98"
                maxLength={200}
                autoFocus
              />
            )}
          </View>
        );
      case 'howCards':
        return (
          <View style={styles.narrativePage}>
            <CardCarousel size={carouselSize} animated={state.animationsEnabled} />
            <Text style={styles.title}>{t.onboarding.cardsTitle}</Text>
            <Rich text={t.onboarding.cardsBody} style={styles.slideBody} strongStyle={styles.strongOnLight} />
          </View>
        );
      case 'howVote':
        return (
          <View style={styles.narrativePage}>
            <AnimatedRatingScale />
            <View style={styles.scaleLabels}>
              <Text style={styles.scaleLabel}>{t.scale['-2']}</Text>
              <Text style={styles.scaleLabel}>{t.scale['2']}</Text>
            </View>
            <Text style={styles.title}>{t.onboarding.voteTitle}</Text>
            <Rich text={t.onboarding.voteBody} style={styles.slideBody} strongStyle={styles.strongOnLight} />
          </View>
        );
      case 'howCompare':
        return (
          <View style={styles.narrativePage}>
            <View style={styles.compareRow}>
              <View style={styles.compareChip}>
                <Text style={styles.compareEmoji}>🙋</Text>
                <Text style={styles.compareLabel}>{t.onboarding.compareYou}</Text>
              </View>
              <Text style={styles.compareArrow}>⇄</Text>
              <View style={styles.compareChip}>
                <Text style={styles.compareEmoji}>🔬</Text>
                <Text style={styles.compareLabel}>{t.onboarding.compareStudy}</Text>
              </View>
            </View>
            <Text style={styles.title}>{t.onboarding.compareTitle}</Text>
            <Rich text={t.onboarding.compareBody1} style={styles.slideBody} strongStyle={styles.strongOnLight} />
            <Rich
              text={t.onboarding.compareBody2}
              style={[styles.slideBody, styles.slideBodyLast]}
              strongStyle={styles.strongOnLight}
            />
          </View>
        );
    }
  };

  const stepAnswered = (() => {
    switch (step) {
      case 'role':
        return state.profile.roles.length > 0;
      case 'territory':
        return state.profile.territoryLink !== null;
      case 'source':
        return state.profile.source !== null;
      default:
        return true;
    }
  })();

  const isHook = step === 'hook';
  const isExplanation = step === 'howCards' || step === 'howVote';
  const buttonLabel = isLastStep
    ? t.common.start
    : isHook
      ? t.common.discover
      : isExplanation
        ? t.common.next
        : t.common.validate;

  const renderFooter = (onPhoto: boolean) => (
    <View style={styles.footer}>
      <View style={styles.dotsRow}>
        {STEPS.map((key, i) => (
          <View key={key} style={[styles.dot, onPhoto && styles.dotOnPhoto, i === stepIndex && styles.dotActive]} />
        ))}
      </View>

      <Pressable
        style={({ pressed }) => [
          styles.nextButton,
          !stepAnswered && styles.nextButtonDisabled,
          pressed && stepAnswered && styles.nextButtonPressed,
        ]}
        onPress={goNext}
        disabled={!stepAnswered}
      >
        <Text style={styles.nextButtonText}>{buttonLabel}</Text>
      </Pressable>
    </View>
  );

  // Title screen (version A, chosen by the client on 4 Oct 2026): the name, what it
  // is (a game), then the research question behind it.
  const renderHook = () => (
    <View style={[styles.container, styles.splashContainer, wide && styles.splashContainerWide]}>
      <DriftingPhoto animated={state.animationsEnabled} source={entryPhoto} />
      <LinearGradient
        colors={['rgba(20,14,8,0.45)', 'rgba(20,14,8,0.4)', 'rgba(20,14,8,0.88)']}
        locations={[0, 0.5, 1]}
        style={StyleSheet.absoluteFill}
      />
      <View style={[styles.languageCorner, { top: insets.top + 12 }]}>
        <LanguageSwitcher onPhoto />
      </View>
      <View style={[styles.splashContent, wide && styles.splashContentWide, { paddingTop: insets.top }]}>
        <Text style={styles.splashWordmark}>Terrcatt</Text>
        <Rich text={t.onboarding.tagline} style={styles.splashPhrase} />
      </View>
      <Rich text={t.onboarding.question} style={styles.splashQuestion} />
      <View style={{ paddingBottom: wide ? 0 : insets.bottom + 20 }}>{renderFooter(true)}</View>
    </View>
  );

  if (step === 'hook') return renderHook();

  return (
    <View style={[styles.container, { paddingTop: insets.top, paddingBottom: insets.bottom + 20 }]}>
      <View style={styles.header}>
        {stepIndex > 0 ? (
          <Pressable onPress={goBack} hitSlop={10}>
            <Text style={styles.backText}>{t.common.back}</Text>
          </Pressable>
        ) : (
          <View />
        )}
      </View>

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        <View style={[styles.stepContainer, { maxWidth: MAX_LAYOUT_WIDTH }]}>{renderStep()}</View>
      </ScrollView>

      {renderFooter(false)}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#FDFCFA',
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'flex-start',
    paddingHorizontal: 20,
    paddingVertical: 12,
    minHeight: 44,
  },
  backText: {
    fontSize: 15,
    fontWeight: '600',
    color: '#C4956A',
  },
  scrollContent: {
    flexGrow: 1,
    alignItems: 'center',
  },
  stepContainer: {
    flex: 1,
    width: '100%',
    paddingHorizontal: 28,
  },
  narrativePage: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  questionPage: {
    flex: 1,
    alignItems: 'center',
    paddingTop: 8,
  },
  // Language choice on the welcome screens, so a visitor can switch before reading.
  languageCorner: {
    position: 'absolute',
    left: 16,
    zIndex: 10,
  },
  splashContainer: {
    backgroundColor: '#2A2118',
    overflow: 'hidden',
  },
  splashContainerWide: {
    justifyContent: 'center',
  },
  splashContentWide: {
    flexGrow: 0,
    flexShrink: 0,
    flexBasis: 'auto',
    marginBottom: 36,
  },
  splashContent: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 32,
  },
  splashWordmark: {
    fontSize: 60,
    lineHeight: 68,
    fontWeight: '800',
    letterSpacing: -1,
    color: '#FFFFFF',
    marginBottom: 14,
    textShadowColor: 'rgba(0,0,0,0.45)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 8,
  },
  splashPhrase: {
    fontSize: 19,
    lineHeight: 27,
    fontWeight: '500',
    color: 'rgba(255,255,255,0.92)',
    textAlign: 'center',
    maxWidth: 340,
    textShadowColor: 'rgba(0,0,0,0.45)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 8,
  },
  splashQuestion: {
    alignSelf: 'center',
    maxWidth: 420,
    paddingHorizontal: 32,
    marginBottom: 4,
    fontSize: 15,
    lineHeight: 22,
    color: '#F1D3B0',
    textAlign: 'center',
  },
  image: {
    width: '100%',
    height: '100%',
  },
  ratingScaleRow: {
    flexDirection: 'row',
    gap: 10,
    alignSelf: 'center',
    marginBottom: 28,
    paddingVertical: 8,
  },
  carousel: {
    alignItems: 'center',
    marginBottom: 28,
  },
  strongOnLight: {
    color: '#2B2620',
  },
  slideBody: {
    fontSize: 16,
    lineHeight: 24,
    color: '#555',
    textAlign: 'center',
  },
  slideBodyLast: {
    marginTop: 12,
  },
  scaleLabels: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    width: 280,
    marginTop: -20,
    marginBottom: 24,
  },
  scaleLabel: {
    fontSize: 12,
    color: '#888',
  },
  compareRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: 32,
  },
  compareChip: {
    alignItems: 'center',
    gap: 6,
    width: 104,
    paddingVertical: 14,
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: '#E8D9C8',
    backgroundColor: '#FFFFFF',
  },
  compareEmoji: {
    fontSize: 32,
  },
  compareLabel: {
    fontSize: 13,
    fontWeight: '600',
    color: '#8A6240',
  },
  compareArrow: {
    fontSize: 24,
    color: '#C4956A',
  },
  ratingDot: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ratingDotText: {
    color: '#fff',
    fontSize: 14,
    lineHeight: 14,
    fontWeight: '700',
    textAlign: 'center',
    includeFontPadding: false,
  },
  title: {
    fontSize: 28,
    lineHeight: 34,
    fontWeight: '700',
    color: '#333',
    textAlign: 'center',
    marginBottom: 14,
  },
  subtitle: {
    fontSize: 15,
    lineHeight: 22,
    color: '#777',
    textAlign: 'center',
    marginBottom: 10,
  },
  optionsList: {
    width: '100%',
    gap: 10,
    marginTop: 12,
  },
  otherInput: {
    width: '100%',
    marginTop: 10,
    backgroundColor: '#FFFFFF',
    borderWidth: 1.5,
    borderColor: '#C4956A',
    borderRadius: 14,
    paddingHorizontal: 16,
    paddingVertical: 12,
    fontSize: 15,
    color: '#333',
  },
  optionsHint: {
    fontSize: 13,
    color: '#999',
    textAlign: 'center',
    marginTop: 12,
    fontStyle: 'italic',
  },
  optionCard: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 56,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: '#DEDDDA',
    backgroundColor: '#FFFFFF',
    gap: 12,
  },
  optionCardSelected: {
    borderColor: '#C4956A',
    backgroundColor: '#FAF3EC',
  },
  optionCardPressed: {
    opacity: 0.85,
  },
  optionEmoji: {
    fontSize: 22,
  },
  optionLabel: {
    flex: 1,
    fontSize: 15,
    lineHeight: 21,
    color: '#444',
    fontWeight: '500',
  },
  optionTexts: {
    flex: 1,
  },
  optionLabelStacked: {
    flex: 0,
    fontWeight: '600',
  },
  optionHint: {
    fontSize: 13,
    lineHeight: 18,
    color: '#888',
    marginTop: 2,
  },
  prefRow: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
    marginTop: 18,
    paddingHorizontal: 4,
  },
  prefLabel: {
    fontSize: 15,
    fontWeight: '600',
    color: '#444',
  },
  optionLabelSelected: {
    color: '#8A6240',
    fontWeight: '600',
  },
  nextButton: {
    backgroundColor: '#C4956A',
    paddingHorizontal: 48,
    paddingVertical: 14,
    borderRadius: 10,
    minWidth: 220,
    alignItems: 'center',
  },
  nextButtonPressed: {
    opacity: 0.8,
  },
  nextButtonDisabled: {
    backgroundColor: '#E0D5C9',
  },
  nextButtonText: {
    color: '#fff',
    fontSize: 17,
    fontWeight: '600',
  },
  footer: {
    alignItems: 'center',
    paddingHorizontal: 28,
    paddingTop: 16,
    gap: 20,
  },
  dotsRow: {
    flexDirection: 'row',
    gap: 8,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#E0D5C9',
  },
  dotOnPhoto: {
    backgroundColor: 'rgba(255,255,255,0.35)',
  },
  dotActive: {
    backgroundColor: '#C4956A',
    width: 20,
  },
});
