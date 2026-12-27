// @test-ci {"inputs":["src/style/**"]}
/** @vitest-environment jsdom */

import { readFileSync } from 'node:fs';
import path from 'node:path';

import { axe } from '@test/helpers/accessibility';
import { fireEvent, waitFor, within } from '@testing-library/dom';

import { NavigationSidebar } from '@/features/chat/navigation/NavigationSidebar';
import { type ConversationDirectoryEntry, publishPromptText } from '@/features/chat/utils/conversationDirectoryTitle';

const css = readFileSync(path.resolve('src/style/components/pinned-prompt.css'), 'utf8');
const PROMPT_SPACING = 1_000;
const PROMPT_HEIGHT = 60;
const sidebars: NavigationSidebar[] = [];

afterEach(() => {
  for (const sidebar of sidebars.splice(0)) sidebar.destroy();
  document.head.replaceChildren();
  document.body.replaceChildren();
});

function addPrompt(messagesEl: HTMLElement, title: string): HTMLElement {
  const index = messagesEl.children.length;
  const el = messagesEl.createDiv({ cls: 'claudian-message claudian-message-user', attr: { 'data-toc-title': title } });
  Object.defineProperty(el, 'offsetTop', { value: index * PROMPT_SPACING });
  Object.defineProperty(el, 'offsetHeight', { value: PROMPT_HEIGHT });
  return el;
}

function mount(titles: string[], getEntries?: (messagesEl: HTMLElement) => ConversationDirectoryEntry[]) {
  document.head.createEl('style', { text: css });
  const parentEl = document.body.createDiv();
  const messagesEl = parentEl.createDiv({ attr: { tabindex: '0' } });
  for (const title of titles) addPrompt(messagesEl, title);
  Object.defineProperty(messagesEl, 'scrollHeight', { get: () => messagesEl.children.length * PROMPT_SPACING });
  Object.defineProperty(messagesEl, 'clientHeight', { value: 400 });
  messagesEl.scrollTo = vi.fn() as never;
  const sidebar = new NavigationSidebar(parentEl, messagesEl, getEntries && (() => getEntries(messagesEl)));
  sidebars.push(sidebar);
  const pin = () => parentEl.querySelector<HTMLElement>('.claudian-pinned-prompt');
  const scrollTo = async (top: number, settled: () => void) => {
    messagesEl.scrollTop = top;
    fireEvent.scroll(messagesEl);
    await waitFor(settled);
  };
  return { messagesEl, sidebar, pin, scrollTo };
}

it('shows a lone prompt only after its bubble scrolls away, and returns to it', async () => {
  const { messagesEl, pin, sidebar, scrollTo } = mount(['Why is the sky blue?']);
  expect(pin()).toBeNull();

  await scrollTo(500, () => expect(pin()).not.toBeNull());
  const navigate = vi.fn();
  sidebar.setOnNavigate(navigate);
  const head = within(pin()!).getByRole('button', { name: /Why is the sky blue\?/ });
  expect(head.hasAttribute('aria-expanded')).toBe(false);
  fireEvent.click(head);

  expect(navigate).toHaveBeenCalledExactlyOnceWith('away');
  expect(messagesEl.scrollTo).toHaveBeenCalledExactlyOnceWith({ top: 0, behavior: 'smooth' });
  expect(document.activeElement).toBe(messagesEl);
});

it('names the prompt that owns the reply being read and shrinks while its bubble is on screen', async () => {
  const { pin, scrollTo } = mount(['First', 'Second', 'Third']);

  await scrollTo(1_500, () => expect(within(pin()!).getByRole('button').textContent).toBe('2/3Second'));
  expect(pin()!.classList.contains('claudian-pinned-prompt-compact')).toBe(false);

  await scrollTo(1_960, () => expect(within(pin()!).getByRole('button', { name: 'Conversation directory 3/3' })).toBeTruthy());
  expect(pin()!.classList.contains('claudian-pinned-prompt-compact')).toBe(true);
});

it('lists every prompt, marks the current one, and jumps to the selected one', async () => {
  const { messagesEl, pin, scrollTo } = mount(['First', 'Second', 'Third']);
  await scrollTo(2_500, () => expect(within(pin()!).getByRole('button').textContent).toBe('3/3Third'));

  const head = within(pin()!).getByRole('button');
  fireEvent.click(head);
  expect(head.getAttribute('aria-expanded')).toBe('true');
  expect(within(pin()!).getAllByRole('button').slice(1).map(item => item.textContent)).toEqual(['1First', '2Second', '3Third']);
  expect(within(pin()!).getByRole('button', { current: true }).textContent).toBe('3Third');
  expect(await axe(head.parentElement!)).toHaveNoViolations();

  fireEvent.click(within(pin()!).getByRole('button', { name: /Second/ }));
  expect(messagesEl.scrollTo).toHaveBeenLastCalledWith({ top: 956, behavior: 'smooth' });
  expect(head.getAttribute('aria-expanded')).toBe('false');
  expect(within(pin()!).getAllByRole('button')).toHaveLength(1);
});

it('counts prompts that are not rendered yet and reveals one only when it is selected', async () => {
  const reveal = vi.fn(() => null);
  const { pin, scrollTo } = mount(['Recent'], messagesEl => [
    { title: 'Old', fullText: 'Old', reveal },
    { title: 'Recent', fullText: 'Recent', reveal: () => messagesEl.firstElementChild as HTMLElement },
  ]);
  await scrollTo(500, () => expect(within(pin()!).getByRole('button').textContent).toBe('2/2Recent'));

  fireEvent.click(within(pin()!).getByRole('button'));
  expect(reveal).not.toHaveBeenCalled();
  fireEvent.click(within(pin()!).getByRole('button', { name: /Old/ }));
  expect(reveal).toHaveBeenCalledOnce();
});

it('follows a prompt sent while the list is open', async () => {
  const { messagesEl, pin, scrollTo } = mount(['First', 'Second']);
  await scrollTo(1_500, () => expect(within(pin()!).getByRole('button').textContent).toBe('2/2Second'));
  fireEvent.click(within(pin()!).getByRole('button'));

  addPrompt(messagesEl, 'Third');
  await waitFor(() => expect(within(pin()!).getAllByRole('button').map(item => item.textContent))
    .toEqual(['2/3Second', '1First', '2Second', '3Third']));
  expect(within(pin()!).getByRole('button', { current: true }).textContent).toBe('2Second');
});

it('closes the list on Escape before anything else handles it, and on an outside click', async () => {
  const { sidebar, pin, scrollTo } = mount(['First', 'Second']);
  await scrollTo(1_500, () => expect(within(pin()!).getByRole('button')).toBeTruthy());
  const head = within(pin()!).getByRole('button');

  fireEvent.click(head);
  expect(sidebar.handleEscape()).toBe(true);
  expect(sidebar.handleEscape()).toBe(false);
  expect(within(pin()!).getAllByRole('button')).toHaveLength(1);

  fireEvent.click(head);
  fireEvent.click(document.body);
  expect(within(pin()!).getAllByRole('button')).toHaveLength(1);
});

it('shows the whole prompt in a tooltip only where the title cuts it off', async () => {
  const long = `Compare the plans\n${'and the reasons behind them '.repeat(60)}`;
  const { messagesEl, pin, scrollTo } = mount(['Compare the plans', 'Short']);
  publishPromptText(messagesEl.children[0], long);
  publishPromptText(messagesEl.children[1], 'Short');
  await scrollTo(1_500, () => expect(within(pin()!).getByRole('button').textContent).toBe('2/2Short'));

  const head = within(pin()!).getByRole('button');
  fireEvent.pointerOver(head);
  expect(head.hasAttribute('aria-label')).toBe(false);

  fireEvent.click(head);
  const [, first, second] = within(pin()!).getAllByRole('button');
  fireEvent.pointerOver(first);
  fireEvent.pointerOver(second);
  expect(first.getAttribute('aria-label')).toBe(`${long.slice(0, 800)}…`);
  expect(second.hasAttribute('aria-label')).toBe(false);
});
