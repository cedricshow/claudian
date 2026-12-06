import { createSwitchToTabCommands } from '@/features/chat/workspace/SwitchToTabCommands';

function setup(tabIds: string[] | null) {
  const switchToTab = vi.fn().mockResolvedValue(undefined);
  const tabManager = tabIds && { getAllTabs: () => tabIds.map(id => ({ id })), switchToTab };
  const view = { getCompactTabManager: () => tabManager };
  const commands = createSwitchToTabCommands({ getView: () => view as never });
  const command = (position: number) => commands.find(c => c.id === `switch-to-tab-${position}`);
  return { command, switchToTab };
}

describe('switch-to-tab commands', () => {
  it('registers five commands without default hotkeys', () => {
    const { command } = setup(['a']);
    for (let position = 1; position <= 5; position++) {
      expect(command(position)).toBeDefined();
      expect(command(position)?.hotkeys).toBeUndefined();
    }
    expect(command(6)).toBeUndefined();
  });

  it('switches to the tab at that left-to-right position', () => {
    const { command, switchToTab } = setup(['a', 'b', 'c']);

    expect(command(2)?.checkCallback?.(false)).toBe(true);
    expect(switchToTab).toHaveBeenCalledWith('b');
  });

  it('is unavailable when the position has no tab or the view has no tab strip', () => {
    expect(setup(['a']).command(2)?.checkCallback?.(true)).toBe(false);
    expect(setup(null).command(1)?.checkCallback?.(true)).toBe(false);
  });
});
