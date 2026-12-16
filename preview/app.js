// Preview-only interactions: conversations, composer, dock, settings dialog, right status panel.
(() => {
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const params = new URLSearchParams(location.search);
  const Data = window.MusePreviewData;
  const RoutePages = window.MuseRoutePages;

  // ---- theme ----
  const setTheme = (dark) => {
    document.documentElement.classList.toggle('dark', !!dark);
    document.documentElement.classList.toggle('light', !dark);
  };
  if (params.get('theme') === 'dark') setTheme(true);

  // ---- toast ----
  let toastEl, toastTimer;
  function toast(msg) {
    if (!toastEl) {
      toastEl = document.createElement('div');
      toastEl.id = 'preview-toast';
      toastEl.setAttribute('role', 'status');
      document.body.appendChild(toastEl);
    }
    toastEl.textContent = msg;
    toastEl.classList.add('is-open');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove('is-open'), 2200);
  }

  // ---- copy helper ----
  async function copyText(text, ok = '已复制') {
    try {
      await navigator.clipboard.writeText(text);
      toast(ok);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
      document.body.appendChild(ta); ta.select();
      try { document.execCommand('copy'); toast(ok); } catch { toast('复制失败'); }
      ta.remove();
    }
  }

  // ---- generic floating menu ----
  let openMenuEl = null, menuCleanup = null;
  function closeFloatMenu() {
    if (openMenuEl) openMenuEl.remove();
    openMenuEl = null;
    if (menuCleanup) { menuCleanup(); menuCleanup = null; }
  }
  function floatMenu(anchor, items) {
    closeFloatMenu();
    const menu = document.createElement('div');
    menu.className = 'preview-float-menu bg-fill-blur-thick backdrop-blur-elevation-03 text-text-primary shadow-blur-elevation-03 z-[70] min-w-56 overflow-hidden rounded-16 p-1.5';
    menu.setAttribute('role', 'menu');
    const itemCls = 'focus-visible:outline-none hover:bg-fill-secondary-elevated relative flex cursor-pointer select-none items-center gap-2 rounded-12 px-2 py-1.5 text-text-primary text-subheadline';
    items.forEach((it) => {
      if (it.sep) { menu.insertAdjacentHTML('beforeend', '<div class="my-1 h-px bg-[var(--fill-divider)]"></div>'); return; }
      const row = document.createElement('div');
      row.setAttribute('role', 'menuitem');
      row.className = itemCls;
      row.textContent = it.label;
      row.addEventListener('click', (e) => {
        e.stopPropagation();
        closeFloatMenu();
        it.action?.();
      });
      menu.appendChild(row);
    });
    document.body.appendChild(menu);
    const ar = anchor.getBoundingClientRect();
    const mw = menu.offsetWidth, mh = menu.offsetHeight;
    let x = ar.left + ar.width + 8, y = ar.top + ar.height / 2 - mh / 2;
    if (x + mw > innerWidth - 8) x = Math.max(8, ar.right - mw);
    if (y + mh > innerHeight - 8) y = innerHeight - mh - 8;
    if (y < 8) y = 8;
    menu.style.left = x + 'px';
    menu.style.top = y + 'px';
    openMenuEl = menu;
    const onDoc = (e) => {
      if (e.target instanceof Element && (menu.contains(e.target) || anchor.contains(e.target))) return;
      closeFloatMenu();
    };
    setTimeout(() => document.addEventListener('click', onDoc), 0);
    menuCleanup = () => document.removeEventListener('click', onDoc);
  }

  // ---- route page helpers / lightbox / start idea ----
  function openLightbox(src) {
    if (!src) return;
    const el = document.createElement('div');
    el.className = 'preview-lightbox fixed inset-0 z-[120] flex items-center justify-center bg-black/70 p-6';
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-modal', 'true');
    el.innerHTML = `<img src="${src}" alt="" class="max-h-full max-w-full rounded-12 shadow-2xl"><button type="button" class="preview-icon-btn absolute right-5 top-5 !bg-white/90 !text-black" aria-label="关闭图片预览"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" width="18" height="18"><path d="m6 6 12 12M18 6 6 18"/></svg></button>`;
    document.body.appendChild(el);
    el.addEventListener('click', (e) => { if (e.target === el || (e.target instanceof Element && e.target.closest('button'))) el.remove(); });
  }

  function startIdea(title, desc) {
    const key = 'idea-' + Date.now();
    Data.conversations[key] = {
      title, timestamp: '刚刚',
      messages: [
        ['user', desc || title],
        ['assistant', `<p>好的，我们从「${esc(title)}」开始，把它拆成几个可以马上执行的小步骤。</p><ul class="list-inside whitespace-normal [li_&]:ps-6 list-disc"><li class="py-1 [&>p]:inline">先明确最终想要的结果</li><li class="py-1 [&>p]:inline">列出今天能完成的第一步</li><li class="py-1 [&>p]:inline">完成后再回来调整计划</li></ul>`],
      ],
    };
    const row = document.createElement('div');
    row.innerHTML = `<div data-testid="hatch-thread-row" role="button" tabindex="0" class="group/nav-row relative flex h-9 w-full shrink-0 items-center gap-0.5 rounded-12 px-2 text-start cursor-pointer hover:bg-fill-secondary-elevated/50 pe-1" draggable="false" data-state="closed" data-slot="context-menu-trigger" data-conversation="${key}"><div class="min-w-0 flex-1 px-1"><p class="text-text-primary flex items-center gap-1 truncate text-subheadline"><span class="min-w-0 flex-1 truncate" title="${esc(title)}">${esc(title)}</span><span role="status" class="sr-only"></span></p></div><span class="text-caption-1 text-text-secondary shrink-0 whitespace-nowrap">刚刚</span></div>`;
    const rowEl = row.firstElementChild;
    const target = $('[data-testid="hatch-side-chats-panel-content"] .flex.flex-col.gap-px > .flex.flex-col.gap-px');
    target?.appendChild(rowEl);
    rowEl.addEventListener('click', () => renderConversation(key));
    closeView(); closeSidePagePanel(); closeSearchPalette();
    renderConversation(key);
    toast('已开始新对话（预览）');
  }

  const routeApi = {
    toast, floatMenu, copyText,
    openFilePreview: (name) => openFilePreview(name),
    openLightbox,
    startIdea,
  };

  // ---- elements ----
  const log = $('[role="log"]');
  const chatScroll = $('#hatch-chat-scroll');
  const composer = $('textarea[aria-label="消息"]');
  const placeholder = $('[data-testid="hatch-composer-placeholder-overlay"]');
  const mic = $('[data-hatch-composer-dictation="mic"]');
  const sendSlot = $('[data-hatch-composer-action-slot]');
  const scrollBtn = $('#preview-scroll-bottom');
  const threadRows = () => $$('[data-testid="hatch-thread-row"]');
  const convOrder = ['main', 'theme', 'bubble', 'typo', 'markdown', 'code', 'layout', 'settings', 'mobile', 'report', 'travel', 'notes', 'prompt-callout', 'prompt-md'];
  let activeConv = 'main';
  let newConvCounter = 0;

  function setActiveRow(row) {
    threadRows().forEach((r) => {
      r.removeAttribute('aria-current');
      r.classList.remove('bg-fill-secondary-elevated/50');
    });
    if (row) {
      row.setAttribute('aria-current', 'page');
      row.classList.add('bg-fill-secondary-elevated/50');
    }
  }

  function setActiveSpace(spaceKey) {
    $$('[data-hatch-dock-artifact-icon-content]').forEach((el) => {
      const item = el.closest('[data-hatch-dock-rail-row]');
      item?.classList.remove('preview-space-active');
      if (spaceKey && item?.getAttribute('data-hatch-dock-rail-row') === 'space:' + spaceKey) item.classList.add('preview-space-active');
    });
  }

  function updateScrollMeta() {
    const n = $$('[data-message-item]', log || document).length;
    if (scrollBtn) {
      const label = scrollBtn.querySelector('span span');
      if (label) label.textContent = `${n}条消息`;
    }
  }

  function scrollToBottom() {
    if (!chatScroll) return;
    chatScroll.scrollTop = 0;
  }

  function scrollToTop() {
    if (!chatScroll) return;
    // Callout/code-block enhancement grows the feed after paint; re-pin to the top once layout settles.
    const pin = () => { chatScroll.scrollTop = -chatScroll.scrollHeight; };
    pin();
    requestAnimationFrame(pin);
    setTimeout(pin, 120);
  }

  // Collapsed-sidebar header (Muse's leading controls): the main chat is always titled「聊天」in the
  // switcher pill; a side chat shows its own title plus a「返回主聊天」arrow in front of it.
  function syncLeadingControls() {
    const isMain = activeConv === 'main', title = isMain ? '聊天' : (Data?.conversations?.[activeConv]?.title || '新旁聊');
    $('#preview-chat-back')?.toggleAttribute('hidden', isMain);
    const titleEl = $('#preview-chat-switcher-title');
    if (titleEl) { titleEl.setAttribute('title', title); titleEl.firstElementChild.textContent = title; }
  }

  function renderConversation(key) {
    const conv = Data?.conversations?.[key];
    if (!conv || !log) return;
    closeView();
    closeSidePagePanel();
    activeConv = key;
    log.innerHTML = Data.renderConversation(conv);
    syncLeadingControls();
    const row = threadRows().find((r) => r.dataset.conversation === key);
    setActiveRow(row || null);
    const spaceMap = { markdown: 'markdown-handbook', code: 'code-snippets', report: 'design-review', notes: 'english-reading', travel: 'weekly-plan' };
    setActiveSpace(spaceMap[key] || null);
    updateScrollMeta();
    scrollToTop();
    setSidebarOpen(false);
  }

  // ---- sidebar rows ----
  threadRows().forEach((row, i) => {
    const key = convOrder[i] || ('extra' + i);
    row.dataset.conversation = key;
    if (!Data?.conversations?.[key]) {
      const title = row.querySelector('[title]')?.textContent || row.textContent.trim();
      Data.conversations[key] = { title, timestamp: '刚刚', messages: [['user', '这是一个新的对话。'], ['assistant', '你好，这是预览页的新对话。']] };
    }
    row.addEventListener('click', (e) => {
      if (e.target instanceof Element && e.target.closest('button')) return;
      renderConversation(key);
    });
    const more = row.querySelector('button[aria-label="更多对话操作"]');
    more?.addEventListener('click', (e) => {
      e.stopPropagation();
      floatMenu(more, [
        { label: '重命名', action: () => {
          const span = row.querySelector('[title]');
          const old = span?.textContent || '';
          const next = window.prompt('重命名对话', old);
          if (next && span) { span.textContent = next; span.setAttribute('title', next); if (Data.conversations[key]) Data.conversations[key].title = next; }
        } },
        { label: '置顶', action: () => {
          const list = row.parentElement;
          if (list && row.previousElementSibling) list.insertBefore(row, list.firstElementChild);
          toast('已置顶（预览）');
        } },
        { sep: true },
        { label: '删除', action: () => {
          const wasActive = row.hasAttribute('aria-current');
          const next = row.nextElementSibling || row.previousElementSibling;
          row.remove();
          toast('已删除对话（预览）');
          if (wasActive) {
            const r = next;
            const k = r?.dataset?.conversation;
            if (k) renderConversation(k);
          }
        } },
      ]);
    });
  });

  // section collapse
  $$('#hatch-side-chats-panel-content .group\\/nav-section button[aria-expanded]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const open = btn.getAttribute('aria-expanded') === 'true';
      btn.setAttribute('aria-expanded', String(!open));
      const section = btn.closest('section');
      const grid = section?.querySelector('.grid');
      if (grid) grid.style.display = open ? 'none' : '';
      const chev = btn.querySelector('svg');
      if (chev) chev.style.transform = open ? 'rotate(-90deg)' : '';
    });
  });

  // new side chat
  const newChatBtn = $('[data-testid="hatch-chat-compose"]');
  newChatBtn?.addEventListener('click', () => {
    newConvCounter += 1;
    const key = 'new-' + newConvCounter;
    Data.conversations[key] = { title: '新旁聊', timestamp: '刚刚', messages: [] };
    const row = document.createElement('div');
    row.innerHTML = `<div data-testid="hatch-thread-row" role="button" tabindex="0" class="group/nav-row relative flex h-9 w-full shrink-0 items-center gap-0.5 rounded-12 px-2 text-start focus:not-focus-visible:outline-none cursor-pointer hover:bg-fill-secondary-elevated/50 pe-1" draggable="false" data-state="closed" data-slot="context-menu-trigger" data-conversation="${key}"><div class="min-w-0 flex-1 px-1"><p class="text-text-primary flex items-center gap-1 truncate text-subheadline"><span class="min-w-0 flex-1 truncate" title="新旁聊">新旁聊</span><span role="status" class="sr-only"></span></p></div><span class="text-caption-1 text-text-secondary shrink-0 whitespace-nowrap">刚刚</span></div>`;
    const rowEl = row.firstElementChild;
    const list = threadRows()[0]?.parentElement?.parentElement;
    const target = $('[data-testid="hatch-side-chats-panel-content"] .flex.flex-col.gap-px > .flex.flex-col.gap-px') || list;
    target?.appendChild(rowEl);
    rowEl.addEventListener('click', () => renderConversation(key));
    log.innerHTML = '';
    activeConv = key;
    syncLeadingControls();
    setActiveRow(rowEl);
    updateScrollMeta();
    setSidebarOpen(false);
    composer?.focus();
    toast('已新建旁聊（预览）');
  });

  // sidebar search
  const search = $('#hatch-chat-search-field input');
  search?.addEventListener('input', () => {
    const q = search.value.trim().toLowerCase();
    threadRows().forEach((row) => {
      const t = (row.querySelector('[title]')?.textContent || '').toLowerCase();
      row.style.display = !q || t.includes(q) ? '' : 'none';
    });
  });
  search?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      const first = threadRows().find((r) => r.style.display !== 'none');
      if (first?.dataset.conversation) renderConversation(first.dataset.conversation);
    }
  });

  // ---- composer ----
  const resizeComposer = () => {
    if (!composer) return;
    const has = !!composer.value;
    if (placeholder) placeholder.style.opacity = has ? '0' : '1';
    if (mic) mic.hidden = has;
    if (sendSlot) sendSlot.hidden = !has;
    composer.style.height = 'auto';
    composer.style.height = Math.min(composer.scrollHeight, 192) + 'px';
  };
  if (composer) {
    composer.addEventListener('input', resizeComposer);
    composer.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendMessage(); }
    });
    resizeComposer();
  }
  $$('[data-hatch-composer-chrome]').forEach((el) => {
    el.addEventListener('click', (e) => {
      if (e.target instanceof Element && e.target.closest('button')) return;
      composer?.focus();
    });
  });

  function appendMessage(role, html) {
    if (!log) return;
    const id = 'preview-sent-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6);
    log.insertAdjacentHTML('beforeend', role === 'user' ? Data.userMessage(id, html) : Data.assistantMessage(id, html));
    updateScrollMeta();
    scrollToBottom();
  }

  function sendMessage() {
    if (!composer) return;
    const text = composer.value.trim();
    if (!text) return;
    appendMessage('user', esc(text));
    composer.value = '';
    resizeComposer();
    setTimeout(() => {
      appendMessage('assistant', '<p>收到，这是预览页的示例回复。你可以在左侧切换不同对话，查看 Markdown、代码块、表格与文件预览的美化效果。</p><blockquote class="border-muted-foreground/30 text-muted-foreground my-4 border-s-4 ps-4 italic"><p>[!tip]<br>在设置里可以调整主题、气泡材质、字体与代码块样式。</p></blockquote>');
    }, 320);
  }

  sendSlot?.querySelector('button[aria-label="发送"]')?.addEventListener('click', sendMessage);
  $('button[aria-label="附加文件"]')?.addEventListener('click', () => $('input[type="file"]')?.click());
  $('input[type="file"]')?.addEventListener('change', (e) => {
    const f = e.target.files?.[0];
    if (!f) return;
    appendMessage('user', `已附加文件：${esc(f.name)}`);
    toast(`已附加 ${f.name}（预览）`);
    e.target.value = '';
  });
  $('button[aria-label="语音输入一条消息"]')?.addEventListener('click', (e) => {
    const b = e.currentTarget;
    const on = b.getAttribute('aria-pressed') !== 'true';
    b.setAttribute('aria-pressed', String(on));
    b.style.background = on ? 'var(--hatch-accent-bg)' : '';
    b.style.color = on ? 'var(--hatch-accent)' : '';
    toast(on ? '正在听…（预览占位）' : '已停止语音输入');
  });

  // ---- chat scroll + bottom button ----
  scrollBtn?.addEventListener('click', () => {
    if (!chatScroll) return;
    chatScroll.scrollTo({ top: 0, behavior: 'smooth' });
  });

  // ---- message + code actions ----
  log?.addEventListener('click', (e) => {
    const t = e.target instanceof Element ? e.target : null;
    if (!t) return;
    const sug = t.closest('[data-preview-suggestions] button');
    if (sug) {
      const target = sug.getAttribute('data-target');
      if (target) { renderConversation(target); toast(`已切换：${Data.conversations[target]?.title || target}`); return; }
      const text = (sug.textContent || '').trim();
      sug.closest('[data-preview-suggestions]')?.remove();
      appendMessage('user', esc(text));
      setTimeout(() => appendMessage('assistant', `<p>已收到你的选择：<strong>${esc(text)}</strong>。这是预览页的示例回复，实际使用时 Muse 会根据你的提问继续回答。</p><blockquote class="border-muted-foreground/30 text-muted-foreground my-4 border-s-4 ps-4 italic"><p>[!tip]<br>点击其他对话建议可以继续体验，或者回到左侧目录切换章节。</p></blockquote>`), 320);
      return;
    }
    const copyBtn = t.closest('[data-testid="hatch-code-block-copy"]');
    if (copyBtn) {
      const pre = copyBtn.closest('.hatch-md-code')?.querySelector('pre');
      if (pre) copyText(pre.textContent || '', '代码已复制');
      return;
    }
    const dlBtn = t.closest('[data-testid="hatch-code-block-download"]');
    if (dlBtn) {
      const block = dlBtn.closest('.hatch-md-code');
      const pre = block?.querySelector('pre');
      const lang = block?.querySelector('.ur-sm-code')?.getAttribute('data-lang') || 'txt';
      const ext = { typescript: 'ts', javascript: 'js', python: 'py', bash: 'sh', shell: 'sh', json: 'json', css: 'css', html: 'html' }[lang] || 'txt';
      const blob = new Blob([pre?.textContent || ''], { type: 'text/plain;charset=utf-8' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob); a.download = `snippet.${ext}`;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
      toast('已开始下载代码');
      return;
    }
    const btn = t.closest('button[aria-label]');
    if (!btn) return;
    const label = btn.getAttribute('aria-label');
    const item = btn.closest('[data-message-item]');
    if (label === '复制回复') {
      if (item) {
        const clone = item.cloneNode(true);
        clone.querySelectorAll('[data-copy-exclude="true"],.sr-only').forEach((n) => n.remove());
        copyText((clone.textContent || '').trim(), '已复制');
      }
      return;
    }
    if (label === '回复') {
      if (composer) {
        const snippet = item ? (item.textContent || '').trim().slice(0, 40) : '';
        composer.value = `回复：${snippet ? snippet + '…' : ''}`;
        resizeComposer();
        composer.focus();
      }
      return;
    }
    if (label === '留下心情') { toast('已记录心情（预览）'); return; }
    if (label === '更多选项') {
      floatMenu(btn, [
        { label: '复制回复', action: () => { const clone = item?.cloneNode(true); clone?.querySelectorAll('[data-copy-exclude="true"],.sr-only').forEach((n) => n.remove()); if (clone) copyText((clone.textContent || '').trim(), '已复制'); } },
        { label: '引用回复', action: () => { if (composer) { composer.value = '回复：' + (item?.textContent || '').trim().slice(0, 40) + '…'; resizeComposer(); composer.focus(); } } },
        { sep: true },
        { label: '删除消息', action: () => { item?.remove(); updateScrollMeta(); toast('已删除消息（预览）'); } },
      ]);
    }
  });

  // ---- dock nav / spaces / create space / download ----
  const chatNav = $('[data-testid="hatch-nav-chat"]');
  const searchNav = $('[data-testid="hatch-nav-search"]');
  const chatColumn = chatScroll?.closest('.relative.flex.min-h-0.min-w-0.flex-1.flex-col.overflow-hidden');
  let viewEl = null;

  function closeView() {
    if (viewEl) viewEl.hidden = true;
    document.documentElement.classList.remove('preview-view-open');
    document.documentElement.classList.remove('preview-route-page');
  }

  const PAGE_ICON = (paths) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" width="20" height="20">${paths}</svg>`;
  const PAGES = {
    search: {
      title: '搜索', desc: '搜索对话、空间与文件',
      render: () => `<div class="preview-page-search"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" width="18" height="18"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg><input type="search" placeholder="搜索对话、空间或文件…" aria-label="搜索" value=""></div><div class="preview-search-results flex flex-col gap-2"></div>`,
      bind: (body) => {
        const input = body.querySelector('input');
        const list = body.querySelector('.preview-search-results');
        const results = [
          ['主聊天', 'Muse Enhance 使用说明书：封面、目录与 30 秒上手', 'main'],
          ['01 · 主题与背景', '9 套双模主题、背景画布与遮罩', 'theme'],
          ['02 · 气泡与毛玻璃', '两侧布局、4 种质感与玻璃参数', 'bubble'],
          ['03 · 字体与排版', '字体方案、阅读间距与基础视觉增强', 'typo'],
          ['04 · Markdown 风格', 'Phycat 标题、高亮、Callout 与表格', 'markdown'],
          ['05 · 代码块与文件', '代码块顶栏、自动折叠与文件预览', 'code'],
          ['06 · 布局与面板', '聊天列宽、Timeline 与侧边面板材质', 'layout'],
          ['07 · 设置与效率', '设置分栏、备份分享与自动审批', 'settings'],
          ['08 · 手机端与排错', '手机端适配、常见问题与隐私', 'mobile'],
          ['场景·项目周报', '真实工作场景：进展、风险与下周计划', 'report'],
          ['场景·旅行规划', '真实生活场景：行程、预算与雨天备选', 'travel'],
          ['场景·读书笔记', '真实学习场景：核心观点、摘录与行动', 'notes'],
          ['提示词·Callout 模板', '可直接复制的 Callout 与结构化回复提示词', 'prompt-callout'],
          ['提示词·MD 排版模板', '会议纪要、读书笔记与代码讲解提示词', 'prompt-md'],
        ];
        const draw = (q = '') => {
          const rows = results.filter(([t, d]) => !q || (t + d).toLowerCase().includes(q.toLowerCase()));
          list.innerHTML = rows.length ? rows.map(([t, d, key]) => `<button type="button" class="flex w-full items-center gap-3 rounded-14 border border-[var(--fill-divider)] bg-fill-primary p-3 text-start hover:bg-fill-secondary cursor-pointer preview-search-item" data-conv="${key}"><span class="inline-flex size-9 shrink-0 items-center justify-center rounded-10 bg-fill-secondary text-text-secondary">${PAGE_ICON('<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>')}</span><span class="min-w-0 flex-1"><span class="block truncate text-subheadline-medium text-text-primary">${t}</span><span class="mt-0.5 block truncate text-footnote text-text-secondary">${d}</span></span></button>`).join('') : '<div class="py-8 text-center text-footnote text-text-secondary">没有找到匹配的内容</div>';
          list.querySelectorAll('[data-conv]').forEach((b) => b.addEventListener('click', () => renderConversation(b.dataset.conv)));
        };
        input.addEventListener('input', () => draw(input.value));
        draw();
      },
    },
    feed: {
      title: '动态', desc: '查看空间与对话的最新动态',
      render: () => `<div class="flex flex-col gap-3">${[
        ['完成了 Markdown 排版速查手册', '整理标题、列表、表格与代码块示例，并生成文件预览。', '20:44', '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5"/>'],
        ['检查了代码块头部布局', '验证语言标签、行号与复制 / 下载按钮的对齐。', '19:44', '<path d="m8 9-4 3 4 3M16 9l4 3-4 3"/>'],
        ['新增了设计评审结论', '整理方案对比与移动端断点建议。', '18:51', '<path d="M12 3a9 9 0 1 0 0 18c1.1 0 2-.9 2-2 0-1.1.9-2 2-2h2.2A4 4 0 0 0 21 10c0-3.9-4-7-9-7Z"/>'],
        ['创建了英语阅读训练记录', '整理重点词汇与阅读建议。', '昨天', '<path d="M12 6c-1.5-1.2-3.5-1.5-6-1.5v13c2.5 0 4.5.3 6 1.5 1.5-1.2 3.5-1.5 6-1.5v-13c-2.5 0-4.5.3-6 1.5Z"/><path d="M12 6v13"/>'],
      ].map(([t, d, time, icon]) => `<div class="flex items-start gap-3 rounded-16 border border-[var(--fill-divider)] bg-fill-primary p-4"><span class="inline-flex size-10 shrink-0 items-center justify-center rounded-10 bg-fill-secondary text-text-primary">${PAGE_ICON(icon)}</span><div class="min-w-0 flex-1"><div class="flex items-center justify-between gap-3"><span class="text-subheadline-medium text-text-primary">${t}</span><span class="text-caption-1 text-text-secondary tabular-nums">${time}</span></div><div class="mt-1 text-footnote text-text-secondary">${d}</div></div></div>`).join('')}</div>`,
    },
    ideas: {
      title: '点子', desc: '记录灵感与待验证的想法',
      render: () => `<div class="grid gap-3 sm:grid-cols-2">${[
        ['给长对话加一个可拖动的目录', '把提问按时间线排成侧边轨道，悬停展开搜索。', ['效率', '交互']],
        ['代码块折叠到 40 行', '长代码默认折叠，复制仍保留完整内容。', ['代码', '体验']],
        ['预览页支持多对话切换', '用不同内容展示气泡、表格与代码块效果。', ['预览', '内容']],
        ['手机端侧栏改成抽屉', '保持聊天区完整宽度，用抽屉切换对话。', ['移动端', '布局']],
      ].map(([t, d, tags]) => `<div class="flex flex-col gap-2 rounded-16 border border-[var(--fill-divider)] bg-fill-primary p-4"><div class="text-subheadline-medium text-text-primary">${t}</div><div class="text-footnote leading-relaxed text-text-secondary">${d}</div><div class="mt-1 flex flex-wrap gap-1.5">${tags.map((x) => `<span class="rounded-full bg-fill-secondary px-2 py-0.5 text-caption-1 text-text-secondary">${x}</span>`).join('')}</div></div>`).join('')}</div>`,
    },
    goals: {
      title: '目标', desc: '跟踪阶段目标与完成进度',
      render: () => `<div class="flex flex-col gap-3">${[
        ['完成 Muse 预览页复刻', '9 / 12 项任务', 75],
        ['整理本周读书摘录', '3 / 5 篇笔记', 60],
        ['完成英语阅读训练', '4 / 6 次练习', 66],
        ['准备下周发布清单', '2 / 8 项检查', 25],
      ].map(([t, sub, pct]) => `<div class="rounded-16 border border-[var(--fill-divider)] bg-fill-primary p-4"><div class="flex items-center justify-between"><span class="text-subheadline-medium text-text-primary">${t}</span><span class="text-caption-1 text-text-secondary tabular-nums">${pct}%</span></div><div class="mt-2 text-footnote text-text-secondary">${sub}</div><div class="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-fill-secondary"><div class="h-full rounded-full bg-hatch-accent" style="width:${pct}%"></div></div></div>`).join('')}</div>`,
    },
    library: {
      title: '资源库', desc: '集中管理文档、文件与常用素材',
      render: () => `<div class="grid gap-3 sm:grid-cols-2">${[
        ['使用说明书.md', 'MD', 'Muse Enhance 使用说明书：封面与目录'],
        ['代码块与文件手册.md', 'MD', '代码块外观、自动折叠与文件预览'],
        ['排错清单.md', 'MD', '常见问题、隐私与浏览器下限'],
        ['Callout提示词汇总.md', 'MD', '让 AI 用 Callout 与 Markdown 回复的提示词'],
      ].map(([name, ext, d]) => `<button type="button" class="flex items-start gap-3 rounded-16 border border-[var(--fill-divider)] bg-fill-primary p-4 text-start hover:bg-fill-secondary cursor-pointer preview-library-item" data-file="${name}"><span class="inline-flex size-10 shrink-0 items-center justify-center rounded-10 bg-fill-secondary text-text-secondary">${PAGE_ICON('<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5"/>')}</span><span class="min-w-0 flex-1"><span class="flex items-center justify-between gap-2"><span class="truncate text-subheadline-medium text-text-primary">${name}</span><span class="rounded-6 bg-fill-secondary px-1.5 py-0.5 text-caption-2-emphasized text-text-secondary">${ext}</span></span><span class="mt-1 block text-footnote text-text-secondary">${d}</span></span></button>`).join('')}</div>`,
      bind: (body) => body.querySelectorAll('[data-file]').forEach((b) => b.addEventListener('click', () => openFilePreview(b.dataset.file))),
    },
  };

  let viewKey = '';
  const ROUTE_PAGE_KEYS = new Set(['feed', 'ideas', 'goals', 'library']);

  // ---- shared side-panel chrome: pinned maximize (top-left corner) + left-edge drag resize ----
  const PANEL_PIN_SVG = '<span class="inline-flex shrink-0 items-center justify-center m-0.5" style="width:28px;height:28px"><svg viewBox="0 0 24 24" fill="currentColor" width="21" height="21"><path d="M5 6.13C5.48 6.13 5.88 6.52 5.88 7V17C5.88 17.48 5.48 17.88 5 17.88C4.52 17.88 4.13 17.48 4.13 17V7C4.13 6.52 4.52 6.13 5 6.13Z"></path><path fill-rule="evenodd" clip-rule="evenodd" d="M16.6 2.13C17.71 2.13 18.59 2.12 19.3 2.18C20.02 2.24 20.64 2.37 21.21 2.66C22.13 3.12 22.88 3.87 23.34 4.79C23.63 5.36 23.76 5.98 23.82 6.7C23.88 7.41 23.88 8.29 23.88 9.4V14.6C23.88 15.71 23.88 16.59 23.82 17.3C23.76 18.02 23.63 18.64 23.34 19.21C22.88 20.13 22.13 20.88 21.21 21.34C20.64 21.63 20.02 21.76 19.3 21.82C18.59 21.88 17.71 21.88 16.6 21.88H7.4C6.29 21.88 5.41 21.88 4.7 21.82C3.98 21.76 3.36 21.63 2.79 21.34C1.87 20.88 1.12 20.13 0.66 19.21C0.37 18.64 0.24 18.02 0.18 17.3C0.12 16.59 0.13 15.71 0.13 14.6V9.4C0.13 8.29 0.12 7.41 0.18 6.7C0.24 5.98 0.37 5.36 0.66 4.79C1.12 3.87 1.87 3.12 2.79 2.66C3.36 2.37 3.98 2.24 4.7 2.18C5.41 2.12 6.29 2.13 7.4 2.13H16.6ZM7.4 3.88C6.27 3.88 5.47 3.88 4.84 3.93C4.23 3.98 3.86 4.07 3.58 4.22C2.99 4.52 2.52 4.99 2.22 5.58C2.07 5.86 1.98 6.23 1.93 6.84C1.88 7.47 1.88 8.27 1.88 9.4V14.6C1.88 15.73 1.88 16.53 1.93 17.16C1.98 17.77 2.07 18.14 2.22 18.42C2.52 19.01 2.99 19.48 3.58 19.78C3.86 19.93 4.23 20.02 4.84 20.07C5.47 20.12 6.27 20.13 7.4 20.13H16.6C17.73 20.13 18.53 20.12 19.16 20.07C19.77 20.02 20.14 19.93 20.42 19.78C21.01 19.48 21.48 19.01 21.78 18.42C21.93 18.14 22.02 17.77 22.07 17.16C22.12 16.53 22.13 15.73 22.13 14.6V9.4C22.13 8.27 22.12 7.47 22.07 6.84C22.02 6.23 21.93 5.86 21.78 5.58C21.48 4.99 21.01 4.52 20.42 4.22C20.14 4.07 19.77 3.98 19.16 3.93C18.53 3.88 17.73 3.88 16.6 3.88H7.4Z"></path></svg></span>';
  const PANEL_RESIZE = '<span class="preview-panel-resize" data-panel-resize role="separator" aria-orientation="vertical" title="拖动调整宽度 · 双击复位"></span>';
  let sidePanelW = 0; // 0 = CSS default; remembered across panels for this session
  function applyPanelW(panel, w) {
    if (!w) return;
    panel.style.width = w + 'px';
    panel.style.flexBasis = w + 'px';
    document.documentElement.style.setProperty('--preview-right-w', w + 'px');
  }
  function bindPanelChrome(panel, { onMaximize } = {}) {
    applyPanelW(panel, sidePanelW);
    panel.querySelectorAll('[data-panel-maximize]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const max = panel.classList.toggle('preview-panel-max');
        document.documentElement.classList.toggle('preview-panel-max', max);
        btn.setAttribute('aria-label', max ? '还原面板宽度' : '最大化');
        btn.title = max ? '还原面板宽度' : '全屏显示';
        if (!max) applyPanelW(panel, sidePanelW);
        else document.documentElement.style.setProperty('--preview-right-w', '0px');
      });
    });
    const handle = panel.querySelector('[data-panel-resize]');
    if (!handle) return;
    handle.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      handle.dataset.dragging = '1';
      const startX = e.clientX, startW = panel.getBoundingClientRect().width;
      const move = (ev) => {
        const w = Math.round(Math.min(Math.max(startW + (startX - ev.clientX), 380), Math.min(1200, innerWidth - 380)));
        applyPanelW(panel, w);
      };
      const up = () => {
        delete handle.dataset.dragging;
        window.removeEventListener('pointermove', move);
        window.removeEventListener('pointerup', up);
        sidePanelW = Math.round(panel.getBoundingClientRect().width);
      };
      window.addEventListener('pointermove', move);
      window.addEventListener('pointerup', up);
    });
    handle.addEventListener('dblclick', () => {
      sidePanelW = 0;
      panel.style.width = '';
      panel.style.flexBasis = '';
      document.documentElement.style.removeProperty('--preview-right-w');
      panel.classList.remove('preview-panel-max');
      document.documentElement.classList.remove('preview-panel-max');
    });
  }

  function bindRouteHeaderActions(container, key) {
    container.querySelectorAll('[data-route-action]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const action = btn.getAttribute('data-route-action');
        if (action === 'feed-filter') {
          floatMenu(btn, [
            { label: '全部动态', action: () => toast('显示全部动态（预览）') },
            { label: '仅项目', action: () => toast('已筛选：项目（预览）') },
            { label: '仅学习', action: () => toast('已筛选：学习（预览）') },
          ]);
        } else if (action === 'goals-options') {
          floatMenu(btn, [
            { label: '管理分类', action: () => toast('管理目标分类（预览）') },
            { label: '按截止时间排序', action: () => toast('已排序（预览）') },
          ]);
        } else if (action === 'library-select') toast('选择模式（预览）');
        else if (action === 'library-sort') {
          floatMenu(btn, [
            { label: '最近更新', action: () => toast('按最近更新排序（预览）') },
            { label: '按名称排序', action: () => toast('按名称排序（预览）') },
            { label: '按创建时间', action: () => toast('按创建时间排序（预览）') },
          ]);
        } else if (action === 'library-create') toast('创建空间（预览）');
      });
    });
    container.querySelectorAll('[data-route-side-toggle]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const k = viewKey || key;
        if (k && k !== 'library') openSidePagePanel(k);
      });
    });
    container.querySelectorAll('[data-route-maximize]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const k = sidePageKey || key;
        closeSidePagePanel();
        if (k) showPage(k);
      });
    });
  }

  function showPage(key) {
    if (!chatColumn) return;
    const rp = RoutePages?.[key];
    if (!rp) return;
    closeSidePagePanel();
    if (!viewEl) {
      viewEl = document.createElement('div');
      viewEl.className = 'preview-view absolute inset-0 z-20 overflow-hidden bg-bg-primary';
      viewEl.id = 'preview-page-view';
      chatColumn.appendChild(viewEl);
    }
    viewKey = key;
    const isLib = key === 'library';
    viewEl.innerHTML = `<div class="group/scroller flex flex-col overflow-hidden relative z-0 scrollbar-hide hatch-scrollbar-overlay overflow-y-auto overscroll-y-contain min-h-0 flex-1 h-full" data-scrolltracepolicy="hatch.${key}.scroll"><div class="flex flex-col relative grow-1">${rp.sideToggle ? RoutePages._routeToggleBtn() : ''}${rp.sideToggle ? '<div class="shrink-0" style="height:32px" aria-hidden="true"></div>' : ''}${RoutePages._fullHeader(rp.title, rp.headerRight, rp.maxWidth)}${isLib ? '<div class="shrink-0" style="height:32px" aria-hidden="true"></div>' : ''}<div class="px-4 md:px-16 ${isLib ? 'pt-2' : 'pt-2 pb-8 md:pb-10'}">${isLib ? rp.body() : `<div class="mx-auto flex w-full max-w-[768px] flex-col">${rp.body()}</div>`}</div></div></div>`;
    viewEl.hidden = false;
    document.documentElement.classList.add('preview-view-open');
    if (!isLib) document.documentElement.classList.add('preview-route-page');
    else document.documentElement.classList.remove('preview-route-page');
    rp.bind(viewEl, routeApi);
    bindRouteHeaderActions(viewEl, key);
  }

  // ---- search floating palette ----
  let searchOverlay = null;
  const SEARCH_RECENT = [
    ['main', '主聊天', 'Muse Enhance 使用说明书：封面、目录与 30 秒上手', '刚刚'],
    ['theme', '01 · 主题与背景', '9 套双模主题、背景画布与遮罩', '刚刚'],
    ['bubble', '02 · 气泡与毛玻璃', '两侧布局、4 种质感与玻璃参数', '5 分钟前'],
    ['typo', '03 · 字体与排版', '字体方案、阅读间距与基础视觉增强', '10 分钟前'],
    ['markdown', '04 · Markdown 风格', 'Phycat 标题、高亮、Callout 与表格', '15 分钟前'],
    ['code', '05 · 代码块与文件', '代码块顶栏、自动折叠与文件预览', '30 分钟前'],
    ['layout', '06 · 布局与面板', '聊天列宽、Timeline 与侧边面板材质', '45 分钟前'],
    ['settings', '07 · 设置与效率', '设置分栏、备份分享与自动审批', '1 小时前'],
    ['mobile', '08 · 手机端与排错', '手机端适配、常见问题与隐私', '1 小时前'],
    ['report', '场景·项目周报', '真实工作场景：进展、风险与下周计划', '2 小时前'],
    ['travel', '场景·旅行规划', '真实生活场景：行程、预算与雨天备选', '2 小时前'],
    ['notes', '场景·读书笔记', '真实学习场景：核心观点、摘录与行动', '3 小时前'],
    ['prompt-callout', '提示词·Callout 模板', '可直接复制的 Callout 与结构化回复提示词', '3 小时前'],
    ['prompt-md', '提示词·MD 排版模板', '会议纪要、读书笔记与代码讲解提示词', '昨天'],
  ];
  function closeSearchPalette() {
    if (searchOverlay) { searchOverlay.remove(); searchOverlay = null; }
  }
  function openSearchPalette() {
    if (searchOverlay) { searchOverlay.querySelector('input')?.focus(); return; }
    searchOverlay = document.createElement('div');
    searchOverlay.className = 'preview-search-overlay';
    searchOverlay.setAttribute('role', 'dialog');
    searchOverlay.setAttribute('aria-modal', 'true');
    searchOverlay.setAttribute('aria-label', '搜索');
    searchOverlay.innerHTML = `<div class="preview-search-palette">
      <div class="preview-search-row"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" width="18" height="18"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg><input type="search" placeholder="搜索" aria-label="搜索" autocomplete="off"><button type="button" class="preview-icon-btn" aria-label="关闭搜索" data-search-close><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" width="15" height="15"><path d="m6 6 12 12M18 6 6 18"/></svg></button></div>
      <div class="preview-search-list"><div class="preview-search-label">最近访问</div><div class="preview-search-rows"></div></div>
    </div>`;
    document.body.appendChild(searchOverlay);
    const input = searchOverlay.querySelector('input');
    const label = searchOverlay.querySelector('.preview-search-label');
    const rowsEl = searchOverlay.querySelector('.preview-search-rows');
    const draw = (q = '') => {
      const query = q.trim().toLowerCase();
      const rows = SEARCH_RECENT.filter(([, title, sub]) => !query || (title + ' ' + sub).toLowerCase().includes(query));
      label.textContent = query ? '搜索结果' : '最近访问';
      rowsEl.innerHTML = rows.length ? rows.map(([key, title, sub, time]) => `<button type="button" class="preview-search-item-row" data-conv="${key}"><span class="preview-search-item-icon" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" width="15" height="15"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg></span><span class="preview-search-item-main"><span class="preview-search-item-title">${title}</span><span class="preview-search-item-sub">${sub}</span></span><span class="preview-search-item-time">${time}</span></button>`).join('') : '<div class="py-8 text-center text-footnote text-text-secondary">没有找到匹配的对话</div>';
    };
    draw();
    input.addEventListener('input', () => draw(input.value));
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        const first = rowsEl.querySelector('[data-conv]');
        if (first) { closeSearchPalette(); renderConversation(first.dataset.conv); }
      }
    });
    rowsEl.addEventListener('click', (e) => {
      const row = e.target instanceof Element ? e.target.closest('[data-conv]') : null;
      if (row) { closeSearchPalette(); renderConversation(row.dataset.conv); }
    });
    searchOverlay.querySelector('[data-search-close]')?.addEventListener('click', closeSearchPalette);
    searchOverlay.addEventListener('click', (e) => { if (e.target === searchOverlay) closeSearchPalette(); });
    setTimeout(() => input.focus(), 20);
  }

  // ---- sidebar collapse / pin / archived ----
  let sidebarPinned = true, sidebarCollapsed = false, archivedVisible = false;
  function setSidebarCollapsed(v) {
    sidebarCollapsed = !!v;
    document.documentElement.classList.toggle('preview-sidebar-collapsed', sidebarCollapsed);
  }
  let archivedSection = null;
  function ensureArchivedSection() {
    if (archivedSection) return archivedSection;
    const list = $('[data-testid="hatch-side-chats-panel-content"] .group\\/scroller > .flex.flex-col.relative.grow-1');
    if (!list) return null;
    archivedSection = document.createElement('section');
    archivedSection.className = 'preview-archived-section flex flex-col';
    archivedSection.hidden = true;
    archivedSection.innerHTML = `<div class="group/nav-section flex w-full items-center"><h3 class="flex min-w-0 flex-1"><div class="flex h-9 min-w-0 flex-1 items-center gap-1 rounded-full px-2.5"><span class="text-subheadline-medium text-text-secondary truncate">已归档</span></div></h3></div><div class="flex flex-col gap-px">${['归档·旧项目记录', '归档·课程笔记'].map((t) => `<div data-testid="hatch-thread-row" role="button" tabindex="0" class="group/nav-row relative flex h-9 w-full shrink-0 items-center gap-0.5 rounded-12 px-2 text-start cursor-pointer hover:bg-fill-secondary-elevated/50 pe-1" draggable="false"><div class="min-w-0 flex-1 px-1"><p class="text-text-primary flex items-center gap-1 truncate text-subheadline"><span class="min-w-0 flex-1 truncate" title="${t}">${t}</span></p></div></div>`).join('')}</div>`;
    list.appendChild(archivedSection);
    archivedSection.querySelectorAll('[data-testid="hatch-thread-row"]').forEach((row) => row.addEventListener('click', () => toast('已归档对话（预览）')));
    return archivedSection;
  }
  function openSidebarOptions(anchor) {
    closeFloatMenu();
    const menu = document.createElement('div');
    menu.className = 'preview-float-menu bg-fill-blur-thick backdrop-blur-elevation-03 text-text-primary shadow-blur-elevation-03 z-[70] min-w-56 overflow-hidden rounded-16 p-1.5';
    menu.setAttribute('role', 'menu');
    const itemCls = 'focus-visible:outline-none hover:bg-fill-secondary-elevated relative flex cursor-pointer select-none items-center gap-0.5 rounded-12 px-2 py-1.5 text-text-primary text-subheadline';
    const checkSvg = '<svg viewBox="0 0 24 24" fill="currentColor" width="18" height="18"><path d="M19.8 3.98C20.09 3.59 20.63 3.51 21.02 3.8C21.41 4.08 21.49 4.63 21.2 5.02L9.7 20.52C9.55 20.74 9.3 20.86 9.03 20.87C8.77 20.88 8.51 20.77 8.34 20.57L2.34 13.57C2.02 13.2 2.06 12.65 2.43 12.34C2.8 12.02 3.35 12.06 3.66 12.43L8.95 18.6L19.8 3.98Z"/></svg>';
    const mk = (html, action) => { const el = document.createElement('div'); el.className = itemCls; el.innerHTML = html; el.addEventListener('click', (e) => { e.stopPropagation(); closeFloatMenu(); action(); }); menu.appendChild(el); return el; };
    const pin = document.createElement('div');
    pin.setAttribute('role', 'menuitemcheckbox');
    pin.setAttribute('aria-checked', String(sidebarPinned));
    pin.className = 'focus-visible:outline-none hover:bg-fill-secondary-elevated relative flex cursor-pointer select-none items-start gap-0.5 rounded-12 px-2 py-1.5 text-text-primary';
    pin.innerHTML = `<div class="flex w-6 shrink-0 items-center justify-center"><span class="inline-flex shrink-0 items-center justify-center" style="width:24px;height:24px">${sidebarPinned ? checkSvg : ''}</span></div><div class="flex flex-col gap-0.5 px-1"><div class="text-subheadline flex min-h-6 items-center">保持显示聊天面板</div></div>`;
    pin.addEventListener('click', (e) => { e.stopPropagation(); sidebarPinned = !sidebarPinned; closeFloatMenu(); if (!sidebarPinned && sidePagePanel) setSidebarCollapsed(true); });
    menu.appendChild(pin);
    const sep = document.createElement('div');
    sep.setAttribute('role', 'separator');
    sep.className = 'bg-fill-divider mx-2 my-1.5 h-[0.5px]';
    menu.appendChild(sep);
    mk(`<span class="flex-1">${sidebarCollapsed ? '展开左侧面板' : '收起左侧面板'}</span>`, () => { sideAutoCollapsed = false; setSidebarCollapsed(!sidebarCollapsed); });
    mk(`<span class="flex-1">显示已归档的聊天</span>`, () => {
      archivedVisible = !archivedVisible;
      const sec = ensureArchivedSection();
      if (sec) sec.hidden = !archivedVisible;
    });
    document.body.appendChild(menu);
    const ar = anchor.getBoundingClientRect();
    const mw = menu.offsetWidth, mh = menu.offsetHeight;
    let x = Math.max(8, ar.right - mw), y = ar.bottom + 6;
    if (y + mh > innerHeight - 8) y = Math.max(8, ar.top - mh - 6);
    menu.style.left = x + 'px';
    menu.style.top = y + 'px';
    openMenuEl = menu;
    const onDoc = (e) => {
      if (e.target instanceof Element && (menu.contains(e.target) || anchor.contains(e.target))) return;
      closeFloatMenu();
    };
    setTimeout(() => document.addEventListener('click', onDoc), 0);
    menuCleanup = () => document.removeEventListener('click', onDoc);
  }
  // sidebar options button
  $('[data-testid="hatch-side-chats-options"]')?.addEventListener('click', (e) => {
    e.stopPropagation();
    openSidebarOptions(e.currentTarget);
  });

  // ---- right-side page panels (feed / ideas / goals on wide screens) ----
  let sidePagePanel = null, sidePageKey = '', sideAutoCollapsed = false;
  const WIDE_SIDE_PAGE = 1100;
  function closeSidePagePanel() {
    if (sidePagePanel) sidePagePanel.remove();
    sidePagePanel = null;
    sidePageKey = '';
    document.documentElement.classList.remove('preview-side-page-open');
    document.documentElement.classList.remove('preview-route-page');
    document.documentElement.classList.remove('preview-panel-max');
    document.documentElement.style.removeProperty('--preview-right-w');
    if (sideAutoCollapsed && sidebarPinned) setSidebarCollapsed(false);
    sideAutoCollapsed = false;
  }
  function openSidePagePanel(key) {
    if (!mainRow) return;
    const rp = RoutePages?.[key];
    if (!rp) return;
    closeStatusPanel();
    closeFilePreview();
    closeView();
    if ((!sidebarPinned || innerWidth < 1300) && !sidebarCollapsed) {
      setSidebarCollapsed(true);
      sideAutoCollapsed = true;
    }
    if (sidePagePanel) sidePagePanel.remove();
    sidePageKey = key;
    sidePagePanel = document.createElement('div');
    sidePagePanel.className = 'preview-side-page-panel pointer-events-auto relative z-10 flex min-w-0 shrink-0 flex-col border-s border-fill-divider bg-bg-primary';
    sidePagePanel.id = 'preview-side-page-panel';
    sidePagePanel.innerHTML = `<button type="button" class="preview-panel-pin inline-flex cursor-pointer items-center justify-center rounded-full select-none size-9 hover:enabled:bg-fill-secondary-elevated text-text-secondary" aria-label="最大化" title="全屏显示" data-route-maximize>${PANEL_PIN_SVG}</button><header class="sticky top-0 z-20 shrink-0" style="height:60px"><div class="hatch-route-header-bg border-fill-divider pointer-events-none absolute inset-0 border-b opacity-0 will-change-[opacity] bg-bg-primary" aria-hidden="true"></div><div class="relative h-full px-4 md:px-16" style="padding-inline-start:64px"><div class="flex h-full w-full items-center justify-between gap-3 mx-auto max-w-[768px]" data-testid="hatch-route-header-content"><div class="flex min-w-0 flex-1 items-center gap-2"><h1 class="text-lg-title-3-emphasized text-text-primary truncate">${rp.title}</h1></div><div class="flex shrink-0 items-center gap-2">${rp.headerRight}</div></div></div></header>${PANEL_RESIZE}<div class="group/scroller flex flex-col overflow-hidden relative z-0 scrollbar-hide hatch-scrollbar-overlay overflow-y-auto overscroll-y-contain min-h-0 flex-1"><div class="px-4 md:px-16 pt-2 pb-8"><div class="mx-auto flex w-full max-w-[768px] flex-col">${rp.body()}</div></div></div>`;
    mainRow.appendChild(sidePagePanel);
    rp.bind(sidePagePanel, routeApi);
    bindRouteHeaderActions(sidePagePanel, key);
    bindPanelChrome(sidePagePanel);
    document.documentElement.classList.add('preview-side-page-open');
    if (key !== 'library') document.documentElement.classList.add('preview-route-page');
  }
  // collapsed-sidebar header controls, as in Muse: "返回主聊天" (side chats only) + chat switcher pill
  $('#preview-chat-back button')?.addEventListener('click', () => { renderConversation('main'); });
  $('#preview-leading-controls [data-testid="hatch-chat-switcher-trigger"]')?.addEventListener('click', () => { sideAutoCollapsed = false; setSidebarCollapsed(false); });
  syncLeadingControls();

  function dockIconOf(el) {
    return el?.querySelector('.dock-system-icon') || el?.querySelector('span.rounded-full') || el?.querySelector('[data-hatch-dock-artifact-icon-surface]');
  }
  function setDockActive(el) {
    $$('[data-testid^="hatch-nav-"]').forEach((n) => {
      const icon = dockIconOf(n);
      if (icon) { icon.removeAttribute('data-active'); icon.classList.remove('bg-fill-secondary'); }
    });
    const icon = dockIconOf(el);
    if (icon) { icon.setAttribute('data-active', 'true'); icon.classList.add('bg-fill-secondary'); }
  }
  chatNav?.addEventListener('click', (e) => {
    e.preventDefault();
    setDockActive(chatNav);
    closeView();
    closeSidePagePanel();
    closeSearchPalette();
    setSidebarOpen(false);
  });
  searchNav?.addEventListener('click', () => {
    setDockActive(searchNav);
    openSearchPalette();
  });
  const systemNavMap = {
    'hatch-nav-system-item-66656564': 'feed',
    'hatch-nav-system-item-6964656173': 'ideas',
    'hatch-nav-system-item-676f616c73': 'goals',
    'hatch-nav-system-item-6c696272617279': 'library',
  };
  $$('[data-testid^="hatch-nav-system-item-"]').forEach((el) => {
    el.addEventListener('click', () => {
      const key = systemNavMap[el.getAttribute('data-testid')];
      if (!key) return;
      if (key === 'library') {
        closeSidePagePanel();
        showPage('library');
        setDockActive(el);
        return;
      }
      if (innerWidth >= WIDE_SIDE_PAGE) {
        if (sidePageKey === key && sidePagePanel) { closeSidePagePanel(); setDockActive(chatNav); }
        else { openSidePagePanel(key); setDockActive(el); }
      } else {
        closeSidePagePanel();
        showPage(key);
        setDockActive(el);
      }
    });
  });
  const spaceConvMap = { 'space:markdown-handbook': 'markdown', 'space:code-snippets': 'code', 'space:design-review': 'design', 'space:english-reading': 'english', 'space:weekly-plan': 'weekend' };
  $$('[data-hatch-dock-rail-row^="space:"]').forEach((item) => {
    item.addEventListener('click', () => {
      const key = spaceConvMap[item.getAttribute('data-hatch-dock-rail-row')];
      if (key) { setDockActive(chatNav); renderConversation(key); }
      else { toast('该空间暂无示例对话（预览）'); }
    });
  });
  $('[data-testid="hatch-nav-create-space"]')?.addEventListener('click', () => {
    const rail = $('[data-testid="hatch-spaces-dock-rail"]');
    const create = $('[data-testid="hatch-dock-create-space"]');
    const item = document.createElement('div');
    item.className = 'hatch-dock-reveal-item';
    item.setAttribute('data-hatch-dock-rail-row', 'space:new-' + Date.now());
    item.innerHTML = `<div class="group/dock-item relative"><div role="button" tabindex="0" class="group text-text-primary relative flex items-center text-start whitespace-nowrap cursor-pointer w-full justify-center p-0" style="min-height:35px;padding-block:5px;"><span data-hatch-dock-artifact-icon-surface="true" class="relative flex shrink-0 items-center justify-center rounded-full" style="width:35px;height:35px;"><span data-hatch-dock-artifact-icon-content="true" class="motion-safe:transition-transform"><div class="relative shrink-0" style="width:19px;height:19px;"><div class="space-icon flex items-center justify-center" style="width:19px;height:19px;"><svg viewBox="0 0 24 24" fill="none" stroke="#7c3aed" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" width="19" height="19" style="background:#f3e8ff;border-radius:5px;padding:2px;box-sizing:border-box"><path d="M4 7a2 2 0 0 1 2-2h4l2 2h6a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V7Z"/></svg></div></div></span></span></div></div>`;
    rail?.insertBefore(item, create);
    item.addEventListener('click', () => toast('新空间已创建（预览）'));
    toast('已创建空间（预览）');
  });
  $('button[aria-label="下载Muse应用"]')?.addEventListener('click', () => toast('Muse 桌面应用（预览占位）'));
  $('button[aria-label="通话"]')?.addEventListener('click', openCall);

  // ---- call overlay ----
  let callEl = null;
  function openCall() {
    if (callEl) { callEl.remove(); callEl = null; toast('已结束通话'); return; }
    callEl = document.createElement('div');
    callEl.className = 'preview-call fixed left-1/2 top-4 z-[80] -translate-x-1/2';
    callEl.innerHTML = `<div class="flex items-center gap-3 rounded-full bg-fill-blur-thick px-4 py-2 shadow-blur-elevation-03 backdrop-blur-elevation-03 border border-[var(--fill-divider)]"><span class="size-2 rounded-full bg-[var(--text-success)] animate-pulse"></span><span class="text-subheadline-medium text-text-primary">正在与 Muse 通话…</span><button type="button" class="rounded-full bg-[var(--hatch-destructive-action-background)] px-3 py-1 text-caption-1-emphasized text-white" id="preview-end-call">结束通话</button></div>`;
    document.body.appendChild(callEl);
    callEl.querySelector('#preview-end-call').addEventListener('click', () => { callEl.remove(); callEl = null; toast('已结束通话'); });
  }

  // ---- settings menu ----
  const dockSettings = $('#preview-dock-settings');
  const menu = $('#preview-settings-menu');
  const closeMenu = () => {
    if (!menu) return;
    menu.hidden = true;
    dockSettings?.setAttribute('aria-expanded', 'false');
    dockSettings?.setAttribute('data-state', 'closed');
  };
  const openMenu = () => {
    if (!menu) return;
    menu.hidden = false;
    dockSettings?.setAttribute('aria-expanded', 'true');
    dockSettings?.setAttribute('data-state', 'open');
  };
  dockSettings?.addEventListener('click', (e) => { e.stopPropagation(); if (menu?.hidden) openMenu(); else closeMenu(); });
  menu?.addEventListener('click', (e) => {
    const item = e.target instanceof Element ? e.target.closest('[role="menuitem"]') : null;
    if (!item) return;
    const text = item.textContent.trim();
    closeMenu();
    if (item.id === 'preview-open-settings' || text.includes('设置')) openSettings();
    else if (text.includes('键盘快捷键')) openShortcuts();
    else if (text.includes('下载应用')) toast('Muse 桌面应用（预览占位）');
    else if (text.includes('报告问题')) toast('已打开问题反馈（预览占位）');
  });

  // ---- shortcuts dialog ----
  let shortcutsEl = null;
  function openShortcuts() {
    if (shortcutsEl) return;
    shortcutsEl = document.createElement('div');
    shortcutsEl.className = 'preview-shortcuts fixed inset-0 z-[75] flex items-center justify-center';
    shortcutsEl.innerHTML = `<div class="absolute inset-0 bg-[var(--fill-dialog-overlay)]" data-close></div><div role="dialog" aria-modal="true" aria-label="键盘快捷键" class="relative z-10 w-[min(520px,calc(100vw-32px))] rounded-24 bg-bg-primary p-5 shadow-blur-elevation-03 border border-[var(--fill-divider)]"><div class="flex items-center justify-between"><h2 class="text-title-3-emphasized text-text-primary">键盘快捷键</h2><button type="button" class="preview-icon-btn" aria-label="关闭" data-close><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" width="16" height="16"><path d="m6 6 12 12M18 6 6 18"/></svg></button></div><div class="mt-4 grid gap-2 text-subheadline">${[['打开美化设置', 'Alt + ,'], ['聊天宽度', 'Alt + W'], ['提问目录', 'Alt + T'], ['外观主题', 'Alt + B'], ['气泡材质', 'Alt + M'], ['字体排版', 'Alt + F'], ['MD风格', 'Alt + P'], ['设置', 'Ctrl + ,']].map(([a, b]) => `<div class="flex items-center justify-between rounded-12 px-3 py-2 hover:bg-fill-secondary-elevated"><span class="text-text-primary">${a}</span><kbd class="rounded-6 bg-fill-secondary px-2 py-1 text-caption-1-emphasized text-text-secondary">${b}</kbd></div>`).join('')}</div></div>`;
    document.body.appendChild(shortcutsEl);
    shortcutsEl.addEventListener('click', (e) => {
      if (e.target instanceof Element && e.target.closest('[data-close]')) { shortcutsEl.remove(); shortcutsEl = null; }
    });
  }

  // ---- native settings dialog ----
  const dialogRoot = $('#preview-dialog-root');
  const dialog = $('#preview-settings-dialog');
  const settingsContent = dialog?.querySelector('.border-fill-divider.border-s');
  const settingsScroller = settingsContent?.querySelector(':scope > .group\\/scroller');
  const settingsBody = settingsScroller?.querySelector('.flex.flex-col.relative.grow-1');

  function settingsTabHtml(label) {
    const card = (title, sub, extra = '') => `<div class="rounded-16 border border-[var(--fill-divider)] bg-fill-primary p-4 ${extra}"><div class="text-subheadline-medium text-text-primary">${title}</div><div class="mt-0.5 text-footnote text-text-secondary">${sub}</div></div>`;
    const head = (t) => `<h2 class="text-subheadline-emphasized text-text-secondary mb-1.5">${t}</h2>`;
    if (label === '通用') {
      return `<div class="z-10 hidden md:block"><div class="relative z-10 flex shrink-0 items-center h-15 pe-6 ps-6"></div></div><div class="space-y-6 pb-4 md:px-6">
        <div class="flex flex-col gap-2">${card('Muse 账户', '预览页静态数据')}</div>
        ${head('使用情况')}<div class="flex flex-col gap-2"><div class="rounded-16 border border-[var(--fill-divider)] bg-fill-primary p-4"><div class="flex items-center justify-between"><span class="text-subheadline-medium text-text-primary">当前套餐</span><span class="text-footnote text-text-secondary">预览模式</span></div><div class="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-fill-secondary"><div class="h-full w-1/3 rounded-full bg-hatch-accent"></div></div></div></div>
        ${head('外观')}<div class="flex flex-col gap-2"><div class="flex items-center justify-between rounded-16 border border-[var(--fill-divider)] bg-fill-primary p-4"><div><div class="text-subheadline-medium text-text-primary">主题</div><div class="mt-0.5 text-footnote text-text-secondary">同步切换预览页面与美化主题的亮暗</div></div><div class="flex gap-1 rounded-full bg-fill-secondary p-1 text-caption-1"><button type="button" data-preview-theme="light" class="rounded-full px-2.5 py-1 ${document.documentElement.classList.contains('dark') ? 'text-text-secondary' : 'bg-fill-primary text-text-primary shadow-sm'}">浅色</button><button type="button" data-preview-theme="dark" class="rounded-full px-2.5 py-1 ${document.documentElement.classList.contains('dark') ? 'bg-fill-primary text-text-primary shadow-sm' : 'text-text-secondary'}">深色</button></div></div>${card('界面语言', '简体中文')}</div>
      </div>`;
    }
    const map = {
      '浏览器': ['浏览器', [['默认浏览器行为', '在新标签页中打开外部链接'], ['扩展程序', '管理浏览器扩展与连接状态'], ['下载位置', '每次下载前询问保存位置']]],
      '连接器': ['连接器', [['Gmail', '读取邮件摘要与发送草稿'], ['Google 日历', '查看日程并创建提醒'], ['Notion', '搜索页面与同步笔记'], ['GitHub', '查看仓库、Issue 与 Pull Request']]],
      '钱包': ['钱包', [['当前余额', '预览账户余额：¥ 0.00'], ['支付方式', '未绑定银行卡'], ['账单记录', '暂无账单']]],
      '安全存储': ['安全存储', [['通行密钥', '已启用，用于快速登录'], ['双重验证', '已开启'], ['恢复码', '已生成并保存']]],
      '权限': ['权限', [['麦克风', '用于语音输入与通话'], ['相机', '未授权'], ['文件访问', '仅在选择文件时访问'], ['剪贴板', '用于复制回复']]],
      '消息渠道': ['消息渠道', [['桌面通知', '新回复时显示通知'], ['邮件摘要', '每天发送一次'], ['移动推送', '未绑定设备']]],
      '设备': ['设备', [['当前浏览器', 'Chrome · 桌面端'], ['已登录设备', '共 1 台设备'], ['退出其他设备', '移除其他设备的登录状态']]],
      '数据控制': ['数据控制', [['导出数据', '导出对话与设置副本'], ['清理缓存', '清除本地临时文件'], ['删除账户', '永久删除账户与数据']]],
      '声音和虚拟形象': ['声音和虚拟形象', [['虚拟形象', '经典 Muse 形象'], ['语音', '默认音色'], ['自动播放语音', '仅通话时开启']]],
      '帮助与支持': ['帮助与支持', [['帮助中心', '查看使用教程与常见问题'], ['反馈问题', '告诉我们哪里需要改进'], ['快捷键', '查看全部键盘快捷键']]],
      '法律信息': ['法律信息', [['服务条款', '查看 Muse 服务条款'], ['隐私政策', '查看数据如何被使用'], ['开源许可', '查看第三方组件许可']]],
      '退出': ['退出', [['退出登录', '退出当前 Muse 账户']]],
    };
    const [title, rows] = map[label] || [label, [['设置项', '预览占位内容']]];
    return `<div class="z-10 hidden md:block"><div class="relative z-10 flex shrink-0 items-center h-15 pe-6 ps-6"><h2 class="text-title-3-emphasized text-text-primary">${title}</h2></div></div><div class="space-y-6 pb-4 md:px-6"><div class="flex flex-col gap-2">${rows.map(([a, b]) => card(a, b)).join('')}</div></div>`;
  }

  function renderSettingsTab(label) {
    if (!settingsBody) return;
    settingsBody.innerHTML = settingsTabHtml(label);
    settingsScroller.scrollTop = 0;
  }

  const openSettings = () => {
    if (!dialogRoot) return;
    closeMenu();
    // First open upgrades the static 通用 page to the live one, so the theme toggle and card
    // contents always match the generated markup and the current light/dark state.
    if (dialog && !dialog.querySelector('[data-preview-theme]')) renderSettingsTab('通用');
    dialogRoot.hidden = false;
    dialog?.setAttribute('data-state', 'open');
    $('#preview-settings-close')?.focus({ preventScroll: true });
  };
  const closeSettings = () => {
    // With the beautify panel active inside the dialog, exit it first so nav selection, embed and
    // trigger state all unwind; its close path is idempotent, and this dialog hides either way.
    const nav = document.getElementById('mcb-native-nav-btn');
    if (nav?.classList.contains('is-active')) document.getElementById('mcb-v2-close')?.click();
    exitSettingsDrill();
    if (!dialogRoot) return;
    dialogRoot.hidden = true;
    dialog?.setAttribute('data-state', 'closed');
  };
  $('#preview-open-settings')?.addEventListener('click', (e) => { e.stopPropagation(); openSettings(); });
  $('#preview-settings-close')?.addEventListener('click', closeSettings);
  dialogRoot?.querySelector('[data-slot="dialog-overlay"]')?.addEventListener('click', closeSettings);
  $$('#preview-settings-dialog button[data-active]').forEach((b) => {
    b.addEventListener('click', () => {
      const label = b.textContent.trim();
      if (label === '退出') { toast('退出登录（预览占位）'); return; }
      $$('#preview-settings-dialog button[data-active]').forEach((x) => x.setAttribute('data-active', 'false'));
      b.setAttribute('data-active', 'true');
      renderSettingsTab(label);
    });
  });
  dialog?.addEventListener('click', (e) => {
    const t = e.target instanceof Element ? e.target.closest('[data-preview-theme]') : null;
    if (!t) return;
    const dark = t.getAttribute('data-preview-theme') === 'dark';
    setTheme(dark);
    // Keep the beautify theme in the same tone (its light/dark slot, Phycat palette and accent follow),
    // so the panel's 主题明暗 row always agrees with the page toggle.
    document.querySelector(`#mcb-theme-mode-seg button[data-theme-mode="${dark ? 'dark' : 'light'}"]`)?.click();
    renderSettingsTab('通用');
  });

  // ---- right file preview panel ----
  let filePanel = null;
  const FILE_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" width="18" height="18"><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5"/><path d="M9 13h6M9 17h4"/></svg>';
  const fDoc = (...blocks) => `<div class="ur-sm flex flex-col gap-5">${blocks.join('')}</div>`;
  const fTitle = (t) => `<h1 class="mt-2 mb-2 font-semibold text-3xl">${t}</h1>`;
  const fH2 = (t) => `<h2 class="mt-4 mb-2 font-semibold text-2xl">${t}</h2>`;
  const fH3 = (t) => `<h3 class="mt-4 mb-2 font-semibold text-xl">${t}</h3>`;
  const fP = (t) => `<p>${t}</p>`;
  const fQuote = (t) => `<blockquote class="border-muted-foreground/30 text-muted-foreground my-4 border-s-4 ps-4 italic"><p>${t}</p></blockquote>`;
  const fCo = (kind, title, text) => fQuote(`[!${kind}]${title ? ` ${title}` : ''}<br>${text}`);
  const fTable = (head, rows) => `<div class="ur-sm-table"><table><thead data-sticky-header=""><tr>${head.map((h) => `<th>${h}</th>`).join('')}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c) => `<td>${c}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
  const fUl = (items) => `<ul class="list-inside whitespace-normal [li_&]:ps-6 list-disc">${items.map((i) => `<li class="py-1 [&>p]:inline">${i}</li>`).join('')}</ul>`;
  const fOl = (items) => `<ol class="list-inside whitespace-normal [li_&]:ps-6 list-decimal">${items.map((i) => `<li class="py-1 [&>p]:inline">${i}</li>`).join('')}</ol>`;
  const FILE_CONTENT = {
    '使用说明书.md': fDoc(
      fTitle('Muse Enhance 使用说明书'),
      fCo('tip', '怎么读这份说明书', '左侧旁聊就是目录：8 个章节 + 3 个真实模拟场景 + 2 份提示词模板，每一段对话都在演示对应的美化效果。'),
      fH2('30 秒上手'),
      fOl(['打开 Muse 设置，点左栏的「<strong>美化设置</strong>」，或按 <code>Alt+,</code>。', '在「外观主题」里选一套主题，右上角切换跟随系统 / 浅色 / 深色。', '点右上角「贴边预览」，边看聊天边调参数。']),
      fH2('功能地图'),
      fTable(['章节', '旁聊标题', '你会看到什么'], [['01', '01 · 主题与背景', '9 套双模主题、背景画布与遮罩'], ['02', '02 · 气泡与毛玻璃', '两侧布局、4 种质感与玻璃参数'], ['03', '03 · 字体与排版', '字体方案、间距与基础视觉增强'], ['04', '04 · Markdown 风格', 'Phycat 标题、高亮与 15 种 Callout'], ['05', '05 · 代码块与文件', '代码块顶栏、折叠与文件预览'], ['06', '06 · 布局与面板', '列宽、Timeline 与侧边面板材质'], ['07', '07 · 设置与效率', '设置分栏、备份分享与自动审批'], ['08', '08 · 手机端与排错', '手机端适配、常见问题与隐私']]),
      fH2('常用快捷键'),
      fTable(['功能', '快捷键'], [['打开 / 关闭美化设置', '<code>Alt + ,</code>'], ['外观主题', '<code>Alt + B</code>'], ['气泡材质', '<code>Alt + M</code>'], ['字体排版', '<code>Alt + F</code>'], ['MD风格', '<code>Alt + P</code>'], ['切换聊天列宽', '<code>Alt + W</code>'], ['开关 Timeline 目录', '<code>Alt + T</code>']]),
      fQuote('先看效果，再看原理；每一章都用对话把功能演给你看。'),
    ),
    '代码块与文件手册.md': fDoc(
      fTitle('代码块与文件手册'),
      fCo('info', '适用位置', '「美化设置 → MD风格」里的代码块与文件预览 Markdown 两组设置。'),
      fH2('代码块外观'),
      fUl(['顶栏显示语言标签与行数，整合原生复制 / 下载按钮。', '默认开启 Mac 三色圆点与行号，可在设置里关闭。', '8 套高亮主题 + 自动：One Dark、Tokyo Night 昼夜、GitHub 昼夜、Catppuccin 昼夜、Nord。', '超过 40 行自动折叠，阈值可调 0–200 行；折叠不影响复制完整代码。', '长行可选自动换行，避免横向滚动。']),
      fH2('文件预览'),
      fTable(['对象', '默认尺寸'], [['聊天内文件卡', '最宽 560px，最高 420px，超出内部滚动'], ['右侧文件预览', '最宽 760px 居中，正文栏宽度可调 660–1200px'], ['Markdown 渲染', '开启「文件预览 Markdown」后套用 Phycat 排版']]),
      fP('在聊天中 ==点击文件卡==，右侧会展开预览面板；文件内容同样支持 Callout、表格与高亮。'),
      fCo('note', '可编辑预览', '可编辑状态保持零 DOM 变更，不会出现覆盖层透字问题。'),
    ),
    '排错清单.md': fDoc(
      fTitle('常见问题排错清单'),
      fCo('warning', '先确认这三件事', '脚本或扩展已启用 → 刷新页面 → Chrome 138+ 在扩展管理里打开「允许用户脚本」。'),
      fH2('常见现象与处理'),
      fTable(['现象', '解决办法'], [['页面没有变化', '确认脚本启用并刷新；检查是否与扩展版共装冲突'], ['在线字体没生效', '等待几秒联网加载，或关闭「自动加载在线 WebFont」改用本机字体'], ['主题换乱了', '外观主题 → 恢复上次外观（最近 5 次备份）'], ['自定义 CSS 出错', '网址后加 <code>?mcb-safe=1</code> 进入安全模式，再关闭「启用自定义 CSS」'], ['原生设置里没有入口', '按 <code>Alt+,</code> 或从脚本菜单打开独立设置窗']]),
      fH2('隐私与兼容'),
      fP('所有设置、自定义主题与背景图片只保存在当前设备的浏览器（localStorage 与 IndexedDB），不会上传到服务器。'),
      fCo('warning', '浏览器下限', '样式使用 color-mix()、:has()、容器查询与 dvh，建议 Safari 16.4+ / Firefox 121+ 及同期 Chromium 浏览器。'),
    ),
    '项目周报.md': fDoc(
      fTitle('项目周报 · 第 51 周'),
      fCo('success', '本周结论', '核心功能按期推进，发布准备完成度约 80%；主要风险集中在接口联调与验收时间。'),
      fH2('本周进展'),
      fTable(['模块', '进度', '状态'], [['主题与背景引擎', '已完成', '✅ 已验收'], ['气泡与毛玻璃', '已完成', '✅ 已验收'], ['文件预览 Markdown', '联调中', '🟡 等待接口'], ['移动端设置抽屉', '进行中', '🔵 完成 70%']]),
      fH2('风险与阻塞'),
      fCo('warning', '接口联调延期', '依赖的上游接口预计推迟 2 天，可能影响文件预览的验收节奏。建议先用 Mock 数据完成前端自测。'),
      fH2('下周计划'),
      fOl(['完成文件预览接口联调并补齐回归测试。', '整理发布检查清单，确认版本号为补丁号。', '在手机上复查设置面板与 Timeline 抓手的交互。']),
      fP('预留 ==半天缓冲时间==，避免周五集中验收。'),
    ),
    '旅行计划.md': fDoc(
      fTitle('杭州周末两日轻旅行'),
      fCo('tip', '节奏建议', '两天只安排一个核心片区，每天留出 2 小时自由时间；西湖景区周末人多，尽量早上出发。'),
      fH2('行程安排'),
      fTable(['时间', '安排', '备注'], [['周六上午', '西湖断桥 → 白堤 → 孤山', '建议 8:30 前到'], ['周六下午', '中国美院象山校区 / 南宋御街', '二选一，不赶路'], ['周六晚上', '河坊街吃晚饭', '步行或地铁出行'], ['周日上午', '灵隐寺 + 飞来峰', '提前预约门票'], ['周日下午', '龙井村喝茶，返回', '15:30 前返程']]),
      fH2('预算参考'),
      fTable(['项目', '预估'], [['住宿（1 晚）', '¥450–650'], ['餐饮', '¥300'], ['门票与交通', '¥220'], ['合计', '¥970–1170 / 人']]),
      fCo('warning', '雨天备选', '如果下雨，把西湖步行换成浙江省博物馆 + 中国丝绸博物馆，晚上改看西湖音乐喷泉（视天气开放）。'),
      fH2('出发清单'),
      fUl(['身份证、充电宝、雨伞', '提前预约灵隐寺门票', '确认酒店入住时间', '下载离线地图']),
    ),
    '读书笔记.md': fDoc(
      fTitle('《原则》读书笔记'),
      fCo('info', '一句话总结', '把生活和工作中遇到的问题，写成可复用的原则，并不断用结果检验和更新它。'),
      fH2('核心观点'),
      fOl(['<strong>痛苦 + 反思 = 进步</strong>：遇到挫折时先问「这件事教会了我什么」。', '<strong>极度求真与极度透明</strong>：让问题尽早暴露。', '<strong>创意择优</strong>：决策时看观点的可信度，而不是职位高低。', '<strong>把原则写下来</strong>：重复出现的问题值得沉淀成检查清单。']),
      fH2('书中摘录'),
      fQuote('我们无法预测未来，但可以让自己在遇到各种情况时，有一套更好的应对方式。'),
      fH2('立刻能用的行动'),
      fUl(['每周日花 20 分钟复盘一次：本周最大的问题是什么？', '把重复犯的错误写成一条检查项', '做重要决定前，先写下判断依据和可信度', '一个月后回看，更新已经过时的原则']),
    ),
    'Callout提示词汇总.md': fDoc(
      fTitle('Callout 提示词汇总'),
      fCo('tip', '怎么用', '把下面的提示词粘贴到对话开头，或保存为常用指令，AI 就会按结构化 Markdown 回复。'),
      fH2('四种常用 Callout'),
      fTable(['写法', '适合内容'], [['<code>&gt; [!tip]</code>', '关键提示、结论先行'], ['<code>&gt; [!warning]</code>', '风险与前置条件'], ['<code>&gt; [!success]</code>', '完成标准与检查通过'], ['<code>&gt; [!info]</code>', '背景说明与补充']]),
      fH2('通用 Markdown 排版提示词'),
      fCo('example', '直接复制这段', '你是一名擅长结构化表达的中文助手。请始终保持以下 Markdown 排版习惯：<br>1. 用 ## / ### 分级标题组织长回答，每节不超过 180 字。<br>2. 结论、风险、注意事项分别用 [!tip]、[!warning]、[!success]、[!info] Callout 标出。<br>3. 对比信息优先用表格呈现；步骤用有序列表；清单用任务列表。<br>4. 每段最多强调 2 处：用 **加粗** 标关键词，用 ==双等号== 标重点句。<br>5. 代码必须带语言标签，并保持可复制、可运行。'),
      fH2('周报与方案对比模板'),
      fUl(['<strong>周报</strong>：开头用 <code>[!success]</code> 写一句话结论；进展用表格（事项 | 进度 | 状态）；风险用 <code>[!warning]</code>；下周计划用有序列表并带负责人与截止时间。', '<strong>方案对比</strong>：用表格列出（方案 | 优点 | 风险 | 适用场景）；用 <code>[!tip]</code> 给出推荐与理由；用 <code>[!note]</code> 补充值得验证的假设。']),
      fCo('tip', '越具体越稳定', '明确告诉 AI 用哪几种 Callout、哪几种表格列名、每段多长，输出会稳定很多。'),
    ),
    'Markdown提示词模板.md': fDoc(
      fTitle('Markdown 提示词模板'),
      fCo('info', '适用场景', '会议纪要、读书笔记、代码讲解三套模板，每套都约定了结构、格式与 Callout 用法。'),
      fH2('会议纪要'),
      fCo('example', '模板', '请把下面的会议内容整理成纪要：<br>1. 用 ### 小标题分成结论、待办、风险。<br>2. 结论用 [!success] 标出；风险用 [!warning] 标出。<br>3. 待办用表格（事项 | 负责人 | 截止时间）。<br>4. 全文控制在 400 字以内，保留原始数字和日期。'),
      fH2('读书笔记'),
      fCo('example', '模板', '请把以下内容整理成读书笔记：<br>1. 一句话总结放在 [!info] 里。<br>2. 核心观点用有序列表，每条不超过 30 字。<br>3. 原文摘录用引用块，保留出处。<br>4. 最后列出 3 条本周就能执行的行动。'),
      fH2('代码讲解'),
      fCo('example', '模板', '请按以下结构讲解这段代码：<br>1. 先用一句话说明它解决什么问题。<br>2. 贴出关键代码块（带语言标签，只保留必要行）。<br>3. 用 [!tip] 写出最容易踩的坑，用 [!warning] 写出边界条件。<br>4. 最后给出一个最小可运行的调用示例。'),
      fCo('tip', '保存建议', '把最常用的提示词保存到 Muse 自定义指令或备忘录里，新对话开头粘一次即可。'),
    ),
  };

  function buildFilePanel(name) {
    const ext = (name.split('.').pop() || 'md').toUpperCase();
    const content = FILE_CONTENT[name] || `<div class="ur-sm flex flex-col gap-5"><h1 class="mt-2 mb-2 font-semibold text-3xl">${esc(name)}</h1><p>这是文件预览面板，展示 ${esc(name)} 的 Markdown 内容。</p></div>`;
    const el = document.createElement('div');
    el.className = 'preview-file-panel pointer-events-auto relative z-10 flex min-w-0 shrink-0 flex-col border-s border-fill-divider bg-bg-primary';
    el.id = 'preview-file-panel';
    el.setAttribute('data-preview-file-panel', 'true');
    el.innerHTML = `<button type="button" class="preview-panel-pin inline-flex cursor-pointer items-center justify-center rounded-full select-none size-9 hover:enabled:bg-fill-secondary-elevated text-text-secondary" aria-label="最大化" title="全屏显示" data-panel-maximize>${PANEL_PIN_SVG}</button><div class="flex h-15 shrink-0 items-center gap-2.5 border-b border-[var(--fill-divider)] px-4" style="padding-inline-start:64px"><span class="inline-flex size-8 shrink-0 items-center justify-center rounded-10 bg-fill-secondary text-text-secondary" aria-hidden="true">${FILE_ICON}</span><span class="min-w-0 flex-1 truncate text-subheadline-medium text-text-primary" title="${esc(name)}">${esc(name)}</span><span class="rounded-6 bg-fill-secondary px-1.5 py-0.5 text-caption-2-emphasized text-text-secondary">${ext}</span><button type="button" class="inline-flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-full text-text-secondary hover:bg-fill-secondary-elevated" aria-label="关闭文件预览" data-preview-file-close><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" width="16" height="16"><path d="m6 6 12 12M18 6 6 18"/></svg></button></div>${PANEL_RESIZE}<div class="min-h-0 flex-1 overflow-y-auto"><div class="px-6 py-5"><div class="prose !text-[15px] !leading-[24px] text-text-primary [&_a]:text-hatch-accent [&_code]:bg-fill-code-block [&_code]:text-hatch-accent-hover [&_strong]:text-text-primary">${content}</div></div></div>`;
    return el;
  }

  function openFilePreview(name) {
    if (!mainRow) return;
    closeStatusPanel();
    closeSidePagePanel();
    if (filePanel) filePanel.remove();
    filePanel = buildFilePanel(name);
    mainRow.appendChild(filePanel);
    document.documentElement.classList.add('preview-file-open');
    filePanel.querySelector('[data-preview-file-close]')?.addEventListener('click', closeFilePreview);
    bindPanelChrome(filePanel);
  }
  function closeFilePreview() {
    if (filePanel) filePanel.remove();
    filePanel = null;
    document.documentElement.classList.remove('preview-file-open');
    document.documentElement.classList.remove('preview-panel-max');
    document.documentElement.style.removeProperty('--preview-right-w');
  }

  // Clicking an inline attachment preview card opens the right-hand file preview.
  document.addEventListener('click', (e) => {
    const t = e.target instanceof Element ? e.target : null;
    const card = t?.closest('[data-mcb-file-card], [data-preview-file]');
    if (!card) return;
    e.preventDefault();
    e.stopPropagation();
    const explicit = card.getAttribute('data-preview-file') || card.closest('[data-preview-file]')?.getAttribute('data-preview-file');
    const m = (card.textContent || '').match(/\S+?\.(?:md|markdown|txt|json|pdf|docx?|xlsx?|csv|png|jpe?g|zip)/i);
    openFilePreview(explicit || (m ? m[0] : '使用说明书.md'));
  }, true);

  // ---- right status panel ----
  const mainRow = chatScroll?.closest('.relative.flex.min-h-0.flex-1.flex-row');
  let statusPanel = null, statusScrim = null, panelTab = '动态';
  const panelTabs = [['动态', '<path d="M4 6h16M4 12h16M4 18h16"/>'], ['批准', '<path d="M9 12l2 2 4-4"/><path d="M12 3l7 4v5c0 4.4-3 8.3-7 9-4-0.7-7-4.6-7-9V7l7-4Z"/>'], ['身份', '<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 3.6-6 8-6s8 2 8 6"/>'], ['邮箱', '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/>']];
  const panelTasks = [
    ['整理本周笔记', '1 小时后', '每 5 分钟 · 高优先级'],
    ['检查项目构建状态', '38 分钟后', '每日'],
    ['同步文档索引', '39 分钟后', '每小时'],
  ];
  const panelActivity = [
    ['完成 Markdown 排版速查手册', '整理标题、列表、表格与代码块示例', '20:44'],
    ['检查代码块头部布局', '验证语言标签与复制下载按钮', '19:44'],
    ['整理预览页对话示例', '补充多组不同风格的对话内容', '18:51'],
  ];

  function panelContentHtml() {
    if (panelTab === '批准') {
      return `<div class="flex flex-col items-center gap-3 px-4 py-10 text-center"><div class="inline-flex size-12 items-center justify-center rounded-full bg-fill-secondary text-text-secondary"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" width="22" height="22"><path d="M9 12l2 2 4-4"/><circle cx="12" cy="12" r="9"/></svg></div><div class="text-subheadline-medium text-text-primary">暂无待批准的审批</div><div class="text-footnote text-text-secondary">当有新的审批请求时，会出现在这里。</div></div>`;
    }
    if (panelTab === '身份') {
      return `<div class="flex flex-col gap-3 px-4 py-4">${[['名称', 'Muse'], ['账户类型', '预览模式'], ['语言', '简体中文']].map(([a, b]) => `<div class="flex items-center justify-between rounded-16 border border-[var(--fill-divider)] bg-fill-primary p-4"><span class="text-subheadline-medium text-text-primary">${a}</span><span class="text-footnote text-text-secondary">${b}</span></div>`).join('')}</div>`;
    }
    if (panelTab === '邮箱') {
      return `<div class="flex flex-col gap-3 px-4 py-4"><div class="rounded-16 border border-[var(--fill-divider)] bg-fill-primary p-4"><div class="text-subheadline-medium text-text-primary">已连接邮箱</div><div class="mt-1 text-footnote text-text-secondary">preview@example.com（演示数据）</div></div><div class="rounded-16 border border-[var(--fill-divider)] bg-fill-primary p-4"><div class="text-subheadline-medium text-text-primary">邮件通知</div><div class="mt-1 text-footnote text-text-secondary">有新回复时发送摘要邮件</div></div></div>`;
    }
    const taskRows = panelTasks.map(([title, due, sub]) => `<div class="w-full"><div class="-mx-2"><button type="button" class="flex w-full items-start gap-2 py-2 text-start rounded-10 px-2 hover:bg-fill-secondary cursor-pointer preview-task-row"><span class="bg-fill-secondary rounded-10 flex size-10 shrink-0 items-center justify-center" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" width="18" height="18"><circle cx="12" cy="12" r="8"/><path d="M12 8v4l3 2"/></svg></span><div class="flex min-w-0 flex-1 flex-col gap-0.5"><div class="text-subheadline-medium text-text-primary break-words">${title}</div><div class="text-footnote text-text-secondary break-words"><span class="text-text-primary">${due}</span></div><div class="text-caption-1 text-text-secondary tabular-nums">${sub}</div></div></button></div></div>`).join('');
    const actRows = panelActivity.map(([title, sub, time]) => `<div class="-mx-2"><button type="button" class="flex w-full items-start gap-2 py-2 text-start rounded-10 px-2 hover:bg-fill-secondary cursor-pointer preview-task-row"><span class="bg-fill-secondary rounded-10 flex size-10 shrink-0 items-center justify-center" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" width="18" height="18"><path d="M5 12h14M13 6l6 6-6 6"/></svg></span><div class="flex min-w-0 flex-1 flex-col gap-0.5"><div class="text-subheadline-medium text-text-primary break-words">${title}</div><div class="text-footnote text-text-secondary break-words">${sub}</div><div class="text-caption-1 text-text-secondary tabular-nums">${time}</div></div></button></div>`).join('');
    return `<div class="pb-3">
      <section class="px-4 pb-4"><div class="flex flex-col gap-2" data-state="open"><div><h3 class="text-body-medium text-text-primary pt-2"><button type="button" class="preview-collapsible -my-1 flex w-full cursor-pointer items-center justify-between gap-2 py-1 text-start" aria-expanded="true"><span class="min-w-0">3项预定任务</span><span class="inline-flex shrink-0 items-center justify-center text-text-primary" aria-hidden="true"><svg viewBox="0 0 24 24" fill="currentColor" width="15" height="15"><path d="M19.38 8.38C19.72 8.04 20.28 8.04 20.62 8.38C20.96 8.72 20.96 9.28 20.62 9.62L12.62 17.62C12.28 17.96 11.72 17.96 11.38 17.62L3.38 9.62C3.04 9.28 3.04 8.72 3.38 8.38C3.72 8.04 4.28 8.04 4.62 8.38L12 15.76L19.38 8.38Z"/></svg></span></button></h3></div><div class="preview-collapsible-content flex flex-col gap-px">${taskRows}</div></div><button type="button" class="mt-2 inline-flex h-9 w-full items-center justify-center rounded-full text-subheadline-medium hover:bg-fill-secondary-elevated preview-task-row">查看所有预定任务</button></section>
      <div class="flex flex-col gap-4 px-4 pb-2"><div class="flex flex-col gap-2" data-state="open"><div><h3 class="text-body-medium text-text-primary pt-2"><button type="button" class="preview-collapsible -my-1 flex w-full cursor-pointer items-center justify-between gap-2 py-1 text-start" aria-expanded="true"><span class="min-w-0">今天</span><span class="inline-flex shrink-0 items-center justify-center text-text-primary" aria-hidden="true"><svg viewBox="0 0 24 24" fill="currentColor" width="15" height="15"><path d="M19.38 8.38C19.72 8.04 20.28 8.04 20.62 8.38C20.96 8.72 20.96 9.28 20.62 9.62L12.62 17.62C12.28 17.96 11.72 17.96 11.38 17.62L3.38 9.62C3.04 9.28 3.04 8.72 3.38 8.38C3.72 8.04 4.28 8.04 4.62 8.38L12 15.76L19.38 8.38Z"/></svg></span></button></h3></div><div class="preview-collapsible-content flex flex-col gap-px">${actRows}</div></div></div>
    </div>`;
  }

  function renderPanel() {
    if (!statusPanel) return;
    const tabs = statusPanel.querySelector('.preview-panel-tabs');
    if (tabs) {
      tabs.innerHTML = `<div class="absolute bg-fill-primary-elevated shadow-blur-elevation-01 rounded-16 inset-y-1 transition-all" style="left:${['动态','批准','身份','邮箱'].indexOf(panelTab) * 25}%;width:25%"></div>` + panelTabs.map(([label, icon]) => `<button type="button" class="rounded-16 relative z-10 flex min-w-0 cursor-pointer items-center justify-center overflow-hidden text-center whitespace-nowrap select-none size-7 p-1.5 flex-auto ${label === panelTab ? 'text-text-primary' : 'text-text-secondary'}" aria-label="${label}" aria-pressed="${label === panelTab}" data-panel-tab="${label}"><span class="inline-flex shrink-0 items-center justify-center" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" width="15" height="15">${icon}</svg></span></button>`).join('');
    }
    const body = statusPanel.querySelector('.preview-panel-body');
    if (body) body.innerHTML = panelContentHtml();
  }

  function buildStatusPanel() {
    const el = document.createElement('div');
    el.className = 'preview-status-panel pointer-events-auto relative z-10 flex min-w-0 shrink-0 items-stretch justify-start self-stretch';
    el.setAttribute('data-hatch-status-panel-surface', 'true');
    el.setAttribute('data-hatch-status-panel-presentation', 'side-panel');
    el.innerHTML = `<div class="absolute inset-y-0 end-0 flex h-full flex-col" data-testid="hatch-status-panel-sliding-surface" style="width:100%">
      <div class="group/panel-edge-handle absolute inset-y-0 start-0 z-20 -ms-2 w-4"><span class="pointer-events-none absolute inset-y-0 w-px bg-transparent start-1/2 -translate-x-1/2" aria-hidden="true" data-testid="hatch-status-panel-close-drag-handle-divider-line"></span></div>
      <div class="border-fill-divider relative flex min-h-0 flex-1 flex-col overflow-hidden border-s" data-hatch-status-panel-card="true">
        <div class="absolute end-3 top-0 z-10 flex items-center" data-testid="hatch-status-panel-close-toolbar"><button type="button" class="inline-flex shrink-0 cursor-pointer items-center justify-center rounded-full focus:not-focus-visible:outline-none transition-transform duration-150 ease-in-out select-none size-9 hover:enabled:bg-fill-secondary-elevated text-text-secondary" aria-label="关闭面板" data-testid="hatch-status-panel-close"><span class="inline-flex shrink-0 items-center justify-center m-0.5" style="width:28px;height:28px"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" width="20" height="20"><path d="m6 6 12 12M18 6 6 18"/></svg></span></button></div>
        <div class="relative flex min-h-0 min-w-[312px] flex-1 flex-col">
          <div class="min-h-0 min-w-0 flex flex-col items-center shrink-0 px-4 pb-11">
            <div class="relative flex flex-col items-center">
              <div class="flex w-64 flex-col items-center" data-hatch-status-sidebar-avatar="true">
                <div class="group/status-avatar relative flex size-full items-start justify-center overflow-visible">
                  <div class="relative z-10 aspect-square shrink-0 rounded-full overflow-hidden bg-transparent" role="img" aria-label="Muse虚拟形象" data-hatch-avatar-interaction="true" style="height:128px;width:128px">
                    <div class="hatch-muse-charm-view"><div class="hatch-muse-charm-media"><div class="relative overflow-hidden size-full rounded-full"><img src="./assets/muse/hatch-avatar.webp" alt="" class="absolute inset-0 size-full object-cover"></div></div></div>
                    <span class="pointer-events-none absolute inset-0 z-10 rounded-full shadow-[inset_0_0_0_1px_var(--avatar-media-protection-border)]" aria-hidden="true"></span>
                  </div>
                  <div class="pointer-events-auto absolute z-20" data-hatch-avatar-accessory="status-avatar-edit-menu" style="right:60px;top:92px">
                    <button type="button" class="inline-flex shrink-0 cursor-pointer items-center justify-center rounded-full select-none size-8 bg-fill-secondary hover:enabled:brightness-95 text-text-primary" aria-label="虚拟形象选项" aria-haspopup="menu" aria-expanded="false"><span class="inline-flex shrink-0 items-center justify-center m-0.5" style="width:20px;height:20px"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" width="15" height="15"><circle cx="12" cy="5" r="1.2"/><circle cx="12" cy="12" r="1.2"/><circle cx="12" cy="19" r="1.2"/></svg></span></button>
                  </div>
                  <div class="pointer-events-none absolute z-20" data-hatch-avatar-accessory="status-sidebar-bubble" style="top:132px">
                    <div class="relative flex flex-col items-center"><div class="max-w-80 min-w-0"><div class="inline-flex max-w-full min-w-0 items-center justify-center gap-2 overflow-hidden"><div class="flex max-w-full min-w-0 flex-col items-center gap-0.5"><span class="text-title-2-medium text-text-primary block min-h-7 max-w-full min-w-0 truncate text-center" title="Muse">Muse</span><div class="max-w-full"><span class="max-w-80 text-body-status flex min-w-0 items-center gap-1 overflow-hidden whitespace-nowrap text-text-secondary"><span class="inline-flex shrink-0 items-center justify-center text-text-success" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" width="16" height="16"><path d="m5 12 4 4L19 6"/></svg></span><span class="min-w-0 flex-1 truncate" title="已连接">已连接</span></span></div></div></div></div></div>
                  </div>
                </div>
              </div>
            </div>
          </div>
          <div class="px-4 pb-2"><div class="min-h-0 min-w-0 flex items-center gap-x-3 gap-y-3 shrink-0 w-full"><div class="min-h-0 min-w-0 flex items-center relative rounded-full p-1 flex-1 bg-fill-secondary preview-panel-tabs" data-slot="flexbox"></div></div></div>
          <div class="group/scroller flex flex-col overflow-hidden relative z-0 scrollbar-hide hatch-scrollbar-overlay overflow-y-auto overscroll-y-contain min-h-0 flex-1"><div class="flex flex-col relative grow-1"><div class="preview-panel-body"></div></div></div>
        </div>
      </div>
    </div>`;
    return el;
  }

  function openStatusPanel() {
    if (!mainRow) return;
    closeFilePreview();
    closeSidePagePanel();
    if (!statusPanel) {
      statusPanel = buildStatusPanel();
      mainRow.appendChild(statusPanel);
      statusPanel.querySelector('[data-testid="hatch-status-panel-close"]')?.addEventListener('click', closeStatusPanel);
      statusPanel.addEventListener('click', (e) => {
        const t = e.target instanceof Element ? e.target : null;
        if (!t) return;
        const tab = t.closest('[data-panel-tab]');
        if (tab) { panelTab = tab.getAttribute('data-panel-tab'); renderPanel(); return; }
        const collapse = t.closest('.preview-collapsible');
        if (collapse) {
          const open = collapse.getAttribute('aria-expanded') === 'true';
          collapse.setAttribute('aria-expanded', String(!open));
          const content = collapse.closest('[data-state]')?.querySelector('.preview-collapsible-content');
          if (content) content.style.display = open ? 'none' : '';
          return;
        }
        const edit = t.closest('button[aria-label="虚拟形象选项"]');
        if (edit) {
          edit.setAttribute('aria-expanded', 'true');
          floatMenu(edit, [
            { label: '更改虚拟形象', action: () => toast('更改虚拟形象（预览占位）') },
            { label: '编辑名称', action: () => {
              const next = window.prompt('编辑名称', 'Muse');
              if (next) {
                $$('[aria-label="Muse"], [title="Muse"]').forEach((n) => { n.setAttribute('aria-label', next); n.setAttribute('title', next); if (n.textContent.trim() === 'Muse') n.textContent = next; });
              }
            } },
            { label: '更改语音', action: () => toast('更改语音（预览占位）') },
            { label: '分享虚拟形象', action: () => copyText(location.href, '已复制分享链接（预览）') },
          ]);
          return;
        }
        if (t.closest('.preview-task-row')) toast('已打开条目（预览占位）');
      });
      renderPanel();
    }
    statusPanel.hidden = false;
    // On phones the panel is a bottom sheet: a transparent catcher above it closes on tap.
    if (matchMedia('(max-width: 767px)').matches && !statusScrim) {
      statusScrim = document.createElement('div');
      statusScrim.className = 'preview-status-scrim';
      statusScrim.addEventListener('click', closeStatusPanel);
      document.body.appendChild(statusScrim);
    }
    document.documentElement.classList.add('preview-panel-open');
  }
  function closeStatusPanel() {
    if (statusPanel) statusPanel.remove();
    statusPanel = null;
    statusScrim?.remove();
    statusScrim = null;
    document.documentElement.classList.remove('preview-panel-open');
  }

  // avatar click targets (top fixed avatar, the "Muse" status pill under it, mobile avatar)
  $$('[data-hatch-avatar-host] [data-hatch-avatar-interaction="true"], [data-hatch-avatar-host] [data-hatch-avatar-accessory="status-pill"], .preview-mobile-avatar').forEach((el) => {
    const open = (e) => { e.preventDefault(); openStatusPanel(); };
    el.addEventListener('click', open);
    el.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') open(e); });
  });

  // ---- mobile sidebar drawer ----
  let scrim = null;
  function setSidebarOpen(open) {
    document.documentElement.classList.toggle('preview-sidebar-open', open);
    if (!scrim) {
      scrim = document.createElement('div');
      scrim.className = 'preview-sidebar-scrim';
      document.body.appendChild(scrim);
      scrim.addEventListener('click', () => setSidebarOpen(false));
    }
    scrim.classList.toggle('is-open', open);
  };
  $('.preview-mobile-menu')?.addEventListener('click', () => {
    setSidebarOpen(!document.documentElement.classList.contains('preview-sidebar-open'));
  });
  const mobilePageMap = { '动态': ['feed', 'hatch-nav-system-item-66656564'], '点子': ['ideas', 'hatch-nav-system-item-6964656173'], '目标': ['goals', 'hatch-nav-system-item-676f616c73'], '文件库': ['library', 'hatch-nav-system-item-6c696272617279'], '资源库': ['library', 'hatch-nav-system-item-6c696272617279'] };

  // ---- mobile bottom sheets (Muse phone layout): 标签页/空间 menu + settings drill-in ----
  const SHEET_IC = {
    chat: '<path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"/>',
    feed: '<path d="M4 5h6v14H4zM14 5h6v14h-6z"/>',
    idea: '<path d="M9 18h6M10 21h4M12 3a6 6 0 0 1 3.5 10.9c-.7.5-1 1-1 2.1h-5c0-1.1-.3-1.6-1-2.1A6 6 0 0 1 12 3z"/>',
    goal: '<rect x="3" y="4" width="18" height="16" rx="3"/><path d="m8.5 12 2.5 2.5 5-5"/>',
    library: '<path d="M12 3l3 5-3 5-3-5zM5 14l3 5H2zM19 14l3 5h-6z"/>',
    doc: '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5"/>',
    plus: '<rect x="3" y="3" width="18" height="18" rx="5"/><path d="M12 8v8M8 12h8"/>',
    bug: '<circle cx="12" cy="13" r="5"/><path d="M12 8V5M8 9l-2-2M16 9l2-2M7 14H4M20 14h-3M8 18l-2 2M16 18l2 2"/>',
    sliders: '<path d="M4 7h10M18 7h2M4 17h2M10 17h10"/><circle cx="16" cy="7" r="2"/><circle cx="8" cy="17" r="2"/>',
    more: '<circle cx="5" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="19" cy="12" r="1.6"/>',
    back: '<path d="M15 5l-7 7 7 7"/>',
  };
  const sheetIc = (d, filled = false) => `<svg viewBox="0 0 24 24" fill="${filled ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" width="21" height="21">${d}</svg>`;
  let sheetScrim = null, openSheets = [];
  const closeMobileSheets = () => {
    openSheets.forEach((el) => el.remove());
    openSheets = [];
    sheetScrim?.classList.remove('is-open');
  };
  function openMobileSheet(html) {
    if (!sheetScrim) {
      sheetScrim = document.createElement('div');
      sheetScrim.className = 'preview-sheet-scrim';
      document.body.appendChild(sheetScrim);
      sheetScrim.addEventListener('click', closeMobileSheets);
    }
    sheetScrim.classList.add('is-open');
    const el = document.createElement('div');
    el.className = 'preview-mobile-sheet';
    el.innerHTML = html;
    document.body.appendChild(el);
    // Force a layout pass instead of rAF: background tabs never fire rAF, and the sheet must slide in.
    void el.offsetWidth;
    el.classList.add('is-open');
    openSheets.push(el);
    return el;
  }
  const sheetRow = (label, icon, { active = false, more = true } = {}) =>
    `<button type="button" class="preview-sheet-row${active ? ' is-active' : ''}" data-sheet="${label}"><span class="preview-sheet-ic">${sheetIc(icon, active)}</span><span class="preview-sheet-label">${label}</span>${more ? `<span class="preview-sheet-more" data-sheet-more>${sheetIc(SHEET_IC.more, true)}</span>` : ''}</button>`;
  $('#preview-mobile-menu-btn')?.addEventListener('click', () => {
    if (openSheets.length) return closeMobileSheets();
    const el = openMobileSheet(`
      <div class="preview-sheet-title-sm">标签页</div>
      ${sheetRow('聊天', SHEET_IC.chat, { active: true, more: false })}
      ${sheetRow('动态', SHEET_IC.feed)}${sheetRow('点子', SHEET_IC.idea)}${sheetRow('目标', SHEET_IC.goal)}${sheetRow('文件库', SHEET_IC.library)}
      <div class="preview-sheet-title-sm">空间</div>
      ${['示例空间 A', '示例空间 B', '示例空间 C'].map((n) => `<button type="button" class="preview-sheet-row" data-sheet-space="${n}"><span class="preview-sheet-ic">${sheetIc(SHEET_IC.doc)}</span><span class="preview-sheet-label">${n}</span><span class="preview-sheet-more" data-sheet-more>${sheetIc(SHEET_IC.more, true)}</span></button>`).join('')}
      ${sheetRow('创建空间', SHEET_IC.plus, { more: false })}
      <div class="preview-sheet-sep"></div>
      ${sheetRow('报告问题', SHEET_IC.bug, { more: false })}
      ${sheetRow('设置', SHEET_IC.sliders, { more: false })}`);
    el.querySelectorAll('[data-sheet]').forEach((row) => row.addEventListener('click', (e) => {
      if (e.target.closest('[data-sheet-more]')) { e.stopPropagation(); return toast('版块操作（预览）'); }
      const label = row.getAttribute('data-sheet');
      closeMobileSheets();
      if (label === '聊天') { closeView(); closeSidePagePanel(); closeSearchPalette(); setDockActive(chatNav); }
      else if (label === '报告问题' || label === '创建空间') toast(`${label}（预览）`);
      else if (label === '设置') openSettings();
      else if (mobilePageMap[label]) {
        const [key, dockId] = mobilePageMap[label];
        setDockActive($(`[data-testid="${dockId}"]`));
        closeSidePagePanel();
        showPage(key);
      }
    }));
    el.querySelectorAll('[data-sheet-space]').forEach((row) => row.addEventListener('click', () => { closeMobileSheets(); toast(`${row.getAttribute('data-sheet-space')}（预览）`); }));
  });

  // Bottom tab bar: real Muse keeps 聊天/动态/点子/目标/文件库/≡ always visible on phones.
  $$('.preview-tab-item').forEach((b) => {
    b.addEventListener('click', () => {
      const label = b.getAttribute('aria-label');
      if (label === '菜单') return; // opens the tags/spaces sheet via its own binding
      $$('.preview-tab-item').forEach((x) => { if (x.getAttribute('aria-label') !== '菜单') { x.classList.remove('is-active'); x.removeAttribute('aria-current'); } });
      b.classList.add('is-active'); b.setAttribute('aria-current', 'page');
      closeMobileSheets(); closeSearchPalette();
      if (label === '聊天') { closeView(); closeSidePagePanel(); setDockActive(chatNav); }
      else if (mobilePageMap[label]) {
        const [key, dockId] = mobilePageMap[label];
        setDockActive($(`[data-testid="${dockId}"]`));
        closeSidePagePanel();
        showPage(key);
      }
    });
  });

  // On phones the fake native settings is a list sheet: tapping a nav row drills into its content.
  const settingsDialog = $('#preview-settings-dialog');
  const isNarrowSettings = () => matchMedia('(max-width: 767px)').matches;
  const exitSettingsDrill = () => {
    document.documentElement.classList.remove('preview-settings-drill');
    document.getElementById('preview-settings-back')?.remove();
  };
  const enterSettingsDrill = () => {
    if (!isNarrowSettings() || document.documentElement.classList.contains('preview-settings-drill')) return;
    const contentCol = settingsDialog?.querySelector('.min-w-\\[500px\\]');
    if (!contentCol) return;
    document.documentElement.classList.add('preview-settings-drill');
    const back = document.createElement('div');
    back.id = 'preview-settings-back';
    back.className = 'flex h-12 shrink-0 items-center gap-1.5 border-b border-[var(--fill-divider)] px-3';
    back.innerHTML = `<button type="button" class="inline-flex size-8 cursor-pointer items-center justify-center rounded-full text-text-secondary hover:bg-fill-secondary-elevated" aria-label="返回设置列表">${sheetIc(SHEET_IC.back)}</button><span class="text-subheadline-medium text-text-primary">设置</span>`;
    back.querySelector('button').addEventListener('click', () => { exitSettingsDrill(); settingsDialog.querySelectorAll('[data-slot="flexbox"] button[data-active]').forEach((b) => b.setAttribute('data-active', 'false')); });
    contentCol.prepend(back);
  };
  $$('#preview-settings-dialog button[data-active]').forEach((b) => {
    b.addEventListener('click', () => { if (isNarrowSettings()) setTimeout(enterSettingsDrill, 0); });
  });
  // The injected 美化设置 row needs no drill: on phones the plugin opens its own bottom sheet.

  // ---- keyboard ----
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      closeMenu(); closeFloatMenu();
      if (shortcutsEl) { shortcutsEl.remove(); shortcutsEl = null; }
      if (dialogRoot && !dialogRoot.hidden) closeSettings();
      closeMobileSheets();
      if (statusPanel) closeStatusPanel();
      if (filePanel) closeFilePreview();
      closeSearchPalette();
      document.querySelector('.preview-lightbox')?.remove();
      setSidebarOpen(false);
      if (callEl) { callEl.remove(); callEl = null; }
    }
    if (e.ctrlKey && e.key === ',') {
      e.preventDefault();
      if (dialogRoot?.hidden) openSettings(); else closeSettings();
    }
    if (e.ctrlKey && e.key === '/') {
      e.preventDefault();
      if (shortcutsEl) { shortcutsEl.remove(); shortcutsEl = null; } else openShortcuts();
    }
    if (e.ctrlKey && (e.key === 'k' || e.key === 'K')) {
      e.preventDefault();
      openSearchPalette();
    }
  });
  document.addEventListener('click', (e) => {
    if (menu && !menu.hidden && !(e.target instanceof Element && (menu.contains(e.target) || dockSettings?.contains(e.target)))) closeMenu();
  });

  // initial active row / scroll meta
  const initialRow = threadRows().find((r) => r.dataset.conversation === 'main');
  if (initialRow) setActiveRow(initialRow);
  renderConversation('main');
  updateScrollMeta();
  scrollToTop();

  if (params.get('settings') === '1') openSettings();
  if (params.get('menu') === '1') openMenu();
  if (params.get('panel') === '1') openStatusPanel();

  window.__musePreview = {
    openSettings, closeSettings, openMenu, closeMenu, openStatusPanel, closeStatusPanel,
    openFilePreview, closeFilePreview, showPage, openSearchPalette, closeSearchPalette,
    openSidePagePanel, closeSidePagePanel, setSidebarCollapsed, setTheme, renderConversation, toast,
    openLightbox, startIdea,
  };
})();
