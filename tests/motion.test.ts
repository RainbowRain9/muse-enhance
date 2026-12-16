// @vitest-environment happy-dom
/**
 * Enter/leave motion contract (`data-state` + `afterExit`), matching Muse's own Sheet / Dialog:
 * - CSS owns both directions; JS only keeps a leaving surface mounted until its own exit animation ends;
 * - with nothing running (reduced motion, engines without CSS animations, this DOM) nothing ever waits on animation;
 * - a leaving surface is logically closed at once: scroll lock, modal semantics, trigger state and focus do not lag;
 * - reopening mid-exit cancels the exit instead of hiding the sheet the user just asked for.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { afterExit } from '../src/core/dom';
import { DEFAULTS } from '../src/config/defaults';
import settingsCss from '../src/styles/settings.css?inline';
import timelineCss from '../src/features/timeline/style.css?inline';
import { animationName, compareSpec, cssRules, specificity, subjectIds, type CssRule } from './motion-css';
import { TimelineView } from '../src/features/timeline/view';
import { mountSettings, type SettingsHandle } from '../src/ui/settings';

/** A stand-in for the CSS exit animation happy-dom never starts: `end()` marks it finished like `animationend` would. */
function fakeAnimation(ms: number) {
  const anim = { playState: 'running', effect: { getComputedTiming: () => ({ endTime: ms }) } };
  const spy = { anim: anim as unknown as Animation };
  return {
    ...spy,
    end: () => {
      anim.playState = 'finished';
    },
  };
}
const q = <T extends Element = HTMLElement>(selector: string): T => document.querySelector<T>(selector)!;
const setViewport = (width: number, height: number): void => {
  Object.defineProperty(window, 'innerWidth', { configurable: true, value: width });
  Object.defineProperty(window, 'innerHeight', { configurable: true, value: height });
};

let handle: SettingsHandle | null = null;

beforeEach(() => {
  localStorage.clear();
  document.head.innerHTML = '';
  document.body.innerHTML = '';
  document.documentElement.className = '';
  setViewport(390, 844);
});

afterEach(() => {
  handle?.close();
  handle = null;
  vi.restoreAllMocks();
  vi.useRealTimers();
  document.body.innerHTML = '';
  document.head.innerHTML = '';
  document.documentElement.className = '';
  setViewport(1024, 768);
});

describe('afterExit', () => {
  it('never hides a surface that is not marked closed, and hides a closed one at once without a running animation', () => {
    const el = document.createElement('div');
    document.body.appendChild(el);
    const hide = vi.fn(),
      { anim, end } = fakeAnimation(300);
    vi.spyOn(el, 'getAnimations').mockReturnValue([anim]);
    afterExit(el, hide); // Open, even with an animation running: a stale call must not tuck it away.
    expect(hide).not.toHaveBeenCalled();
    end(); // happy-dom starts no CSS animation: getAnimations() reports nothing running.
    el.dataset.state = 'closed';
    afterExit(el, hide);
    expect(hide).toHaveBeenCalledTimes(1);
  });

  it('keeps a leaving surface mounted until its own animation ends and ignores events bubbling up from children', () => {
    const el = document.createElement('div'),
      child = document.createElement('span');
    el.append(child);
    document.body.appendChild(el);
    const { anim, end } = fakeAnimation(300);
    vi.spyOn(el, 'getAnimations').mockReturnValue([anim]);
    el.dataset.state = 'closed';
    const hide = vi.fn();
    afterExit(el, hide);
    child.dispatchEvent(new Event('animationend', { bubbles: true }));
    expect(hide).not.toHaveBeenCalled();
    end();
    el.dispatchEvent(new Event('animationend'));
    expect(hide).toHaveBeenCalledTimes(1);
  });

  it('never hides a surface that was reopened mid-exit, but still hides one whose exit was cancelled', () => {
    const el = document.createElement('div');
    document.body.appendChild(el);
    const { anim } = fakeAnimation(300);
    vi.spyOn(el, 'getAnimations').mockReturnValue([anim]);
    const hide = vi.fn();
    el.dataset.state = 'closed';
    afterExit(el, hide);
    el.dataset.state = 'open';
    el.dispatchEvent(new Event('animationcancel'));
    expect(hide).not.toHaveBeenCalled();
    el.dataset.state = 'closed';
    afterExit(el, hide);
    el.dispatchEvent(new Event('animationcancel'));
    expect(hide).toHaveBeenCalledTimes(1);
  });

  it('falls back to a timer just past the animation so a lost event cannot leave the surface mounted', () => {
    vi.useFakeTimers();
    const el = document.createElement('div');
    document.body.appendChild(el);
    const { anim } = fakeAnimation(300);
    vi.spyOn(el, 'getAnimations').mockReturnValue([anim]);
    el.dataset.state = 'closed';
    const hide = vi.fn();
    afterExit(el, hide);
    vi.advanceTimersByTime(379);
    expect(hide).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(hide).toHaveBeenCalledTimes(1);
  });
});

function openPhoneSettings(): { opener: HTMLElement; settings: HTMLElement; backdrop: HTMLElement } {
  handle = mountSettings('test', { ...DEFAULTS, entryMode: 'floating' });
  const opener = q('#mcb-trigger-fallback'),
    settings = q('#mcb-settings'),
    backdrop = q('#mcb-backdrop');
  opener.focus();
  opener.click();
  expect(settings.hidden).toBe(false);
  return { opener, settings, backdrop };
}

/** Makes both surfaces look like their CSS exit animations are running (300ms sheet, 150ms scrim). */
function animateExit(settings: HTMLElement, backdrop: HTMLElement) {
  const sheet = fakeAnimation(300),
    scrim = fakeAnimation(150);
  vi.spyOn(settings, 'getAnimations').mockReturnValue([sheet.anim]);
  vi.spyOn(backdrop, 'getAnimations').mockReturnValue([scrim.anim]);
  return { sheet, scrim };
}

describe('settings sheet motion', () => {
  it('closes in the same tick when nothing animates and still marks the surface closed', () => {
    const { opener, settings, backdrop } = openPhoneSettings();
    expect(settings.dataset.state).toBe('open');
    handle!.close();
    expect([settings.hidden, backdrop.hidden, settings.dataset.state, backdrop.dataset.state]).toEqual([
      true,
      true,
      'closed',
      'closed',
    ]);
    expect(opener.getAttribute('aria-expanded')).toBe('false');
  });

  it('closes logically at once but stays mounted until the slide-out ends, scrim first', () => {
    const { opener, settings, backdrop } = openPhoneSettings();
    const { sheet, scrim } = animateExit(settings, backdrop);
    handle!.close();
    // Logic never waits on animation: lock, modal semantics, trigger state and focus are already back to rest.
    expect([settings.hidden, settings.dataset.state, backdrop.hidden]).toEqual([false, 'closed', false]);
    expect(document.documentElement.classList.contains('mcb-sheet-lock')).toBe(false);
    expect(settings.hasAttribute('aria-modal')).toBe(false);
    expect(opener.getAttribute('aria-expanded')).toBe('false');
    expect(document.activeElement === opener).toBe(true);
    // The scrim (150ms) is gone before the sheet (300ms).
    scrim.end();
    backdrop.dispatchEvent(new Event('animationend'));
    expect([backdrop.hidden, settings.hidden]).toEqual([true, false]);
    sheet.end();
    settings.dispatchEvent(new Event('animationend'));
    expect(settings.hidden).toBe(true);
    handle!.close();
    expect(settings.hidden).toBe(true);
  });

  it('reopening mid-exit cancels the exit instead of hiding the sheet the user just asked for', () => {
    const { settings, backdrop } = openPhoneSettings();
    const { sheet, scrim } = animateExit(settings, backdrop);
    handle!.close();
    handle!.open('bubbles');
    expect([settings.hidden, settings.dataset.state, backdrop.dataset.state]).toEqual([false, 'open', 'open']);
    expect(settings.hasAttribute('aria-modal')).toBe(true);
    expect(handle!.getActiveTab()).toBe('bubbles');
    // The out-animation is replaced by the in-animation: cancel, then a later end event of the entry must not hide it.
    settings.dispatchEvent(new Event('animationcancel'));
    scrim.end();
    backdrop.dispatchEvent(new Event('animationend'));
    sheet.end();
    settings.dispatchEvent(new Event('animationend'));
    expect([settings.hidden, backdrop.hidden]).toEqual([false, false]);
    expect(document.documentElement.classList.contains('mcb-sheet-lock')).toBe(true);
  });

  it('lets a tap on the trigger during the exit reopen instead of toggling a second time', () => {
    const { opener, settings, backdrop } = openPhoneSettings();
    const { scrim } = animateExit(settings, backdrop);
    handle!.close();
    opener.click();
    expect([settings.hidden, settings.dataset.state, opener.getAttribute('aria-expanded')]).toEqual([
      false,
      'open',
      'true',
    ]);
    scrim.end();
    backdrop.dispatchEvent(new Event('animationend'));
    opener.click();
    expect(settings.dataset.state).toBe('closed');
  });

  it("names Muse's own motion per mode: Sheet on phones, 95% zoom for the window and the Peek drawer", () => {
    // Muse: sheet 500ms in / 300ms out, dialog 150ms, overlay fade 150ms, all ease-in-out.
    expect(settingsCss).toMatch(
      /#mcb-settings:not\(\.mcb-v2-embedded\)\s*\{[^}]*--v2-from: translate\(-50%,-50%\) scale\(\.95\); --v2-in: \.15s; --v2-out: \.15s;[^}]*animation: mcb-v2-in var\(--v2-in\) cubic-bezier\(\.4,0,\.2,1\)/,
    );
    expect(settingsCss).toMatch(
      /#mcb-root\.mcb-v2-peek #mcb-settings:not\(\.mcb-v2-embedded\)\s*\{[^}]*--v2-from: translateY\(-50%\) scale\(\.95\)/,
    );
    expect(settingsCss).toMatch(
      /#mcb-settings\[data-state="closed"\]:not\(\.mcb-v2-embedded\)\s*\{[^}]*pointer-events: none;[^}]*animation: mcb-v2-out var\(--v2-out\) cubic-bezier\(\.4,0,\.2,1\) forwards/,
    );
    expect(settingsCss).toMatch(
      /#mcb-root\.mcb-v2 #mcb-backdrop\[data-state="closed"\]\s*\{[^}]*pointer-events: none;[^}]*animation: mcb-v2-fade-out \.15s ease forwards/,
    );
    expect(settingsCss).toContain(
      '@keyframes mcb-v2-in { from { transform: var(--v2-from); opacity: var(--v2-alpha, 0); } 30% { opacity: 1; } }',
    );
    expect(settingsCss).toContain(
      '@keyframes mcb-v2-out { to { transform: var(--v2-from); opacity: var(--v2-alpha, 0); } }',
    );
    expect(settingsCss).toContain('@keyframes mcb-v2-fade-out { to { opacity: 0; } }');
    // Muse's Dialog fades; its Sheet only slides, so the phone sheet is opaque at both ends of the travel.
    expect(settingsCss).toMatch(
      /#mcb-settings:not\(\.mcb-v2-embedded\)\s*\{[^}]*--v2-from: translateY\(100%\); --v2-in: \.5s; --v2-out: \.3s; --v2-alpha: 1;/,
    );
    expect(settingsCss).not.toContain('mcb-v2-pop');
    // Reduced motion removes every one of them, which also sends afterExit down its instant path.
    const reduce = settingsCss.slice(settingsCss.indexOf('@media (prefers-reduced-motion: reduce)'));
    expect(reduce).toContain('#mcb-settings[data-state="closed"]');
    expect(reduce).toContain('#mcb-backdrop[data-state="closed"]');
    expect(reduce).toContain('#mcb-settings .mcb-v2-panel');
  });

  it('settles each tab in with a short rise using the open-state easing', () => {
    expect(settingsCss).toMatch(
      /#mcb-settings \.mcb-v2-panel:not\(\[hidden\]\)\s*\{ animation: mcb-v2-tab \.15s cubic-bezier\(\.15,1,\.4,1\); \}/,
    );
    expect(settingsCss).toContain('@keyframes mcb-v2-tab { from { opacity: 0; transform: translateY(4px); } }');
  });
});

describe('Timeline sheet motion', () => {
  function openSheet() {
    const view = new TimelineView(vi.fn(), vi.fn());
    document.body.append(view.scrim, view.nav);
    view.nav.hidden = false;
    view.setQuestions([
      { element: document.createElement('article'), text: '一' },
      { element: document.createElement('article'), text: '二' },
    ]);
    view.configure({ ...DEFAULTS, timelinePosition: 'left' });
    view.setDrawer(true);
    q<HTMLButtonElement>('#mcb-timeline-open').click();
    expect(view.nav.dataset.state).toBe('open');
    return view;
  }
  const sheet = () => fakeAnimation(300),
    scrim = () => fakeAnimation(150);

  it('slides out before the handle returns, unlocks at once and restores focus only at the end', () => {
    const view = openSheet(),
      nav = view.nav;
    const n = sheet(),
      s = scrim();
    vi.spyOn(nav, 'getAnimations').mockReturnValue([n.anim]);
    vi.spyOn(view.scrim, 'getAnimations').mockReturnValue([s.anim]);
    view.close();
    // Logically closed: no scroll lock, no expanded state, search cleared.
    expect([
      document.documentElement.classList.contains('mcb-timeline-lock'),
      q<HTMLButtonElement>('#mcb-timeline-open').getAttribute('aria-expanded'),
    ]).toEqual([false, 'false']);
    // Visually still the sheet while it slides out.
    expect([nav.dataset.open, nav.dataset.state, q('#mcb-panel-list').hidden]).toEqual(['true', 'closed', false]);
    expect(document.activeElement === q('#mcb-timeline-open')).toBe(false);
    n.end();
    nav.dispatchEvent(new Event('animationend'));
    expect([nav.dataset.open, q('#mcb-panel-list').hidden]).toEqual([undefined, true]);
    expect(document.activeElement === q('#mcb-timeline-open')).toBe(true);
    s.end();
    view.scrim.dispatchEvent(new Event('animationend'));
    expect(view.scrim.hidden).toBe(true);
    view.dispose();
  });

  it('reopens when tapped during the exit and the cancelled exit never packs the sheet afterwards', () => {
    const view = openSheet(),
      nav = view.nav;
    const n = sheet(),
      s = scrim();
    vi.spyOn(nav, 'getAnimations').mockReturnValue([n.anim]);
    vi.spyOn(view.scrim, 'getAnimations').mockReturnValue([s.anim]);
    view.close();
    q<HTMLButtonElement>('#mcb-timeline-open').click();
    expect([nav.dataset.open, nav.dataset.state, q('#mcb-panel-list').hidden]).toEqual(['true', 'open', false]);
    nav.dispatchEvent(new Event('animationcancel'));
    n.end();
    nav.dispatchEvent(new Event('animationend'));
    s.end();
    view.scrim.dispatchEvent(new Event('animationend'));
    expect([q('#mcb-panel-list').hidden, view.scrim.hidden]).toEqual([false, false]);
    expect(document.documentElement.classList.contains('mcb-timeline-lock')).toBe(true);
    view.dispose();
    expect(document.getElementById('mcb-timeline')).toBeNull();
  });

  it('packs at once without an animation and keeps the handle tappable afterwards', () => {
    const view = openSheet();
    view.close();
    expect([view.nav.dataset.open, view.nav.dataset.state, q('#mcb-panel-list').hidden, view.scrim.hidden]).toEqual([
      undefined,
      undefined,
      true,
      true,
    ]);
    q<HTMLButtonElement>('#mcb-timeline-open').click();
    expect(q('#mcb-panel-list').hidden).toBe(false);
    view.dispose();
  });

  it("carries Muse's Sheet timings under the no-preference query only", () => {
    const motion = timelineCss.slice(timelineCss.indexOf('@media (prefers-reduced-motion: no-preference)'));
    for (const needle of [
      'mcb-tl-sheet-in .5s',
      'mcb-tl-sheet-out .3s',
      'mcb-tl-fade .15s ease;',
      'mcb-tl-fade-out .15s ease forwards',
      '@keyframes mcb-tl-sheet-in { from { transform: translateY(100%); } }',
      '@keyframes mcb-tl-sheet-out { to { transform: translateY(100%); } }',
    ])
      expect(motion).toContain(needle);
    expect(timelineCss.slice(0, timelineCss.indexOf('@media (prefers-reduced-motion: no-preference)'))).not.toContain(
      'mcb-tl-sheet-in',
    );
  });
});

describe('motion cascade contract', () => {
  const sheets = [
    ['settings', settingsCss],
    ['timeline', timelineCss],
  ] as const;
  const leaving = (r: CssRule) => /\[data-(?:state|open)="closed"\]/.test(r.selector);
  const resting = (r: CssRule) => !/\[data-(?:state|open)=/.test(r.selector);

  /** Every leave must restart as its own animation, from a rule that outranks whatever else animates the same element where both apply. */
  function cascadeProblems(css: string): string[] {
    const problems: string[] = [];
    const rules = cssRules(css).filter((r) => animationName(r.body) && !/animation\s*:[^;]*!important/.test(r.body));
    const exits = rules.filter(leaving);
    if (exits.length < 2) problems.push('no leaving surface found');
    for (const exit of exits) {
      for (const other of rules) {
        if (
          other === exit ||
          other.context !== exit.context ||
          !subjectIds(other.selector).some((id) => subjectIds(exit.selector).includes(id))
        )
          continue;
        const pair = `"${exit.selector}" against "${other.selector}"`;
        if (resting(other) && animationName(exit.body) === animationName(other.body))
          problems.push(`${pair}: reuses the resting animation`);
        const a = specificity(exit.selector),
          b = specificity(other.selector);
        if (!(compareSpec(a, b) > 0 || (!compareSpec(a, b) && exit.index > other.index)))
          problems.push(`${pair}: loses the cascade`);
      }
    }
    return problems;
  }

  // Both seen in a real browser: a CSS animation object lives as long as animation-name is unchanged, so `reverse`
  // only re-timed the finished fade-in and nothing ran; and an under-qualified [data-state="closed"] rule lost the
  // cascade to the scoped resting rule, so the scrim never had an exit at all.
  it('starts every leave as its own animation, from a rule that outranks the resting one', () => {
    for (const [sheet, css] of sheets) expect(cascadeProblems(css), sheet).toEqual([]);
  });

  it('rejects the scrim rules that shipped without an exit', () => {
    const shipped = `
      #mcb-root.mcb-v2 #mcb-backdrop { animation: mcb-v2-fade .15s ease; }
      #mcb-backdrop[data-state="closed"] { pointer-events: none; animation: mcb-v2-fade .15s ease reverse forwards; }
      #mcb-settings:not(.mcb-v2-embedded) { animation: mcb-v2-in var(--v2-in) ease; }
      #mcb-settings[data-state="closed"]:not(.mcb-v2-embedded) { animation: mcb-v2-out .3s ease forwards; }`;
    // The sheet pair passes; the scrim pair is reported twice, once for each defect.
    const problems = cascadeProblems(shipped);
    expect(problems).toHaveLength(2);
    for (const p of problems)
      expect(p).toMatch(/^"#mcb-backdrop\[data-state="closed"\]" against "#mcb-root\.mcb-v2 #mcb-backdrop": /);
    expect(problems.map((p) => p.split(': ').pop())).toEqual(['reuses the resting animation', 'loses the cascade']);
  });

  it('reads specificity and the styled subject the way the cascade does', () => {
    // The v0.19.2 scrim regression in miniature: the scoped resting rule beat the state rule.
    expect(specificity('#mcb-root.mcb-v2 #mcb-backdrop')).toEqual([2, 1, 0]);
    expect(specificity('#mcb-backdrop[data-state="closed"]')).toEqual([1, 1, 0]);
    expect(specificity('#mcb-root.mcb-v2 #mcb-backdrop[data-state="closed"]')).toEqual([2, 2, 0]);
    expect(specificity('#mcb-settings[data-state="closed"]:not(.mcb-v2-embedded)')).toEqual([1, 2, 0]);
    expect(specificity('#mcb-timeline[data-drawer="true"][data-small="true"] .mcb-rail::before')).toEqual([1, 3, 0]);
    expect(specificity('#mcb-root.mcb-v2 :is(#mcb-settings:not(.mcb-v2-embedded),#mcb-backdrop,.mcb-trigger)')).toEqual(
      [2, 2, 0],
    );
    expect(specificity(':is(#a, .b:not(.c))')).toEqual([1, 0, 0]);
    expect(specificity(':where(#a, .b) c')).toEqual([0, 0, 1]);
    expect(subjectIds('#mcb-settings .mcb-v2-panel:not([hidden])')).toEqual([]);
    expect(subjectIds('#mcb-root.mcb-v2 #mcb-backdrop')).toEqual(['#mcb-backdrop']);
    expect(subjectIds('#mcb-root.mcb-v2 :is(#mcb-settings:not(.mcb-v2-embedded),#mcb-backdrop,.mcb-trigger)')).toEqual([
      '#mcb-backdrop',
      '#mcb-settings',
    ]);
  });
});
