import { Component, computed, inject, signal, effect, ElementRef, viewChild } from '@angular/core';
import { bootstrapApplication } from '@angular/platform-browser';
import { provideHttpClient } from '@angular/common/http';
import { Router, provideRouter, RouterOutlet, RouterLink, RouterLinkActive } from '@angular/router';
import { Api, reason } from './api';
import { Creator } from './creator';
import { Alerts } from './alerts';
import { Icon } from './ui';

@Component({
  selector: 'dock-root',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, Alerts, Icon, Creator],
  templateUrl: './shell.html',
})
class Root {
  readonly showVueLink =
    location.port === '4200' && ['127.0.0.1', 'localhost'].includes(location.hostname);
  private router = inject(Router);
  auth = inject(Api);
  path = computed(() => this.router.lastSuccessfulNavigation()?.finalUrl?.toString() ?? '/report');
  menu = signal(false);
  dark = signal(false);
  real = signal(sessionStorage.getItem('dock-source') !== 'demo');
  page = computed(() => this.path().split('?')[0].split('#')[0]);
  switchSource(real: boolean) {
    sessionStorage.setItem('dock-source', real ? 'real' : 'demo');
    this.real.set(real);
    this.menu.set(false);
    void this.router.navigateByUrl('/report');
  }
  links = computed(() =>
    this.real()
      ? [
          ['/report', '指标报告'],
          ['/explore', '作品分析'],
          ['/pipeline', '数据管理'],
          ['/rules', '指标口径'],
        ]
      : this.demoLinks,
  );
  demoLinks = [
    ['/report', '指标报告'],
    ['/explore', '指标分析'],
    ['/pipeline', '链路实验室'],
    ['/rules', '口径治理'],
  ];
  creator = viewChild(Creator);
  modal = viewChild.required<ElementRef<HTMLDialogElement>>('login');
  username = signal('analyst');
  password = signal('');
  error = signal('');
  busy = signal(false);
  constructor() {
    let dark = matchMedia('(prefers-color-scheme: dark)').matches;
    try {
      dark = (localStorage.getItem('dock-theme') ?? (dark ? 'dark' : 'light')) === 'dark';
    } catch {}
    this.theme(dark);
    void this.auth.me();
    effect(() => {
      if (this.real()) {
        const label = this.links().find(([url]) => url === this.page())?.[1];
        if (label) document.title = label + ' · 抖音 · Dock Data';
      }
    });
    const page = computed(() => this.path().split('?')[0]);
    effect(() => {
      page();
      this.menu.set(false);
      window.scrollTo(0, 0);
    });
    effect(() => {
      const dialog = this.modal().nativeElement;
      if (this.auth.loginOpen()) {
        this.demo('analyst');
        this.error.set('');
        this.menu.set(false);
        dialog.showModal();
        dialog.querySelector('input')?.focus();
      } else dialog.close();
    });
  }
  theme(value: boolean) {
    this.dark.set(value);
    const name = value ? 'dark' : 'light';
    document.documentElement.dataset.theme = name;
    try {
      localStorage.setItem('dock-theme', name);
    } catch {}
  }
  demo(name: string) {
    this.username.set(name);
    this.password.set(name + '123');
    this.error.set('');
  }
  async submit() {
    if (this.busy()) return;
    this.busy.set(true);
    this.error.set('');
    try {
      await this.auth.login(this.username().trim(), this.password());
      this.password.set('');
    } catch (e) {
      this.error.set(reason(e));
    } finally {
      this.busy.set(false);
    }
  }
  async logout() {
    try {
      await this.auth.logout();
    } catch (e) {
      window.alert(reason(e));
    }
  }
}
bootstrapApplication(Root, {
  providers: [
    provideHttpClient(),
    provideRouter([
      {
        path: 'report',
        title: '交互式指标报告 · Dock Data',
        loadComponent: () => import('./report').then((m) => m.Report),
      },
      {
        path: 'explore',
        title: '指标分析 · Dock Data',
        loadComponent: () => import('./explore').then((m) => m.ExploreComponent),
      },
      {
        path: 'pipeline',
        title: '数据链路实验室 · Dock Data',
        loadComponent: () => import('./pipeline').then((m) => m.Pipeline),
      },
      {
        path: 'rules',
        title: '口径治理 · Dock Data',
        loadComponent: () => import('./rules').then((m) => m.Rules),
      },
      { path: '**', redirectTo: 'report' },
    ]),
  ],
}).catch(console.error);
