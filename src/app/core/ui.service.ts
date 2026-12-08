import { Injectable, signal } from '@angular/core';

export interface FormField {
  name: string;
  label: string;
  type?: 'text' | 'number' | 'select';
  value?: string;
  options?: [string, string][];
  required?: boolean;
  attrs?: Record<string, string>;
}

export interface DialogConfig {
  title: string;
  intro?: string;
  fields: FormField[];
  saveLabel: string;
  submit: (values: Record<string, string>) => Promise<void> | void;
}

@Injectable({ providedIn: 'root' })
export class UiService {
  readonly notice = signal('');
  readonly dialog = signal<DialogConfig | null>(null);
  private timer?: ReturnType<typeof setTimeout>;

  say(message: string): void {
    this.notice.set(message);
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.notice.set(''), 6500);
  }

  /** Shows the message of a failed command. */
  fail(err: unknown): void {
    this.say(err instanceof Error ? err.message : 'The action could not be completed.');
  }

  open(config: DialogConfig): void {
    this.dialog.set(config);
  }

  close(): void {
    this.dialog.set(null);
  }
}
