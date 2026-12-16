const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
void (async () => {
  $('diag').textContent = JSON.stringify(
    { version: '0.20.1', storage: 'local+sync mirror', approval: 'moved into the in-page 效率增强 tab' },
    null,
    2,
  );
})();
