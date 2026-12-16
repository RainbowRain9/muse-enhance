// Static, generic recreations of Muse's route pages (feed / ideas / goals / library).
// DOM classes and icons follow the real pages captured via opencli; content is synthetic demo data.
(function () {
  const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const svgUri = (svg) => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  const iconUri = (bg, fg, path, size = 40) => svgUri(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}" width="${size}" height="${size}"><rect width="${size}" height="${size}" rx="${Math.round(size * 0.28)}" fill="${bg}"/><g transform="translate(${size * 0.2} ${size * 0.2}) scale(${size / 40 * 0.8})" fill="none" stroke="${fg}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${path}</g></svg>`);
  const imageUri = (c1, c2, accent) => svgUri(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 648 340" width="648" height="340"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${c1}"/><stop offset="1" stop-color="${c2}"/></linearGradient></defs><rect width="648" height="340" fill="url(#g)"/><circle cx="530" cy="80" r="90" fill="${accent}" opacity=".35"/><rect x="56" y="64" width="300" height="20" rx="10" fill="#fff" opacity=".78"/><rect x="56" y="104" width="230" height="14" rx="7" fill="#fff" opacity=".55"/><rect x="56" y="146" width="380" height="120" rx="16" fill="#fff" opacity=".28"/><rect x="86" y="176" width="150" height="16" rx="8" fill="#fff" opacity=".75"/><rect x="86" y="206" width="240" height="12" rx="6" fill="#fff" opacity=".55"/><rect x="86" y="230" width="190" height="12" rx="6" fill="#fff" opacity=".45"/></svg>`);
  const thumbUri = (c1, c2, variant = 0) => svgUri(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 480 300" width="480" height="300"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${c1}"/><stop offset="1" stop-color="${c2}"/></linearGradient></defs><rect width="480" height="300" fill="url(#g)"/><rect x="36" y="32" width="408" height="236" rx="18" fill="#fff" opacity=".82"/><rect x="60" y="58" width="110" height="16" rx="8" fill="${c2}" opacity=".55"/><rect x="60" y="92" width="${variant % 2 ? 250 : 310}" height="12" rx="6" fill="${c2}" opacity=".28"/><rect x="60" y="118" width="${variant % 2 ? 320 : 240}" height="12" rx="6" fill="${c2}" opacity=".22"/><rect x="60" y="160" width="150" height="82" rx="12" fill="${c2}" opacity=".18"/><rect x="226" y="160" width="150" height="82" rx="12" fill="${c2}" opacity=".12"/></svg>`);

  const IC = {
    sideToggle: '<svg viewBox="0 0 24 24" fill="currentColor" width="21" height="21"><path d="M5 6.13C5.48 6.13 5.88 6.52 5.88 7V17C5.88 17.48 5.48 17.88 5 17.88C4.52 17.88 4.13 17.48 4.13 17V7C4.13 6.52 4.52 6.13 5 6.13Z"/><path fill-rule="evenodd" clip-rule="evenodd" d="M16.6 2.13C17.71 2.13 18.59 2.12 19.3 2.18C20.02 2.24 20.64 2.37 21.21 2.66C22.13 3.12 22.88 3.87 23.34 4.79C23.63 5.36 23.76 5.98 23.82 6.7C23.88 7.41 23.88 8.29 23.88 9.4V14.6C23.88 15.71 23.88 16.59 23.82 17.3C23.76 18.02 23.63 18.64 23.34 19.21C22.88 20.13 22.13 20.88 21.21 21.34C20.64 21.63 20.02 21.76 19.3 21.82C18.59 21.88 17.71 21.88 16.6 21.88H7.4C6.29 21.88 5.41 21.88 4.7 21.82C3.98 21.76 3.36 21.63 2.79 21.34C1.87 20.88 1.12 20.13 0.66 19.21C0.37 18.64 0.24 18.02 0.18 17.3C0.12 16.59 0.13 15.71 0.13 14.6V9.4C0.13 8.29 0.12 7.41 0.18 6.7C0.24 5.98 0.37 5.36 0.66 4.79C1.12 3.87 1.87 3.12 2.79 2.66C3.36 2.37 3.98 2.24 4.7 2.18C5.41 2.12 6.29 2.13 7.4 2.13H16.6ZM7.4 3.88C6.27 3.88 5.47 3.88 4.84 3.93C4.23 3.98 3.86 4.07 3.58 4.22C2.99 4.52 2.52 4.99 2.22 5.58C2.07 5.86 1.98 6.23 1.93 6.84C1.88 7.47 1.88 8.27 1.88 9.4V14.6C1.88 15.73 1.88 16.53 1.93 17.16C1.98 17.77 2.07 18.14 2.22 18.42C2.52 19.01 2.99 19.48 3.58 19.78C3.86 19.93 4.23 20.02 4.84 20.07C5.47 20.12 6.27 20.13 7.4 20.13H16.6C17.73 20.13 18.53 20.12 19.16 20.07C19.77 20.02 20.14 19.93 20.42 19.78C21.01 19.48 21.48 19.01 21.78 18.42C21.93 18.14 22.02 17.77 22.07 17.16C22.12 16.53 22.13 15.73 22.13 14.6V9.4C22.13 8.27 22.12 7.47 22.07 6.84C22.02 6.23 21.93 5.86 21.78 5.58C21.48 4.99 21.01 4.52 20.42 4.22C20.14 4.07 19.77 3.98 19.16 3.93C18.53 3.88 17.73 3.88 16.6 3.88H7.4Z"/></svg>',
    filter: '<svg viewBox="0 0 24 24" fill="currentColor" width="21" height="21"><path fill-rule="evenodd" clip-rule="evenodd" d="M8.5 13.13C10.34 13.13 11.88 14.41 12.27 16.13H22C22.48 16.13 22.88 16.52 22.88 17C22.88 17.48 22.48 17.88 22 17.88H12.27C11.88 19.59 10.34 20.88 8.5 20.88C6.66 20.88 5.12 19.59 4.73 17.88H2C1.52 17.88 1.13 17.48 1.13 17C1.13 16.52 1.52 16.13 2 16.13H4.73C5.12 14.41 6.66 13.13 8.5 13.13ZM8.5 14.88C7.33 14.88 6.38 15.83 6.38 17C6.38 18.17 7.33 19.13 8.5 19.13C9.67 19.13 10.63 18.17 10.63 17C10.63 15.83 9.67 14.88 8.5 14.88Z"/><path fill-rule="evenodd" clip-rule="evenodd" d="M15.5 3.13C17.34 3.13 18.88 4.41 19.27 6.13H22C22.48 6.13 22.88 6.52 22.88 7C22.88 7.48 22.48 7.88 22 7.88H19.27C18.88 9.59 17.34 10.88 15.5 10.88C13.66 10.88 12.12 9.59 11.73 7.88H2C1.52 7.88 1.13 7.48 1.13 7C1.13 6.52 1.52 6.13 2 6.13H11.73C12.12 4.41 13.66 3.13 15.5 3.13ZM15.5 4.88C14.33 4.88 13.38 5.83 13.38 7C13.38 8.17 14.33 9.13 15.5 9.13C16.67 9.13 17.63 8.17 17.63 7C17.63 5.83 16.67 4.88 15.5 4.88Z"/></svg>',
    more: '<svg viewBox="0 0 24 24" fill="currentColor" width="15" height="15"><path d="M4 10C5.1 10 6 10.9 6 12C6 13.1 5.1 14 4 14C2.9 14 2 13.1 2 12C2 10.9 2.9 10 4 10Z"/><path d="M12 10C13.1 10 14 10.9 14 12C14 13.1 13.1 14 12 14C10.9 14 10 13.1 10 12C10 10.9 10.9 10 12 10Z"/><path d="M20 10C21.1 10 22 10.9 22 12C22 13.1 21.1 14 20 14C18.9 14 18 13.1 18 12C18 10.9 18.9 10 20 10Z"/></svg>',
    more16: '<svg viewBox="0 0 24 24" fill="currentColor" width="16" height="16"><path d="M4 10C5.1 10 6 10.9 6 12C6 13.1 5.1 14 4 14C2.9 14 2 13.1 2 12C2 10.9 2.9 10 4 10Z"/><path d="M12 10C13.1 10 14 10.9 14 12C14 13.1 13.1 14 12 14C10.9 14 10 13.1 10 12C10 10.9 10.9 10 12 10Z"/><path d="M20 10C21.1 10 22 10.9 22 12C22 13.1 21.1 14 20 14C18.9 14 18 13.1 18 12C18 10.9 18.9 10 20 10Z"/></svg>',
    heart: '<svg viewBox="0 0 24 24" fill="currentColor" width="18" height="18"><path fill-rule="evenodd" clip-rule="evenodd" d="M17 2.13C20.48 2.13 23.38 5.01 23.38 8.48C23.37 13.54 19.28 18.34 13.97 21.81C12.77 22.59 11.23 22.59 10.03 21.81C4.73 18.34 0.63 13.54 0.63 8.48C0.62 5.01 3.52 2.13 7 2.13C8.63 2.13 10.23 2.75 11.47 3.99L12 4.51L12.53 3.99C13.77 2.75 15.37 2.13 17 2.13ZM17 3.88C15.82 3.88 14.67 4.32 13.77 5.22L12.62 6.37C12.28 6.71 11.72 6.71 11.38 6.37L10.23 5.22C9.33 4.32 8.18 3.88 7 3.88C4.48 3.88 2.37 5.99 2.38 8.48C2.38 12.62 5.82 16.96 10.99 20.35C11.6 20.75 12.4 20.75 13.01 20.35C18.18 16.96 21.62 12.62 21.63 8.48C21.63 5.99 19.52 3.88 17 3.88Z"/></svg>',
    comment: '<svg viewBox="0 0 24 24" fill="currentColor" width="18" height="18"><path fill-rule="evenodd" clip-rule="evenodd" d="M12 1.63C15.68 1.63 18.65 2.75 20.72 4.64C22.78 6.53 23.88 9.15 23.88 12C23.88 14.85 22.78 17.47 20.72 19.36C18.65 21.25 15.68 22.38 12 22.38C10 22.38 8.2 22.04 6.65 21.43C5.39 22.34 3.81 22.96 1.87 23.22C1.5 23.28 1.13 23.08 0.97 22.75C0.8 22.41 0.87 22 1.13 21.74C1.8 21.08 2.21 20.17 2.21 19.16C2.21 18.71 2.12 18.28 1.97 17.87C0.76 16.19 0.13 14.16 0.13 12C0.13 9.15 1.22 6.53 3.28 4.64C5.35 2.75 8.32 1.63 12 1.63ZM12 3.38C8.68 3.38 6.15 4.38 4.47 5.93C2.78 7.47 1.88 9.61 1.88 12C1.88 13.86 2.42 15.55 3.45 16.94C3.49 17 3.53 17.06 3.56 17.13C3.81 17.76 3.96 18.44 3.96 19.16C3.96 19.82 3.84 20.45 3.62 21.03C4.56 20.71 5.33 20.28 5.96 19.75C6.22 19.54 6.57 19.49 6.88 19.63C8.29 20.26 10 20.63 12 20.63C15.32 20.63 17.85 19.62 19.53 18.07C21.22 16.53 22.13 14.39 22.13 12C22.13 9.61 21.22 7.47 19.53 5.93C17.85 4.38 15.32 3.38 12 3.38Z"/></svg>',
    checkOff: '<svg viewBox="0 0 24 24" fill="currentColor" width="24" height="24"><path fill-rule="evenodd" clip-rule="evenodd" d="M18 5H6a1 1 0 0 0-1 1v12a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V6a1 1 0 0 0-1-1zM6 3a3 3 0 0 0-3 3v12a3 3 0 0 0 3 3h12a3 3 0 0 0 3-3V6a3 3 0 0 0-3-3H6z"/></svg>',
    checkOn: '<svg viewBox="0 0 24 24" fill="currentColor" width="24" height="24"><path d="M7 21h10c2.21 0 4-1.79 4-4V7c0-2.21-1.79-4-4-4H7C4.79 3 3 4.79 3 7v10c0 2.21 1.79 4 4 4M5 7c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2v10c0 1.1-.9 2-2 2H7c-1.1 0-2-.9-2-2z"/><path d="M9.79 15.21c.18.18.46.26.72.26h.06c.28-.01.57-.18.75-.39 1.58-1.9 3.35-3.67 5.32-5.3L16 9.01l-.71-.71a42.5 42.5 0 0 0-4.85 4.74L8.7 11.31a.996.996 0 1 0-1.41 1.41l2.5 2.5z"/></svg>',
    sort: '<svg viewBox="0 0 24 24" fill="currentColor" width="21" height="21"><path d="M18 17.13C18.48 17.13 18.88 17.52 18.88 18C18.88 18.48 18.48 18.88 18 18.88H6C5.52 18.88 5.13 18.48 5.13 18C5.13 17.52 5.52 17.13 6 17.13H18Z"/><path d="M20 11.13C20.48 11.13 20.88 11.52 20.88 12C20.88 12.48 20.48 12.88 20 12.88H4C3.52 12.88 3.13 12.48 3.13 12C3.13 11.52 3.52 11.13 4 11.13H20Z"/><path d="M22 5.13C22.48 5.13 22.88 5.52 22.88 6C22.88 6.48 22.48 6.88 22 6.88H2C1.52 6.88 1.13 6.48 1.13 6C1.13 5.52 1.52 5.13 2 5.13H22Z"/></svg>',
    plus: '<svg viewBox="0 0 24 24" fill="currentColor" width="15" height="15"><path d="M12 3.13C12.48 3.13 12.88 3.52 12.88 4V11.12H20C20.48 11.12 20.87 11.51 20.88 12C20.88 12.48 20.48 12.87 20 12.87H12.88V20C12.88 20.48 12.48 20.88 12 20.88C11.52 20.87 11.13 20.48 11.13 20V12.87H4C3.52 12.87 3.13 12.48 3.13 12C3.13 11.51 3.52 11.12 4 11.12H11.13V4C11.13 3.52 11.52 3.13 12 3.13Z"/></svg>',
  };

  const FEED_ITEMS = [
    { icon: iconUri('#dbeafe', '#1d4ed8', '<path d="M5 5h14v14H5z"/><path d="M8 9h8M8 13h5"/>'), title: '把复杂任务拆成可交付的小步骤', desc: '先写下最终产物，再倒推每一步能独立验收的小任务。把 <a class="text-text-primary-link no-underline" href="#">项目拆解方法</a> 整理成一张清单，执行时就不容易卡住。', time: '12分钟前', titleTime: '2026年12月16日 22:10', image: imageUri('#dbeafe', '#93c5fd', '#60a5fa'), likes: 8, comments: 2 },
    { icon: iconUri('#fef3c7', '#b45309', '<path d="M4 19V5M4 19h16M8 15l3-4 3 3 4-6"/>'), title: '本周学习复盘：先整理错题再安排计划', desc: '把本周的错题按原因分类，再决定下周重点。可以参考 <a class="text-text-primary-link no-underline" href="#">学习复盘模板</a>，把“不会”和“粗心”分开记录。', time: '1小时前', titleTime: '2026年12月16日 21:05', image: imageUri('#fef3c7', '#fcd34d', '#f59e0b'), likes: 12, comments: 3 },
    { icon: iconUri('#dcfce7', '#15803d', '<path d="M5 4h14v16H5z"/><path d="M8 8h8M8 12h8M8 16h5"/>'), title: '设计评审的三条检查线', desc: '先看信息层级，再看交互路径，最后检查空状态与错误提示。把 <a class="text-text-primary-link no-underline" href="#">评审清单</a> 放在旁边逐项过一遍。', time: '2小时前', titleTime: '2026年12月16日 20:12', widget: true, likes: 6, comments: 1 },
    { icon: iconUri('#fce7f3', '#be185d', '<path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H19v16H6.5A2.5 2.5 0 0 0 4 21V5.5Z"/><path d="M4 18.5A2.5 2.5 0 0 1 6.5 16H19"/>'), title: '阅读摘录：把一句话想清楚', desc: '读到一个有启发的句子时，先合上书，用自己的话复述一遍。能讲清楚，比划线收藏更重要。', time: '昨天', titleTime: '2026年12月15日 22:30', likes: 5, comments: 0 },
  ];

  const feedBody = () => `<div class="@container flex flex-col pt-2 pb-8 md:pb-10"><div class="flex flex-col" role="log" aria-live="polite" aria-label="动态更新内容版本"><div class="flex flex-col">${FEED_ITEMS.map((it, i) => `
    <article class="-mx-4 flex flex-col px-4 pt-4 pb-2 md:-mx-16 md:px-16" data-testid="hatch-feed-unit" data-feed-index="${i}">
      <div class="relative flex w-full items-start gap-3">
        <span class="relative flex size-10 shrink-0 items-center justify-center md:absolute md:top-0 md:end-full md:me-3" aria-hidden="true" data-testid="hatch-feed-unit-icon"><img class="size-10 object-contain" alt="" src="${it.icon}"></span>
        <div class="flex min-w-0 flex-1 flex-col">
          <div class="flex flex-col gap-1">
            <div class="flex items-start gap-1">
              <h2 class="text-title-3-medium text-text-primary min-w-0 flex-1">${it.title}</h2>
              <div class="text-text-secondary -my-2 ms-auto -me-2 flex shrink-0 items-center gap-1">
                <time class="text-footnote text-text-secondary" title="${it.titleTime}">${it.time}</time>
                <span class="contents"><button class="inline-flex shrink-0 cursor-pointer items-center justify-center rounded-full focus:not-focus-visible:outline-none transition-transform duration-150 ease-in-out select-none size-9 hover:enabled:bg-fill-secondary-elevated text-icon-secondary" aria-label="动态单元选项" data-slot="dropdown-menu-trigger" type="button" data-testid="hatch-feed-unit-menu" aria-haspopup="menu" aria-expanded="false"><span class="inline-flex shrink-0 items-center justify-center m-0.5" style="width:28px;height:28px">${IC.more16}</span></button></span>
              </div>
            </div>
            <div class="prose prose-feed-unit text-text-primary"><div class="ur-sm space-y-4"><p>${it.desc}</p></div></div>
          </div>
          <div class="peer pt-2.5 empty:hidden">${it.image ? `<div class="rounded-12 outline-media-protection-border relative me-auto overflow-hidden outline-[0.5px] -outline-offset-[0.5px]" style="width:324px;height:170px"><button type="button" class="block h-full w-full cursor-pointer -outline-offset-2" aria-label="全屏查看图片" data-feed-image="${i}"><img class="h-full w-full object-cover" alt="动态版块图片" src="${it.image}"></button></div>` : it.widget ? `<div class="relative isolate rounded-12 relative w-full overflow-hidden" aria-label="先列检查项" role="group"><div class="rounded-12 border border-[var(--fill-divider)] bg-fill-primary p-4"><div class="text-subheadline-emphasized text-text-primary">评审检查表</div><div class="mt-3 grid grid-cols-3 gap-2 text-caption-1 text-text-secondary"><div class="rounded-8 bg-fill-secondary p-2">信息层级</div><div class="rounded-8 bg-fill-secondary p-2">交互路径</div><div class="rounded-8 bg-fill-secondary p-2">空状态</div><div class="rounded-8 bg-fill-secondary p-2">错误提示</div><div class="rounded-8 bg-fill-secondary p-2">移动端</div><div class="rounded-8 bg-fill-secondary p-2">对比度</div></div></div></div>` : ''}</div>
          <div class="mt-2 h-px peer-empty:mt-1" aria-hidden="true"></div>
          <footer class="flex items-center justify-between pt-0.5 pb-1">
            <div class="flex items-center gap-px">
              <button class="hover:bg-fill-secondary flex cursor-pointer items-center justify-center rounded-full p-2 -ms-2 text-text-primary" type="button" aria-label="大爱" aria-pressed="false" data-feed-like="${i}"><span class="inline-flex shrink-0 items-center justify-center" aria-hidden="true" style="width:24px;height:24px">${IC.heart}</span><span class="text-caption-1 text-text-secondary ms-1" data-like-count>${it.likes}</span></button>
              <button class="hover:bg-fill-secondary flex cursor-pointer items-center justify-center rounded-full p-2 text-text-primary text-footnote-medium gap-2 ps-2 pe-3" type="button" data-feed-comment="${i}"><span class="inline-flex shrink-0 items-center justify-center" aria-hidden="true" style="width:24px;height:24px">${IC.comment}</span>讨论</button>
            </div>
          </footer>
        </div>
      </div>
    </article>`).join('')}</div></div></div>`;

  const IDEA_GROUPS = [
    { id: 'featured', label: '精选点子', items: [
      { icon: iconUri('#e0e7ff', '#4338ca', '<path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H19v16H6.5A2.5 2.5 0 0 0 4 21V5.5Z"/><path d="M4 18.5A2.5 2.5 0 0 1 6.5 16H19"/>', 44), title: '把本周计划拆成每天可完成的小任务', desc: '先列出本周最重要的三件事，再把它们拆成每天 20–30 分钟能完成的小步骤，完成一项就勾掉一项。' },
      { icon: iconUri('#dcfce7', '#15803d', '<path d="m8 9-4 3 4 3M16 9l4 3-4 3M13.5 6l-3 12"/>', 44), title: '整理一份常用代码片段清单', desc: '把最近反复用到的类型守卫、文件读取和部署命令收集到一起，按语言分组，并附上简短说明。' },
      { icon: iconUri('#fce7f3', '#be185d', '<path d="M12 3a9 9 0 1 0 0 18c1.1 0 2-.9 2-2 0-1.1.9-2 2-2h2.2A4 4 0 0 0 21 10c0-3.9-4-7-9-7Z"/><circle cx="7.5" cy="11.5" r="1"/><circle cx="10.5" cy="7.5" r="1"/><circle cx="15" cy="7.5" r="1"/>', 44), title: '做一次首页设计评审', desc: '对比单列聚焦与双列卡片两种方案，从信息层级、移动端断点和主按钮对比度三个方面给出结论。' },
      { icon: iconUri('#ffedd5', '#c2410c', '<path d="M12 6c-1.5-1.2-3.5-1.5-6-1.5v13c2.5 0 4.5.3 6 1.5 1.5-1.2 3.5-1.5 6-1.5v-13c-2.5 0-4.5.3-6 1.5Z"/><path d="M12 6v13"/>', 44), title: '用一段英文练习精读', desc: '通读一遍抓主旨，第二遍圈出转折词和态度词，最后用自己的话复述每段大意。' },
    ] },
    { id: 'productivity', label: '效率提升', items: [
      { icon: iconUri('#dbeafe', '#1d4ed8', '<path d="M5 4h14v16H5z"/><path d="M8 8h8M8 12h8M8 16h5"/>', 44), title: '先列交付物，再安排时间', desc: '把“今天要做什么”改写成“今天要交付什么”，每项都有明确完成标准，减少无效忙碌。' },
      { icon: iconUri('#fef3c7', '#b45309', '<path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M18.4 5.6l-2.1 2.1M7.7 16.3l-2.1 2.1"/><circle cx="12" cy="12" r="4"/>', 44), title: '每周留出一小时整理文件', desc: '把下载目录和桌面上的文件按项目归档，删掉重复的临时文件，下周找资料会快很多。' },
      { icon: iconUri('#dcfce7', '#15803d', '<path d="M4 6h16M4 12h16M4 18h10"/>', 44), title: '把重复操作写成一条命令', desc: '把常用检查步骤合并成一个脚本，一次执行就能看到类型、测试、构建和体积检查的结果。' },
    ] },
    { id: 'learning', label: '学习成长', items: [
      { icon: iconUri('#ede9fe', '#6d28d9', '<path d="M4 19V5M4 19h16M8 15l3-4 3 3 4-6"/>', 44), title: '用错题反推知识盲区', desc: '把错题按知识点归类，找出重复出错的原因，再针对性安排下一次复习。' },
      { icon: iconUri('#e0f2fe', '#0369a1', '<path d="M4 5h16v14H4z"/><path d="M8 9h8M8 13h5"/>', 44), title: '读完一章就写三句话总结', desc: '第一句写主题，第二句写最重要的论据，第三句写自己的疑问。' },
    ] },
    { id: 'life', label: '生活灵感', items: [
      { icon: iconUri('#fce7f3', '#be185d', '<path d="M12 21s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 11c0 5.6-7 10-7 10Z"/>', 44), title: '安排一个不赶时间的周末', desc: '只安排一到两件真正想做的事，其余时间留给散步、阅读和好好吃饭。' },
      { icon: iconUri('#ffedd5', '#c2410c', '<rect x="3.5" y="5" width="17" height="15" rx="2.5"/><path d="M8 3v4M16 3v4M3.5 10h17M8 14h3M13 14h3"/>', 44), title: '准备一份周末轻计划', desc: '把家务、运动和休息分开安排，留出半天空白，不把行程排满。' },
    ] },
  ];

  const ideaRow = (it) => `<div class="h-full" role="listitem"><div class="group hover:bg-fill-secondary rounded-16 relative -mx-3 flex h-full items-start gap-3 px-3 py-3 transition-colors">
    <span class="relative flex size-11 shrink-0 items-center justify-center" aria-hidden="true"><img class="size-11 object-contain" alt="" src="${it.icon}"></span>
    <button class="rounded-16 focus-visible:ring-hatch-accent/40 flex min-w-0 flex-1 cursor-pointer flex-col gap-0.5 text-start after:absolute after:inset-0 focus:not-focus-visible:outline-none focus-visible:ring-2 focus-visible:outline-none" type="button" data-idea-title="${esc(it.title)}" data-idea-desc="${esc(it.desc)}">
      <h3 class="text-text-primary text-body-medium line-clamp-4 text-pretty" title="${esc(it.title)}">${esc(it.title)}</h3>
      <p class="text-text-secondary text-subheadline line-clamp-4 text-pretty" title="${esc(it.desc)}">${esc(it.desc)}</p>
    </button>
    <div class="relative z-10 flex shrink-0 items-center"><div class="relative z-10 shrink-0"><span class="contents"><button class="inline-flex shrink-0 cursor-pointer items-center justify-center rounded-full focus:not-focus-visible:outline-none transition-transform duration-150 ease-in-out select-none size-6 hover:enabled:bg-fill-secondary-elevated" aria-label="${esc(it.title)}的更多选项" data-slot="dropdown-menu-trigger" type="button" data-idea-more aria-haspopup="menu" aria-expanded="false"><span class="inline-flex shrink-0 items-center justify-center m-0.5" style="width:20px;height:20px">${IC.more}</span></button></span></div></div>
  </div></div>`;

  const ideasBody = () => `<div class="@container/ideas mx-auto flex w-full max-w-[768px] flex-col gap-8 pt-2">${IDEA_GROUPS.map((g) => g.id === 'featured'
    ? `<section aria-label="精选点子"><div role="list">${g.items.map(ideaRow).join('')}</div></section>`
    : `<section aria-labelledby="hatch-idea-group-${g.id}"><div class="min-w-0 overflow-hidden pb-2"><h2 class="text-text-primary text-title-3-emphasized text-pretty" id="hatch-idea-group-${g.id}">${g.label}</h2></div><div role="list">${g.items.map(ideaRow).join('')}</div></section>`).join('')}</div>`;

  const GOALS = [
    ['完成本周阅读计划', '每天 30 分钟，读完两章并写下三句话总结。'],
    ['整理项目发布清单', '确认类型检查、测试、四路构建和体积预算全部通过。'],
    ['复习数据结构错题', '按知识点归类本周错题，周末前完成一次重做。'],
    ['坚持英语阅读训练', '每天完成一组阅读练习，整理五个重点词汇。'],
    ['准备周末分享', '列出分享提纲与三个示例，提前一天检查演示文稿。'],
    ['整理桌面与下载文件', '按项目归档文件，清理临时截图和重复文档。'],
  ];

  const goalRow = ([title, desc], i) => `<div class="flex w-full flex-col"><div class="group/goal-row rounded-12 relative -mx-2 flex gap-3 px-2 py-2.5 hover:bg-fill-secondary active:bg-fill-secondary-elevated items-start">
    <span class="relative z-10 flex size-6 shrink-0 items-center justify-center mt-[1px]"><button class="group/goal-check rounded-6 focus-visible:ring-hatch-accent relative flex size-6 cursor-pointer items-center justify-center outline-none focus-visible:ring-2" type="button" role="checkbox" aria-checked="false" aria-label="把${esc(title)}标记为已完成" data-goal-check="${i}"><span class="inline-flex shrink-0 items-center justify-center text-text-secondary group-hover/goal-check:opacity-0" aria-hidden="true" style="width:24px;height:24px">${IC.checkOff}</span><span class="inline-flex shrink-0 items-center justify-center text-text-secondary absolute inset-0 opacity-0 group-hover/goal-check:opacity-100" aria-hidden="true" style="width:24px;height:24px">${IC.checkOn}</span></button><span class="sr-only" role="status"></span></span>
    <button class="rounded-12 focus-visible:ring-hatch-accent flex min-w-0 flex-1 cursor-pointer flex-col gap-0.5 py-0.5 text-start after:absolute after:inset-0 focus-visible:ring-2 focus-visible:outline-none" type="button" data-goal-row="${i}">
      <span class="mx-0 outline-none break-words text-body-medium text-text-primary min-w-0 truncate" data-slot="text" title="${esc(title)}">${esc(title)}</span>
      <span class="mx-0 outline-none break-words text-subheadline text-text-secondary line-clamp-2" data-slot="text">${esc(desc)}</span>
    </button>
    <div class="relative z-10 shrink-0 md:opacity-0 md:has-[:focus-visible]:opacity-100 md:group-hover/goal-row:opacity-100"><span class="contents"><button class="inline-flex shrink-0 cursor-pointer items-center justify-center rounded-full focus:not-focus-visible:outline-none transition-transform duration-150 ease-in-out select-none size-6 hover:enabled:bg-fill-secondary-elevated text-icon-secondary mt-0.5" aria-label="目标选项" data-slot="dropdown-menu-trigger" type="button" data-goal-more aria-haspopup="menu" aria-expanded="false"><span class="inline-flex shrink-0 items-center justify-center m-0.5" style="width:20px;height:20px">${IC.more}</span></button></span></div>
  </div></div>`;

  const goalsBody = () => `<div class="mx-auto flex w-full max-w-[768px] flex-col gap-8 pt-2">
    <div><section class="flex w-full flex-col" aria-labelledby="hatch-goals-tracking">
      <div class="flex items-center gap-3 py-2.5 text-text-success"><span class="flex size-6 shrink-0 items-center justify-center"><span class="hatch-goals-pulse shrink-0"><span class="hatch-goals-pulse__halo"></span><span class="hatch-goals-pulse__dot"></span></span></span><h2 class="text-title-3-emphasized min-w-0" id="hatch-goals-tracking">追踪</h2></div>
      <div class="flex flex-col">${GOALS.map(goalRow).join('')}</div>
    </section></div>
    <section class="flex w-full flex-col" aria-labelledby="hatch-goals-create"><div class="flex items-center gap-3 py-2.5"><h2 class="text-title-3-emphasized min-w-0 text-text-primary" id="hatch-goals-create">创建目标</h2></div><div class="grid grid-cols-2 gap-3 sm:grid-cols-3">${['健康', '人际关系', '金融', '职业', '兴趣', '效率提升'].map((c) => `<button type="button" class="flex h-20 cursor-pointer flex-col items-start justify-between rounded-16 border border-[var(--fill-divider)] bg-fill-primary p-4 text-start hover:bg-fill-secondary" data-goal-category="${c}"><span class="text-subheadline-medium text-text-primary">${c}</span><span class="text-caption-1 text-text-secondary">创建${c}目标</span></button>`).join('')}</div></section>
  </div>`;

  const SPACES = [
    { title: '项目工作台', icon: iconUri('#dbeafe', '#1d4ed8', '<path d="M4 7a2 2 0 0 1 2-2h4l2 2h6a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V7Z"/>', 44), thumb: thumbUri('#dbeafe', '#60a5fa', 0), detail: '空间', time: '2小时前' },
    { title: '学习计划', icon: iconUri('#dcfce7', '#15803d', '<path d="M5 4h14v16H5z"/><path d="M8 8h8M8 12h8M8 16h5"/>', 44), thumb: thumbUri('#dcfce7', '#34d399', 1), detail: '空间', time: '5小时前' },
    { title: '阅读笔记', icon: iconUri('#fef3c7', '#b45309', '<path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H19v16H6.5A2.5 2.5 0 0 0 4 21V5.5Z"/><path d="M4 18.5A2.5 2.5 0 0 1 6.5 16H19"/>', 44), thumb: thumbUri('#fef3c7', '#fbbf24', 0), detail: '空间', time: '昨天' },
    { title: '生活记录', icon: iconUri('#fce7f3', '#be185d', '<rect x="3.5" y="5" width="17" height="15" rx="2.5"/><path d="M8 3v4M16 3v4M3.5 10h17"/>', 44), thumb: thumbUri('#fce7f3', '#f472b6', 1), detail: '空间', time: '周二' },
  ];
  const ARTIFACTS = [
    { title: 'markdown-guide.html', icon: iconUri('#e0e7ff', '#4338ca', '<path d="M6 4h12v16H6z"/><path d="M9 8h6M9 12h6M9 16h4"/>', 44), thumb: thumbUri('#e0e7ff', '#818cf8', 0), detail: 'HTML', time: '无近期动态' },
    { title: 'weekend-plan.md', icon: iconUri('#ffedd5', '#c2410c', '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5"/>', 44), thumb: thumbUri('#ffedd5', '#fb923c', 1), detail: 'Markdown', time: '3小时前' },
    { title: 'release-checklist.md', icon: iconUri('#dcfce7', '#15803d', '<path d="M5 4h14v16H5z"/><path d="m8 12 2 2 4-4"/>', 44), thumb: thumbUri('#dcfce7', '#4ade80', 0), detail: 'Markdown', time: '昨天' },
    { title: 'design-notes.md', icon: iconUri('#fce7f3', '#be185d', '<path d="M6 4h12v16H6z"/><path d="M9 8h6M9 12h6"/>', 44), thumb: thumbUri('#fce7f3', '#f472b6', 1), detail: 'Markdown', time: '昨天' },
    { title: 'study-log.csv', icon: iconUri('#e0f2fe', '#0369a1', '<rect x="4" y="5" width="16" height="14" rx="2"/><path d="M4 10h16M10 5v14"/>', 44), thumb: thumbUri('#e0f2fe', '#38bdf8', 0), detail: 'CSV', time: '2天前' },
    { title: 'reading-list.json', icon: iconUri('#ede9fe', '#6d28d9', '<path d="M8 4H6v16h2M16 4h2v16h-2"/><path d="M10 8h4M10 12h4M10 16h4"/>', 44), thumb: thumbUri('#ede9fe', '#a78bfa', 1), detail: 'JSON', time: '3天前' },
  ];

  const cardHtml = (it, i, kind) => `<div data-testid="hatch-library-card-motion" data-library-card="${i}" data-library-kind="${kind}"><div class="group relative w-full shrink-0"><div class="group relative flex w-full flex-col text-start focus:not-focus-visible:outline-none cursor-pointer" data-state="closed" data-slot="context-menu-trigger">
    <div class="bg-fill-primary dark:bg-bg-primary squircle-16 border-fill-divider dark:border-fill-divider/50 relative flex w-full flex-col overflow-hidden border">
      <div class="aspect-[16/10] bg-fill-secondary dark:bg-fill-primary relative w-full overflow-hidden [&>*]:!aspect-auto [&>*]:h-full [&>*]:w-full"><img class="absolute inset-0 h-full w-full object-cover" alt="" src="${it.thumb}"></div>
      <div class="squircle-16 pointer-events-none absolute inset-0 transition-colors group-hover:bg-fill-secondary-elevated-hover/50"></div>
      <div class="border-fill-divider dark:border-fill-divider/50 flex items-center gap-2 border-t px-3 py-2.5 h-[65px]">
        <img class="size-[44px] shrink-0 object-contain" alt="" src="${it.icon}">
        <div class="flex min-w-0 flex-1 flex-col gap-0.5 group-focus-within:pe-9 group-hover:pe-9"><div class="text-footnote-emphasized text-text-primary min-w-0 truncate" title="${esc(it.title)}">${esc(it.title)}</div><div class="text-caption-1 text-text-secondary min-w-0 truncate"><span>${esc(it.detail)}</span><span class="mx-1 inline-block">·</span><span>${esc(it.time)}</span></div></div>
      </div>
    </div>
    <button class="focus-visible:ring-hatch-accent/40 absolute cursor-pointer focus-visible:ring-2 focus-visible:outline-none focus-visible:ring-inset squircle-16 inset-0" type="button" aria-label="${esc(it.title)}" data-library-open="${esc(it.title)}"></button>
  </div><div class="absolute end-2 bottom-0 flex items-center h-[65px] opacity-0 group-focus-within:opacity-100 group-hover:opacity-100"><span class="contents"><button class="inline-flex shrink-0 cursor-pointer items-center justify-center rounded-full focus:not-focus-visible:outline-none transition-transform duration-150 ease-in-out select-none size-7 hover:enabled:bg-fill-secondary-elevated" aria-label="更多选项" data-slot="dropdown-menu-trigger" type="button" data-library-more aria-haspopup="menu" aria-expanded="false"><span class="inline-flex shrink-0 items-center justify-center m-0.5" style="width:20px;height:20px">${IC.more}</span></button></span></div></div></div>`;

  const libraryBody = () => `<div class="mx-auto flex w-full max-w-6xl flex-col gap-6"><div class="flex flex-col gap-6"><div class="relative min-w-0 flex-1">
    <section class="mb-6"><div class="group flex w-full items-center justify-between text-start mb-2 min-h-10 pb-2"><span class="flex min-w-0 items-center"><h3 class="text-text-primary truncate text-title-3-emphasized">最近</h3></span></div><div class="relative grid grid-cols-[repeat(auto-fill,minmax(min(100%,240px),1fr))] gap-5">${SPACES.map((it, i) => cardHtml(it, i, 'space')).join('')}</div></section>
    <section><div class="group flex w-full items-center justify-between text-start mb-2 min-h-10 pb-2"><span class="flex min-w-0 items-center"><h3 class="text-text-primary truncate text-title-3-emphasized">所有空间</h3></span></div><div class="relative grid grid-cols-[repeat(auto-fill,minmax(min(100%,240px),1fr))] gap-5">${ARTIFACTS.map((it, i) => cardHtml(it, i, 'artifact')).join('')}</div></section>
  </div></div></div>`;

  const fullHeader = (title, right, maxw = 'max-w-[768px]') => `<header class="sticky top-0 z-20 shrink-0" style="height:60px"><div class="hatch-route-header-bg border-fill-divider pointer-events-none absolute inset-0 border-b opacity-0 will-change-[opacity] bg-bg-primary" aria-hidden="true"></div><div class="relative h-full px-4 md:px-16"><div class="flex h-full w-full items-center justify-between gap-3 mx-auto ${maxw}" data-testid="hatch-route-header-content"><div class="hatch-route-header-title min-w-0 flex-1 origin-left will-change-transform"><h1 class="text-lg-title-3-emphasized text-text-primary truncate">${title}</h1></div><div class="flex shrink-0 items-center gap-2">${right}</div></div></div></header>`;

  const routeToggleBtn = () => `<div class="pointer-events-none sticky top-0 z-30 shrink-0 overflow-visible" style="height:60px"><div class="pointer-events-auto flex h-full w-fit translate-y-[2px] items-center ps-2 md:ps-5"><span class="contents"><button class="inline-flex cursor-pointer items-center justify-center rounded-full focus:not-focus-visible:outline-none transition-transform duration-150 ease-in-out select-none size-9 hover:enabled:bg-fill-secondary-elevated text-text-secondary shrink-0" aria-label="打开并排聊天" data-slot="button" data-route-side-toggle type="button"><span class="inline-flex shrink-0 items-center justify-center m-0.5" style="width:28px;height:28px">${IC.sideToggle}</span></button></span></div></div>`;

  const rightBtn = (label, icon, attr = '') => `<button class="inline-flex shrink-0 cursor-pointer items-center justify-center rounded-full focus:not-focus-visible:outline-none transition-transform duration-150 ease-in-out select-none size-9 bg-fill-secondary-elevated enabled:hover:filter-[brightness(0.975)] enabled:active:filter-[brightness(0.965)]" aria-label="${label}" data-slot="button" type="button" ${attr}><span class="inline-flex shrink-0 items-center justify-center m-0.5" style="width:28px;height:28px">${icon}</span></button>`;

  const headerRight = {
    feed: rightBtn('编辑动态版块指示', IC.filter, 'data-route-action="feed-filter"'),
    ideas: '',
    goals: rightBtn('目标选项', IC.more16, 'data-route-action="goals-options"'),
    library: `<div class="flex min-w-0 items-center gap-3"><button class="inline-flex shrink-0 cursor-pointer select-none items-center justify-center gap-0.5 rounded-full text-subheadline-medium h-9 px-3.5 bg-fill-secondary-elevated" data-slot="button" type="button" data-route-action="library-select"><span class="truncate">选择</span></button><button aria-label="对空间进行排序" class="inline-flex shrink-0 cursor-pointer items-center justify-center rounded-full select-none size-9 bg-fill-secondary-elevated" data-slot="button" type="button" data-route-action="library-sort"><span class="inline-flex shrink-0 items-center justify-center m-0.5" style="width:28px;height:28px">${IC.sort}</span></button><button class="inline-flex shrink-0 cursor-pointer select-none items-center justify-center gap-0.5 rounded-full text-subheadline-medium h-9 px-3.5 bg-hatch-primary-action-background text-hatch-primary-action-foreground ps-2" data-slot="button" type="button" data-route-action="library-create"><span class="inline-flex shrink-0 items-center justify-center m-0.5" style="width:20px;height:20px">${IC.plus}</span><span class="truncate">创建空间</span></button></div>`,
  };

  function bindFeed(root, api) {
    root.addEventListener('click', (e) => {
      const t = e.target instanceof Element ? e.target : null;
      if (!t) return;
      const like = t.closest('[data-feed-like]');
      if (like) {
        const on = like.getAttribute('aria-pressed') !== 'true';
        like.setAttribute('aria-pressed', String(on));
        like.style.color = on ? 'var(--hatch-accent)' : '';
        const count = like.querySelector('[data-like-count]');
        if (count) count.textContent = String(Math.max(0, Number(count.textContent || '0') + (on ? 1 : -1)));
        return;
      }
      const comment = t.closest('[data-feed-comment]');
      if (comment) { api.toast('讨论（预览）'); return; }
      const imgBtn = t.closest('[data-feed-image]');
      if (imgBtn) { api.openLightbox?.(imgBtn.querySelector('img')?.src || ''); return; }
      const more = t.closest('[data-testid="hatch-feed-unit-menu"]');
      if (more) {
        api.floatMenu(more, [
          { label: '不感兴趣', action: () => api.toast('已隐藏此条动态（预览）') },
          { label: '复制链接', action: () => api.copyText(location.href, '已复制链接（预览）') },
          { sep: true },
          { label: '举报内容', action: () => api.toast('已提交反馈（预览）') },
        ]);
      }
    });
  }

  function bindIdeas(root, api) {
    root.addEventListener('click', (e) => {
      const t = e.target instanceof Element ? e.target : null;
      if (!t) return;
      const more = t.closest('[data-idea-more]');
      if (more) { api.floatMenu(more, [{ label: '复制点子', action: () => api.copyText(more.closest('[role="listitem"]')?.textContent?.trim() || '', '已复制') }, { label: '不感兴趣', action: () => api.toast('已隐藏（预览）') }]); return; }
      const row = t.closest('[data-idea-title]');
      if (row) {
        const title = row.getAttribute('data-idea-title') || '新点子';
        const desc = row.getAttribute('data-idea-desc') || '';
        if (api.startIdea) api.startIdea(title, desc); else api.toast('已选择点子（预览）');
      }
    });
  }

  function bindGoals(root, api) {
    root.addEventListener('click', (e) => {
      const t = e.target instanceof Element ? e.target : null;
      if (!t) return;
      const check = t.closest('[data-goal-check]');
      if (check) {
        const on = check.getAttribute('aria-checked') !== 'true';
        check.setAttribute('aria-checked', String(on));
        check.style.color = on ? 'var(--hatch-accent)' : '';
        const row = check.closest('.group\\/goal-row');
        row?.querySelector('[data-goal-row]')?.classList.toggle('opacity-60', on);
        api.toast(on ? '已完成目标（预览）' : '已恢复目标（预览）');
        return;
      }
      const more = t.closest('[data-goal-more]');
      if (more) { api.floatMenu(more, [{ label: '编辑目标', action: () => api.toast('编辑目标（预览）') }, { label: '删除目标', action: () => { more.closest('.group\\/goal-row')?.closest('.flex.w-full.flex-col')?.remove(); api.toast('已删除目标（预览）'); } }]); return; }
      const cat = t.closest('[data-goal-category]');
      if (cat) { api.toast(`创建${cat.getAttribute('data-goal-category')}目标（预览）`); return; }
      if (t.closest('[data-goal-row]')) api.toast('已打开目标详情（预览）');
    });
  }

  function bindLibrary(root, api) {
    root.addEventListener('click', (e) => {
      const t = e.target instanceof Element ? e.target : null;
      if (!t) return;
      const more = t.closest('[data-library-more]');
      if (more) { api.floatMenu(more, [{ label: '重命名', action: () => api.toast('重命名（预览）') }, { label: '移动到…', action: () => api.toast('已移动（预览）') }, { sep: true }, { label: '删除', action: () => api.toast('已删除（预览）') }]); return; }
      const open = t.closest('[data-library-open]');
      if (open) {
        const name = open.getAttribute('data-library-open') || '';
        if (/\.md$/i.test(name)) api.openFilePreview?.(name);
        else api.toast(`打开 ${name}（预览）`);
      }
    });
  }

  window.MuseRoutePages = {
    feed: { title: '动态', pageTitle: '动态', maxWidth: 'max-w-[768px]', sideToggle: true, headerRight: headerRight.feed, body: feedBody, bind: bindFeed },
    ideas: { title: '点子', pageTitle: '点子', maxWidth: 'max-w-[768px]', sideToggle: true, headerRight: headerRight.ideas, body: ideasBody, bind: bindIdeas },
    goals: { title: '目标', pageTitle: '目标', maxWidth: 'max-w-[768px]', sideToggle: true, headerRight: headerRight.goals, body: goalsBody, bind: bindGoals },
    library: { title: '空间', pageTitle: '资源库', maxWidth: 'max-w-6xl', sideToggle: false, headerRight: headerRight.library, body: libraryBody, bind: bindLibrary },
    _fullHeader: fullHeader,
    _routeToggleBtn: routeToggleBtn,
    _IC: IC,
  };
})();
