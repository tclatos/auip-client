export const PROMPT_HISTORY_KEY = 'auip-prompt-history';
const MAX_ENTRIES = 100;

export class PromptHistory {
  entries: string[] = [];
  private cursor: number | null = null;
  private draft = '';
  private recalled = '';

  load(storage: Pick<Storage, 'getItem'>) {
    const raw = storage.getItem(PROMPT_HISTORY_KEY);
    if (raw === null) return;
    const entries: unknown = JSON.parse(raw);
    if (!Array.isArray(entries) || !entries.every((entry) => typeof entry === 'string')) {
      throw new Error('Invalid saved prompt history.');
    }
    this.entries = entries.filter((entry) => entry.trim()).slice(-MAX_ENTRIES);
    this.reset();
  }

  remember(text: string, storage: Pick<Storage, 'setItem'>) {
    this.reset();
    if (!text.trim()) return;
    if (this.entries.at(-1) !== text) {
      this.entries = [...this.entries, text].slice(-MAX_ENTRIES);
    }
    storage.setItem(PROMPT_HISTORY_KEY, JSON.stringify(this.entries));
  }

  reset() {
    this.cursor = null;
    this.draft = '';
    this.recalled = '';
  }

  navigate(direction: 'up' | 'down', text: string): string | null {
    if (this.cursor !== null && text !== this.recalled) this.reset();
    if (!this.entries.length || (direction === 'down' && this.cursor === null)) return null;
    if (this.cursor === null) {
      this.draft = text;
      this.cursor = this.entries.length;
    }
    this.cursor = direction === 'up' ? Math.max(0, this.cursor - 1) : this.cursor + 1;
    if (this.cursor >= this.entries.length) {
      const draft = this.draft;
      this.reset();
      return draft;
    }
    this.recalled = this.entries[this.cursor]!;
    return this.recalled;
  }
}
