/** Shared Apple-style building blocks: screen with large title, grouped cards, rows, buttons, badges. */
import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { SymbolView, type SymbolViewProps } from 'expo-symbols';
import {
  cloneElement,
  createContext,
  isValidElement,
  useContext,
  useId,
  useState,
  type ReactElement,
  type ReactNode,
} from 'react';
import {
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
  type StyleProp,
  type TextStyle,
  type ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';

import type { Icon } from '@/data/factors';
import { BottomTabInset, Colors, Ink, MaxContentWidth, Radius, Spacing, Tints, Type, inkOf, withAlpha, weight } from '@/constants/theme';

/* ------------------------------ Screen ------------------------------ */

/** Lets a control inside a Screen stop the page from scrolling while it is being dragged (e.g. the check-in sliders). */
const ScrollLockContext = createContext<(locked: boolean) => void>(() => {});
export const useScrollLock = () => useContext(ScrollLockContext);

export function Screen({
  eyebrow,
  title,
  subtitle,
  accessory,
  leading,
  trailing = <SettingsButton />,
  children,
}: {
  /** Small uppercase line above the title, e.g. the date. */
  eyebrow?: string;
  title: string;
  subtitle?: string;
  /** Element shown at the right of the title (e.g. a badge). */
  accessory?: ReactNode;
  /** Button at the top left, above the title (e.g. `BackButton`). */
  leading?: ReactNode;
  /**
   * Button at the top right, level with the title; it scrolls away with the page. The settings gear unless something
   * else (or null) is given.
   */
  trailing?: ReactNode;
  children: ReactNode;
}) {
  const insets = useSafeAreaInsets();
  const [scrollLocked, setScrollLocked] = useState(false);
  // Screens with a back button start higher: the same gap above the button as between the button and the title.
  const contentTop = insets.top + (leading ? BACK_GAP : Spacing.xxl + Spacing.md);
  return (
    <View style={styles.screen}>
      <ScrollView
        scrollEnabled={!scrollLocked}
        showsVerticalScrollIndicator={false}
        style={styles.screen}
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={[
          styles.screenContent,
          { paddingTop: contentTop, paddingBottom: insets.bottom + BottomTabInset + Spacing.xxl },
        ]}>
        <HealthBackdrop height={insets.top + BACKDROP_HEIGHT} />
        <View style={styles.inner}>
          <View style={styles.header}>
            {leading ? <View style={styles.topBar}>{leading}</View> : null}
            {eyebrow ? <Text style={styles.eyebrow}>{eyebrow.toUpperCase()}</Text> : null}
            <View style={[styles.titleRow, trailing ? styles.titleRowWithButton : null]}>
              <Text style={[Type.largeTitle, styles.title]} accessibilityRole="header">
                {title}
              </Text>
              {accessory}
              {trailing ? <View style={styles.trailing}>{trailing}</View> : null}
            </View>
            {subtitle ? <Text style={[Type.subheadline, styles.subtitle]}>{subtitle}</Text> : null}
          </View>
          <ScrollLockContext.Provider value={setScrollLocked}>{children}</ScrollLockContext.Provider>
        </View>
      </ScrollView>
    </View>
  );
}

/** Gear at the top right of each tab, in a floating bubble like the tab bar: opens Configuració. */
export function SettingsButton() {
  return (
    <Pressable
      onPress={() => router.push('/configuracio')}
      hitSlop={10}
      accessibilityRole="button"
      accessibilityLabel="Configuració"
      style={({ pressed }) => [styles.bubble, styles.bubbleRound, pressed && { opacity: 0.6 }]}>
      <SFIcon icon={{ ios: 'gearshape', android: 'settings', web: 'settings' }} size={22} color={Colors.label} />
    </Pressable>
  );
}

/** "‹ Enrere" at the top left of a screen opened on top of the tabs, in the same bubble (the phone's back button does the same). */
export function BackButton() {
  return (
    <Pressable
      onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))}
      hitSlop={10}
      accessibilityRole="button"
      style={({ pressed }) => [styles.bubble, styles.bubblePill, pressed && { opacity: 0.6 }]}>
      <SFIcon icon={{ ios: 'chevron.backward', android: 'arrow_back', web: 'arrow_back' }} size={18} color={Colors.label} />
      <Text style={[Type.body, { color: Colors.label }]}>Enrere</Text>
    </Pressable>
  );
}

/** Height of the coloured wash under the status bar and the large title (plus the safe area). */
const BACKDROP_HEIGHT = 270;

/**
 * The wash at the top of every screen, as in Apple Health's Summary, in green to blue: fading into the grey
 * background before the first card. It scrolls with the content.
 */
function HealthBackdrop({ height }: { height: number }) {
  // Every tab keeps its screen mounted: gradient ids must be unique, or on web all screens but one draw nothing.
  const id = useId().replace(/[^a-zA-Z0-9]/g, '');
  const hue = `health-hue-${id}`;
  const fade = `health-fade-${id}`;
  return (
    <View pointerEvents="none" style={[styles.backdrop, { height }]}>
      <Svg width="100%" height="100%">
        <Defs>
          <LinearGradient id={hue} x1="0" y1="1" x2="1" y2="0">
            <Stop offset="0" stopColor={Colors.green} />
            <Stop offset="0.5" stopColor={Colors.teal} />
            <Stop offset="1" stopColor={Colors.blue} />
          </LinearGradient>
          <LinearGradient id={fade} x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={Colors.background} stopOpacity={0} />
            <Stop offset="0.5" stopColor={Colors.background} stopOpacity={0} />
            <Stop offset="1" stopColor={Colors.background} stopOpacity={1} />
          </LinearGradient>
        </Defs>
        <Rect width="100%" height="100%" fill={`url(#${hue})`} />
        <Rect width="100%" height="100%" fill={`url(#${fade})`} />
      </Svg>
    </View>
  );
}

/* --------------------------- Cards & sections --------------------------- */

export function Section({
  title,
  footer,
  info,
  children,
  style,
}: {
  title?: string;
  footer?: ReactNode;
  /** Explanation behind an ⓘ button at the top right of the card (the section needs a title and a single Card). */
  info?: string;
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  // The title goes inside the card (top of the highlighted box). Only if the section holds something else than a single
  // Card does it stay above, as a plain header.
  const card = title && isValidElement(children) && children.type === Card ? (children as ReactElement<CardProps>) : null;
  return (
    <View style={[styles.section, style]}>
      {title && !card ? <Text style={styles.sectionTitle}>{title.toUpperCase()}</Text> : null}
      {card ? cloneElement(card, { title, info }) : children}
      {footer ? (
        typeof footer === 'string' ? (
          <Text style={styles.sectionFooter}>{footer}</Text>
        ) : (
          <View style={styles.sectionFooterView}>{footer}</View>
        )
      ) : null}
    </View>
  );
}

type CardProps = {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  /** Shown inside the card, at the top. */
  title?: string;
  /** Explanation behind an ⓘ button at the right of the title. */
  info?: string;
};

export function Card({ children, style, title, info }: CardProps) {
  if (!title) return <View style={[styles.card, style]}>{children}</View>;
  // With a title, the card's own style (padding, gap…) applies to the content under it.
  return (
    <View style={styles.card}>
      <View style={styles.cardTitleRow}>
        <Text style={styles.cardTitle}>{title.toUpperCase()}</Text>
        {info ? <InfoButton title={title} text={info} /> : null}
      </View>
      <View style={style}>{children}</View>
    </View>
  );
}

/** Round ⓘ button: opens a small pop-up with the explanation of a card. */
export function InfoButton({ title, text }: { title: string; text: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Pressable
        onPress={() => setOpen(true)}
        hitSlop={10}
        accessibilityRole="button"
        accessibilityLabel={`Més informació: ${title}`}
        style={({ pressed }) => [styles.infoButton, pressed && { opacity: 0.5 }]}>
        <SFIcon icon={{ ios: 'info.circle', android: 'info', web: 'info' }} size={20} color={Colors.secondaryLabel} />
      </Pressable>
      <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
        <Pressable style={styles.infoBackdrop} onPress={() => setOpen(false)} accessibilityLabel="Tanca">
          {/* Taps on the box itself don't close it. */}
          <Pressable style={styles.infoBox} onPress={() => {}} accessible={false}>
            <Text style={Type.headline}>{title}</Text>
            <Text style={[Type.subheadline, { color: Colors.label }]}>{text}</Text>
            <Button title="D'acord" variant="tinted" onPress={() => setOpen(false)} style={styles.infoClose} />
          </Pressable>
        </Pressable>
      </Modal>
    </>
  );
}

export function Separator({ inset = Spacing.lg }: { inset?: number }) {
  return <View style={[styles.separator, { marginLeft: inset }]} />;
}

/* ------------------------------- Icons ------------------------------- */

export function SFIcon({
  icon,
  size = 17,
  color = Colors.label,
  weight,
}: {
  icon: Icon;
  size?: number;
  color?: string;
  weight?: SymbolViewProps['weight'];
}) {
  return (
    <SymbolView
      name={icon as SymbolViewProps['name']}
      size={size}
      tintColor={color}
      weight={Platform.OS === 'ios' ? weight : undefined}
      resizeMode="scaleAspectFit"
      style={{ width: size, height: size }}
    />
  );
}

/** Settings-style rounded square with a white glyph. */
export function IconTile({ icon, color, size = 29 }: { icon: Icon; color: string; size?: number }) {
  return (
    <View style={[styles.iconTile, { backgroundColor: withAlpha(color, 0.55), width: size, height: size, borderRadius: size * 0.24 }]}>
      <SFIcon icon={icon} size={size * 0.6} color={inkOf(color)} weight="semibold" />
    </View>
  );
}

/* ------------------------------- Rows ------------------------------- */

export function Row({
  icon,
  iconColor,
  title,
  subtitle,
  value,
  right,
  onPress,
  chevron,
  destructive,
}: {
  icon?: Icon;
  iconColor?: string;
  title: string;
  subtitle?: string;
  value?: string;
  right?: ReactNode;
  onPress?: () => void;
  chevron?: boolean;
  destructive?: boolean;
}) {
  const content = (pressed: boolean) => (
    <View style={[styles.row, pressed && styles.rowPressed]}>
      {icon ? <IconTile icon={icon} color={iconColor ?? Colors.blue} /> : null}
      <View style={styles.rowText}>
        <Text style={[Type.body, destructive && { color: Ink.red }]} numberOfLines={2}>
          {title}
        </Text>
        {subtitle ? (
          <Text style={[Type.footnote, { color: Colors.secondaryLabel }]} numberOfLines={3}>
            {subtitle}
          </Text>
        ) : null}
      </View>
      {value ? <Text style={[Type.body, { color: Colors.secondaryLabel }]}>{value}</Text> : null}
      {right}
      {chevron ? (
        <SFIcon
          icon={{ ios: 'chevron.right', android: 'chevron_right', web: 'chevron_right' }}
          size={13}
          color={Colors.tertiaryLabel}
          weight="semibold"
        />
      ) : null}
    </View>
  );
  if (!onPress) return content(false);
  return (
    <Pressable onPress={onPress} accessibilityRole="button">
      {({ pressed }) => content(pressed)}
    </Pressable>
  );
}

/** On/off switch with the same look everywhere (green when on, white thumb on Android and web). */
export function Toggle({
  value,
  onChange,
  disabled,
  label,
}: {
  value: boolean;
  onChange?: (v: boolean) => void;
  disabled?: boolean;
  label?: string;
}) {
  return (
    <Switch
      value={value}
      disabled={disabled}
      onValueChange={onChange}
      accessibilityLabel={label}
      trackColor={{ true: Colors.green, false: '#E9E9EA' }}
      thumbColor={Platform.OS === 'android' ? '#FFFFFF' : undefined}
      {...(Platform.OS === 'web' ? { activeThumbColor: '#FFFFFF' } : {})}
    />
  );
}

/* ------------------------------ Buttons ------------------------------ */

export function Button({
  title,
  onPress,
  icon,
  variant = 'filled',
  disabled,
  style,
}: {
  title: string;
  onPress: () => void;
  icon?: Icon;
  variant?: 'filled' | 'tinted' | 'plain' | 'destructive';
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const palette = {
    filled: { bg: Colors.blue, fg: Ink.blue },
    tinted: { bg: Tints.blue, fg: Ink.blue },
    plain: { bg: 'transparent', fg: Ink.blue },
    destructive: { bg: Tints.red, fg: Ink.red },
  }[variant];
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={() => {
        if (Platform.OS !== 'web') Haptics.selectionAsync().catch(() => {});
        onPress();
      }}
      style={({ pressed }) => [
        styles.button,
        { backgroundColor: disabled && variant === 'filled' ? Colors.fillStrong : palette.bg },
        variant === 'plain' && styles.buttonPlain,
        pressed && !disabled && { opacity: 0.7 },
        style,
      ]}>
      {icon ? <SFIcon icon={icon} size={17} color={disabled ? Colors.secondaryLabel : palette.fg} weight="semibold" /> : null}
      <Text
        style={[
          Type.headline,
          { color: disabled ? Colors.secondaryLabel : palette.fg },
          variant === 'plain' && { ...weight('400') },
        ]}>
        {title}
      </Text>
    </Pressable>
  );
}

/* ------------------------------- Badges ------------------------------- */

export function Badge({ label, color = Colors.orange, tint }: { label: string; color?: string; tint?: string }) {
  return (
    <View style={[styles.badge, { backgroundColor: tint ?? withAlpha(color, 0.35) }]}>
      <Text style={[Type.caption1, { color: inkOf(color), ...weight('600') }]}>{label}</Text>
    </View>
  );
}

/** Marks screens that show the simulated demo patient. */
export function ExampleDataBadge() {
  return <Badge label="Dades d'exemple" color={Colors.teal} />;
}

/* ----------------------------- Text helpers ----------------------------- */

export function Label({ children, style }: { children: ReactNode; style?: StyleProp<TextStyle> }) {
  return <Text style={[Type.footnote, { color: Colors.secondaryLabel }, style]}>{children}</Text>;
}

/* ------------------------------- Bars ------------------------------- */

/** Thin rounded progress bar. `value` and `max` in the same unit. */
export function Bar({
  value,
  max,
  color,
  height = 6,
  track = Colors.fill,
}: {
  value: number;
  max: number;
  color: string;
  height?: number;
  track?: string;
}) {
  const pct = max > 0 ? Math.max(0, Math.min(1, value / max)) : 0;
  return (
    <View style={{ height, borderRadius: height / 2, backgroundColor: track, overflow: 'hidden' }}>
      <View style={{ width: `${pct * 100}%`, height, borderRadius: height / 2, backgroundColor: color }} />
    </View>
  );
}

/** Space above the back button (from the top of the screen) and between it and the title. */
const BACK_GAP = Spacing.lg;

/** Height of the floating buttons (gear, back): the same as the tab bar's bubble. */
const BUBBLE_SIZE = 44;

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: Colors.background },
  screenContent: { paddingHorizontal: Spacing.lg, alignItems: 'center' },
  backdrop: { position: 'absolute', top: 0, left: 0, right: 0 },
  // Every box on a screen is a direct child here, so they are all the same distance apart.
  inner: { width: '100%', maxWidth: MaxContentWidth, gap: Spacing.lg },
  header: { marginBottom: Spacing.sm, paddingHorizontal: Spacing.xs },
  topBar: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', minHeight: 44, marginBottom: BACK_GAP },
  // Same look as the floating tab bar (app-tabs.tsx): white, translucent with a blur on web, hairline border, soft shadow.
  bubble: {
    height: BUBBLE_SIZE,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 22,
    backgroundColor: Platform.OS === 'web' ? 'rgba(255, 255, 255, 0.82)' : 'rgba(255, 255, 255, 0.97)',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(0, 0, 0, 0.12)',
    shadowColor: '#000',
    shadowOpacity: 0.12,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 6,
    cursor: 'pointer',
    ...(Platform.OS === 'web' ? { backdropFilter: 'saturate(180%) blur(20px)' } : null),
  },
  bubbleRound: { width: BUBBLE_SIZE },
  bubblePill: { gap: 4, paddingLeft: 12, paddingRight: 16 },
  eyebrow: { ...Type.footnote, ...weight('600'), color: Colors.secondaryLabel, letterSpacing: 0.2 },
  titleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: Spacing.sm },
  titleRowWithButton: { minHeight: BUBBLE_SIZE },
  // The top-right button, pushed to the right end of the title row.
  trailing: { marginLeft: 'auto' },
  title: { flexShrink: 1 },
  subtitle: { color: Colors.secondaryLabel, marginTop: 2 },
  section: {},
  sectionTitle: {
    ...Type.footnote,
    color: Colors.secondaryLabel,
    marginBottom: 7,
    paddingHorizontal: Spacing.lg,
  },
  sectionFooter: {
    ...Type.footnote,
    color: Colors.secondaryLabel,
    marginTop: 7,
    paddingHorizontal: Spacing.lg,
  },
  sectionFooterView: { marginTop: 7, paddingHorizontal: Spacing.lg },
  card: { backgroundColor: Colors.card, borderRadius: Radius.card, overflow: 'hidden' },
  cardTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    paddingLeft: Spacing.lg,
    paddingRight: Spacing.md,
    paddingTop: Spacing.md,
    paddingBottom: 2,
  },
  cardTitle: {
    ...Type.subheadline,
    ...weight('700'),
    color: Colors.label,
    letterSpacing: 0.3,
    flex: 1,
  },
  infoButton: { cursor: 'pointer' },
  infoBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.35)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: Spacing.xl,
  },
  infoBox: {
    width: '100%',
    maxWidth: 360,
    backgroundColor: Colors.card,
    borderRadius: Radius.card,
    padding: Spacing.lg,
    gap: Spacing.sm,
    cursor: 'auto',
  },
  infoClose: { marginTop: Spacing.sm, minHeight: 44 },
  separator: { height: StyleSheet.hairlineWidth, backgroundColor: Colors.separator },
  iconTile: { alignItems: 'center', justifyContent: 'center' },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    paddingHorizontal: Spacing.lg,
    paddingVertical: 11,
    minHeight: 44,
    backgroundColor: Colors.card,
  },
  rowPressed: { backgroundColor: '#E5E5EA' },
  rowText: { flex: 1, gap: 1 },
  button: {
    minHeight: 50,
    borderRadius: Radius.button,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.sm,
    paddingHorizontal: Spacing.xl,
  },
  buttonPlain: { minHeight: 44 },
  badge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999, alignSelf: 'flex-start' },
});
