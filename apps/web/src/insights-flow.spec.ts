import { describe, expect, it, vi } from 'vitest';
import { mount } from '@vue/test-utils';
import { router } from './router';
import ExplorePage from './pages/ExplorePage.vue';
import { api } from './api';
import type { SeriesResponse } from '@dock/contracts';

describe('linked video analysis', () => {
  it('limits comparisons, selects a date and restores the interval', async () => {
    vi.stubEnv('VITE_API_MODE', 'mock');
    await router.push('/explore?dimension=video');
    const page = mount(ExplorePage, { global: { plugins: [router] } });
    try {
      const boxes = () => page.findAll('td input[type=checkbox]');
      await vi.waitFor(() => expect(boxes().length).toBeGreaterThan(4));
      for (let i = 0; i < 4; i++) await boxes()[i].setValue(true);
      await vi.waitFor(() => expect(page.findAll('.legend-item')).toHaveLength(4));
      expect(boxes()[4].attributes('disabled')).toBeDefined();
      await page.get('.score-grid button').trigger('click');
      expect(page.get('.score-grid button').attributes('aria-pressed')).toBe('true');
      await page.get('svg').trigger('focus');
      await page.get('svg').trigger('keydown', { key: 'Enter' });
      await vi.waitFor(() => expect(router.currentRoute.value.query.day).toBeTruthy());
      await vi.waitFor(() => expect(page.findAll('.score-grid button')).toHaveLength(4));
      await page
        .findAll('.compare-tools button')
        .find((b) => b.text() === '清除联动')!
        .trigger('click');
      await vi.waitFor(() => expect(router.currentRoute.value.query.day).toBeUndefined());
      expect(page.find('.score-grid').exists()).toBe(false);
    } finally {
      page.unmount();
      vi.unstubAllEnvs();
    }
  });

  it('ignores a late failed request and blocks stale exports', async () => {
    vi.stubEnv('VITE_API_MODE', 'mock');
    await router.push('/explore');
    let rejectOld!: (e: Error) => void;
    const old = new Promise<SeriesResponse>((_, reject) => {
      rejectOld = reject;
    });
    const spy = vi.spyOn(api, 'series').mockReturnValueOnce(old);
    const page = mount(ExplorePage, { global: { plugins: [router] } });
    try {
      expect(page.get('.header-actions button').attributes('disabled')).toBeDefined();
      await page.get('select').setValue('watch_complete_rate');
      await vi.waitFor(() => expect(page.get('.chart-panel h2').text()).toContain('完播率'));
      rejectOld(new Error('stale'));
      await old.catch(() => {});
      expect(page.find('.error-block').exists()).toBe(false);
      expect(page.get('.header-actions button').attributes('disabled')).toBeUndefined();
    } finally {
      page.unmount();
      spy.mockRestore();
      vi.unstubAllEnvs();
    }
  });
});
