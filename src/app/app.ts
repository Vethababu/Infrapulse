import { Component, inject, signal } from '@angular/core';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { filter } from 'rxjs';
import { WorkItemService } from './services/work-item';
import { HeroDemo } from './services/hero-demo';

const TITLES: Record<string, string> = {
  overview: 'Overview',
  tasks: 'My tasks',
  evidence: 'Capture evidence',
  review: 'Review queue',
  history: 'Evidence history',
};

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, RouterLink, RouterLinkActive],
  templateUrl: './app.html',
  styleUrl: './app.scss',
})
export class App {
  protected svc = inject(WorkItemService);
  protected demo = inject(HeroDemo);
  private router = inject(Router);

  protected title = signal('Overview');
  protected menuOpen = signal(false);
  protected dark = signal(false);

  constructor() {
    try {
      this.dark.set(localStorage.getItem('ip-theme') === 'dark');
    } catch {}
    this.applyTheme();
    this.router.events.pipe(filter(e => e instanceof NavigationEnd)).subscribe(() => {
      const seg = this.router.url.split('/')[1]?.split('?')[0] || 'overview';
      this.title.set(TITLES[seg] ?? 'InfraPulse');
      this.menuOpen.set(false);
    });
  }

  toggleTheme(): void {
    this.dark.update(d => !d);
    try {
      localStorage.setItem('ip-theme', this.dark() ? 'dark' : 'light');
    } catch {}
    this.applyTheme();
  }

  private applyTheme(): void {
    document.documentElement.dataset['theme'] = this.dark() ? 'dark' : 'light';
  }

  resetDemo(): void {
    this.demo.stop();
    this.svc.reset();
    this.router.navigateByUrl('/tasks');
  }
}
