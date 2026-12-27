import { setIcon } from 'obsidian';

import { type ConversationDirectoryEntry, getRenderedConversationDirectory } from '@/features/chat/utils/conversationDirectoryTitle';
import { bindToOwnerDocument } from '@/features/chat/utils/ownerDocument';
import { t } from '@/i18n/i18n';

const CURRENT_PROMPT_TOP_DISTANCE = 48;
const MIN_VISIBLE_BUBBLE_HEIGHT = 8;

interface PinnedPromptPorts {
  readonly getEntries: () => readonly ConversationDirectoryEntry[];
  readonly navigate: (entry: ConversationDirectoryEntry) => void;
}

interface CurrentPrompt {
  readonly entry: ConversationDirectoryEntry;
  readonly index: number;
  readonly total: number;
  readonly onScreen: boolean;
}

export class PinnedPrompt {
  readonly #container: HTMLElement;
  readonly #head: HTMLButtonElement;
  readonly #count: HTMLElement;
  readonly #text: HTMLElement;
  readonly #unbindDocument: () => void;
  #list: HTMLElement | null = null;
  #entries: readonly ConversationDirectoryEntry[] | null = null;
  #rendered: readonly ConversationDirectoryEntry[] = [];

  constructor(
    private readonly parentEl: HTMLElement,
    private readonly messagesEl: HTMLElement,
    private readonly ports: PinnedPromptPorts,
  ) {
    this.#container = parentEl.createDiv({ cls: 'claudian-pinned-prompt' });
    this.#container.remove();
    this.#head = this.#container.createEl('button', { cls: 'claudian-pinned-prompt-head', attr: { type: 'button' } });
    this.#count = this.#head.createSpan({ cls: 'claudian-pinned-prompt-count' });
    this.#text = this.#head.createSpan({ cls: 'claudian-pinned-prompt-text' });
    setIcon(this.#head.createSpan({ cls: 'claudian-pinned-prompt-chevron' }), 'chevron-down');

    this.#head.addEventListener('click', () => this.#activate());
    this.#container.addEventListener('keydown', event => {
      if (event.key !== 'Escape' || event.isComposing || !this.close()) return;
      event.preventDefault();
      event.stopPropagation();
    });
    const closeOutside = (event: MouseEvent) => {
      if (!this.#container.contains(event.target as Node | null)) this.close();
    };
    this.#unbindDocument = bindToOwnerDocument(parentEl, doc => {
      doc.addEventListener('click', closeOutside, { capture: true });
      return () => doc.removeEventListener('click', closeOutside, { capture: true });
    });
  }

  refreshPrompts(): void {
    this.#entries = null;
    if (this.#list) this.#renderList();
    this.update();
  }

  update(): void {
    const current = this.#findCurrent();
    const expandable = !!current && current.total > 1;
    if (!expandable) this.#removeList();
    if (!current || (!expandable && current.onScreen)) {
      this.#container.remove();
      return;
    }
    if (!this.#container.isConnected) this.parentEl.append(this.#container);

    const compact = current.onScreen && !this.#list;
    const position = `${current.index + 1}/${current.total}`;
    this.#container.classList.toggle('claudian-pinned-prompt-compact', compact);
    this.#container.classList.toggle('claudian-pinned-prompt-expandable', expandable);
    setTextIfChanged(this.#count, position);
    setTextIfChanged(this.#text, current.entry.title);
    if (compact) this.#head.setAttribute('aria-label', `${t('chat.navigation.directory')} ${position}`);
    else this.#head.removeAttribute('aria-label');
    if (expandable) this.#head.setAttribute('aria-expanded', String(this.#list !== null));
    else this.#head.removeAttribute('aria-expanded');
    this.#markCurrent(current.index);
  }

  close(): boolean {
    if (!this.#list) return false;
    const hadFocus = this.#list.contains(this.#list.ownerDocument.activeElement);
    this.#removeList();
    if (hadFocus) this.#head.focus();
    this.update();
    return true;
  }

  destroy(): void {
    this.#unbindDocument();
    this.#container.remove();
  }

  #findCurrent(): CurrentPrompt | null {
    if (!this.#entries) {
      this.#entries = this.ports.getEntries();
      this.#rendered = getRenderedConversationDirectory(this.messagesEl);
    }
    const { clientHeight, scrollHeight, scrollTop } = this.messagesEl;
    if (this.#rendered.length === 0 || scrollHeight <= clientHeight) return null;

    const unrenderedCount = this.#entries.length - this.#rendered.length;
    for (let index = this.#rendered.length - 1; index >= 0; index -= 1) {
      const entry = this.#rendered[index];
      const element = entry.reveal();
      if (!element || (index > 0 && element.offsetTop > scrollTop + CURRENT_PROMPT_TOP_DISTANCE)) continue;
      return {
        entry,
        index: unrenderedCount + index,
        total: this.#entries.length,
        onScreen: element.offsetTop + element.offsetHeight > scrollTop + MIN_VISIBLE_BUBBLE_HEIGHT,
      };
    }
    return null;
  }

  #activate(): void {
    if (this.close()) return;
    const current = this.#findCurrent();
    if (!current) return;
    if (current.total === 1) {
      this.#navigate(current.entry);
      return;
    }
    this.#renderList();
    this.update();
    this.#list?.querySelector('[aria-current]')?.scrollIntoView?.({ block: 'nearest' });
  }

  #renderList(): void {
    this.#removeList();
    this.#list = this.#container.createDiv({ cls: 'claudian-pinned-prompt-list' });
    this.ports.getEntries().forEach((entry, index) => {
      const item = this.#list!.createEl('button', { cls: 'claudian-pinned-prompt-item', attr: { type: 'button' } });
      item.createSpan({ cls: 'claudian-pinned-prompt-number', text: `${index + 1}` });
      item.createSpan({ cls: 'claudian-pinned-prompt-title', text: entry.title });
      item.addEventListener('click', () => this.#navigate(entry));
    });
  }

  #removeList(): void {
    this.#list?.remove();
    this.#list = null;
  }

  #markCurrent(current: number): void {
    if (!this.#list) return;
    Array.from(this.#list.children).forEach((item, index) => {
      if (index === current) item.setAttribute('aria-current', 'true');
      else item.removeAttribute('aria-current');
    });
  }

  #navigate(entry: ConversationDirectoryEntry): void {
    this.#removeList();
    this.ports.navigate(entry);
    this.messagesEl.focus({ preventScroll: true });
    this.update();
  }
}

function setTextIfChanged(element: HTMLElement, text: string): void {
  if (element.textContent !== text) element.textContent = text;
}
