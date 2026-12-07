import { Component, computed, effect, inject, input, signal } from '@angular/core';
import { DatePipe, DecimalPipe } from '@angular/common';
import { Router, RouterLink } from '@angular/router';
import { WorkItemService } from '../../services/work-item';
import { StepTracker } from '../../shared/step-tracker';
import { STATE_LABEL, STATE_TONE } from '../../shared/ui';

type GpsState = 'idle' | 'locating' | 'ok' | 'denied' | 'unavailable';

const MAX_ACCURACY_M = 50;

@Component({
  selector: 'app-evidence-capture',
  imports: [RouterLink, StepTracker, DatePipe, DecimalPipe],
  templateUrl: './evidence-capture.html',
  styleUrl: './evidence-capture.scss',
})
export class EvidenceCapture {
  private svc = inject(WorkItemService);
  private router = inject(Router);
  protected label = STATE_LABEL;
  protected tone = STATE_TONE;
  protected maxAcc = MAX_ACCURACY_M;

  /** Route param :id (via withComponentInputBinding) */
  id = input.required<string>();

  item = computed(() => this.svc.items().find(w => w.id === this.id()));
  canCapture = computed(() => {
    const s = this.item()?.state;
    return s === 'InProgress' || s === 'ReworkRequired';
  });
  latest = computed(() => this.item()?.evidence.at(-1));
  returnedRemarks = computed(() => {
    const l = this.latest();
    return this.item()?.state === 'ReworkRequired' && l?.decision?.outcome === 'Returned' ? l.decision.remarks : null;
  });
  nextVersion = computed(() => (this.item()?.evidence.length ?? 0) + 1);

  photo = signal<string | null>(null);
  photoTime = signal<string | null>(null);
  photoError = signal<string | null>(null);

  gpsState = signal<GpsState>('idle');
  lat = signal<number | null>(null);
  lng = signal<number | null>(null);
  accuracy = signal<number | null>(null);
  demoLocation = signal(false);

  notes = signal('');
  submitting = signal(false);
  submitError = signal<string | null>(null);

  gpsOk = computed(() => this.gpsState() === 'ok' && (this.accuracy() ?? 999) <= MAX_ACCURACY_M);
  ready = computed(() => !!this.photo() && this.gpsOk() && !this.submitting());

  constructor() {
    // Reset the form whenever the work item or its version changes
    effect(() => {
      this.id();
      this.nextVersion();
      this.photo.set(null);
      this.photoTime.set(null);
      this.notes.set('');
      this.submitError.set(null);
    });
    effect(() => {
      if (this.canCapture() && this.gpsState() === 'idle') this.locate();
    });
  }

  onFile(ev: Event): void {
    const input = ev.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      this.photoError.set('Please choose a photo.');
      return;
    }
    this.photoError.set(null);
    // Device capture time: file timestamp from the phone camera
    this.photoTime.set(new Date(file.lastModified || Date.now()).toISOString());
    this.compress(file).then(url => this.photo.set(url));
  }

  /** Downscale to max 1280px so uploads stay small on mobile data. */
  private compress(file: File): Promise<string> {
    return new Promise(resolve => {
      const img = new Image();
      const url = URL.createObjectURL(file);
      img.onload = () => {
        const scale = Math.min(1, 1280 / Math.max(img.width, img.height));
        const c = document.createElement('canvas');
        c.width = Math.round(img.width * scale);
        c.height = Math.round(img.height * scale);
        c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
        URL.revokeObjectURL(url);
        resolve(c.toDataURL('image/jpeg', 0.82));
      };
      img.onerror = () => {
        URL.revokeObjectURL(url);
        const r = new FileReader();
        r.onload = () => resolve(r.result as string);
        r.readAsDataURL(file);
      };
      img.src = url;
    });
  }

  locate(): void {
    this.demoLocation.set(false);
    if (!('geolocation' in navigator)) {
      this.gpsState.set('unavailable');
      return;
    }
    this.gpsState.set('locating');
    navigator.geolocation.getCurrentPosition(
      pos => {
        this.lat.set(pos.coords.latitude);
        this.lng.set(pos.coords.longitude);
        this.accuracy.set(Math.round(pos.coords.accuracy));
        this.gpsState.set('ok');
      },
      err => this.gpsState.set(err.code === err.PERMISSION_DENIED ? 'denied' : 'unavailable'),
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 },
    );
  }

  /** Laptop demo fallback (no GPS hardware). Clearly labelled in the UI and audit. */
  useDemoLocation(): void {
    this.lat.set(18.9388);
    this.lng.set(72.8354);
    this.accuracy.set(6);
    this.demoLocation.set(true);
    this.gpsState.set('ok');
  }

  submit(): void {
    const item = this.item();
    if (!item || !this.ready()) return;
    this.submitting.set(true);
    this.submitError.set(null);
    this.svc
      .submitEvidence(item.id, {
        photoDataUrl: this.photo()!,
        lat: this.lat(),
        lng: this.lng(),
        accuracyM: this.accuracy(),
        capturedAt: this.photoTime() ?? new Date().toISOString(),
        notes: this.notes().trim() + (this.demoLocation() ? ' [demo location]' : ''),
      })
      .subscribe({
        next: () => {
          this.submitting.set(false);
          this.router.navigateByUrl('/tasks');
        },
        error: err => {
          this.submitting.set(false);
          this.submitError.set(err?.status === 0 ? 'Upload failed: no network. Your photo is kept; try again.' : err?.error?.message ?? 'Upload failed. Try again.');
        },
      });
  }
}
