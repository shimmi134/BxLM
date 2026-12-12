/** Native tab bar on iOS (system tab bar, Liquid Glass on iOS 26) and Android. Web uses app-tabs.web.tsx. */
import { NativeTabs } from 'expo-router/native-tabs';

import { Colors } from '@/constants/theme';

export default function AppTabs() {
  return (
    <NativeTabs tintColor={Colors.blue}>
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
