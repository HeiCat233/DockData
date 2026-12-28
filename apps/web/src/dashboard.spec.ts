import { describe, expect, it, vi } from 'vitest';
import { mount, flushPromises } from '@vue/test-utils';
import App from './App.vue';
import { router } from './router';
import LineChart from './components/LineChart.vue';

describe('Dock Data dashboard', () => {
  it('retains filters, switches theme and opens video details from the ranking', async () => {
    vi.stubEnv('VITE_API_MODE', 'mock');
    await router.push('/report');
    const wrapper = mount(App, { global: { plugins: [router] }, attachTo: document.body });
    try {
      await vi.waitFor(() => expect(wrapper.findAll('.kpi-card')).toHaveLength(4), { timeout: 4000 });
      expect(wrapper.findAll('nav a')).toHaveLength(4);
      expect(wrapper.findAll('.totals button')).toHaveLength(3);
      const theme = document.documentElement.dataset.theme;
      await wrapper.get('.tools button').trigger('click');
      expect(document.documentElement.dataset.theme).not.toBe(theme);
      await wrapper.get('.ranges button').trigger('click');
      await vi.waitFor(() => expect(router.currentRoute.value.query.range).toBe('7d'));
      await vi.waitFor(() =>
        expect(wrapper.findAll('.spark polyline')[0].attributes('points').split(' ')).toHaveLength(7),
      );
      await wrapper.get('.rank').trigger('click');
      await vi.waitFor(() => expect(wrapper.find('.drawer-panel').exists()).toBe(true), {
        timeout: 3000,
      });
      expect(router.currentRoute.value.query.dimension).toBe('video');
      expect(router.currentRoute.value.query.range).toBe('7d');
      await wrapper.get('.drawer-panel').trigger('keydown', { key: 'Escape' });
      expect(wrapper.find('.drawer-panel').exists()).toBe(false);
    } finally {
      wrapper.unmount();
      vi.unstubAllEnvs();
    }
  });
  it('shows zero as a percentage and preserves missing values', async () => {
    const wrapper = mount(LineChart, {
      props: {
        labels: ['a', 'b', 'c'],
        series: [{ name: '完播率', values: [0, null, 0.45] }],
        percent: true,
      },
    });
    await flushPromises();
    expect(wrapper.get('tbody').text()).toContain('0.0%');
    expect(wrapper.get('tbody').text()).toContain('—');
    await wrapper.get('svg').trigger('focus');
    expect(wrapper.get('.tip').text()).toContain('0.0%');
    await wrapper.get('svg').trigger('keydown', { key: 'ArrowRight' });
    expect(wrapper.get('.tip').text()).toContain('—');
    wrapper.unmount();
  });
});

it('logs in, replays a failed trace, checks reconciliation and previews a rule', async () => {
  vi.stubEnv('VITE_API_MODE', 'mock');
  await router.push('/pipeline');
  const wrapper = mount(App, { global: { plugins: [router] }, attachTo: document.body });
  try {
    await wrapper.get('.tools .secondary-button').trigger('click');
    const form = document.querySelector('form.form-stack')!;
    form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    await vi.waitFor(() => expect(wrapper.find('.user-chip').exists()).toBe(true));
    await wrapper.findAll('.scenario-card')[3].trigger('click');
    await vi.waitFor(() => expect(wrapper.find('.detail-actions .primary-button').exists()).toBe(true));
    await wrapper.get('.detail-actions .primary-button').trigger('click');
    await vi.waitFor(() => expect(wrapper.text()).toContain('第 2 次尝试'));
    await wrapper.findAll('.header-actions button')[1].trigger('click');
    await vi.waitFor(() => expect(wrapper.find('.quality-banner').exists()).toBe(true));
    await router.push('/rules');
    await vi.waitFor(() => expect(wrapper.find('.rule-form').exists()).toBe(true));
    await wrapper.get('.rule-form input').setValue('80');
    await wrapper.get('.detail-actions button').trigger('click');
    await vi.waitFor(() => expect(wrapper.get('.impact-compare').text()).toContain('80%'));
    await wrapper.get('.rule-form input').setValue('85');
    expect(wrapper.find('.impact-compare').exists()).toBe(false);
    await wrapper.get('.tools .text-link').trigger('click');
    await vi.waitFor(() => expect(wrapper.find('.user-chip').exists()).toBe(false));
  } finally {
    wrapper.unmount();
    vi.unstubAllEnvs();
  }
});
