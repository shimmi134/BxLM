/** Web version of the tab bar: an iOS-style translucent bar fixed at the bottom of the page. */
import { TabList, TabSlot, TabTrigger, Tabs, type TabListProps, type TabTriggerSlotProps } from 'expo-router/ui';
import type { ComponentProps } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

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

function TabBar({ children, style, ...props }: TabListProps) {
  return (
    <View {...props} style={[styles.barWrap, style]}>
      <View style={styles.bar}>{children}</View>
    </View>
  );
}

type TabButtonProps = Omit<TabTriggerSlotProps, 'ref' | 'children'> &
  Pick<ComponentProps<typeof Pressable>, 'ref'> & { icon: Icon; label: string };

function TabButton({ icon, label, isFocused, ...props }: TabButtonProps) {
  const color = isFocused ? Colors.blue : '#999999';
  return (
    <Pressable
      {...props}
      accessibilityRole="tab"
      accessibilityState={{ selected: isFocused }}
      style={({ pressed }) => [styles.tab, pressed && { opacity: 0.6 }]}>
      <SFIcon icon={icon} size={24} color={color} />
      <Text style={[styles.tabLabel, { color }]} numberOfLines={1}>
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
    backgroundColor: 'rgba(249, 249, 249, 0.86)',
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: 'rgba(0, 0, 0, 0.18)',
    // Web-only style: frosted glass like the iOS tab bar.
    backdropFilter: 'saturate(180%) blur(20px)',
  },
  bar: {
    width: '100%',
    maxWidth: MaxContentWidth,
    flexDirection: 'row',
    paddingTop: 7,
    paddingBottom: 22,
  },
  tab: { flex: 1, alignItems: 'center', gap: 2, cursor: 'pointer' },
  tabLabel: { fontFamily: Fonts.sans, fontSize: 10, fontWeight: '500', letterSpacing: 0.1 },
});
