// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';

const read = (path: string) => readFileSync(path, 'utf8');
const pkg = JSON.parse(read('package.json'));
const ci = read('.github/workflows/ci.yml');
const release = read('.github/workflows/release.yml');
const dependabot = read('.github/dependabot.yml');

describe('CI gate (batch 2 T1)', () => {
  it('runs verify + budget on push to main and on pull requests, read-only', () => {
    expect(ci).toMatch(/push:\s*\n\s*branches:\s*\n\s*- main/);
    expect(ci).toContain('pull_request:');
    expect(ci).toMatch(/permissions:\s*\n\s*contents: read/);
    expect(ci).not.toContain('contents: write');
    expect(ci).toContain('pnpm install --frozen-lockfile');
    expect(ci).toMatch(/run: pnpm verify[\s\S]+run: pnpm check:budget/);
  });

  it('pins Node 24 and the exact pnpm from packageManager in both workflows', () => {
    expect(pkg.packageManager).toBe('pnpm@10.34.10');
    expect(pkg.engines.node).toContain('24');
    for (const workflow of [ci, release]) {
      expect(workflow).toContain('node-version: 24');
      expect(workflow).toContain('version: 10.34.10');
      expect(workflow).toContain('pnpm install --frozen-lockfile');
    }
  });

  it('pins every action to a full commit SHA with a version comment, never a floating tag', () => {
    for (const workflow of [ci, release]) {
      const uses = [...workflow.matchAll(/uses:\s*(\S+)(?:\s*#\s*(\S+))?/g)];
      expect(uses.length).toBeGreaterThanOrEqual(3);
      for (const [, ref, comment] of uses) {
        expect(ref).toMatch(/^[\w-]+\/[\w-]+@[0-9a-f]{40}$/);
        expect(comment).toMatch(/^v\d+\.\d+\.\d+$/);
      }
    }
  });
});

describe('release gate (batch 2 T1 / supply chain)', () => {
  it('checks out the requested tag and asserts it equals v + package.json version at HEAD', () => {
    // biome-ignore lint/suspicious/noTemplateCurlyInString: 断言的是 workflow 原文，${{ }} 是 GitHub Actions 字面语法
    expect(release).toContain('ref: ${{ inputs.tag || github.ref }}');
    expect(release).toContain('fetch-depth: 0');
    expect(release).toContain("require('./package.json').version");
    expect(release).toContain('if [ "$TAG_NAME" != "v$version" ]');
    expect(release).toContain('git rev-list -n 1 "$TAG_NAME"');
    expect(release).toContain('git rev-parse HEAD');
  });

  it('requires explicit confirmation before overwriting an existing release', () => {
    expect(release).toMatch(/overwrite_existing:[\s\S]*?type: boolean[\s\S]*?default: false/);
    expect(release).toContain('if [ "$OVERWRITE_EXISTING" != "true" ]');
    // --clobber 只出现在确认守卫之后。
    expect(release.indexOf('OVERWRITE_EXISTING')).toBeLessThan(release.indexOf('--clobber'));
  });

  it('creates releases with --verify-tag and uploads a sha256 checksum asset', () => {
    expect(release).toContain('gh release create');
    expect(release).toContain('--verify-tag');
    expect(release).toContain('sha256sum muse-enhance.user.js > muse-enhance.user.js.sha256');
    expect(release.match(/muse-enhance\.user\.js\.sha256/g)!.length).toBeGreaterThanOrEqual(3);
  });

  it('derives release notes from the CHANGELOG section for the tag, never generated/empty notes', () => {
    expect(release).toContain('node scripts/extract-changelog.mjs "$TAG_NAME" --out release-notes.md');
    expect(release).toContain('--notes-file release-notes.md');
    expect(release).not.toContain('--generate-notes');
    // 截取步骤必须在发布步骤之前，段落缺失时先失败。
    expect(release.indexOf('extract-changelog')).toBeLessThan(release.indexOf('gh release create'));
    expect(existsSync('scripts/extract-changelog.mjs')).toBe(true);
  });

  it('scopes write permission to the release job only', () => {
    expect(release).toMatch(/^permissions: \{\}$/m);
    expect(release).toMatch(/jobs:\s*\n\s*release:[\s\S]*?permissions:\s*\n\s*contents: write/);
  });

  it('publishes the preview demo to GitHub Pages after every successful release', () => {
    expect(release).toMatch(/deploy-demo:[\s\S]*needs: release/);
    expect(release).toMatch(
      /deploy-demo:[\s\S]*permissions:\s*\n\s*contents: read\s*\n\s*pages: write\s*\n\s*id-token: write/,
    );
    expect(release).toContain('environment:\n      name: github-pages');
    expect(release).toMatch(/run: pnpm build\s*\n\s*- name: Build GitHub Pages demo site\s*\n\s*run: pnpm build:demo/);
    expect(release).toContain('actions/configure-pages@45bfe0192ca1faeb007ade9deae92b16b8254a0d # v6.0.0');
    expect(release).toContain('actions/upload-pages-artifact@fc324d3547104276b827a68afc52ff2a11cc49c9 # v5.0.0');
    expect(release).toMatch(/upload-pages-artifact@[\s\S]*?path: dist-demo/);
    expect(release).toContain('actions/deploy-pages@368f82528645a54fb793d4d04e342629a3f51346 # v5.0.1');
    expect(pkg.scripts['build:demo']).toBe('node scripts/build-demo.mjs');
    expect(existsSync('scripts/build-demo.mjs')).toBe(true);
    const demo = read('scripts/build-demo.mjs');
    expect(demo).toContain(
      "const PUBLIC_FILES = ['index.html', 'preview.css', 'app.js', 'conversations.js', 'route-pages.js'];",
    );
    expect(demo).toContain('muse-enhance.user.js');
    expect(demo).toContain('.nojekyll');
  });
});

describe('verify chain and dependabot (batch 2 T2 / L)', () => {
  it('verify covers typecheck, lint, tests, both builds, exact meta and the web smoke in order', () => {
    expect(pkg.scripts.verify).toBe(
      'pnpm typecheck && pnpm lint && pnpm test && pnpm build && pnpm check:meta && pnpm build:web && pnpm check:web && pnpm build:ext && pnpm build:ext:store && pnpm check:ext',
    );
    // check:meta 走仓库自有脚本，不再硬依赖 vendored skill 内部路径；skill 原文件保留。
    expect(pkg.scripts['check:meta']).toBe('node scripts/check.mjs dist/muse-enhance.user.js');
    expect(existsSync('scripts/check.mjs')).toBe(true);
    expect(existsSync('.agents/skills/scriptcat-userscript/scripts/check.mjs')).toBe(true);
    const checkWeb = read('scripts/check-web.mjs');
    expect(checkWeb).toContain("querySelectorAll('[data-v2-tab]').length, 7");
    expect(checkWeb).toContain('process.exit(0)');
    expect(checkWeb).toContain('process.exit(1)');
  });

  it('dependabot watches npm and GitHub Actions monthly, grouped', () => {
    expect(dependabot).toContain('package-ecosystem: npm');
    expect(dependabot).toContain('package-ecosystem: github-actions');
    expect(dependabot.match(/interval: monthly/g)).toHaveLength(2);
    expect(dependabot).toContain('groups:');
  });
});
