/**
 * Native tab bar. On iOS 26 the system draws it as a floating rounded (Liquid Glass) bar that highlights the selected tab;
 * on Android the selected tab gets a grey indicator. Icon and name of the selected tab are blue. Web: app-tabs.web.tsx.
 */
import { NativeTabs } from 'expo-router/native-tabs';

import { Colors } from '@/constants/theme';

export default function AppTabs() {
  return (
    <NativeTabs tintColor={Colors.blue} indicatorColor="rgba(120, 120, 128, 0.16)">
      <NativeTabs.Trigger name="index" contentStyle={{ backgroundColor: Colors.background }}>
        <NativeTabs.Trigger.Label>Avui</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon
          sf={{ default: 'square.and.pencil', selected: 'square.and.pencil' }}
          md="edit_note"
        />
      </NativeTabs.Trigger>

      <NativeTabs.Trigger name="dema" contentStyle={{ backgroundColor: Colors.background }}>
        <NativeTabs.Trigger.Label>Demà</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf={{ default: 'cloud.sun', selected: 'cloud.sun.fill' }} md="partly_cloudy_day" />
      </NativeTabs.Trigger>

      <NativeTabs.Trigger name="desencadenants" contentStyle={{ backgroundColor: Colors.background }}>
        <NativeTabs.Trigger.Label>Desencadenants</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon
          sf={{ default: 'chart.bar.xaxis', selected: 'chart.bar.xaxis' }}
          md="bar_chart"
        />
      </NativeTabs.Trigger>

      <NativeTabs.Trigger name="cost" contentStyle={{ backgroundColor: Colors.background }}>
        <NativeTabs.Trigger.Label>Cost</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf={{ default: 'eurosign.circle', selected: 'eurosign.circle.fill' }} md="euro" />
      </NativeTabs.Trigger>
    </NativeTabs>
  );
}
