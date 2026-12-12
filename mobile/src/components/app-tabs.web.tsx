/**
 * Web version of the tab bar: a floating rounded rectangle at the bottom of the page (like the iOS 26 tab bar). The tab of
 * the screen you are on sits on a slightly darker rounded rectangle, with its icon and name in blue; when the screen
 * changes, that rectangle slides to the new tab.
 */
import { usePathname } from 'expo-router';
import { TabList, TabSlot, TabTrigger, Tabs, type TabListProps, type TabTriggerSlotProps } from 'expo-router/ui';
import { useEffect, useState, type ComponentProps } from 'react';
import { Animated, Pressable, StyleSheet, Text, View, type LayoutChangeEvent } from 'react-native';

import { SFIcon } from '@/components/ui';
import { Colors, Fonts, MaxContentWidth } from '@/constants/theme';
import type { Icon } from '@/data/factors';

const TABS: { name: string; href: '/' | '/dema' | '/desencadenants' | '/cost'; label: string; icon: Icon }[] = [
  { name: 'index', href: '/', label: 'Avui', icon: { ios: 'square.and.pencil', android: 'edit_note', web: 'edit_note' } },
  {
    name: 'dema',
    href: '/dema',
    label: 'Demà',
    icon: { ios: 'cloud.sun.fill', android: 'partly_cloudy_day', web: 'partly_cloudy_day' },
  },
  {
    name: 'desencadenants',
    href: '/desencadenants',
    label: 'Desencadenants',
    icon: { ios: 'chart.bar.xaxis', android: 'bar_chart', web: 'bar_chart' },
  },
  { name: 'cost', href: '/cost', label: 'Cost', icon: { ios: 'eurosign.circle.fill', android: 'euro', web: 'euro' } },
];

export default function AppTabs() {
  return (
    <Tabs style={styles.root}>
      <TabSlot style={styles.slot} />
      {/* The triggers must be direct children of the TabList's child so expo-router can register the routes. */}
      <TabList asChild>
        <TabBar>
          {TABS.map((tab) => (
            <TabTrigger key={tab.name} name={tab.name} href={tab.href} asChild>
              <TabButton icon={tab.icon} label={tab.label} />
            </TabTrigger>
          ))}
        </TabBar>
      </TabList>
    </Tabs>
  );
}

const BAR_PADDING = 5;
const TAB_GAP = 4;

function activeIndex(pathname: string): number {
  const i = TABS.findIndex((t) => (t.href === '/' ? pathname === '/' : pathname.startsWith(t.href)));
  return Math.max(0, i);
}

function TabBar({ children, style, ...props }: TabListProps) {
  const index = activeIndex(usePathname());
  const [barWidth, setBarWidth] = useState(0);
  // Position of the highlight, in tabs (0 = first tab). Starts on the current tab, then springs to each new one.
  const [position] = useState(() => new Animated.Value(index));

  useEffect(() => {
    Animated.spring(position, { toValue: index, useNativeDriver: false, speed: 16, bounciness: 2 }).start();
  }, [index, position]);

  const tabWidth = barWidth > 0 ? (barWidth - 2 * BAR_PADDING - (TABS.length - 1) * TAB_GAP) / TABS.length : 0;
  const onLayout = (e: LayoutChangeEvent) => setBarWidth(e.nativeEvent.layout.width);

  return (
    <View {...props} style={[styles.barWrap, style]}>
      <View style={styles.bar} onLayout={onLayout}>
        {tabWidth > 0 ? (
          <Animated.View
            pointerEvents="none"
            style={[
              styles.highlight,
              {
                width: tabWidth,
                transform: [
                  {
                    translateX: position.interpolate({
                      inputRange: [0, TABS.length - 1],
                      outputRange: [0, (TABS.length - 1) * (tabWidth + TAB_GAP)],
                    }),
                  },
                ],
              },
            ]}
          />
        ) : null}
        {children}
      </View>
    </View>
  );
}

type TabButtonProps = Omit<TabTriggerSlotProps, 'ref' | 'children'> &
  Pick<ComponentProps<typeof Pressable>, 'ref'> & { icon: Icon; label: string };

function TabButton({ icon, label, isFocused, ...props }: TabButtonProps) {
  const color = isFocused ? Colors.blue : '#8E8E93';
  return (
    <Pressable
      {...props}
      accessibilityRole="tab"
      accessibilityState={{ selected: isFocused }}
      style={({ pressed }) => [styles.tab, pressed && { opacity: 0.6 }]}>
      <SFIcon icon={icon} size={22} color={color} />
      <Text style={[styles.tabLabel, { color }, isFocused && { fontWeight: '600' }]} numberOfLines={1}>
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: Colors.background },
  slot: { flex: 1 },
  barWrap: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingBottom: 18,
  },
  bar: {
    width: '100%',
    maxWidth: MaxContentWidth - 32,
    flexDirection: 'row',
    padding: BAR_PADDING,
    gap: TAB_GAP,
    borderRadius: 30,
    backgroundColor: 'rgba(255, 255, 255, 0.82)',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(0, 0, 0, 0.12)',
    shadowColor: '#000',
    shadowOpacity: 0.12,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 6 },
    // Web-only style: frosted glass.
    backdropFilter: 'saturate(180%) blur(20px)',
  },
  tab: { flex: 1, alignItems: 'center', gap: 2, paddingVertical: 6, borderRadius: 25, cursor: 'pointer' },
  highlight: {
    position: 'absolute',
    top: BAR_PADDING,
    bottom: BAR_PADDING,
    left: BAR_PADDING,
    borderRadius: 25,
    backgroundColor: 'rgba(120, 120, 128, 0.16)',
  },
  tabLabel: { fontFamily: Fonts.sans, fontSize: 10, fontWeight: '500', letterSpacing: 0.1 },
});
