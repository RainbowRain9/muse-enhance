declare namespace chrome {
  namespace runtime {
    const id: string | undefined;
    function getURL(path: string): string;
    const onMessage: { addListener(fn: (msg: any, sender: any, reply: (v?: any) => void) => boolean | void): void };
    const onInstalled: { addListener(fn: (d: { reason: string }) => void): void };
    function sendMessage(msg: any): Promise<any>;
    function openOptionsPage(): Promise<void>;
    function getManifest(): { version: string };
  }
  namespace tabs {
    function query(q: any): Promise<any[]>;
    function sendMessage(id: number, msg: any): Promise<any>;
    function create(p: any): Promise<any>;
    function update(id: number, p: any): Promise<any>;
    function reload(id?: number): Promise<void>;
    const onUpdated: { addListener(fn: (id: number, info: any, tab: any) => void): void };
    const onActivated: { addListener(fn: (info: any) => void): void };
  }
  namespace windows {
    function update(id: number, p: any): Promise<any>;
  }
  namespace storage {
    interface Area {
      get(keys?: any): Promise<any>;
      set(items: any): Promise<void>;
      remove(keys: any): Promise<void>;
    }
    const local: Area;
    const sync: Area;
    const onChanged: { addListener(fn: (changes: any, area: string) => void): void };
  }
  namespace action {
    function getBadgeText(p: { tabId: number }): Promise<string>;
    function setBadgeText(p: any): Promise<void>;
    function setBadgeBackgroundColor(p: any): Promise<void>;
    function setTitle(p: any): Promise<void>;
  }
  namespace contextMenus {
    function create(p: any): void;
    function removeAll(): Promise<void>;
    const onClicked: { addListener(fn: (info: any, tab?: any) => void): void };
  }
  namespace commands {
    const onCommand: { addListener(fn: (cmd: string, tab?: any) => void): void };
  }
}
