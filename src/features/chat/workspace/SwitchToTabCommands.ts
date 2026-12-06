import type { Command } from 'obsidian';

import type { ChatViewHost } from '@/features/chat/ChatFeatureHost';

const SWITCH_TO_TAB_COUNT = 5;

/** `Switch to tab 1..5` by left-to-right position; users bind hotkeys in Settings > Hotkeys. */
export function createSwitchToTabCommands(views: { getView(): ChatViewHost | null }): Command[] {
  return Array.from({ length: SWITCH_TO_TAB_COUNT }, (_, index) => ({
    id: `switch-to-tab-${index + 1}`,
    name: `Switch to tab ${index + 1}`,
    checkCallback: (checking: boolean) => {
      const tabManager = views.getView()?.getCompactTabManager() ?? null;
      const tab = tabManager?.getAllTabs()[index];
      if (!tabManager || !tab) return false;
      if (!checking) void tabManager.switchToTab(tab.id);
      return true;
    },
  }));
}
