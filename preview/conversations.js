// Preview-only conversation fixtures. Each sidebar row renders one of these, with
// markup matching the real Muse chat DOM so Muse Enhance's plugins run on it.
// The catalog doubles as the Muse Enhance manual: 8 chapters + 3 simulated
// scenarios + 2 prompt-template libraries, all written as user/Muse dialogue.
(function () {
  const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

  const IC = {
    more: '<svg viewBox="0 0 24 24" fill="currentColor" width="15" height="15"><path d="M4 10C5.1 10 6 10.9 6 12C6 13.1 5.1 14 4 14C2.9 14 2 13.1 2 12C2 10.9 2.9 10 4 10Z"/><path d="M12 10C13.1 10 14 10.9 14 12C14 13.1 13.1 14 12 14C10.9 14 10 13.1 10 12C10 10.9 10.9 10 12 10Z"/><path d="M20 10C21.1 10 22 10.9 22 12C22 13.1 21.1 14 20 14C18.9 14 18 13.1 18 12C18 10.9 18.9 10 20 10Z"/></svg>',
    copy: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" width="15" height="15"><rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3"/></svg>',
    reply: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" width="15" height="15"><path d="M9 14 4 9l5-5"/><path d="M20 20v-7a4 4 0 0 0-4-4H4"/></svg>',
    mood: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" width="15" height="15"><circle cx="12" cy="12" r="9"/><path d="M8.5 14.5c1 1.3 2.1 2 3.5 2s2.5-.7 3.5-2"/><path d="M9 9.5h.01M15 9.5h.01"/></svg>',
    file: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" width="16" height="16"><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5"/><path d="M9 13h6M9 17h4"/></svg>',
  };

  const BTN = 'inline-flex shrink-0 cursor-pointer items-center justify-center rounded-full focus:not-focus-visible:outline-none transition-transform duration-150 ease-in-out disabled:cursor-not-allowed disabled:opacity-50 select-none size-7 hover:enabled:bg-fill-secondary-elevated enabled:active:filter-[brightness(0.965)] dark:enabled:active:filter-[brightness(0.9)] text-text-secondary';
  const actBtn = (label, icon, slot = 'tooltip-trigger') =>
    `<button aria-label="${label}" class="${BTN}" data-slot="${slot}" data-state="closed" type="button"><span class="inline-flex shrink-0 items-center justify-center m-0.5" style="width: 20px; height: 20px;">${icon}</span></button>`;

  const userActions = () => `<div class="touch:static touch:mb-0 touch:h-auto touch:scale-100 touch:opacity-100 absolute inset-y-0 my-auto flex h-fit shrink-0 scale-95 opacity-0 transition-[opacity,scale] group-hover/msg:scale-100 group-hover/msg:opacity-100 focus-within:scale-100 focus-within:opacity-100 has-[[data-state=open]]:scale-100 has-[[data-state=open]]:opacity-100 end-full me-2 touch:mt-1">
    <div class="contents">${actBtn('更多选项', IC.more, 'dropdown-menu-trigger')}</div>
    <div class="contents">${actBtn('复制回复', IC.copy)}</div>
    <div class="contents">${actBtn('回复', IC.reply)}</div>
  </div>`;

  const assistantActions = () => `<div class="touch:scale-100 touch:opacity-100 flex shrink-0 scale-95 opacity-0 group-hover/msg:scale-100 group-hover/msg:opacity-100 focus-within:scale-100 focus-within:opacity-100 has-[[data-state=open]]:scale-100 has-[[data-state=open]]:opacity-100 ms-2" data-copy-exclude="true">
    <div class="flex">
      <div class="contents">${actBtn('留下心情', IC.mood, 'popover-trigger')}</div>
      <div class="contents">${actBtn('回复', IC.reply)}</div>
    </div>
    <div class="contents">${actBtn('更多选项', IC.more, 'dropdown-menu-trigger')}</div>
  </div>`;

  function userMessage(id, html) {
    return `<div data-message-item="true" data-message-id="${id}" data-message-role="user" data-message-side="user" data-message-groupable="true" data-message-turn-id="${id}" data-message-group-id="${id}" data-message-group-position="single" class="flex flex-col gap-2" style="margin-block-start: 0px;">
      <div class="opacity-100">
        <div class="group/msg flex w-fit max-w-full flex-col ms-auto items-end [--hatch-message-narrow-max-width:78%] max-lg:max-w-[var(--hatch-message-narrow-max-width)] touch:max-w-[var(--hatch-message-narrow-max-width)]">
          <div class="flex w-full flex-col items-end" data-state="closed" data-slot="context-menu-trigger">
            <div class="relative flex w-full flex-col items-end">
              <div class="relative"><div class="relative max-w-[520px]">
                <div class="hatch-chat-groupable-bubble min-h-[44px] px-[15px] py-[11px] rounded-22 relative z-[1] max-w-[520px] break-words bg-chat-user-bubble text-chat-user-text">
                  <span class="sr-only" data-copy-exclude="true">你：</span>
                  <p class="text-start text-[16px] leading-[22px] whitespace-pre-wrap">${html}</p>
                </div>
              </div></div>
              ${userActions()}
            </div>
          </div>
        </div>
      </div>
    </div>`;
  }

  function assistantMessage(id, inner) {
    return `<div data-message-item="true" data-message-id="${id}" data-message-role="assistant" data-message-side="agent" data-message-groupable="true" data-message-turn-id="${id}" data-message-group-id="${id}" data-message-group-position="single" class="flex flex-col gap-2" style="margin-block-start: 16px;">
      <div class="opacity-100">
        <div class="flex flex-col">
          <div class="contents" data-chat-bubble-surface-position="single" data-chat-bubble-surface-index="0" data-chat-bubble-surface-count="1">
            <div class="flex flex-col">
              <div class="contents" data-chat-bubble-surface-position="single" data-chat-bubble-surface-index="0" data-chat-bubble-surface-count="1">
                <div>
                  <div class="group/msg flex flex-row items-center justify-start gap-0 touch:flex-col touch:items-start touch:gap-1">
                    <div class="relative min-w-0 [--hatch-message-narrow-max-width:86%] [--hatch-message-inline-action-rail-width:calc(var(--spacing)*23)] touch:[--hatch-message-inline-action-rail-width:0px] max-w-[min(85%,calc(100%-var(--hatch-message-inline-action-rail-width)))] max-lg:max-w-[min(var(--hatch-message-narrow-max-width),calc(100%-var(--hatch-message-inline-action-rail-width)))]" data-hatch-assistant-message-body="true" data-state="closed" data-slot="context-menu-trigger">
                      <div class="hatch-chat-groupable-bubble rounded-22 bg-[var(--hatch-agent-bubble-bg)] w-full min-h-[44px] px-[15px] py-[11px] [&_.prose]:!text-[16px] [&_.prose]:!leading-[22px] break-words [&_.prose_h1]:!mt-2 [&_.prose_h2]:!mt-2 [&_.prose_h3]:!mt-2 [&_.prose_h4]:!mt-2 [&_.prose_h5]:!mt-2 [&_.prose_h6]:!mt-2 [&_.prose_li]:!my-0 [&_.prose_ol]:!mt-0 [&_.prose_ol]:!mb-1 [&_.prose_p]:!my-0 [&_.prose_ul]:!mt-0 [&_.prose_ul]:!mb-1 [&_.prose>div]:!mb-0 [&_.prose>div]:!gap-2 [&_img]:max-h-[200px] [&_img]:cursor-pointer">
                        <div class="flex flex-col gap-2">
                          <div class="prose !text-[15px] !leading-[24px] text-text-primary [&_a]:text-hatch-accent [&_code]:bg-fill-code-block [&_code]:text-hatch-accent-hover [&_strong]:text-text-primary" data-hatch-markdown-streaming="false">
                            <div class="ur-sm mb-6 flex flex-col gap-5">${inner}</div>
                          </div>
                        </div>
                      </div>
                    </div>
                    ${assistantActions()}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>`;
  }

  function highlightLine(lang, line) {
    if (/^\s*(#|\/\/)/.test(line)) return `<span class="chl-l4">${esc(line)}</span>`;
    const out = [];
    const re = /("(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'|`(?:[^`\\]|\\.)*`)|(\b\d+(?:\.\d+)?\b)|(\b(?:const|let|var|function|return|if|else|elif|for|while|import|export|from|type|interface|class|def|async|await|true|false|null|None|True|False|new|throw|try|catch|in|is|not|and|or|with|as|pass|break|continue|echo|pnpm|node|git|cd|ls|mkdir|rm)\b)/g;
    let last = 0, m;
    while ((m = re.exec(line))) {
      if (m.index > last) out.push(esc(line.slice(last, m.index)));
      const cls = m[1] ? 'chl-l9' : m[2] ? 'chl-l5' : 'chl-l6';
      out.push(`<span class="${cls}">${esc(m[0])}</span>`);
      last = m.index + m[0].length;
    }
    if (last < line.length) out.push(esc(line.slice(last)));
    return out.join('');
  }

  function codeBlock(lang, code) {
    const lines = code.replace(/\n$/, '').split('\n');
    const body = lines.map((line) => `<span class="chl-line">${highlightLine(lang, line)}\n</span>`).join('');
    const copy = `<button aria-label="复制代码" class="inline-flex shrink-0 cursor-pointer items-center justify-center rounded-full focus:not-focus-visible:outline-none transition-transform duration-150 ease-in-out disabled:cursor-not-allowed disabled:opacity-50 select-none size-7 hover:enabled:bg-fill-secondary-elevated enabled:active:filter-[brightness(0.965)] dark:enabled:active:filter-[brightness(0.9)]" data-slot="button" data-testid="hatch-code-block-copy"><span class="inline-flex shrink-0 items-center justify-center m-0.5" style="width: 20px; height: 20px;"><svg viewBox="0 0 24 24" fill="currentColor" width="15" height="15"><path d="M18.63 16.11C18.8 16.11 18.96 16.1 19.1 16.09C19.55 16.05 19.79 15.98 19.96 15.89C20.36 15.69 20.69 15.36 20.89 14.96C20.98 14.79 21.05 14.55 21.09 14.1C21.12 13.64 21.13 13.05 21.13 12.2L21.13 5.8C21.13 4.95 21.12 4.36 21.09 3.9C21.05 3.45 20.98 3.21 20.89 3.04C20.69 2.64 20.36 2.31 19.96 2.11C19.79 2.02 19.55 1.95 19.1 1.91C18.64 1.88 18.05 1.88 17.2 1.88L12.8 1.88C11.95 1.88 11.36 1.88 10.9 1.91C10.45 1.95 10.21 2.02 10.04 2.11C9.64 2.31 9.31 2.64 9.11 3.04C9.02 3.21 8.95 3.45 8.91 3.9C8.9 4.04 8.89 4.2 8.89 4.38L7.14 4.38C7.15 4.15 7.15 3.95 7.17 3.76C7.21 3.2 7.31 2.71 7.55 2.24C7.92 1.51 8.51 0.92 9.24 0.55C9.71 0.31 10.2 0.21 10.76 0.17C11.3 0.12 11.97 0.13 12.8 0.13L17.2 0.13C18.03 0.13 18.7 0.12 19.24 0.17C19.8 0.21 20.29 0.31 20.76 0.55C21.49 0.92 22.08 1.51 22.45 2.24C22.69 2.71 22.79 3.2 22.83 3.76C22.88 4.3 22.88 4.97 22.88 5.8L22.88 12.2C22.88 13.03 22.88 13.7 22.83 14.24C22.79 14.8 22.69 15.29 22.45 15.76C22.08 16.49 21.49 17.08 20.76 17.45C20.29 17.69 19.8 17.79 19.24 17.83C19.05 17.85 18.85 17.86 18.63 17.86V16.11Z"/><path fill-rule="evenodd" clip-rule="evenodd" d="M6.8 23.88C5.97 23.88 5.3 23.88 4.76 23.83C4.2 23.79 3.71 23.69 3.24 23.45C2.51 23.08 1.92 22.49 1.55 21.76C1.31 21.29 1.21 20.8 1.17 20.24C1.12 19.7 1.13 19.03 1.13 18.2L1.13 11.8C1.13 10.97 1.12 10.3 1.17 9.76C1.21 9.2 1.31 8.71 1.55 8.24C1.92 7.51 2.51 6.92 3.24 6.55C3.71 6.31 4.2 6.21 4.76 6.17C5.3 6.12 5.97 6.13 6.8 6.13L11.2 6.13C12.03 6.13 12.7 6.12 13.24 6.17C13.8 6.21 14.29 6.31 14.76 6.55C15.49 6.92 16.08 7.51 16.45 8.24C16.69 8.71 16.79 9.2 16.83 9.76C16.88 10.3 16.88 10.97 16.88 11.8L16.88 18.2C16.88 19.03 16.88 19.7 16.83 20.24C16.79 20.8 16.69 21.29 16.45 21.76C16.08 22.49 15.49 23.08 14.76 23.45C14.29 23.69 13.8 23.79 13.24 23.83C12.7 23.88 12.03 23.88 11.2 23.88H6.8ZM11.2 22.13C12.05 22.13 12.64 22.12 13.1 22.09C13.55 22.05 13.79 21.98 13.96 21.89C14.36 21.69 14.69 21.36 14.89 20.96C14.98 20.79 15.05 20.55 15.09 20.1C15.12 19.64 15.13 19.05 15.13 18.2L15.13 11.8C15.13 10.95 15.12 10.36 15.09 9.9C15.05 9.45 14.98 9.21 14.89 9.04C14.69 8.64 14.36 8.31 13.96 8.11C13.79 8.02 13.55 7.95 13.1 7.91C12.64 7.88 12.05 7.88 11.2 7.88L6.8 7.88C5.95 7.88 5.36 7.88 4.9 7.91C4.45 7.95 4.21 8.02 4.04 8.11C3.64 8.31 3.31 8.64 3.11 9.04C3.02 9.21 2.95 9.45 2.91 9.9C2.88 10.36 2.88 10.95 2.88 11.8L2.88 18.2C2.88 19.05 2.88 19.64 2.91 20.1C2.95 20.55 3.02 20.79 3.11 20.96C3.31 21.36 3.64 21.69 4.04 21.89C4.21 21.98 4.45 22.05 4.9 22.09C5.36 22.12 5.95 22.13 6.8 22.13H11.2Z"/></svg></span></button>`;
    const download = `<button aria-label="下载代码" class="inline-flex shrink-0 cursor-pointer items-center justify-center rounded-full focus:not-focus-visible:outline-none transition-transform duration-150 ease-in-out disabled:cursor-not-allowed disabled:opacity-50 select-none size-7 hover:enabled:bg-fill-secondary-elevated enabled:active:filter-[brightness(0.965)] dark:enabled:active:filter-[brightness(0.9)]" data-slot="button" data-testid="hatch-code-block-download"><span class="inline-flex shrink-0 items-center justify-center m-0.5" style="width: 20px; height: 20px;"><svg viewBox="0 0 24 24" fill="currentColor" width="15" height="15"><path d="M12 3.13C12.48 3.13 12.88 3.52 12.88 4V13.89L15.38 11.38C15.72 11.04 16.28 11.04 16.62 11.38C16.96 11.72 16.96 12.28 16.62 12.62L12.62 16.62C12.28 16.96 11.72 16.96 11.38 16.62L7.38 12.62C7.04 12.28 7.04 11.72 7.38 11.38C7.72 11.04 8.28 11.04 8.62 11.38L11.13 13.89V4C11.13 3.52 11.52 3.13 12 3.13Z"/><path d="M4 18.13C4.48 18.13 4.88 18.52 4.88 19V20.13H19.13V19C19.13 18.52 19.52 18.13 20 18.13C20.48 18.13 20.88 18.52 20.88 19V20.13C20.88 21.16 20.03 22 19 22H5C3.97 22 3.13 21.16 3.13 20.13V19C3.13 18.52 3.52 18.13 4 18.13Z"/></svg></span></button>`;
    return `<div class="hatch-md-code" data-hatch-code-block="true" style="content-visibility: auto;">
      <div class="hatch-md-code-header"><span>${lang}</span><div data-copy-exclude="true" class="hatch-md-code-actions"><span class="contents">${copy}</span><span class="contents">${download}</span></div></div>
      <div class="ur-sm-code" data-lang="${lang}"><div><div><pre class="chl"><code><div class="chl-group">${body}</div></code></pre></div></div></div>
    </div>`;
  }

  function fileCard(name, ext, previewLines) {
    const ps = previewLines.map((t) => `<p class="my-0">${esc(t)}</p>`).join('');
    return `<div class="flex flex-col gap-2" data-preview-file="${esc(name)}" title="点击在右侧打开预览"><div class="relative max-w-[520px]"><div class="rounded-18 border border-[var(--fill-divider)] bg-fill-primary p-3 shadow-blur-elevation-050" data-preview-file="${esc(name)}">
      <div class="flex items-center gap-2.5"><span class="inline-flex size-8 shrink-0 items-center justify-center rounded-10 bg-fill-secondary text-text-secondary" aria-hidden="true">${IC.file}</span><span class="min-w-0 flex-1 truncate text-subheadline-medium text-text-primary">${esc(name)}</span><span class="rounded-6 bg-fill-secondary px-1.5 py-0.5 text-caption-2-emphasized text-text-secondary">${esc(ext)}</span></div>
      <div class="mt-2.5 border-t border-[var(--fill-divider)] pt-2.5 text-footnote leading-relaxed text-text-secondary">${ps}</div>
    </div></div></div>`;
  }

  // Muse renders follow-up suggestion buttons below the latest assistant reply. Keep the same
  // button classes so Muse Enhance's chat-suggestion styles (导引条 / 胶囊 / 极简) apply.
  function suggestionBlock(items) {
    return `<div class="mt-3" data-preview-suggestions="true"><div class="flex flex-col">${items.map((it) => {
      const label = typeof it === 'string' ? it : it.text;
      const target = typeof it === 'string' ? '' : (it.target || '');
      return `<div class="relative w-full max-w-full"><div class="flex w-full max-w-full"><button type="button" class="text-text-primary rounded-10 flex w-full"${target ? ` data-target="${esc(target)}"` : ''}><span>${esc(label)}</span></button></div></div>`;
    }).join('')}</div></div>`;
  }

  const callout = (kind, text) => `<blockquote class="border-muted-foreground/30 text-muted-foreground my-4 border-s-4 ps-4 italic"><p>[!${kind}]<br>${text}</p></blockquote>`;
  const calloutT = (kind, title, text, fold = '') => `<blockquote class="border-muted-foreground/30 text-muted-foreground my-4 border-s-4 ps-4 italic"><p>[!${kind}]${fold} ${title}<br>${text}</p></blockquote>`;
  const table = (head, rows) => `<div class="ur-sm-table"><table><thead data-sticky-header=""><tr>${head.map((h) => `<th>${h}</th>`).join('')}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c) => `<td>${c}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
  const ul = (items) => `<ul class="list-inside whitespace-normal [li_&]:ps-6 list-disc">${items.map((i) => `<li class="py-1 [&>p]:inline">${i}</li>`).join('')}</ul>`;
  const ol = (items) => `<ol class="list-inside whitespace-normal [li_&]:ps-6 list-decimal">${items.map((i) => `<li class="py-1 [&>p]:inline">${i}</li>`).join('')}</ol>`;
  const taskList = (items) => `<ul class="list-inside whitespace-normal [li_&]:ps-6 list-none">${items.map(([done, text]) => `<li class="py-1 [&>p]:inline"><input type="checkbox"${done ? ' checked' : ''}> ${text}</li>`).join('')}</ul>`;
  const h1 = (t) => `<h1 class="mt-6 mb-2 font-semibold text-3xl">${t}</h1>`;
  const h2 = (t) => `<h2 class="mt-6 mb-2 font-semibold text-2xl">${t}</h2>`;
  const h3 = (t) => `<h3 class="mt-6 mb-2 font-semibold text-xl">${t}</h3>`;
  const h4 = (t) => `<h4 class="mt-5 mb-2 font-semibold text-lg">${t}</h4>`;
  const h5 = (t) => `<h5 class="mt-4 mb-1.5 font-semibold text-base">${t}</h5>`;
  const h6 = (t) => `<h6 class="mt-4 mb-1.5 font-semibold text-sm">${t}</h6>`;
  const p = (t) => `<p>${t}</p>`;
  const quote = (t) => `<blockquote class="border-muted-foreground/30 text-muted-foreground my-4 border-s-4 ps-4 italic"><p>${t}</p></blockquote>`;
  const hr = () => `<div class="ur-sm-atom"><hr></div>`;
  const kbd = (t) => `<kbd>${t}</kbd>`;

  const longLines = Array.from({ length: 44 }, (_, i) => `  { id: ${i + 1}, label: "条目 ${i + 1}", enabled: ${i % 2 === 0} }`).join(',\n');

  const CONVERSATIONS = {
    main: {
      title: '主聊天', timestamp: '12月17日 09:30',
      messages: [
        ['user', '我刚装上 Muse Enhance，能用一份说明书带我认识全部美化功能吗？'],
        ['assistant', `${h1('Muse Enhance 使用说明书')}${p('你好，我是 <strong>Muse</strong>。这份说明书会带你认识 Muse Enhance 的全部美化能力：从<em>主题配色</em>到 <code>Markdown</code> 排版，再到 ==Callout 提示框== 与 ==🔵代码块== 的细节。')}${calloutT('tip', '怎么读这份说明书', '左边每一个旁聊就是一个章节：点开对应章节，就能看到这项功能在真实对话里的样子。')}${h2('30 秒上手')}${ol([`打开 Muse 设置，点左栏的「<strong>美化设置</strong>」；也可以直接按 ${kbd('Alt')}+${kbd(',')}。`, '在「外观主题」里选一套喜欢的主题，右上角可切跟随系统、浅色或深色。', '点右上角「<strong>贴边预览</strong>」，面板会缩到右侧，边看聊天边调参数。'])}${h2('章节导航')}${table(['章节', '旁聊标题', '你会看到什么'], [['01', '01 · 主题与背景', '9 套双模主题、背景画布与遮罩'], ['02', '02 · 气泡与毛玻璃', '两侧布局、4 种质感与玻璃参数'], ['03', '03 · 字体与排版', '字体方案、间距与基础视觉增强'], ['04', '04 · Markdown 风格', 'Phycat 标题、高亮与 15 种 Callout'], ['05', '05 · 代码块与文件', '代码块顶栏、折叠与文件预览'], ['06', '06 · 布局与面板', '列宽、Timeline 与侧边面板材质'], ['07', '07 · 设置与效率', '设置分栏、备份分享与自动审批'], ['08', '08 · 手机端与排错', '手机端适配、常见问题与隐私']])}${p('另外还准备了 3 个<strong>真实模拟场景</strong>与 2 份<strong>提示词模板</strong>，直接复制就能在 Muse 里复现同样的排版效果。')}${calloutT('info', '关于这份文件', '下面的附件是《Muse Enhance 使用说明书.md》。==点击文件卡==，右侧会展开文件预览面板，里面同样套用了 Phycat 排版。')}${fileCard('使用说明书.md', 'MD', ['# Muse Enhance 使用说明书', '## 30 秒上手', '主题、气泡、字体、Markdown、代码块、布局与设置，一份文档看懂全部功能。'])}${quote('先看效果，再看原理；每一章都用对话把功能演给你看。')}${hr()}`],
        ['user', '这些美化都作用在哪些地方？'],
        ['assistant', `${h2('美化覆盖范围')}${ul(['<strong>页面外观</strong>：主题预设包、背景画布、遮罩与毛玻璃、强调色与明暗切换。', '<strong>对话气泡</strong>：两侧布局、AI 与提问气泡独立配色、输入框与顶栏同步。', '<strong>Markdown 回复</strong>：Phycat 标题、加粗斜体、高亮、Callout、表格与任务列表。', '<strong>代码块与文件</strong>：代码块顶栏与折叠、语法高亮、文件卡与右侧文件预览。', '<strong>布局与导航</strong>：聊天列宽、Timeline 提问目录、左侧会话面板与右侧状态页。', '<strong>设置与手机端</strong>：完整设置面板、贴边预览、手机底部抽屉与触屏适配。'])}${callout('info', '所有设置只保存在本机浏览器里（localStorage 与 IndexedDB），不会上传到任何服务器。')}${p('从左边挑一章开始吧 →')}`],
      ],
    },
    theme: {
      title: '01 · 主题与背景', timestamp: '12月17日 09:35',
      messages: [
        ['user', '原生界面太素了，我想换成 Claude 或者 Gemini 那种样子，怎么选？'],
        ['assistant', `${h2('九套双模主题')}${p('每套主题都带<strong>浅色</strong>与<strong>深色</strong>两个版本，系统或 Muse 切换明暗时会自动跟着换。')}${table(['主题', '气质', '适合场景'], [['Claude', '奶油暖纸微透卡片', '长文阅读与写作'], ['Gemini', '柔白底色与大圆角胶囊气泡', '轻松对话与日常问答'], ['Codex / ChatGPT', '黑白灰与等宽代码字体', '编程与技术讨论'], ['极光液态玻璃', '晨雾星云渐变与玻璃气泡', '展示氛围感与视觉冲击'], ['书卷暖纸', '纸墨色配霞鹜文楷', '阅读、摘录与笔记'], ['Catppuccin', 'Latte 浅色与 Mocha 深色', '长时间编码与终端风'], ['Tokyo Night', '灰蓝与蓝紫夜色', '夜间写作与代码'], ['森语极简', '青瓷与墨绿', '安静克制的阅读'], ['原版增强', '沿用 Muse 原生配色与字体', '只想保留原味']])}${h3('切换与保存')}${ol([`按 ${kbd('Alt')}+${kbd('B')}，或打开「美化设置 → 外观主题」。`, '点一张主题卡片立即生效；点右上角「复制分享码」可把当前主题发给朋友。', '右上角选择「跟随系统 / 始终浅色 / 始终深色」。', '调好的外观可以另存为<strong>自定义主题</strong>，浅色与深色各存一份。'])}${calloutT('tip', '后悔药', '每次换主题前会自动备份最近 5 次外观，不满意就点「恢复上次外观」。动效与配色旧版本已无痛迁移。')}`],
        ['user', '背景也能换吗？我想用一张壁纸，但怕影响阅读。'],
        ['assistant', `${h2('背景画布')}${table(['背景类型', '说明'], [['渐变预设', '8 款氛围渐变，随主题明暗自动适配'], ['纯色', '取色器与一组推荐色板'], ['图片链接', '粘贴 HTTPS 图片地址'], ['本地图片', '直接上传，缓存到浏览器 IndexedDB']])}${p('背景铺好后，再配合<strong>遮罩与氛围</strong>就能兼顾观感与可读性：')}${ul(['<strong>作用范围</strong>：默认铺满<strong>全局页面</strong>，也可只铺聊天区。', '<strong>遮罩浓度</strong>：控制背景上的阅读遮罩深浅。', '<strong>遮罩色调</strong>：自动、柔白或暗幕。', '<strong>背景模糊</strong>与<strong>毛玻璃开关</strong>：让消息框和输入框透出背后的颜色，同时保持文字清晰。'])}${calloutT('warning', '隐私与可读性', '本地图片只保存在当前浏览器，不会上传。浅色壁纸建议把遮罩浓度调到 45% 以上，或开启文字对比度保护。')}${p('试试把 ==遮罩浓度== 调高一点，再开启==全局页面==，整个界面会更有整体感。')}${quote('背景负责氛围，遮罩负责可读性。')}`],
      ],
    },
    bubble: {
      title: '02 · 气泡与毛玻璃', timestamp: '12月17日 09:45',
      messages: [
        ['user', '怎么让我的提问靠右、AI 回复靠左，气泡还能像玻璃一样通透？'],
        ['assistant', `${h2('两侧对话布局')}${p('开启「<strong>两侧对话布局</strong>」后，我的提问气泡靠右，AI 回复框靠左；鼠标悬停在消息上会显示复制、回复与更多操作栏。')}${h3('四种气泡质感')}${table(['质感', '特点', '适合'], [['无框排版', 'AI 回复无底色，提问保留胶囊', '极简阅读、长文'], ['温润实卡', '柔光实色卡片，稳重耐看', '默认与办公场景'], ['冰透磨砂', '半透明毛玻璃，透出背景', '搭配壁纸与渐变'], ['液态晶透', '强模糊与镜面高光', '展示氛围感与视觉冲击']])}${p('进入「美化设置 → 气泡材质」，AI 回复消息框与我的提问气泡可以<strong>分开设置</strong>：<code>随背景/主题</code>、<code>纯色</code>、<code>渐变</code>，AI 还能选无框、提问可选原生。')}${calloutT('info', '换质感不会冲掉主题配色', '点选质感只调整不透明度、模糊、边框和阴影，颜色仍跟随当前主题。')}`],
        ['user', '透明度调太低怕看不清字，有什么推荐参数？'],
        ['assistant', `${h2('毛玻璃参数建议')}${table(['参数', '作用', '推荐值'], [['不透明度', '气泡底色透出多少背景', 'AI 64% · 提问 22%'], ['模糊度', '背景在气泡后的模糊程度', '16px'], ['饱和度', '透过玻璃的颜色鲜艳度', '145%'], ['圆角', '气泡与卡片的圆润程度', '16px'], ['边框', '无 / 细边 / 高光', '高光'], ['阴影', '无 / 柔和 / 立体', '柔和']])}${p('勾选「<strong>同步输入框和顶栏</strong>」后，输入框、顶栏与气泡会共享同一套材质；「对话建议」按钮还能切换<strong>导引条 / 胶囊 / 极简</strong>三种风格。')}${calloutT('tip', '文字对比度会自动保护', '在纯色或渐变背景下，脚本会校验文字与背景的对比度，必要时自动微调文字色。==不透明度==可以放心调低再观察效果。')}`],
      ],
    },
    typo: {
      title: '03 · 字体与排版', timestamp: '12月17日 10:00',
      messages: [
        ['user', '长文看久了眼睛累，正文和代码字体怎么配更舒服？'],
        ['assistant', `${h2('字体方案')}${table(['场景', '正文字体', '等宽字体', '建议'], [['中文长文', '思源宋体 / 霞鹜文楷', 'JetBrains Mono', '17px · 行高 1.75'], ['技术文档', 'HarmonyOS Sans / 思源黑体', 'Maple Mono', '16px · 行高 1.7'], ['夜间阅读', '霞鹜文楷', 'Fira Code', '16px · 行高 1.85']])}${p('这些在线字体都从 jsDelivr 加载，选中即生效，手机上同样可用；也可以在「自定义字体」里填写本机已安装的字体名。')}${h3('阅读间距')}${ul(['<strong>字号</strong>：12.5–20px，按屏幕距离微调。', '<strong>字重</strong>：300–700，思源宋体建议 450 左右。', '<strong>行高</strong>：1.35–2.1，长文段落 1.75 左右更松弛。', '<strong>字间距</strong>：0–0.08em，中文正文 0.01em 更透气。', '<strong>作用范围</strong>：全局页面或仅聊天区。'])}${calloutT('note', '没有网络也能用', '关闭「自动加载在线 WebFont」后，只会使用本机已安装的字体，页面不会等待网络。')}`],
        ['user', '基础视觉增强都包括什么？引用、表格、任务列表也能一起美化吗？'],
        ['assistant', `${h3('基础视觉增强')}${p('开启后，聊天区会统一优化滚动条、抗锯齿、引用块、行内代码、表格与分割线：')}${taskList([[true, '细滚动条与悬停高亮'], [true, '引用块配色与左边框'], [true, '行内代码 <code>like this</code> 的背景与描边'], [false, '宽表格横向滚动与斑马纹'], [false, '任务列表复选框']])}${p('任务列表会变成可读的复选框样式：')}${taskList([[true, '整理本周笔记'], [true, '验证代码块头部布局'], [false, '补写发布清单']])}${quote('把复杂的内容排清楚，阅读本身就是一种放松。')}${p(`键盘快捷键也会用键帽样式展示：按 ${kbd('Alt')}+${kbd('F')} 打开「字体排版」，按 ${kbd('Alt')}+${kbd('W')} 切换聊天宽度。`)}${calloutT('tip', '一项开关统一控制', '「字体排版 → 基础视觉增强」控制上面这些细节；Phycat 的标题、高亮与 Callout 则在「MD风格」里单独设置。')}`],
      ],
    },
    markdown: {
      title: '04 · Markdown 风格', timestamp: '12月17日 10:15',
      messages: [
        ['user', '能完整演示一下 Muse Enhance 的 Markdown 排版吗？从标题到高亮都想看。'],
        ['assistant', `${h1('Phycat Markdown 排版演示')}${p('这一段回复本身就是一份排版样例：<strong>加粗</strong>、<em>斜体</em>、<code>行内代码</code>、==荧光高亮== 与 ==🔴红色高亮== 都会在生成后自动套用 Phycat 风格。')}${h2('标题层级')}${h3('三级标题 · 青色圆点')}${p('三级到六级标题前会显示等级圆点，方便快速扫读结构。')}${h4('四级标题 · 段落小标题')}${p('四级标题适合放在长段落之间做分隔。')}${h5('五级标题 · 补充说明')}${h6('六级标题 · 细节标签')}${h2('行内样式')}${p('六种彩色高亮：==🔴红色==、==🟠橙色==、==🟡黄色==、==🟢绿色==、==🔵蓝色==、==🟣紫色==；普通高亮用 ==双等号包裹== 即可。')}${p('还有 <strong>加粗强调色</strong>、<em>波浪下划线斜体</em>、<code>行内代码</code> 与 <code>==高亮写法==</code>。')}${h2('Callout 提示框')}${p('以 <code>&gt; [!tip]</code> 开头的引用会渲染成 Callout，一共支持 15 种类型：')}${callout('tip', '提示：把最常用的结论放进 Tip，读者第一眼就能看到。')}${calloutT('warning', '注意：警告框适合放风险与前置条件', '比如：删除配置前请先导出备份。')}${callout('success', '成功：所有检查项通过后再打 tag，发版会自动生成校验和。')}${callout('note', '备注：Callout 支持标题、图标、折叠与右下角淡水印。')}${h2('表格、列表与引用')}${table(['写法', '渲染效果', '使用场景'], [['<code>**文字**</code>', '<strong>文字</strong>', '强调关键词'], ['<code>==文字==</code>', '==文字==', '荧光标记重点'], ['<code>&gt; 引用</code>', '引用块', '摘录原文或备注'], ['<code>&gt; [!tip]</code>', 'Callout 提示框', '提示、警告与总结']])}${quote('把想法留在这里，让文字自己发光。')}${p('列表也支持缩进与任务复选框：')}${ul(['常用语法' + ul(['标题：<code>#</code> 到 <code>######</code>', '强调：<strong>加粗</strong>、<em>斜体</em>、<code>行内代码</code>']), '表格、引用与分割线'])}${hr()}`],
        ['user', '提示框能折叠吗？配色能不能自己改？'],
        ['assistant', `${h3('可折叠 Callout')}${p('在类型后加 <code>+</code> 或 <code>-</code> 就能折叠：加号默认展开，减号默认收起，点标题栏或右侧箭头切换。')}${calloutT('tip', '点击右侧箭头试试折叠', '这里是一段可折叠的内容。折叠状态不会影响复制，展开后动画会跟随系统的「减少动态效果」设置。', '+')}${calloutT('note', '默认收起的提示框', '这段内容默认处于折叠状态，点一下标题即可展开。', '-')}${h3('配色主题')}${p('在「美化设置 → MD风格」里可以切换 <strong>16 套 Phycat 配色</strong>，也能导入 Phycat 配色生成器导出的 JSON 文件。')}${ol(['打开「MD风格 → 解析 Callout」保持开启。', '在「配色主题」里选一套配色，或粘贴自定义配色 JSON。', '标题对齐、H2 样式、水印和高亮标记都能单独开关。'])}${calloutT('tip', '水印也能单独关闭', 'Callout 右下角的淡水印由「MD风格 → 水印」开关控制。')}`],
        ['user', '标题样式和配色还能怎么调？'],
        ['assistant', `${ul(['<strong>H1 对齐</strong>：左对齐或居中，居中时下划线会跟着收拢。', '<strong>H2 样式</strong>：胶囊或双子塔；双子塔悬停时左侧双塔会变高变粗。', '<strong>强调色</strong>：跟随主题强调色，改主题时自动同步。', '<strong>自定义配色</strong>：调整后的配色可以保存，分享码里也可以附带。'])}${callout('info', '所有开关都在「MD风格」里，改完立刻在聊天区与预览卡中生效。')}`],
      ],
    },
    code: {
      title: '05 · 代码块与文件', timestamp: '12月17日 10:30',
      messages: [
        ['user', '代码块都会美化哪些地方？'],
        ['assistant', `${h2('代码块外观')}${p('代码块会换成编辑器风格：顶栏显示语言与行数，带三色圆点、行号和复制 / 下载按钮：')}${ul(['<strong>顶栏</strong>：语言标签、行数与原生复制 / 下载按钮整合在同一行。', '<strong>行号与 Mac 三色圆点</strong>：默认开启，可在设置里关闭。', '<strong>高亮主题</strong>：8 套主题，选「自动」时跟随当前外观明暗。', '<strong>自动换行</strong>：长行可开启换行，避免横向滚动。'])}${codeBlock('typescript', `interface User {
  id: number;
  name: string;
  role: "admin" | "member";
}

function greet(user: User): string {
  return \`你好，\${user.name}（\${user.role}）\`;
}

const current: User = { id: 1, name: "Muse", role: "admin" };
console.log(greet(current));`)}`],
        ['user', '给我一段超过 40 行的代码，看看折叠效果。'],
        ['assistant', `${h2('长代码块自动折叠')}${p('默认超过 40 行会自动折叠，点击工具栏的「展开」即可查看全部；阈值可以在设置里调到 0–200 行。')}${codeBlock('typescript', `export const items = [\n${longLines}\n];\n\nexport const enabled = items.filter((item) => item.enabled);\nconsole.log(enabled.length);`)}${calloutT('tip', '折叠不影响复制', '复制按钮始终复制完整代码；行号、语言标签和按钮位置都保持固定。')}`],
        ['user', '代码高亮主题能换吗？Markdown 文件能直接在对话里预览吗？'],
        ['assistant', `${h2('代码高亮主题')}${table(['主题', '风格'], [['自动', '跟随当前外观的明暗自动选择'], ['One Dark', '经典深色，柔和低对比'], ['Tokyo Night', '深色蓝紫 / 日间浅蓝两套'], ['GitHub', 'GitHub Dark / Light 两套'], ['Catppuccin', 'Mocha 深色 / Latte 浅色两套'], ['Nord', '冷灰蓝北极风']])}${h2('文件预览')}${p('对话里收到的 Markdown 附件会显示成文件卡：文件名、扩展名徽标和正文预览。==点击文件卡==会在右侧展开预览面板。')}${fileCard('代码块与文件手册.md', 'MD', ['# 代码块与文件手册', '文件卡最宽 560px，超出高度后在卡片内部滚动。', '右侧预览最宽 760px 居中，正文栏宽度可调 660–1200px。'])}${calloutT('note', '文件预览 Markdown', '在「MD风格 → 文件预览 Markdown」里可以开启 Phycat 排版与调整预览正文栏宽度；可编辑预览保持零 DOM 变更。')}`],
      ],
    },
    layout: {
      title: '06 · 布局与面板', timestamp: '12月17日 10:45',
      messages: [
        ['user', '聊天区宽度能调吗？有没有快捷键？'],
        ['assistant', `${h2('聊天列宽')}${p('聊天区宽度在 <strong>820–1680px</strong> 之间可调，设置里有 960 / 1100 / 1180 / 1320 / 1480 五个常用档位芯片。')}${p(`按 ${kbd('Alt')}+${kbd('W')} 可以在常用宽度之间循环切换。`)}${callout('tip', '配合「贴边预览」使用：打开设置面板的同时观察聊天区宽度变化，找到最舒服的阅读行长。')}`],
        ['user', '对话很长时，怎么快速跳到某一条提问？'],
        ['assistant', `${h2('Timeline 提问目录')}${p('当一段对话里有两条以上提问时，聊天区内侧会出现 <strong>Timeline 目录</strong>：')}${ul(['<strong>展开方式</strong>：悬停或点击展开，位置可在左侧或右侧。', '<strong>快速跳转</strong>：点击刻度或标题跳到对应提问，支持搜索与临时固定。', '<strong>回到顶部/底部</strong>：目录底部提供一键跳转按钮。', '<strong>样式自定义</strong>：默认跟随气泡材质，也可单独调模式、颜色、不透明度、模糊、饱和度、圆角、边框和阴影。', '<strong>手机端</strong>：目录停靠底部，按住抓手可以拖动位置。'])}${calloutT('info', '这段对话就是现成的演示', '当前对话已经有 4 条提问，目录里会出现 4 个条目，直接点一下就能试。')}`],
        ['user', '原生左侧面板和右侧状态页是纯色的，也能美化吗？'],
        ['assistant', `${h2('侧边面板材质')}${p('Muse 原生的<strong>左侧会话列表</strong>和<strong>右侧状态页</strong>原本是纯色背景，现在默认套用<strong>跟随气泡材质</strong>的毛玻璃效果。')}${table(['参数', '默认值', '说明'], [['跟随气泡材质', '开启', '沿用 AI 回复框的底色、模糊、圆角、边框与阴影'], ['模式', '随明暗', '随明暗 / 纯色 / 渐变 / 无框'], ['不透明度', '70%', '控制面板底色透出背景的程度'], ['模糊 / 饱和度', '26px / 145%', '毛玻璃的模糊与增色强度'], ['圆角 / 边框 / 阴影', '16px / 细边 / 柔和', '与整体界面材质保持一致']])}${p('在「布局导航 → 侧边面板」关闭「面板跟随气泡材质」后，就能单独调整这些参数。')}${calloutT('note', '无障碍降级', '系统开启「减少透明效果」时，面板会自动降级为不透明底色；手机端的侧栏抽屉和底部状态弹窗同样套用这套材质。')}`],
        ['user', '目录卡片和侧边面板可以分开调吗？'],
        ['assistant', `${p('可以的，两者完全独立：')}${table(['对象', '跟随选项', '独立后可调'], [['Timeline 目录卡片', '目录卡片跟随气泡材质', '模式、双色、不透明度、模糊、饱和度、圆角、边框、阴影'], ['侧边面板', '面板跟随气泡材质', '模式、双色、不透明度、模糊、饱和度、圆角、边框、阴影']])}${callout('tip', '两个分组底部都有「重置」按钮，调乱了可以一键恢复该组的默认值。')}`],
      ],
    },
    settings: {
      title: '07 · 设置与效率', timestamp: '12月17日 11:00',
      messages: [
        ['user', '美化设置在哪里打开？里面都有哪些分栏？'],
        ['assistant', `${h2('打开方式')}${ol(['打开 Muse 自己的设置，左栏会多出一项「<strong>美化设置</strong>」，点它即可。', `直接按 ${kbd('Alt')}+${kbd(',')} 打开或关闭美化设置。`, '也可以在「通用与数据 → 入口与打开方式」里打开右上胶囊或左下悬浮入口。', '手机上点顶栏的圆形美化按钮，或从 Muse 设置里点「美化设置」。'])}${h2('七个分栏')}${table(['分栏', '负责什么'], [['外观主题', '主题预设包、背景画布、遮罩与氛围'], ['气泡材质', '对话布局、气泡质感、毛玻璃与对话建议'], ['字体排版', '字体、字号、行距、阅读增强'], ['MD风格', 'Phycat 排版、Callout、代码块与文件预览'], ['布局导航', '聊天列宽、侧边面板、Timeline 提问目录'], ['效率增强', '自动审批与会话工作流'], ['通用与数据', '入口、快捷键、配置备份、自定义 CSS']])}${calloutT('tip', '贴边预览', '面板右上角的「贴边预览」会把面板缩成右侧抽屉；也可以勾选「默认贴边预览」，下次打开直接贴边。')}`],
        ['user', '我换电脑了，怎么把现在这套配置带过去？自定义 CSS 在哪改？'],
        ['assistant', `${h2('配置备份与分享')}${table(['方式', '用途'], [['复制配置 JSON', '完整备份当前全部设置，用于自己换设备'], ['复制分享码', '生成简短分享码，可附带自定义 CSS 与自定义 Phycat 配色'], ['导入配置或分享码', '粘贴 JSON 或分享码一键恢复']])}${ul(['分享码只编码与默认值的差量，导入前会提示包含哪些内容。', '导入外部链接（在线字体、背景图片）时会逐项确认域名，非 https 链接会被丢弃。', '自定义 CSS 在「通用与数据 → 高级自定义」开启，可勾选「实时应用」；在网址后加 <code>?mcb-safe=1</code> 可进入安全模式临时停用。'])}${h3('快捷键速查')}${table(['功能', '快捷键'], [['打开 / 关闭美化设置', `${kbd('Alt')} + ${kbd(',')}`], ['外观主题', `${kbd('Alt')} + ${kbd('B')}`], ['气泡材质', `${kbd('Alt')} + ${kbd('M')}`], ['字体排版', `${kbd('Alt')} + ${kbd('F')}`], ['MD风格', `${kbd('Alt')} + ${kbd('P')}`], ['切换聊天列宽', `${kbd('Alt')} + ${kbd('W')}`], ['开关 Timeline 目录', `${kbd('Alt')} + ${kbd('T')}`]])}${calloutT('warning', '分享前请确认', '导出时如果包含带参数的链接或自定义 CSS，面板会提醒检查后再分享。')}`],
        ['user', '效率增强里的自动审批是什么？会替我乱点吗？'],
        ['assistant', `${h2('自动审批')}${p('Muse 弹出审批卡时，插件可以按你设定的规则替你点「允许」：')}${ul(['<strong>默认信任模式</strong>：只放行可信清单里的站点与操作，清单为空时一张都不点。', '<strong>安全边界</strong>：购买、结账、支付类卡片在任何模式下都不会自动放行。', '<strong>等你决定</strong>：不能自动放行的卡会收进右下角浮层，写清是哪个站点、要做什么、为什么没放行。', '<strong>可控可查</strong>：记录里可以直接信任或撤销，可信清单与记录支持导出导入。'])}${calloutT('warning', '不是美化功能，但属于同一套脚本能力', '自动审批在「美化设置 → 效率增强」里管理；扩展版还在工具栏 popup 提供总开关、主题快切、明暗三态与 Timeline 开关。')}`],
      ],
    },
    mobile: {
      title: '08 · 手机端与排错', timestamp: '12月17日 11:15',
      messages: [
        ['user', '手机上也能用吗？设置面板和 Timeline 怎么操作？'],
        ['assistant', `${h2('手机端适配')}${table(['区域', '手机端表现'], [['设置入口', '顶栏圆形美化按钮，与「邀请」按钮并排'], ['设置面板', '从底部滑出的抽屉，分栏可横向滑动'], ['Timeline', '底部目录，屏幕侧边有可拖动的抓手'], ['气泡操作栏', '常显，直接点得到，不需要悬停'], ['字体', '在线字体同样生效，不依赖手机本地字体']])}${ul(['触屏按钮高度不小于 36px，滑块手柄 22px。', '输入框使用 16px 字号，避免 iPhone 聚焦时自动放大页面。', '软键盘弹出时设置面板跟着上移；宽表格与长公式可横向滑动。', '面板与目录的进出场动效跟随系统的「减少动态效果」设置。'])}${calloutT('tip', '拖动目录', '在手机上按住目录抓手可以拖动位置，松手后会停靠在最近的一侧。')}`],
        ['user', '装上没变化、字体没生效、主题换乱了，分别怎么办？'],
        ['assistant', `${h2('常见问题排查')}${table(['现象', '解决办法'], [['页面没变化', '确认脚本或扩展已启用并刷新页面；Chrome 138+ 需在扩展管理里打开「允许用户脚本」'], ['字体没生效', '在线字体需要联网加载，稍等几秒；也可关闭「自动加载在线 WebFont」改用本机字体'], ['主题换乱了', '打开「外观主题」点「恢复上次外观」，可退回最近 5 次备份'], ['自定义 CSS 出问题', '在网址后加 <code>?mcb-safe=1</code> 进入安全模式，或关闭「启用自定义 CSS」'], ['原生设置里没有入口', `按 ${kbd('Alt')}+${kbd(',')} 或从脚本菜单打开独立设置窗`]])}${fileCard('排错清单.md', 'MD', ['# 常见问题排错清单', '1. 页面没变化：确认脚本启用并刷新', '2. 字体没生效：等待加载或改用本机字体', '3. 主题换乱：外观主题 → 恢复上次外观'])}${calloutT('info', '隐私', '所有设置与壁纸只保存在这台设备的浏览器里（localStorage 与 IndexedDB），不会上传到任何服务器。')}${calloutT('warning', '浏览器下限', '样式大量使用 color-mix()、:has()、容器查询与 dvh，建议 Safari 16.4+ / Firefox 121+ 及同期 Chromium 内核浏览器。')}${quote('先恢复默认，再一点点调，是排查外观问题最快的办法。')}`],
      ],
    },
    report: {
      title: '场景·项目周报', timestamp: '12月17日 11:30',
      messages: [
        ['user', '帮我把本周的项目进展整理成周报，重点标出风险，下周计划也列一下。'],
        ['assistant', `${h2('项目周报 · 第 51 周')}${calloutT('success', '本周结论', '核心功能按期推进，发布准备完成度约 80%；主要风险集中在接口联调与验收时间。')}${h3('本周进展')}${table(['模块', '进度', '状态'], [['主题与背景引擎', '已完成', '✅ 已验收'], ['气泡与毛玻璃', '已完成', '✅ 已验收'], ['文件预览 Markdown', '联调中', '🟡 等待接口'], ['移动端设置抽屉', '进行中', '🔵 本周完成 70%']])}${h3('风险与阻塞')}${calloutT('warning', '接口联调延期', '依赖的上游接口预计推迟 2 天，可能影响文件预览的验收节奏。建议先用 Mock 数据完成前端自测。')}${ul(['接口联调：每天同步一次阻塞点，必要时升级到项目群。', '验收排期：预留 ==半天缓冲时间==，避免周五集中验收。'])}${h3('下周计划')}${ol(['完成文件预览接口联调并补齐回归测试。', '整理发布检查清单，确认版本号为补丁号。', '在手机上复查设置面板与 Timeline 抓手的交互。'])}${p('相关附件：')}${fileCard('项目周报.md', 'MD', ['# 项目周报 · 第 51 周', '本周核心功能按期推进，完成度约 80%。', '风险：接口联调延期，建议先 Mock 自测。'])}`],
        ['user', '把「下周计划」改得更具体，每条加上负责人和截止时间。'],
        ['assistant', `${h3('下周计划（含负责人）')}${table(['事项', '负责人', '截止时间'], [['完成文件预览接口联调', '前端 A 同学', '周三 18:00'], ['补齐回归测试与文档', '测试 B 同学', '周四 12:00'], ['移动端设置面板复查', '设计 C 同学', '周五 16:00'], ['发布前检查与打 tag', '项目负责人', '周五 18:00']])}${calloutT('tip', '留出缓冲', '==周五下午不做新需求==，只做验收与发布准备，给风险留出处理时间。')}${p('需要的话，我可以把这份周报导出成 Markdown 文件，方便贴到团队文档里。')}`],
      ],
    },
    travel: {
      title: '场景·旅行规划', timestamp: '12月17日 11:45',
      messages: [
        ['user', '帮我规划一个杭州周末两日游，不要太赶，带上预算和雨天备选。'],
        ['assistant', `${h1('杭州周末两日轻旅行')}${calloutT('tip', '节奏建议', '两天只安排一个核心片区，每天留出 2 小时自由时间；西湖景区周末人多，尽量早上出发。')}${h2('行程安排')}${table(['时间', '安排', '备注'], [['周六上午', '西湖断桥 → 白堤 → 孤山', '建议 8:30 前到，避开人流'], ['周六下午', '中国美院象山校区 / 南宋御街', '二选一，不赶路'], ['周六晚上', '河坊街吃晚饭，早点回酒店', '步行或地铁出行'], ['周日上午', '灵隐寺 + 飞来峰', '提前预约门票'], ['周日下午', '龙井村喝茶，返回', '15:30 前返程']])}${h2('预算参考')}${table(['项目', '预估'], [['住宿（1 晚）', '¥450–650'], ['餐饮', '¥300'], ['门票与交通', '¥220'], ['合计', '¥970–1170 / 人']])}${calloutT('warning', '雨天备选', '如果下雨，把西湖步行换成浙江省博物馆 + 中国丝绸博物馆，晚上改看西湖音乐喷泉（视天气开放）。')}${h2('出发清单')}${taskList([[true, '身份证、充电宝、雨伞'], [true, '提前预约灵隐寺门票'], [false, '确认酒店入住时间'], [false, '下载离线地图']])}${fileCard('旅行计划.md', 'MD', ['# 杭州周末两日轻旅行', '西湖 → 美院 → 灵隐寺 → 龙井村。', '预算约 ¥970–1170/人，含雨天备选方案。'])}`],
        ['user', '如果同行有位长辈，行程要怎么调整？'],
        ['assistant', `${h3('适老化调整')}${ul(['减少步行：西湖段改为<strong>观光车 + 游船</strong>，灵隐寺选<strong>电瓶车</strong>直达。', '每天只保留 1–2 个核心点，午后安排<strong>酒店休息 1.5 小时</strong>。', '餐厅优先选有座位、少排队的老字号，==提前电话确认==营业时间。', '随身携带常用药与保温杯，行程中标注最近的医院位置。'])}${calloutT('tip', '把决定权留出来', '给长辈两个备选活动，当天按体力和天气再选，旅行体验会更松弛。')}${quote('好的旅行计划不是排得满，而是每一步都有退路。')}`],
      ],
    },
    notes: {
      title: '场景·读书笔记', timestamp: '12月17日 12:00',
      messages: [
        ['user', '帮我整理《原则》的读书笔记，要有核心观点、摘录和可以立刻用上的行动。'],
        ['assistant', `${h1('《原则》读书笔记')}${calloutT('info', '一句话总结', '把生活和工作中遇到的问题，写成可复用的原则，并不断用结果检验和更新它。')}${h2('核心观点')}${ol(['<strong>痛苦 + 反思 = 进步</strong>：遇到挫折时先问「这件事教会了我什么」。', '<strong>极度求真与极度透明</strong>：让问题尽早暴露，而不是等到最后。', '<strong>创意择优</strong>：决策时看观点的可信度，而不是看职位高低。', '<strong>把原则写下来</strong>：重复出现的问题值得沉淀成检查清单。'])}${h2('书中摘录')}${quote('我们无法预测未来，但可以让自己在遇到各种情况时，有一套更好的应对方式。')}${quote('如果你不觉得一年前的自己是个蠢货，那说明你这一年没学到什么东西。')}${h2('立刻能用的行动')}${taskList([[true, '每周日花 20 分钟复盘一次：本周最大的问题是什么？'], [false, '把重复犯的错误写成一条检查项'], [false, '做重要决定前，先写下判断依据和可信度'], [false, '一个月后回看，更新已经过时的原则']])}${calloutT('warning', '别急着全盘照搬', '书里的原则来自作者的经历。读完后挑 2–3 条与自己最相关先试用，==适合自己的才算数==。')}${fileCard('读书笔记.md', 'MD', ['# 《原则》读书笔记', '核心观点：痛苦 + 反思 = 进步。', '摘录、行动清单与读书方法。'])}`],
        ['user', '把这份笔记改写成适合发在读书群的短分享，控制在 300 字以内。'],
        ['assistant', `${h3('读书群短分享')}${p('这周重读《原则》，最打动我的一点是：<strong>痛苦 + 反思 = 进步</strong>。')}${p('作者把一生中反复遇到的问题都写成原则，再用结果不断修正。读完最大的启发是：与其反复踩同一个坑，不如把每次坑都记成一条检查项。')}${p('我自己准备先做三件小事：每周复盘一次、把重复犯的错写下来、重要决定前先写下判断依据。')}${callout('tip', '如果你也在读这本书，欢迎在群里交换一条你正在用的原则。')}`],
      ],
    },
    'prompt-callout': {
      title: '提示词·Callout 模板', timestamp: '12月17日 12:15',
      messages: [
        ['user', '怎么让 AI 在回复时主动使用 Callout 和其他 Markdown 格式？给我可以直接复制的提示词。'],
        ['assistant', `${h1('让回复用上 Callout 的提示词')}${p('把下面这段提示词放在每次对话的开头，或者写进自定义指令里：')}${codeBlock('markdown', `你是一名擅长结构化表达的中文助手。请始终保持以下 Markdown 排版习惯：

- 用 ## / ### 分级标题组织长回答，每节不超过 180 字。
- 结论、风险、注意事项分别用 Callout 标出：
  > [!tip] 关键提示
  > [!warning] 风险与前置条件
  > [!success] 完成标准
  > [!info] 背景说明
- 对比信息优先用表格呈现；步骤用有序列表；清单用任务列表。
- 每段最多强调 2 处：用 **加粗** 标关键词，用 ==双等号== 标重点句。
- 代码必须带语言标签，并保持可复制、可运行。`)}${h3('效果示例')}${calloutT('tip', '结论先行', '回答先用一句结论 + 一个 Tip，再展开步骤与表格。')}${calloutT('warning', '需要用户确认的前提', '涉及费用、删除或发布时，单独用 Warning 标出。')}${p('保存这张速查卡，下次直接复制：')}${fileCard('Callout提示词汇总.md', 'MD', ['# Callout 提示词汇总', '1. 通用 Markdown 排版提示词', '2. 周报 / 方案对比 / 复盘模板与 Callout 示例'])}`],
        ['user', '除了通用提示词，有没有针对周报和方案对比的现成模板？'],
        ['assistant', `${h3('周报模板')}${codeBlock('markdown', `请用以下结构整理本周周报：
1. 开头用 > [!success] 写本周一句话结论。
2. "本周进展"用表格（事项 | 进度 | 状态）。
3. 风险与阻塞用 > [!warning] 单独标出，并给出应对建议。
4. "下周计划"用有序列表，每条带负责人与截止时间。`)}${h3('方案对比模板')}${codeBlock('markdown', `请对比以下方案，并按这种格式输出：
1. 用表格列出（方案 | 优点 | 风险 | 适用场景）。
2. 用 > [!tip] 给出你的推荐与理由。
3. 用 > [!note] 补充我没有考虑到但值得验证的假设。`)}${calloutT('tip', '提示词越具体越稳定', '明确告诉 AI 用哪几种 Callout、哪几种表格列名、每段多长，输出会稳定很多。')}`],
      ],
    },
    'prompt-md': {
      title: '提示词·MD 排版模板', timestamp: '12月17日 12:30',
      messages: [
        ['user', '再给我几套不同场景的 Markdown 提示词：会议纪要、读书笔记和代码讲解。'],
        ['assistant', `${h1('Markdown 提示词模板')}${h3('会议纪要')}${codeBlock('markdown', `请把下面的会议内容整理成纪要：
- 用 ### 小标题分成：结论、待办、风险。
- 结论用 > [!success] 标出；风险用 > [!warning] 标出。
- 待办用表格（事项 | 负责人 | 截止时间）。
- 全文控制在 400 字以内，保留原始数字和日期。`)}${h3('读书笔记')}${codeBlock('markdown', `请把以下内容整理成读书笔记：
1. 一句话总结放在 > [!info] 里。
2. 核心观点用有序列表，每条不超过 30 字。
3. 原文摘录用引用块，保留出处。
4. 最后列出 3 条本周就能执行的行动。`)}${h3('代码讲解')}${codeBlock('markdown', `请按以下结构讲解这段代码：
1. 先用一句话说明它解决什么问题。
2. 贴出关键代码块（带语言标签，只保留必要行）。
3. 用 > [!tip] 写出最容易踩的坑，用 > [!warning] 写出边界条件。
4. 最后给出一个最小可运行的调用示例。`)}${fileCard('Markdown提示词模板.md', 'MD', ['# Markdown 提示词模板', '会议纪要、读书笔记、代码讲解三套模板。', '每套都包含结构要求与 Callout 用法。'])}`],
        ['user', '这些东西怎么保存，下次新开对话不用重新写？'],
        ['assistant', `${ol(['把最常用的提示词保存到 Muse 的自定义指令或备忘录里，新对话开头粘一次。', '把需求写成固定的「角色 + 结构 + 格式 + 限制」四段式，复用性最好。', '本页的提示词卡片可以直接复制；也可以点文件卡在右侧预览完整版。'])}${calloutT('tip', '格式要求写在最后', '把 Callout、表格、标题等格式要求放在提示词末尾，AI 执行起来更稳定。')}${callout('note', '提示词只是表达方式的约定，内容准确性仍需要自己核对。')}`],
      ],
    },
  };

  // Follow-up suggestions: { target } jumps to another chapter for the demo; plain text simulates a send.
  const SUGGESTIONS = {
    main: [{ text: '带我去看 01 · 主题与背景', target: 'theme' }, { text: '直接看 04 · Markdown 风格', target: 'markdown' }, { text: '打开 提示词·Callout 模板', target: 'prompt-callout' }],
    theme: [{ text: '再看看 02 · 气泡与毛玻璃', target: 'bubble' }, '把背景换成极光液态玻璃', '帮我保存一套自定义主题'],
    bubble: [{ text: '看看 03 · 字体与排版', target: 'typo' }, '把气泡改成液态晶透', '对话建议有哪三种风格？'],
    typo: [{ text: '看看 04 · Markdown 风格', target: 'markdown' }, '思源宋体和霞鹜文楷怎么选？', '帮我调一份适合长文的参数'],
    markdown: [{ text: '看看 05 · 代码块与文件', target: 'code' }, '演示折叠 Callout 的两种写法', '导入 Phycat 配色生成器 JSON'],
    code: [{ text: '看看 06 · 布局与面板', target: 'layout' }, '把 44 行代码展开看看', '高亮主题换成 Tokyo Night'],
    layout: [{ text: '看看 07 · 设置与效率', target: 'settings' }, '把聊天区宽度调到 1320px', '侧边面板换成渐变材质'],
    settings: [{ text: '看看 08 · 手机端与排错', target: 'mobile' }, '复制一份配置 JSON', '打开自动审批设置'],
    mobile: [{ text: '回到主聊天目录', target: 'main' }, '试试安全模式 ?mcb-safe=1', '再看一次手机端适配'],
    report: ['把周报导出成 Markdown', '补充一条风险项', '改写得更简洁一点'],
    travel: ['加一份美食推荐清单', '把预算控制在 800 元内', '给长辈安排一条轻松路线'],
    notes: ['再整理 3 条可执行行动', '换成读书群分享风格', '推荐下一本同主题的书'],
    'prompt-callout': ['再来一套复盘模板', '把 Callout 类型扩展成表格', '解释一下折叠 Callout 怎么写'],
    'prompt-md': ['给我一套简历优化提示词', '把模板保存为常用指令', { text: '回到主聊天目录', target: 'main' }],
  };
  for (const [key, items] of Object.entries(SUGGESTIONS)) if (CONVERSATIONS[key]) CONVERSATIONS[key].suggestions = items;

  // Render conversation data into the same DOM shape as the static default chat.
  function renderConversation(conv) {
    const wrap = document.createElement('div');
    wrap.innerHTML = `<div class="pt-10 pb-4 text-center"><span class="text-caption-1 text-text-secondary">${esc(conv.timestamp)}</span></div>`;
    conv.messages.forEach(([role, html], i) => {
      const id = `preview-${conv.title}-${i}`;
      wrap.insertAdjacentHTML('beforeend', role === 'user' ? userMessage(id, html) : assistantMessage(id, html));
    });
    if (conv.suggestions?.length) wrap.insertAdjacentHTML('beforeend', suggestionBlock(conv.suggestions));
    return wrap.innerHTML;
  }

  window.MusePreviewData = {
    conversations: CONVERSATIONS,
    renderConversation,
    userMessage,
    assistantMessage,
    codeBlock,
    fileCard,
    suggestionBlock,
  };
})();
