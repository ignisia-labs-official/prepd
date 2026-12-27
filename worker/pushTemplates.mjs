// Push message copy. Stage 1 ships English; other languages can be added here later.
const clean = (v, max = 100000) => {
  const n = Number(v);
  return Number.isFinite(n) ? Math.min(max, Math.max(0, Math.trunc(n))) : 0;
};

export function buildReminder(kind, { n = 0, upcoming3 = 0 } = {}) {
  if (kind === 'use_first') {
    const count = clean(n);
    return {
      title: count === 1 ? '1 thing to use first' : `${count} things to use first`,
      body: 'See what you can cook now.',
      url: './#cooknow',
      tag: 'prepd-reminder'
    };
  }
  const planned = clean(upcoming3, 999);
  const body = planned === 0
    ? 'No meals planned for the next 3 days. Pick a few and Prepd builds your grocery list.'
    : `${planned} meal${planned === 1 ? '' : 's'} planned for the next 3 days. Pick a few more and Prepd builds your grocery list.`;
  return {
    title: 'Plan your week',
    body,
    url: './#plan',
    tag: 'prepd-reminder'
  };
}

export function buildTestReminder() {
  return {
    title: 'Prepd test reminder',
    body: 'Reminders are on. You can turn them off in Settings.',
    url: './#settings',
    tag: 'prepd-test'
  };
}
