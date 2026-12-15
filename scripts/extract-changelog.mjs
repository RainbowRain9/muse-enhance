#!/usr/bin/env node
// 从 CHANGELOG.md 截取指定版本的段落，作为 GitHub Release notes 正文。
//
// 用法：
//   node scripts/extract-changelog.mjs <version|vX.Y.Z|未发布> [CHANGELOG 路径] [--out <文件>]
//   例：node scripts/extract-changelog.mjs v0.20.2 --out release-notes.md
//
// 规则（Rain 2026-12-15 定）：Release notes 必须来自 CHANGELOG 对应版本段落，
// 自动截取，禁止空 notes 或手写简略 notes。版本段落不存在、重复或为空时
// 以非零码退出且不写出文件，让发版流程在发布前失败，而不是发空 notes。
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const HEADING = /^## \[([^\]]+)\](?:\s*-\s*\S+)?\s*$/;

export function normalizeVersion(raw) {
  const v = String(raw ?? '').trim();
  if (v === '未发布' || v.toLowerCase() === 'unreleased') return '未发布';
  return v.replace(/^v/i, '');
}

export function extractChangelogSection(markdown, rawVersion) {
  const version = normalizeVersion(rawVersion);
  if (!version) throw new Error('extract-changelog: 未提供版本号');
  const lines = String(markdown).split(/\r?\n/);
  const starts = [];
  lines.forEach((line, i) => {
    const m = line.match(HEADING);
    if (m) starts.push({ index: i, label: m[1].trim() });
  });
  const matches = starts.filter((s) => s.label === version);
  if (matches.length === 0) {
    throw new Error(`extract-changelog: CHANGELOG 中没有 [${version}] 段落，拒绝生成空 Release notes`);
  }
  if (matches.length > 1) {
    throw new Error(`extract-changelog: CHANGELOG 中 [${version}] 段落重复（${matches.length} 处），请先合并`);
  }
  const start = matches[0].index + 1;
  const next = starts.find((s) => s.index > matches[0].index);
  const end = next ? next.index : lines.length;
  const body = lines
    .slice(start, end)
    .join('\n')
    .trim()
    .replace(/^---\s*\n/, '')
    .replace(/\n\s*---\s*$/, '')
    .trim();
  if (!body || !body.split('\n').some((l) => l.trim() && !l.trim().startsWith('#'))) {
    throw new Error(`extract-changelog: CHANGELOG [${version}] 段落为空，拒绝生成空 Release notes`);
  }
  return `${body}\n`;
}

function main(argv) {
  const args = [...argv];
  let out = null;
  const outAt = args.indexOf('--out');
  if (outAt !== -1) {
    out = args[outAt + 1];
    if (!out) throw new Error('extract-changelog: --out 需要文件路径');
    args.splice(outAt, 2);
  }
  const [version, changelogPath = 'CHANGELOG.md'] = args;
  if (!version) {
    throw new Error('用法: node scripts/extract-changelog.mjs <version|vX.Y.Z|未发布> [CHANGELOG 路径] [--out <文件>]');
  }
  const notes = extractChangelogSection(readFileSync(changelogPath, 'utf8'), version);
  if (out) writeFileSync(out, notes);
  else process.stdout.write(notes);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  try {
    main(process.argv.slice(2));
  } catch (err) {
    console.error(err instanceof Error ? err.message : String(err));
    process.exit(1);
  }
}
