// ==UserScript==
// @name         Muse Enhance — Muse 对话美化与效率增强
// @namespace    https://github.com/RainbowRain9/muse-enhance
// @version      0.14.0
// @author       RainbowRain9
// @description  Muse Enhance：无缝嵌入原版设置左侧 Tab 栏（零遮挡，5 大分栏 + 贴边实时预览 + JSON 备份）、主流 AI 主题预设包（Claude/Gemini/Codex/ChatGPT 全局还原）、双通道毛玻璃气泡、Phycat Markdown 渲染、代码块增强（行号、折叠、换行、复制）、自定义背景与字体、宽屏与可搜索 Timeline。
// @license      MIT
// @homepage     https://github.com/RainbowRain9/muse-enhance#readme
// @homepageURL  https://github.com/RainbowRain9/muse-enhance
// @source       https://github.com/RainbowRain9/muse-enhance.git
// @supportURL   https://github.com/RainbowRain9/muse-enhance/issues
// @downloadURL  https://raw.githubusercontent.com/RainbowRain9/muse-enhance/main/muse-enhance.user.js
// @updateURL    https://raw.githubusercontent.com/RainbowRain9/muse-enhance/main/muse-enhance.user.js
// @match        *://muse.ai/*
// @match        *://*.muse.ai/*
// @match        *://museai.com/*
// @match        *://*.museai.com/*
// @grant        GM_registerMenuCommand
// @grant        unsafeWindow
// @run-at       document-idle
// ==/UserScript==

(function() {
	"use strict";
	var _GM_registerMenuCommand = (() => typeof GM_registerMenuCommand != "undefined" ? GM_registerMenuCommand : void 0)();
	var version = "0.14.0";
	var PHYCAT_THEMES = [
		{
			id: "mint",
			label: "薄荷青",
			light: {
				primary: "#2bb3ba",
				secondary: "#2acd9e",
				bold: "#0f8a92",
				grad: "linear-gradient(120deg, #3db8bf, #2acd9e, #3db8bf)"
			},
			dark: {
				primary: "#4dd9e0",
				secondary: "#50fa7b",
				bold: "#5ce1e6",
				grad: "linear-gradient(120deg, #2bb3ba, #2acd9e, #4dd9e0)"
			}
		},
		{
			id: "sakura",
			label: "樱花粉",
			light: {
				primary: "#ff7096",
				secondary: "#bd93f9",
				bold: "#e91e63",
				grad: "linear-gradient(120deg, #ff7096, #bd93f9, #ff7096)"
			},
			dark: {
				primary: "#ff6b8b",
				secondary: "#bd93f9",
				bold: "#ff79c6",
				grad: "linear-gradient(120deg, #ff5555, #bd93f9, #ff79c6)"
			}
		},
		{
			id: "sky",
			label: "晴空蓝",
			light: {
				primary: "#3b82f6",
				secondary: "#06b6d4",
				bold: "#1d4ed8",
				grad: "linear-gradient(120deg, #3b82f6, #06b6d4, #3b82f6)"
			},
			dark: {
				primary: "#60a5fa",
				secondary: "#38bdf8",
				bold: "#7dd3fc",
				grad: "linear-gradient(120deg, #2563eb, #06b6d4, #60a5fa)"
			}
		},
		{
			id: "forest",
			label: "森语绿",
			light: {
				primary: "#10b981",
				secondary: "#14b8a6",
				bold: "#047857",
				grad: "linear-gradient(120deg, #10b981, #14b8a6, #10b981)"
			},
			dark: {
				primary: "#34d399",
				secondary: "#5eead4",
				bold: "#6ee7b7",
				grad: "linear-gradient(120deg, #059669, #14b8a6, #34d399)"
			}
		},
		{
			id: "prune",
			label: "紫梅韵",
			light: {
				primary: "#8b5cf6",
				secondary: "#ec4899",
				bold: "#6d28d9",
				grad: "linear-gradient(120deg, #8b5cf6, #ec4899, #8b5cf6)"
			},
			dark: {
				primary: "#c084fc",
				secondary: "#f472b6",
				bold: "#d8b4fe",
				grad: "linear-gradient(120deg, #7c3aed, #ec4899, #c084fc)"
			}
		},
		{
			id: "amber",
			label: "暖橘秋",
			light: {
				primary: "#f59e0b",
				secondary: "#fb7185",
				bold: "#c25e00",
				grad: "linear-gradient(120deg, #f59e0b, #fb7185, #f59e0b)"
			},
			dark: {
				primary: "#fbbf24",
				secondary: "#fb923c",
				bold: "#fcd34d",
				grad: "linear-gradient(120deg, #d97706, #fb7185, #fbbf24)"
			}
		},
		{
			id: "terracotta",
			label: "陶土橙",
			light: {
				primary: "#c15f3c",
				secondary: "#d97757",
				bold: "#9f4729",
				grad: "linear-gradient(120deg, #c15f3c, #d97757, #c15f3c)"
			},
			dark: {
				primary: "#e08a6b",
				secondary: "#d97757",
				bold: "#f0ab91",
				grad: "linear-gradient(120deg, #c15f3c, #d97757, #e08a6b)"
			}
		},
		{
			id: "mono",
			label: "极简墨灰",
			light: {
				primary: "#18181b",
				secondary: "#52525b",
				bold: "#09090b",
				grad: "linear-gradient(120deg, #18181b, #52525b, #18181b)"
			},
			dark: {
				primary: "#e4e4e7",
				secondary: "#a1a1aa",
				bold: "#fafafa",
				grad: "linear-gradient(120deg, #d4d4d8, #71717a, #e4e4e7)"
			}
		}
	];
	var BG_PRESETS = [
		{
			id: "aurora-mist",
			label: "极光晨雾",
			tone: "light",
			css: "radial-gradient(115% 88% at 10% 10%, #a5c9ff 0%, transparent 56%), radial-gradient(100% 82% at 90% 14%, #f9c6e8 0%, transparent 54%), radial-gradient(95% 88% at 52% 100%, #9ee7ff 0%, transparent 58%), linear-gradient(135deg, #e7eeff 0%, #f0e8ff 52%, #dff2ff 100%)"
		},
		{
			id: "warm-paper",
			label: "暖纸护眼",
			tone: "light",
			css: "radial-gradient(110% 82% at 14% 14%, rgba(247,204,132,.62) 0%, transparent 60%), radial-gradient(92% 88% at 88% 86%, rgba(238,184,116,.44) 0%, transparent 58%), linear-gradient(155deg, #f6ead4 0%, #efe0c4 54%, #e7d4b3 100%)"
		},
		{
			id: "celadon-breeze",
			label: "青瓷薄雾",
			tone: "light",
			css: "radial-gradient(102% 82% at 12% 14%, #95eccd 0%, transparent 56%), radial-gradient(98% 82% at 88% 82%, #9be9e2 0%, transparent 56%), radial-gradient(85% 75% at 72% 16%, #b8dcff 0%, transparent 52%), linear-gradient(145deg, #d7f3e8 0%, #ddf1ee 50%, #dbe9fa 100%)"
		},
		{
			id: "sunset-silk",
			label: "晚霞微光",
			tone: "light",
			css: "radial-gradient(98% 85% at 14% 16%, #ffc196 0%, transparent 56%), radial-gradient(96% 85% at 86% 18%, #d7b8ff 0%, transparent 56%), radial-gradient(102% 82% at 54% 96%, #ffb8c9 0%, transparent 60%), linear-gradient(140deg, #ffe7d1 0%, #ffdfec 50%, #eae0ff 100%)"
		},
		{
			id: "deep-ocean",
			label: "静谧深海",
			tone: "dark",
			css: "radial-gradient(108% 88% at 14% 14%, rgba(56,130,246,.42) 0%, transparent 58%), radial-gradient(96% 82% at 86% 82%, rgba(14,165,233,.34) 0%, transparent 56%), linear-gradient(145deg, #071022 0%, #0f1f3d 52%, #0a162e 100%)"
		},
		{
			id: "midnight-nebula",
			label: "极夜星云",
			tone: "dark",
			css: "radial-gradient(104% 86% at 16% 16%, rgba(139,92,246,.42) 0%, transparent 56%), radial-gradient(96% 84% at 86% 78%, rgba(59,130,246,.32) 0%, transparent 56%), radial-gradient(80% 70% at 62% 20%, rgba(236,72,153,.22) 0%, transparent 54%), linear-gradient(150deg, #0b091b 0%, #171333 52%, #0e1428 100%)"
		},
		{
			id: "forest-ink",
			label: "森林墨绿",
			tone: "dark",
			css: "radial-gradient(102% 82% at 18% 16%, rgba(16,185,129,.36) 0%, transparent 56%), radial-gradient(92% 85% at 84% 85%, rgba(20,184,166,.28) 0%, transparent 55%), linear-gradient(150deg, #061411 0%, #0d2520 52%, #091818 100%)"
		},
		{
			id: "obsidian-glow",
			label: "曜石流光",
			tone: "dark",
			css: "radial-gradient(94% 72% at 50% 0%, rgba(148,163,184,.26) 0%, transparent 60%), radial-gradient(84% 76% at 85% 95%, rgba(99,102,241,.28) 0%, transparent 56%), linear-gradient(160deg, #0b0d14 0%, #161926 55%, #10121c 100%)"
		}
	];
	var FONT_PRESETS = [
		{
			id: "default",
			label: "网站默认（不覆盖）",
			family: "",
			url: ""
		},
		{
			id: "lxgw-wenkai",
			label: "霞鹜文楷（清雅阅读）",
			family: "\"LXGW WenKai\", \"LXGW WenKai GB\", \"LXGW WenKai Screen\", \"Kaiti SC\", serif",
			url: "https://cdn.jsdelivr.net/npm/lxgw-wenkai-screen-webfont@1.7.0/style.css"
		},
		{
			id: "noto-sans",
			label: "思源黑体（现代清晰）",
			family: "\"Source Han Sans SC\", \"Noto Sans SC\", \"PingFang SC\", \"Microsoft YaHei\", sans-serif",
			url: "https://fonts.googleapis.com/css2?family=Noto+Sans+SC:wght@400;500;600;700&display=swap"
		},
		{
			id: "noto-serif",
			label: "思源宋体（书卷长文）",
			family: "\"Source Han Serif SC\", \"Noto Serif SC\", \"Songti SC\", serif",
			url: "https://fonts.googleapis.com/css2?family=Noto+Serif+SC:wght@400;500;600;700&display=swap"
		},
		{
			id: "pingfang",
			label: "苹方 / 系统无衬线",
			family: "\"PingFang SC\", -apple-system, BlinkMacSystemFont, \"Segoe UI\", sans-serif",
			url: ""
		},
		{
			id: "harmony",
			label: "HarmonyOS Sans（本地）",
			family: "\"HarmonyOS Sans SC\", \"HarmonyOS Sans\", \"PingFang SC\", sans-serif",
			url: ""
		},
		{
			id: "misans",
			label: "MiSans（本地）",
			family: "\"MiSans\", \"PingFang SC\", sans-serif",
			url: ""
		},
		{
			id: "sarasa",
			label: "更纱黑体（本地）",
			family: "\"Sarasa Gothic SC\", \"Sarasa UI SC\", \"PingFang SC\", sans-serif",
			url: ""
		},
		{
			id: "yahei",
			label: "微软雅黑（本地）",
			family: "\"Microsoft YaHei UI\", \"Microsoft YaHei\", sans-serif",
			url: ""
		},
		{
			id: "custom",
			label: "自定义字体名…",
			family: "",
			url: ""
		}
	];
	var MONO_PRESETS = [
		{
			id: "default",
			label: "网站默认（不覆盖）",
			family: "",
			url: ""
		},
		{
			id: "jetbrains",
			label: "JetBrains Mono",
			family: "\"JetBrains Mono\", \"PingFang SC\", monospace",
			url: "https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@400;500;600&display=swap"
		},
		{
			id: "fira",
			label: "Fira Code",
			family: "\"Fira Code\", \"PingFang SC\", monospace",
			url: "https://fonts.googleapis.com/css2?family=Fira+Code:wght@400;500;600&display=swap"
		},
		{
			id: "maple",
			label: "Maple Mono（本地）",
			family: "\"Maple Mono NF CN\", \"Maple Mono CN\", \"Maple Mono\", monospace",
			url: ""
		},
		{
			id: "cascadia",
			label: "Cascadia Code（本地）",
			family: "\"Cascadia Code\", \"Cascadia Mono\", Consolas, monospace",
			url: ""
		},
		{
			id: "sfmono",
			label: "SF Mono / Menlo（本地）",
			family: "\"SF Mono\", Menlo, Monaco, Consolas, monospace",
			url: ""
		},
		{
			id: "custom",
			label: "自定义代码字体…",
			family: "",
			url: ""
		}
	];
	var GENERIC_FAMILIES = new Set([
		"serif",
		"sans-serif",
		"monospace",
		"cursive",
		"fantasy",
		"system-ui",
		"ui-serif",
		"ui-sans-serif",
		"ui-monospace",
		"ui-rounded",
		"-apple-system",
		"blinkmacsystemfont",
		"emoji",
		"math",
		"fangsong"
	]);
	function clamp(value, min, max) {
		return Math.min(max, Math.max(min, value));
	}
	function normalizeHex(raw, fallback = "#f6f3ec") {
		const s = String(raw || "").trim();
		if (/^#[0-9a-f]{6}$/i.test(s)) return s.toLowerCase();
		if (/^#[0-9a-f]{3}$/i.test(s)) return `#${s[1]}${s[1]}${s[2]}${s[2]}${s[3]}${s[3]}`.toLowerCase();
		return fallback;
	}
	function formatFontFamily(raw, fallback = "") {
		const parts = String(raw || "").split(/[,，\n]+/).map((s) => s.trim()).filter(Boolean);
		if (!parts.length) return "";
		let hasGeneric = false;
		const list = parts.map((name) => {
			const clean = name.replace(/^['"]|['"]$/g, "").trim();
			if (!clean) return "";
			if (GENERIC_FAMILIES.has(clean.toLowerCase())) {
				hasGeneric = true;
				return clean;
			}
			const esc = clean.replace(/\\/g, "\\\\").replace(/"/g, "\\\"");
			return /[\s\u0080-\uffff]/.test(clean) || /[^a-zA-Z0-9_-]/.test(clean) ? `"${esc}"` : esc;
		}).filter(Boolean);
		if (!list.length) return "";
		if (!hasGeneric && fallback) list.push(fallback);
		return list.join(", ");
	}
	function colorLuminance(colorStr) {
		if (!colorStr) return NaN;
		const raw = colorStr.trim();
		const oklch = raw.match(/^oklch\(\s*([\d.]+)(%?)/i);
		if (oklch) {
			const val = parseFloat(oklch[1]);
			return oklch[2] === "%" ? val / 100 : val;
		}
		const rgb = raw.match(/^rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)(?:[\s,/]+([\d.]+%?))?/i);
		if (rgb) {
			if (rgb[4] !== void 0) {
				const a = rgb[4].endsWith("%") ? parseFloat(rgb[4]) / 100 : parseFloat(rgb[4]);
				if (Number.isFinite(a) && a <= .01) return NaN;
			}
			const r = parseFloat(rgb[1]);
			const g = parseFloat(rgb[2]);
			const b = parseFloat(rgb[3]);
			return (.299 * r + .587 * g + .114 * b) / 255;
		}
		const hex = normalizeHex(raw, "");
		if (hex) {
			const r = parseInt(hex.slice(1, 3), 16);
			const g = parseInt(hex.slice(3, 5), 16);
			const b = parseInt(hex.slice(5, 7), 16);
			return (.299 * r + .587 * g + .114 * b) / 255;
		}
		return NaN;
	}
	var TIMELINE_DEFAULTS = {
		timeline: true,
		timelinePosition: "right",
		timelineTrigger: "hover",
		timelineOffset: 8,
		timelineWidth: 336,
		timelineCompact: false
	};
	var TIMELINE_RANGES = {
		timelineOffset: [4, 32],
		timelineWidth: [260, 420]
	};
	function normalizeTimelineSize(key, value) {
		const [min, max] = TIMELINE_RANGES[key];
		return typeof value === "number" && Number.isFinite(value) ? Math.min(max, Math.max(min, Math.round(value))) : TIMELINE_DEFAULTS[key];
	}
	var CODE_BLOCK_DEFAULTS = {
		codeBlocks: true,
		codeMacDots: true,
		codeLineNumbers: true,
		codeWrap: false,
		codeFoldAfter: 40
	};
	function normalizeCodeFoldAfter(value) {
		return typeof value === "number" && Number.isFinite(value) ? Math.max(0, Math.min(200, Math.round(value))) : CODE_BLOCK_DEFAULTS.codeFoldAfter;
	}
	function normalizeEntryMode(raw) {
		if (raw === "topbar" || raw === "both") return "topbar";
		if (raw === "floating") return "floating";
		return "native";
	}
	var STORE_KEY = "muse-chat-beautify:v1";
	var MAX_WIDTH = 1680;
	var WIDTH_PRESETS = [
		960,
		1100,
		1180,
		1320,
		1480
	];
	var DEFAULTS = {
		...CODE_BLOCK_DEFAULTS,
		...TIMELINE_DEFAULTS,
		width: 1180,
		bubbles: true,
		polish: true,
		fontPreset: "default",
		customFont: "",
		monoPreset: "default",
		customMono: "",
		fontScope: "chat",
		fontSize: 0,
		lineHeight: 0,
		letterSpacing: 0,
		loadWebFont: true,
		customFontUrl: "",
		bgMode: "off",
		bgPreset: "aurora-mist",
		bgColor: "#f6f3ec",
		bgImageUrl: "",
		bgHasLocal: false,
		bgLocalMeta: "",
		bgScope: "chat",
		bgOverlay: 45,
		bgToneOverlay: 0,
		bgOverlayTone: "auto",
		bgBlur: 0,
		bgFit: "cover",
		bgPos: "center",
		bgGlass: true,
		msgPreset: "auto",
		msgAiMode: "auto",
		msgAiColor: "#ffffff",
		msgAiColor2: "#eef2ff",
		msgAiOpacity: 64,
		msgUserMode: "auto",
		msgUserColor: "#4d6bfe",
		msgUserColor2: "#8b5cf6",
		msgUserOpacity: 22,
		msgBlur: 16,
		msgSaturate: 145,
		msgRadius: 16,
		msgBorder: "luminous",
		msgShadow: "soft",
		msgSyncComposer: true,
		phycat: true,
		phycatTheme: "mint",
		phycatCallout: true,
		phycatMark: true,
		phycatHeading: true,
		phycatWatermark: true,
		entryMode: "native",
		settingsPeek: false,
		themeMode: "auto",
		activeThemeId: ""
	};
	var THEME_KEYS = [
		"bubbles",
		"polish",
		"bgMode",
		"bgPreset",
		"bgColor",
		"bgImageUrl",
		"bgHasLocal",
		"bgLocalMeta",
		"bgScope",
		"bgOverlay",
		"bgToneOverlay",
		"bgOverlayTone",
		"bgBlur",
		"bgFit",
		"bgPos",
		"bgGlass",
		"msgPreset",
		"msgAiMode",
		"msgAiColor",
		"msgAiColor2",
		"msgAiOpacity",
		"msgUserMode",
		"msgUserColor",
		"msgUserColor2",
		"msgUserOpacity",
		"msgBlur",
		"msgSaturate",
		"msgRadius",
		"msgBorder",
		"msgShadow",
		"msgSyncComposer",
		"phycat",
		"phycatTheme",
		"phycatCallout",
		"phycatMark",
		"phycatHeading",
		"phycatWatermark",
		"fontPreset",
		"customFont",
		"monoPreset",
		"customMono",
		"fontScope",
		"fontSize",
		"lineHeight",
		"letterSpacing",
		"loadWebFont",
		"customFontUrl"
	];
	var SURFACE_MATERIALS = [
		{
			id: "minimal",
			label: "无框排版",
			desc: "AI 去底融于背景，保留提问胶囊",
			aiFrameless: true,
			aiOpacity: 0,
			blur: 0,
			saturate: 100,
			border: "subtle",
			shadow: "none"
		},
		{
			id: "paper",
			label: "温润实卡",
			desc: "高可读柔光卡片，保留当前配色",
			aiFrameless: false,
			aiOpacity: 88,
			blur: 8,
			saturate: 112,
			border: "subtle",
			shadow: "soft"
		},
		{
			id: "frosted",
			label: "冰透磨砂",
			desc: "均衡半透毛玻璃，保留当前配色",
			aiFrameless: false,
			aiOpacity: 64,
			blur: 16,
			saturate: 140,
			border: "subtle",
			shadow: "soft"
		},
		{
			id: "crystal",
			label: "液态晶透",
			desc: "强模糊镜面高光，保留当前配色",
			aiFrameless: false,
			aiOpacity: 42,
			blur: 24,
			saturate: 168,
			border: "luminous",
			shadow: "float"
		}
	];
	var CUSTOM_KEY = "muse-chat-beautify:themes:v1";
	var BACKUP_KEY = "muse-chat-beautify:theme-backups:v1";
	var MAX_CUSTOM = 24;
	var MAX_BACKUPS = 5;
	var MATERIAL_IDS = new Set(SURFACE_MATERIALS.map((item) => item.id));
	var PALETTE_KEYS = [
		"bgMode",
		"bgPreset",
		"bgColor",
		"bgImageUrl",
		"bgHasLocal",
		"phycatTheme",
		"fontPreset",
		"monoPreset",
		"msgUserMode",
		"msgUserColor"
	];
	var ENUM_KEYS = {
		bgMode: [
			"off",
			"preset",
			"color",
			"image"
		],
		bgScope: ["chat", "global"],
		bgOverlayTone: [
			"auto",
			"light",
			"dark"
		],
		bgFit: [
			"cover",
			"contain",
			"tile"
		],
		bgPos: [
			"center",
			"top",
			"bottom"
		],
		msgPreset: [
			"auto",
			"frosted",
			"crystal",
			"tinted",
			"paper",
			"minimal",
			"custom"
		],
		msgAiMode: [
			"auto",
			"color",
			"gradient",
			"transparent"
		],
		msgUserMode: [
			"auto",
			"color",
			"gradient",
			"native"
		],
		msgBorder: [
			"none",
			"subtle",
			"luminous"
		],
		msgShadow: [
			"none",
			"soft",
			"float"
		],
		phycatTheme: PHYCAT_THEMES.map((theme) => theme.id),
		fontPreset: FONT_PRESETS.map((font) => font.id),
		monoPreset: MONO_PRESETS.map((font) => font.id),
		fontScope: ["chat", "global"]
	};
	var COLOR_KEYS = new Set([
		"bgColor",
		"msgAiColor",
		"msgAiColor2",
		"msgUserColor",
		"msgUserColor2"
	]);
	function resolveEffectiveTone(mode, pageDark) {
		if (mode === "light") return "light";
		if (mode === "dark") return "dark";
		return pageDark ? "dark" : "light";
	}
	function resolveThemePatch(theme, tone) {
		return tone === "dark" ? theme.dark : theme.light;
	}
	function getBuiltInTheme(id) {
		return BUILT_IN_THEMES.find((theme) => theme.id === id);
	}
	function applyMaterialOverlay(cfg, materialId) {
		const mat = SURFACE_MATERIALS.find((item) => item.id === materialId);
		if (!mat) return;
		cfg.msgPreset = mat.id;
		if (mat.aiFrameless) {
			cfg.msgAiMode = "transparent";
			cfg.msgAiOpacity = 0;
		} else {
			if (cfg.msgAiMode === "transparent") cfg.msgAiMode = cfg.bgMode === "off" ? "auto" : "color";
			cfg.msgAiOpacity = mat.aiOpacity;
		}
		cfg.msgBlur = mat.blur;
		cfg.msgSaturate = mat.saturate;
		cfg.msgBorder = mat.border;
		cfg.msgShadow = mat.shadow;
	}
	function themePatch(cfg) {
		const patch = {};
		for (const key of THEME_KEYS) patch[key] = cfg[key];
		return patch;
	}
	function applyThemePatch(cfg, patch) {
		const target = cfg;
		const source = patch;
		for (const key of THEME_KEYS) if (key in source) target[key] = source[key];
	}
	function applyBuiltInTheme(cfg, theme, tone, preserveMaterial = false) {
		const prevMaterial = preserveMaterial && MATERIAL_IDS.has(cfg.msgPreset) ? cfg.msgPreset : null;
		const targetPatch = resolveThemePatch(theme, tone);
		applyThemePatch(cfg, targetPatch);
		cfg.activeThemeId = theme.id;
		if (prevMaterial && targetPatch.msgPreset && prevMaterial !== targetPatch.msgPreset) applyMaterialOverlay(cfg, prevMaterial);
	}
	function matchesTheme(cfg, patch) {
		for (const key of THEME_KEYS) {
			if (!(key in patch)) continue;
			if (cfg[key] !== patch[key]) return false;
		}
		return true;
	}
	function themePaletteMatches(cfg, patch) {
		for (const key of PALETTE_KEYS) {
			if (!(key in patch)) continue;
			if (cfg[key] !== patch[key]) return false;
		}
		return true;
	}
	function sameThemePatch(a, b) {
		return THEME_KEYS.every((key) => a[key] === b[key]);
	}
	function themeTone(patch, fallback = "light") {
		if (patch.bgMode === "off") return fallback;
		if (patch.bgMode === "preset") {
			const preset = BG_PRESETS.find((item) => item.id === patch.bgPreset);
			if (preset) return preset.tone;
		}
		if (patch.bgMode === "color" && patch.bgColor) return colorLuminance(patch.bgColor) < .45 ? "dark" : "light";
		return colorLuminance(patch.msgAiColor) < .45 ? "dark" : "light";
	}
	function withAlpha(hex, opacity) {
		const color = normalizeHex(hex, "#ffffff");
		return `rgba(${parseInt(color.slice(1, 3), 16)}, ${parseInt(color.slice(3, 5), 16)}, ${parseInt(color.slice(5, 7), 16)}, ${clamp(opacity, 0, 1).toFixed(3)})`;
	}
	function fallbackBackground(tone) {
		return tone === "dark" ? "linear-gradient(160deg, #16181f 0%, #20242e 100%)" : "linear-gradient(160deg, #f8f9fc 0%, #eef1f7 100%)";
	}
	function themePreview(patch, fallbackTone = "light") {
		const tone = themeTone(patch, fallbackTone);
		let background;
		if (patch.bgMode === "preset") background = BG_PRESETS.find((item) => item.id === patch.bgPreset)?.css ?? fallbackBackground(tone);
		else if (patch.bgMode === "color") background = normalizeHex(patch.bgColor, tone === "dark" ? "#14161a" : "#f6f3ec");
		else if (patch.bgMode === "image") background = tone === "dark" ? "linear-gradient(135deg, #1b2130 0%, #2b2440 55%, #152235 100%)" : "linear-gradient(135deg, #dce6ff 0%, #f2e6ff 55%, #dff4ff 100%)";
		else background = fallbackBackground(tone);
		const phycat = PHYCAT_THEMES.find((theme) => theme.id === patch.phycatTheme) ?? PHYCAT_THEMES[0];
		const palette = tone === "dark" ? phycat.dark : phycat.light;
		const ai = patch.bgMode === "off" && patch.msgAiMode === "auto" ? tone === "dark" ? "#262b38" : "#ffffff" : normalizeHex(patch.msgAiColor, tone === "dark" ? "#24283b" : "#ffffff");
		const aiFrameless = patch.msgAiMode === "transparent" || (patch.msgAiOpacity ?? 64) <= 0;
		const user = normalizeHex(patch.msgUserColor, "#4d6bfe");
		const user2 = normalizeHex(patch.msgUserColor2, "#8b5cf6");
		const userOpacity = (patch.msgUserOpacity ?? 22) / 100;
		return {
			tone,
			aiFrameless,
			userRadius: clamp(Math.round(patch.msgRadius ?? 16), 6, 26),
			background,
			accent: palette.primary,
			accent2: palette.secondary,
			bubbleAi: withAlpha(ai, aiFrameless ? 0 : (patch.msgAiOpacity ?? 64) / 100),
			bubbleUser: patch.msgUserMode === "gradient" ? `linear-gradient(135deg, ${withAlpha(user, userOpacity)}, ${withAlpha(user2, userOpacity)})` : patch.msgUserMode === "native" ? withAlpha("#8b93a7", .18) : withAlpha(user, userOpacity),
			ink: tone === "dark" ? "#eef2ff" : "#202638",
			muted: tone === "dark" ? "rgba(238, 242, 255, 0.62)" : "rgba(32, 38, 56, 0.58)"
		};
	}
	function themeFontFamily(patch) {
		return formatFontFamily((patch.fontPreset === "custom" ? patch.customFont : FONT_PRESETS.find((font) => font.id === patch.fontPreset)?.family) || "", "sans-serif") || "sans-serif";
	}
	function basePatch(overrides) {
		return {
			...themePatch(DEFAULTS),
			...overrides
		};
	}
	var BUILT_IN_THEMES = [
		{
			id: "default",
			label: "原版增强",
			description: "不覆盖背景与字体，随站点原生明暗自动适配气泡与毛玻璃增强。",
			light: basePatch({}),
			dark: basePatch({})
		},
		{
			id: "claude",
			label: "Claude",
			description: "日间奶油暖纸 / 夜间暖炭暗黑，陶土橙强调、无框正文与思源宋体。",
			light: basePatch({
				bgMode: "color",
				bgColor: "#faf9f5",
				bgScope: "global",
				bgToneOverlay: 0,
				bgBlur: 0,
				bgGlass: true,
				msgPreset: "minimal",
				msgAiMode: "transparent",
				msgAiColor: "#fffdf9",
				msgAiColor2: "#f4f0e8",
				msgAiOpacity: 0,
				msgUserMode: "color",
				msgUserColor: "#ece7dc",
				msgUserColor2: "#e4ded0",
				msgUserOpacity: 96,
				msgBlur: 0,
				msgSaturate: 100,
				msgRadius: 14,
				msgBorder: "none",
				msgShadow: "none",
				msgSyncComposer: true,
				phycatTheme: "terracotta",
				fontPreset: "noto-serif",
				fontSize: 15.5,
				lineHeight: 1.78,
				letterSpacing: .005
			}),
			dark: basePatch({
				bgMode: "color",
				bgColor: "#262624",
				bgScope: "global",
				bgToneOverlay: 0,
				bgBlur: 0,
				bgGlass: true,
				msgPreset: "minimal",
				msgAiMode: "transparent",
				msgAiColor: "#2d2c29",
				msgAiColor2: "#353430",
				msgAiOpacity: 0,
				msgUserMode: "color",
				msgUserColor: "#30302e",
				msgUserColor2: "#3a3936",
				msgUserOpacity: 100,
				msgBlur: 0,
				msgSaturate: 100,
				msgRadius: 14,
				msgBorder: "subtle",
				msgShadow: "none",
				msgSyncComposer: true,
				phycatTheme: "terracotta",
				fontPreset: "noto-serif",
				fontSize: 15.5,
				lineHeight: 1.78,
				letterSpacing: .005
			})
		},
		{
			id: "gemini",
			label: "Gemini",
			description: "日间柔白 / 夜间深炭画布，大圆角浅灰胶囊、Google 蓝强调与无框排版。",
			light: basePatch({
				bgMode: "color",
				bgColor: "#faf9f9",
				bgScope: "global",
				bgToneOverlay: 0,
				bgBlur: 0,
				bgGlass: true,
				msgPreset: "minimal",
				msgAiMode: "transparent",
				msgAiColor: "#ffffff",
				msgAiColor2: "#f4f6fa",
				msgAiOpacity: 0,
				msgUserMode: "color",
				msgUserColor: "#f2f0f0",
				msgUserColor2: "#e9eef6",
				msgUserOpacity: 100,
				msgBlur: 0,
				msgSaturate: 100,
				msgRadius: 22,
				msgBorder: "none",
				msgShadow: "none",
				msgSyncComposer: true,
				phycatTheme: "sky",
				fontPreset: "noto-sans",
				fontSize: 15,
				lineHeight: 1.72
			}),
			dark: basePatch({
				bgMode: "color",
				bgColor: "#131314",
				bgScope: "global",
				bgToneOverlay: 0,
				bgBlur: 0,
				bgGlass: true,
				msgPreset: "minimal",
				msgAiMode: "transparent",
				msgAiColor: "#1e1f20",
				msgAiColor2: "#252729",
				msgAiOpacity: 0,
				msgUserMode: "color",
				msgUserColor: "#282a2c",
				msgUserColor2: "#303336",
				msgUserOpacity: 100,
				msgBlur: 0,
				msgSaturate: 100,
				msgRadius: 22,
				msgBorder: "none",
				msgShadow: "none",
				msgSyncComposer: true,
				phycatTheme: "sky",
				fontPreset: "noto-sans",
				fontSize: 15,
				lineHeight: 1.72
			})
		},
		{
			id: "codex",
			label: "Codex / ChatGPT",
			description: "日间纯白极简 / 夜间中性炭灰，单色墨灰强调与等宽代码排版。",
			light: basePatch({
				bgMode: "color",
				bgColor: "#ffffff",
				bgScope: "global",
				bgToneOverlay: 0,
				bgBlur: 0,
				bgGlass: true,
				msgPreset: "minimal",
				msgAiMode: "transparent",
				msgAiColor: "#ffffff",
				msgAiColor2: "#f9f9f9",
				msgAiOpacity: 0,
				msgUserMode: "color",
				msgUserColor: "#f1f1f1",
				msgUserColor2: "#eaeaea",
				msgUserOpacity: 100,
				msgBlur: 0,
				msgSaturate: 100,
				msgRadius: 14,
				msgBorder: "subtle",
				msgShadow: "none",
				msgSyncComposer: true,
				phycatTheme: "mono",
				fontPreset: "pingfang",
				monoPreset: "jetbrains",
				fontSize: 14.5,
				lineHeight: 1.68
			}),
			dark: basePatch({
				bgMode: "color",
				bgColor: "#212121",
				bgScope: "global",
				bgToneOverlay: 0,
				bgBlur: 0,
				bgGlass: true,
				msgPreset: "minimal",
				msgAiMode: "transparent",
				msgAiColor: "#2a2a2a",
				msgAiColor2: "#303030",
				msgAiOpacity: 0,
				msgUserMode: "color",
				msgUserColor: "#2f2f2f",
				msgUserColor2: "#383838",
				msgUserOpacity: 100,
				msgBlur: 0,
				msgSaturate: 100,
				msgRadius: 16,
				msgBorder: "subtle",
				msgShadow: "none",
				msgSyncComposer: true,
				phycatTheme: "mono",
				fontPreset: "pingfang",
				monoPreset: "jetbrains",
				fontSize: 14.5,
				lineHeight: 1.68
			})
		},
		{
			id: "aurora-glass",
			label: "极光液态玻璃",
			description: "极光晨雾 / 极夜星云双模渐变，搭配高模糊通透液态玻璃气泡。",
			light: basePatch({
				bgMode: "preset",
				bgPreset: "aurora-mist",
				bgOverlay: 32,
				bgBlur: 10,
				bgGlass: true,
				msgPreset: "crystal",
				msgAiMode: "color",
				msgAiColor: "#ffffff",
				msgAiColor2: "#eaf3ff",
				msgAiOpacity: 54,
				msgUserMode: "gradient",
				msgUserColor: "#5b8cff",
				msgUserColor2: "#b47cff",
				msgUserOpacity: 30,
				msgBlur: 24,
				msgSaturate: 165,
				msgRadius: 20,
				msgBorder: "luminous",
				msgShadow: "float",
				phycatTheme: "sky",
				fontPreset: "pingfang",
				fontSize: 15,
				lineHeight: 1.75,
				letterSpacing: .005
			}),
			dark: basePatch({
				bgMode: "preset",
				bgPreset: "midnight-nebula",
				bgOverlay: 42,
				bgBlur: 10,
				bgGlass: true,
				msgPreset: "crystal",
				msgAiMode: "color",
				msgAiColor: "#1b1d30",
				msgAiColor2: "#242742",
				msgAiOpacity: 58,
				msgUserMode: "gradient",
				msgUserColor: "#60a5fa",
				msgUserColor2: "#c084fc",
				msgUserOpacity: 32,
				msgBlur: 24,
				msgSaturate: 155,
				msgRadius: 20,
				msgBorder: "luminous",
				msgShadow: "float",
				phycatTheme: "sky",
				fontPreset: "pingfang",
				fontSize: 15,
				lineHeight: 1.75,
				letterSpacing: .005
			})
		},
		{
			id: "warm-paper",
			label: "书卷暖纸",
			description: "日间暖纸护眼 / 夜间暖墨夜读，配霞鹜文楷长文阅读排版。",
			light: basePatch({
				bgMode: "preset",
				bgPreset: "warm-paper",
				bgOverlay: 48,
				bgBlur: 0,
				bgGlass: true,
				msgPreset: "paper",
				msgAiMode: "color",
				msgAiColor: "#fffaf0",
				msgAiColor2: "#f7ecd8",
				msgAiOpacity: 82,
				msgUserMode: "color",
				msgUserColor: "#c98a4b",
				msgUserColor2: "#b9783f",
				msgUserOpacity: 22,
				msgBlur: 8,
				msgSaturate: 108,
				msgRadius: 14,
				msgBorder: "subtle",
				msgShadow: "soft",
				phycatTheme: "amber",
				fontPreset: "lxgw-wenkai",
				fontSize: 16,
				lineHeight: 1.85,
				letterSpacing: .01
			}),
			dark: basePatch({
				bgMode: "color",
				bgColor: "#1c1916",
				bgScope: "global",
				bgToneOverlay: 0,
				bgBlur: 0,
				bgGlass: true,
				msgPreset: "paper",
				msgAiMode: "color",
				msgAiColor: "#26221d",
				msgAiColor2: "#2e2923",
				msgAiOpacity: 88,
				msgUserMode: "color",
				msgUserColor: "#c98a4b",
				msgUserColor2: "#b9783f",
				msgUserOpacity: 24,
				msgBlur: 8,
				msgSaturate: 108,
				msgRadius: 14,
				msgBorder: "subtle",
				msgShadow: "soft",
				phycatTheme: "amber",
				fontPreset: "lxgw-wenkai",
				fontSize: 16,
				lineHeight: 1.85,
				letterSpacing: .01
			})
		},
		{
			id: "catppuccin",
			label: "Catppuccin",
			description: "日间 Latte 薰衣草浅色 / 夜间 Mocha 柔和深紫，自动随明暗切换。",
			light: basePatch({
				bgMode: "color",
				bgColor: "#eff1f5",
				bgScope: "global",
				bgToneOverlay: 0,
				bgBlur: 0,
				bgGlass: true,
				msgPreset: "frosted",
				msgAiMode: "color",
				msgAiColor: "#ffffff",
				msgAiColor2: "#e6e9ef",
				msgAiOpacity: 82,
				msgUserMode: "color",
				msgUserColor: "#7287fd",
				msgUserColor2: "#8839ef",
				msgUserOpacity: 18,
				msgBlur: 16,
				msgSaturate: 130,
				msgRadius: 16,
				msgBorder: "subtle",
				msgShadow: "soft",
				phycatTheme: "prune",
				fontPreset: "noto-sans",
				monoPreset: "jetbrains",
				fontSize: 15,
				lineHeight: 1.72
			}),
			dark: basePatch({
				bgMode: "preset",
				bgPreset: "midnight-nebula",
				bgOverlay: 56,
				bgBlur: 6,
				bgGlass: true,
				msgPreset: "frosted",
				msgAiMode: "color",
				msgAiColor: "#313244",
				msgAiColor2: "#45475a",
				msgAiOpacity: 78,
				msgUserMode: "color",
				msgUserColor: "#cba6f7",
				msgUserColor2: "#b4befe",
				msgUserOpacity: 26,
				msgBlur: 18,
				msgSaturate: 130,
				msgRadius: 16,
				msgBorder: "subtle",
				msgShadow: "soft",
				phycatTheme: "prune",
				fontPreset: "noto-sans",
				monoPreset: "jetbrains",
				fontSize: 15,
				lineHeight: 1.72
			})
		},
		{
			id: "tokyo-night",
			label: "Tokyo Night",
			description: "日间冷灰蓝 Day / 夜间深海蓝紫 Night，代码与长文都清晰耐看。",
			light: basePatch({
				bgMode: "color",
				bgColor: "#e1e2e7",
				bgScope: "global",
				bgToneOverlay: 0,
				bgBlur: 0,
				bgGlass: true,
				msgPreset: "frosted",
				msgAiMode: "color",
				msgAiColor: "#f5f6f9",
				msgAiColor2: "#ebedf2",
				msgAiOpacity: 86,
				msgUserMode: "color",
				msgUserColor: "#2e7de9",
				msgUserColor2: "#7847bd",
				msgUserOpacity: 18,
				msgBlur: 16,
				msgSaturate: 130,
				msgRadius: 16,
				msgBorder: "subtle",
				msgShadow: "soft",
				phycatTheme: "sky",
				fontPreset: "noto-sans",
				monoPreset: "jetbrains",
				fontSize: 15,
				lineHeight: 1.72
			}),
			dark: basePatch({
				bgMode: "preset",
				bgPreset: "deep-ocean",
				bgOverlay: 54,
				bgBlur: 8,
				bgGlass: true,
				msgPreset: "crystal",
				msgAiMode: "color",
				msgAiColor: "#24283b",
				msgAiColor2: "#1f2335",
				msgAiOpacity: 78,
				msgUserMode: "color",
				msgUserColor: "#7aa2f7",
				msgUserColor2: "#bb9af7",
				msgUserOpacity: 26,
				msgBlur: 20,
				msgSaturate: 140,
				msgRadius: 16,
				msgBorder: "luminous",
				msgShadow: "float",
				phycatTheme: "sky",
				fontPreset: "noto-sans",
				monoPreset: "jetbrains",
				fontSize: 15,
				lineHeight: 1.72
			})
		},
		{
			id: "forest-minimal",
			label: "森语极简",
			description: "日间青瓷薄雾 / 夜间森林墨绿，克制安静的自然绿调。",
			light: basePatch({
				bgMode: "preset",
				bgPreset: "celadon-breeze",
				bgOverlay: 50,
				bgBlur: 0,
				bgGlass: true,
				msgPreset: "paper",
				msgAiMode: "color",
				msgAiColor: "#ffffff",
				msgAiColor2: "#f3faf7",
				msgAiOpacity: 68,
				msgUserMode: "color",
				msgUserColor: "#10b981",
				msgUserColor2: "#14b8a6",
				msgUserOpacity: 18,
				msgBlur: 12,
				msgSaturate: 120,
				msgRadius: 12,
				msgBorder: "none",
				msgShadow: "none",
				phycatTheme: "forest"
			}),
			dark: basePatch({
				bgMode: "preset",
				bgPreset: "forest-ink",
				bgOverlay: 48,
				bgBlur: 0,
				bgGlass: true,
				msgPreset: "paper",
				msgAiMode: "color",
				msgAiColor: "#132620",
				msgAiColor2: "#19322a",
				msgAiOpacity: 72,
				msgUserMode: "color",
				msgUserColor: "#34d399",
				msgUserColor2: "#2dd4bf",
				msgUserOpacity: 22,
				msgBlur: 12,
				msgSaturate: 120,
				msgRadius: 12,
				msgBorder: "subtle",
				msgShadow: "none",
				phycatTheme: "forest"
			})
		}
	];
	function uid(prefix) {
		return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
	}
	function sanitizeNumber(key, value) {
		switch (key) {
			case "bgOverlay":
			case "bgToneOverlay": return clamp(Math.round(value), 0, 90);
			case "bgBlur": return clamp(Math.round(value), 0, 24);
			case "msgAiOpacity": return clamp(Math.round(value), 0, 100);
			case "msgUserOpacity": return clamp(Math.round(value), 10, 100);
			case "msgBlur": return clamp(Math.round(value), 0, 32);
			case "msgSaturate": return clamp(Math.round(value), 100, 200);
			case "msgRadius": return clamp(Math.round(value), 6, 26);
			case "fontSize": return value < 13 ? 0 : clamp(value, 13, 20);
			case "lineHeight": return value < 1.4 ? 0 : clamp(Number(value.toFixed(2)), 1.4, 2.1);
			case "letterSpacing": return clamp(Number(value.toFixed(2)), 0, .08);
			default: return value;
		}
	}
	function sanitizeThemePatch(raw) {
		if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
		const source = raw;
		const patch = {};
		let valid = 0;
		for (const key of THEME_KEYS) {
			if (!(key in source)) continue;
			const value = source[key];
			const fallback = DEFAULTS[key];
			if (typeof fallback === "boolean") {
				if (typeof value === "boolean") {
					patch[key] = value;
					valid++;
				}
				continue;
			}
			if (typeof fallback === "number") {
				if (typeof value === "number" && Number.isFinite(value)) {
					patch[key] = sanitizeNumber(key, value);
					valid++;
				}
				continue;
			}
			if (typeof value !== "string" || value.length > 2048) continue;
			if (COLOR_KEYS.has(key)) {
				patch[key] = normalizeHex(value, String(fallback));
				valid++;
				continue;
			}
			if (key === "bgPreset") {
				if (BG_PRESETS.some((preset) => preset.id === value)) {
					patch[key] = value;
					valid++;
				}
				continue;
			}
			const allowed = ENUM_KEYS[key];
			if (allowed) {
				if (allowed.includes(value)) {
					patch[key] = value;
					valid++;
				}
				continue;
			}
			patch[key] = value;
			valid++;
		}
		return valid ? patch : null;
	}
	function readJson(key) {
		try {
			const raw = localStorage.getItem(key);
			return raw ? JSON.parse(raw) : null;
		} catch {
			return null;
		}
	}
	function writeJson(key, value) {
		try {
			localStorage.setItem(key, JSON.stringify(value));
		} catch {}
	}
	function loadCustomThemes() {
		const parsed = readJson(CUSTOM_KEY);
		if (!Array.isArray(parsed)) return [];
		const seen = new Set();
		const list = [];
		for (const item of parsed) {
			if (!item || typeof item !== "object") continue;
			const record = item;
			const patch = sanitizeThemePatch(record.patch);
			const label = typeof record.label === "string" ? record.label.trim().slice(0, 24) : "";
			if (!patch || !label) continue;
			const id = typeof record.id === "string" && record.id && !seen.has(record.id) ? record.id : uid("custom");
			seen.add(id);
			list.push({
				id,
				label,
				createdAt: typeof record.createdAt === "string" ? record.createdAt : new Date().toISOString(),
				tone: themeTone(patch),
				patch
			});
			if (list.length >= MAX_CUSTOM) break;
		}
		return list;
	}
	function saveCustomThemes(list) {
		writeJson(CUSTOM_KEY, list.slice(0, MAX_CUSTOM));
	}
	function addCustomTheme(label, cfg) {
		const theme = {
			id: uid("custom"),
			label: label.trim().slice(0, 24),
			createdAt: new Date().toISOString(),
			tone: themeTone(themePatch(cfg)),
			patch: themePatch(cfg)
		};
		saveCustomThemes([theme, ...loadCustomThemes().filter((item) => item.id !== theme.id)]);
		return theme;
	}
	function removeCustomTheme(id) {
		saveCustomThemes(loadCustomThemes().filter((item) => item.id !== id));
	}
	function loadThemeBackups() {
		const parsed = readJson(BACKUP_KEY);
		if (!Array.isArray(parsed)) return [];
		const list = [];
		for (const item of parsed) {
			if (!item || typeof item !== "object") continue;
			const record = item;
			const patch = sanitizeThemePatch(record.patch);
			if (!patch) continue;
			list.push({
				id: typeof record.id === "string" && record.id ? record.id : uid("backup"),
				at: typeof record.at === "string" ? record.at : new Date().toISOString(),
				label: typeof record.label === "string" && record.label ? record.label.slice(0, 32) : "切换前外观",
				activeThemeId: typeof record.activeThemeId === "string" ? record.activeThemeId.slice(0, 64) : void 0,
				patch
			});
			if (list.length >= MAX_BACKUPS) break;
		}
		return list;
	}
	function saveThemeBackups(list) {
		writeJson(BACKUP_KEY, list.slice(0, MAX_BACKUPS));
	}
	function pushThemeBackup(cfg, label = "切换前外观") {
		const patch = themePatch(cfg);
		const list = loadThemeBackups();
		if (list[0] && sameThemePatch(list[0].patch, patch)) return list[0];
		const backup = {
			id: uid("backup"),
			at: new Date().toISOString(),
			label: label.trim().slice(0, 32) || "切换前外观",
			activeThemeId: cfg.activeThemeId || void 0,
			patch
		};
		saveThemeBackups([backup, ...list]);
		return backup;
	}
	function popThemeBackup() {
		const [backup, ...rest] = loadThemeBackups();
		if (!backup) return void 0;
		saveThemeBackups(rest);
		return backup;
	}
	function syncActiveThemeForTone(cfg, pageDark) {
		if (!cfg.activeThemeId) return false;
		const theme = getBuiltInTheme(cfg.activeThemeId);
		if (!theme) {
			cfg.activeThemeId = "";
			return false;
		}
		if (theme.id === "default") {
			if (!themePaletteMatches(cfg, theme.light)) cfg.activeThemeId = "";
			return false;
		}
		const matchesLight = themePaletteMatches(cfg, theme.light);
		const matchesDark = themePaletteMatches(cfg, theme.dark);
		if (!matchesLight && !matchesDark) {
			cfg.activeThemeId = "";
			return false;
		}
		const targetTone = resolveEffectiveTone(cfg.themeMode, pageDark);
		if (themePaletteMatches(cfg, resolveThemePatch(theme, targetTone))) return false;
		applyBuiltInTheme(cfg, theme, targetTone, true);
		return true;
	}
	function findActiveTheme(cfg, custom = loadCustomThemes(), tone = "light") {
		if (cfg.activeThemeId) {
			const bound = getBuiltInTheme(cfg.activeThemeId);
			if (bound && (themePaletteMatches(cfg, bound.light) || themePaletteMatches(cfg, bound.dark))) return bound.id;
		}
		for (const theme of BUILT_IN_THEMES) {
			if (matchesTheme(cfg, resolveThemePatch(theme, tone))) return theme.id;
			if (matchesTheme(cfg, resolveThemePatch(theme, tone === "dark" ? "light" : "dark"))) return theme.id;
		}
		for (const theme of custom) if (matchesTheme(cfg, theme.patch)) return theme.id;
		return null;
	}
	function activeThemeLabel(cfg, custom = loadCustomThemes(), tone = "light") {
		const id = findActiveTheme(cfg, custom, tone);
		return BUILT_IN_THEMES.find((theme) => theme.id === id)?.label ?? custom.find((theme) => theme.id === id)?.label ?? "自定义搭配";
	}
	var FeatureRegistry = class {
		plugins = new Map();
		register(plugin) {
			this.plugins.set(plugin.id, plugin);
			return this;
		}
		list() {
			return [...this.plugins.values()];
		}
		runInit(ctx) {
			for (const plugin of this.plugins.values()) this.safeCall(plugin.id, "init", () => plugin.init?.(ctx));
		}
		runRefresh(ctx) {
			for (const plugin of this.plugins.values()) this.safeCall(plugin.id, "onRefresh", () => plugin.onRefresh?.(ctx));
		}
		runAppearance(ctx) {
			for (const plugin of this.plugins.values()) this.safeCall(plugin.id, "onAppearance", () => plugin.onAppearance?.(ctx));
		}
		disposeAll() {
			for (const plugin of this.plugins.values()) this.safeCall(plugin.id, "dispose", () => plugin.dispose?.());
		}
		safeCall(id, phase, fn) {
			try {
				fn();
			} catch (err) {
				console.error(`[Muse 美化][plugin:${id}:${phase}]`, err);
			}
		}
	};
	function loadConfig() {
		try {
			const raw = localStorage.getItem(STORE_KEY);
			if (!raw) return { ...DEFAULTS };
			const cfg = {
				...DEFAULTS,
				...JSON.parse(raw)
			};
			cfg.entryMode = normalizeEntryMode(cfg.entryMode);
			cfg.codeFoldAfter = normalizeCodeFoldAfter(cfg.codeFoldAfter);
			if (typeof cfg.timeline !== "boolean") cfg.timeline = DEFAULTS.timeline;
			if (typeof cfg.timelineCompact !== "boolean") cfg.timelineCompact = DEFAULTS.timelineCompact;
			if (cfg.timelinePosition !== "left") cfg.timelinePosition = "right";
			if (cfg.timelineTrigger !== "click") cfg.timelineTrigger = "hover";
			cfg.timelineWidth = normalizeTimelineSize("timelineWidth", cfg.timelineWidth);
			cfg.timelineOffset = normalizeTimelineSize("timelineOffset", cfg.timelineOffset);
			return cfg;
		} catch {
			return { ...DEFAULTS };
		}
	}
	function saveConfig(cfg) {
		try {
			localStorage.setItem(STORE_KEY, JSON.stringify(cfg));
		} catch {}
	}
	var ACTION = "button, [role=\"button\"], a[download]";
	var MESSAGE = "[data-message-item], [data-message-role], [role=\"log\"]";
	function actionLabel(button) {
		const icon = button.querySelector("svg");
		return [
			button.getAttribute("aria-label"),
			button.title,
			button.dataset.testid,
			button.dataset.tooltip,
			icon?.getAttribute("aria-label"),
			icon?.getAttribute("class"),
			icon?.dataset.icon,
			button.textContent
		].filter(Boolean).join(" ");
	}
	function findNativeToolbar(pre, bar) {
		let body = pre;
		for (let depth = 0; depth < 3; depth++) {
			const parent = body.parentElement;
			if (!parent || parent === document.body || parent.matches("[role=\"log\"]")) break;
			const prev = body.previousElementSibling === bar ? bar.previousElementSibling : body.previousElementSibling;
			if (prev instanceof HTMLElement && !prev.matches(`button, [role="button"], a[download], ${MESSAGE}, [data-mcb-gen], pre, p`) && !prev.querySelector("pre, textarea, input, [contenteditable=\"true\"]")) {
				const buttons = [...prev.querySelectorAll(ACTION)].filter((btn) => !btn.closest("[data-mcb-gen]"));
				if (buttons.length === 2) {
					const labels = buttons.map(actionLabel);
					const copy = labels.findIndex((label) => /复制|複製|\b(?:copy|copied)\b/i.test(label));
					const download = labels.findIndex((label, i) => buttons[i].hasAttribute("download") || /下载|下載|\bdownload\b/i.test(label));
					if (copy >= 0 && download >= 0 && copy !== download) return prev;
					const dedicated = !parent.matches(MESSAGE) && [...parent.children].every((el) => el === prev || el === body || el === bar);
					const iconPair = buttons.every((btn, i) => {
						const unlabeled = !btn.getAttribute("aria-label") && !btn.title && !btn.textContent?.trim();
						return btn.querySelector("svg") && (i === copy || i === download || unlabeled);
					});
					if (dedicated && iconPair) return prev;
				}
			}
			if (parent.matches(MESSAGE) || [...parent.children].some((el) => el !== body && el !== bar)) break;
			body = parent;
		}
		return null;
	}
	var LANGUAGES = {
		js: "JavaScript",
		javascript: "JavaScript",
		ts: "TypeScript",
		typescript: "TypeScript",
		jsx: "JSX",
		tsx: "TSX",
		py: "Python",
		python: "Python",
		sh: "Shell",
		shell: "Shell",
		bash: "Bash",
		zsh: "Zsh",
		cpp: "C++",
		csharp: "C#",
		cs: "C#",
		java: "Java",
		go: "Go",
		rust: "Rust",
		rs: "Rust",
		html: "HTML",
		css: "CSS",
		json: "JSON",
		yaml: "YAML",
		yml: "YAML",
		sql: "SQL",
		md: "Markdown",
		markdown: "Markdown",
		text: "纯文本",
		txt: "纯文本",
		plaintext: "纯文本"
	};
	function languageLabel(pre) {
		const code = pre.querySelector("code");
		for (const el of [
			code,
			pre,
			pre.parentElement
		]) {
			if (!el) continue;
			const token = el.dataset.language || el.dataset.lang || el.getAttribute("language") || el.className.match(/(?:^|\s)(?:language|lang)-([^\s]+)/i)?.[1];
			if (!token) continue;
			const name = token.trim().split(/\s/)[0].slice(0, 32);
			const key = name.toLowerCase();
			return Object.hasOwn(LANGUAGES, key) ? LANGUAGES[key] : name;
		}
		return "纯文本";
	}
	function readSource(source) {
		const text = source.textContent ?? "";
		if (!source.childElementCount) return text;
		if (!text.includes("\n") && source.children.length > 1 && [...source.children].every((el) => el.matches(".line, [data-line], div"))) return [...source.children].map((line) => line.textContent).join("\n");
		if (!source.querySelector("br")) return text;
		const walker = document.createTreeWalker(source, 5);
		let result = "";
		for (let node = walker.nextNode(); node; node = walker.nextNode()) if (node.nodeType === 3) result += node.nodeValue;
		else if (node.nodeName === "BR") result += "\n";
		return result;
	}
	function lineCount(text) {
		if (!text) return 0;
		const normalized = text.replace(/\r\n?/g, "\n");
		let count = normalized.endsWith("\n") ? 0 : 1;
		for (let i = 0; i < normalized.length; i++) if (normalized[i] === "\n") count++;
		return count;
	}
	function numberGutter(source, count, wrap) {
		const labels = Array.from({ length: count }, (_, i) => String(i + 1));
		if (!wrap || count < 2 || !source.clientHeight) return labels.join("\n");
		const height = parseFloat(getComputedStyle(source).lineHeight);
		if (!height || source.clientHeight <= height * count + 1) return labels.join("\n");
		const range = document.createRange();
		if (typeof range.getClientRects !== "function") return labels.join("\n");
		const walker = document.createTreeWalker(source, 5);
		const top = source.getBoundingClientRect().top + (parseFloat(getComputedStyle(source).paddingTop) || 0) - source.scrollTop;
		if (source.children.length === count && [...source.children].every((el) => el.matches(".line, [data-line], div"))) {
			let last = -1;
			for (let i = 0; i < count; i++) {
				const rect = source.children[i].getClientRects()[0];
				const row = rect ? Math.round((rect.top - top) / height) : last + 1;
				if (row > last + 1) labels[i] = "\n".repeat(row - last - 1) + labels[i];
				last = row;
			}
			return labels.join("\n");
		}
		let line = 0;
		let previousRow = -1;
		let atStart = true;
		for (let node = walker.nextNode(); node && line < count; node = walker.nextNode()) {
			if (node.nodeName === "BR") {
				line++;
				atStart = true;
				continue;
			}
			if (node.nodeType !== 3) continue;
			const text = node.nodeValue || "";
			let start = 0;
			while (start < text.length && line < count) {
				if (atStart) {
					range.setStart(node, start);
					range.setEnd(node, start + 1);
					const rect = range.getClientRects()[0];
					const row = rect ? Math.round((rect.top - top) / height) : previousRow + 1;
					if (row > previousRow + 1) labels[line] = "\n".repeat(row - previousRow - 1) + labels[line];
					previousRow = row;
					atStart = false;
				}
				const newline = text.indexOf("\n", start);
				if (newline < 0) break;
				line++;
				start = newline + 1;
				atStart = true;
			}
		}
		return labels.join("\n");
	}
	var icons$1 = {
		wrap: "<path d=\"M3 5h18M3 12h13a4 4 0 0 1 0 8h-5m3-3-3 3 3 3M3 19h3\"/>",
		copy: "<rect x=\"8\" y=\"8\" width=\"13\" height=\"13\" rx=\"2\"/><path d=\"M15 5V4a1 1 0 0 0-1-1H4a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h1\"/>",
		done: "<path d=\"m4 12 5 5L20 6\"/>",
		fold: "<path d=\"m6 15 6-6 6 6\"/>"
	};
	function control(icon, title, label = "") {
		const button = document.createElement("button");
		button.type = "button";
		button.className = `mcb-code-${icon}`;
		button.title = title;
		button.setAttribute("aria-label", title);
		button.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.75" aria-hidden="true">${icons$1[icon]}</svg>`;
		if (label) {
			const caption = document.createElement("span");
			caption.textContent = label;
			button.appendChild(caption);
		}
		return button;
	}
	var CodeBlock = class {
		pre;
		toolbar = null;
		bar = document.createElement("div");
		dots = document.createElement("span");
		language = document.createElement("span");
		count = document.createElement("span");
		wrap = control("wrap", "自动换行");
		copy = control("copy", "复制代码", "复制");
		fold = control("fold", "折叠代码", "折叠");
		config;
		folded;
		wrapped;
		feedbackTimer;
		lines = 0;
		constructor(pre, config) {
			this.pre = pre;
			this.config = config;
			this.bar.className = "mcb-code-bar";
			this.bar.dataset.mcbGen = "1";
			this.bar.setAttribute("role", "group");
			this.bar.setAttribute("aria-label", "代码块操作");
			this.dots.className = "mcb-code-dots";
			this.dots.setAttribute("aria-hidden", "true");
			this.language.className = "mcb-code-language";
			this.count.className = "mcb-code-count";
			this.copy.lastElementChild.setAttribute("aria-live", "polite");
			this.bar.append(this.dots, this.language, this.count, this.wrap, this.copy, this.fold);
			this.bar.addEventListener("click", (event) => event.stopPropagation());
			this.wrap.addEventListener("click", () => {
				this.wrapped = !(this.wrapped ?? this.config.codeWrap);
				this.render();
			});
			this.fold.addEventListener("click", () => {
				this.folded = this.pre.dataset.mcbFolded !== "true";
				this.render();
			});
			this.copy.addEventListener("click", () => void this.copySource());
		}
		get source() {
			return this.pre.querySelector("code") ?? this.pre;
		}
		mountToolbar() {
			const toolbar = findNativeToolbar(this.pre, this.bar);
			if (toolbar !== this.toolbar) {
				this.toolbar?.removeAttribute("data-mcb-code-toolbar");
				this.toolbar = toolbar;
			}
			if (toolbar) {
				if (!toolbar.hasAttribute("data-mcb-code-toolbar")) toolbar.dataset.mcbCodeToolbar = "1";
				if (this.copy.parentElement) this.copy.remove();
				if (this.bar.parentElement !== toolbar) toolbar.insertBefore(this.bar, toolbar.firstChild);
			} else {
				if (!this.copy.parentElement) this.fold.before(this.copy);
				if (this.pre.previousElementSibling !== this.bar) this.pre.before(this.bar);
			}
		}
		update(config) {
			if (config.codeWrap !== this.config.codeWrap) this.wrapped = void 0;
			if (config.codeFoldAfter !== this.config.codeFoldAfter) this.folded = void 0;
			this.config = config;
			this.mountToolbar();
			const lang = languageLabel(this.pre);
			if (this.language.textContent !== lang) this.language.textContent = lang;
			this.dots.hidden = !config.codeMacDots;
			const lines = lineCount(readSource(this.source));
			if (this.lines !== lines || !this.count.textContent) this.count.textContent = `${lines} 行`;
			this.lines = lines;
			this.render();
		}
		render() {
			const { codeFoldAfter, codeWrap, codeLineNumbers } = this.config;
			const folded = this.folded ?? (codeFoldAfter > 0 && this.lines > codeFoldAfter);
			const wrap = this.wrapped ?? codeWrap;
			this.pre.dataset.mcbCode = this.toolbar ? "native" : "1";
			this.pre.dataset.mcbFolded = String(folded);
			this.pre.dataset.mcbWrap = String(wrap);
			this.bar.dataset.folded = String(folded);
			this.wrap.setAttribute("aria-pressed", String(wrap));
			this.fold.setAttribute("aria-expanded", String(!folded));
			const action = folded ? "展开" : "折叠";
			this.fold.title = `${action}代码`;
			this.fold.setAttribute("aria-label", this.fold.title);
			if (this.fold.lastElementChild.textContent !== action) this.fold.lastElementChild.textContent = action;
			this.pre.toggleAttribute("data-mcb-wide-numbers", this.lines > 999);
			if (codeLineNumbers && !folded && this.lines) {
				if (!this.pre.hasAttribute("data-mcb-numbers")) this.pre.dataset.mcbNumbers = "";
				this.updateGutter();
			} else delete this.pre.dataset.mcbNumbers;
		}
		updateGutter() {
			if (!this.pre.hasAttribute("data-mcb-numbers")) return;
			const numbers = numberGutter(this.source, this.lines, this.pre.dataset.mcbWrap === "true");
			if (this.pre.dataset.mcbNumbers !== numbers) this.pre.dataset.mcbNumbers = numbers;
		}
		async copySource() {
			clearTimeout(this.feedbackTimer);
			const caption = this.copy.lastElementChild;
			const icon = this.copy.firstElementChild;
			this.copy.disabled = true;
			try {
				await navigator.clipboard.writeText(readSource(this.source));
				this.copy.dataset.result = "ok";
				icon.innerHTML = icons$1.done;
				caption.textContent = "已复制";
			} catch {
				this.copy.dataset.result = "error";
				caption.textContent = "复制失败";
				this.copy.title = "无法访问剪贴板，请手动选择代码复制";
			} finally {
				this.copy.disabled = false;
			}
			if (!this.bar.isConnected) return;
			this.feedbackTimer = setTimeout(() => {
				delete this.copy.dataset.result;
				icon.innerHTML = icons$1.copy;
				caption.textContent = "复制";
				this.copy.title = "复制代码";
			}, 1600);
		}
		dispose() {
			clearTimeout(this.feedbackTimer);
			this.toolbar?.removeAttribute("data-mcb-code-toolbar");
			this.bar.remove();
			delete this.pre.dataset.mcbCode;
			delete this.pre.dataset.mcbFolded;
			delete this.pre.dataset.mcbWrap;
			delete this.pre.dataset.mcbNumbers;
			delete this.pre.dataset.mcbWideNumbers;
		}
	};
	var style_default$1 = ".mcb-code-bar,[data-mcb-code-toolbar],pre[data-mcb-code]{--mcb-code-edge:#0f172a1f;--mcb-code-head:#f1f3f6;--mcb-code-surface:#f8f9fb;--mcb-code-ink:#475569;--mcb-code-hover:#0f172a13;--mcb-code-active:#1d4ed8;--mcb-code-success:#047857;--mcb-code-error:#b91c1c;box-sizing:border-box;min-width:0;max-width:100%}html.mcb-dark :is(.mcb-code-bar,[data-mcb-code-toolbar],pre[data-mcb-code]){--mcb-code-edge:#ffffff21;--mcb-code-head:#252933;--mcb-code-surface:#1a1d24;--mcb-code-ink:#c0c8d4;--mcb-code-hover:#ffffff17;--mcb-code-active:#93c5fd;--mcb-code-success:#6ee7b7;--mcb-code-error:#fca5a5}.mcb-code-bar{border:1px solid var(--mcb-code-edge);background:var(--mcb-code-head);min-height:40px;color:var(--mcb-code-ink);font-size:12px;font-weight:500;line-height:1.4;font-family:var(--mcb-font-body,system-ui, sans-serif);-webkit-user-select:none;user-select:none;direction:ltr;border-radius:12px 12px 0 0;align-items:center;gap:4px;margin:12px 0 0;padding:5px 7px 5px 12px;display:flex;container-type:inline-size}.mcb-code-bar[data-folded=true]{border-radius:12px;margin-bottom:12px}.mcb-code-bar [hidden]{display:none!important}:is(div,figure,section):not([data-message-item],[data-message-role],[role=log]):has(>[data-mcb-code-toolbar]:first-child+:last-child){row-gap:0!important;padding-block:0!important}[data-mcb-code-toolbar]{border:1px solid var(--mcb-code-edge);background:var(--mcb-code-head);border-radius:12px 12px 0 0;min-height:40px;opacity:1!important;pointer-events:auto!important;flex-flow:row!important;align-items:center!important;gap:4px!important;width:100%!important;height:auto!important;margin:0!important;padding:5px 7px 5px 12px!important;display:flex!important;position:relative!important;inset:auto!important}[data-mcb-code-toolbar]>.mcb-code-bar{background:0 0;border:0;flex:1;order:-1;min-height:28px;margin:0;padding:0}[data-mcb-code-toolbar]:has(>.mcb-code-bar[data-folded=true]){border-radius:12px}[data-mcb-code-toolbar]>:not(.mcb-code-bar):is(button,[role=button],a[download],:has(button,[role=button],a[download])){flex:none!important;width:auto!important;margin:0!important;position:relative!important;inset:auto!important}.mcb-code-dots{background:#ff605c;border-radius:50%;flex:none;width:9px;height:9px;margin-right:35px;box-shadow:13px 0 #ffbd44,26px 0 #28c840}.mcb-code-language{text-overflow:ellipsis;white-space:nowrap;background:var(--mcb-code-hover);border-radius:6px;min-width:0;padding:2px 7px;font-weight:600;overflow:hidden}.mcb-code-count{white-space:nowrap;font-variant-numeric:tabular-nums;margin-inline:4px auto}.mcb-code-bar button{appearance:none;min-width:30px;height:28px;color:inherit;font:inherit;cursor:pointer;background:0 0;border:0;border-radius:7px;flex:none;justify-content:center;align-items:center;gap:5px;padding:0 7px;transition:background-color .14s,color .14s;display:inline-flex}.mcb-code-bar button:hover,.mcb-code-bar button[aria-pressed=true]{background:var(--mcb-code-hover)}.mcb-code-bar button[aria-pressed=true]{color:var(--mcb-code-active)}.mcb-code-bar button:focus-visible{outline:2px solid var(--mcb-code-active);outline-offset:1px}.mcb-code-bar button svg{flex:none;width:15px;height:15px}.mcb-code-bar[data-folded=true] .mcb-code-fold svg{transform:rotate(180deg)}.mcb-code-copy[data-result=ok]{color:var(--mcb-code-success)}.mcb-code-copy[data-result=error]{color:var(--mcb-code-error)}@media (prefers-reduced-motion:no-preference){.mcb-code-copy[data-result=ok] svg{animation:.22s ease-out mcb-code-check}@keyframes mcb-code-check{0%{opacity:.45;transform:scale(.65)}to{opacity:1;transform:scale(1)}}}@container (width<=365px){.mcb-code-bar .mcb-code-dots,.mcb-code-bar .mcb-code-fold span{display:none}}@container (width<=235px){.mcb-code-bar .mcb-code-count{display:none}.mcb-code-bar .mcb-code-wrap{margin-left:auto}.mcb-code-bar button{padding:0 4px}}pre[data-mcb-code][data-mcb-folded=true]{display:none!important}pre[data-mcb-code]{text-align:left;tab-size:4;scrollbar-width:thin;direction:ltr;position:relative;border:1px solid var(--mcb-code-edge)!important;border-top:0!important;border-radius:0 0 12px 12px!important;margin:0 0 12px!important;padding:13px 16px!important;line-height:1.65!important;overflow:auto!important}pre[data-mcb-code=native]{margin:0!important}pre[data-mcb-code]:not(.shiki,.hljs,[class*=bg-],[style*=background]){background-color:var(--mcb-code-surface)}pre[data-mcb-code]>code{box-sizing:border-box;font-size:inherit;display:block;line-height:inherit!important;margin:0!important;padding:0!important;overflow:visible!important}pre[data-mcb-code][data-mcb-wrap=false]{white-space:pre!important;overflow-wrap:normal!important}pre[data-mcb-code][data-mcb-wrap=true]{white-space:pre-wrap!important;overflow-wrap:anywhere!important;word-break:normal!important}pre[data-mcb-code][data-mcb-wrap=true]>code{width:auto!important;min-width:0!important;max-width:100%!important}pre[data-mcb-code] :is(code,code *){white-space:inherit!important;overflow-wrap:inherit!important;word-break:inherit!important}pre[data-mcb-code][data-mcb-numbers]{--mcb-code-gutter:4.5ch;padding-left:calc(var(--mcb-code-gutter) + 14px)!important}pre[data-mcb-code][data-mcb-numbers][data-mcb-wide-numbers]{--mcb-code-gutter:7ch}pre[data-mcb-code][data-mcb-numbers]:before{content:attr(data-mcb-numbers);box-sizing:border-box;width:var(--mcb-code-gutter);text-align:right;white-space:pre;font:inherit;font-variant-numeric:tabular-nums;color:currentColor;opacity:.55;pointer-events:none;-webkit-user-select:none;user-select:none;border-right:1px solid;padding-right:1ch;position:absolute;top:13px;left:0}";
	var MESSAGE_PRE = ":is([data-message-item], [data-message-role], [role=\"log\"]) pre";
	var EXCLUDE = "#mcb-root, #mcb-native-embed, [data-mcb-gen], [data-message-accessibility-surrogate], [contenteditable=\"true\"], .katex, .MathJax, mjx-container";
	function eligible(pre) {
		return pre.isConnected && pre.matches(MESSAGE_PRE) && !pre.closest(EXCLUDE) && !pre.parentElement?.closest("pre") && !pre.querySelector("textarea, [contenteditable=\"true\"]");
	}
	var blocks = new Map();
	var dirty = new Set();
	var optionKeys = Object.keys(CODE_BLOCK_DEFAULTS);
	var config = CODE_BLOCK_DEFAULTS;
	var style;
	var observer;
	var resize;
	var frame = 0;
	var rescan = false;
	function flush() {
		frame = 0;
		if (rescan) {
			rescan = false;
			for (const pre of blocks.keys()) dirty.add(pre);
			document.querySelectorAll(MESSAGE_PRE).forEach((pre) => dirty.add(pre));
		}
		for (const pre of dirty) {
			let block = blocks.get(pre);
			if (!eligible(pre)) {
				if (block) {
					resize?.unobserve(pre);
					block.dispose();
					blocks.delete(pre);
				}
				continue;
			}
			if (!block) {
				block = new CodeBlock(pre, config);
				blocks.set(pre, block);
				resize?.observe(pre);
			}
			block.update(config);
		}
		dirty.clear();
	}
	function schedule() {
		if (!frame) frame = requestAnimationFrame(flush);
	}
	function refreshMessage(el) {
		el.closest("[data-message-item], [data-message-role], [role=\"log\"]")?.querySelectorAll("pre").forEach((item) => dirty.add(item));
	}
	function changed(records) {
		for (const record of records) {
			const el = record.target instanceof Element ? record.target : record.target.parentElement;
			if (!el || el.closest(EXCLUDE)) continue;
			if (record.type === "attributes" && !el.matches("pre, code")) {
				if (record.attributeName !== "class" && el.matches("button, [role=\"button\"], a[download]")) refreshMessage(el);
				continue;
			}
			const pre = el.closest("pre");
			if (pre) dirty.add(pre);
			else if (record.type === "childList") for (const node of [...record.addedNodes, ...record.removedNodes]) {
				if (!(node instanceof Element)) continue;
				if (node.matches("pre") || node.querySelector("pre") || !node.isConnected && node.classList.contains("mcb-code-bar")) {
					rescan = true;
					break;
				}
				if (node.hasAttribute("data-mcb-gen")) continue;
				if (node.matches("button, [role=\"button\"], a[download]") || node.querySelector("button, [role=\"button\"], a[download]") || node.hasAttribute("data-mcb-code-toolbar")) {
					refreshMessage(el);
					break;
				}
			}
			if (rescan) break;
		}
		if (dirty.size || rescan) schedule();
	}
	function apply(ctx) {
		config = ctx.getConfig();
		if (!config.codeBlocks) {
			dispose$1();
			return;
		}
		if (!style?.isConnected) {
			style = document.createElement("style");
			style.id = "mcb-code-style";
			style.textContent = style_default$1;
			(document.head || document.documentElement).appendChild(style);
		}
		if (!observer) {
			observer = new MutationObserver(changed);
			observer.observe(document.documentElement, {
				childList: true,
				subtree: true,
				characterData: true,
				attributes: true,
				attributeFilter: [
					"class",
					"data-language",
					"data-lang",
					"language",
					"aria-label",
					"title",
					"download"
				]
			});
			if (typeof ResizeObserver !== "undefined") resize = new ResizeObserver((entries) => {
				for (const { target } of entries) if (target instanceof HTMLPreElement && target.dataset.mcbWrap === "true") blocks.get(target)?.updateGutter();
			});
		}
		rescan = true;
		schedule();
	}
	function dispose$1() {
		observer?.disconnect();
		observer = void 0;
		resize?.disconnect();
		resize = void 0;
		cancelAnimationFrame(frame);
		frame = 0;
		rescan = false;
		dirty.clear();
		for (const block of blocks.values()) block.dispose();
		blocks.clear();
		style?.remove();
		style = void 0;
	}
	var codeBlockPlugin = {
		id: "code-block",
		name: "代码块美化",
		init: apply,
		onRefresh: apply,
		onAppearance(ctx) {
			const next = ctx.getConfig();
			if (optionKeys.some((key) => next[key] !== config[key])) apply(ctx);
		},
		dispose: dispose$1
	};
	var DIALOG_SELECTOR = "[role=\"dialog\"], [aria-modal=\"true\"], dialog[open], [data-state=\"open\"][role=\"dialog\"]";
	var OWN_SELECTOR = "#mcb-root, #mcb-native-embed";
	var MIN_VIEWPORT_COVERAGE = .6;
	var FULLSCREEN_COVERAGE = .75;
	function viewportOf(doc) {
		const win = doc.defaultView;
		const root = doc.documentElement;
		return {
			width: Number(win?.innerWidth) || Number(root?.clientWidth) || 0,
			height: Number(win?.innerHeight) || Number(root?.clientHeight) || 0
		};
	}
	function rectOf(el) {
		if (typeof el.getBoundingClientRect !== "function") return null;
		try {
			const rect = el.getBoundingClientRect();
			if (!rect) return null;
			const width = Number(rect.width);
			const height = Number(rect.height);
			return {
				width: Number.isFinite(width) ? width : 0,
				height: Number.isFinite(height) ? height : 0
			};
		} catch {
			return null;
		}
	}
	function styleOf(el) {
		const win = el.ownerDocument?.defaultView;
		if (!win || typeof win.getComputedStyle !== "function") return null;
		try {
			return win.getComputedStyle(el);
		} catch {
			return null;
		}
	}
	function isOwnOverlay(el) {
		try {
			return typeof el.closest === "function" && !!el.closest(OWN_SELECTOR);
		} catch {
			return false;
		}
	}
	function isHidden(el) {
		try {
			if (typeof el.closest === "function" && el.closest("[hidden], [aria-hidden=\"true\"]")) return true;
		} catch {}
		const cs = styleOf(el);
		if (!cs) return false;
		if (cs.display === "none" || cs.visibility === "hidden" || cs.visibility === "collapse") return true;
		const opacity = parseFloat(cs.opacity || "1");
		return Number.isFinite(opacity) && opacity <= 0;
	}
	function areaOf(el) {
		const rect = rectOf(el);
		if (!rect || rect.width <= 0 || rect.height <= 0) return 0;
		return rect.width * rect.height;
	}
	function isFullBleedFixed(el, viewport) {
		if (viewport.width <= 0 || viewport.height <= 0) return false;
		const cs = styleOf(el);
		if (!cs || cs.position !== "fixed") return false;
		const rect = rectOf(el);
		if (!rect) return false;
		return rect.width >= viewport.width * FULLSCREEN_COVERAGE && rect.height >= viewport.height * FULLSCREEN_COVERAGE;
	}
	function collectCandidates(doc, viewport) {
		const found = [];
		const seen = new Set();
		const add = (el) => {
			if (seen.has(el)) return;
			seen.add(el);
			found.push(el);
		};
		try {
			for (const el of doc.querySelectorAll(DIALOG_SELECTOR)) add(el);
		} catch {}
		const body = doc.body;
		if (body && body.children) {
			for (const el of Array.from(body.children)) if (isFullBleedFixed(el, viewport)) add(el);
		}
		return found;
	}
	function findBlockingOverlay(doc = document) {
		if (!doc) return null;
		try {
			const fullscreen = doc.fullscreenElement;
			if (fullscreen && typeof fullscreen.closest === "function" && !fullscreen.closest("#mcb-root")) return fullscreen;
		} catch {}
		const viewport = viewportOf(doc);
		const viewportArea = viewport.width * viewport.height;
		let best = null;
		let bestArea = 0;
		for (const el of collectCandidates(doc, viewport)) {
			if (isOwnOverlay(el) || isHidden(el)) continue;
			const area = areaOf(el);
			if (area <= 0) continue;
			if (viewportArea > 0 && area < viewportArea * MIN_VIEWPORT_COVERAGE) continue;
			if (area > bestArea) {
				best = el;
				bestArea = area;
			}
		}
		return best;
	}
	function isBlockingOverlayOpen(doc = document) {
		return findBlockingOverlay(doc) !== null;
	}
	function isElementOccluded(el, doc = document) {
		if (!el || !doc || typeof doc.elementsFromPoint !== "function") return false;
		let rect;
		try {
			if (typeof el.getBoundingClientRect !== "function") return false;
			rect = el.getBoundingClientRect();
		} catch {
			return false;
		}
		const width = Number(rect?.width);
		const height = Number(rect?.height);
		if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) return false;
		const x = Number(rect.left) + width / 2;
		const y = Number(rect.top) + height / 2;
		if (!Number.isFinite(x) || !Number.isFinite(y)) return false;
		let stack;
		try {
			stack = doc.elementsFromPoint(x, y);
		} catch {
			return false;
		}
		if (!stack || !stack.length) return false;
		const top = stack[0];
		if (!top) return false;
		try {
			if (top === el || typeof top.contains === "function" && top.contains(el) || typeof el.contains === "function" && el.contains(top)) return false;
		} catch {
			return false;
		}
		return true;
	}
	var PANEL_GAP = 8;
	var SIDE = "[data-hatch-status-panel-surface], [data-hatch-pane-frame], aside";
	function chatBounds(scroll, pane, sides) {
		const rect = scroll.getBoundingClientRect();
		const frame = pane?.getBoundingClientRect() ?? rect;
		let left = Math.max(0, frame.left, rect.left + scroll.clientLeft);
		let right = Math.min(innerWidth, frame.right, rect.right, scroll.clientWidth ? rect.left + scroll.clientLeft + scroll.clientWidth : rect.right);
		const top = Math.max(0, frame.top, rect.top);
		const bottom = Math.min(innerHeight, frame.bottom, rect.bottom);
		for (const side of sides) {
			const r = side.getBoundingClientRect();
			if (!r.width || !side.isConnected || side.closest("[hidden], [aria-hidden=\"true\"]") || r.bottom <= top || r.top >= bottom || r.height < (bottom - top) * .5) continue;
			if (r.left <= left + 1 && r.right > left) left = r.right;
			else if (r.right >= right - 1 && r.left < right) right = r.left;
		}
		const drawer = document.querySelector("#mcb-root.mcb-v2-peek > #mcb-settings:not([hidden])");
		if (drawer) right = Math.min(right, drawer.getBoundingClientRect().left);
		return {
			left,
			right,
			top,
			bottom
		};
	}
	function sidePanels(pane) {
		return [...document.querySelectorAll(SIDE)].filter((side) => !side.contains(pane) && !pane.contains(side) && !side.closest("#mcb-root, [role=\"dialog\"]"));
	}
	function timelineLayout(box, cfg, viewportWidth = innerWidth) {
		const width = Math.floor(box.right - box.left);
		const height = Math.floor(box.bottom - box.top);
		const maxHeight = Math.min(540, height - 124);
		const left = cfg.timelinePosition === "left" ? Math.ceil(box.left) + cfg.timelineOffset : Math.floor(box.right) - cfg.timelineOffset - 30;
		if (width < 30 + cfg.timelineOffset + 4 || maxHeight < 150) return null;
		const inward = cfg.timelinePosition === "left" ? box.right - 10 - (left + 30 + PANEL_GAP) : left - PANEL_GAP - (box.left + 10);
		const outward = cfg.timelinePosition === "left" ? left - PANEL_GAP - 8 : viewportWidth - (left + 30 + PANEL_GAP) - 8;
		const panelSide = inward >= 218 || inward >= outward ? "start" : "end";
		const room = Math.max(0, panelSide === "start" ? inward : outward);
		const panelWidth = Math.min(cfg.timelineWidth, Math.max(room, 218));
		return {
			left,
			top: Math.round((box.top + box.bottom) / 2),
			panelWidth,
			maxHeight,
			panelSide,
			small: width < 540 || height < 380 || room < 218
		};
	}
	function scrollLimit(scroll) {
		return Math.max(0, scroll.scrollHeight - scroll.clientHeight);
	}
	function isReversedScroll(scroll) {
		if (scroll.scrollTop < 0) return true;
		const { flexDirection } = getComputedStyle(scroll);
		return flexDirection === "column-reverse" || flexDirection === "row-reverse";
	}
	function jumpScrollTop({ scrollTop, scrollHeight, clientHeight, containerTop, targetTop, offset, reversed }) {
		const max = Math.max(0, scrollHeight - clientHeight);
		const raw = scrollTop + targetTop - containerTop - offset;
		return reversed ? Math.min(0, Math.max(-max, raw)) : Math.max(0, Math.min(max, raw));
	}
	function edgeScrollTop(reversed, bottom, max) {
		if (reversed) return bottom ? 0 : -max;
		return bottom ? max : 0;
	}
	function isAtBottom(scrollTop, max, reversed) {
		return reversed ? scrollTop >= -2 : max > 0 && scrollTop >= max - 2;
	}
	var icons = {
		list: "<path d=\"M9 6h12M9 12h12M9 18h12M3 6h1M3 12h1M3 18h1\"/>",
		top: "<path d=\"M5 4h14m-7 16V8m-5 5 5-5 5 5\"/>",
		bottom: "<path d=\"M5 20h14M12 4v12m-5-5 5 5 5-5\"/>",
		pin: "<path d=\"m14 3 7 7-3.5.5-4 4-.5 4L5.5 11l4-.5 4-4L14 3ZM9 15l-6 6\"/>",
		search: "<circle cx=\"10.5\" cy=\"10.5\" r=\"6.5\"/><path d=\"m16 16 4.5 4.5\"/>",
		close: "<path d=\"m6 6 12 12M18 6 6 18\"/>"
	};
	function icon(name) {
		return `<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${icons[name]}</svg>`;
	}
	function reveal(box, child) {
		const top = child.offsetTop;
		const bottom = top + child.offsetHeight;
		if (top < box.scrollTop) box.scrollTop = Math.max(0, top - 5);
		else if (bottom > box.scrollTop + box.clientHeight) box.scrollTop = bottom - box.clientHeight + 5;
	}
	var TimelineView = class {
		nav = document.createElement("nav");
		panel;
		ticks;
		list;
		toggle;
		pin;
		search;
		clear;
		count;
		empty;
		active = -1;
		pinned = false;
		clickOpen = false;
		hoverTimer;
		titles = [];
		rows = [];
		abort = new AbortController();
		constructor(jump, edge) {
			const nav = this.nav;
			nav.id = "mcb-timeline";
			nav.hidden = true;
			nav.dataset.mcbGen = "1";
			nav.setAttribute("aria-label", "Timeline 提问目录");
			nav.innerHTML = `
      <div class="mcb-rail">
        <button id="mcb-timeline-open" type="button" aria-label="提问目录" aria-expanded="false" aria-controls="mcb-panel-list">${icon("list")}</button>
        <div id="mcb-ticks"></div>
      </div>
      <div id="mcb-panel-list" hidden>
        <div class="mcb-directory">
          <div class="mcb-list-head">
            <strong>提问目录</strong><span id="mcb-list-count"></span>
            <button id="mcb-jump-top" type="button" aria-label="回到顶部" title="回到顶部">${icon("top")}</button>
            <button id="mcb-jump-bottom" type="button" aria-label="直达底部" title="直达底部">${icon("bottom")}</button>
            <button id="mcb-list-pin" type="button" aria-label="固定目录" aria-pressed="false" title="固定目录">${icon("pin")}</button>
          </div>
          <div class="mcb-list-search">${icon("search")}
            <input type="search" aria-label="搜索当前对话的提问" placeholder="搜索提问" autocomplete="off" spellcheck="false">
            <button type="button" aria-label="清空搜索" hidden>${icon("close")}</button>
          </div>
          <div id="mcb-list-body"></div>
          <div class="mcb-list-empty" role="status" hidden>没有匹配的提问</div>
        </div>
      </div>`;
			this.toggle = nav.querySelector("#mcb-timeline-open");
			this.panel = nav.querySelector("#mcb-panel-list");
			this.ticks = nav.querySelector("#mcb-ticks");
			this.list = nav.querySelector("#mcb-list-body");
			this.pin = nav.querySelector("#mcb-list-pin");
			this.search = nav.querySelector("input");
			this.clear = nav.querySelector(".mcb-list-search button");
			this.count = nav.querySelector("#mcb-list-count");
			this.empty = nav.querySelector(".mcb-list-empty");
			nav.querySelector("#mcb-jump-top").addEventListener("click", () => {
				edge(false);
				this.afterJump();
			});
			nav.querySelector("#mcb-jump-bottom").addEventListener("click", () => {
				edge(true);
				this.afterJump();
			});
			this.toggle.addEventListener("click", (event) => {
				if (!this.panel.hidden && (this.clickOpen || this.pinned)) this.close();
				else {
					this.open(true);
					if (event.detail === 0) this.search.focus({ preventScroll: true });
				}
			});
			this.pin.addEventListener("click", () => {
				this.setPinned(!this.pinned);
				this.clickOpen = false;
			});
			nav.addEventListener("pointerenter", (e) => {
				clearTimeout(this.hoverTimer);
				if (nav.dataset.trigger === "hover" && e.pointerType !== "touch" && this.panel.hidden) this.hoverTimer = setTimeout(() => this.open(false), 100);
			});
			nav.addEventListener("pointerleave", () => {
				clearTimeout(this.hoverTimer);
				if (this.clickOpen || this.pinned) return;
				this.hoverTimer = setTimeout(() => {
					if (!this.panel.contains(document.activeElement) && !this.pinned && !this.clickOpen) this.close();
				}, 180);
			});
			const { signal } = this.abort;
			document.addEventListener("pointerdown", (e) => {
				if (!this.pinned && !nav.contains(e.target)) this.close();
			}, {
				capture: true,
				signal
			});
			nav.addEventListener("focusout", (e) => {
				if (!this.pinned && e.relatedTarget && !nav.contains(e.relatedTarget)) this.close();
			});
			document.addEventListener("keydown", (event) => {
				if (event.key !== "Escape" || this.panel.hidden) return;
				const inside = nav.contains(document.activeElement);
				if (inside) {
					event.preventDefault();
					event.stopPropagation();
				}
				if (inside && this.search.value) this.resetSearch();
				else {
					this.close();
					if (inside) this.toggle.focus({ preventScroll: true });
				}
			}, {
				signal,
				capture: true
			});
			this.search.addEventListener("input", () => this.filter());
			this.clear.addEventListener("click", () => this.resetSearch());
			this.panel.addEventListener("keydown", (event) => {
				if (event.isComposing) return;
				const fromSearch = event.target === this.search;
				if (!fromSearch && !this.list.contains(event.target)) return;
				const matches = this.rows.filter(({ item }) => !item.hidden);
				if (fromSearch && event.key === "Enter") {
					event.preventDefault();
					matches[0]?.item.click();
				} else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
					event.preventDefault();
					const i = matches.findIndex(({ item }) => item === event.target);
					((event.key === "ArrowDown" ? matches[i + 1] : matches[fromSearch ? matches.length - 1 : i - 1])?.item ?? this.search).focus();
				}
			});
			for (const box of [this.ticks, this.list]) box.addEventListener("click", (event) => {
				const target = event.target.closest("[data-index]");
				if (!target) return;
				if (box === this.ticks && this.panel.hidden && nav.dataset.trigger === "click") {
					this.open(true);
					return;
				}
				jump(Number(target.dataset.index));
				this.afterJump();
			});
		}
		setPinned(value) {
			this.pinned = value;
			this.pin.setAttribute("aria-pressed", String(value));
			this.pin.title = value ? "取消固定" : "固定目录";
		}
		open(click) {
			clearTimeout(this.hoverTimer);
			if (this.nav.hidden) return;
			this.clickOpen = click;
			this.panel.hidden = false;
			this.toggle.setAttribute("aria-expanded", "true");
			if (!this.search.value && this.rows[this.active]) reveal(this.list, this.rows[this.active].item);
		}
		afterJump() {
			if (!this.pinned) {
				if (this.panel.contains(document.activeElement)) this.toggle.focus({ preventScroll: true });
				this.close();
			}
		}
		close() {
			clearTimeout(this.hoverTimer);
			if (this.panel.hidden) return;
			this.panel.hidden = true;
			this.clickOpen = false;
			this.setPinned(false);
			this.toggle.setAttribute("aria-expanded", "false");
			if (this.search.value) {
				this.search.value = "";
				this.filter();
			}
		}
		resetSearch() {
			this.search.value = "";
			this.filter();
			this.search.focus({ preventScroll: true });
		}
		filter() {
			const query = this.search.value.trim().toLowerCase();
			if (query && !this.panel.hasAttribute("data-filtered")) this.panel.style.setProperty("--tl-start-height", `${this.panel.offsetHeight}px`);
			this.panel.toggleAttribute("data-filtered", !!query);
			let matches = 0;
			this.rows.forEach(({ item, text }, index) => {
				const title = this.titles[index];
				const start = query ? title.toLowerCase().indexOf(query) : 0;
				item.hidden = start === -1;
				if (item.hidden) return;
				matches++;
				if (query) {
					const mark = document.createElement("mark");
					mark.textContent = title.slice(start, start + query.length);
					text.replaceChildren((start > 12 ? "…" : "") + title.slice(Math.max(0, start - 12), start), mark, title.slice(start + query.length, start + query.length + 120));
				} else text.textContent = title.slice(0, 180);
			});
			this.list.scrollTop = 0;
			this.clear.hidden = !this.search.value;
			this.empty.hidden = matches !== 0;
			this.count.textContent = query ? `${matches} 条匹配` : `${this.rows.length} 条`;
		}
		configure(config) {
			this.nav.dataset.position = config.timelinePosition;
			this.nav.dataset.trigger = config.timelineTrigger;
			this.nav.dataset.compact = String(config.timelineCompact);
		}
		setQuestions(questions) {
			if (questions.length === this.titles.length && questions.every((q, i) => q.text === this.titles[i])) return;
			this.titles = questions.map((q) => q.text);
			const ticks = document.createDocumentFragment();
			const list = document.createDocumentFragment();
			this.rows = questions.map(({ text: title }, index) => {
				const tick = document.createElement("button");
				const item = document.createElement("button");
				tick.type = item.type = "button";
				tick.tabIndex = -1;
				tick.className = "mcb-tick";
				item.className = "mcb-item";
				tick.dataset.index = item.dataset.index = String(index);
				tick.setAttribute("aria-label", `跳转到第 ${index + 1} 条提问`);
				item.title = title;
				item.innerHTML = "<span class=\"mcb-no\"></span><span class=\"mcb-txt\"></span>";
				item.firstElementChild.textContent = String(index + 1).padStart(2, "0");
				ticks.appendChild(tick);
				list.appendChild(item);
				return {
					tick,
					item,
					text: item.lastElementChild
				};
			});
			this.ticks.replaceChildren(ticks);
			this.list.replaceChildren(list);
			this.active = -1;
			this.filter();
		}
		highlight(index) {
			if (this.active === index || !this.rows[index]) return;
			const previous = this.rows[this.active];
			previous?.tick.classList.remove("mcb-active");
			previous?.item.removeAttribute("aria-current");
			this.active = index;
			const { tick, item } = this.rows[index];
			tick.classList.add("mcb-active");
			item.setAttribute("aria-current", "location");
			reveal(this.ticks, tick);
			if (!this.panel.hidden && !this.search.value && !this.list.matches(":hover, :focus-within")) reveal(this.list, item);
		}
		dispose() {
			this.abort.abort();
			clearTimeout(this.hoverTimer);
			this.nav.remove();
		}
	};
	var style_default = "#mcb-timeline{--tl-tint:var(--mcb-accent,#4d6bfe);--tl-ink:#202638;--tl-muted:#586076;--tl-paper:#fafbff;--tl-edge:#ffffffd1;--tl-shade:#22294924;--tl-glass:color-mix(in srgb, var(--tl-paper) 70%, transparent);--tl-wash:color-mix(in srgb, var(--tl-tint) 11%, transparent);--tl-strong:color-mix(in srgb, var(--tl-tint) 60%, var(--tl-ink));--tl-line:color-mix(in srgb, var(--tl-ink) 10%, transparent);--mcb-z-timeline:2147480000;z-index:var(--mcb-z-timeline);width:var(--tl-rail);color:var(--tl-ink);font-size:13px;font-weight:400;line-height:1.5;font-family:var(--mcb-font-body,-apple-system, BlinkMacSystemFont, \"Segoe UI\", \"PingFang SC\", \"Microsoft YaHei\", sans-serif);letter-spacing:.01em;direction:ltr;position:fixed;transform:translateY(-50%)}html.mcb-phycat #mcb-timeline{--tl-tint:var(--phycat-primary,var(--mcb-accent))}html.mcb-dark #mcb-timeline{--tl-ink:#eff2fc;--tl-muted:#b4bcd1;--tl-paper:#181c28;--tl-edge:#ffffff24;--tl-shade:#0000005c;--tl-glass:color-mix(in srgb, var(--tl-paper) 84%, transparent);--tl-wash:color-mix(in srgb, var(--tl-tint) 17%, transparent)}#mcb-timeline,#mcb-timeline *{box-sizing:border-box}#mcb-timeline[hidden],#mcb-timeline [hidden]{display:none!important}#mcb-timeline button{appearance:none;color:inherit;font:inherit;cursor:pointer;touch-action:manipulation;background:0 0;border:0;border-radius:8px;flex:none;justify-content:center;align-items:center;margin:0;padding:0;display:inline-flex}#mcb-timeline button:focus-visible{outline:2px solid var(--tl-strong);outline-offset:-2px}#mcb-timeline svg{pointer-events:none;flex:none;width:16px;height:16px}#mcb-timeline .mcb-rail{color:var(--tl-muted);background:color-mix(in srgb, var(--tl-paper) 46%, transparent);box-shadow:inset 0 0 0 1px var(--tl-edge), 0 2px 12px color-mix(in srgb, var(--tl-shade) 40%, transparent);-webkit-backdrop-filter:blur(14px)saturate(125%);backdrop-filter:blur(14px)saturate(125%);border-radius:16px;flex-direction:column;align-items:center;gap:3px;padding:2px 0 8px;display:flex}#mcb-timeline .mcb-rail:hover{background:var(--tl-glass)}#mcb-timeline .mcb-rail:has([aria-expanded=true]){background:var(--tl-glass)}#mcb-timeline #mcb-timeline-open{border-radius:50%;width:28px;height:28px}#mcb-timeline #mcb-timeline-open:is(:hover,[aria-expanded=true]){color:var(--tl-strong)}#mcb-ticks{width:100%;max-height:min(310px, calc(var(--tl-height) - 48px));overscroll-behavior:contain;scrollbar-width:none;flex-direction:column;display:flex;position:relative;overflow:hidden auto}#mcb-ticks::-webkit-scrollbar{display:none}#mcb-ticks .mcb-tick{width:100%;height:14px}#mcb-ticks .mcb-tick:before{content:\"\";opacity:.48;background:currentColor;border-radius:4px;width:10px;height:2px}#mcb-ticks .mcb-tick:hover:before{opacity:1;width:16px}#mcb-ticks .mcb-tick.mcb-active:before{background:var(--tl-tint);width:18px;height:4px;box-shadow:0 1px 5px color-mix(in srgb, var(--tl-tint) 28%, transparent);opacity:1}#mcb-timeline[data-small=true] #mcb-ticks{display:none}#mcb-timeline[data-small=true] .mcb-rail{background:var(--tl-glass);padding:1px 0}#mcb-panel-list{width:calc(var(--tl-width) + 8px);--tl-enter:5px;padding-right:8px;position:absolute;top:50%;right:100%;transform:translateY(-50%)}#mcb-panel-list[data-filtered]{transform:translateY(calc(min(var(--tl-height), var(--tl-start-height)) * -.5))}#mcb-timeline[data-position=left] #mcb-panel-list,#mcb-timeline[data-panel-side=end] #mcb-panel-list{--tl-enter:-5px;padding:0 0 0 8px;left:100%;right:auto}#mcb-timeline[data-position=left][data-panel-side=end] #mcb-panel-list{--tl-enter:5px;padding:0 8px 0 0;left:auto;right:100%}#mcb-timeline .mcb-directory{max-height:var(--tl-height);border:1px solid var(--tl-edge);background:var(--tl-glass);-webkit-backdrop-filter:blur(26px)saturate(145%);backdrop-filter:blur(26px)saturate(145%);box-shadow:0 12px 36px var(--tl-shade), 0 2px 7px color-mix(in srgb, var(--tl-shade) 42%, transparent), inset 0 1px var(--tl-edge);border-radius:20px;flex-direction:column;padding:9px;display:flex;overflow:hidden}#mcb-timeline .mcb-list-head{flex:none;align-items:center;gap:3px;padding:0 2px 8px 7px;display:flex}#mcb-timeline .mcb-list-head strong{white-space:nowrap;font-size:14px;font-weight:600}#mcb-list-count{text-overflow:ellipsis;white-space:nowrap;min-width:0;color:var(--tl-muted);font-variant-numeric:tabular-nums;margin:0 auto 0 4px;font-size:12px;overflow:hidden}#mcb-timeline :is(.mcb-list-head,.mcb-list-search) button{width:28px;height:28px;color:var(--tl-muted)}#mcb-timeline :is(.mcb-list-head,.mcb-list-search) button:hover{background:var(--tl-line);color:var(--tl-ink)}#mcb-timeline #mcb-list-pin[aria-pressed=true]{color:var(--tl-strong);background:var(--tl-wash)}#mcb-timeline #mcb-list-pin[aria-pressed=true] svg{transform:rotate(-45deg)}#mcb-timeline .mcb-list-search{height:34px;color:var(--tl-muted);background:color-mix(in srgb, var(--tl-ink) 5%, transparent);box-shadow:inset 0 0 0 1px var(--tl-line);border-radius:11px;flex:none;align-items:center;gap:7px;margin:0 3px 7px;padding:0 3px 0 10px;display:flex}#mcb-timeline .mcb-list-search:focus-within{box-shadow:inset 0 0 0 1.5px var(--tl-strong)}#mcb-timeline .mcb-list-search input{appearance:none;width:100%;min-width:0;height:100%;box-shadow:none;font:inherit;color:var(--tl-ink);background:0 0;border:0;outline:none;margin:0;padding:0}#mcb-timeline .mcb-list-search input::placeholder{color:var(--tl-muted)}#mcb-timeline .mcb-list-search input::-webkit-search-cancel-button{display:none}#mcb-list-body{overscroll-behavior:contain;scrollbar-width:thin;scrollbar-color:color-mix(in srgb, var(--tl-muted) 35%, transparent) transparent;min-height:0;position:relative;overflow:hidden auto}#mcb-timeline .mcb-item{text-align:left;width:100%;color:var(--tl-ink);border-radius:12px;grid-template-columns:minmax(24px,max-content) minmax(0,1fr);align-items:start;gap:9px;padding:9px 10px 9px 7px;line-height:20px;display:grid;position:relative}#mcb-timeline .mcb-item:hover{background:color-mix(in srgb, var(--tl-ink) 5%, transparent)}#mcb-timeline .mcb-item[aria-current]{background:var(--tl-wash);font-weight:550}#mcb-timeline .mcb-no{font-variant-numeric:tabular-nums;text-align:center;color:var(--tl-muted);padding-inline:3px;font-size:12px}#mcb-timeline .mcb-item[aria-current] .mcb-no{background:var(--tl-strong);color:var(--tl-paper);border-radius:7px;font-weight:600}#mcb-timeline .mcb-txt{-webkit-line-clamp:2;overflow-wrap:anywhere;white-space:normal;-webkit-box-orient:vertical;display:-webkit-box;overflow:hidden}#mcb-timeline[data-compact=true] .mcb-item{padding-block:6px}#mcb-timeline[data-compact=true] .mcb-txt{-webkit-line-clamp:1}#mcb-timeline .mcb-txt mark{background:var(--tl-wash);color:var(--tl-strong);font-weight:600}#mcb-timeline .mcb-list-empty{text-align:center;color:var(--tl-muted);padding:16px 4px}@media (prefers-reduced-motion:no-preference){#mcb-timeline .mcb-directory{animation:.15s ease-out mcb-tl-open}@keyframes mcb-tl-open{0%{opacity:0;transform:translateX(var(--tl-enter))}}#mcb-timeline .mcb-tick:before{transition:width .14s,opacity .14s}#mcb-timeline button{transition:background-color .14s,color .14s}}@media (prefers-reduced-transparency:reduce){#mcb-timeline .mcb-directory,#mcb-timeline .mcb-rail{background:var(--tl-paper)}}";
	var keys = Object.keys(TIMELINE_DEFAULTS);
	var behavior = () => matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth";
	var Timeline = class {
		view = new TimelineView((index) => this.jump(index), (bottom) => this.edge(bottom));
		sheet = document.createElement("style");
		resize = typeof ResizeObserver === "function" ? new ResizeObserver(() => this.schedule()) : null;
		layoutObserver = new MutationObserver((records) => {
			this.schedule(records.some((record) => record.type === "childList"));
		});
		events = new AbortController();
		root;
		scroll;
		pane;
		sides = [];
		questions = [];
		config = TIMELINE_DEFAULTS;
		route = location.href;
		frame = 0;
		measure = true;
		rebind = false;
		reversed = false;
		flash;
		flashTimer;
		constructor(root, scroll) {
			this.root = root;
			this.scroll = scroll;
			this.pane = scroll.closest("[data-hatch-chat-content], [data-hatch-chat-composer-anchor]");
			this.sheet.id = "mcb-timeline-style";
			this.sheet.textContent = style_default;
			(document.head || document.documentElement).appendChild(this.sheet);
			root.appendChild(this.view.nav);
			const { signal } = this.events;
			window.addEventListener("resize", () => this.schedule(true), {
				signal,
				passive: true
			});
			document.addEventListener("scroll", (event) => {
				if (event.target === scroll) this.schedule(false, false);
				else if (event.target === document || event.target instanceof Element && event.target.contains(scroll)) this.schedule();
			}, {
				capture: true,
				signal,
				passive: true
			});
			this.observeLayout();
		}
		observeLayout() {
			this.layoutObserver.disconnect();
			this.resize?.disconnect();
			this.sides = sidePanels(this.pane ?? this.scroll);
			const watch = (node) => {
				this.resize?.observe(node);
				this.layoutObserver.observe(node, {
					attributes: true,
					attributeFilter: [
						"class",
						"style",
						"hidden",
						"aria-hidden"
					],
					childList: true
				});
			};
			this.resize?.observe(this.scroll);
			for (let node = this.pane ?? this.scroll; node && node !== document.body; node = node.parentElement) {
				watch(node);
				if (node.hasAttribute("data-hatch-full-page-shell")) break;
			}
			for (const side of this.sides) watch(side);
			this.layoutObserver.observe(this.root, {
				attributes: true,
				attributeFilter: ["class"],
				childList: true
			});
			const settings = document.getElementById("mcb-settings");
			if (settings) this.layoutObserver.observe(settings, {
				attributes: true,
				attributeFilter: ["hidden"]
			});
			this.layoutObserver.observe(document.body, { childList: true });
		}
		matches(root, scroll) {
			return this.root === root && this.scroll === scroll && this.pane === scroll.closest("[data-hatch-chat-content], [data-hatch-chat-composer-anchor]");
		}
		refresh(questions, config) {
			if (location.href !== this.route) {
				this.route = location.href;
				this.view.close();
			}
			if (!this.view.nav.isConnected) this.root.appendChild(this.view.nav);
			if (!this.sheet.isConnected) (document.head || document.documentElement).appendChild(this.sheet);
			this.questions = questions;
			this.view.setQuestions(questions);
			this.configure(config);
		}
		configure(config) {
			this.config = config;
			this.view.configure(config);
			this.schedule();
		}
		schedule(rebind = false, measure = true) {
			this.rebind ||= rebind;
			this.measure ||= measure;
			if (this.frame) return;
			this.frame = requestAnimationFrame(() => {
				this.frame = 0;
				if (this.rebind) this.observeLayout();
				if (this.measure) this.place();
				this.rebind = this.measure = false;
				this.track();
			});
		}
		place() {
			const nav = this.view.nav;
			if (isBlockingOverlayOpen()) {
				nav.hidden = true;
				this.view.close();
				document.documentElement.style.removeProperty("--mcb-timeline-reserve");
				return;
			}
			this.reversed = isReversedScroll(this.scroll);
			const layout = timelineLayout(chatBounds(this.scroll, this.pane, this.sides), this.config, innerWidth);
			nav.hidden = !layout;
			if (!layout) {
				this.view.close();
				document.documentElement.style.removeProperty("--mcb-timeline-reserve");
				return;
			}
			nav.style.left = `${layout.left}px`;
			nav.style.top = `${layout.top}px`;
			nav.style.setProperty("--tl-width", `${layout.panelWidth}px`);
			nav.style.setProperty("--tl-height", `${layout.maxHeight}px`);
			nav.style.setProperty("--tl-rail", `30px`);
			nav.dataset.small = String(layout.small);
			nav.dataset.panelSide = layout.panelSide;
			const reserve = 2 * (30 + this.config.timelineOffset + 6);
			const style = document.documentElement.style;
			if (style.getPropertyValue("--mcb-timeline-reserve") !== `${reserve}px`) style.setProperty("--mcb-timeline-reserve", `${reserve}px`);
		}
		track() {
			if (this.view.nav.hidden || !this.questions.length) return;
			const { scroll } = this;
			const max = scrollLimit(scroll);
			if (isAtBottom(scroll.scrollTop, max, this.reversed)) {
				this.view.highlight(this.questions.length - 1);
				return;
			}
			const rect = scroll.getBoundingClientRect();
			const probe = rect.top + rect.height * .38;
			let lo = 0, hi = this.questions.length;
			while (lo < hi) {
				const mid = lo + hi >>> 1;
				if (this.questions[mid].element.getBoundingClientRect().top <= probe) lo = mid + 1;
				else hi = mid;
			}
			this.view.highlight(Math.max(0, lo - 1));
		}
		jump(index) {
			const target = this.questions[index]?.element;
			if (!target?.isConnected) return;
			const rect = this.scroll.getBoundingClientRect();
			const next = jumpScrollTop({
				scrollTop: this.scroll.scrollTop,
				scrollHeight: this.scroll.scrollHeight,
				clientHeight: this.scroll.clientHeight,
				containerTop: rect.top,
				targetTop: target.getBoundingClientRect().top,
				offset: Math.min(92, rect.height * .2),
				reversed: this.reversed
			});
			this.scroll.scrollTo({
				top: next,
				behavior: behavior()
			});
			this.view.highlight(index);
			this.clearFlash();
			const flashTarget = target.querySelector("[data-mcb-msg-surface=\"user\"]") ?? target.querySelector("[data-mcb-msg-surface]") ?? target;
			this.flash = flashTarget;
			flashTarget.classList.add("mcb-flash");
			this.flashTimer = setTimeout(() => this.clearFlash(), 1200);
		}
		clearFlash() {
			clearTimeout(this.flashTimer);
			this.flash?.classList.remove("mcb-flash");
			this.flash = void 0;
		}
		edge(bottom) {
			const max = scrollLimit(this.scroll);
			this.scroll.scrollTo({
				top: edgeScrollTop(this.reversed, bottom, max),
				behavior: behavior()
			});
		}
		dispose() {
			this.events.abort();
			this.resize?.disconnect();
			this.layoutObserver.disconnect();
			cancelAnimationFrame(this.frame);
			this.clearFlash();
			this.view.dispose();
			this.sheet.remove();
			document.documentElement.style.removeProperty("--mcb-timeline-reserve");
		}
	};
	var current;
	var previous = TIMELINE_DEFAULTS;
	function dispose() {
		current?.dispose();
		current = void 0;
	}
	function refresh(ctx) {
		previous = ctx.getConfig();
		const root = document.getElementById("mcb-root");
		if (!root || !previous.timeline || !ctx.getChat) return dispose();
		const { scroll, questions } = ctx.getChat();
		if (!scroll || questions.length < 2) return dispose();
		if (!current?.matches(root, scroll)) {
			dispose();
			current = new Timeline(root, scroll);
		}
		current.refresh(questions, previous);
	}
	var FEATURE_PLUGINS = [codeBlockPlugin, {
		id: "timeline",
		name: "Timeline 提问目录",
		onRefresh: refresh,
		onAppearance(ctx) {
			const next = ctx.getConfig();
			if (previous.timeline !== next.timeline) return refresh(ctx);
			if (current && keys.some((key) => previous[key] !== next[key])) current.configure(next);
			previous = next;
		},
		dispose
	}];
	function bootLegacyRuntime(hooks = {}) {
		const __mcbRegisterMenu = hooks.registerMenuCommand;
		const GM_registerMenuCommand = typeof __mcbRegisterMenu === "function" ? __mcbRegisterMenu : typeof globalThis.GM_registerMenuCommand === "function" ? globalThis.GM_registerMenuCommand : void 0;
		let runtimeApplyAppearance = () => {};
		let runtimeSyncSettingsUI = () => {};
		(() => {
			"use strict";
			if (window.top !== window.self) return;
			const lastErrors = [];
			function safeRun(label, fn) {
				try {
					return fn();
				} catch (err) {
					const msg = `${label}: ${err?.message || String(err)}`;
					lastErrors.push(msg);
					if (lastErrors.length > 20) lastErrors.shift();
					console.error("[Muse 美化]", label, err);
					return;
				}
			}
			function boot() {
				if (!document.body) {
					document.addEventListener("DOMContentLoaded", boot, { once: true });
					return;
				}
				for (const id of [
					"mcb-style",
					"mcb-root",
					"mcb-bg-layer"
				]) document.getElementById(id)?.remove();
				const PHYCAT_THEMES = [
					{
						id: "mint",
						label: "薄荷青",
						light: {
							primary: "#2bb3ba",
							secondary: "#2acd9e",
							bold: "#0f8a92",
							grad: "linear-gradient(120deg, #3db8bf, #2acd9e, #3db8bf)"
						},
						dark: {
							primary: "#4dd9e0",
							secondary: "#50fa7b",
							bold: "#5ce1e6",
							grad: "linear-gradient(120deg, #2bb3ba, #2acd9e, #4dd9e0)"
						}
					},
					{
						id: "sakura",
						label: "樱花粉",
						light: {
							primary: "#ff7096",
							secondary: "#bd93f9",
							bold: "#e91e63",
							grad: "linear-gradient(120deg, #ff7096, #bd93f9, #ff7096)"
						},
						dark: {
							primary: "#ff6b8b",
							secondary: "#bd93f9",
							bold: "#ff79c6",
							grad: "linear-gradient(120deg, #ff5555, #bd93f9, #ff79c6)"
						}
					},
					{
						id: "sky",
						label: "晴空蓝",
						light: {
							primary: "#3b82f6",
							secondary: "#06b6d4",
							bold: "#1d4ed8",
							grad: "linear-gradient(120deg, #3b82f6, #06b6d4, #3b82f6)"
						},
						dark: {
							primary: "#60a5fa",
							secondary: "#38bdf8",
							bold: "#7dd3fc",
							grad: "linear-gradient(120deg, #2563eb, #06b6d4, #60a5fa)"
						}
					},
					{
						id: "forest",
						label: "森语绿",
						light: {
							primary: "#10b981",
							secondary: "#14b8a6",
							bold: "#047857",
							grad: "linear-gradient(120deg, #10b981, #14b8a6, #10b981)"
						},
						dark: {
							primary: "#34d399",
							secondary: "#5eead4",
							bold: "#6ee7b7",
							grad: "linear-gradient(120deg, #059669, #14b8a6, #34d399)"
						}
					},
					{
						id: "prune",
						label: "紫梅韵",
						light: {
							primary: "#8b5cf6",
							secondary: "#ec4899",
							bold: "#6d28d9",
							grad: "linear-gradient(120deg, #8b5cf6, #ec4899, #8b5cf6)"
						},
						dark: {
							primary: "#c084fc",
							secondary: "#f472b6",
							bold: "#d8b4fe",
							grad: "linear-gradient(120deg, #7c3aed, #ec4899, #c084fc)"
						}
					},
					{
						id: "amber",
						label: "暖橘秋",
						light: {
							primary: "#f59e0b",
							secondary: "#fb7185",
							bold: "#c25e00",
							grad: "linear-gradient(120deg, #f59e0b, #fb7185, #f59e0b)"
						},
						dark: {
							primary: "#fbbf24",
							secondary: "#fb923c",
							bold: "#fcd34d",
							grad: "linear-gradient(120deg, #d97706, #fb7185, #fbbf24)"
						}
					},
					{
						id: "terracotta",
						label: "陶土橙",
						light: {
							primary: "#c15f3c",
							secondary: "#d97757",
							bold: "#9f4729",
							grad: "linear-gradient(120deg, #c15f3c, #d97757, #c15f3c)"
						},
						dark: {
							primary: "#e08a6b",
							secondary: "#d97757",
							bold: "#f0ab91",
							grad: "linear-gradient(120deg, #c15f3c, #d97757, #e08a6b)"
						}
					},
					{
						id: "mono",
						label: "极简墨灰",
						light: {
							primary: "#18181b",
							secondary: "#52525b",
							bold: "#09090b",
							grad: "linear-gradient(120deg, #18181b, #52525b, #18181b)"
						},
						dark: {
							primary: "#e4e4e7",
							secondary: "#a1a1aa",
							bold: "#fafafa",
							grad: "linear-gradient(120deg, #d4d4d8, #71717a, #e4e4e7)"
						}
					}
				];
				const CALLOUT_META = {
					note: {
						label: "Note",
						icon: "📝",
						wm: "📝"
					},
					abstract: {
						label: "Abstract",
						icon: "📋",
						wm: "📋"
					},
					info: {
						label: "Info",
						icon: "ℹ️",
						wm: "ℹ️"
					},
					todo: {
						label: "Todo",
						icon: "☑️",
						wm: "✅"
					},
					tip: {
						label: "Tip",
						icon: "💡",
						wm: "💡"
					},
					important: {
						label: "Important",
						icon: "📌",
						wm: "📌"
					},
					success: {
						label: "Success",
						icon: "✅",
						wm: "🎉"
					},
					question: {
						label: "Question",
						icon: "❓",
						wm: "❓"
					},
					warning: {
						label: "Warning",
						icon: "⚠️",
						wm: "⚠️"
					},
					caution: {
						label: "Caution",
						icon: "🔥",
						wm: "🔥"
					},
					failure: {
						label: "Failure",
						icon: "❌",
						wm: "❌"
					},
					danger: {
						label: "Danger",
						icon: "⚡",
						wm: "⚡"
					},
					bug: {
						label: "Bug",
						icon: "🐛",
						wm: "🐛"
					},
					example: {
						label: "Example",
						icon: "🧩",
						wm: "🧩"
					},
					quote: {
						label: "Quote",
						icon: "💬",
						wm: "💬"
					}
				};
				const CALLOUT_ALIAS = {
					summary: "abstract",
					tldr: "abstract",
					hint: "tip",
					check: "success",
					done: "success",
					help: "question",
					faq: "question",
					attention: "warning",
					fail: "failure",
					missing: "failure",
					error: "danger",
					cite: "quote"
				};
				const resolveCalloutType = (raw) => {
					const k = String(raw || "").toLowerCase();
					if (CALLOUT_META[k]) return k;
					return CALLOUT_ALIAS[k] || "note";
				};
				const BG_PRESETS = [
					{
						id: "aurora-mist",
						label: "极光晨雾",
						tone: "light",
						baseRgb: [
							232,
							238,
							255
						],
						accent: "#6366f1",
						css: "radial-gradient(115% 88% at 10% 10%, #a5c9ff 0%, transparent 56%), radial-gradient(100% 82% at 90% 14%, #f9c6e8 0%, transparent 54%), radial-gradient(95% 88% at 52% 100%, #9ee7ff 0%, transparent 58%), linear-gradient(135deg, #e7eeff 0%, #f0e8ff 52%, #dff2ff 100%)"
					},
					{
						id: "warm-paper",
						label: "暖纸护眼",
						tone: "light",
						baseRgb: [
							241,
							226,
							200
						],
						accent: "#d97706",
						css: "radial-gradient(110% 82% at 14% 14%, rgba(247,204,132,.62) 0%, transparent 60%), radial-gradient(92% 88% at 88% 86%, rgba(238,184,116,.44) 0%, transparent 58%), linear-gradient(155deg, #f6ead4 0%, #efe0c4 54%, #e7d4b3 100%)"
					},
					{
						id: "celadon-breeze",
						label: "青瓷薄雾",
						tone: "light",
						baseRgb: [
							219,
							241,
							236
						],
						accent: "#0d9488",
						css: "radial-gradient(102% 82% at 12% 14%, #95eccd 0%, transparent 56%), radial-gradient(98% 82% at 88% 82%, #9be9e2 0%, transparent 56%), radial-gradient(85% 75% at 72% 16%, #b8dcff 0%, transparent 52%), linear-gradient(145deg, #d7f3e8 0%, #ddf1ee 50%, #dbe9fa 100%)"
					},
					{
						id: "sunset-silk",
						label: "晚霞微光",
						tone: "light",
						baseRgb: [
							252,
							224,
							232
						],
						accent: "#ec4899",
						css: "radial-gradient(98% 85% at 14% 16%, #ffc196 0%, transparent 56%), radial-gradient(96% 85% at 86% 18%, #d7b8ff 0%, transparent 56%), radial-gradient(102% 82% at 54% 96%, #ffb8c9 0%, transparent 60%), linear-gradient(140deg, #ffe7d1 0%, #ffdfec 50%, #eae0ff 100%)"
					},
					{
						id: "deep-ocean",
						label: "静谧深海",
						tone: "dark",
						baseRgb: [
							15,
							31,
							61
						],
						accent: "#38bdf8",
						css: "radial-gradient(108% 88% at 14% 14%, rgba(56,130,246,.42) 0%, transparent 58%), radial-gradient(96% 82% at 86% 82%, rgba(14,165,233,.34) 0%, transparent 56%), linear-gradient(145deg, #071022 0%, #0f1f3d 52%, #0a162e 100%)"
					},
					{
						id: "midnight-nebula",
						label: "极夜星云",
						tone: "dark",
						baseRgb: [
							23,
							19,
							51
						],
						accent: "#a78bfa",
						css: "radial-gradient(104% 86% at 16% 16%, rgba(139,92,246,.42) 0%, transparent 56%), radial-gradient(96% 84% at 86% 78%, rgba(59,130,246,.32) 0%, transparent 56%), radial-gradient(80% 70% at 62% 20%, rgba(236,72,153,.22) 0%, transparent 54%), linear-gradient(150deg, #0b091b 0%, #171333 52%, #0e1428 100%)"
					},
					{
						id: "forest-ink",
						label: "森林墨绿",
						tone: "dark",
						baseRgb: [
							13,
							37,
							32
						],
						accent: "#34d399",
						css: "radial-gradient(102% 82% at 18% 16%, rgba(16,185,129,.36) 0%, transparent 56%), radial-gradient(92% 85% at 84% 85%, rgba(20,184,166,.28) 0%, transparent 55%), linear-gradient(150deg, #061411 0%, #0d2520 52%, #091818 100%)"
					},
					{
						id: "obsidian-glow",
						label: "曜石流光",
						tone: "dark",
						baseRgb: [
							22,
							25,
							38
						],
						accent: "#818cf8",
						css: "radial-gradient(94% 72% at 50% 0%, rgba(148,163,184,.26) 0%, transparent 60%), radial-gradient(84% 76% at 85% 95%, rgba(99,102,241,.28) 0%, transparent 56%), linear-gradient(160deg, #0b0d14 0%, #161926 55%, #10121c 100%)"
					}
				];
				const MSG_PRESETS = SURFACE_MATERIALS;
				const MSG_AI_SWATCHES = [
					{
						hex: "#ffffff",
						label: "霜雪白"
					},
					{
						hex: "#fbf7ef",
						label: "暖米纸"
					},
					{
						hex: "#f0f6ff",
						label: "冰川蓝"
					},
					{
						hex: "#eefaf5",
						label: "薄荷雾"
					},
					{
						hex: "#f7f1ff",
						label: "星云紫"
					},
					{
						hex: "#141824",
						label: "深空灰"
					},
					{
						hex: "#0f1c2e",
						label: "午夜蓝"
					},
					{
						hex: "#12211d",
						label: "松墨绿"
					}
				];
				const MSG_USER_SWATCHES = [
					{
						hex: "#4d6bfe",
						label: "晴空靛"
					},
					{
						hex: "#0ea5e9",
						label: "海风蓝"
					},
					{
						hex: "#10b981",
						label: "青翠绿"
					},
					{
						hex: "#8b5cf6",
						label: "紫罗兰"
					},
					{
						hex: "#ec4899",
						label: "樱桃粉"
					},
					{
						hex: "#f59e0b",
						label: "暖琥珀"
					},
					{
						hex: "#334155",
						label: "石墨青"
					},
					{
						hex: "#1e293b",
						label: "曜石黑"
					}
				];
				const BG_COLOR_SWATCHES = [
					{
						hex: "#f6f3ec",
						label: "暖纸米"
					},
					{
						hex: "#edf4ec",
						label: "豆沙绿"
					},
					{
						hex: "#eef3fa",
						label: "云雾蓝"
					},
					{
						hex: "#f4f0fa",
						label: "淡紫纱"
					},
					{
						hex: "#0f172a",
						label: "深夜蓝"
					},
					{
						hex: "#14161a",
						label: "静谧炭"
					},
					{
						hex: "#101f1b",
						label: "墨林绿"
					},
					{
						hex: "#1a1523",
						label: "暮色紫"
					}
				];
				const FONT_PRESETS = [
					{
						id: "default",
						label: "网站默认（不覆盖）",
						family: "",
						url: ""
					},
					{
						id: "lxgw-wenkai",
						label: "霞鹜文楷（清雅阅读）",
						family: "\"LXGW WenKai\", \"LXGW WenKai GB\", \"LXGW WenKai Screen\", \"Kaiti SC\", serif",
						url: "https://cdn.jsdelivr.net/npm/lxgw-wenkai-screen-webfont@1.7.0/style.css"
					},
					{
						id: "noto-sans",
						label: "思源黑体（现代清晰）",
						family: "\"Source Han Sans SC\", \"Noto Sans SC\", \"PingFang SC\", \"Microsoft YaHei\", sans-serif",
						url: "https://fonts.googleapis.com/css2?family=Noto+Sans+SC:wght@400;500;600;700&display=swap"
					},
					{
						id: "noto-serif",
						label: "思源宋体（书卷长文）",
						family: "\"Source Han Serif SC\", \"Noto Serif SC\", \"Songti SC\", serif",
						url: "https://fonts.googleapis.com/css2?family=Noto+Serif+SC:wght@400;500;600;700&display=swap"
					},
					{
						id: "pingfang",
						label: "苹方 / 系统无衬线",
						family: "\"PingFang SC\", -apple-system, BlinkMacSystemFont, \"Segoe UI\", sans-serif",
						url: ""
					},
					{
						id: "harmony",
						label: "HarmonyOS Sans（本地）",
						family: "\"HarmonyOS Sans SC\", \"HarmonyOS Sans\", \"PingFang SC\", sans-serif",
						url: ""
					},
					{
						id: "misans",
						label: "MiSans（本地）",
						family: "\"MiSans\", \"PingFang SC\", sans-serif",
						url: ""
					},
					{
						id: "sarasa",
						label: "更纱黑体（本地）",
						family: "\"Sarasa Gothic SC\", \"Sarasa UI SC\", \"PingFang SC\", sans-serif",
						url: ""
					},
					{
						id: "yahei",
						label: "微软雅黑（本地）",
						family: "\"Microsoft YaHei UI\", \"Microsoft YaHei\", sans-serif",
						url: ""
					},
					{
						id: "custom",
						label: "自定义字体名…",
						family: "",
						url: ""
					}
				];
				const MONO_PRESETS = [
					{
						id: "default",
						label: "网站默认（不覆盖）",
						family: "",
						url: ""
					},
					{
						id: "jetbrains",
						label: "JetBrains Mono",
						family: "\"JetBrains Mono\", \"PingFang SC\", monospace",
						url: "https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@400;500;600&display=swap"
					},
					{
						id: "fira",
						label: "Fira Code",
						family: "\"Fira Code\", \"PingFang SC\", monospace",
						url: "https://fonts.googleapis.com/css2?family=Fira+Code:wght@400;500;600&display=swap"
					},
					{
						id: "maple",
						label: "Maple Mono（本地）",
						family: "\"Maple Mono NF CN\", \"Maple Mono CN\", \"Maple Mono\", monospace",
						url: ""
					},
					{
						id: "cascadia",
						label: "Cascadia Code（本地）",
						family: "\"Cascadia Code\", \"Cascadia Mono\", Consolas, monospace",
						url: ""
					},
					{
						id: "sfmono",
						label: "SF Mono / Menlo（本地）",
						family: "\"SF Mono\", Menlo, Monaco, Consolas, monospace",
						url: ""
					},
					{
						id: "custom",
						label: "自定义代码字体…",
						family: "",
						url: ""
					}
				];
				const GENERIC_FAMILIES = new Set([
					"serif",
					"sans-serif",
					"monospace",
					"cursive",
					"fantasy",
					"system-ui",
					"ui-serif",
					"ui-sans-serif",
					"ui-monospace",
					"ui-rounded",
					"-apple-system",
					"blinkmacsystemfont",
					"emoji",
					"math",
					"fangsong"
				]);
				const cfg = hooks.config ?? loadConfig();
				const saveCfg = () => saveConfig(cfg);
				const $ = (s, r = document) => {
					const hit = r.querySelector(s);
					if (hit) return hit;
					if (r && r.id === "mcb-root") {
						const emb = document.getElementById("mcb-native-embed");
						if (emb && !r.contains(emb)) return emb.querySelector(s);
					}
					return null;
				};
				const $$ = (s, r = document) => {
					const res = [...r.querySelectorAll(s)];
					if (r && r.id === "mcb-root") {
						const emb = document.getElementById("mcb-native-embed");
						if (emb && !r.contains(emb)) res.push(...emb.querySelectorAll(s));
					}
					return res;
				};
				const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
				const debounce = (fn, ms) => {
					let t;
					return (...a) => {
						clearTimeout(t);
						t = setTimeout(() => fn(...a), ms);
					};
				};
				const cleanText = (el) => (el?.innerText || el?.textContent || "").replace(/\s+/g, " ").trim();
				const isVisible = (el) => {
					if (!el || !(el instanceof Element)) return false;
					const r = el.getBoundingClientRect();
					if (r.width < 2 || r.height < 2) return false;
					const cs = getComputedStyle(el);
					return cs.display !== "none" && cs.visibility !== "hidden" && Number(cs.opacity) !== 0;
				};
				const px = (v) => {
					const n = parseFloat(v);
					return Number.isFinite(n) ? n : NaN;
				};
				function formatFontFamily(raw, fallback) {
					const parts = String(raw || "").split(/[,，\n]+/).map((s) => s.trim()).filter(Boolean);
					if (!parts.length) return "";
					let hasGeneric = false;
					const list = parts.map((name) => {
						const clean = name.replace(/^['"]|['"]$/g, "").trim();
						if (!clean) return "";
						if (GENERIC_FAMILIES.has(clean.toLowerCase())) {
							hasGeneric = true;
							return clean;
						}
						const esc = clean.replace(/\\/g, "\\\\").replace(/"/g, "\\\"");
						return /[\s\u0080-\uffff]/.test(clean) || /[^a-zA-Z0-9_-]/.test(clean) ? `"${esc}"` : esc;
					}).filter(Boolean);
					if (!list.length) return "";
					if (!hasGeneric && fallback) list.push(fallback);
					return list.join(", ");
				}
				const resolveBodyFont = () => cfg.fontPreset === "custom" ? formatFontFamily(cfg.customFont, "sans-serif") : FONT_PRESETS.find((p) => p.id === cfg.fontPreset)?.family || "";
				const resolveMonoFont = () => cfg.monoPreset === "custom" ? formatFontFamily(cfg.customMono, "monospace") : MONO_PRESETS.find((p) => p.id === cfg.monoPreset)?.family || "";
				const BG_DB_NAME = "muse-chat-beautify-db";
				const BG_DB_STORE = "assets";
				const BG_DB_KEY = "local-bg";
				let localBgObjectUrl = "";
				let localBgBlob = null;
				let bgLoadError = "";
				function openBgDB() {
					return new Promise((resolve, reject) => {
						if (typeof indexedDB === "undefined") return reject(new Error("IndexedDB unavailable"));
						const req = indexedDB.open(BG_DB_NAME, 1);
						req.onupgradeneeded = () => {
							if (!req.result.objectStoreNames.contains(BG_DB_STORE)) req.result.createObjectStore(BG_DB_STORE);
						};
						req.onsuccess = () => resolve(req.result);
						req.onerror = () => reject(req.error);
					});
				}
				async function saveLocalBgRecord(record) {
					const db = await openBgDB();
					return new Promise((resolve, reject) => {
						const tx = db.transaction(BG_DB_STORE, "readwrite");
						tx.objectStore(BG_DB_STORE).put(record, BG_DB_KEY);
						tx.oncomplete = () => {
							db.close();
							resolve();
						};
						tx.onerror = () => {
							db.close();
							reject(tx.error);
						};
					});
				}
				async function loadLocalBgRecord() {
					const db = await openBgDB();
					return new Promise((resolve, reject) => {
						const req = db.transaction(BG_DB_STORE, "readonly").objectStore(BG_DB_STORE).get(BG_DB_KEY);
						req.onsuccess = () => {
							db.close();
							resolve(req.result || null);
						};
						req.onerror = () => {
							db.close();
							reject(req.error);
						};
					});
				}
				async function deleteLocalBgRecord() {
					try {
						const db = await openBgDB();
						await new Promise((resolve, reject) => {
							const tx = db.transaction(BG_DB_STORE, "readwrite");
							tx.objectStore(BG_DB_STORE).delete(BG_DB_KEY);
							tx.oncomplete = () => {
								db.close();
								resolve();
							};
							tx.onerror = () => {
								db.close();
								reject(tx.error);
							};
						});
					} catch {}
				}
				const formatBytes = (n) => n >= 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`;
				const readBlobAsDataUrl = (blob) => new Promise((resolve, reject) => {
					const r = new FileReader();
					r.onload = () => resolve(String(r.result || ""));
					r.onerror = () => reject(r.error);
					r.readAsDataURL(blob);
				});
				async function prepareImageBlob(file) {
					if (!file || /gif|svg/i.test(file.type) || file.size <= 1887436.8) return file;
					try {
						const bmp = await createImageBitmap(file);
						const scale = Math.min(1, 2560 / Math.max(bmp.width, bmp.height));
						if (scale === 1 && file.size <= 3670016) {
							bmp.close();
							return file;
						}
						const canvas = document.createElement("canvas");
						canvas.width = Math.max(1, Math.round(bmp.width * scale));
						canvas.height = Math.max(1, Math.round(bmp.height * scale));
						canvas.getContext("2d").drawImage(bmp, 0, 0, canvas.width, canvas.height);
						bmp.close();
						const out = await new Promise((res) => canvas.toBlob(res, "image/webp", .88)) || await new Promise((res) => canvas.toBlob(res, "image/jpeg", .88));
						return out && out.size < file.size ? out : file;
					} catch {
						return file;
					}
				}
				function setLocalBgBlob(blob) {
					if (localBgObjectUrl && localBgObjectUrl.startsWith("blob:")) try {
						URL.revokeObjectURL(localBgObjectUrl);
					} catch {}
					localBgBlob = blob || null;
					localBgObjectUrl = blob ? URL.createObjectURL(blob) : "";
				}
				const normalizeHex = (raw, fallback = "#f6f3ec") => {
					const s = String(raw || "").trim();
					if (/^#[0-9a-f]{6}$/i.test(s)) return s.toLowerCase();
					if (/^#[0-9a-f]{3}$/i.test(s)) return ("#" + s[1] + s[1] + s[2] + s[2] + s[3] + s[3]).toLowerCase();
					return fallback;
				};
				const hexToRgb = (hex, fallback = "#ffffff") => {
					const h = normalizeHex(hex, fallback);
					return [
						parseInt(h.slice(1, 3), 16),
						parseInt(h.slice(3, 5), 16),
						parseInt(h.slice(5, 7), 16)
					];
				};
				const rgbaStr = ([r, g, b], alpha) => `rgba(${Math.round(clamp(r, 0, 255))}, ${Math.round(clamp(g, 0, 255))}, ${Math.round(clamp(b, 0, 255))}, ${clamp(alpha, 0, 1).toFixed(2)})`;
				const mixRgb = (a, b, t) => [
					a[0] + (b[0] - a[0]) * t,
					a[1] + (b[1] - a[1]) * t,
					a[2] + (b[2] - a[2]) * t
				];
				const rgbLuminance = ([r, g, b]) => (.2126 * r + .7152 * g + .0722 * b) / 255;
				const FONT_EXCLUDE = [
					"pre",
					"pre *",
					"code",
					"code *",
					"kbd",
					"samp",
					".katex",
					".katex *",
					".MathJax",
					".MathJax *",
					"mjx-container",
					"mjx-container *",
					"svg",
					"svg *",
					".material-icons",
					".material-symbols-outlined",
					"#mcb-root",
					"#mcb-root *",
					".mcb-code-bar",
					".mcb-code-bar *"
				].join(", ");
				const style = document.createElement("style");
				style.id = "mcb-style";
				style.textContent = `
    :root {
      --mcb-width: ${cfg.width}px; --mcb-accent: #4d6bfe;
      --mcb-surf-subtle: rgba(15,23,42,.035); --mcb-surf-code: rgba(15,23,42,.055);
      --mcb-line-soft: rgba(15,23,42,.10);
      --mcb-scroll-thumb: rgba(15,23,42,.18); --mcb-scroll-thumb-hover: rgba(15,23,42,.32);
      --mcb-glass-msg: rgba(255,255,255,.64); --mcb-glass-card: rgba(255,255,255,.78);
      --mcb-glass-side: rgba(255,255,255,.64); --mcb-glass-header: rgba(255,255,255,.52);
      --mcb-glass-border: rgba(15,23,42,.09);
    }
    html.mcb-dark {
      --mcb-accent: #8aa2ff;
      --mcb-surf-subtle: rgba(255,255,255,.045); --mcb-surf-code: rgba(255,255,255,.09);
      --mcb-line-soft: rgba(255,255,255,.12);
      --mcb-scroll-thumb: rgba(255,255,255,.20); --mcb-scroll-thumb-hover: rgba(255,255,255,.36);
      --mcb-glass-msg: rgba(18,22,32,.60); --mcb-glass-card: rgba(22,26,36,.76);
      --mcb-glass-side: rgba(16,19,26,.64); --mcb-glass-header: rgba(16,19,26,.52);
      --mcb-glass-border: rgba(255,255,255,.11);
    }

    /* 自定义背景层与容器透明/毛玻璃适配 */
    #mcb-bg-layer {
      position: fixed; top: 0; bottom: 0; left: 0; width: 100vw; height: 100vh; height: 100dvh;
      z-index: -1; pointer-events: none; overflow: hidden; display: none;
    }
    html.mcb-bg-on #mcb-bg-layer { display: block !important; }
    html.mcb-bg-on.mcb-bg-scope-chat #mcb-bg-layer {
      left: var(--mcb-bg-left, 0px); width: var(--mcb-bg-width, 100vw);
    }
    #mcb-bg-media {
      position: absolute; inset: 0; width: 100%; height: 100%;
      background-position: center; background-repeat: no-repeat; background-size: cover;
      transform: translateZ(0); transition: filter .2s ease;
    }
    #mcb-bg-media.mcb-bg-blurred { inset: -24px; width: auto; height: auto; }
    #mcb-bg-img {
      width: 100%; height: 100%; display: none; object-fit: cover; object-position: center;
      user-select: none; -webkit-user-drag: none;
    }
    #mcb-bg-scrim {
      position: absolute; inset: 0; transition: background-color .2s ease;
    }
    html.mcb-bg-on {
      background-color: transparent !important; background-image: none !important;
    }
    html.mcb-bg-on body {
      isolation: isolate !important; background-color: transparent !important; background-image: none !important;
    }
    html.mcb-bg-on [data-mcb-bg-clear="1"] {
      background-color: transparent !important; background-image: none !important;
    }
    html.mcb-bg-on [data-mcb-bg-clear-pseudo="1"]::before,
    html.mcb-bg-on [data-mcb-bg-clear-pseudo="1"]::after {
      background-color: transparent !important; background-image: none !important;
    }
    html.mcb-bg-on [data-mcb-bg-header="1"] {
      background-color: transparent !important; background-image: none !important;
    }
    html.mcb-bg-on.mcb-bg-glass [data-mcb-bg-header="1"],
    html.mcb-msg-sync-composer [data-mcb-bg-header="1"] {
      background-color: var(--mcb-header-bg, var(--mcb-glass-header)) !important;
      backdrop-filter: var(--mcb-msg-backdrop, blur(14px) saturate(1.3)) !important;
      -webkit-backdrop-filter: var(--mcb-msg-backdrop, blur(14px) saturate(1.3)) !important;
    }
    html.mcb-bg-on.mcb-header-fg [data-mcb-bg-header="1"],
    html.mcb-msg-sync-composer.mcb-header-fg [data-mcb-bg-header="1"] {
      color: var(--mcb-header-fg) !important;
    }
    /* 输入胶囊外围的停靠壳层/装饰渐变蒙版：整体透明，避免矩形底与边框残留 */
    html.mcb-bg-on [data-mcb-composer-dock="1"] {
      background-color: transparent !important; background-image: none !important;
      border-color: transparent !important; box-shadow: none !important;
      backdrop-filter: none !important; -webkit-backdrop-filter: none !important;
    }
    html.mcb-bg-on [data-mcb-composer-dock="1"]::before,
    html.mcb-bg-on [data-mcb-composer-dock="1"]::after {
      background-color: transparent !important; background-image: none !important; box-shadow: none !important;
    }
    /* 「回到底部/查看更多」悬浮胶囊：沿用输入框毛玻璃材质 */
    html.mcb-bg-on.mcb-bg-glass [data-mcb-scroll-bottom="1"],
    html.mcb-msg-sync-composer [data-mcb-scroll-bottom="1"] {
      background: var(--mcb-composer-bg, var(--mcb-glass-card)) !important;
      backdrop-filter: var(--mcb-msg-backdrop, blur(14px) saturate(1.3)) !important;
      -webkit-backdrop-filter: var(--mcb-msg-backdrop, blur(14px) saturate(1.3)) !important;
      border: 1px solid var(--mcb-composer-border, var(--mcb-glass-border)) !important;
      box-shadow: var(--mcb-composer-shadow, 0 8px 28px rgba(15,23,42,.10)) !important;
      color: var(--mcb-comp-fg, inherit) !important;
    }
    html.mcb-bg-on.mcb-bg-glass [data-mcb-scroll-bottom="1"]:hover,
    html.mcb-msg-sync-composer [data-mcb-scroll-bottom="1"]:hover {
      background: color-mix(in srgb, var(--mcb-accent) 16%, var(--mcb-composer-bg, var(--mcb-glass-card))) !important;
      border-color: color-mix(in srgb, var(--mcb-accent) 42%, var(--mcb-composer-border, var(--mcb-glass-border))) !important;
      color: var(--mcb-accent) !important;
    }
    html.mcb-bg-on.mcb-bg-scope-global [data-mcb-bg-side="1"] {
      background-color: var(--mcb-side-bg, var(--mcb-glass-side)) !important; background-image: none !important;
      border-color: var(--mcb-side-border, var(--mcb-glass-border)) !important;
      backdrop-filter: var(--mcb-msg-backdrop, blur(16px) saturate(1.35)) !important;
      -webkit-backdrop-filter: var(--mcb-msg-backdrop, blur(16px) saturate(1.35)) !important;
    }
    html.mcb-bg-on.mcb-bg-scope-global.mcb-side-fg [data-mcb-bg-side="1"] {
      color: var(--mcb-side-fg) !important;
    }
    html.mcb-bg-on.mcb-bg-scope-global.mcb-side-fg [data-mcb-bg-side="1"] :is(p, span, div, a, li, h1, h2, h3, h4, label, small, strong, svg):not(#mcb-root, #mcb-root *, [role="dialog"], [role="dialog"] *) {
      color: inherit;
    }
    html.mcb-bg-on.mcb-bg-glass [data-mcb-bg-card="1"],
    html.mcb-msg-sync-composer [data-mcb-bg-card="1"] {
      background: var(--mcb-composer-bg, var(--mcb-glass-card)) !important;
      backdrop-filter: var(--mcb-msg-backdrop, blur(18px) saturate(1.4)) !important;
      -webkit-backdrop-filter: var(--mcb-msg-backdrop, blur(18px) saturate(1.4)) !important;
      border: 1px solid var(--mcb-composer-border, var(--mcb-glass-border)) !important;
      box-shadow: var(--mcb-composer-shadow, 0 8px 28px rgba(15,23,42,.10)) !important;
    }
    html.mcb-bg-on.mcb-comp-fg [data-mcb-bg-card="1"],
    html.mcb-msg-sync-composer.mcb-comp-fg [data-mcb-bg-card="1"] {
      color: var(--mcb-comp-fg) !important;
    }
    html.mcb-bg-on.mcb-comp-fg [data-mcb-bg-card="1"] :is(textarea, input, [contenteditable="true"]),
    html.mcb-msg-sync-composer.mcb-comp-fg [data-mcb-bg-card="1"] :is(textarea, input, [contenteditable="true"]) {
      color: var(--mcb-comp-fg) !important;
      caret-color: var(--mcb-comp-fg) !important;
    }
    html.mcb-bg-on.mcb-comp-fg [data-mcb-bg-card="1"] :is(textarea, input)::placeholder,
    html.mcb-msg-sync-composer.mcb-comp-fg [data-mcb-bg-card="1"] :is(textarea, input)::placeholder {
      color: var(--mcb-comp-fg) !important;
      opacity: 0.58;
    }

    /* 自定义消息框与毛玻璃材质（AI 回复框 / 用户提问气泡） */
    html.mcb-msg-ai-on [data-mcb-msg-surface="assistant"] {
      background: var(--mcb-ai-bg) !important;
      backdrop-filter: var(--mcb-ai-backdrop) !important;
      -webkit-backdrop-filter: var(--mcb-ai-backdrop) !important;
      border: 1px solid var(--mcb-ai-border) !important;
      border-radius: var(--mcb-msg-radius, 16px) !important;
      box-shadow: var(--mcb-ai-shadow) !important;
      transition: background .2s ease, border-color .2s ease, box-shadow .2s ease;
    }
    html.mcb-msg-ai-on [data-mcb-msg-surface="assistant"][data-mcb-msg-pad="1"] {
      padding: var(--mcb-ai-pad, 14px 18px) !important;
    }
    html.mcb-msg-ai-on [data-mcb-msg-surface="assistant"] [data-mcb-msg-inner-clear="1"] {
      background-color: transparent !important; background-image: none !important;
    }
    html.mcb-msg-ai-fg [data-mcb-msg-surface="assistant"] {
      color: var(--mcb-ai-fg) !important;
    }
    html.mcb-msg-ai-fg [data-mcb-msg-surface="assistant"] :is(p, li, td, th, dd, dt, h1, h2, h3, h4, h5, h6, span, div):not(pre, code, pre *, code *, mark, .mcb-phycat-mark, strong, em, a, .mcb-callout, .mcb-callout *, button, button *) {
      color: inherit;
    }
    /* AI 生成中的 ••• 加载胶囊：与 AI 消息表面共用材质 */
    html.mcb-msg-ai-on [data-mcb-loading-bubble="1"] {
      background: var(--mcb-ai-bg) !important;
      backdrop-filter: var(--mcb-ai-backdrop) !important;
      -webkit-backdrop-filter: var(--mcb-ai-backdrop) !important;
      border: 1px solid var(--mcb-ai-border) !important;
      border-radius: var(--mcb-msg-radius, 16px) !important;
      box-shadow: var(--mcb-ai-shadow) !important;
      transition: background .2s ease, border-color .2s ease, box-shadow .2s ease;
    }
    html.mcb-msg-ai-fg [data-mcb-loading-bubble="1"],
    html.mcb-msg-ai-fg [data-mcb-loading-bubble="1"] * {
      color: var(--mcb-ai-fg) !important;
    }
    /* AI 无框模式：给三点一层柔和半透胶囊，深浅主题都保持可读 */
    html.mcb-msg-ai-on.mcb-msg-ai-transparent [data-mcb-loading-bubble="1"] {
      background: rgba(255, 255, 255, .58) !important;
      border-color: rgba(15, 23, 42, .08) !important;
      box-shadow: 0 6px 22px rgba(15, 23, 42, .08) !important;
      backdrop-filter: blur(14px) saturate(1.25) !important;
      -webkit-backdrop-filter: blur(14px) saturate(1.25) !important;
      color: var(--mcb-ai-fg, #0f172a) !important;
    }
    html.mcb-dark.mcb-msg-ai-on.mcb-msg-ai-transparent [data-mcb-loading-bubble="1"] {
      background: rgba(34, 36, 44, .60) !important;
      border-color: rgba(255, 255, 255, .12) !important;
      box-shadow: 0 8px 26px rgba(0, 0, 0, .28) !important;
      color: var(--mcb-ai-fg, #f8fafc) !important;
    }
    html.mcb-msg-user-on [data-mcb-msg-surface="user"] {
      background: var(--mcb-user-bg) !important;
      backdrop-filter: var(--mcb-user-backdrop) !important;
      -webkit-backdrop-filter: var(--mcb-user-backdrop) !important;
      border: 1px solid var(--mcb-user-border) !important;
      border-radius: var(--mcb-msg-radius, 16px) !important;
      box-shadow: var(--mcb-user-shadow) !important;
      transition: background .2s ease, border-color .2s ease, box-shadow .2s ease;
    }
    html.mcb-msg-user-on [data-mcb-msg-surface="user"][data-mcb-msg-pad="1"] {
      padding: 10px 15px !important;
    }
    html.mcb-msg-user-fg [data-mcb-msg-surface="user"],
    html.mcb-msg-user-fg [data-mcb-msg-surface="user"] :not(button, button *, svg, svg *) {
      color: var(--mcb-user-fg) !important;
    }

    /* 宽屏 */
    [data-hatch-chat-column], [data-mcb-wide="max"] {
      max-width: min(var(--mcb-width), var(--mcb-available, calc(100vw - 56px))) !important;
    }
    [data-mcb-wide="width"] {
      width: min(var(--mcb-width), var(--mcb-available, calc(100vw - 56px))) !important;
      max-width: min(var(--mcb-width), var(--mcb-available, calc(100vw - 56px))) !important;
      margin-left: auto !important; margin-right: auto !important;
    }
    @media (max-width: 900px) {
      [data-mcb-wide] { max-width: 100% !important; width: auto !important; }
      #hatch-chat-scroll [data-mcb-wide="max"] { max-width: min(100%, var(--mcb-available, 100%)) !important; }
    }

    /* 自定义字体：正文（排除代码 / 数学公式 / 图标 / SVG） */
    html.mcb-font-body-on.mcb-font-scope-chat #hatch-chat-scroll [data-message-item],
    html.mcb-font-body-on.mcb-font-scope-chat #hatch-chat-scroll [data-message-item] :not(${FONT_EXCLUDE}),
    html.mcb-font-body-on.mcb-font-scope-chat [data-hatch-chat-column] textarea,
    html.mcb-font-body-on.mcb-font-scope-chat [data-hatch-chat-column] [contenteditable="true"] {
      font-family: var(--mcb-font-body) !important;
    }
    html.mcb-font-body-on.mcb-font-scope-global body,
    html.mcb-font-body-on.mcb-font-scope-global body :not(${FONT_EXCLUDE}) {
      font-family: var(--mcb-font-body) !important;
    }
    /* 自定义字体：代码 / 等宽 */
    html.mcb-font-mono-on pre, html.mcb-font-mono-on pre *,
    html.mcb-font-mono-on code, html.mcb-font-mono-on code *,
    html.mcb-font-mono-on kbd, html.mcb-font-mono-on samp {
      font-family: var(--mcb-font-mono) !important;
    }
    /* 字号 / 行高 / 字间距（保留标题层级与按钮尺寸） */
    html.mcb-font-size-on #hatch-chat-scroll [data-message-item],
    html.mcb-font-size-on #hatch-chat-scroll [data-message-item] :is(p, li, blockquote, td, th, dd, dt, .whitespace-pre-wrap),
    html.mcb-font-size-on [data-hatch-chat-column] textarea,
    html.mcb-font-size-on [data-hatch-chat-column] [contenteditable="true"] {
      font-size: var(--mcb-font-size) !important;
    }
    html.mcb-font-size-on #hatch-chat-scroll [data-message-item] :is(pre, code) {
      font-size: calc(var(--mcb-font-size) * 0.9) !important;
    }
    html.mcb-line-height-on #hatch-chat-scroll [data-message-item] :is(p, li, blockquote, dd, dt, .whitespace-pre-wrap),
    html.mcb-line-height-on #hatch-chat-scroll [data-message-role="user"],
    html.mcb-line-height-on [data-hatch-chat-column] textarea {
      line-height: var(--mcb-line-height) !important;
    }
    html.mcb-letter-spacing-on #hatch-chat-scroll [data-message-item] :is(p, li, blockquote, h1, h2, h3, h4, td, th, .whitespace-pre-wrap),
    html.mcb-letter-spacing-on #hatch-chat-scroll [data-message-role="user"],
    html.mcb-letter-spacing-on [data-hatch-chat-column] textarea {
      letter-spacing: var(--mcb-letter-spacing) !important;
    }

    /* 阅读排版与视觉增强 */
    html.mcb-polish #hatch-chat-scroll {
      -webkit-font-smoothing: antialiased; -moz-osx-font-smoothing: grayscale;
      text-rendering: optimizeLegibility; font-feature-settings: "kern" 1, "liga" 1;
      scrollbar-width: thin; scrollbar-color: var(--mcb-scroll-thumb) transparent;
    }
    html.mcb-polish #hatch-chat-scroll::-webkit-scrollbar { width: 7px; height: 7px; }
    html.mcb-polish #hatch-chat-scroll::-webkit-scrollbar-track { background: transparent; }
    html.mcb-polish #hatch-chat-scroll::-webkit-scrollbar-thumb { background: var(--mcb-scroll-thumb); border-radius: 999px; }
    html.mcb-polish #hatch-chat-scroll::-webkit-scrollbar-thumb:hover { background: var(--mcb-scroll-thumb-hover); }
    html.mcb-polish #hatch-chat-scroll [data-message-item] blockquote {
      border-left: 3px solid var(--mcb-accent); background: var(--mcb-surf-subtle);
      padding: 8px 14px; border-radius: 0 10px 10px 0; margin-block: 10px;
    }
    html.mcb-polish #hatch-chat-scroll [data-message-item] :not(pre) > code {
      background: var(--mcb-surf-code); border: 1px solid var(--mcb-line-soft);
      border-radius: 6px; padding: 1px 5px;
    }
    html.mcb-polish #hatch-chat-scroll [data-message-item] pre:not([data-mcb-code]) {
      border-radius: 12px; border: 1px solid var(--mcb-line-soft); line-height: 1.6;
    }
    html.mcb-polish #hatch-chat-scroll [data-message-item] table {
      border-collapse: collapse; border-radius: 10px; overflow: hidden; margin-block: 10px;
    }
    html.mcb-polish #hatch-chat-scroll [data-message-item] th,
    html.mcb-polish #hatch-chat-scroll [data-message-item] td {
      border: 1px solid var(--mcb-line-soft); padding: 7px 11px;
    }
    html.mcb-polish #hatch-chat-scroll [data-message-item] thead th { background: var(--mcb-surf-subtle); font-weight: 600; }
    html.mcb-polish #hatch-chat-scroll [data-message-item] hr { border-color: var(--mcb-line-soft); margin-block: 16px; }

    /* ---------------- Phycat Markdown 风格渲染 ---------------- */
    :root {
      --phycat-primary: #2bb3ba;
      --phycat-secondary: #2acd9e;
      --phycat-bold: #0f8a92;
      --phycat-grad: linear-gradient(120deg, #3db8bf, #2acd9e, #3db8bf);
      --phycat-hl: var(--phycat-primary);
    }

    /* 强调色加粗（含悬停下划线发光，对齐 obsidian-theme-phycat） */
    html.mcb-phycat.mcb-phycat-mark-on #hatch-chat-scroll [data-message-item] strong {
      color: var(--phycat-bold) !important;
      font-weight: 700;
      border-bottom: 2px solid transparent;
      -webkit-box-decoration-break: clone; box-decoration-break: clone;
      transition: color .25s ease, border-color .25s ease, text-shadow .25s ease;
    }
    html.mcb-phycat.mcb-phycat-mark-on #hatch-chat-scroll [data-message-item] strong:hover {
      color: var(--phycat-primary) !important;
      border-bottom-color: color-mix(in srgb, var(--phycat-primary) 42%, transparent);
      text-shadow: 0 2px 10px color-mix(in srgb, var(--phycat-primary) 40%, transparent);
    }
    html.mcb-dark.mcb-phycat.mcb-phycat-mark-on #hatch-chat-scroll [data-message-item] strong:hover {
      border-bottom-color: var(--phycat-primary);
      text-shadow: 0 0 10px color-mix(in srgb, var(--phycat-primary) 80%, transparent);
    }

    /* 高亮 ==text== 与 <mark>（Phycat 荧光笔底部渐层涂抹 + 悬停发光） */
    html.mcb-phycat.mcb-phycat-mark-on #hatch-chat-scroll [data-message-item] :is(mark, .mcb-phycat-mark) {
      background-color: transparent !important;
      background-image: linear-gradient(to top, color-mix(in srgb, var(--phycat-hl) 46%, transparent) 44%, transparent 44%);
      color: inherit;
      padding: 0 3px; margin: 0 1px; border-radius: 4px;
      -webkit-box-decoration-break: clone; box-decoration-break: clone;
      transition: background-image .25s ease, color .25s ease, text-shadow .25s ease, box-shadow .25s ease;
    }
    html.mcb-phycat.mcb-phycat-mark-on #hatch-chat-scroll [data-message-item] :is(mark, .mcb-phycat-mark):hover {
      background-image: linear-gradient(to top, color-mix(in srgb, var(--phycat-hl) 75%, transparent), color-mix(in srgb, var(--phycat-hl) 26%, transparent));
      box-shadow: 0 0 12px color-mix(in srgb, var(--phycat-hl) 28%, transparent);
    }
    html.mcb-dark.mcb-phycat.mcb-phycat-mark-on #hatch-chat-scroll [data-message-item] :is(mark, .mcb-phycat-mark) {
      background-image: linear-gradient(to top, color-mix(in srgb, var(--phycat-hl) 48%, transparent), transparent);
      color: color-mix(in srgb, var(--phycat-hl), #ffffff 28%);
    }
    html.mcb-dark.mcb-phycat.mcb-phycat-mark-on #hatch-chat-scroll [data-message-item] :is(mark, .mcb-phycat-mark):hover {
      background-image: linear-gradient(to top, color-mix(in srgb, var(--phycat-hl) 80%, transparent), color-mix(in srgb, var(--phycat-hl) 22%, transparent));
      color: #ffffff;
      text-shadow: 0 0 10px var(--phycat-hl);
      box-shadow: 0 0 14px color-mix(in srgb, var(--phycat-hl) 32%, transparent);
    }
    [data-mcb-mark-delim="1"] { display: none !important; }

    /* 斜体波浪下划线 / 删除线 / 链接 */
    html.mcb-phycat #hatch-chat-scroll [data-message-item] em {
      color: var(--phycat-secondary);
      font-style: italic;
      text-decoration: underline wavy color-mix(in srgb, var(--phycat-secondary) 52%, transparent);
      text-underline-offset: 4px; text-decoration-thickness: 1.3px;
      padding-right: 2px;
      transition: color .25s ease, text-decoration-color .25s ease;
    }
    html.mcb-phycat #hatch-chat-scroll [data-message-item] em:hover {
      color: var(--phycat-primary);
      text-decoration-color: var(--phycat-primary);
    }
    html.mcb-phycat #hatch-chat-scroll [data-message-item] :is(del, s) {
      opacity: .66; text-decoration-color: color-mix(in srgb, var(--phycat-primary) 70%, transparent);
      transition: opacity .2s ease;
    }
    html.mcb-phycat #hatch-chat-scroll [data-message-item] :is(del, s):hover { opacity: 1; }
    html.mcb-phycat #hatch-chat-scroll [data-message-item] a:not([class*="button"]) {
      color: var(--phycat-primary); text-decoration: none; font-weight: 500;
      border-bottom: 1px dashed color-mix(in srgb, var(--phycat-primary) 55%, transparent);
      border-radius: 4px; padding: 0 2px;
      transition: background-color .2s ease, border-color .2s ease, color .2s ease;
    }
    html.mcb-phycat #hatch-chat-scroll [data-message-item] a:not([class*="button"]):hover {
      background-color: color-mix(in srgb, var(--phycat-primary) 14%, transparent);
      border-bottom-style: solid; border-bottom-color: var(--phycat-primary);
    }

    /* Phycat 标题（H1 渐变短横线 / H2 胶囊 / H3-H6 左饰条）与菱形分割线 */
    html.mcb-phycat.mcb-phycat-heading #hatch-chat-scroll [data-message-item] h1 {
      position: relative; display: inline-block; padding-bottom: 8px; margin-top: 1.15em; margin-bottom: .75em;
      font-weight: 750; letter-spacing: -.015em;
    }
    html.mcb-phycat.mcb-phycat-heading #hatch-chat-scroll [data-message-item] h1::after {
      content: ""; position: absolute; left: 0; bottom: 0; width: 44px; height: 3.5px; border-radius: 999px;
      background: var(--phycat-grad); background-size: 200% auto;
      transition: width .32s cubic-bezier(.4, 0, .2, 1);
    }
    html.mcb-phycat.mcb-phycat-heading #hatch-chat-scroll [data-message-item] h1:hover::after { width: 100%; }
    html.mcb-phycat.mcb-phycat-heading #hatch-chat-scroll [data-message-item] h2 {
      display: inline-block; width: fit-content; max-width: 100%;
      padding: 4px 14px; margin-top: 1.1em; margin-bottom: .65em; border-radius: 9px;
      background-image: var(--phycat-grad) !important; background-size: 200% auto; background-position: 0% center;
      color: #ffffff !important; font-weight: 700;
      box-shadow: 0 3px 12px color-mix(in srgb, var(--phycat-primary) 26%, transparent);
      transition: background-position .35s ease, transform .2s ease, box-shadow .25s ease;
    }
    html.mcb-phycat.mcb-phycat-heading #hatch-chat-scroll [data-message-item] h2:hover {
      background-position: 100% center; transform: translateY(-1px);
      box-shadow: 0 6px 18px color-mix(in srgb, var(--phycat-primary) 38%, transparent);
    }
    html.mcb-phycat.mcb-phycat-heading #hatch-chat-scroll [data-message-item] h2 :is(strong, code) {
      color: #ffffff !important; border-color: rgba(255,255,255,.35) !important;
      background-color: rgba(255,255,255,.18) !important;
    }
    html.mcb-phycat.mcb-phycat-heading #hatch-chat-scroll [data-message-item] h3 {
      position: relative; padding-left: 12px; margin-top: 1em; margin-bottom: .5em; font-weight: 700;
    }
    html.mcb-phycat.mcb-phycat-heading #hatch-chat-scroll [data-message-item] h3::before {
      content: ""; position: absolute; left: 0; top: .22em; bottom: .22em; width: 4px; border-radius: 999px;
      background: var(--phycat-grad);
    }
    html.mcb-phycat.mcb-phycat-heading #hatch-chat-scroll [data-message-item] h4 {
      position: relative; padding-left: 12px; font-weight: 680;
      color: color-mix(in srgb, var(--phycat-primary) 85%, currentColor);
    }
    html.mcb-phycat.mcb-phycat-heading #hatch-chat-scroll [data-message-item] h4::before {
      content: ""; position: absolute; left: 1px; top: 50%; width: 6px; height: 6px; border-radius: 2px;
      transform: translateY(-50%) rotate(45deg); background: var(--phycat-primary);
    }
    html.mcb-phycat.mcb-phycat-heading #hatch-chat-scroll [data-message-item] hr {
      border: 0 !important; height: 1px !important; margin-block: 20px !important;
      background: linear-gradient(90deg, transparent, var(--phycat-primary), transparent) !important;
      position: relative; overflow: visible !important; opacity: .65;
      transition: opacity .25s ease;
    }
    html.mcb-phycat.mcb-phycat-heading #hatch-chat-scroll [data-message-item] hr::after {
      content: ""; position: absolute; left: 50%; top: 50%;
      width: 8px; height: 8px; box-sizing: border-box;
      border: 2px solid var(--phycat-primary); background: var(--mcb-panel, #fff);
      transform: translate(-50%, -50%) rotate(45deg);
      transition: transform .35s ease, background-color .25s ease, box-shadow .25s ease;
    }
    html.mcb-phycat.mcb-phycat-heading #hatch-chat-scroll [data-message-item] hr:hover { opacity: 1; }
    html.mcb-phycat.mcb-phycat-heading #hatch-chat-scroll [data-message-item] hr:hover::after {
      background: var(--phycat-primary);
      box-shadow: 0 0 10px var(--phycat-primary);
      transform: translate(-50%, -50%) rotate(225deg) scale(1.25);
    }

    /* Phycat 列表、行内代码、代码块、表格、普通引用 */
    html.mcb-phycat #hatch-chat-scroll [data-message-item] :is(ul, ol) > li::marker {
      color: var(--phycat-primary); font-weight: 600;
    }
    html.mcb-phycat #hatch-chat-scroll [data-message-item] :not(pre) > code {
      color: var(--phycat-bold);
      background: color-mix(in srgb, var(--phycat-primary) 11%, transparent) !important;
      border: 1px solid color-mix(in srgb, var(--phycat-primary) 26%, transparent) !important;
      border-radius: 6px; padding: 1px 6px; font-weight: 500;
      transition: background-color .2s ease, border-color .2s ease, color .2s ease;
    }
    html.mcb-phycat #hatch-chat-scroll [data-message-item] :not(pre) > code:hover {
      background: color-mix(in srgb, var(--phycat-primary) 20%, transparent) !important;
      border-color: var(--phycat-primary) !important;
    }
    html.mcb-phycat #hatch-chat-scroll [data-message-item] pre:not([data-mcb-code]) {
      border-radius: 12px !important;
      border: 1px solid color-mix(in srgb, var(--phycat-primary) 22%, var(--mcb-line-soft)) !important;
      box-shadow: 0 4px 16px rgba(15,23,42,.05);
    }
    html.mcb-phycat #hatch-chat-scroll [data-message-item] table {
      border-collapse: separate !important; border-spacing: 0 !important;
      border: 1px solid color-mix(in srgb, var(--phycat-primary) 26%, transparent) !important;
      border-radius: 11px !important; overflow: hidden; margin-block: 12px;
    }
    html.mcb-phycat #hatch-chat-scroll [data-message-item] th {
      background: color-mix(in srgb, var(--phycat-primary) 11%, transparent) !important;
      color: var(--phycat-bold) !important; font-weight: 700 !important;
      border: 0 !important;
      border-right: 1px solid color-mix(in srgb, var(--phycat-primary) 18%, transparent) !important;
      border-bottom: 1px solid color-mix(in srgb, var(--phycat-primary) 24%, transparent) !important;
      padding: 8px 13px !important;
    }
    html.mcb-phycat #hatch-chat-scroll [data-message-item] td {
      border: 0 !important;
      border-right: 1px solid var(--mcb-line-soft) !important;
      border-bottom: 1px solid var(--mcb-line-soft) !important;
      padding: 8px 13px !important; transition: background-color .18s ease, box-shadow .18s ease;
    }
    html.mcb-phycat #hatch-chat-scroll [data-message-item] :is(th, td):last-child { border-right: 0 !important; }
    html.mcb-phycat #hatch-chat-scroll [data-message-item] tbody tr:last-child td { border-bottom: 0 !important; }
    html.mcb-phycat #hatch-chat-scroll [data-message-item] tbody tr:hover td {
      background: color-mix(in srgb, var(--phycat-primary) 5%, transparent);
    }
    html.mcb-phycat #hatch-chat-scroll [data-message-item] tbody td:hover {
      background: color-mix(in srgb, var(--phycat-primary) 10%, transparent);
      box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--phycat-primary) 55%, transparent);
    }

    /* Phycat 普通引用块（非 Callout） */
    html.mcb-phycat #hatch-chat-scroll [data-message-item] blockquote:not(.mcb-callout) {
      position: relative; margin-block: 14px; padding: 14px 18px 14px 44px !important;
      background: color-mix(in srgb, var(--phycat-primary) 6%, transparent) !important;
      border: 1px solid color-mix(in srgb, var(--phycat-primary) 24%, transparent) !important;
      border-radius: 14px !important;
      transition: transform .25s cubic-bezier(.34,1.56,.64,1), border-color .25s ease, box-shadow .25s ease, background-color .25s ease;
    }
    html.mcb-phycat #hatch-chat-scroll [data-message-item] blockquote:not(.mcb-callout)::before {
      content: "✨"; position: absolute; left: 14px; top: 14px; font-size: 18px; line-height: 1;
      transform: rotate(24deg); transition: transform .25s cubic-bezier(.34,1.56,.64,1), filter .25s ease;
    }
    html.mcb-dark.mcb-phycat #hatch-chat-scroll [data-message-item] blockquote:not(.mcb-callout)::before {
      content: "💡"; filter: grayscale(.6);
    }
    html.mcb-phycat #hatch-chat-scroll [data-message-item] blockquote:not(.mcb-callout):hover {
      border-color: var(--phycat-primary) !important;
      box-shadow: 0 6px 18px color-mix(in srgb, var(--phycat-primary) 16%, transparent);
    }
    html.mcb-phycat #hatch-chat-scroll [data-message-item] blockquote:not(.mcb-callout):hover::before {
      transform: rotate(0deg) scale(1.08); filter: grayscale(0);
    }

    /* ---------------- Phycat Callout 提示框 ---------------- */
    html.mcb-phycat.mcb-phycat-callout #hatch-chat-scroll [data-message-item] blockquote.mcb-callout {
      --co-accent: #6c5ce7; --co-bg: rgba(108, 92, 231, .10); --co-hover: rgba(108, 92, 231, .15);
      --co-border: rgba(108, 92, 231, .28); --co-wm: "📝";
      position: relative !important; overflow: hidden !important;
      margin-block: 14px !important; padding: 0 !important;
      border: 1px solid var(--co-border) !important;
      border-left: 4px solid var(--co-accent) !important;
      border-radius: 12px !important;
      background: var(--co-bg) !important;
      transition: background-color .25s ease, border-color .25s ease, box-shadow .25s ease, transform .22s ease;
    }
    html.mcb-phycat.mcb-phycat-callout #hatch-chat-scroll [data-message-item] blockquote.mcb-callout:hover {
      background: var(--co-hover) !important;
      box-shadow: 0 6px 20px color-mix(in srgb, var(--co-accent) 16%, transparent);
    }
    html.mcb-phycat.mcb-phycat-callout #hatch-chat-scroll [data-message-item] blockquote.mcb-callout::before {
      content: none !important; display: none !important;
    }
    html.mcb-phycat.mcb-phycat-callout.mcb-phycat-wm #hatch-chat-scroll [data-message-item] blockquote.mcb-callout::after {
      content: var(--co-wm); position: absolute; right: -8px; bottom: -14px;
      font-size: 68px; line-height: 1; opacity: .11; transform: rotate(-15deg);
      filter: grayscale(100%); pointer-events: none; z-index: 0;
      transition: transform .35s cubic-bezier(.34,1.56,.64,1), opacity .3s ease, filter .3s ease;
    }
    html.mcb-phycat.mcb-phycat-callout.mcb-phycat-wm #hatch-chat-scroll [data-message-item] blockquote.mcb-callout:hover::after {
      opacity: .18; filter: grayscale(20%); transform: rotate(-6deg) scale(1.06);
    }
    html.mcb-phycat.mcb-phycat-callout blockquote.mcb-callout .mcb-callout-title {
      position: relative; z-index: 1;
      display: flex; align-items: center; gap: 8px; padding: 9px 14px;
      background: rgba(255, 255, 255, .52);
      border-bottom: 1px solid color-mix(in srgb, var(--co-accent) 16%, transparent);
      color: var(--co-accent); font-weight: 700; font-size: .96em; line-height: 1.4;
      cursor: pointer; user-select: none;
    }
    html.mcb-dark.mcb-phycat.mcb-phycat-callout blockquote.mcb-callout .mcb-callout-title {
      background: rgba(255, 255, 255, .06);
    }
    html.mcb-phycat.mcb-phycat-callout blockquote.mcb-callout[data-mcb-collapsed="1"] .mcb-callout-title {
      border-bottom-color: transparent;
    }
    .mcb-callout-icon { font-size: 1.05em; line-height: 1; flex: 0 0 auto; }
    .mcb-callout-title-text { flex: 1; min-width: 0; word-break: break-word; }
    .mcb-callout-fold {
      flex: 0 0 auto; font-size: 11px; opacity: .55; transition: transform .2s ease, opacity .2s ease;
    }
    blockquote.mcb-callout .mcb-callout-title:hover .mcb-callout-fold { opacity: 1; }
    blockquote.mcb-callout[data-mcb-collapsed="1"] .mcb-callout-fold { transform: rotate(-90deg); }
    html.mcb-phycat.mcb-phycat-callout blockquote.mcb-callout > :not(.mcb-callout-title):not([data-mcb-callout-src="1"]) {
      position: relative; z-index: 1; margin: 10px 15px !important;
    }
    html.mcb-phycat.mcb-phycat-callout blockquote.mcb-callout > :not(.mcb-callout-title):not([data-mcb-callout-src="1"]):last-child {
      margin-bottom: 12px !important;
    }
    html.mcb-phycat.mcb-phycat-callout blockquote.mcb-callout[data-mcb-collapsed="1"] > :not(.mcb-callout-title) {
      display: none !important;
    }
    [data-mcb-callout-src="1"] { display: none !important; }

    /* Callout 15 种语义配色（Light & Dark 对齐 Phycat） */
    html.mcb-phycat blockquote.mcb-callout[data-mcb-callout="note"]      { --co-accent:#6c5ce7; --co-bg:rgba(48,107,214,.09);  --co-hover:rgba(108,92,231,.14); --co-border:rgba(108,92,231,.26); --co-wm:"📝"; }
    html.mcb-phycat blockquote.mcb-callout[data-mcb-callout="abstract"]  { --co-accent:#00a8a8; --co-bg:rgba(129,236,236,.18); --co-hover:rgba(129,236,236,.26);--co-border:rgba(0,180,180,.28);  --co-wm:"📋"; }
    html.mcb-phycat blockquote.mcb-callout[data-mcb-callout="info"]      { --co-accent:#0984e3; --co-bg:rgba(48,107,214,.09);  --co-hover:rgba(9,132,227,.15);  --co-border:rgba(9,132,227,.26);  --co-wm:"ℹ️"; }
    html.mcb-phycat blockquote.mcb-callout[data-mcb-callout="todo"]      { --co-accent:#0984e3; --co-bg:rgba(9,132,227,.09);   --co-hover:rgba(9,132,227,.15);  --co-border:rgba(9,132,227,.26);  --co-wm:"✅"; }
    html.mcb-phycat blockquote.mcb-callout[data-mcb-callout="tip"]       { --co-accent:#00b894; --co-bg:rgba(0,184,148,.10);   --co-hover:rgba(0,184,148,.16);  --co-border:rgba(0,184,148,.28);  --co-wm:"💡"; }
    html.mcb-phycat blockquote.mcb-callout[data-mcb-callout="important"] { --co-accent:#e84393; --co-bg:rgba(255,118,117,.11); --co-hover:rgba(255,118,117,.18);--co-border:rgba(232,67,147,.28); --co-wm:"📌"; }
    html.mcb-phycat blockquote.mcb-callout[data-mcb-callout="success"]   { --co-accent:#00a87e; --co-bg:rgba(85,239,196,.14);  --co-hover:rgba(85,239,196,.22); --co-border:rgba(0,184,148,.30);  --co-wm:"🎉"; }
    html.mcb-phycat blockquote.mcb-callout[data-mcb-callout="question"]  { --co-accent:#d9820b; --co-bg:rgba(253,203,110,.15); --co-hover:rgba(253,203,110,.23);--co-border:rgba(243,156,18,.30); --co-wm:"❓"; }
    html.mcb-phycat blockquote.mcb-callout[data-mcb-callout="warning"]   { --co-accent:#e17055; --co-bg:rgba(253,203,110,.16); --co-hover:rgba(253,203,110,.24);--co-border:rgba(225,112,85,.32); --co-wm:"⚠️"; }
    html.mcb-phycat blockquote.mcb-callout[data-mcb-callout="caution"]   { --co-accent:#d63031; --co-bg:rgba(214,48,49,.09);   --co-hover:rgba(214,48,49,.14);  --co-border:rgba(214,48,49,.28);  --co-wm:"🔥"; }
    html.mcb-phycat blockquote.mcb-callout[data-mcb-callout="failure"]   { --co-accent:#c0392b; --co-bg:rgba(214,48,49,.08);   --co-hover:rgba(214,48,49,.13);  --co-border:rgba(192,57,43,.28);  --co-wm:"❌"; }
    html.mcb-phycat blockquote.mcb-callout[data-mcb-callout="danger"]    { --co-accent:#d63031; --co-bg:rgba(214,48,49,.12);   --co-hover:rgba(214,48,49,.18);  --co-border:rgba(214,48,49,.36);  --co-wm:"⚡"; }
    html.mcb-phycat blockquote.mcb-callout[data-mcb-callout="bug"]       { --co-accent:#d63031; --co-bg:rgba(214,48,49,.10);   --co-hover:rgba(214,48,49,.15);  --co-border:rgba(214,48,49,.32);  --co-wm:"🐛"; }
    html.mcb-phycat blockquote.mcb-callout[data-mcb-callout="example"]   { --co-accent:#6c5ce7; --co-bg:rgba(162,155,254,.14); --co-hover:rgba(162,155,254,.22);--co-border:rgba(108,92,231,.30); --co-wm:"🧩"; }
    html.mcb-phycat blockquote.mcb-callout[data-mcb-callout="quote"]     { --co-accent:#636e72; --co-bg:rgba(178,190,195,.15); --co-hover:rgba(178,190,195,.23);--co-border:rgba(99,110,114,.28); --co-wm:"💬"; }

    html.mcb-dark.mcb-phycat blockquote.mcb-callout[data-mcb-callout="note"]      { --co-accent:#bd93f9; --co-bg:rgba(189,147,249,.11); --co-hover:rgba(189,147,249,.17); --co-border:rgba(189,147,249,.32); }
    html.mcb-dark.mcb-phycat blockquote.mcb-callout[data-mcb-callout="abstract"]  { --co-accent:#81ecec; --co-bg:rgba(129,236,236,.10); --co-hover:rgba(129,236,236,.16); --co-border:rgba(129,236,236,.30); }
    html.mcb-dark.mcb-phycat blockquote.mcb-callout[data-mcb-callout="info"]      { --co-accent:#74c0fc; --co-bg:rgba(116,192,252,.11); --co-hover:rgba(116,192,252,.17); --co-border:rgba(116,192,252,.32); }
    html.mcb-dark.mcb-phycat blockquote.mcb-callout[data-mcb-callout="todo"]      { --co-accent:#50fa7b; --co-bg:rgba(80,250,123,.10);  --co-hover:rgba(80,250,123,.16);  --co-border:rgba(80,250,123,.30); }
    html.mcb-dark.mcb-phycat blockquote.mcb-callout[data-mcb-callout="tip"]       { --co-accent:#55efc4; --co-bg:rgba(85,239,196,.10);  --co-hover:rgba(85,239,196,.16);  --co-border:rgba(85,239,196,.30); }
    html.mcb-dark.mcb-phycat blockquote.mcb-callout[data-mcb-callout="important"] { --co-accent:#ff79c6; --co-bg:rgba(255,121,198,.11); --co-hover:rgba(255,121,198,.17); --co-border:rgba(255,121,198,.32); }
    html.mcb-dark.mcb-phycat blockquote.mcb-callout[data-mcb-callout="success"]   { --co-accent:#50fa7b; --co-bg:rgba(80,250,123,.11);  --co-hover:rgba(80,250,123,.17);  --co-border:rgba(80,250,123,.32); }
    html.mcb-dark.mcb-phycat blockquote.mcb-callout[data-mcb-callout="question"]  { --co-accent:#f1fa8c; --co-bg:rgba(241,250,140,.10); --co-hover:rgba(241,250,140,.16); --co-border:rgba(241,250,140,.30); }
    html.mcb-dark.mcb-phycat blockquote.mcb-callout[data-mcb-callout="warning"]   { --co-accent:#ffb86c; --co-bg:rgba(255,184,108,.11); --co-hover:rgba(255,184,108,.17); --co-border:rgba(255,184,108,.32); }
    html.mcb-dark.mcb-phycat blockquote.mcb-callout[data-mcb-callout="caution"]   { --co-accent:#ff6b6b; --co-bg:rgba(255,85,85,.12);   --co-hover:rgba(255,85,85,.18);   --co-border:rgba(255,85,85,.36); }
    html.mcb-dark.mcb-phycat blockquote.mcb-callout[data-mcb-callout="failure"]   { --co-accent:#ff6b6b; --co-bg:rgba(179,57,57,.15);   --co-hover:rgba(179,57,57,.22);   --co-border:rgba(255,85,85,.34); }
    html.mcb-dark.mcb-phycat blockquote.mcb-callout[data-mcb-callout="danger"]    { --co-accent:#ff5555; --co-bg:rgba(255,85,85,.14);   --co-hover:rgba(255,85,85,.21);   --co-border:rgba(255,85,85,.42); }
    html.mcb-dark.mcb-phycat blockquote.mcb-callout[data-mcb-callout="bug"]       { --co-accent:#ff5555; --co-bg:rgba(255,85,85,.12);   --co-hover:rgba(255,85,85,.19);   --co-border:rgba(255,85,85,.38); }
    html.mcb-dark.mcb-phycat blockquote.mcb-callout[data-mcb-callout="example"]   { --co-accent:#bd93f9; --co-bg:rgba(189,147,249,.12); --co-hover:rgba(189,147,249,.18); --co-border:rgba(189,147,249,.32); }
    html.mcb-dark.mcb-phycat blockquote.mcb-callout[data-mcb-callout="quote"]     { --co-accent:#b2bec3; --co-bg:rgba(223,230,233,.08); --co-hover:rgba(223,230,233,.13); --co-border:rgba(223,230,233,.24); }

    /* 脚本 UI */
    #mcb-root {
      --mcb-fg: #1f2328; --mcb-muted: #7c8490; --mcb-line: #c9ced6;
      --mcb-panel: rgba(255,255,255,.92); --mcb-border: rgba(20,24,32,.10);
      --mcb-hover: rgba(20,24,32,.06); --mcb-input-bg: rgba(15,23,42,.04);
      color-scheme: light; color: var(--mcb-fg);
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif;
    }
    #mcb-root.mcb-dark {
      --mcb-fg: #e8eaed; --mcb-muted: #9aa3af; --mcb-line: #4b5563;
      --mcb-panel: rgba(28,30,35,.94); --mcb-border: rgba(255,255,255,.12);
      --mcb-hover: rgba(255,255,255,.08); --mcb-input-bg: rgba(255,255,255,.06);
      color-scheme: dark;
    }
    #mcb-settings option { background: #ffffff; color: #1f2328; }
    #mcb-root.mcb-dark #mcb-settings option { background: #23262c; color: #e8eaed; }

    @media (prefers-reduced-motion: reduce) { #mcb-settings { transition: none; animation: none; } }

    /* 悬浮按钮与设置面板 */
    #mcb-fab {
      position: fixed; right: 18px; bottom: 118px; z-index: 2147483000;
      display: inline-flex; align-items: center; gap: 7px; height: 36px; padding: 0 14px 0 11px; border-radius: 999px; cursor: pointer;
      border: 1px solid var(--mcb-border); background: var(--mcb-panel); color: var(--mcb-muted);
      font-size: 12.5px; font-weight: 550; line-height: 1; font-variant-numeric: tabular-nums;
      box-shadow: 0 6px 24px rgba(15,20,35,.13), 0 1.5px 5px rgba(15,20,35,.08), inset 0 1px 0 rgba(255,255,255,.45);
      backdrop-filter: blur(16px) saturate(1.5); -webkit-backdrop-filter: blur(16px) saturate(1.5);
      opacity: .74; transition: opacity .18s ease, transform .18s ease, color .18s ease, box-shadow .18s ease;
    }
    #mcb-fab svg { width: 15px; height: 15px; flex: 0 0 auto; }
    #mcb-fab:hover, #mcb-fab:focus-visible { opacity: 1; color: var(--mcb-fg); transform: translateY(-1px); outline: none; }
    #mcb-fab:active { transform: translateY(0) scale(.97); }

    #mcb-settings {
      position: fixed; right: 18px; bottom: 164px; z-index: 2147483001;
      width: 336px; max-height: min(76vh, 660px); display: flex; flex-direction: column; overflow: hidden;
      border-radius: 18px; background: var(--mcb-panel); border: 1px solid var(--mcb-border);
      box-shadow: 0 18px 50px rgba(15,20,35,.22), 0 3px 12px rgba(15,20,35,.10), inset 0 1px 0 rgba(255,255,255,.42);
      backdrop-filter: blur(22px) saturate(1.6); -webkit-backdrop-filter: blur(22px) saturate(1.6);
      font-size: 13px; animation: mcb-pop .18s cubic-bezier(.2,.9,.3,1.2); transform-origin: bottom right;
    }
    @keyframes mcb-pop { from { opacity: 0; transform: translateY(6px) scale(.97); } to { opacity: 1; transform: none; } }
    #mcb-settings[hidden] { display: none !important; }
    #mcb-settings .mcb-head { display: flex; align-items: center; justify-content: space-between; padding: 12px 15px 10px; border-bottom: 1px solid var(--mcb-border); flex: 0 0 auto; }
    #mcb-settings .mcb-head-title { display: flex; align-items: baseline; gap: 7px; }
    #mcb-settings .mcb-head strong { font-size: 13.5px; font-weight: 650; }
    #mcb-settings .mcb-head span { color: var(--mcb-muted); font-size: 11px; }
    #mcb-close { appearance: none; border: 0; background: transparent; color: var(--mcb-muted); width: 24px; height: 24px; border-radius: 7px; cursor: pointer; font-size: 16px; line-height: 1; }
    #mcb-close:hover { background: var(--mcb-hover); color: var(--mcb-fg); }

    .mcb-tabs { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)) 1.22fr; gap: 3px; margin: 10px 14px 4px; padding: 3px; border-radius: 11px; background: var(--mcb-input-bg); border: 1px solid var(--mcb-border); flex: 0 0 auto; }
    .mcb-tab { appearance: none; border: 0; background: transparent; color: var(--mcb-muted); padding: 5px 3px; border-radius: 8px; font-size: 11.5px; font-weight: 550; cursor: pointer; white-space: nowrap; transition: background .15s ease, color .15s ease; }
    .mcb-tab.mcb-tab-active { background: var(--mcb-panel); color: var(--mcb-fg); box-shadow: 0 1px 4px rgba(15,20,35,.12); }

    /* 消息框面板控件 */
    .mcb-msg-preview {
      position: relative; min-height: 98px; border-radius: 13px; overflow: hidden;
      border: 1px solid var(--mcb-border); margin: 4px 0 10px; padding: 10px;
      display: flex; flex-direction: column; gap: 7px; justify-content: center;
      background: linear-gradient(135deg, #e7eeff, #f0e8ff 52%, #dff2ff);
    }
    .mcb-msg-pv-bg, .mcb-msg-pv-scrim { position: absolute; inset: 0; background-position: center; background-size: cover; background-repeat: no-repeat; }
    .mcb-msg-pv-row { position: relative; z-index: 1; display: flex; width: 100%; }
    .mcb-msg-pv-row.is-user { justify-content: flex-end; }
    .mcb-msg-pv-row.is-ai { justify-content: flex-start; }
    .mcb-msg-pv-bubble {
      max-width: 82%; padding: 6px 11px; font-size: 11.5px; line-height: 1.45;
      color: var(--mcb-fg); transition: background .18s ease, border-color .18s ease, box-shadow .18s ease, border-radius .18s ease;
    }
    .mcb-msg-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 7px; margin-top: 2px; }
    .mcb-msg-preset {
      appearance: none; display: flex; flex-direction: column; align-items: flex-start; gap: 3px;
      padding: 8px 10px; border-radius: 10px; border: 1.5px solid var(--mcb-border);
      background: var(--mcb-input-bg); color: var(--mcb-fg); cursor: pointer; text-align: left;
      transition: border-color .15s ease, transform .14s ease, background .15s ease;
    }
    .mcb-msg-preset:hover { transform: translateY(-1px); background: var(--mcb-hover); }
    .mcb-msg-preset.mcb-msg-on { border-color: var(--mcb-accent); box-shadow: 0 0 0 2px color-mix(in srgb, var(--mcb-accent) 22%, transparent); }
    .mcb-msg-preset b { font-size: 12px; font-weight: 600; line-height: 1.3; }
    .mcb-msg-preset small { font-size: 10.5px; color: var(--mcb-muted); line-height: 1.35; }
    .mcb-msg-sec {
      border: 1px solid var(--mcb-border); border-radius: 11px; padding: 8px 10px; margin: 8px 0;
      background: color-mix(in srgb, var(--mcb-input-bg) 72%, transparent);
    }
    .mcb-msg-sec-title { display: flex; align-items: center; justify-content: space-between; font-size: 12px; font-weight: 600; margin-bottom: 6px; }
    .mcb-msg-sec .mcb-col { margin: 6px 0 2px; }
    .mcb-msg-sec .mcb-row { margin: 6px 0 2px; }
    .mcb-color-pair { display: grid; grid-template-columns: 1fr 1fr; gap: 6px; }
    .mcb-color-mini { display: flex; align-items: center; gap: 5px; }
    .mcb-color-mini input[type="text"] { font-size: 11px !important; padding: 4px 6px !important; }
    .mcb-link-btn {
      appearance: none; border: 0; background: transparent; color: var(--mcb-accent);
      font-size: 11.5px; font-weight: 550; cursor: pointer; padding: 2px 0; text-align: left;
    }
    .mcb-link-btn:hover { text-decoration: underline; }

    /* Phycat 面板控件 */
    .mcb-phy-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 6px; margin-top: 2px; }
    .mcb-phy-chip {
      appearance: none; display: flex; align-items: center; gap: 6px; padding: 6px 8px;
      border-radius: 9px; border: 1.5px solid var(--mcb-border); background: var(--mcb-input-bg);
      color: var(--mcb-fg); font-size: 11.5px; font-weight: 550; cursor: pointer;
      transition: border-color .15s ease, transform .14s ease;
    }
    .mcb-phy-chip:hover { transform: translateY(-1px); }
    .mcb-phy-chip.mcb-phy-on { border-color: var(--phycat-primary); box-shadow: 0 0 0 2px color-mix(in srgb, var(--phycat-primary) 24%, transparent); }
    .mcb-phy-dot { width: 13px; height: 13px; border-radius: 999px; flex: 0 0 auto; }
    .mcb-phy-preview {
      border: 1px solid var(--mcb-border); border-radius: 12px; background: var(--mcb-input-bg);
      padding: 10px 11px; margin: 4px 0 10px; font-size: 12px; line-height: 1.65;
    }
    .mcb-phy-pv-h2 {
      display: inline-block; padding: 2px 10px; border-radius: 7px; font-size: 12px; font-weight: 700;
      color: #fff; background-image: var(--phycat-grad); margin-bottom: 6px;
    }
    .mcb-phy-pv-line { color: var(--mcb-fg); margin: 2px 0 7px; }
    .mcb-phy-pv-bold { color: var(--phycat-bold); font-weight: 700; }
    .mcb-phy-pv-mark {
      padding: 0 3px; border-radius: 4px;
      background-image: linear-gradient(to top, color-mix(in srgb, var(--phycat-primary) 46%, transparent) 44%, transparent 44%);
    }
    .mcb-phy-pv-em { color: var(--phycat-secondary); font-style: italic; text-decoration: underline wavy color-mix(in srgb, var(--phycat-secondary) 55%, transparent); text-underline-offset: 3px; }
    .mcb-phy-pv-co {
      border-radius: 8px; padding: 5px 9px; font-size: 11.5px;
      background: rgba(0,184,148,.11); border: 1px solid rgba(0,184,148,.28); border-left: 3px solid #00b894;
    }
    .mcb-phy-pv-co b { color: #00b894; }

    /* 背景面板控件 */
    .mcb-bg-preview {
      position: relative; height: 74px; border-radius: 12px; overflow: hidden;
      border: 1px solid var(--mcb-border); margin: 4px 0 10px;
      display: flex; align-items: center; justify-content: center;
      background: repeating-conic-gradient(rgba(128,128,128,.12) 0% 25%, transparent 0% 50%) 50% / 14px 14px;
    }
    .mcb-bg-preview-media { position: absolute; inset: 0; background-position: center; background-size: cover; background-repeat: no-repeat; }
    .mcb-bg-preview-scrim { position: absolute; inset: 0; }
    .mcb-bg-preview-card {
      position: relative; z-index: 1; padding: 5px 11px; border-radius: 9px; font-size: 12px; font-weight: 550;
      color: var(--mcb-fg); border: 1px solid var(--mcb-glass-border);
    }
    .mcb-bg-grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 6px; margin-top: 2px; }
    .mcb-bg-tile {
      appearance: none; position: relative; height: 42px; border-radius: 10px; cursor: pointer;
      border: 1.5px solid var(--mcb-border); padding: 0; overflow: hidden;
      display: flex; align-items: flex-end; justify-content: center; transition: transform .14s ease, border-color .14s ease;
    }
    .mcb-bg-tile:hover { transform: translateY(-1px); }
    .mcb-bg-tile.mcb-tile-on { border-color: var(--mcb-accent); box-shadow: 0 0 0 2px color-mix(in srgb, var(--mcb-accent) 26%, transparent); }
    .mcb-bg-tile span {
      width: 100%; font-size: 10px; line-height: 1.45; text-align: center; padding: 1px 2px;
      background: rgba(0,0,0,.38); color: #fff; backdrop-filter: blur(4px);
    }
    .mcb-color-row { display: flex; align-items: center; gap: 8px; }
    #mcb-settings input[type="color"] {
      -webkit-appearance: none; appearance: none; width: 34px; height: 30px; flex: 0 0 auto;
      padding: 2px; border-radius: 8px; border: 1px solid var(--mcb-border); background: var(--mcb-input-bg); cursor: pointer;
    }
    #mcb-settings input[type="color"]::-webkit-color-swatch-wrapper { padding: 0; }
    #mcb-settings input[type="color"]::-webkit-color-swatch { border: 0; border-radius: 5px; }
    .mcb-swatches { display: grid; grid-template-columns: repeat(8, 1fr); gap: 5px; margin-top: 3px; }
    .mcb-swatch {
      appearance: none; height: 22px; border-radius: 7px; border: 1.5px solid var(--mcb-border); cursor: pointer; padding: 0;
    }
    .mcb-swatch.mcb-swatch-on { border-color: var(--mcb-accent); box-shadow: 0 0 0 2px color-mix(in srgb, var(--mcb-accent) 25%, transparent); }
    .mcb-file-row { display: flex; gap: 6px; align-items: center; }
    .mcb-file-row .mcb-btn { flex: 1; text-align: center; }
    .mcb-bg-status { font-size: 11px; color: var(--mcb-muted); line-height: 1.45; word-break: break-all; }
    .mcb-bg-status.mcb-err { color: #ef4444; }
    .mcb-seg-4 { display: grid; grid-template-columns: repeat(4, 1fr); width: 100%; box-sizing: border-box; }
    .mcb-seg-4 button { padding: 4px 4px; text-align: center; }

    .mcb-body { overflow-y: auto; overscroll-behavior: contain; padding: 8px 15px 14px; scrollbar-width: thin; }
    .mcb-pane[hidden] { display: none !important; }
    #mcb-settings .mcb-row:not([hidden]) { display: flex; align-items: center; justify-content: space-between; gap: 10px; margin: 9px 0; }
    #mcb-settings .mcb-col:not([hidden]) { display: flex; flex-direction: column; gap: 5px; margin: 9px 0; }
    #mcb-settings .mcb-col-head { display: flex; align-items: center; justify-content: space-between; font-size: 12.5px; }
    #mcb-settings label { cursor: pointer; font-size: 12.5px; }
    .mcb-badge { color: var(--mcb-accent); font-weight: 650; font-size: 12px; font-variant-numeric: tabular-nums; background: color-mix(in srgb, var(--mcb-accent) 12%, transparent); padding: 2px 8px; border-radius: 999px; }
    .mcb-chips { display: flex; gap: 5px; flex-wrap: wrap; margin-top: 2px; }
    .mcb-chip { appearance: none; border: 1px solid var(--mcb-border); background: transparent; color: var(--mcb-muted); border-radius: 8px; padding: 3px 8px; font-size: 11.5px; cursor: pointer; font-variant-numeric: tabular-nums; }
    .mcb-chip:hover { background: var(--mcb-hover); color: var(--mcb-fg); }
    .mcb-chip.mcb-chip-on { border-color: var(--mcb-accent); color: var(--mcb-accent); background: color-mix(in srgb, var(--mcb-accent) 10%, transparent); }

    #mcb-settings select, #mcb-settings input[type="text"], #mcb-settings textarea {
      width: 100%; box-sizing: border-box; border: 1px solid var(--mcb-border); border-radius: 9px;
      background: var(--mcb-input-bg); color: var(--mcb-fg); padding: 6px 9px; font-size: 12.5px; font-family: inherit; outline: none;
    }
    #mcb-settings select:focus, #mcb-settings input[type="text"]:focus, #mcb-settings textarea:focus { border-color: var(--mcb-accent); }
    #mcb-settings textarea { resize: vertical; min-height: 50px; line-height: 1.45; font-size: 11.5px; }
    .mcb-seg { display: inline-flex; padding: 2px; border-radius: 9px; background: var(--mcb-input-bg); border: 1px solid var(--mcb-border); }
    .mcb-seg button { appearance: none; border: 0; background: transparent; color: var(--mcb-muted); padding: 3px 9px; border-radius: 7px; font-size: 11.5px; cursor: pointer; }
    .mcb-seg button.mcb-seg-on { background: var(--mcb-accent); color: #fff; font-weight: 550; }
    .mcb-preview { border: 1px solid var(--mcb-border); border-radius: 11px; background: var(--mcb-input-bg); padding: 9px 11px; margin: 6px 0 10px; }
    .mcb-preview-text { color: var(--mcb-fg); word-break: break-word; }
    .mcb-preview-code { margin-top: 6px; padding: 4px 7px; border-radius: 6px; background: color-mix(in srgb, currentColor 6%, transparent); font-size: 12px; color: var(--mcb-fg); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    #mcb-settings details { margin-top: 8px; border-top: 1px solid var(--mcb-border); padding-top: 8px; }
    #mcb-settings summary { cursor: pointer; font-size: 12px; color: var(--mcb-muted); user-select: none; }
    #mcb-settings summary:hover { color: var(--mcb-fg); }

    #mcb-settings input[type="range"] { -webkit-appearance: none; appearance: none; width: 100%; height: 4px; border-radius: 999px; cursor: pointer; background: color-mix(in srgb, currentColor 16%, transparent); outline: none; }
    #mcb-settings input[type="range"]::-webkit-slider-thumb { -webkit-appearance: none; appearance: none; width: 16px; height: 16px; border-radius: 50%; background: #fff; border: 1px solid rgba(15,20,35,.16); box-shadow: 0 2px 6px rgba(15,20,35,.22); }
    #mcb-settings input[type="range"]::-moz-range-thumb { width: 16px; height: 16px; border-radius: 50%; background: #fff; border: 1px solid rgba(15,20,35,.16); box-shadow: 0 2px 6px rgba(15,20,35,.22); }
    #mcb-settings input[type="checkbox"] { -webkit-appearance: none; appearance: none; position: relative; width: 38px; height: 22px; flex: 0 0 auto; border-radius: 999px; cursor: pointer; outline: none; background: color-mix(in srgb, currentColor 18%, transparent); transition: background .18s ease; }
    #mcb-settings input[type="checkbox"]::after { content: ""; position: absolute; top: 2.5px; left: 2.5px; width: 17px; height: 17px; border-radius: 50%; background: #fff; box-shadow: 0 1.5px 5px rgba(15,20,35,.28); transition: transform .18s cubic-bezier(.2,.9,.3,1.15); }
    #mcb-settings input[type="checkbox"]:checked { background: var(--mcb-accent); }
    #mcb-settings input[type="checkbox"]:checked::after { transform: translateX(16px); }
    #mcb-settings button.mcb-btn { appearance: none; border: 1px solid var(--mcb-border); background: color-mix(in srgb, currentColor 4%, transparent); color: var(--mcb-fg); border-radius: 10px; padding: 6px 11px; cursor: pointer; font-size: 12px; font-weight: 550; }
    #mcb-settings button.mcb-btn:hover { background: var(--mcb-hover); }
    #mcb-settings button.mcb-btn:active { transform: scale(.96); }
    #mcb-settings .mcb-hint { color: var(--mcb-muted); font-size: 11px; line-height: 1.6; margin-top: 10px; padding-top: 9px; border-top: 1px solid var(--mcb-border); }
    #mcb-settings .mcb-hint kbd { font-family: inherit; font-size: 10.5px; padding: 1px 5px; border: 1px solid var(--mcb-border); border-bottom-width: 2px; border-radius: 5px; background: color-mix(in srgb, currentColor 5%, transparent); }

    .mcb-flash { outline: 2px solid var(--mcb-accent) !important; outline-offset: 4px; border-radius: 12px; }

    /* 两侧对话布局 */
    html.mcb-bubbles #hatch-chat-scroll [data-message-item] { box-sizing: border-box; overflow-wrap: anywhere; margin-block: 4px; }
    html.mcb-bubbles #hatch-chat-scroll [data-message-role="user"] { align-self: flex-end; max-width: min(80%, 900px); }
    html.mcb-bubbles #hatch-chat-scroll [data-message-role="assistant"] { align-self: flex-start; max-width: min(96%, 1080px); }
    html.mcb-bubbles #hatch-chat-scroll [data-message-grouped-with-previous] { margin-top: 1px; }
    html.mcb-bubbles #hatch-chat-scroll [data-message-grouped-with-next] { margin-bottom: 1px; }
    /* 外层行作为消息表面时按内容收缩，短消息不再被拉成通栏；宽表格/代码仍受 max-width 约束。 */
    html.mcb-bubbles [data-message-role][data-mcb-msg-surface] { width: fit-content !important; max-width: 100% !important; }
    html.mcb-bubbles [data-message-role="user"][data-mcb-msg-surface] { max-width: min(80%, 900px) !important; }
    html.mcb-bubbles :is([data-mcb-actions], [data-message-item] [data-slot*="action" i], [data-message-item] [role="toolbar"]):not([data-mcb-code-toolbar], [data-mcb-code-toolbar] *) {
      position: static !important; transform: none !important; order: 999 !important;
      flex: 0 0 100% !important; display: flex !important; gap: 2px; margin-top: 6px !important; justify-content: flex-start;
    }
    html.mcb-bubbles [data-message-role="user"] :is([data-mcb-actions], [data-slot*="action" i], [role="toolbar"]):not([data-mcb-code-toolbar], [data-mcb-code-toolbar] *) { justify-content: flex-end; }
    html.mcb-bubbles [data-mcb-actions-parent]:not([data-mcb-code-toolbar], [data-mcb-code-toolbar] *) { flex-wrap: wrap !important; }
    html.mcb-bubbles [data-mcb-actions-mode="hover"]:not([data-mcb-code-toolbar], [data-mcb-code-toolbar] *) { opacity: 0; pointer-events: none; transition: opacity .15s ease; }
    html.mcb-bubbles [data-message-item]:hover [data-mcb-actions-mode="hover"],
    html.mcb-bubbles [data-message-item]:focus-within [data-mcb-actions-mode="hover"] { opacity: 1; pointer-events: auto; }
    @media (max-width: 900px) {
      html.mcb-bubbles #hatch-chat-scroll [data-message-role="user"] { max-width: 90%; }
      html.mcb-bubbles #hatch-chat-scroll [data-message-role="assistant"] { max-width: 100%; }
    }
  `;
				document.documentElement.appendChild(style);
				const bgLayer = document.createElement("div");
				bgLayer.id = "mcb-bg-layer";
				bgLayer.setAttribute("aria-hidden", "true");
				bgLayer.innerHTML = `<div id="mcb-bg-media"><img id="mcb-bg-img" alt="" decoding="async"></div><div id="mcb-bg-scrim"></div>`;
				const bgMediaEl = bgLayer.querySelector("#mcb-bg-media");
				const bgImgEl = bgLayer.querySelector("#mcb-bg-img");
				const bgScrimEl = bgLayer.querySelector("#mcb-bg-scrim");
				let bgImgReqSeq = 0;
				function ensureBgLayer() {
					if (cfg.bgMode === "off") {
						if (bgLayer.isConnected) bgLayer.remove();
						return;
					}
					if (document.body && !bgLayer.isConnected) document.body.appendChild(bgLayer);
				}
				function resolveBgImageSrc() {
					if (cfg.bgHasLocal && localBgObjectUrl) return localBgObjectUrl;
					const raw = String(cfg.bgImageUrl || "").trim();
					return /^(https?:\/\/|data:image\/|blob:)/i.test(raw) ? raw : "";
				}
				const getActiveOverlay = () => clamp(Number(cfg.bgMode === "image" ? cfg.bgOverlay : cfg.bgToneOverlay) || 0, 0, 90);
				const setActiveOverlay = (v) => {
					const pct = clamp(Number(v) || 0, 0, 90);
					if (cfg.bgMode === "image") cfg.bgOverlay = pct;
					else cfg.bgToneOverlay = pct;
				};
				function resolveScrimColor() {
					const pct = getActiveOverlay();
					if (pct <= 0) return "transparent";
					let isDark;
					if (cfg.bgOverlayTone === "dark") isDark = true;
					else if (cfg.bgOverlayTone === "light") isDark = false;
					else if (cfg.bgMode === "preset") isDark = (BG_PRESETS.find((x) => x.id === cfg.bgPreset) || BG_PRESETS[0]).tone === "dark";
					else if (cfg.bgMode === "color") {
						const hex = normalizeHex(cfg.bgColor);
						const r = parseInt(hex.slice(1, 3), 16), g = parseInt(hex.slice(3, 5), 16), b = parseInt(hex.slice(5, 7), 16);
						isDark = (.2126 * r + .7152 * g + .0722 * b) / 255 < .42;
					} else isDark = document.documentElement.classList.contains("mcb-dark");
					const alpha = (pct / 100).toFixed(2);
					return isDark ? `rgba(11, 14, 21, ${alpha})` : `rgba(255, 255, 255, ${alpha})`;
				}
				function hasPaintedBgFromStyle(cs) {
					if (!cs) return false;
					if (cs.backgroundImage && cs.backgroundImage !== "none") return true;
					const bg = (cs.backgroundColor || "").trim();
					if (!bg || bg === "transparent") return false;
					const rgba = bg.match(/^rgba\(([^)]+)\)$/);
					if (rgba) {
						const p = rgba[1].split(",").map(parseFloat);
						return (p.length === 4 ? p[3] : 1) >= .04;
					}
					const slash = bg.match(/\/\s*([\d.]+)(%?)\s*\)$/);
					if (slash) return parseFloat(slash[1]) / (slash[2] === "%" ? 100 : 1) >= .04;
					return true;
				}
				function hasPaintedPseudoBg(el, pseudo) {
					try {
						const cs = getComputedStyle(el, pseudo);
						if (!cs || cs.content === "none" || cs.display === "none") return false;
						return hasPaintedBgFromStyle(cs);
					} catch {
						return false;
					}
				}
				const BG_PROTECT_SEL = [
					"#mcb-root",
					"#mcb-bg-layer",
					"[role=\"dialog\"]",
					"[role=\"alertdialog\"]",
					"[role=\"menu\"]",
					"[role=\"listbox\"]",
					"[role=\"tooltip\"]",
					"[aria-modal=\"true\"]",
					"[data-radix-popper-content-wrapper]",
					"[data-radix-menu-content]",
					"[data-floating-ui-portal]",
					"[data-message-item]",
					"[data-message-role]",
					"[data-mcb-bg-card=\"1\"]",
					"[data-mcb-bg-side=\"1\"]",
					"pre",
					"code",
					"table",
					"blockquote",
					"button",
					"a",
					"input",
					"textarea",
					"select",
					"img",
					"video",
					"canvas",
					"svg",
					"iframe",
					"[role=\"button\"]",
					"[role=\"switch\"]",
					"[role=\"tab\"]"
				].join(", ");
				function clearBgMarkers() {
					for (const attr of [
						"data-mcb-bg-clear",
						"data-mcb-bg-clear-pseudo",
						"data-mcb-bg-side",
						"data-mcb-bg-card",
						"data-mcb-bg-header",
						"data-mcb-composer-dock"
					]) for (const node of $$(`[${attr}]`)) node.removeAttribute(attr);
				}
				function clearTransientUiMarkers() {
					for (const attr of ["data-mcb-loading-bubble", "data-mcb-scroll-bottom"]) for (const node of $$(`[${attr}]`)) node.removeAttribute(attr);
				}
				function detectLeftSidebarRight() {
					let maxRight = 0;
					for (const side of $$("aside, nav")) {
						if (side.closest("#mcb-root, [role=\"dialog\"]") || !isVisible(side)) continue;
						const r = side.getBoundingClientRect();
						if (r.left <= 24 && r.width >= 100 && r.width <= 460 && r.height >= innerHeight * .5) maxRight = Math.max(maxRight, Math.round(r.right));
					}
					return maxRight;
				}
				function findChatPane(scrollEl) {
					let el = scrollEl && isVisible(scrollEl) ? scrollEl : null;
					const mainEl = $("main");
					if (mainEl && isVisible(mainEl) && !mainEl.closest("#mcb-root, [role=\"dialog\"]") && !mainEl.querySelector("aside")) {
						const mr = mainEl.getBoundingClientRect();
						if (mr.width >= 300 && mr.height >= 240) {
							if (!el || mr.width > el.getBoundingClientRect().width + 8) el = mainEl;
						}
					}
					if (!el) {
						const anchor = $("[data-hatch-chat-column]") || findMessageLog() || findComposer();
						if (anchor) for (let cur = anchor.parentElement, d = 0; cur && cur !== document.body && cur !== document.documentElement && d < 12; cur = cur.parentElement, d++) {
							if (cur.closest("#mcb-root, [role=\"dialog\"]")) break;
							const r = cur.getBoundingClientRect();
							if (r.width >= 360 && r.height >= 260 && !cur.querySelector("aside")) el = cur;
						}
					}
					if (el) {
						const r = el.getBoundingClientRect();
						if (r.width >= 200 && r.height >= 160) return {
							el,
							rect: {
								left: Math.max(0, r.left),
								top: Math.max(0, r.top),
								width: r.width,
								height: r.height,
								right: r.right,
								bottom: r.bottom
							}
						};
					}
					const left = detectLeftSidebarRight();
					return {
						el: null,
						rect: {
							left,
							top: 0,
							width: Math.max(200, innerWidth - left),
							height: innerHeight,
							right: innerWidth,
							bottom: innerHeight
						}
					};
				}
				function updateBgBounds(scrollEl, knownPaneRect = null) {
					const doc = document.documentElement;
					if (cfg.bgScope === "global") {
						doc.style.setProperty("--mcb-bg-left", "0px");
						doc.style.setProperty("--mcb-bg-width", "100vw");
						return;
					}
					const r = knownPaneRect || findChatPane(scrollEl).rect;
					if (r && r.width >= 200) {
						doc.style.setProperty("--mcb-bg-left", `${Math.max(0, Math.round(r.left))}px`);
						doc.style.setProperty("--mcb-bg-width", `${Math.round(r.width)}px`);
					}
				}
				function markClear(el) {
					if (!el || el === document.body || el === document.documentElement || el.id === "mcb-bg-layer") return;
					if (el.hasAttribute("data-mcb-bg-card") || el.hasAttribute("data-mcb-bg-side") || el.hasAttribute("data-mcb-bg-header")) return;
					if (el.closest("#mcb-root, [role=\"dialog\"], [role=\"alertdialog\"], [aria-modal=\"true\"]")) return;
					el.dataset.mcbBgClear = "1";
				}
				function findComposerCard(composer, paneRect) {
					const scan = (opts) => {
						for (let cur = composer.parentElement, d = 0; cur && cur !== document.body && d < 10; cur = cur.parentElement, d++) {
							if (cur.closest("#mcb-root, [role=\"dialog\"]")) break;
							const r = cur.getBoundingClientRect();
							const cs = getComputedStyle(cur);
							const rad = px(cs.borderTopLeftRadius);
							const hasFrame = Number.isFinite(rad) && rad >= opts.minRadius && (hasPaintedBgFromStyle(cs) || px(cs.borderTopWidth) > 0);
							const heightOk = opts.inclusiveMax ? r.height <= opts.maxHeight : r.height < opts.maxHeight;
							const widthOk = !opts.maxWidth || r.width <= opts.maxWidth;
							if (hasFrame && r.height > 0 && heightOk && widthOk) return cur;
						}
						return null;
					};
					return scan({
						minRadius: 12,
						maxHeight: 220,
						inclusiveMax: true
					}) || scan({
						minRadius: 8,
						maxHeight: 420,
						maxWidth: paneRect.width + 4
					});
				}
				function markComposerDock(composerCard, paneEl, paneRect) {
					if (!composerCard) return;
					composerCard.dataset.mcbBgCard = "1";
					const spansBottom = (r) => r.width >= paneRect.width * .6 || r.bottom >= innerHeight - 120;
					const isStop = (el) => el === document.body || el === document.documentElement || el === paneEl || el.hasAttribute("data-hatch-chat-content");
					for (let cur = composerCard.parentElement, d = 0; cur && d < 16; cur = cur.parentElement, d++) {
						if (cur.closest("#mcb-root, [role=\"dialog\"]")) break;
						const isAnchor = cur.hasAttribute("data-hatch-chat-composer-anchor");
						if (!isAnchor && isStop(cur)) break;
						if (spansBottom(cur.getBoundingClientRect())) {
							cur.dataset.mcbComposerDock = "1";
							markClear(cur);
						}
						if (isAnchor) break;
					}
					const parent = composerCard.parentElement;
					if (!parent) return;
					for (const sib of parent.children) {
						if (!(sib instanceof Element) || sib === composerCard || sib.tagName !== "DIV") continue;
						if (sib.closest("#mcb-root, [role=\"dialog\"]")) continue;
						if (sib.hasAttribute("data-mcb-bg-card") || sib.hasAttribute("data-mcb-bg-side") || sib.hasAttribute("data-mcb-bg-header")) continue;
						const cs = getComputedStyle(sib);
						const hasContent = !!sib.querySelector("button, input, textarea, select, a, img, video, canvas, iframe, [contenteditable=\"true\"], [role=\"textbox\"], [role=\"button\"], [role=\"img\"]");
						if (cs.pointerEvents === "none" || !hasContent && !cleanText(sib)) sib.dataset.mcbComposerDock = "1";
					}
				}
				function markBgContainers() {
					if (cfg.bgMode === "off") {
						clearBgMarkers();
						clearTransientUiMarkers();
						return;
					}
					const scrollEl = findScrollContainer();
					const pane = findChatPane(scrollEl);
					const paneRect = pane.rect;
					updateBgBounds(scrollEl, paneRect);
					clearBgMarkers();
					if (cfg.bgScope === "global") for (const side of $$("aside, nav")) {
						if (side.closest("#mcb-root, [role=\"dialog\"]") || !isVisible(side)) continue;
						const r = side.getBoundingClientRect();
						if (r.height >= 240 && r.width >= 48 && r.width <= 460) side.dataset.mcbBgSide = "1";
					}
					const composer = findComposer();
					let composerCard = composer ? findComposerCard(composer, paneRect) : null;
					if (!composerCard) {
						const footerHost = pane.el?.parentElement || scrollEl?.parentElement || document;
						for (const footer of $$("footer", footerHost)) {
							if (footer.closest("#mcb-root, [role=\"dialog\"]") || !isVisible(footer)) continue;
							const r = footer.getBoundingClientRect();
							if (r.height > 0 && r.height <= 180 && r.left >= paneRect.left - 24 && r.right <= paneRect.right + 24 && r.bottom >= innerHeight - 80) {
								composerCard = footer;
								break;
							}
						}
					}
					if (composerCard) markComposerDock(composerCard, pane.el, paneRect);
					const roots = [...new Set([scrollEl, pane.el].filter(Boolean))];
					for (const startEl of roots) {
						markClear(startEl);
						for (let cur = startEl.parentElement, depth = 0; cur && cur !== document.body && cur !== document.documentElement && depth < 18; cur = cur.parentElement, depth++) {
							if (cur.closest("#mcb-root, [role=\"dialog\"]")) break;
							markClear(cur);
						}
						for (const container of [startEl.parentElement, startEl.parentElement?.parentElement]) {
							if (!container || container === document.body || container === document.documentElement) continue;
							for (const sib of container.children) {
								if (!(sib instanceof Element) || sib === startEl || sib.contains(startEl) || sib.closest("#mcb-root, [role=\"dialog\"], aside, nav")) continue;
								if (!isVisible(sib)) continue;
								const r = sib.getBoundingClientRect();
								if (Math.abs(r.left - paneRect.left) < 48 && Math.abs(r.width - paneRect.width) < 80) {
									if (r.top <= paneRect.top + 20 && r.height <= 96) sib.dataset.mcbBgHeader = "1";
									else if (r.bottom >= paneRect.bottom - 180) markClear(sib);
								}
							}
						}
					}
					const chatScope = scrollEl || pane.el || document;
					for (const target of [...$$("[data-hatch-chat-column], [role=\"log\"]", chatScope)]) {
						if (target === composerCard) continue;
						markClear(target);
						for (let cur = target.parentElement, d = 0; cur && cur !== scrollEl && cur !== pane.el && cur !== document.body && d < 10; cur = cur.parentElement, d++) {
							if (cur === composerCard) break;
							markClear(cur);
						}
					}
					const scanRect = cfg.bgScope === "global" ? {
						left: 0,
						top: 0,
						width: innerWidth,
						height: innerHeight
					} : paneRect;
					if (typeof document.elementsFromPoint === "function" && scanRect.width >= 120 && scanRect.height >= 120) {
						const seen = new Set();
						const xRatios = [
							.06,
							.25,
							.5,
							.75,
							.94
						];
						const yRatios = [
							.06,
							.3,
							.58,
							.86,
							.93,
							.98
						];
						for (const xr of xRatios) {
							const x = clamp(Math.round(scanRect.left + scanRect.width * xr), 4, Math.max(4, innerWidth - 5));
							for (const yr of yRatios) {
								const y = clamp(Math.round(scanRect.top + scanRect.height * yr), 4, Math.max(4, innerHeight - 5));
								for (const el of document.elementsFromPoint(x, y)) if (el instanceof Element) seen.add(el);
							}
						}
						for (const el of seen) {
							if (el === document.body || el === document.documentElement || el.id === "mcb-bg-layer") continue;
							if (el.closest(BG_PROTECT_SEL)) continue;
							const r = el.getBoundingClientRect();
							if (cfg.bgScope !== "global") {
								if (el.closest("aside, nav")) continue;
								if (r.right <= paneRect.left + 16) continue;
							}
							const isWide = r.width >= Math.min(scanRect.width * .5, 380) && r.height >= 36;
							const isTall = r.height >= scanRect.height * .45 && r.width >= 240;
							if (!isWide && !isTall) continue;
							if (r.width < scanRect.width * .65 && r.height < 180) continue;
							if (hasPaintedBgFromStyle(getComputedStyle(el))) {
								if (cfg.bgScope === "global" && r.left <= 16 && r.width >= 140 && r.width <= 400 && r.height >= innerHeight * .65) el.dataset.mcbBgSide = "1";
								else if (r.top <= scanRect.top + 16 && r.height <= 96 && r.width >= scanRect.width * .6 && !el.hasAttribute("data-mcb-bg-clear")) el.dataset.mcbBgHeader = "1";
								else markClear(el);
							}
							if (hasPaintedPseudoBg(el, "::before") || hasPaintedPseudoBg(el, "::after")) el.dataset.mcbBgClearPseudo = "1";
						}
					}
				}
				function probeOpaqueBlockers() {
					if (typeof document.elementsFromPoint !== "function") return [];
					const paneRect = cfg.bgScope === "global" ? {
						left: 0,
						top: 0,
						width: innerWidth,
						height: innerHeight
					} : findChatPane(findScrollContainer()).rect;
					const x = clamp(Math.round(paneRect.left + paneRect.width * .5), 4, Math.max(4, innerWidth - 5));
					const y = clamp(Math.round(paneRect.top + paneRect.height * .45), 4, Math.max(4, innerHeight - 5));
					const out = [];
					for (const el of document.elementsFromPoint(x, y)) {
						if (!(el instanceof Element) || el === document.documentElement || el === document.body || el.id === "mcb-bg-layer" || el.closest("#mcb-root")) continue;
						const cs = getComputedStyle(el);
						if (hasPaintedBgFromStyle(cs)) {
							const r = el.getBoundingClientRect();
							out.push({
								tag: el.tagName.toLowerCase(),
								id: el.id || void 0,
								class: String(el.className || "").slice(0, 80) || void 0,
								bg: cs.backgroundColor,
								bgImg: cs.backgroundImage !== "none" ? cs.backgroundImage.slice(0, 60) : void 0,
								rect: {
									w: Math.round(r.width),
									h: Math.round(r.height),
									left: Math.round(r.left),
									top: Math.round(r.top)
								}
							});
						}
					}
					return out;
				}
				function applyBackground() {
					ensureBgLayer();
					const doc = document.documentElement;
					const active = cfg.bgMode !== "off";
					doc.classList.toggle("mcb-bg-on", active);
					doc.classList.toggle("mcb-bg-scope-chat", active && cfg.bgScope !== "global");
					doc.classList.toggle("mcb-bg-scope-global", active && cfg.bgScope === "global");
					doc.classList.toggle("mcb-bg-glass", active && !!cfg.bgGlass);
					if (!active) {
						bgMediaEl.style.background = "";
						bgMediaEl.style.filter = "";
						bgMediaEl.classList.remove("mcb-bg-blurred");
						bgImgEl.style.display = "none";
						bgImgEl.removeAttribute("src");
						bgScrimEl.style.backgroundColor = "transparent";
						bgLoadError = "";
						sampledBgImageRgb = null;
						clearBgMarkers();
						clearTransientUiMarkers();
						applyMessageStyle();
						return;
					}
					const blurPx = clamp(Number(cfg.bgBlur) || 0, 0, 24);
					bgMediaEl.style.filter = blurPx > 0 ? `blur(${blurPx}px)` : "";
					bgMediaEl.classList.toggle("mcb-bg-blurred", blurPx > 0);
					bgScrimEl.style.backgroundColor = resolveScrimColor();
					if (cfg.bgMode === "preset") {
						bgLoadError = "";
						const p = BG_PRESETS.find((x) => x.id === cfg.bgPreset) || BG_PRESETS[0];
						bgImgEl.style.display = "none";
						bgMediaEl.style.background = p.css;
						bgMediaEl.style.backgroundSize = "cover";
						bgMediaEl.style.backgroundRepeat = "no-repeat";
					} else if (cfg.bgMode === "color") {
						bgLoadError = "";
						bgImgEl.style.display = "none";
						bgMediaEl.style.background = normalizeHex(cfg.bgColor);
					} else if (cfg.bgMode === "image") {
						const src = resolveBgImageSrc();
						const pos = {
							center: "center center",
							top: "center top",
							bottom: "center bottom"
						}[cfg.bgPos] || "center center";
						if (!src) {
							bgLoadError = "";
							bgImgEl.style.display = "none";
							bgMediaEl.style.background = "";
						} else if (cfg.bgFit === "tile") {
							bgImgEl.style.display = "none";
							const safeUrl = src.replace(/["\\]/g, "\\$&");
							bgMediaEl.style.background = `url("${safeUrl}") ${pos} / auto repeat`;
							const reqId = ++bgImgReqSeq;
							const probe = new Image();
							probe.onload = () => {
								if (reqId === bgImgReqSeq) {
									bgLoadError = "";
									if (sampleImageAmbientColor(probe)) {
										applyMessageStyle();
										updateMsgPreview?.();
									}
									updateBgStatusUI?.();
								}
							};
							probe.onerror = () => {
								if (reqId === bgImgReqSeq) {
									bgLoadError = "图片加载失败，请检查链接或改用本地上传";
									updateBgStatusUI?.();
								}
							};
							probe.src = src;
						} else {
							bgMediaEl.style.background = "";
							bgImgEl.style.display = "block";
							bgImgEl.style.objectFit = cfg.bgFit === "contain" ? "contain" : "cover";
							bgImgEl.style.objectPosition = pos;
							const reqId = ++bgImgReqSeq;
							bgImgEl.onload = () => {
								if (reqId === bgImgReqSeq) {
									bgLoadError = "";
									if (sampleImageAmbientColor(bgImgEl)) {
										applyMessageStyle();
										updateMsgPreview?.();
									}
									updateBgStatusUI?.();
								}
							};
							bgImgEl.onerror = async () => {
								if (reqId !== bgImgReqSeq) return;
								if (src.startsWith("blob:") && localBgBlob) try {
									const dataUrl = await readBlobAsDataUrl(localBgBlob);
									if (reqId === bgImgReqSeq && dataUrl) {
										localBgObjectUrl = dataUrl;
										bgImgEl.src = dataUrl;
										return;
									}
								} catch {}
								bgLoadError = "图片加载失败（可能链接无效或被防盗链/CSP 拦截），建议改用本地上传";
								updateBgStatusUI?.();
							};
							if (bgImgEl.getAttribute("src") !== src) bgImgEl.src = src;
						}
					}
					markBgContainers();
					applyMessageStyle();
				}
				let updateBgStatusUI = null;
				let updateMsgPreview = null;
				let sampledBgImageRgb = null;
				function sampleImageAmbientColor(imgSource) {
					try {
						const c = document.createElement("canvas");
						c.width = c.height = 12;
						const ctx = c.getContext("2d", { willReadFrequently: true });
						ctx.drawImage(imgSource, 0, 0, 12, 12);
						const data = ctx.getImageData(0, 0, 12, 12).data;
						let r = 0, g = 0, b = 0, n = 0;
						for (let i = 0; i < data.length; i += 4) {
							if (data[i + 3] < 40) continue;
							r += data[i];
							g += data[i + 1];
							b += data[i + 2];
							n++;
						}
						if (n > 0) {
							sampledBgImageRgb = [
								Math.round(r / n),
								Math.round(g / n),
								Math.round(b / n)
							];
							return true;
						}
					} catch {}
					return false;
				}
				function getEffectiveBgContext() {
					const pageDark = document.documentElement.classList.contains("mcb-dark");
					const phyTheme = PHYCAT_THEMES.find((t) => t.id === cfg.phycatTheme) || PHYCAT_THEMES[0];
					const phyAccentRgb = hexToRgb((pageDark ? phyTheme.dark : phyTheme.light).primary, "#4d6bfe");
					let bgRgb = pageDark ? [
						18,
						20,
						28
					] : [
						248,
						250,
						252
					];
					let accentRgb = phyAccentRgb;
					if (cfg.bgMode === "preset") {
						const p = BG_PRESETS.find((x) => x.id === cfg.bgPreset) || BG_PRESETS[0];
						bgRgb = p.baseRgb || (p.tone === "dark" ? [
							16,
							22,
							38
						] : [
							235,
							240,
							252
						]);
						accentRgb = hexToRgb(p.accent, "#4d6bfe");
					} else if (cfg.bgMode === "color") {
						bgRgb = hexToRgb(cfg.bgColor, "#f6f3ec");
						accentRgb = rgbLuminance(bgRgb) < .45 ? mixRgb(bgRgb, [
							180,
							210,
							255
						], .45) : mixRgb(bgRgb, [
							60,
							90,
							160
						], .45);
					} else if (cfg.bgMode === "image") {
						if (sampledBgImageRgb) {
							bgRgb = sampledBgImageRgb;
							accentRgb = sampledBgImageRgb;
						} else bgRgb = pageDark ? [
							24,
							28,
							40
						] : [
							228,
							234,
							244
						];
					}
					const overlayPct = cfg.bgMode === "off" ? 0 : getActiveOverlay();
					if (overlayPct > 0) {
						const scrimDark = cfg.bgOverlayTone === "dark" || cfg.bgOverlayTone !== "light" && rgbLuminance(bgRgb) < .45;
						bgRgb = mixRgb(bgRgb, scrimDark ? [
							11,
							14,
							21
						] : [
							255,
							255,
							255
						], overlayPct / 100);
					}
					return {
						bgRgb,
						accentRgb,
						bgDark: rgbLuminance(bgRgb) < .45,
						pageDark
					};
				}
				function computeReadableFg(fillRgb, fillAlpha, bgRgb, pageDark) {
					const eff = mixRgb(bgRgb, fillRgb, clamp(fillAlpha, 0, 1));
					const lum = rgbLuminance(eff);
					if (!pageDark && lum < .44) return "#f8fafc";
					if (pageDark && lum > .62) return "#0f172a";
					return "";
				}
				function buildSurfaceDecoration(borderStyle, shadowStyle, surfaceDark) {
					let border = "transparent";
					if (borderStyle === "subtle") border = surfaceDark ? "rgba(255, 255, 255, 0.12)" : "rgba(15, 23, 42, 0.10)";
					else if (borderStyle === "luminous") border = surfaceDark ? "rgba(255, 255, 255, 0.18)" : "rgba(255, 255, 255, 0.62)";
					const shadows = [];
					if (shadowStyle === "soft") shadows.push(surfaceDark ? "0 8px 26px rgba(0, 0, 0, 0.28)" : "0 6px 22px rgba(15, 23, 42, 0.08)");
					else if (shadowStyle === "float") shadows.push(surfaceDark ? "0 14px 38px rgba(0, 0, 0, 0.42), 0 2px 8px rgba(0, 0, 0, 0.22)" : "0 14px 36px rgba(15, 23, 42, 0.13), 0 2px 8px rgba(15, 23, 42, 0.06)");
					if (borderStyle === "luminous") shadows.push(surfaceDark ? "inset 0 1px 0 rgba(255, 255, 255, 0.18), inset 0 0 0 0.5px rgba(255, 255, 255, 0.06)" : "inset 0 1px 0 rgba(255, 255, 255, 0.72), inset 0 0 0 0.5px rgba(15, 23, 42, 0.05)");
					return {
						border,
						shadow: shadows.length ? shadows.join(", ") : "none"
					};
				}
				function resolveMessageStyleTokens() {
					const ctx = getEffectiveBgContext();
					const isAutoPreset = cfg.msgPreset === "auto";
					const bgActiveGlass = cfg.bgMode !== "off" && !!cfg.bgGlass;
					const isTinted = cfg.msgPreset === "tinted";
					const blurPx = clamp(Number(cfg.msgBlur) || 0, 0, 32);
					const satPct = clamp(Number(cfg.msgSaturate) || 100, 100, 200);
					const radiusPx = clamp(Number(cfg.msgRadius) || 16, 6, 26);
					const backdropVal = blurPx > 0 ? `blur(${blurPx}px) saturate(${(satPct / 100).toFixed(2)})` : "none";
					const aiOn = !isAutoPreset || bgActiveGlass;
					const userOn = !isAutoPreset ? cfg.msgUserMode !== "native" : bgActiveGlass;
					const aiAlpha = clamp(Number(cfg.msgAiOpacity) || 0, 0, 100) / 100;
					let aiBg = "transparent", aiFillRgb = ctx.pageDark ? [
						20,
						24,
						34
					] : [
						255,
						255,
						255
					], aiEffectiveAlpha = aiAlpha;
					let aiTransparent = false;
					if (cfg.msgAiMode === "transparent") {
						aiTransparent = true;
						aiBg = "transparent";
						aiEffectiveAlpha = 0;
					} else if (cfg.msgAiMode === "color") {
						aiFillRgb = hexToRgb(cfg.msgAiColor, "#ffffff");
						aiBg = rgbaStr(aiFillRgb, aiAlpha);
					} else if (cfg.msgAiMode === "gradient") {
						const c1 = hexToRgb(cfg.msgAiColor, "#ffffff");
						const c2 = hexToRgb(cfg.msgAiColor2, "#eef2ff");
						aiFillRgb = mixRgb(c1, c2, .5);
						aiBg = `linear-gradient(135deg, ${rgbaStr(c1, aiAlpha)}, ${rgbaStr(c2, aiAlpha)})`;
					} else {
						const neutralBase = ctx.pageDark ? [
							18,
							22,
							32
						] : [
							255,
							255,
							255
						];
						aiFillRgb = isTinted ? mixRgb(neutralBase, ctx.bgRgb, ctx.pageDark ? .42 : .36) : neutralBase;
						aiBg = rgbaStr(aiFillRgb, aiAlpha);
					}
					const aiSurfaceDark = rgbLuminance(mixRgb(ctx.bgRgb, aiFillRgb, aiEffectiveAlpha)) < .45;
					const aiDeco = aiTransparent ? {
						border: "transparent",
						shadow: "none"
					} : buildSurfaceDecoration(cfg.msgBorder, cfg.msgShadow, aiSurfaceDark);
					const aiFg = aiOn ? computeReadableFg(aiFillRgb, aiEffectiveAlpha, ctx.bgRgb, ctx.pageDark) : "";
					const userAlpha = clamp(Number(cfg.msgUserOpacity) || 20, 10, 100) / 100;
					let userBg = "transparent", userFillRgb = ctx.accentRgb;
					if (cfg.msgUserMode === "color") {
						userFillRgb = hexToRgb(cfg.msgUserColor, "#4d6bfe");
						userBg = rgbaStr(userFillRgb, userAlpha);
					} else if (cfg.msgUserMode === "gradient") {
						const c1 = hexToRgb(cfg.msgUserColor, "#4d6bfe");
						const c2 = hexToRgb(cfg.msgUserColor2, "#8b5cf6");
						userFillRgb = mixRgb(c1, c2, .5);
						userBg = `linear-gradient(135deg, ${rgbaStr(c1, userAlpha)}, ${rgbaStr(c2, userAlpha)})`;
					} else {
						userFillRgb = isTinted ? ctx.accentRgb : mixRgb(ctx.accentRgb, ctx.pageDark ? [
							40,
							52,
							82
						] : [
							255,
							255,
							255
						], .25);
						userBg = rgbaStr(userFillRgb, userAlpha);
					}
					const userSurfaceDark = rgbLuminance(mixRgb(ctx.bgRgb, userFillRgb, userAlpha)) < .45;
					const userDeco = buildSurfaceDecoration(cfg.msgBorder, cfg.msgShadow === "none" ? "none" : "soft", userSurfaceDark);
					const userFg = userOn ? computeReadableFg(userFillRgb, userAlpha, ctx.bgRgb, ctx.pageDark) : "";
					const compAlpha = clamp(aiTransparent ? .78 : Math.max(aiAlpha + .14, .58), .45, .94);
					const compBase = aiTransparent ? ctx.bgDark ? [
						42,
						42,
						46
					] : [
						255,
						255,
						255
					] : aiFillRgb;
					const compDark = rgbLuminance(mixRgb(ctx.bgRgb, compBase, compAlpha)) < .45;
					const composerBg = rgbaStr(compBase, compAlpha);
					const compDeco = buildSurfaceDecoration(cfg.msgBorder === "none" ? "subtle" : cfg.msgBorder, cfg.msgShadow === "none" ? "soft" : cfg.msgShadow, compDark);
					const headerAlpha = clamp(compAlpha - .18, .32, .78);
					const sideAlpha = clamp(compAlpha - .08, .42, .82);
					const headerBg = rgbaStr(compBase, headerAlpha);
					const sideBg = rgbaStr(compBase, sideAlpha);
					const compFg = computeReadableFg(compBase, compAlpha, ctx.bgRgb, ctx.pageDark);
					const sideFg = computeReadableFg(compBase, sideAlpha, ctx.bgRgb, ctx.pageDark);
					const headerFg = computeReadableFg(compBase, headerAlpha, ctx.bgRgb, ctx.pageDark);
					const sideBorder = compDark ? "rgba(255, 255, 255, 0.10)" : "rgba(15, 23, 42, 0.09)";
					return {
						aiOn,
						userOn,
						aiTransparent,
						aiSurfaceDark,
						syncComposer: !!cfg.msgSyncComposer && (aiOn || userOn),
						radiusPx,
						backdropVal,
						aiBg,
						aiBackdrop: aiTransparent ? "none" : backdropVal,
						aiBorder: aiDeco.border,
						aiShadow: aiDeco.shadow,
						aiPad: aiTransparent ? "6px 2px" : "14px 18px",
						aiFg,
						userBg,
						userBackdrop: backdropVal,
						userBorder: userDeco.border,
						userShadow: userDeco.shadow,
						userFg,
						composerBg,
						composerBorder: compDeco.border,
						composerShadow: compDeco.shadow,
						headerBg,
						sideBg,
						compFg,
						sideFg,
						headerFg,
						sideBorder
					};
				}
				function applyMessageStyle() {
					const doc = document.documentElement;
					const t = resolveMessageStyleTokens();
					doc.classList.toggle("mcb-msg-ai-on", t.aiOn);
					doc.classList.toggle("mcb-msg-ai-transparent", t.aiTransparent);
					doc.classList.toggle("mcb-msg-ai-fg", t.aiOn && !!t.aiFg);
					doc.classList.toggle("mcb-msg-user-on", t.userOn);
					doc.classList.toggle("mcb-msg-user-fg", t.userOn && !!t.userFg);
					doc.classList.toggle("mcb-msg-sync-composer", t.syncComposer);
					doc.classList.toggle("mcb-comp-fg", (t.syncComposer || cfg.bgMode !== "off" && !!cfg.bgGlass) && !!t.compFg);
					doc.classList.toggle("mcb-side-fg", cfg.bgMode !== "off" && cfg.bgScope === "global" && !!t.sideFg);
					doc.classList.toggle("mcb-header-fg", (t.syncComposer || cfg.bgMode !== "off" && !!cfg.bgGlass) && !!t.headerFg);
					doc.style.setProperty("--mcb-msg-radius", `${t.radiusPx}px`);
					doc.style.setProperty("--mcb-msg-backdrop", t.backdropVal);
					doc.style.setProperty("--mcb-ai-bg", t.aiBg);
					doc.style.setProperty("--mcb-ai-backdrop", t.aiBackdrop);
					doc.style.setProperty("--mcb-ai-border", t.aiBorder);
					doc.style.setProperty("--mcb-ai-shadow", t.aiShadow);
					doc.style.setProperty("--mcb-ai-pad", t.aiPad);
					t.aiFg ? doc.style.setProperty("--mcb-ai-fg", t.aiFg) : doc.style.removeProperty("--mcb-ai-fg");
					doc.style.setProperty("--mcb-user-bg", t.userBg);
					doc.style.setProperty("--mcb-user-backdrop", t.userBackdrop);
					doc.style.setProperty("--mcb-user-border", t.userBorder);
					doc.style.setProperty("--mcb-user-shadow", t.userShadow);
					t.userFg ? doc.style.setProperty("--mcb-user-fg", t.userFg) : doc.style.removeProperty("--mcb-user-fg");
					doc.style.setProperty("--mcb-composer-bg", t.composerBg);
					doc.style.setProperty("--mcb-composer-border", t.composerBorder);
					doc.style.setProperty("--mcb-composer-shadow", t.composerShadow);
					doc.style.setProperty("--mcb-header-bg", t.headerBg);
					doc.style.setProperty("--mcb-side-bg", t.sideBg);
					doc.style.setProperty("--mcb-side-border", t.sideBorder);
					t.compFg ? doc.style.setProperty("--mcb-comp-fg", t.compFg) : doc.style.removeProperty("--mcb-comp-fg");
					t.sideFg ? doc.style.setProperty("--mcb-side-fg", t.sideFg) : doc.style.removeProperty("--mcb-side-fg");
					t.headerFg ? doc.style.setProperty("--mcb-header-fg", t.headerFg) : doc.style.removeProperty("--mcb-header-fg");
				}
				function isActionToolbarLike(el) {
					if (el.matches("[data-mcb-actions], [role=\"toolbar\"], [data-slot*=\"action\" i]")) return true;
					if (!cleanText(el) && el.querySelector("button")) {
						const r = el.getBoundingClientRect();
						if (r.height <= 46 && r.width <= 220) return true;
					}
					return false;
				}
				function findInnerMessageBubbles(row, role) {
					const rowRect = row.getBoundingClientRect();
					if (rowRect.width < 40 || rowRect.height < 18) return [];
					const rowTextLen = cleanText(row).length;
					const candidates = $$("div, section, article, button", row).filter((el) => {
						if (el.closest("#mcb-root, [data-mcb-gen], [data-mcb-actions], [role=\"toolbar\"], [data-slot*=\"action\" i]")) return false;
						if (el.closest("pre, code, table, blockquote, .katex, .MathJax, mjx-container")) return false;
						if (isActionToolbarLike(el)) return false;
						if (el.querySelector("[data-mcb-actions], [role=\"toolbar\"], [data-slot*=\"action\" i]")) return false;
						const r = el.getBoundingClientRect();
						if (r.width < 40 || r.height < 24) return false;
						if (el.tagName === "BUTTON" && (r.width < 140 || r.height < 36)) return false;
						const remembered = el.dataset.mcbNativeBubble === role;
						const cs = getComputedStyle(el);
						const rad = px(cs.borderTopLeftRadius);
						const hasRadius = remembered || Number.isFinite(rad) && rad >= 8;
						const mediaBubble = !!el.querySelector("img, video, canvas") && r.width < rowRect.width * .9 && hasRadius;
						if (!(remembered || hasPaintedBgFromStyle(cs) || mediaBubble)) return false;
						if (!hasRadius && r.width > rowRect.width * .96) return false;
						if (!remembered && role === "assistant" && rowTextLen > 24 && cleanText(el).length < 4 && !el.querySelector("img, svg, canvas, video")) return false;
						return true;
					});
					if (!candidates.length) return [];
					return candidates.filter((el) => !candidates.some((o) => o !== el && o.contains(el)));
				}
				function markMessageSurfaces() {
					const rows = $$("[data-message-role]").filter((row) => {
						if (row.closest("#mcb-root")) return false;
						const role = row.dataset.messageRole;
						if (role !== "assistant" && role !== "user") return false;
						return !row.parentElement?.closest("[data-message-role]");
					});
					for (const row of rows) {
						const role = row.dataset.messageRole;
						const rowRect = row.getBoundingClientRect();
						if (rowRect.width < 40 || rowRect.height < 18) continue;
						const rowCs = getComputedStyle(row);
						if (rowCs.display === "none" || rowCs.visibility === "hidden" || rowCs.opacity === "0") continue;
						const innerBubbles = findInnerMessageBubbles(row, role);
						const targets = innerBubbles.length ? innerBubbles : row.querySelector("[data-mcb-actions]") ? [] : [row];
						const targetSet = new Set(targets);
						for (const el of [row, ...row.querySelectorAll("[data-mcb-msg-surface], [data-mcb-msg-pad], [data-mcb-msg-inner-clear]")]) {
							if (targetSet.has(el)) continue;
							el.removeAttribute("data-mcb-msg-surface");
							el.removeAttribute("data-mcb-msg-pad");
							el.removeAttribute("data-mcb-msg-inner-clear");
						}
						if (!targets.length) continue;
						for (const target of targets) {
							target.removeAttribute("data-mcb-msg-inner-clear");
							for (const el of target.querySelectorAll("[data-mcb-msg-inner-clear]")) el.removeAttribute("data-mcb-msg-inner-clear");
							target.removeAttribute("data-mcb-msg-pad");
							if (target !== row) target.dataset.mcbNativeBubble = role;
							target.dataset.mcbMsgSurface = role;
							const cs = getComputedStyle(target);
							if (px(cs.paddingLeft) < 4 && px(cs.paddingTop) < 4) target.dataset.mcbMsgPad = "1";
							if (role === "assistant") {
								const tRect = target.getBoundingClientRect();
								if (tRect.width >= 120 && tRect.height >= 36) for (const child of target.children) {
									if (!(child instanceof Element) || child.matches("pre, code, table, blockquote, button, [role=\"toolbar\"], [data-mcb-actions]")) continue;
									const r = child.getBoundingClientRect();
									const ccs = getComputedStyle(child);
									if (r.width >= tRect.width * .9 && r.height >= tRect.height * .85 && px(ccs.borderTopWidth) === 0 && hasPaintedBgFromStyle(ccs)) child.dataset.mcbMsgInnerClear = "1";
								}
							}
						}
					}
				}
				const LOADING_SEMANTIC_SEL = "[role=\"status\"], [aria-busy=\"true\"], [data-typing], [data-loading], [data-streaming]";
				const LOADING_EXCLUDE_SEL = "#mcb-root, #mcb-bg-layer, #mcb-native-embed, pre, code, table, blockquote, button, textarea, input, select, [contenteditable=\"true\"], [role=\"button\"], [role=\"textbox\"], [data-mcb-code-toolbar], [data-mcb-actions]";
				const LOADING_TEXT_RE = /^[\s.·•…,，、。!?！？:：;；\-–—]*$/;
				const LOADING_PHRASE_RE = /^(?:loading|generating|thinking|working|please\s*wait|正在生成|正在思考|加载中|生成中|请稍候)[\s.…·•]*$/i;
				function isAnimatedDot(el) {
					const cls = typeof el.className === "string" ? el.className : "";
					return /(?:^|\s)animate-(?:bounce|pulse)(?:\s|$)/.test(cls);
				}
				function isDotCluster(el) {
					const kids = [...el.children];
					if (kids.length < 2 || kids.length > 4) return false;
					const small = kids.filter((k) => {
						const r = k.getBoundingClientRect();
						return r.width > 0 && r.width <= 12 && r.height > 0 && r.height <= 12;
					});
					if (small.length < 2) return false;
					return small.length === kids.length || isAnimatedDot(el) || kids.some(isAnimatedDot);
				}
				function findDotCluster(root) {
					for (const el of [root, ...$$("span, div, i, b, em", root)]) if (isDotCluster(el)) return el;
					return null;
				}
				function hasLoadingFrame(el) {
					const cs = getComputedStyle(el);
					const rad = px(cs.borderTopLeftRadius);
					return hasPaintedBgFromStyle(cs) || px(cs.borderTopWidth) > 0 || Number.isFinite(rad) && rad >= 8;
				}
				function pickLoadingCapsule(seed, boundary) {
					for (let cur = seed; cur && cur !== boundary; cur = cur.parentElement) {
						const r = cur.getBoundingClientRect();
						if (r.width < 8 || r.width > 220 || r.height < 8 || r.height > 64) break;
						if (hasLoadingFrame(cur)) return cur;
					}
					const r = seed.getBoundingClientRect();
					if (r.width >= 8 && r.width <= 220 && r.height >= 8 && r.height <= 64) return seed;
					return null;
				}
				function findLoadingCapsule(root) {
					const cluster = findDotCluster(root);
					if (cluster) return pickLoadingCapsule(cluster, root.parentElement);
					const fitting = [root, ...$$("div, span, section, article", root)].filter((el) => {
						const r = el.getBoundingClientRect();
						if (r.width < 8 || r.width > 220 || r.height < 8 || r.height > 64) return false;
						if (!isVisible(el)) return false;
						if (el.querySelector("p, img, video, canvas, pre, table, blockquote, button, input, textarea, select, [contenteditable=\"true\"], [role=\"button\"], [role=\"textbox\"]")) return false;
						return true;
					});
					if (!fitting.length) return null;
					const innermost = fitting.filter((el) => !fitting.some((o) => o !== el && el.contains(o)));
					const seed = innermost[innermost.length - 1];
					return seed ? pickLoadingCapsule(seed, root.parentElement) : null;
				}
				function markLoadingBubbles() {
					for (const el of $$("[data-mcb-loading-bubble]")) el.removeAttribute("data-mcb-loading-bubble");
					const scope = $("#hatch-chat-scroll") || $("[role=\"log\"]");
					if (!scope) return;
					const roots = new Set();
					for (const el of $$(LOADING_SEMANTIC_SEL, scope)) {
						if (el === scope) continue;
						if (el.closest(LOADING_EXCLUDE_SEL)) continue;
						if (!isVisible(el)) continue;
						const text = cleanText(el);
						if (text && !LOADING_TEXT_RE.test(text) && !LOADING_PHRASE_RE.test(text)) continue;
						roots.add(el);
					}
					const log = scope.matches("[role=\"log\"]") ? scope : $("[role=\"log\"]", scope) || scope;
					const rowPool = $$("[data-message-item]", scope);
					const directRows = [...log.children].filter((el) => el instanceof Element && !el.querySelector("[data-message-item]"));
					const rows = [...new Set([...rowPool.slice(-4), ...directRows.slice(-4)])];
					for (const row of rows) {
						const rowRect = row.getBoundingClientRect();
						for (const el of $$("div, span", row)) {
							if (el.closest(LOADING_EXCLUDE_SEL)) continue;
							if (el.childElementCount < 2 || el.childElementCount > 4) continue;
							const r = el.getBoundingClientRect();
							if (r.width < 8 || r.width > 220 || r.height < 8 || r.height > 64) continue;
							if (r.left > rowRect.left + Math.min(160, rowRect.width * .35)) continue;
							const text = cleanText(el);
							if (text && !LOADING_TEXT_RE.test(text) && !LOADING_PHRASE_RE.test(text)) continue;
							if (!isDotCluster(el)) continue;
							roots.add(el);
						}
					}
					for (const root of roots) {
						const capsule = findLoadingCapsule(root);
						if (!capsule || capsule === document.body || capsule === document.documentElement) continue;
						if (capsule.closest("[data-mcb-msg-surface]")) continue;
						if (capsule.querySelector("p, img, video, canvas, pre, table, blockquote, [data-mcb-msg-surface], [data-message-role], button, input, textarea, select, [contenteditable=\"true\"], [role=\"button\"], [role=\"textbox\"]")) continue;
						capsule.dataset.mcbLoadingBubble = "1";
					}
				}
				function hasDownwardIcon(el) {
					const svg = el.querySelector("svg");
					if (!svg) return false;
					const hint = [
						el.getAttribute("aria-label"),
						el.title,
						el.className,
						svg.getAttribute("class"),
						svg.getAttribute("aria-label"),
						svg.querySelector("title")?.textContent,
						...[...svg.querySelectorAll("path, polyline, line")].map((n) => `${n.getAttribute("class") || ""} ${n.getAttribute("d") || ""} ${n.getAttribute("points") || ""}`)
					].filter(Boolean).join(" ");
					return /down|arrow|chevron|bottom|向下|底部/i.test(hint);
				}
				function markFloatingChatControls() {
					for (const el of $$("[data-mcb-scroll-bottom]")) el.removeAttribute("data-mcb-scroll-bottom");
					const scope = $("#hatch-chat-scroll") || $("[role=\"log\"]");
					const composer = findComposer();
					if (!scope || !composer) return;
					const pane = findChatPane(scope);
					const anchorRect = (findComposerCard(composer, pane.rect) || composer).getBoundingClientRect();
					if (anchorRect.width < 40 || anchorRect.height < 10) return;
					const labelRe = /查看更多|跳到底部|回到底部|新消息|scroll\s*to\s*bottom|jump\s*to\s*bottom/i;
					for (const el of $$("button, [role=\"button\"], a", document)) {
						if (el.closest("#mcb-root, #mcb-bg-layer, #mcb-native-embed, [role=\"dialog\"], [role=\"alertdialog\"], [aria-modal=\"true\"], aside, nav, header")) continue;
						if (el.closest("[data-mcb-bg-card], [data-mcb-code-toolbar], [data-mcb-actions], [data-message-item], pre, code")) continue;
						if (!isVisible(el)) continue;
						const r = el.getBoundingClientRect();
						if (r.width < 18 || r.height < 18 || r.width > 220 || r.height > 72) continue;
						const label = `${cleanText(el)} ${el.getAttribute("aria-label") || ""} ${el.title || ""} ${el.querySelector("[aria-label]")?.getAttribute("aria-label") || ""}`.trim();
						const semantic = labelRe.test(label);
						const gap = anchorRect.top - r.bottom;
						const centerX = (r.left + r.right) / 2;
						const centered = Math.abs(centerX - (pane.rect.left + pane.rect.width / 2)) <= pane.rect.width * .22;
						const rightAligned = pane.rect.right - r.right <= 140 && r.left >= pane.rect.left + pane.rect.width * .45;
						const rad = px(getComputedStyle(el).borderTopLeftRadius);
						const geometric = gap >= 8 && gap <= 160 && (centered || rightAligned) && Number.isFinite(rad) && rad >= 8 && hasDownwardIcon(el);
						if (!semantic && !geometric) continue;
						el.dataset.mcbScrollBottom = "1";
					}
				}
				function applyPhycatTheme() {
					const doc = document.documentElement;
					const on = !!cfg.phycat;
					doc.classList.toggle("mcb-phycat", on);
					doc.classList.toggle("mcb-phycat-callout", on && !!cfg.phycatCallout);
					doc.classList.toggle("mcb-phycat-mark-on", on && !!cfg.phycatMark);
					doc.classList.toggle("mcb-phycat-heading", on && !!cfg.phycatHeading);
					doc.classList.toggle("mcb-phycat-wm", on && !!cfg.phycatWatermark);
					const theme = PHYCAT_THEMES.find((t) => t.id === cfg.phycatTheme) || PHYCAT_THEMES[0];
					const pal = doc.classList.contains("mcb-dark") ? theme.dark : theme.light;
					doc.style.setProperty("--phycat-primary", pal.primary);
					doc.style.setProperty("--phycat-secondary", pal.secondary);
					doc.style.setProperty("--phycat-bold", pal.bold);
					doc.style.setProperty("--phycat-grad", pal.grad);
					doc.style.setProperty("--phycat-hl", pal.primary);
				}
				const CALLOUT_HEAD_RE = /^\s*\[!([a-zA-Z0-9_-]+)\]([+-])?(?:[ \t]+([^\n]*))?/;
				const MARK_SKIP_SEL = "pre, code, kbd, samp, .katex, .MathJax, mjx-container, svg, textarea, input, select, option, button, script, style, mark, #mcb-root, [data-mcb-callout-src=\"1\"], [data-mcb-mark-delim=\"1\"]";
				const HIGHLIGHT_RE = /==([^\s=](?:[^=\n]*?[^\s=])?)==/g;
				function revertCallouts() {
					for (const bq of $$("blockquote.mcb-callout")) {
						bq.classList.remove("mcb-callout");
						bq.removeAttribute("data-mcb-callout");
						bq.removeAttribute("data-mcb-collapsed");
						bq.querySelector(":scope > .mcb-callout-title")?.remove();
						for (const el of $$("[data-mcb-callout-src=\"1\"]", bq)) if (el.tagName === "SPAN" && el.dataset.mcbCalloutWrap === "1") el.replaceWith(...el.childNodes);
						else el.removeAttribute("data-mcb-callout-src");
						bq.normalize();
					}
				}
				function enhanceCallouts() {
					if (!cfg.phycat || !cfg.phycatCallout) {
						revertCallouts();
						return;
					}
					for (const bq of $$("#hatch-chat-scroll [data-message-item] blockquote")) {
						if (bq.classList.contains("mcb-callout") || bq.closest("#mcb-root")) continue;
						const firstEl = bq.firstElementChild;
						if (!firstEl || !/^(P|DIV)$/.test(firstEl.tagName)) continue;
						let firstTextNode = null;
						for (const n of firstEl.childNodes) {
							if (n.nodeType === Node.TEXT_NODE && n.nodeValue.trim()) {
								firstTextNode = n;
								break;
							}
							if (n.nodeType === Node.ELEMENT_NODE) break;
						}
						if (!firstTextNode) continue;
						const rawStr = firstTextNode.nodeValue;
						const m = rawStr.match(CALLOUT_HEAD_RE);
						if (!m) continue;
						const rawType = m[1];
						const foldFlag = m[2] || "";
						const canonical = resolveCalloutType(rawType);
						const meta = CALLOUT_META[canonical] || CALLOUT_META.note;
						const titleFrag = document.createDocumentFragment();
						const nlIdx = rawStr.indexOf("\n");
						if (nlIdx !== -1) {
							const titleTxt = rawStr.slice(0, nlIdx).replace(CALLOUT_HEAD_RE, (_, _t, _f, t) => t || "").trim();
							if (titleTxt) titleFrag.appendChild(document.createTextNode(titleTxt));
							const restNode = firstTextNode.splitText(nlIdx + 1);
							const hiddenWrap = document.createElement("span");
							hiddenWrap.dataset.mcbCalloutSrc = "1";
							hiddenWrap.dataset.mcbCalloutWrap = "1";
							firstEl.insertBefore(hiddenWrap, firstTextNode);
							hiddenWrap.appendChild(firstTextNode);
							Boolean(restNode.nodeValue.trim() || restNode.nextSibling);
						} else {
							const nodesBeforeBr = [];
							let brNode = null;
							for (const child of [...firstEl.childNodes]) {
								if (child.nodeType === Node.ELEMENT_NODE && child.tagName === "BR") {
									brNode = child;
									break;
								}
								nodesBeforeBr.push(child);
							}
							for (const child of nodesBeforeBr) if (child === firstTextNode) {
								const cleaned = child.nodeValue.replace(/^\s*\[![a-zA-Z0-9_-]+\][+-]?[ \t]*/, "");
								if (cleaned) titleFrag.appendChild(document.createTextNode(cleaned));
							} else titleFrag.appendChild(child.cloneNode(true));
							if (brNode) {
								for (const child of nodesBeforeBr) if (child.nodeType === Node.TEXT_NODE) {
									const wrap = document.createElement("span");
									wrap.dataset.mcbCalloutSrc = "1";
									wrap.dataset.mcbCalloutWrap = "1";
									firstEl.insertBefore(wrap, child);
									wrap.appendChild(child);
								} else if (child.nodeType === Node.ELEMENT_NODE) child.dataset.mcbCalloutSrc = "1";
								brNode.dataset.mcbCalloutSrc = "1";
							} else firstEl.dataset.mcbCalloutSrc = "1";
						}
						if (!titleFrag.textContent.trim()) {
							const fallbackTitle = CALLOUT_META[rawType.toLowerCase()] ? meta.label : rawType.charAt(0).toUpperCase() + rawType.slice(1);
							titleFrag.appendChild(document.createTextNode(fallbackTitle));
						}
						const titleBar = document.createElement("div");
						titleBar.className = "mcb-callout-title";
						titleBar.setAttribute("role", "button");
						titleBar.tabIndex = 0;
						titleBar.title = "点击折叠 / 展开";
						titleBar.innerHTML = `<span class="mcb-callout-icon" aria-hidden="true">${meta.icon}</span><span class="mcb-callout-title-text"></span><span class="mcb-callout-fold" aria-hidden="true">▾</span>`;
						titleBar.querySelector(".mcb-callout-title-text").appendChild(titleFrag);
						const toggleFold = () => {
							const collapsed = bq.dataset.mcbCollapsed === "1";
							bq.dataset.mcbCollapsed = collapsed ? "0" : "1";
							titleBar.setAttribute("aria-expanded", collapsed ? "true" : "false");
						};
						titleBar.addEventListener("click", (e) => {
							if (e.target.closest("a, button")) return;
							toggleFold();
						});
						titleBar.addEventListener("keydown", (e) => {
							if (e.key === "Enter" || e.key === " ") {
								e.preventDefault();
								toggleFold();
							}
						});
						bq.classList.add("mcb-callout");
						bq.dataset.mcbCallout = canonical;
						if (foldFlag === "-") {
							bq.dataset.mcbCollapsed = "1";
							titleBar.setAttribute("aria-expanded", "false");
						} else {
							bq.dataset.mcbCollapsed = "0";
							titleBar.setAttribute("aria-expanded", "true");
						}
						bq.prepend(titleBar);
					}
				}
				function revertHighlights() {
					for (const m of $$("mark.mcb-phycat-mark[data-mcb-gen=\"1\"]")) {
						const parent = m.parentNode;
						if (!parent) continue;
						m.replaceWith(document.createTextNode(`==${m.textContent}==`));
						parent.normalize();
					}
					for (const d of $$("[data-mcb-mark-delim=\"1\"]")) {
						const parent = d.parentNode;
						if (!parent) continue;
						d.replaceWith(document.createTextNode(d.textContent));
						parent.normalize();
					}
					for (const el of $$("[data-mcb-mark-inline=\"1\"]")) {
						el.classList.remove("mcb-phycat-mark");
						el.removeAttribute("data-mcb-mark-inline");
					}
				}
				function enhanceHighlights() {
					if (!cfg.phycat || !cfg.phycatMark) {
						revertHighlights();
						return;
					}
					const msgs = $$("#hatch-chat-scroll [data-message-item]");
					for (const msg of msgs) {
						if (msg.closest("#mcb-root")) continue;
						for (const el of $$("strong, em, b, i", msg)) {
							if (el.dataset.mcbMarkInline === "1" || el.closest(MARK_SKIP_SEL)) continue;
							const prev = el.previousSibling, next = el.nextSibling;
							if (prev?.nodeType === Node.TEXT_NODE && next?.nodeType === Node.TEXT_NODE && /(?:^|[^=])==$/.test(prev.nodeValue) && /^==(?:$|[^=])/.test(next.nodeValue)) {
								const prevDelim = prev.splitText(prev.nodeValue.length - 2);
								const wrapL = document.createElement("span");
								wrapL.dataset.mcbMarkDelim = "1";
								prev.parentNode.insertBefore(wrapL, prevDelim);
								wrapL.appendChild(prevDelim);
								next.splitText(2);
								const wrapR = document.createElement("span");
								wrapR.dataset.mcbMarkDelim = "1";
								next.parentNode.insertBefore(wrapR, next);
								wrapR.appendChild(next);
								el.classList.add("mcb-phycat-mark");
								el.dataset.mcbMarkInline = "1";
							}
						}
						const textNodes = [];
						const walkText = (node) => {
							for (let cur = node.firstChild; cur; cur = cur.nextSibling) if (cur.nodeType === 3) {
								if (cur.nodeValue && cur.nodeValue.includes("==")) textNodes.push(cur);
							} else if (cur.nodeType === 1) {
								if (!cur.matches?.(MARK_SKIP_SEL)) walkText(cur);
							}
						};
						walkText(msg);
						for (const node of textNodes) {
							const text = node.nodeValue;
							HIGHLIGHT_RE.lastIndex = 0;
							if (!HIGHLIGHT_RE.test(text)) continue;
							HIGHLIGHT_RE.lastIndex = 0;
							const frag = document.createDocumentFragment();
							let last = 0, match;
							while (match = HIGHLIGHT_RE.exec(text)) {
								if (match.index > last) frag.appendChild(document.createTextNode(text.slice(last, match.index)));
								const mark = document.createElement("mark");
								mark.className = "mcb-phycat-mark";
								mark.dataset.mcbGen = "1";
								mark.textContent = match[1];
								frag.appendChild(mark);
								last = match.index + match[0].length;
							}
							if (last < text.length) frag.appendChild(document.createTextNode(text.slice(last)));
							node.parentNode?.replaceChild(frag, node);
						}
					}
				}
				function enhancePhycatContent() {
					enhanceCallouts();
					enhanceHighlights();
				}
				function syncWebFonts() {
					const urls = new Set();
					if (cfg.loadWebFont) {
						const b = FONT_PRESETS.find((p) => p.id === cfg.fontPreset);
						const m = MONO_PRESETS.find((p) => p.id === cfg.monoPreset);
						if (b?.url) urls.add(b.url);
						if (m?.url) urls.add(m.url);
					}
					for (const raw of String(cfg.customFontUrl || "").split(/[\n,]+/)) {
						const u = raw.trim();
						if (/^https?:\/\/\S+$/i.test(u)) urls.add(u);
					}
					const existing = new Map($$("link[data-mcb-font-link]", document.head).map((el) => [el.dataset.mcbFontLink, el]));
					for (const [u, el] of existing) if (!urls.has(u)) el.remove();
					for (const u of urls) {
						if (existing.has(u)) continue;
						const link = document.createElement("link");
						link.rel = "stylesheet";
						link.href = u;
						link.dataset.mcbFontLink = u;
						document.head.appendChild(link);
					}
				}
				function applyAppearance() {
					try {
						hooks.onAppearance?.();
					} catch {}
					const doc = document.documentElement;
					doc.style.setProperty("--mcb-width", `${cfg.width}px`);
					doc.classList.toggle("mcb-bubbles", !!cfg.bubbles);
					doc.classList.toggle("mcb-polish", !!cfg.polish);
					const bf = resolveBodyFont(), mf = resolveMonoFont();
					doc.classList.toggle("mcb-font-body-on", !!bf);
					doc.classList.toggle("mcb-font-mono-on", !!mf);
					doc.classList.toggle("mcb-font-scope-chat", cfg.fontScope !== "global");
					doc.classList.toggle("mcb-font-scope-global", cfg.fontScope === "global");
					bf ? doc.style.setProperty("--mcb-font-body", bf) : doc.style.removeProperty("--mcb-font-body");
					mf ? doc.style.setProperty("--mcb-font-mono", mf) : doc.style.removeProperty("--mcb-font-mono");
					const hasSize = Number(cfg.fontSize) >= 13;
					doc.classList.toggle("mcb-font-size-on", hasSize);
					hasSize ? doc.style.setProperty("--mcb-font-size", `${cfg.fontSize}px`) : doc.style.removeProperty("--mcb-font-size");
					const hasLH = Number(cfg.lineHeight) >= 1.4;
					doc.classList.toggle("mcb-line-height-on", hasLH);
					hasLH ? doc.style.setProperty("--mcb-line-height", String(cfg.lineHeight)) : doc.style.removeProperty("--mcb-line-height");
					const hasLS = Number(cfg.letterSpacing) > 0;
					doc.classList.toggle("mcb-letter-spacing-on", hasLS);
					hasLS ? doc.style.setProperty("--mcb-letter-spacing", `${cfg.letterSpacing}em`) : doc.style.removeProperty("--mcb-letter-spacing");
					safeRun("syncWebFonts", syncWebFonts);
					safeRun("applyPhycatTheme", applyPhycatTheme);
					safeRun("applyBackground", applyBackground);
					safeRun("applyMessageStyle", applyMessageStyle);
					safeRun("markMessageSurfaces", markMessageSurfaces);
					safeRun("enhancePhycatContent", enhancePhycatContent);
				}
				let cachedNativeDark = null;
				safeRun("probeNativeDark", () => {
					const doc = document.documentElement;
					const rawBg = getComputedStyle(document.body || doc).backgroundColor;
					const rawDocBg = getComputedStyle(doc).backgroundColor;
					const m = (rawBg || "").match(/^rgba?\(([^)]+)\)$/) || (rawDocBg || "").match(/^rgba?\(([^)]+)\)$/);
					if (m) {
						const [r, g, b, a = 1] = m[1].split(",").map(parseFloat);
						if (a >= .1) cachedNativeDark = (.2126 * r + .7152 * g + .0722 * b) / 255 < .42;
					}
				});
				function findComposer() {
					const cands = $$("textarea, [contenteditable=\"true\"], [role=\"textbox\"]").filter(isVisible).filter((el) => !el.closest("#mcb-root"));
					if (!cands.length) return null;
					return cands.sort((a, b) => {
						const score = (r) => (r.top > innerHeight * .45 ? 1e4 : 0) + r.width;
						return score(b.getBoundingClientRect()) - score(a.getBoundingClientRect());
					})[0];
				}
				function findScrollContainer() {
					const exact = document.getElementById("hatch-chat-scroll");
					if (exact) return exact;
					const log = findMessageLog();
					for (let cur = log; cur && cur !== document.body; cur = cur.parentElement) if (/(auto|scroll)/.test(getComputedStyle(cur).overflowY) && isVisible(cur)) return cur;
					let best = null, bestArea = 0;
					for (const el of $$("main, section, div")) {
						if (el.closest("#mcb-root")) continue;
						if (!/(auto|scroll)/.test(getComputedStyle(el).overflowY)) continue;
						if (el.scrollHeight <= el.clientHeight + 40) continue;
						const r = el.getBoundingClientRect();
						if (r.width < 420 || r.height < 300) continue;
						if (r.width * r.height > bestArea) {
							bestArea = r.width * r.height;
							best = el;
						}
					}
					if (best) return best;
					const anchor = $("[data-hatch-chat-column]") || $("[role=\"log\"]");
					if (anchor) for (let cur = anchor.parentElement, d = 0; cur && cur !== document.body && d < 8; cur = cur.parentElement, d++) {
						if (cur.closest("#mcb-root")) break;
						const r = cur.getBoundingClientRect();
						if (r.width >= 420 && r.height >= 300 && /(auto|scroll)/.test(getComputedStyle(cur).overflowY)) return cur;
					}
					return null;
				}
				const isCenteredColumn = (el) => {
					const r = el.getBoundingClientRect();
					return r.width >= 520 && r.width <= 1040 && Math.abs(r.left + r.width / 2 - innerWidth / 2) < innerWidth * .2;
				};
				const markWide = (el, kind) => {
					if (el && el !== document.body && el !== document.documentElement && !el.closest("#mcb-root") && !el.dataset.mcbWide) el.dataset.mcbWide = kind;
				};
				function widenFromAncestors(startEl) {
					for (let depth = 0, el = startEl; el && depth < 14; depth++, el = el.parentElement) {
						if (el === document.body || el === document.documentElement) break;
						const cs = getComputedStyle(el), maxW = px(cs.maxWidth), r = el.getBoundingClientRect();
						if (Number.isFinite(maxW) && maxW >= 520 && maxW <= 1040 && isCenteredColumn(el)) markWide(el, "max");
						else if (depth >= 1 && r.width >= 560 && r.width <= 980 && isCenteredColumn(el) && el.parentElement && el.parentElement.getBoundingClientRect().width > r.width + 120 && cs.position !== "fixed") markWide(el, "width");
					}
				}
				let observedScrollEl = null;
				const scrollRO = typeof ResizeObserver === "function" ? new ResizeObserver(() => updateAvailableWidth(observedScrollEl)) : null;
				function updateAvailableWidth(scrollEl) {
					if (!scrollEl) return;
					const width = scrollEl.clientWidth || Math.floor(scrollEl.getBoundingClientRect().width);
					if (width > 0) document.documentElement.style.setProperty("--mcb-available", `max(0px, calc(${width}px - var(--mcb-timeline-reserve, 36px)))`);
					updateBgBounds(scrollEl);
				}
				function discoverAndWiden() {
					const scrollEl = findScrollContainer();
					if (scrollEl) {
						updateAvailableWidth(scrollEl);
						if (scrollRO && observedScrollEl !== scrollEl) {
							if (observedScrollEl) scrollRO.unobserve(observedScrollEl);
							observedScrollEl = scrollEl;
							scrollRO.observe(scrollEl);
						}
					}
					const columns = $$("[data-hatch-chat-column]");
					if (columns.length) {
						columns.forEach((el) => markWide(el, "max"));
						return findComposer();
					}
					const composer = findComposer();
					if (composer) widenFromAncestors(composer);
					for (const el of $$("div, section, article", $("main") || document.body)) {
						if (el.closest("#mcb-root, [role=\"dialog\"], nav, aside, header, footer")) continue;
						const maxW = px(getComputedStyle(el).maxWidth);
						if (Number.isFinite(maxW) && maxW >= 520 && maxW <= 1040 && isVisible(el) && isCenteredColumn(el) && el.getBoundingClientRect().height >= 60) markWide(el, "max");
					}
					return composer;
				}
				const EXPLICIT_USER_SELECTORS = [
					"[data-message-item][data-message-role=\"user\"]",
					"[data-message-role=\"user\"]",
					"[data-message-author-role=\"user\"]",
					"[data-role=\"user\"]",
					"[data-author=\"user\"]",
					"[data-sender=\"user\"]",
					"[data-testid*=\"user-message\" i]",
					"[data-testid*=\"user_message\" i]",
					"[class*=\"user-message\" i]",
					"[class*=\"userMessage\" i]",
					"[aria-label*=\"You said\" i]",
					"[aria-label*=\"你的消息\"]"
				];
				const dedupeNested = (els) => {
					const sorted = [...new Set(els)].filter(Boolean);
					return sorted.filter((el) => !sorted.some((o) => o !== el && o.contains(el) && cleanText(o) === cleanText(el)));
				};
				function hasPaintedBackground(el) {
					const cs = getComputedStyle(el);
					if (cs.backgroundImage && cs.backgroundImage !== "none") return true;
					const bg = (cs.backgroundColor || "").trim();
					if (!bg || bg === "transparent") return false;
					const rgba = bg.match(/^rgba\(([^)]+)\)$/);
					if (rgba) {
						const p = rgba[1].split(",").map(parseFloat);
						return (p.length === 4 ? p[3] : 1) >= .04;
					}
					const slash = bg.match(/\/\s*([\d.]+)(%?)\s*\)$/);
					if (slash) return parseFloat(slash[1]) / (slash[2] === "%" ? 100 : 1) >= .04;
					return true;
				}
				function isUserBubble(el, rowRect) {
					if (el.closest("#mcb-root, [data-mcb-gen], nav, aside, header, [role=\"dialog\"]") || el.matches("pre, code, table")) return false;
					if (el.querySelector("textarea, [contenteditable=\"true\"], [role=\"textbox\"]")) return false;
					const text = cleanText(el);
					if (!text || text.length > 8e3) return false;
					const r = el.getBoundingClientRect();
					if (r.width < 36 || r.height < 22 || r.height > 720 || r.width > rowRect.width * .94) return false;
					const radius = px(getComputedStyle(el).borderTopLeftRadius);
					if (!Number.isFinite(radius) || radius < 10 || !hasPaintedBackground(el)) return false;
					return rowRect.right - r.right <= 64 && (r.left - rowRect.left >= 32 || r.width <= rowRect.width * .72);
				}
				const findMessageLog = () => $("#hatch-chat-scroll [role=\"log\"]") || $("[data-hatch-chat-column][role=\"log\"]") || $("[role=\"log\"]");
				function messagePreview(el) {
					let raw = cleanText(el.querySelector?.("[data-message-accessibility-surrogate]"));
					if (!raw && el.querySelector(".mcb-code-bar")) {
						const copy = el.cloneNode(true);
						for (const bar of copy.querySelectorAll(".mcb-code-bar")) bar.remove();
						raw = cleanText(copy);
					} else if (!raw) raw = cleanText(el);
					return raw.replace(/^(用户消息|助手消息|你|You)\s*[:：]\s*/i, "").trim();
				}
				function findUserMessages(scrollEl) {
					const chat = scrollEl || findMessageLog() || document;
					for (const sel of EXPLICIT_USER_SELECTORS) {
						const hits = $$(sel, chat).filter((el) => !el.closest("#mcb-root, #mcb-native-embed, [data-hatch-status-panel-surface]") && (messagePreview(el) || el.dataset.messageId));
						if (hits.length) return {
							messages: dedupeNested(hits),
							via: sel
						};
					}
					const logEl = scrollEl?.querySelector("[role=\"log\"]") || (!scrollEl ? findMessageLog() : null);
					if (logEl) {
						const bubbles = [];
						for (const row of logEl.children) {
							if (!(row instanceof Element) || row.closest("#mcb-root")) continue;
							const rowText = cleanText(row), rowRect = row.getBoundingClientRect();
							if (!rowText || rowRect.width < 200) continue;
							const cands = [row, ...$$("div, article, section, p", row)].filter((el) => isUserBubble(el, rowRect)).filter((el) => cleanText(el).length >= Math.min(rowText.length * .55, rowText.length - 24));
							if (!cands.length) continue;
							const outer = cands.filter((el) => !cands.some((o) => o !== el && o.contains(el)));
							outer.sort((a, b) => cleanText(b).length - cleanText(a).length);
							bubbles.push(outer[0]);
						}
						if (bubbles.length) return {
							messages: bubbles,
							via: "hatch-log-bubble"
						};
					}
					const scope = logEl || scrollEl || $("main") || document.body;
					const scopeRect = scope.getBoundingClientRect();
					const composer = findComposer();
					const composerTop = composer ? composer.getBoundingClientRect().top : 1e400;
					const cands = $$("div, p, article, section", scope).filter((el) => {
						const r = el.getBoundingClientRect();
						return !(r.bottom > composerTop + 4 && r.top > innerHeight * .6) && isUserBubble(el, scopeRect);
					});
					const outer = cands.filter((el) => !cands.some((o) => o !== el && o.contains(el)));
					outer.sort((a, b) => a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1);
					return {
						messages: outer,
						via: "heuristic-bubble"
					};
				}
				const renderOptions = (list) => list.map((p) => `<option value="${p.id}">${p.label}</option>`).join("");
				const root = document.createElement("div");
				root.id = "mcb-root";
				root.innerHTML = `
    <button id="mcb-fab" type="button" title="Muse 美化设置（Alt+W 宽度 · Alt+T 目录 · Alt+F 字体 · Alt+B 背景 · Alt+M 消息 · Alt+P Phycat）" aria-label="Muse 美化设置">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true">
        <path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2.4" fill="currentColor" stroke="none"/><circle cx="9" cy="17" r="2.4" fill="currentColor" stroke="none"/>
      </svg><span id="mcb-fab-label"></span>
    </button>

    <div id="mcb-settings" hidden>
      <div class="mcb-head">
        <div class="mcb-head-title"><strong>Muse 美化</strong><span>v${version}</span></div>
        <button id="mcb-close" type="button" aria-label="关闭设置">×</button>
      </div>
      <div class="mcb-tabs" role="tablist">
        <button class="mcb-tab mcb-tab-active" data-tab="layout" type="button" role="tab">布局</button>
        <button class="mcb-tab" data-tab="font" type="button" role="tab">字体</button>
        <button class="mcb-tab" data-tab="bg" type="button" role="tab">背景</button>
        <button class="mcb-tab" data-tab="msg" type="button" role="tab">消息</button>
        <button class="mcb-tab" data-tab="phycat" type="button" role="tab">Phycat</button>
      </div>
      <div class="mcb-body">
        <div class="mcb-pane" data-pane="layout">
          <div class="mcb-col">
            <div class="mcb-col-head"><span>聊天列宽度</span><span class="mcb-badge" id="mcb-width-val"></span></div>
            <input id="mcb-width-range" type="range" min="820" max="${MAX_WIDTH}" step="20">
            <div class="mcb-chips" id="mcb-width-chips">
              ${WIDTH_PRESETS.map((w) => `<button class="mcb-chip" type="button" data-w="${w}">${w}</button>`).join("")}
            </div>
          </div>
          <div class="mcb-row"><label for="mcb-timeline-toggle">显示提问目录</label><input id="mcb-timeline-toggle" type="checkbox"></div>
          <div class="mcb-row"><label for="mcb-bubbles-toggle">两侧对话布局</label><input id="mcb-bubbles-toggle" type="checkbox"></div>
          <div class="mcb-row"><label for="mcb-polish-toggle">阅读排版与视觉增强</label><input id="mcb-polish-toggle" type="checkbox"></div>
          <div class="mcb-row">
            <button class="mcb-btn" id="mcb-diag" type="button">复制诊断信息</button>
            <button class="mcb-btn" id="mcb-reset" type="button">全部恢复默认</button>
          </div>
          <div class="mcb-hint"><kbd>Alt</kbd>+<kbd>W</kbd> 宽度 · <kbd>Alt</kbd>+<kbd>T</kbd> 目录 · <kbd>Alt</kbd>+<kbd>F</kbd> 字体 · <kbd>Alt</kbd>+<kbd>B</kbd> 背景 · <kbd>Alt</kbd>+<kbd>M</kbd> 消息 · <kbd>Alt</kbd>+<kbd>P</kbd> Phycat</div>
        </div>

        <div class="mcb-pane" data-pane="font" hidden>
          <div class="mcb-preview" aria-label="字体实时预览">
            <div class="mcb-preview-text" id="mcb-preview-text">落霞与孤鹜齐飞，Muse 排版预览 12345</div>
            <div class="mcb-preview-code" id="mcb-preview-code">const muse = () =&gt; "0O 1lI != ===";</div>
          </div>
          <div class="mcb-col">
            <label for="mcb-font-preset">正文字体</label>
            <select id="mcb-font-preset">${renderOptions(FONT_PRESETS)}</select>
          </div>
          <div class="mcb-col" id="mcb-custom-font-wrap" hidden>
            <label for="mcb-custom-font">自定义正文字体名（逗号分隔）</label>
            <input id="mcb-custom-font" type="text" placeholder="如：LXGW WenKai, 得意黑, PingFang SC">
          </div>
          <div class="mcb-col">
            <label for="mcb-mono-preset">代码 / 等宽字体</label>
            <select id="mcb-mono-preset">${renderOptions(MONO_PRESETS)}</select>
          </div>
          <div class="mcb-col" id="mcb-custom-mono-wrap" hidden>
            <label for="mcb-custom-mono">自定义代码字体名（逗号分隔）</label>
            <input id="mcb-custom-mono" type="text" placeholder="如：Maple Mono NF CN, JetBrains Mono">
          </div>
          <div class="mcb-row">
            <span>作用范围</span>
            <div class="mcb-seg" id="mcb-scope-seg">
              <button type="button" data-scope="chat">仅聊天区</button>
              <button type="button" data-scope="global">全局页面</button>
            </div>
          </div>
          <div class="mcb-col">
            <div class="mcb-col-head"><span>正文字号</span><span class="mcb-badge" id="mcb-fontsize-val">默认</span></div>
            <input id="mcb-fontsize-range" type="range" min="12.5" max="20" step="0.5">
          </div>
          <div class="mcb-col">
            <div class="mcb-col-head"><span>正文行高</span><span class="mcb-badge" id="mcb-lh-val">默认</span></div>
            <input id="mcb-lh-range" type="range" min="1.35" max="2.1" step="0.05">
          </div>
          <div class="mcb-col">
            <div class="mcb-col-head"><span>字间距</span><span class="mcb-badge" id="mcb-ls-val">默认</span></div>
            <input id="mcb-ls-range" type="range" min="0" max="0.08" step="0.01">
          </div>
          <div class="mcb-row"><label for="mcb-webfont-toggle">自动加载在线 WebFont</label><input id="mcb-webfont-toggle" type="checkbox"></div>
          <details>
            <summary>自定义在线字体 CSS 链接（可选）</summary>
            <div class="mcb-col">
              <textarea id="mcb-font-url" placeholder="粘贴 Google Fonts 或中文网字计划 CSS 链接，每行一个"></textarea>
            </div>
          </details>
          <div class="mcb-row" style="margin-top:11px;">
            <button class="mcb-btn" id="mcb-font-reset" type="button" style="width:100%;">重置字体设置</button>
          </div>
          <div class="mcb-hint">滑块拉至最左端恢复「网站默认」；本机已装字体零延迟生效。</div>
        </div>

        <div class="mcb-pane" data-pane="bg" hidden>
          <div class="mcb-bg-preview" aria-label="背景实时预览">
            <div class="mcb-bg-preview-media" id="mcb-bg-preview-media"></div>
            <div class="mcb-bg-preview-scrim" id="mcb-bg-preview-scrim"></div>
            <div class="mcb-bg-preview-card" id="mcb-bg-preview-card">Muse 背景与文字对比预览</div>
          </div>
          <div class="mcb-col">
            <div class="mcb-seg mcb-seg-4" id="mcb-bg-mode-seg">
              <button type="button" data-bg-mode="off">关闭</button>
              <button type="button" data-bg-mode="preset">渐变</button>
              <button type="button" data-bg-mode="color">纯色</button>
              <button type="button" data-bg-mode="image">图片</button>
            </div>
          </div>

          <div id="mcb-bg-preset-wrap" class="mcb-col" hidden>
            <label>精选渐变预设</label>
            <div class="mcb-bg-grid" id="mcb-bg-grid">
              ${BG_PRESETS.map((p) => `<button class="mcb-bg-tile" type="button" data-bg-preset="${p.id}" title="${p.label}" style="background:${p.css}"><span>${p.label}</span></button>`).join("")}
            </div>
          </div>

          <div id="mcb-bg-color-wrap" class="mcb-col" hidden>
            <label for="mcb-bg-color-hex">自定义背景颜色</label>
            <div class="mcb-color-row">
              <input id="mcb-bg-color-picker" type="color" aria-label="选择背景色">
              <input id="mcb-bg-color-hex" type="text" placeholder="#f6f3ec" maxlength="9">
            </div>
            <div class="mcb-swatches" id="mcb-bg-swatches">
              ${BG_COLOR_SWATCHES.map((s) => `<button class="mcb-swatch" type="button" data-swatch="${s.hex}" title="${s.label} (${s.hex})" style="background:${s.hex}"></button>`).join("")}
            </div>
          </div>

          <div id="mcb-bg-image-wrap" class="mcb-col" hidden>
            <label for="mcb-bg-url">图片链接（HTTPS URL）</label>
            <input id="mcb-bg-url" type="text" placeholder="粘贴图片直链 https://... 或下方本地上传">
            <div class="mcb-file-row">
              <button class="mcb-btn" id="mcb-bg-upload-btn" type="button">上传本地图片</button>
              <button class="mcb-btn" id="mcb-bg-clear-local" type="button" hidden>清除本地图</button>
              <input id="mcb-bg-file" type="file" accept="image/*" hidden>
            </div>
            <div class="mcb-bg-status" id="mcb-bg-status"></div>
            <div class="mcb-row">
              <span>填充方式</span>
              <div class="mcb-seg" id="mcb-bg-fit-seg">
                <button type="button" data-fit="cover">铺满</button>
                <button type="button" data-fit="contain">完整</button>
                <button type="button" data-fit="tile">平铺</button>
              </div>
            </div>
            <div class="mcb-row">
              <span>图片对齐</span>
              <div class="mcb-seg" id="mcb-bg-pos-seg">
                <button type="button" data-pos="top">顶部</button>
                <button type="button" data-pos="center">居中</button>
                <button type="button" data-pos="bottom">底部</button>
              </div>
            </div>
          </div>

          <div id="mcb-bg-controls" hidden>
            <div class="mcb-row">
              <span>作用范围</span>
              <div class="mcb-seg" id="mcb-bg-scope-seg">
                <button type="button" data-bg-scope="chat">仅聊天区</button>
                <button type="button" data-bg-scope="global">全局页面</button>
              </div>
            </div>
            <div class="mcb-col">
              <div class="mcb-col-head"><span>阅读遮罩浓度</span><span class="mcb-badge" id="mcb-bg-overlay-val">0%</span></div>
              <input id="mcb-bg-overlay-range" type="range" min="0" max="90" step="5">
            </div>
            <div class="mcb-row">
              <span>遮罩色调</span>
              <div class="mcb-seg" id="mcb-bg-tone-seg">
                <button type="button" data-tone="auto">自动</button>
                <button type="button" data-tone="light">柔白</button>
                <button type="button" data-tone="dark">暗幕</button>
              </div>
            </div>
            <div class="mcb-col">
              <div class="mcb-col-head"><span>背景模糊</span><span class="mcb-badge" id="mcb-bg-blur-val">0px</span></div>
              <input id="mcb-bg-blur-range" type="range" min="0" max="24" step="1">
            </div>
            <div class="mcb-row"><label for="mcb-bg-glass-toggle">消息与输入区毛玻璃卡片</label><input id="mcb-bg-glass-toggle" type="checkbox"></div>
            <button class="mcb-link-btn" id="mcb-goto-msg" type="button">自定义消息框颜色、透明度与毛玻璃质感 →</button>
          </div>

          <div class="mcb-row" style="margin-top:11px;">
            <button class="mcb-btn" id="mcb-bg-reset" type="button" style="width:100%;">重置背景设置</button>
          </div>
          <div class="mcb-hint">本地图片存于浏览器 IndexedDB，不占 localStorage 配额；推荐调高遮罩或开启毛玻璃保证阅读清晰。</div>
        </div>

        <div class="mcb-pane" data-pane="msg" hidden>
          <div class="mcb-msg-preview" aria-label="消息框与背景联动实时预览">
            <div class="mcb-msg-pv-bg" id="mcb-msg-pv-bg"></div>
            <div class="mcb-msg-pv-scrim" id="mcb-msg-pv-scrim"></div>
            <div class="mcb-msg-pv-row is-user"><div class="mcb-msg-pv-bubble" id="mcb-msg-pv-user">帮我调一个通透的毛玻璃消息框 ✨</div></div>
            <div class="mcb-msg-pv-row is-ai"><div class="mcb-msg-pv-bubble" id="mcb-msg-pv-ai">已联动当前背景：支持独立配色、渐变、透明度与高光边框。</div></div>
          </div>

          <div class="mcb-col">
            <label>气泡质感（保留当前主题配色）</label>
            <div class="mcb-msg-grid" id="mcb-msg-presets">
              ${MSG_PRESETS.map((p) => `<button class="mcb-msg-preset" type="button" data-msg-preset="${p.id}" title="${p.desc}"><b>${p.label}</b><small>${p.desc}</small></button>`).join("")}
            </div>
          </div>

          <div class="mcb-msg-sec">
            <div class="mcb-msg-sec-title"><span>AI 回复消息框</span></div>
            <div class="mcb-seg mcb-seg-4" id="mcb-msg-ai-mode">
              <button type="button" data-ai-mode="auto">随背景</button>
              <button type="button" data-ai-mode="color">纯色</button>
              <button type="button" data-ai-mode="gradient">渐变</button>
              <button type="button" data-ai-mode="transparent">无框</button>
            </div>
            <div id="mcb-msg-ai-color-wrap" class="mcb-col" hidden>
              <div class="mcb-color-pair">
                <div class="mcb-color-mini">
                  <input id="mcb-msg-ai-picker" type="color" aria-label="AI 消息框主色">
                  <input id="mcb-msg-ai-hex" type="text" placeholder="#ffffff" maxlength="9">
                </div>
                <div class="mcb-color-mini" id="mcb-msg-ai-color2-wrap" hidden>
                  <input id="mcb-msg-ai-picker2" type="color" aria-label="AI 消息框渐变尾色">
                  <input id="mcb-msg-ai-hex2" type="text" placeholder="#eef2ff" maxlength="9">
                </div>
              </div>
              <div class="mcb-swatches" id="mcb-msg-ai-swatches">
                ${MSG_AI_SWATCHES.map((s) => `<button class="mcb-swatch" type="button" data-ai-swatch="${s.hex}" title="${s.label} (${s.hex})" style="background:${s.hex}"></button>`).join("")}
              </div>
            </div>
            <div id="mcb-msg-ai-op-wrap" class="mcb-col">
              <div class="mcb-col-head"><span>AI 框不透明度</span><span class="mcb-badge" id="mcb-msg-ai-op-val">64%</span></div>
              <input id="mcb-msg-ai-op" type="range" min="0" max="100" step="2">
            </div>
          </div>

          <div class="mcb-msg-sec">
            <div class="mcb-msg-sec-title"><span>我的提问气泡</span></div>
            <div class="mcb-seg mcb-seg-4" id="mcb-msg-user-mode">
              <button type="button" data-user-mode="auto">随主题</button>
              <button type="button" data-user-mode="color">纯色</button>
              <button type="button" data-user-mode="gradient">渐变</button>
              <button type="button" data-user-mode="native">原生</button>
            </div>
            <div id="mcb-msg-user-color-wrap" class="mcb-col" hidden>
              <div class="mcb-color-pair">
                <div class="mcb-color-mini">
                  <input id="mcb-msg-user-picker" type="color" aria-label="用户气泡主色">
                  <input id="mcb-msg-user-hex" type="text" placeholder="#4d6bfe" maxlength="9">
                </div>
                <div class="mcb-color-mini" id="mcb-msg-user-color2-wrap" hidden>
                  <input id="mcb-msg-user-picker2" type="color" aria-label="用户气泡渐变尾色">
                  <input id="mcb-msg-user-hex2" type="text" placeholder="#8b5cf6" maxlength="9">
                </div>
              </div>
              <div class="mcb-swatches" id="mcb-msg-user-swatches">
                ${MSG_USER_SWATCHES.map((s) => `<button class="mcb-swatch" type="button" data-user-swatch="${s.hex}" title="${s.label} (${s.hex})" style="background:${s.hex}"></button>`).join("")}
              </div>
            </div>
            <div id="mcb-msg-user-op-wrap" class="mcb-col">
              <div class="mcb-col-head"><span>提问气泡不透明度</span><span class="mcb-badge" id="mcb-msg-user-op-val">22%</span></div>
              <input id="mcb-msg-user-op" type="range" min="10" max="100" step="2">
            </div>
          </div>

          <div class="mcb-msg-sec">
            <div class="mcb-msg-sec-title"><span>毛玻璃材质与立体感</span></div>
            <div class="mcb-col">
              <div class="mcb-col-head"><span>毛玻璃模糊度</span><span class="mcb-badge" id="mcb-msg-blur-val">16px</span></div>
              <input id="mcb-msg-blur" type="range" min="0" max="32" step="1">
            </div>
            <div class="mcb-col">
              <div class="mcb-col-head"><span>背景透色饱和度</span><span class="mcb-badge" id="mcb-msg-sat-val">145%</span></div>
              <input id="mcb-msg-sat" type="range" min="100" max="200" step="5">
            </div>
            <div class="mcb-col">
              <div class="mcb-col-head"><span>消息框圆角</span><span class="mcb-badge" id="mcb-msg-rad-val">16px</span></div>
              <input id="mcb-msg-rad" type="range" min="6" max="26" step="1">
            </div>
            <div class="mcb-row">
              <span>玻璃边框</span>
              <div class="mcb-seg" id="mcb-msg-border-seg">
                <button type="button" data-border="none">无</button>
                <button type="button" data-border="subtle">细边</button>
                <button type="button" data-border="luminous">高光</button>
              </div>
            </div>
            <div class="mcb-row">
              <span>悬浮阴影</span>
              <div class="mcb-seg" id="mcb-msg-shadow-seg">
                <button type="button" data-shadow="none">无</button>
                <button type="button" data-shadow="soft">柔和</button>
                <button type="button" data-shadow="float">立体</button>
              </div>
            </div>
            <div class="mcb-row"><label for="mcb-msg-sync-composer">输入框与顶栏同步毛玻璃</label><input id="mcb-msg-sync-composer" type="checkbox"></div>
          </div>

          <div class="mcb-row" style="margin-top:11px;">
            <button class="mcb-btn" id="mcb-msg-reset" type="button" style="width:100%;">重置消息框设置</button>
          </div>
          <div class="mcb-hint">文字颜色会随背景与气泡亮度自动保持高对比度；「随背景色」可自动提取渐变/纯色/上传壁纸的主色调。</div>
        </div>

        <div class="mcb-pane" data-pane="phycat" hidden>
          <div class="mcb-phy-preview" aria-label="Phycat 渲染效果预览">
            <div class="mcb-phy-pv-h2">Phycat 二级胶囊标题</div>
            <div class="mcb-phy-pv-line">支持 <span class="mcb-phy-pv-bold">强调色加粗</span>、<span class="mcb-phy-pv-mark">==荧光高亮==</span> 与 <span class="mcb-phy-pv-em">波浪斜体</span></div>
            <div class="mcb-phy-pv-co"><b>💡 Tip 提示框</b>：自动解析 &gt; [!type] 与 +/- 折叠</div>
          </div>
          <div class="mcb-row"><label for="mcb-phy-toggle">启用 Phycat Markdown 风格</label><input id="mcb-phy-toggle" type="checkbox"></div>
          <div id="mcb-phy-controls">
            <div class="mcb-col">
              <label>主题配色方案</label>
              <div class="mcb-phy-grid" id="mcb-phy-themes">
                ${PHYCAT_THEMES.map((t) => `<button class="mcb-phy-chip" type="button" data-phy-theme="${t.id}"><span class="mcb-phy-dot" style="background:${t.light.grad}"></span><span>${t.label}</span></button>`).join("")}
              </div>
            </div>
            <div class="mcb-row"><label for="mcb-phy-callout">解析 Callout 提示框（&gt; [!type]）</label><input id="mcb-phy-callout" type="checkbox"></div>
            <div class="mcb-row"><label for="mcb-phy-mark">强调色加粗与 ==高亮== 解析</label><input id="mcb-phy-mark" type="checkbox"></div>
            <div class="mcb-row"><label for="mcb-phy-heading">胶囊标题与菱形分割线装饰</label><input id="mcb-phy-heading" type="checkbox"></div>
            <div class="mcb-row"><label for="mcb-phy-wm">Callout 角落水印图标</label><input id="mcb-phy-wm" type="checkbox"></div>
          </div>
          <div class="mcb-row" style="margin-top:11px;">
            <button class="mcb-btn" id="mcb-phy-reset" type="button" style="width:100%;">重置 Phycat 设置</button>
          </div>
          <div class="mcb-hint">参考 obsidian-theme-phycat / typora-theme-phycat；支持 note / tip / warning / important / caution / danger / bug / success / question / abstract / example / quote / info / todo / failure 及折叠语法。</div>
        </div>
      </div>
    </div>`;
				document.body.appendChild(root);
				const settingsEl = $("#mcb-settings", root);
				function getChat() {
					const scroll = findScrollContainer();
					const { messages, via } = findUserMessages(scroll);
					return {
						scroll,
						via,
						questions: messages.map((element) => ({
							element,
							text: messagePreview(element) || "图片或附件"
						}))
					};
				}
				let colorProbeCtx = null;
				function colorLuminance(colorStr) {
					if (!colorStr || colorStr === "transparent") return null;
					const m = colorStr.match(/^rgba?\(([^)]+)\)$/);
					if (m) {
						const [r, g, b, a = 1] = m[1].split(",").map(parseFloat);
						return a < .1 ? null : (.2126 * r + .7152 * g + .0722 * b) / 255;
					}
					try {
						if (!colorProbeCtx) {
							const c = document.createElement("canvas");
							c.width = c.height = 1;
							colorProbeCtx = c.getContext("2d", { willReadFrequently: true });
						}
						colorProbeCtx.clearRect(0, 0, 1, 1);
						colorProbeCtx.fillStyle = colorStr;
						colorProbeCtx.fillRect(0, 0, 1, 1);
						const [r, g, b, a] = colorProbeCtx.getImageData(0, 0, 1, 1).data;
						return a < 25 ? null : (.2126 * r + .7152 * g + .0722 * b) / 255;
					} catch {
						return null;
					}
				}
				let syncingTheme = false;
				function syncTheme() {
					if (syncingTheme) return;
					syncingTheme = true;
					try {
						const doc = document.documentElement;
						const attr = (doc.dataset.theme || document.body?.dataset?.theme || "").toLowerCase();
						let dark;
						if (doc.classList.contains("dark") || attr === "dark") dark = true;
						else if (doc.classList.contains("light") || attr === "light") dark = false;
						else {
							let lum = null;
							if (!doc.classList.contains("mcb-bg-on")) {
								lum = colorLuminance(getComputedStyle(document.body).backgroundColor) ?? colorLuminance(getComputedStyle(doc).backgroundColor);
								if (lum !== null) cachedNativeDark = lum < .42;
							} else {
								const probeEl = $("aside, nav");
								if (probeEl && !probeEl.hasAttribute("data-mcb-bg-side")) lum = colorLuminance(getComputedStyle(probeEl).backgroundColor);
							}
							if (lum !== null) dark = lum < .42;
							else if (cachedNativeDark !== null) dark = cachedNativeDark;
							else dark = matchMedia("(prefers-color-scheme: dark)").matches;
						}
						const prev = doc.classList.contains("mcb-dark");
						if (root.classList.contains("mcb-dark") !== dark) root.classList.toggle("mcb-dark", dark);
						if (cfg.bgMode !== "off" && !doc.classList.contains("mcb-bg-on") || cfg.bubbles && !doc.classList.contains("mcb-bubbles") || cfg.polish && !doc.classList.contains("mcb-polish") || cfg.phycat && !doc.classList.contains("mcb-phycat")) {
							doc.classList.toggle("mcb-dark", dark);
							hooks.onThemeToneChange?.(dark);
							applyAppearance();
							updateBgPreview?.();
							updateMsgPreview?.();
							return;
						}
						if (prev !== dark) {
							doc.classList.toggle("mcb-dark", dark);
							hooks.onThemeToneChange?.(dark);
							applyPhycatTheme();
							if (cfg.bgMode !== "off") {
								bgScrimEl.style.backgroundColor = resolveScrimColor();
								updateBgPreview?.();
							}
							applyMessageStyle();
							updateMsgPreview?.();
						}
					} finally {
						syncingTheme = false;
					}
				}
				const describe = (el) => {
					if (!el) return null;
					const r = el.getBoundingClientRect(), cs = getComputedStyle(el);
					return {
						tag: el.tagName.toLowerCase(),
						id: el.id || void 0,
						class: String(el.className || "").slice(0, 140) || void 0,
						rect: {
							w: Math.round(r.width),
							h: Math.round(r.height),
							left: Math.round(r.left),
							top: Math.round(r.top)
						},
						maxWidth: cs.maxWidth,
						fontFamily: cs.fontFamily,
						fontSize: cs.fontSize,
						lineHeight: cs.lineHeight
					};
				};
				function diagnostics() {
					const { scroll: scrollEl, questions, via } = getChat();
					const logEl = findMessageLog();
					const bgRect = bgLayer.getBoundingClientRect();
					const paneRect = findChatPane(scrollEl).rect;
					return {
						version,
						url: location.href,
						viewport: {
							w: innerWidth,
							h: innerHeight
						},
						cfg: { ...cfg },
						mounted: {
							style: style.isConnected,
							root: root.isConnected,
							bgLayer: bgLayer.isConnected
						},
						lastErrors: [...lastErrors],
						resolvedFonts: {
							body: resolveBodyFont() || "(default)",
							mono: resolveMonoFont() || "(default)",
							loadedLinks: $$("link[data-mcb-font-link]", document.head).map((l) => l.href)
						},
						background: {
							mode: cfg.bgMode,
							scope: cfg.bgScope,
							glass: cfg.bgGlass,
							activeOverlay: `${getActiveOverlay()}% (${cfg.bgOverlayTone})`,
							blur: `${cfg.bgBlur}px`,
							hasLocal: cfg.bgHasLocal,
							localMeta: cfg.bgLocalMeta || void 0,
							loadError: bgLoadError || void 0,
							clearedContainers: $$("[data-mcb-bg-clear]").length,
							clearedPseudos: $$("[data-mcb-bg-clear-pseudo]").length,
							glassCards: $$("[data-mcb-bg-card]").length,
							composerDock: $$("[data-mcb-composer-dock]").length,
							layerRect: {
								left: Math.round(bgRect.left),
								w: Math.round(bgRect.width),
								h: Math.round(bgRect.height)
							},
							paneRect: {
								left: Math.round(paneRect.left),
								w: Math.round(paneRect.width),
								h: Math.round(paneRect.height)
							},
							opaqueBlockers: cfg.bgMode !== "off" ? probeOpaqueBlockers() : []
						},
						messages: {
							preset: cfg.msgPreset,
							ai: {
								mode: cfg.msgAiMode,
								color: cfg.msgAiColor,
								color2: cfg.msgAiColor2,
								opacity: cfg.msgAiOpacity
							},
							user: {
								mode: cfg.msgUserMode,
								color: cfg.msgUserColor,
								color2: cfg.msgUserColor2,
								opacity: cfg.msgUserOpacity
							},
							glass: {
								blur: cfg.msgBlur,
								saturate: cfg.msgSaturate,
								radius: cfg.msgRadius,
								border: cfg.msgBorder,
								shadow: cfg.msgShadow,
								syncComposer: cfg.msgSyncComposer
							},
							surfaces: {
								assistant: $$("[data-mcb-msg-surface=\"assistant\"]").length,
								user: $$("[data-mcb-msg-surface=\"user\"]").length
							}
						},
						phycat: {
							enabled: cfg.phycat,
							theme: cfg.phycatTheme,
							callout: cfg.phycatCallout,
							mark: cfg.phycatMark,
							heading: cfg.phycatHeading,
							watermark: cfg.phycatWatermark,
							calloutsEnhanced: $$("blockquote.mcb-callout").length,
							marksEnhanced: $$(".mcb-phycat-mark").length
						},
						composer: describe(findComposer()),
						scrollContainer: describe(scrollEl),
						chatColumns: $$("[data-hatch-chat-column]").length,
						timelineVisible: !!$("#mcb-timeline:not([hidden])", root),
						userMessages: {
							count: questions.length,
							via,
							previews: questions.slice(0, 5).map((q) => q.text.slice(0, 60))
						},
						messageRowCount: logEl ? logEl.children.length : 0,
						actionBarsMarked: $$("[data-mcb-actions]").length
					};
				}
				window.__MUSE_BEAUTIFY_DEBUG__ = diagnostics;
				try {
					if (typeof unsafeWindow !== "undefined" && unsafeWindow) unsafeWindow.__MUSE_BEAUTIFY_DEBUG__ = diagnostics;
				} catch {}
				const el = {
					range: $("#mcb-width-range", root),
					widthVal: $("#mcb-width-val", root),
					fabLabel: $("#mcb-fab-label", root),
					timeline: $("#mcb-timeline-toggle", root),
					bubbles: $("#mcb-bubbles-toggle", root),
					polish: $("#mcb-polish-toggle", root),
					fontPreset: $("#mcb-font-preset", root),
					customFontWrap: $("#mcb-custom-font-wrap", root),
					customFont: $("#mcb-custom-font", root),
					monoPreset: $("#mcb-mono-preset", root),
					customMonoWrap: $("#mcb-custom-mono-wrap", root),
					customMono: $("#mcb-custom-mono", root),
					fsRange: $("#mcb-fontsize-range", root),
					fsVal: $("#mcb-fontsize-val", root),
					lhRange: $("#mcb-lh-range", root),
					lhVal: $("#mcb-lh-val", root),
					lsRange: $("#mcb-ls-range", root),
					lsVal: $("#mcb-ls-val", root),
					webFont: $("#mcb-webfont-toggle", root),
					fontUrl: $("#mcb-font-url", root),
					previewText: $("#mcb-preview-text", root),
					previewCode: $("#mcb-preview-code", root),
					bgPreviewMedia: $("#mcb-bg-preview-media", root),
					bgPreviewScrim: $("#mcb-bg-preview-scrim", root),
					bgPreviewCard: $("#mcb-bg-preview-card", root),
					bgPresetWrap: $("#mcb-bg-preset-wrap", root),
					bgColorWrap: $("#mcb-bg-color-wrap", root),
					bgImageWrap: $("#mcb-bg-image-wrap", root),
					bgControls: $("#mcb-bg-controls", root),
					bgColorPicker: $("#mcb-bg-color-picker", root),
					bgColorHex: $("#mcb-bg-color-hex", root),
					bgUrl: $("#mcb-bg-url", root),
					bgFile: $("#mcb-bg-file", root),
					bgUploadBtn: $("#mcb-bg-upload-btn", root),
					bgClearLocal: $("#mcb-bg-clear-local", root),
					bgStatus: $("#mcb-bg-status", root),
					bgOverlayRange: $("#mcb-bg-overlay-range", root),
					bgOverlayVal: $("#mcb-bg-overlay-val", root),
					bgBlurRange: $("#mcb-bg-blur-range", root),
					bgBlurVal: $("#mcb-bg-blur-val", root),
					bgGlass: $("#mcb-bg-glass-toggle", root),
					msgPvBg: $("#mcb-msg-pv-bg", root),
					msgPvScrim: $("#mcb-msg-pv-scrim", root),
					msgPvUser: $("#mcb-msg-pv-user", root),
					msgPvAi: $("#mcb-msg-pv-ai", root),
					msgAiColorWrap: $("#mcb-msg-ai-color-wrap", root),
					msgAiColor2Wrap: $("#mcb-msg-ai-color2-wrap", root),
					msgAiPicker: $("#mcb-msg-ai-picker", root),
					msgAiHex: $("#mcb-msg-ai-hex", root),
					msgAiPicker2: $("#mcb-msg-ai-picker2", root),
					msgAiHex2: $("#mcb-msg-ai-hex2", root),
					msgAiOpWrap: $("#mcb-msg-ai-op-wrap", root),
					msgAiOp: $("#mcb-msg-ai-op", root),
					msgAiOpVal: $("#mcb-msg-ai-op-val", root),
					msgUserColorWrap: $("#mcb-msg-user-color-wrap", root),
					msgUserColor2Wrap: $("#mcb-msg-user-color2-wrap", root),
					msgUserPicker: $("#mcb-msg-user-picker", root),
					msgUserHex: $("#mcb-msg-user-hex", root),
					msgUserPicker2: $("#mcb-msg-user-picker2", root),
					msgUserHex2: $("#mcb-msg-user-hex2", root),
					msgUserOpWrap: $("#mcb-msg-user-op-wrap", root),
					msgUserOp: $("#mcb-msg-user-op", root),
					msgUserOpVal: $("#mcb-msg-user-op-val", root),
					msgBlur: $("#mcb-msg-blur", root),
					msgBlurVal: $("#mcb-msg-blur-val", root),
					msgSat: $("#mcb-msg-sat", root),
					msgSatVal: $("#mcb-msg-sat-val", root),
					msgRad: $("#mcb-msg-rad", root),
					msgRadVal: $("#mcb-msg-rad-val", root),
					msgSyncComposer: $("#mcb-msg-sync-composer", root),
					phyToggle: $("#mcb-phy-toggle", root),
					phyControls: $("#mcb-phy-controls", root),
					phyCallout: $("#mcb-phy-callout", root),
					phyMark: $("#mcb-phy-mark", root),
					phyHeading: $("#mcb-phy-heading", root),
					phyWm: $("#mcb-phy-wm", root)
				};
				const switchTab = (name) => {
					$$(".mcb-tab", root).forEach((b) => b.classList.toggle("mcb-tab-active", b.dataset.tab === name));
					$$(".mcb-pane", root).forEach((p) => {
						p.hidden = p.dataset.pane !== name;
					});
				};
				$$(".mcb-tab", root).forEach((b) => b.addEventListener("click", () => switchTab(b.dataset.tab)));
				const openSettings = (tab) => {
					settingsEl.hidden = false;
					if (tab) switchTab(tab);
					syncSettingsUI();
				};
				function updatePreview() {
					el.previewText.style.fontFamily = resolveBodyFont() || "";
					el.previewText.style.fontSize = cfg.fontSize >= 13 ? `${cfg.fontSize}px` : "14px";
					el.previewText.style.lineHeight = cfg.lineHeight >= 1.4 ? String(cfg.lineHeight) : "1.6";
					el.previewText.style.letterSpacing = cfg.letterSpacing > 0 ? `${cfg.letterSpacing}em` : "normal";
					el.previewCode.style.fontFamily = resolveMonoFont() || "ui-monospace, SFMono-Regular, Menlo, Consolas, monospace";
				}
				function updateBgPreview() {
					const blur = clamp(Number(cfg.bgBlur) || 0, 0, 24);
					el.bgPreviewMedia.style.filter = blur > 0 ? `blur(${Math.min(10, blur * .5)}px)` : "";
					el.bgPreviewScrim.style.backgroundColor = cfg.bgMode === "off" ? "transparent" : resolveScrimColor();
					if (cfg.bgMode === "off") {
						el.bgPreviewMedia.style.background = "";
						el.bgPreviewCard.textContent = "当前：网站原生背景";
					} else if (cfg.bgMode === "preset") {
						const p = BG_PRESETS.find((x) => x.id === cfg.bgPreset) || BG_PRESETS[0];
						el.bgPreviewMedia.style.background = p.css;
						el.bgPreviewCard.textContent = `渐变：${p.label}`;
					} else if (cfg.bgMode === "color") {
						el.bgPreviewMedia.style.background = normalizeHex(cfg.bgColor);
						el.bgPreviewCard.textContent = `纯色：${normalizeHex(cfg.bgColor)}`;
					} else {
						const src = resolveBgImageSrc();
						if (src) {
							const safeUrl = src.replace(/["\\]/g, "\\$&");
							el.bgPreviewMedia.style.background = `url("${safeUrl}") center / ${cfg.bgFit === "contain" ? "contain" : cfg.bgFit === "tile" ? "auto" : "cover"} ${cfg.bgFit === "tile" ? "repeat" : "no-repeat"}`;
							el.bgPreviewCard.textContent = cfg.bgHasLocal ? "本地图片壁纸预览" : "网络图片壁纸预览";
						} else {
							el.bgPreviewMedia.style.background = "";
							el.bgPreviewCard.textContent = "请粘贴图片链接或上传本地图";
						}
					}
					const t = resolveMessageStyleTokens();
					const ctx = getEffectiveBgContext();
					const previewGlass = cfg.bgMode !== "off" && cfg.bgGlass && !t.aiTransparent;
					el.bgPreviewCard.style.backgroundColor = previewGlass ? "var(--mcb-ai-bg, var(--mcb-glass-msg))" : "transparent";
					el.bgPreviewCard.style.backdropFilter = previewGlass ? "var(--mcb-msg-backdrop, blur(10px))" : "none";
					if (cfg.bgMode === "off") {
						el.bgPreviewCard.style.color = "";
						el.bgPreviewCard.style.borderColor = "";
					} else {
						const cardDark = previewGlass ? t.aiSurfaceDark : ctx.bgDark;
						el.bgPreviewCard.style.color = cardDark ? "#f3f4f6" : "#111827";
						el.bgPreviewCard.style.borderColor = cardDark ? "rgba(255, 255, 255, 0.2)" : "rgba(15, 23, 42, 0.14)";
					}
				}
				updateMsgPreview = () => {
					const t = resolveMessageStyleTokens();
					const bgBlur = clamp(Number(cfg.bgBlur) || 0, 0, 24);
					el.msgPvBg.style.filter = bgBlur > 0 ? `blur(${Math.min(8, bgBlur * .4)}px)` : "";
					el.msgPvScrim.style.backgroundColor = cfg.bgMode === "off" ? "transparent" : resolveScrimColor();
					if (cfg.bgMode === "preset") {
						const p = BG_PRESETS.find((x) => x.id === cfg.bgPreset) || BG_PRESETS[0];
						el.msgPvBg.style.background = p.css;
					} else if (cfg.bgMode === "color") el.msgPvBg.style.background = normalizeHex(cfg.bgColor);
					else if (cfg.bgMode === "image") {
						const src = resolveBgImageSrc();
						el.msgPvBg.style.background = src ? `url("${src.replace(/["\\]/g, "\\$&")}") center / cover no-repeat` : "";
					} else el.msgPvBg.style.background = document.documentElement.classList.contains("mcb-dark") ? "linear-gradient(135deg, #111520, #191e2e)" : "linear-gradient(135deg, #eef2ff, #f8fafc)";
					const pvRad = `${Math.min(18, t.radiusPx)}px`;
					el.msgPvAi.style.background = t.aiOn ? t.aiBg : "var(--mcb-panel)";
					el.msgPvAi.style.backdropFilter = t.aiOn ? t.aiBackdrop : "none";
					el.msgPvAi.style.border = `1px solid ${t.aiOn ? t.aiBorder : "var(--mcb-border)"}`;
					el.msgPvAi.style.boxShadow = t.aiOn ? t.aiShadow : "none";
					el.msgPvAi.style.borderRadius = pvRad;
					el.msgPvAi.style.color = t.aiOn && t.aiFg ? t.aiFg : "var(--mcb-fg)";
					el.msgPvUser.style.background = t.userOn ? t.userBg : "var(--mcb-input-bg)";
					el.msgPvUser.style.backdropFilter = t.userOn ? t.userBackdrop : "none";
					el.msgPvUser.style.border = `1px solid ${t.userOn ? t.userBorder : "var(--mcb-border)"}`;
					el.msgPvUser.style.boxShadow = t.userOn ? t.userShadow : "none";
					el.msgPvUser.style.borderRadius = pvRad;
					el.msgPvUser.style.color = t.userOn && t.userFg ? t.userFg : "var(--mcb-fg)";
				};
				updateBgStatusUI = () => {
					el.bgClearLocal.hidden = !cfg.bgHasLocal;
					if (bgLoadError) {
						el.bgStatus.textContent = bgLoadError;
						el.bgStatus.classList.add("mcb-err");
					} else if (cfg.bgHasLocal) {
						el.bgStatus.textContent = `当前使用本地图：${cfg.bgLocalMeta || "已缓存至浏览器"}（优先于链接）`;
						el.bgStatus.classList.remove("mcb-err");
					} else if (cfg.bgImageUrl) {
						el.bgStatus.textContent = "当前使用网络图片链接";
						el.bgStatus.classList.remove("mcb-err");
					} else {
						el.bgStatus.textContent = "支持 PNG / JPG / WebP / GIF；本地上传零外链依赖";
						el.bgStatus.classList.remove("mcb-err");
					}
				};
				function syncSettingsUI() {
					el.range.value = String(cfg.width);
					el.widthVal.textContent = el.fabLabel.textContent = `${cfg.width}px`;
					$$("#mcb-width-chips .mcb-chip", root).forEach((c) => c.classList.toggle("mcb-chip-on", Number(c.dataset.w) === cfg.width));
					el.timeline.checked = !!cfg.timeline;
					el.bubbles.checked = !!cfg.bubbles;
					el.polish.checked = !!cfg.polish;
					el.fontPreset.value = cfg.fontPreset;
					el.customFontWrap.hidden = cfg.fontPreset !== "custom";
					el.customFont.value = cfg.customFont;
					el.monoPreset.value = cfg.monoPreset;
					el.customMonoWrap.hidden = cfg.monoPreset !== "custom";
					el.customMono.value = cfg.customMono;
					$$("#mcb-scope-seg button", root).forEach((b) => b.classList.toggle("mcb-seg-on", b.dataset.scope === cfg.fontScope));
					el.fsRange.value = cfg.fontSize >= 13 ? String(cfg.fontSize) : "12.5";
					el.fsVal.textContent = cfg.fontSize >= 13 ? `${cfg.fontSize}px` : "默认";
					el.lhRange.value = cfg.lineHeight >= 1.4 ? String(cfg.lineHeight) : "1.35";
					el.lhVal.textContent = cfg.lineHeight >= 1.4 ? Number(cfg.lineHeight).toFixed(2) : "默认";
					el.lsRange.value = String(cfg.letterSpacing || 0);
					el.lsVal.textContent = cfg.letterSpacing > 0 ? `${Number(cfg.letterSpacing).toFixed(2)}em` : "默认";
					el.webFont.checked = !!cfg.loadWebFont;
					el.fontUrl.value = cfg.customFontUrl || "";
					$$("#mcb-bg-mode-seg button", root).forEach((b) => b.classList.toggle("mcb-seg-on", b.dataset.bgMode === cfg.bgMode));
					el.bgPresetWrap.hidden = cfg.bgMode !== "preset";
					el.bgColorWrap.hidden = cfg.bgMode !== "color";
					el.bgImageWrap.hidden = cfg.bgMode !== "image";
					el.bgControls.hidden = cfg.bgMode === "off";
					$$("#mcb-bg-grid .mcb-bg-tile", root).forEach((t) => t.classList.toggle("mcb-tile-on", t.dataset.bgPreset === cfg.bgPreset));
					const hex = normalizeHex(cfg.bgColor);
					el.bgColorPicker.value = hex;
					if (document.activeElement !== el.bgColorHex) el.bgColorHex.value = hex;
					$$("#mcb-bg-swatches .mcb-swatch", root).forEach((s) => s.classList.toggle("mcb-swatch-on", s.dataset.swatch.toLowerCase() === hex));
					if (document.activeElement !== el.bgUrl) el.bgUrl.value = cfg.bgImageUrl || "";
					$$("#mcb-bg-fit-seg button", root).forEach((b) => b.classList.toggle("mcb-seg-on", b.dataset.fit === cfg.bgFit));
					$$("#mcb-bg-pos-seg button", root).forEach((b) => b.classList.toggle("mcb-seg-on", b.dataset.pos === cfg.bgPos));
					$$("#mcb-bg-scope-seg button", root).forEach((b) => b.classList.toggle("mcb-seg-on", b.dataset.bgScope === cfg.bgScope));
					const activeOverlay = getActiveOverlay();
					el.bgOverlayRange.value = String(activeOverlay);
					el.bgOverlayVal.textContent = `${activeOverlay}%`;
					$$("#mcb-bg-tone-seg button", root).forEach((b) => b.classList.toggle("mcb-seg-on", b.dataset.tone === cfg.bgOverlayTone));
					el.bgBlurRange.value = String(clamp(Number(cfg.bgBlur) || 0, 0, 24));
					el.bgBlurVal.textContent = `${clamp(Number(cfg.bgBlur) || 0, 0, 24)}px`;
					el.bgGlass.checked = !!cfg.bgGlass;
					$$("#mcb-msg-presets .mcb-msg-preset", root).forEach((b) => b.classList.toggle("mcb-msg-on", b.dataset.msgPreset === cfg.msgPreset));
					$$("#mcb-msg-ai-mode button", root).forEach((b) => b.classList.toggle("mcb-seg-on", b.dataset.aiMode === cfg.msgAiMode));
					el.msgAiColorWrap.hidden = cfg.msgAiMode !== "color" && cfg.msgAiMode !== "gradient";
					el.msgAiColor2Wrap.hidden = cfg.msgAiMode !== "gradient";
					el.msgAiOpWrap.hidden = cfg.msgAiMode === "transparent";
					const aiHex = normalizeHex(cfg.msgAiColor, "#ffffff");
					const aiHex2 = normalizeHex(cfg.msgAiColor2, "#eef2ff");
					el.msgAiPicker.value = aiHex;
					if (document.activeElement !== el.msgAiHex) el.msgAiHex.value = aiHex;
					el.msgAiPicker2.value = aiHex2;
					if (document.activeElement !== el.msgAiHex2) el.msgAiHex2.value = aiHex2;
					$$("#mcb-msg-ai-swatches .mcb-swatch", root).forEach((s) => s.classList.toggle("mcb-swatch-on", s.dataset.aiSwatch.toLowerCase() === aiHex));
					const aiOp = clamp(Number(cfg.msgAiOpacity) || 0, 0, 100);
					el.msgAiOp.value = String(aiOp);
					el.msgAiOpVal.textContent = `${aiOp}%`;
					$$("#mcb-msg-user-mode button", root).forEach((b) => b.classList.toggle("mcb-seg-on", b.dataset.userMode === cfg.msgUserMode));
					el.msgUserColorWrap.hidden = cfg.msgUserMode !== "color" && cfg.msgUserMode !== "gradient";
					el.msgUserColor2Wrap.hidden = cfg.msgUserMode !== "gradient";
					el.msgUserOpWrap.hidden = cfg.msgUserMode === "native";
					const uHex = normalizeHex(cfg.msgUserColor, "#4d6bfe");
					const uHex2 = normalizeHex(cfg.msgUserColor2, "#8b5cf6");
					el.msgUserPicker.value = uHex;
					if (document.activeElement !== el.msgUserHex) el.msgUserHex.value = uHex;
					el.msgUserPicker2.value = uHex2;
					if (document.activeElement !== el.msgUserHex2) el.msgUserHex2.value = uHex2;
					$$("#mcb-msg-user-swatches .mcb-swatch", root).forEach((s) => s.classList.toggle("mcb-swatch-on", s.dataset.userSwatch.toLowerCase() === uHex));
					const uOp = clamp(Number(cfg.msgUserOpacity) || 20, 10, 100);
					el.msgUserOp.value = String(uOp);
					el.msgUserOpVal.textContent = `${uOp}%`;
					const mBlur = clamp(Number(cfg.msgBlur) || 0, 0, 32);
					el.msgBlur.value = String(mBlur);
					el.msgBlurVal.textContent = `${mBlur}px`;
					const mSat = clamp(Number(cfg.msgSaturate) || 100, 100, 200);
					el.msgSat.value = String(mSat);
					el.msgSatVal.textContent = `${mSat}%`;
					const mRad = clamp(Number(cfg.msgRadius) || 16, 6, 26);
					el.msgRad.value = String(mRad);
					el.msgRadVal.textContent = `${mRad}px`;
					$$("#mcb-msg-border-seg button", root).forEach((b) => b.classList.toggle("mcb-seg-on", b.dataset.border === cfg.msgBorder));
					$$("#mcb-msg-shadow-seg button", root).forEach((b) => b.classList.toggle("mcb-seg-on", b.dataset.shadow === cfg.msgShadow));
					el.msgSyncComposer.checked = !!cfg.msgSyncComposer;
					el.phyToggle.checked = !!cfg.phycat;
					el.phyControls.hidden = !cfg.phycat;
					$$("#mcb-phy-themes .mcb-phy-chip", root).forEach((c) => c.classList.toggle("mcb-phy-on", c.dataset.phyTheme === cfg.phycatTheme));
					el.phyCallout.checked = !!cfg.phycatCallout;
					el.phyMark.checked = !!cfg.phycatMark;
					el.phyHeading.checked = !!cfg.phycatHeading;
					el.phyWm.checked = !!cfg.phycatWatermark;
					updateBgStatusUI();
					updateBgPreview();
					updateMsgPreview?.();
					updatePreview();
				}
				runtimeApplyAppearance = applyAppearance;
				runtimeSyncSettingsUI = syncSettingsUI;
				const commit = () => {
					saveCfg();
					applyAppearance();
					syncSettingsUI();
				};
				el.range.addEventListener("input", () => {
					cfg.width = clamp(Number(el.range.value), 820, MAX_WIDTH);
					commit();
				});
				$$("#mcb-width-chips .mcb-chip", root).forEach((c) => c.addEventListener("click", () => {
					cfg.width = clamp(Number(c.dataset.w), 820, MAX_WIDTH);
					commit();
				}));
				el.timeline.addEventListener("change", () => {
					cfg.timeline = el.timeline.checked;
					saveCfg();
					hooks.onAppearance?.();
				});
				el.bubbles.addEventListener("change", () => {
					cfg.bubbles = el.bubbles.checked;
					commit();
					if (cfg.bubbles) markActionBars();
				});
				el.polish.addEventListener("change", () => {
					cfg.polish = el.polish.checked;
					commit();
				});
				el.fontPreset.addEventListener("change", () => {
					cfg.fontPreset = el.fontPreset.value;
					commit();
					if (cfg.fontPreset === "custom") el.customFont.focus();
				});
				el.customFont.addEventListener("input", debounce(() => {
					cfg.customFont = el.customFont.value;
					saveCfg();
					applyAppearance();
					updatePreview();
				}, 180));
				el.monoPreset.addEventListener("change", () => {
					cfg.monoPreset = el.monoPreset.value;
					commit();
					if (cfg.monoPreset === "custom") el.customMono.focus();
				});
				el.customMono.addEventListener("input", debounce(() => {
					cfg.customMono = el.customMono.value;
					saveCfg();
					applyAppearance();
					updatePreview();
				}, 180));
				$$("#mcb-scope-seg button", root).forEach((b) => b.addEventListener("click", () => {
					cfg.fontScope = b.dataset.scope;
					commit();
				}));
				el.fsRange.addEventListener("input", () => {
					const v = Number(el.fsRange.value);
					cfg.fontSize = v < 13 ? 0 : v;
					commit();
				});
				el.lhRange.addEventListener("input", () => {
					const v = Number(el.lhRange.value);
					cfg.lineHeight = v < 1.4 ? 0 : Number(v.toFixed(2));
					commit();
				});
				el.lsRange.addEventListener("input", () => {
					cfg.letterSpacing = Number(Number(el.lsRange.value).toFixed(2));
					commit();
				});
				el.webFont.addEventListener("change", () => {
					cfg.loadWebFont = el.webFont.checked;
					commit();
				});
				el.fontUrl.addEventListener("input", debounce(() => {
					cfg.customFontUrl = el.fontUrl.value;
					saveCfg();
					syncWebFonts();
				}, 350));
				$("#mcb-font-reset", root).addEventListener("click", () => {
					Object.assign(cfg, {
						fontPreset: DEFAULTS.fontPreset,
						customFont: "",
						monoPreset: DEFAULTS.monoPreset,
						customMono: "",
						fontScope: DEFAULTS.fontScope,
						fontSize: 0,
						lineHeight: 0,
						letterSpacing: 0,
						loadWebFont: DEFAULTS.loadWebFont,
						customFontUrl: ""
					});
					commit();
				});
				$$("#mcb-bg-mode-seg button", root).forEach((b) => b.addEventListener("click", () => {
					cfg.bgMode = b.dataset.bgMode;
					bgLoadError = "";
					commit();
				}));
				$$("#mcb-bg-grid .mcb-bg-tile", root).forEach((t) => t.addEventListener("click", () => {
					cfg.bgMode = "preset";
					cfg.bgPreset = t.dataset.bgPreset;
					commit();
				}));
				el.bgColorPicker.addEventListener("input", () => {
					cfg.bgMode = "color";
					cfg.bgColor = el.bgColorPicker.value;
					el.bgColorHex.value = cfg.bgColor;
					commit();
				});
				el.bgColorHex.addEventListener("input", debounce(() => {
					const v = el.bgColorHex.value.trim();
					if (/^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(v)) {
						cfg.bgMode = "color";
						cfg.bgColor = normalizeHex(v);
						commit();
					}
				}, 150));
				$$("#mcb-bg-swatches .mcb-swatch", root).forEach((s) => s.addEventListener("click", () => {
					cfg.bgMode = "color";
					cfg.bgColor = s.dataset.swatch;
					commit();
				}));
				el.bgUrl.addEventListener("input", debounce(() => {
					cfg.bgImageUrl = el.bgUrl.value.trim();
					bgLoadError = "";
					if (cfg.bgImageUrl && cfg.bgHasLocal) cfg.bgHasLocal = false;
					saveCfg();
					applyBackground();
					updateBgStatusUI();
					updateBgPreview();
				}, 300));
				el.bgUploadBtn.addEventListener("click", () => el.bgFile.click());
				el.bgFile.addEventListener("change", async () => {
					const file = el.bgFile.files?.[0];
					el.bgFile.value = "";
					if (!file) return;
					if (!/^image\//i.test(file.type)) {
						bgLoadError = "请选择图片文件（PNG / JPG / WebP / GIF）";
						updateBgStatusUI();
						return;
					}
					el.bgStatus.textContent = "正在处理并缓存图片…";
					el.bgStatus.classList.remove("mcb-err");
					try {
						const processed = await prepareImageBlob(file);
						const meta = `${file.name} · ${formatBytes(processed.size)}`;
						await saveLocalBgRecord({
							blob: processed,
							name: file.name,
							size: processed.size
						});
						setLocalBgBlob(processed);
						cfg.bgMode = "image";
						cfg.bgHasLocal = true;
						cfg.bgLocalMeta = meta;
						bgLoadError = "";
						commit();
					} catch {
						try {
							setLocalBgBlob(await prepareImageBlob(file));
							cfg.bgMode = "image";
							cfg.bgHasLocal = true;
							cfg.bgLocalMeta = `${file.name}（仅本次会话）`;
							bgLoadError = "";
							commit();
						} catch {
							bgLoadError = "图片读取失败，请更换文件重试";
							updateBgStatusUI();
						}
					}
				});
				el.bgClearLocal.addEventListener("click", async () => {
					await deleteLocalBgRecord();
					setLocalBgBlob(null);
					cfg.bgHasLocal = false;
					cfg.bgLocalMeta = "";
					bgLoadError = "";
					commit();
				});
				$$("#mcb-bg-fit-seg button", root).forEach((b) => b.addEventListener("click", () => {
					cfg.bgFit = b.dataset.fit;
					commit();
				}));
				$$("#mcb-bg-pos-seg button", root).forEach((b) => b.addEventListener("click", () => {
					cfg.bgPos = b.dataset.pos;
					commit();
				}));
				$$("#mcb-bg-scope-seg button", root).forEach((b) => b.addEventListener("click", () => {
					cfg.bgScope = b.dataset.bgScope;
					commit();
				}));
				el.bgOverlayRange.addEventListener("input", () => {
					setActiveOverlay(el.bgOverlayRange.value);
					commit();
				});
				$$("#mcb-bg-tone-seg button", root).forEach((b) => b.addEventListener("click", () => {
					cfg.bgOverlayTone = b.dataset.tone;
					commit();
				}));
				el.bgBlurRange.addEventListener("input", () => {
					cfg.bgBlur = clamp(Number(el.bgBlurRange.value), 0, 24);
					commit();
				});
				el.bgGlass.addEventListener("change", () => {
					cfg.bgGlass = el.bgGlass.checked;
					commit();
				});
				$("#mcb-goto-msg", root).addEventListener("click", () => switchTab("msg"));
				$("#mcb-bg-reset", root).addEventListener("click", async () => {
					await deleteLocalBgRecord();
					setLocalBgBlob(null);
					bgLoadError = "";
					Object.assign(cfg, {
						bgMode: DEFAULTS.bgMode,
						bgPreset: DEFAULTS.bgPreset,
						bgColor: DEFAULTS.bgColor,
						bgImageUrl: "",
						bgHasLocal: false,
						bgLocalMeta: "",
						bgScope: DEFAULTS.bgScope,
						bgOverlay: DEFAULTS.bgOverlay,
						bgToneOverlay: DEFAULTS.bgToneOverlay,
						bgOverlayTone: DEFAULTS.bgOverlayTone,
						bgBlur: DEFAULTS.bgBlur,
						bgFit: DEFAULTS.bgFit,
						bgPos: DEFAULTS.bgPos,
						bgGlass: DEFAULTS.bgGlass
					});
					commit();
				});
				const markCustomMsg = () => {
					if (cfg.msgPreset === "auto" || cfg.msgPreset !== "custom") cfg.msgPreset = "custom";
				};
				$$("#mcb-msg-presets .mcb-msg-preset", root).forEach((b) => b.addEventListener("click", () => {
					const p = MSG_PRESETS.find((x) => x.id === b.dataset.msgPreset);
					if (!p) return;
					applyMaterialOverlay(cfg, p.id);
					commit();
				}));
				$$("#mcb-msg-ai-mode button", root).forEach((b) => b.addEventListener("click", () => {
					cfg.msgAiMode = b.dataset.aiMode;
					markCustomMsg();
					commit();
				}));
				el.msgAiPicker.addEventListener("input", () => {
					cfg.msgAiColor = el.msgAiPicker.value;
					el.msgAiHex.value = cfg.msgAiColor;
					if (cfg.msgAiMode !== "gradient") cfg.msgAiMode = "color";
					markCustomMsg();
					commit();
				});
				el.msgAiHex.addEventListener("input", debounce(() => {
					const v = el.msgAiHex.value.trim();
					if (/^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(v)) {
						cfg.msgAiColor = normalizeHex(v, "#ffffff");
						if (cfg.msgAiMode !== "gradient") cfg.msgAiMode = "color";
						markCustomMsg();
						commit();
					}
				}, 150));
				el.msgAiPicker2.addEventListener("input", () => {
					cfg.msgAiColor2 = el.msgAiPicker2.value;
					el.msgAiHex2.value = cfg.msgAiColor2;
					cfg.msgAiMode = "gradient";
					markCustomMsg();
					commit();
				});
				el.msgAiHex2.addEventListener("input", debounce(() => {
					const v = el.msgAiHex2.value.trim();
					if (/^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(v)) {
						cfg.msgAiColor2 = normalizeHex(v, "#eef2ff");
						cfg.msgAiMode = "gradient";
						markCustomMsg();
						commit();
					}
				}, 150));
				$$("#mcb-msg-ai-swatches .mcb-swatch", root).forEach((s) => s.addEventListener("click", () => {
					cfg.msgAiColor = s.dataset.aiSwatch;
					if (cfg.msgAiMode !== "gradient") cfg.msgAiMode = "color";
					markCustomMsg();
					commit();
				}));
				el.msgAiOp.addEventListener("input", () => {
					cfg.msgAiOpacity = clamp(Number(el.msgAiOp.value), 0, 100);
					markCustomMsg();
					commit();
				});
				$$("#mcb-msg-user-mode button", root).forEach((b) => b.addEventListener("click", () => {
					cfg.msgUserMode = b.dataset.userMode;
					markCustomMsg();
					commit();
				}));
				el.msgUserPicker.addEventListener("input", () => {
					cfg.msgUserColor = el.msgUserPicker.value;
					el.msgUserHex.value = cfg.msgUserColor;
					if (cfg.msgUserMode !== "gradient") cfg.msgUserMode = "color";
					markCustomMsg();
					commit();
				});
				el.msgUserHex.addEventListener("input", debounce(() => {
					const v = el.msgUserHex.value.trim();
					if (/^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(v)) {
						cfg.msgUserColor = normalizeHex(v, "#4d6bfe");
						if (cfg.msgUserMode !== "gradient") cfg.msgUserMode = "color";
						markCustomMsg();
						commit();
					}
				}, 150));
				el.msgUserPicker2.addEventListener("input", () => {
					cfg.msgUserColor2 = el.msgUserPicker2.value;
					el.msgUserHex2.value = cfg.msgUserColor2;
					cfg.msgUserMode = "gradient";
					markCustomMsg();
					commit();
				});
				el.msgUserHex2.addEventListener("input", debounce(() => {
					const v = el.msgUserHex2.value.trim();
					if (/^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(v)) {
						cfg.msgUserColor2 = normalizeHex(v, "#8b5cf6");
						cfg.msgUserMode = "gradient";
						markCustomMsg();
						commit();
					}
				}, 150));
				$$("#mcb-msg-user-swatches .mcb-swatch", root).forEach((s) => s.addEventListener("click", () => {
					cfg.msgUserColor = s.dataset.userSwatch;
					if (cfg.msgUserMode !== "gradient") cfg.msgUserMode = "color";
					markCustomMsg();
					commit();
				}));
				el.msgUserOp.addEventListener("input", () => {
					cfg.msgUserOpacity = clamp(Number(el.msgUserOp.value), 10, 100);
					markCustomMsg();
					commit();
				});
				el.msgBlur.addEventListener("input", () => {
					cfg.msgBlur = clamp(Number(el.msgBlur.value), 0, 32);
					markCustomMsg();
					commit();
				});
				el.msgSat.addEventListener("input", () => {
					cfg.msgSaturate = clamp(Number(el.msgSat.value), 100, 200);
					markCustomMsg();
					commit();
				});
				el.msgRad.addEventListener("input", () => {
					cfg.msgRadius = clamp(Number(el.msgRad.value), 6, 26);
					markCustomMsg();
					commit();
				});
				$$("#mcb-msg-border-seg button", root).forEach((b) => b.addEventListener("click", () => {
					cfg.msgBorder = b.dataset.border;
					markCustomMsg();
					commit();
				}));
				$$("#mcb-msg-shadow-seg button", root).forEach((b) => b.addEventListener("click", () => {
					cfg.msgShadow = b.dataset.shadow;
					markCustomMsg();
					commit();
				}));
				el.msgSyncComposer.addEventListener("change", () => {
					cfg.msgSyncComposer = el.msgSyncComposer.checked;
					commit();
				});
				$("#mcb-msg-reset", root).addEventListener("click", () => {
					Object.assign(cfg, {
						msgPreset: DEFAULTS.msgPreset,
						msgAiMode: DEFAULTS.msgAiMode,
						msgAiColor: DEFAULTS.msgAiColor,
						msgAiColor2: DEFAULTS.msgAiColor2,
						msgAiOpacity: DEFAULTS.msgAiOpacity,
						msgUserMode: DEFAULTS.msgUserMode,
						msgUserColor: DEFAULTS.msgUserColor,
						msgUserColor2: DEFAULTS.msgUserColor2,
						msgUserOpacity: DEFAULTS.msgUserOpacity,
						msgBlur: DEFAULTS.msgBlur,
						msgSaturate: DEFAULTS.msgSaturate,
						msgRadius: DEFAULTS.msgRadius,
						msgBorder: DEFAULTS.msgBorder,
						msgShadow: DEFAULTS.msgShadow,
						msgSyncComposer: DEFAULTS.msgSyncComposer
					});
					commit();
				});
				el.phyToggle.addEventListener("change", () => {
					cfg.phycat = el.phyToggle.checked;
					commit();
				});
				$$("#mcb-phy-themes .mcb-phy-chip", root).forEach((c) => c.addEventListener("click", () => {
					cfg.phycat = true;
					cfg.phycatTheme = c.dataset.phyTheme;
					commit();
				}));
				el.phyCallout.addEventListener("change", () => {
					cfg.phycatCallout = el.phyCallout.checked;
					commit();
				});
				el.phyMark.addEventListener("change", () => {
					cfg.phycatMark = el.phyMark.checked;
					commit();
				});
				el.phyHeading.addEventListener("change", () => {
					cfg.phycatHeading = el.phyHeading.checked;
					commit();
				});
				el.phyWm.addEventListener("change", () => {
					cfg.phycatWatermark = el.phyWm.checked;
					commit();
				});
				$("#mcb-phy-reset", root).addEventListener("click", () => {
					Object.assign(cfg, {
						phycat: DEFAULTS.phycat,
						phycatTheme: DEFAULTS.phycatTheme,
						phycatCallout: DEFAULTS.phycatCallout,
						phycatMark: DEFAULTS.phycatMark,
						phycatHeading: DEFAULTS.phycatHeading,
						phycatWatermark: DEFAULTS.phycatWatermark
					});
					commit();
				});
				$("#mcb-fab", root).addEventListener("click", () => {
					settingsEl.hidden = !settingsEl.hidden;
					if (!settingsEl.hidden) syncSettingsUI();
				});
				$("#mcb-close", root).addEventListener("click", () => {
					settingsEl.hidden = true;
				});
				document.addEventListener("click", (e) => {
					if (!settingsEl.hidden && !settingsEl.classList.contains("mcb-v2-embedded") && !root.classList.contains("mcb-v2-peek") && !root.contains(e.target) && !settingsEl.contains(e.target)) settingsEl.hidden = true;
				});
				$("#mcb-reset", root).addEventListener("click", async () => {
					await deleteLocalBgRecord();
					setLocalBgBlob(null);
					bgLoadError = "";
					Object.assign(cfg, DEFAULTS);
					commit();
					refresh();
				});
				$("#mcb-diag", root).addEventListener("click", async (e) => {
					const text = JSON.stringify(diagnostics(), null, 2);
					console.log("[Muse 美化] 诊断信息\n", text);
					try {
						await navigator.clipboard.writeText(text);
						e.target.textContent = "已复制 ✓";
					} catch {
						e.target.textContent = "见控制台";
					}
					setTimeout(() => {
						e.target.textContent = "复制诊断信息";
					}, 1600);
				});
				function cycleWidth() {
					cfg.width = WIDTH_PRESETS.find((w) => w > cfg.width + 10) ?? WIDTH_PRESETS[0];
					commit();
				}
				const toggleTimelineAction = () => {
					el.timeline.checked = !cfg.timeline;
					el.timeline.dispatchEvent(new Event("change"));
				};
				document.addEventListener("keydown", (e) => {
					if (e.key === "Escape" && !settingsEl.hidden && !root.classList.contains("mcb-v2")) {
						settingsEl.hidden = true;
						return;
					}
					if (!e.altKey || e.metaKey || e.ctrlKey) return;
					if (e.code === "KeyW") {
						e.preventDefault();
						cycleWidth();
					}
					if (e.code === "KeyT") {
						e.preventDefault();
						toggleTimelineAction();
					}
					if (e.code === "KeyF") {
						e.preventDefault();
						if (!settingsEl.hidden && $(".mcb-tab[data-tab=\"font\"]", root).classList.contains("mcb-tab-active")) settingsEl.hidden = true;
						else openSettings("font");
					}
					if (e.code === "KeyB") {
						e.preventDefault();
						if (!settingsEl.hidden && $(".mcb-tab[data-tab=\"bg\"]", root).classList.contains("mcb-tab-active")) settingsEl.hidden = true;
						else openSettings("bg");
					}
					if (e.code === "KeyM") {
						e.preventDefault();
						if (!settingsEl.hidden && $(".mcb-tab[data-tab=\"msg\"]", root).classList.contains("mcb-tab-active")) settingsEl.hidden = true;
						else openSettings("msg");
					}
					if (e.code === "KeyP") {
						e.preventDefault();
						if (!settingsEl.hidden && $(".mcb-tab[data-tab=\"phycat\"]", root).classList.contains("mcb-tab-active")) settingsEl.hidden = true;
						else openSettings("phycat");
					}
				});
				if (typeof GM_registerMenuCommand === "function") {
					GM_registerMenuCommand("自定义消息框与毛玻璃 (Alt+M)", () => openSettings("msg"));
					GM_registerMenuCommand("自定义背景设置 (Alt+B)", () => openSettings("bg"));
					GM_registerMenuCommand("Phycat Markdown 风格 (Alt+P)", () => openSettings("phycat"));
					GM_registerMenuCommand("自定义字体设置 (Alt+F)", () => openSettings("font"));
					GM_registerMenuCommand("切换聊天宽度 (Alt+W)", cycleWidth);
					GM_registerMenuCommand("开关 Timeline (Alt+T)", toggleTimelineAction);
				}
				const ACTION_LABEL = /react|reaction|reply|more|表情|回复|更多/i;
				const ACTION_CONTENT_SEL = "p, img, video, canvas, pre, table, blockquote, [data-message-role], [data-mcb-msg-surface], [data-mcb-native-bubble]";
				function clearActionBarMarkers(scope = document) {
					for (const el of $$("[data-mcb-actions]", scope)) el.removeAttribute("data-mcb-actions");
					for (const el of $$("[data-mcb-actions-mode]", scope)) el.removeAttribute("data-mcb-actions-mode");
					for (const el of $$("[data-mcb-actions-parent]", scope)) el.removeAttribute("data-mcb-actions-parent");
					for (const el of $$("[data-mcb-action-done]", scope)) el.removeAttribute("data-mcb-action-done");
				}
				function isPureActionWrapper(el, row) {
					if (!el || el === row) return false;
					if (el.matches(ACTION_CONTENT_SEL) || el.querySelector(ACTION_CONTENT_SEL)) return false;
					if (cleanText(el).length >= 30) return false;
					const r = el.getBoundingClientRect();
					if (r.width > 0 && (r.width > 360 || r.height > 72)) return false;
					return true;
				}
				function markActionBars(targetRow = null) {
					if (!cfg.bubbles) {
						clearActionBarMarkers();
						return;
					}
					if (!targetRow) for (const el of $$("[data-mcb-actions]")) {
						if (!el.querySelector("p, img, video, pre, table, blockquote")) continue;
						el.removeAttribute("data-mcb-actions");
						el.removeAttribute("data-mcb-actions-mode");
						el.removeAttribute("data-mcb-actions-parent");
						el.closest("[data-message-item]")?.removeAttribute("data-mcb-action-done");
					}
					const rows = targetRow ? [targetRow] : $$("#hatch-chat-scroll [data-message-item]");
					for (const row of rows) {
						if (!targetRow && row.dataset.mcbActionDone === "1") continue;
						const rowRect = row.getBoundingClientRect();
						const buttons = $$("button", row).filter((btn) => {
							if (btn.closest("[data-mcb-actions], [data-mcb-gen], [data-mcb-code-toolbar]")) return false;
							if (ACTION_LABEL.test(`${btn.getAttribute("aria-label") || ""} ${btn.title || ""}`)) return true;
							if (btn.querySelector("svg") && !cleanText(btn)) {
								const r = btn.getBoundingClientRect();
								return r.width > 0 && rowRect.right - r.right < 96;
							}
							return false;
						});
						const containers = new Set();
						for (const btn of buttons) {
							let cur = btn.parentElement, top = null;
							while (cur && cur !== row) {
								if (!isPureActionWrapper(cur, row)) break;
								top = cur;
								cur = cur.parentElement;
							}
							if (top) containers.add(top);
						}
						if (containers.size) row.dataset.mcbActionDone = "1";
						for (const c of containers) {
							c.dataset.mcbActions = "true";
							if (getComputedStyle(c).display === "none") c.dataset.mcbActionsMode = "hover";
							if (c.parentElement && /flex/.test(getComputedStyle(c.parentElement).display)) c.parentElement.dataset.mcbActionsParent = "true";
						}
					}
				}
				let lastActionScan = 0;
				document.addEventListener("mouseover", (e) => {
					if (!cfg.bubbles) return;
					const row = e.target instanceof Element && e.target.closest("[data-message-item]");
					if (!row || row.dataset.mcbActionDone === "1") return;
					const now = Date.now();
					if (now - lastActionScan < 180) return;
					lastActionScan = now;
					requestAnimationFrame(() => markActionBars(row));
				}, { passive: true });
				function ensureMounted() {
					const headOrDoc = document.head || document.documentElement;
					if (headOrDoc && !style.isConnected) headOrDoc.appendChild(style);
					const host = document.body || document.documentElement;
					if (host && !root.isConnected) host.appendChild(root);
					ensureBgLayer();
				}
				function refresh() {
					safeRun("ensureMounted", ensureMounted);
					safeRun("syncTheme", syncTheme);
					safeRun("discoverAndWiden", discoverAndWiden);
					safeRun("markBgContainers", markBgContainers);
					safeRun("markActionBars", markActionBars);
					safeRun("markMessageSurfaces", markMessageSurfaces);
					safeRun("markLoadingBubbles", markLoadingBubbles);
					safeRun("markFloatingChatControls", markFloatingChatControls);
					safeRun("enhancePhycatContent", enhancePhycatContent);
					safeRun("featureRefresh", () => hooks.onRefresh?.(getChat));
				}
				const refreshDebounced = debounce(refresh, 750);
				const refreshFast = debounce(refresh, 240);
				const bgRescanDebounced = debounce(() => {
					if (cfg.bgMode !== "off") safeRun("markBgContainers", markBgContainers);
				}, 280);
				const uiScanDebounced = debounce(() => {
					safeRun("markLoadingBubbles", markLoadingBubbles);
					safeRun("markFloatingChatControls", markFloatingChatControls);
				}, 80);
				let lastHref = location.href;
				function checkRouteChange() {
					ensureMounted();
					if (location.href !== lastHref) {
						lastHref = location.href;
						refreshFast();
					} else if (cfg.bgMode !== "off" && $$("[data-mcb-bg-clear=\"1\"]").length === 0) safeRun("markBgContainers", markBgContainers);
				}
				new MutationObserver((mutations) => {
					checkRouteChange();
					let layoutChanged = false;
					if (mutations.some((m) => {
						const t = m.target instanceof Element ? m.target : m.target.parentElement;
						if (!t || t.closest("#mcb-root, #mcb-bg-layer, #mcb-native-embed, [data-mcb-gen]")) return false;
						if ([...m.addedNodes, ...m.removedNodes].every((n) => n instanceof Element && n.dataset?.mcbGen === "1")) return false;
						if (t.closest("[role=\"log\"]")) {
							if (m.addedNodes.length && [...m.addedNodes].every((n) => n instanceof Element && (n.classList.contains("mcb-callout-title") || n.dataset?.mcbGen === "1" || n.dataset?.mcbCalloutSrc === "1" || n.dataset?.mcbMarkDelim === "1"))) return false;
							if (m.addedNodes.length && [...m.addedNodes].some((n) => n instanceof Element && (n.matches?.(LOADING_SEMANTIC_SEL) || n.matches?.("[data-message-item], [role=\"log\"]") || n.querySelector?.(`${LOADING_SEMANTIC_SEL}, [data-message-item]`))) || !!t.closest("[role=\"status\"], [aria-busy=\"true\"], [data-typing], [data-loading]")) uiScanDebounced();
							return true;
						}
						if (cfg.bgMode !== "off" && m.addedNodes.length && !t.closest("[data-message-item]")) {
							if ([...m.addedNodes].some((n) => n instanceof Element && n.tagName !== "SCRIPT" && n.tagName !== "STYLE")) layoutChanged = true;
						}
						return [...m.addedNodes].some((n) => n instanceof Element && (n.matches?.("[data-message-item], [role=\"log\"]") || n.querySelector?.("[data-message-item]")));
					})) refreshDebounced();
					else if (layoutChanged) bgRescanDebounced();
				}).observe(document.documentElement, {
					childList: true,
					subtree: true
				});
				new MutationObserver(() => safeRun("syncTheme", syncTheme)).observe(document.documentElement, {
					attributes: true,
					attributeFilter: [
						"class",
						"data-theme",
						"style"
					]
				});
				matchMedia("(prefers-color-scheme: dark)").addEventListener?.("change", () => safeRun("syncTheme", syncTheme));
				addEventListener("resize", refreshDebounced);
				addEventListener("popstate", checkRouteChange);
				setInterval(checkRouteChange, 1e3);
				if (cfg.bgHasLocal) loadLocalBgRecord().then((rec) => {
					if (rec?.blob) {
						setLocalBgBlob(rec.blob);
						if (!cfg.bgLocalMeta && rec.name) cfg.bgLocalMeta = `${rec.name} · ${formatBytes(rec.size || rec.blob.size)}`;
						safeRun("applyBackground", applyBackground);
						safeRun("syncSettingsUI", syncSettingsUI);
					} else {
						cfg.bgHasLocal = false;
						cfg.bgLocalMeta = "";
						saveCfg();
						safeRun("syncSettingsUI", syncSettingsUI);
					}
				}).catch(() => {});
				safeRun("syncSettingsUI", syncSettingsUI);
				safeRun("applyAppearance", applyAppearance);
				refresh();
				[
					600,
					1500,
					3e3,
					6e3
				].forEach((ms) => setTimeout(refresh, ms));
				console.info(`[Muse 美化] v${version} 已启动`, location.href);
			}
			boot();
		})();
		return {
			applyAppearance: () => runtimeApplyAppearance(),
			syncSettingsUI: () => runtimeSyncSettingsUI()
		};
	}
	var VALID_ENTRY_MODES = new Set([
		"native",
		"topbar",
		"floating",
		"rail",
		"both"
	]);
	var VALID_BG_MODES = new Set([
		"off",
		"preset",
		"color",
		"image"
	]);
	var VALID_SCOPES = new Set(["chat", "global"]);
	var VALID_PHYCAT_THEMES = new Set(PHYCAT_THEMES.map((theme) => theme.id));
	function exportConfigToJson(cfg) {
		const clean = { ...cfg };
		delete clean.bgHasLocal;
		delete clean.bgLocalMeta;
		if (clean.bgMode === "image" && !clean.bgImageUrl) clean.bgMode = "off";
		const bundle = {
			schema: "muse-chat-beautify-config",
			version: 1,
			exportedAt: new Date().toISOString(),
			config: clean
		};
		return JSON.stringify(bundle, null, 2);
	}
	function parseImportedConfig(rawText) {
		const trimmed = String(rawText || "").trim();
		if (!trimmed) return {
			ok: false,
			error: "请先粘贴导出的配置 JSON"
		};
		let parsed;
		try {
			parsed = JSON.parse(trimmed);
		} catch {
			return {
				ok: false,
				error: "JSON 格式无效，请检查是否完整粘贴"
			};
		}
		if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {
			ok: false,
			error: "配置根节点必须是 JSON 对象"
		};
		const obj = parsed;
		const source = obj.schema === "muse-chat-beautify-config" && obj.config && typeof obj.config === "object" && !Array.isArray(obj.config) ? obj.config : obj;
		const knownKeys = new Set(Object.keys(DEFAULTS));
		const patch = {};
		let matched = 0;
		for (const [key, value] of Object.entries(source)) {
			if (!knownKeys.has(key) || key === "bgHasLocal" || key === "bgLocalMeta") continue;
			const defVal = DEFAULTS[key];
			if (typeof defVal === "boolean") {
				if (typeof value === "boolean") {
					patch[key] = value;
					matched++;
				}
				continue;
			}
			if (typeof defVal === "number") {
				const n = Number(value);
				if (!Number.isFinite(n)) continue;
				if (key === "width") patch[key] = clamp(Math.round(n), 820, MAX_WIDTH);
				else if (key === "codeFoldAfter") patch[key] = normalizeCodeFoldAfter(n);
				else if (key === "timelineWidth" || key === "timelineOffset") patch[key] = normalizeTimelineSize(key, n);
				else if (key === "bgOverlay" || key === "bgToneOverlay") patch[key] = clamp(Math.round(n), 0, 90);
				else if (key === "bgBlur") patch[key] = clamp(Math.round(n), 0, 24);
				else if (key === "msgAiOpacity") patch[key] = clamp(Math.round(n), 0, 100);
				else if (key === "msgUserOpacity") patch[key] = clamp(Math.round(n), 10, 100);
				else if (key === "msgBlur") patch[key] = clamp(Math.round(n), 0, 32);
				else if (key === "msgSaturate") patch[key] = clamp(Math.round(n), 100, 200);
				else if (key === "msgRadius") patch[key] = clamp(Math.round(n), 6, 26);
				else if (key === "fontSize") patch[key] = n < 13 ? 0 : clamp(n, 13, 20);
				else if (key === "lineHeight") patch[key] = n < 1.4 ? 0 : clamp(Number(n.toFixed(2)), 1.4, 2.1);
				else if (key === "letterSpacing") patch[key] = clamp(Number(n.toFixed(2)), 0, .08);
				else patch[key] = n;
				matched++;
				continue;
			}
			if (typeof defVal === "string" && typeof value === "string") {
				if (key === "entryMode") {
					if (!VALID_ENTRY_MODES.has(value)) continue;
					patch.entryMode = normalizeEntryMode(value);
					matched++;
					continue;
				}
				if (key === "timelinePosition" && value !== "left" && value !== "right") continue;
				if (key === "timelineTrigger" && value !== "hover" && value !== "click") continue;
				if (key === "bgMode" && !VALID_BG_MODES.has(value)) continue;
				if ((key === "fontScope" || key === "bgScope") && !VALID_SCOPES.has(value)) continue;
				if (key === "phycatTheme" && !VALID_PHYCAT_THEMES.has(value)) continue;
				if (key === "themeMode" && value !== "auto" && value !== "light" && value !== "dark") continue;
				if (key === "activeThemeId" && value.length > 64) continue;
				if ([
					"bgColor",
					"msgAiColor",
					"msgAiColor2",
					"msgUserColor",
					"msgUserColor2"
				].includes(key)) patch[key] = normalizeHex(value, defVal);
				else patch[key] = value;
				matched++;
			}
		}
		if (matched === 0) return {
			ok: false,
			error: "未识别到有效的 Muse 美化配置字段"
		};
		return {
			ok: true,
			patch
		};
	}
	function createCodeBlockControls(cfg, onChange) {
		const controls = document.createElement("div");
		controls.className = "mcb-code-settings";
		controls.innerHTML = `
    <div class="mcb-row">
      <label for="mcb-code-enable">美化消息中的代码块</label>
      <input type="checkbox" id="mcb-code-enable" aria-controls="mcb-code-options">
    </div>
    <div id="mcb-code-options">
      <div class="mcb-row">
        <label for="mcb-code-dots">顶栏显示三色圆点</label>
        <input type="checkbox" id="mcb-code-dots">
      </div>
      <div class="mcb-row">
        <label for="mcb-code-lines">显示行号</label>
        <input type="checkbox" id="mcb-code-lines">
      </div>
      <div class="mcb-row">
        <label for="mcb-code-wrap">默认自动换行</label>
        <input type="checkbox" id="mcb-code-wrap">
      </div>
      <div class="mcb-col">
        <div class="mcb-col-head">
          <label for="mcb-code-fold-after">长代码自动折叠</label>
          <output class="mcb-badge" for="mcb-code-fold-after"></output>
        </div>
        <input type="range" id="mcb-code-fold-after" min="0" max="200" step="1" aria-describedby="mcb-code-hint">
        <span class="mcb-v2-subnote" id="mcb-code-hint">拖到最左侧可关闭自动折叠。每个代码块都能单独展开、折叠或换行。</span>
      </div>
    </div>
    <div class="mcb-row"><button type="button" class="mcb-btn">重置代码块设置</button></div>
  `;
		const input = (id) => controls.querySelector(`#mcb-code-${id}`);
		const toggles = {
			codeBlocks: input("enable"),
			codeMacDots: input("dots"),
			codeLineNumbers: input("lines"),
			codeWrap: input("wrap")
		};
		const options = controls.querySelector("#mcb-code-options");
		const threshold = input("fold-after");
		const badge = controls.querySelector("output");
		const keys = Object.keys(toggles);
		const sync = () => {
			for (const key of keys) toggles[key].checked = cfg[key];
			options.hidden = !cfg.codeBlocks;
			threshold.value = String(cfg.codeFoldAfter);
			badge.value = cfg.codeFoldAfter ? `超过 ${cfg.codeFoldAfter} 行` : "仅手动";
			threshold.setAttribute("aria-valuetext", badge.value);
		};
		const commit = () => {
			sync();
			onChange();
		};
		for (const key of keys) toggles[key].addEventListener("change", () => {
			cfg[key] = toggles[key].checked;
			commit();
		});
		threshold.addEventListener("input", () => {
			cfg.codeFoldAfter = normalizeCodeFoldAfter(threshold.valueAsNumber);
			commit();
		});
		controls.querySelector("button").addEventListener("click", () => {
			Object.assign(cfg, CODE_BLOCK_DEFAULTS);
			commit();
		});
		sync();
		return {
			controls,
			sync
		};
	}
	function createTimelineControls(cfg, onChange) {
		const controls = document.createElement("div");
		controls.className = "mcb-timeline-options";
		controls.innerHTML = `
    <div class="mcb-row">
      <span>Timeline 位置</span>
      <div class="mcb-seg" role="group" aria-label="Timeline 位置">
        <button type="button" data-position="left">左侧</button>
        <button type="button" data-position="right">右侧</button>
      </div>
    </div>
    <div class="mcb-row">
      <span>展开方式</span>
      <div class="mcb-seg" role="group" aria-label="目录展开方式">
        <button type="button" data-trigger="hover">悬停</button>
        <button type="button" data-trigger="click">点击</button>
      </div>
    </div>
    <div class="mcb-row">
      <label for="mcb-timeline-compact">紧凑显示（每条一行）</label>
      <input id="mcb-timeline-compact" type="checkbox">
    </div>
    <div class="mcb-row"><button type="button" class="mcb-btn">重置目录样式</button></div>`;
		const compact = controls.querySelector("input");
		const reset = controls.querySelector(".mcb-btn");
		const positions = controls.querySelectorAll("[data-position]");
		const triggers = controls.querySelectorAll("[data-trigger]");
		const sizes = ["timelineOffset", "timelineWidth"].map((key) => {
			const [min, max] = TIMELINE_RANGES[key];
			const row = document.createElement("div");
			row.className = "mcb-col";
			row.innerHTML = `<div class="mcb-col-head">
      <label for="mcb-${key}">${key === "timelineWidth" ? "目录宽度" : "距聊天区边缘"}</label>
      <output for="mcb-${key}" class="mcb-badge"></output>
    </div><input type="range" id="mcb-${key}" min="${min}" max="${max}" step="${key === "timelineWidth" ? 4 : 1}">`;
			reset.parentElement.before(row);
			const input = row.querySelector("input");
			const output = row.querySelector("output");
			input.addEventListener("input", () => {
				cfg[key] = input.valueAsNumber;
				commit();
			});
			return {
				key,
				input,
				output
			};
		});
		function selected(btn, pressed) {
			btn.setAttribute("aria-pressed", String(pressed));
			btn.classList.toggle("mcb-seg-on", pressed);
		}
		function sync() {
			controls.hidden = !cfg.timeline;
			positions.forEach((btn) => selected(btn, btn.dataset.position === cfg.timelinePosition));
			triggers.forEach((btn) => selected(btn, btn.dataset.trigger === cfg.timelineTrigger));
			compact.checked = cfg.timelineCompact;
			for (const { key, input, output } of sizes) {
				input.value = String(cfg[key]);
				output.value = `${cfg[key]} px`;
			}
		}
		function commit() {
			sync();
			onChange();
		}
		positions.forEach((btn) => btn.addEventListener("click", () => {
			cfg.timelinePosition = btn.dataset.position === "left" ? "left" : "right";
			commit();
		}));
		triggers.forEach((btn) => btn.addEventListener("click", () => {
			cfg.timelineTrigger = btn.dataset.trigger === "click" ? "click" : "hover";
			commit();
		}));
		compact.addEventListener("change", () => {
			cfg.timelineCompact = compact.checked;
			commit();
		});
		reset.addEventListener("click", () => {
			Object.assign(cfg, TIMELINE_DEFAULTS);
			commit();
		});
		sync();
		return {
			controls,
			sync
		};
	}
	var settings_v2_default = "#mcb-root.mcb-v2,#mcb-native-embed{--mcb-fg:#1f2328;--mcb-muted:#7c8490;--mcb-line:#c9ced6;--mcb-panel:#fffffff5;--mcb-border:#1418201a;--mcb-hover:#1418200f;--mcb-input-bg:#0f172a0b;--mcb-z-trigger:2147480000;--v2-bg:#fff;--v2-card-bg:#f4f5f7;--v2-card-elev:#fff;--v2-tab-track:#f1f3f6;--v2-border:#0f172a14;--v2-divider:#0f172a11;--v2-fg:#111827;--v2-muted:#6b7280;--v2-hover:#0f172a0e;--v2-active-bg:#eff4ff;--v2-active-ring:#2563eb;--v2-active-fg:#1d4ed8;--v2-backdrop:#0f172a38;--v2-shadow:0 24px 68px #0f172a2e, 0 4px 16px #0f172a14;--v2-pill-bg:#fff;--v2-pill-shadow:0 2px 10px #0f172a12, 0 0 0 1px #0f172a12;--lightningcss-light:initial;--lightningcss-dark: ;color-scheme:light;color:var(--v2-fg);font-family:var(--mcb-font-body,-apple-system, BlinkMacSystemFont, \"Segoe UI\", \"PingFang SC\", \"Microsoft YaHei\", sans-serif)}#mcb-root.mcb-v2 :is(button,input,select,textarea),#mcb-native-embed :is(button,input,select,textarea){font-family:inherit}#mcb-root.mcb-v2.mcb-dark,html.mcb-dark #mcb-native-embed{--mcb-fg:#e8eaed;--mcb-muted:#9aa3af;--mcb-line:#4b5563;--mcb-panel:#1c1e23f5;--mcb-border:#ffffff1f;--mcb-hover:#ffffff14;--mcb-input-bg:#fff1;--v2-bg:#1a1d24;--v2-card-bg:#ffffff0c;--v2-card-elev:#ffffff16;--v2-tab-track:#ffffff0f;--v2-border:#ffffff18;--v2-divider:#ffffff13;--v2-fg:#f3f4f6;--v2-muted:#9ca3af;--v2-hover:#ffffff13;--v2-active-bg:#60a5fa26;--v2-active-ring:#60a5fa;--v2-active-fg:#93c5fd;--v2-backdrop:#0000007a;--v2-shadow:0 28px 72px #0000008f, 0 4px 18px #00000057;--v2-pill-bg:#222631;--v2-pill-shadow:0 4px 14px #0000005c, 0 0 0 1px #ffffff1a;--lightningcss-light: ;--lightningcss-dark:initial;color-scheme:dark;color:var(--v2-fg)}html.mcb-dark #mcb-native-embed #mcb-settings option{color:#e8eaed;background:#23262c}#mcb-root.mcb-v2 #mcb-fab{display:none!important}.mcb-native-nav-btn{appearance:none;color:#374151;box-sizing:border-box;text-align:left;cursor:pointer;background:0 0;border:0;border-radius:10px;flex:none;align-items:center;gap:10px;width:100%;min-height:36px;margin:0;padding:8px 12px;font-family:inherit;font-size:13.5px;font-weight:500;line-height:1.3;transition:background-color .14s,color .14s,box-shadow .14s;display:flex}.mcb-native-nav-btn svg{color:#6b7280;flex:none;width:16px;height:16px;transition:color .14s}.mcb-native-nav-btn:hover{color:#111827;background:#0f172a0d}.mcb-native-nav-btn.is-active{color:#1d4ed8!important;background:#eff4ff!important;font-weight:600!important;box-shadow:inset 0 0 0 1.5px #2563eb!important}.mcb-native-nav-btn.is-active svg{color:#2563eb!important}html.mcb-dark .mcb-native-nav-btn{color:#d1d5db}html.mcb-dark .mcb-native-nav-btn svg{color:#9ca3af}html.mcb-dark .mcb-native-nav-btn:hover{color:#f9fafb;background:#ffffff12}html.mcb-dark .mcb-native-nav-btn.is-active{color:#93c5fd!important;background:#60a5fa29!important;box-shadow:inset 0 0 0 1.5px #60a5fa!important}html.mcb-dark .mcb-native-nav-btn.is-active svg{color:#60a5fa!important}.mcb-native-beautify-selected [data-mcb-native-item=\"1\"]{color:inherit!important;box-shadow:none!important;background-color:#0000!important;background-image:none!important;border-color:#0000!important}#mcb-native-nav-btn:focus-visible,#mcb-settings button:focus-visible,#mcb-root .mcb-trigger:focus-visible{outline:2px solid var(--v2-active-ring,#2563eb);outline-offset:2px}:has(>#mcb-native-nav-btn){scrollbar-width:thin;min-height:0;overflow-y:auto}@media (max-height:780px){[role=tablist]:has(>#mcb-native-nav-btn){row-gap:1px}}.mcb-native-host-active{min-width:0;min-height:0;overflow:hidden}.mcb-native-host-active>:not(#mcb-native-embed){display:none!important}#mcb-native-embed{flex-direction:column;flex:auto;width:100%;min-width:0;height:100%;min-height:0;display:flex;overflow:hidden}#mcb-native-embed[hidden]{display:none!important}#mcb-root.mcb-v2 .mcb-trigger{z-index:var(--mcb-z-trigger,2147480000);appearance:none;cursor:pointer;border:0;justify-content:center;align-items:center;font-family:inherit;transition:background-color .15s,color .15s,box-shadow .15s,transform .15s;display:inline-flex;position:fixed}#mcb-root.mcb-v2 .mcb-trigger[hidden]{display:none!important}#mcb-root.mcb-v2 .mcb-trigger svg{flex:none;width:16px;height:16px}#mcb-root.mcb-v2 .mcb-trigger-topbar{background:var(--v2-pill-bg);color:var(--v2-fg);box-shadow:var(--v2-pill-shadow);border-radius:999px;gap:6px;padding:0 13px;font-size:13px;font-weight:500}#mcb-root.mcb-v2 .mcb-trigger-topbar:hover{transform:translateY(-.5px)}#mcb-root.mcb-v2 .mcb-trigger-topbar.is-open{background:var(--v2-active-bg);color:var(--v2-active-fg);box-shadow:inset 0 0 0 1.5px var(--v2-active-ring)}#mcb-root.mcb-v2 .mcb-trigger-fallback{background:var(--v2-pill-bg);width:36px;height:36px;color:var(--v2-fg);box-shadow:var(--v2-pill-shadow);opacity:.86;border-radius:11px;bottom:16px;left:62px}#mcb-root.mcb-v2 .mcb-trigger-fallback:hover{opacity:1;transform:translateY(-1px)}#mcb-root.mcb-v2 #mcb-backdrop{z-index:2147483001;background:var(--v2-backdrop);transition:background-color .18s,opacity .18s;position:fixed;inset:0}#mcb-root.mcb-v2 #mcb-backdrop[hidden]{display:none!important}#mcb-root.mcb-v2.mcb-v2-peek #mcb-backdrop{pointer-events:none;background:0 0}#mcb-root.mcb-v2.mcb-v2-scrubbing #mcb-backdrop{background:#0f172a08}#mcb-root.mcb-v2 #mcb-settings:not(.mcb-v2-embedded){font-size:13px;line-height:1.5;z-index:2147483002!important;background:var(--v2-bg)!important;width:min(92vw,600px)!important;height:min(82vh,640px)!important;max-height:86vh!important;color:var(--v2-fg)!important;border:1px solid var(--v2-border)!important;box-shadow:var(--v2-shadow)!important;-webkit-backdrop-filter:none!important;border-radius:20px!important;flex-direction:column!important;animation:.16s cubic-bezier(.2,.85,.3,1) mcb-v2-pop!important;position:fixed!important;inset:50% auto auto 50%!important;overflow:hidden!important;transform:translate(-50%,-50%)!important}#mcb-root.mcb-v2.mcb-v2-peek #mcb-settings:not(.mcb-v2-embedded){width:min(92vw,452px)!important;height:min(86vh,700px)!important;box-shadow:0 18px 50px #0f172a38, 0 0 0 1px var(--v2-border)!important;animation:none!important;top:50%!important;left:auto!important;right:16px!important;transform:translateY(-50%)!important}#mcb-root.mcb-v2.mcb-v2-scrubbing #mcb-settings:not(.mcb-v2-embedded){opacity:.92}@keyframes mcb-v2-pop{0%{opacity:0;transform:translate(-50%,-48%)scale(.98)}to{opacity:1;transform:translate(-50%,-50%)scale(1)}}#mcb-settings.mcb-v2-embedded{font-size:13px;line-height:1.5;width:100%!important;height:100%!important;min-height:0!important;max-height:none!important;box-shadow:none!important;-webkit-backdrop-filter:none!important;color:var(--v2-fg)!important;background:0 0!important;border:0!important;border-radius:0!important;flex-direction:column!important;flex:auto!important;animation:none!important;position:static!important;inset:auto!important;overflow:hidden!important;transform:none!important}#mcb-settings:not([hidden]){box-sizing:border-box;container-type:inline-size;display:flex!important}#mcb-settings[hidden],#mcb-settings [hidden]{display:none!important}#mcb-settings .mcb-v2-group:has(>.mcb-v2-card>[hidden]:only-child){display:none!important}#mcb-settings .mcb-v2-header{flex:none;justify-content:space-between;align-items:center;gap:12px;padding:16px 20px 10px;display:flex}#mcb-settings .mcb-v2-header-left{align-items:baseline;gap:8px;min-width:0;display:flex}#mcb-settings .mcb-v2-header-left h3{color:var(--v2-fg);margin:0;font-size:17px;font-weight:650;line-height:1.3}#mcb-settings .mcb-v2-ver{color:var(--v2-muted);font-variant-numeric:tabular-nums;font-size:11px;font-weight:500}#mcb-settings .mcb-v2-header-actions{flex:none;align-items:center;gap:6px;display:flex}#mcb-settings .mcb-v2-peek-btn{appearance:none;border:1px solid var(--v2-border);background:var(--v2-card-bg);color:var(--v2-muted);cursor:pointer;border-radius:999px;align-items:center;gap:5px;height:29px;padding:0 10px;font-size:12px;font-weight:550;transition:background-color .14s,color .14s,border-color .14s;display:inline-flex}#mcb-settings .mcb-v2-peek-btn svg{width:14px;height:14px}#mcb-settings .mcb-v2-peek-btn:hover{color:var(--v2-fg);background:var(--v2-hover)}#mcb-root.mcb-v2.mcb-v2-peek #mcb-settings:not(.mcb-v2-embedded) .mcb-v2-peek-btn{background:var(--v2-active-bg);color:var(--v2-active-fg);border-color:var(--v2-active-ring)}#mcb-settings .mcb-v2-close-btn{appearance:none;color:var(--v2-muted);cursor:pointer;background:0 0;border:0;border-radius:999px;place-items:center;width:30px;height:30px;padding:0;transition:background-color .14s,color .14s;display:grid}#mcb-settings .mcb-v2-close-btn svg{width:16px;height:16px}#mcb-settings .mcb-v2-close-btn:hover{background:var(--v2-hover);color:var(--v2-fg)}#mcb-settings .mcb-v2-top-tabs-wrap{border-bottom:1px solid var(--v2-border);flex:none;padding:2px 20px 12px}#mcb-settings .mcb-v2-top-tabs{background:var(--v2-tab-track);border:1px solid var(--v2-border);border-radius:12px;grid-template-columns:repeat(5,minmax(0,1fr));gap:3px;padding:3px;display:grid}#mcb-settings .mcb-v2-tab-btn{appearance:none;color:var(--v2-muted);white-space:nowrap;cursor:pointer;background:0 0;border:0;border-radius:9px;justify-content:center;align-items:center;gap:5px;height:32px;padding:0 6px;font-family:inherit;font-size:12.5px;font-weight:550;transition:background-color .14s,color .14s,box-shadow .14s;display:inline-flex}#mcb-settings .mcb-v2-tab-btn svg{flex:none;width:14px;height:14px}#mcb-settings .mcb-v2-tab-btn:hover{color:var(--v2-fg)}#mcb-settings .mcb-v2-tab-btn.is-active{background:var(--v2-card-elev);color:var(--v2-active-fg);box-shadow:0 1px 4px #0f172a1a, inset 0 0 0 1px var(--v2-border);font-weight:600}#mcb-settings .mcb-v2-tab-btn.is-active svg{color:var(--v2-active-ring)}#mcb-settings .mcb-v2-tab-sub{color:var(--v2-muted);margin:8px 2px 0;font-size:12px}#mcb-settings .mcb-v2-content{overscroll-behavior:contain;scrollbar-width:thin;flex:auto;min-height:0;padding:14px 20px 22px;overflow-y:auto}#mcb-settings .mcb-v2-panel[hidden]{display:none!important}#mcb-settings .mcb-v2-group{margin-bottom:15px}#mcb-settings .mcb-v2-group:last-child{margin-bottom:0}#mcb-settings .mcb-v2-group-title{color:var(--v2-muted);padding:0 4px 6px;font-size:12px;font-weight:550}#mcb-settings .mcb-v2-card{background:var(--v2-card-bg);border:1px solid var(--v2-border);border-radius:14px;padding:6px 14px}#mcb-settings .mcb-v2-card-preview{padding:10px}#mcb-settings .mcb-v2-card>.mcb-row,#mcb-settings .mcb-v2-card>.mcb-col,#mcb-settings .mcb-v2-card>.mcb-v2-row{border-bottom:1px solid var(--v2-divider);padding:10px 0;margin:0!important}#mcb-settings .mcb-v2-card>.mcb-row:last-child,#mcb-settings .mcb-v2-card>.mcb-col:last-child,#mcb-settings .mcb-v2-card>.mcb-v2-row:last-child,#mcb-settings .mcb-v2-card>div:last-child{border-bottom:0}#mcb-settings .mcb-v2-card .mcb-msg-sec{background:0 0!important;border:0!important;margin:0!important;padding:8px 0!important}#mcb-settings .mcb-v2-card .mcb-msg-sec-title{display:none}#mcb-settings .mcb-v2-card-preview .mcb-bg-preview,#mcb-settings .mcb-v2-card-preview .mcb-msg-preview,#mcb-settings .mcb-v2-card-preview .mcb-preview,#mcb-settings .mcb-v2-card-preview .mcb-phy-preview{margin:0!important}#mcb-settings .mcb-code-settings .mcb-row,#mcb-settings .mcb-code-settings .mcb-col{border-bottom:1px solid var(--v2-divider);min-height:42px;margin:0;padding-block:9px}#mcb-settings .mcb-code-settings>.mcb-row:last-child{border-bottom:0;justify-content:flex-end}#mcb-settings .mcb-code-settings .mcb-col{gap:10px}#mcb-settings .mcb-code-settings input:focus-visible{outline:2px solid var(--v2-active-ring);outline-offset:3px}#mcb-settings .mcb-v2-card>.mcb-timeline-options>:is(.mcb-row,.mcb-col){box-sizing:border-box;border-bottom:1px solid var(--v2-divider);min-height:44px;margin:0;padding-block:9px}#mcb-settings .mcb-timeline-options .mcb-row:last-child{border:0;justify-content:flex-end}#mcb-settings .mcb-timeline-options .mcb-col{gap:10px;padding-bottom:16px}#mcb-settings .mcb-timeline-options .mcb-seg button{min-width:60px;min-height:26px;color:var(--v2-muted);font-size:12px}#mcb-settings .mcb-timeline-options button.mcb-seg-on{background:var(--v2-card-elev);color:var(--v2-active-fg);box-shadow:0 1px 4px var(--v2-border)}#mcb-settings .mcb-timeline-options input:focus-visible,#mcb-settings #mcb-timeline-toggle:focus-visible{outline:2px solid var(--v2-active-ring);outline-offset:3px}#mcb-settings #mcb-phy-themes{grid-template-columns:repeat(auto-fill,minmax(108px,1fr))!important;gap:8px!important;display:grid!important}#mcb-settings #mcb-phy-themes .mcb-phy-chip{background:var(--v2-card-elev)!important;border:1px solid var(--v2-border)!important;border-radius:10px!important;padding:8px 10px!important}#mcb-settings #mcb-phy-themes .mcb-phy-chip.mcb-phy-on{border-color:var(--v2-active-ring)!important;background:var(--v2-active-bg)!important}#mcb-settings #mcb-phy-themes .mcb-phy-dot{border-radius:50%!important;width:16px!important;height:16px!important}#mcb-settings .mcb-v2-kbd-grid{grid-template-columns:repeat(2,minmax(0,1fr));gap:8px 14px;padding:8px 0;display:grid}#mcb-settings .mcb-v2-kbd-item{color:var(--v2-fg);justify-content:space-between;align-items:center;gap:8px;font-size:12.5px;display:flex}#mcb-settings .mcb-v2-kbd-item kbd{background:var(--v2-card-elev);border:1px solid var(--v2-border);color:var(--v2-muted);border-radius:6px;padding:2px 6px;font-family:inherit;font-size:11px}#mcb-settings .mcb-v2-io-actions{gap:8px;padding:8px 0;display:flex}#mcb-settings .mcb-v2-io-actions button{flex:1 1 0}#mcb-settings .mcb-v2-io-box{flex-direction:column;gap:8px;padding:8px 0 6px;display:flex}#mcb-settings .mcb-v2-io-box[hidden]{display:none!important}#mcb-settings .mcb-v2-io-msg{color:var(--v2-muted);min-height:18px;font-size:12px}#mcb-settings .mcb-v2-io-msg.is-err{color:#ef4444}#mcb-settings .mcb-v2-io-msg.is-ok{color:#10b981}#mcb-settings .mcb-v2-subnote{color:var(--v2-muted);margin:6px 4px 0;font-size:11.5px;line-height:1.55}#mcb-settings .mcb-v2-btn-row{gap:8px;padding:8px 0;display:flex}#mcb-settings .mcb-v2-btn-row>button{flex:1 1 0}@container (width<=514px){#mcb-settings .mcb-v2-tab-btn svg{display:none}#mcb-settings .mcb-v2-tab-btn{padding:0 2px;font-size:12px}#mcb-settings .mcb-v2-kbd-grid{grid-template-columns:1fr}}@container (width<=410px){#mcb-settings .mcb-v2-header,#mcb-settings .mcb-v2-top-tabs-wrap,#mcb-settings .mcb-v2-content{padding-inline:10px}#mcb-settings .mcb-v2-top-tabs{grid-template-columns:repeat(4,minmax(52px,1fr)) minmax(64px,1.25fr);overflow-x:auto}#mcb-settings .mcb-v2-card>.mcb-row{flex-wrap:wrap}#mcb-settings #mcb-v2-entry-seg{flex-wrap:wrap;display:flex}#mcb-settings .mcb-v2-ver{display:none}}@media (prefers-reduced-motion:reduce){#mcb-root.mcb-v2 #mcb-settings:not(.mcb-v2-embedded),#mcb-root.mcb-v2 #mcb-backdrop,#mcb-root.mcb-v2 .mcb-trigger,#mcb-native-nav-btn,#mcb-settings .mcb-v2-tab-btn{transition:none!important;animation:none!important}}#mcb-settings .mcb-theme-bundles{padding:4px 0 2px}#mcb-settings .mcb-theme-mode-row{border-bottom:1px solid var(--v2-divider);flex-wrap:wrap;justify-content:space-between;align-items:center;gap:10px;margin-bottom:10px;padding:2px 2px 10px;display:flex}#mcb-settings .mcb-theme-mode-text{flex-direction:column;gap:1px;min-width:0;display:flex}#mcb-settings .mcb-theme-mode-label{color:var(--v2-fg);font-size:12.5px;font-weight:600}#mcb-settings .mcb-theme-mode-hint{color:var(--v2-muted);font-size:11px}#mcb-settings #mcb-theme-mode-seg{flex:none}#mcb-settings #mcb-theme-mode-seg button{min-height:26px;color:var(--v2-muted);padding:0 10px;font-size:12px}#mcb-settings #mcb-theme-mode-seg button.mcb-seg-on{background:var(--v2-card-elev);color:var(--v2-active-fg);box-shadow:0 1px 4px var(--v2-border);font-weight:600}#mcb-settings .mcb-v2-theme-banner{background:var(--v2-active-bg);border:1px solid color-mix(in srgb, var(--v2-active-ring) 26%, transparent);color:var(--v2-active-fg);border-radius:11px;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:8px;margin:0 0 12px;padding:8px 12px;font-size:12px;line-height:1.4;display:flex}#mcb-settings .mcb-v2-theme-banner-btn{appearance:none;border:1px solid color-mix(in srgb, var(--v2-active-ring) 38%, transparent);background:var(--v2-card-elev);color:var(--v2-active-fg);font:inherit;cursor:pointer;white-space:nowrap;border-radius:999px;padding:3px 9px;font-size:11.5px;font-weight:550;transition:background-color .14s,border-color .14s}#mcb-settings .mcb-v2-theme-banner-btn:hover{border-color:var(--v2-active-ring)}#mcb-settings .mcb-msg-grid{grid-template-columns:repeat(2,minmax(0,1fr))!important;gap:8px!important;display:grid!important}#mcb-settings .mcb-msg-preset{background:var(--v2-card-elev)!important;border:1px solid var(--v2-border)!important;border-radius:11px!important;padding:9px 11px!important}#mcb-settings .mcb-msg-preset.mcb-msg-on{border-color:var(--v2-active-ring)!important;background:var(--v2-active-bg)!important;box-shadow:0 0 0 1px var(--v2-active-ring)!important}#mcb-settings .mcb-msg-preset b{color:var(--v2-fg)!important;font-size:12.5px!important}#mcb-settings .mcb-msg-preset small{color:var(--v2-muted)!important;font-size:11px!important;line-height:1.4!important}#mcb-settings .mcb-theme-grid{grid-template-columns:repeat(auto-fill,minmax(164px,1fr));gap:10px;display:grid}#mcb-settings .mcb-theme-card-wrap{min-width:0;position:relative}#mcb-settings .mcb-theme-card{appearance:none;border:1px solid var(--v2-border);background:var(--v2-card-elev);width:100%;color:var(--v2-fg);font:inherit;text-align:left;cursor:pointer;border-radius:13px;flex-direction:column;gap:7px;padding:7px;transition:transform .15s,box-shadow .15s,border-color .15s;display:flex;box-shadow:0 1px 2px #0f172a0a}#mcb-settings .mcb-theme-card:hover{border-color:color-mix(in srgb, var(--v2-active-ring) 34%, var(--v2-border));transform:translateY(-1px);box-shadow:0 7px 18px #0f172a1a}#mcb-settings .mcb-theme-card.is-active{border-color:var(--v2-active-ring);box-shadow:0 0 0 1.5px var(--v2-active-ring), 0 6px 16px #2563eb1f}#mcb-settings .mcb-theme-thumb{background-position:50%;background-size:cover;border-radius:9px;height:76px;display:block;position:relative;overflow:hidden;box-shadow:inset 0 0 0 1px #ffffff29}#mcb-settings .mcb-theme-thumb[data-tone=light]{box-shadow:inset 0 0 0 1px #0f172a17}#mcb-settings .mcb-theme-thumb:after{content:\"\";pointer-events:none;background:linear-gradient(#ffffff0f,#0f172a1a);position:absolute;inset:0}#mcb-settings .mcb-theme-thumb[data-tone=light]:after{background:linear-gradient(#ffffff05,#0f172a09)}#mcb-settings .mcb-theme-thumb-type{z-index:1;letter-spacing:.01em;text-shadow:0 1px 2px #0f172a1a;font-size:17px;font-weight:700;line-height:1;position:absolute;top:8px;left:9px}#mcb-settings .mcb-theme-thumb-ai,#mcb-settings .mcb-theme-thumb-user{z-index:1;border-radius:5px;display:block;position:absolute;box-shadow:0 1px 4px #0f172a1a,inset 0 0 0 1px #ffffff2e}#mcb-settings .mcb-theme-thumb[data-tone=light] .mcb-theme-thumb-user{box-shadow:0 1px 2px #0f172a0f,inset 0 0 0 1px #0f172a12}#mcb-settings .mcb-theme-thumb-ai{background:var(--t-ai);width:58%;height:16px;bottom:22px;left:9px}#mcb-settings .mcb-theme-thumb-ai.is-frameless{box-shadow:none;background:0 0;border-radius:0}#mcb-settings .mcb-theme-thumb-ai.is-frameless:before,#mcb-settings .mcb-theme-thumb-ai.is-frameless:after{content:\"\";background:var(--t-muted);border-radius:999px;height:3.5px;position:absolute;left:0}#mcb-settings .mcb-theme-thumb-ai.is-frameless:before{opacity:.72;width:100%;top:3px}#mcb-settings .mcb-theme-thumb-ai.is-frameless:after{opacity:.46;width:72%;bottom:3px}#mcb-settings .mcb-theme-thumb-user{background:var(--t-user);width:42%;height:12px;bottom:8px;right:9px}#mcb-settings .mcb-theme-thumb-accent{z-index:1;background:linear-gradient(90deg, var(--t-accent), var(--t-accent2));border-radius:3px;width:18px;height:3px;position:absolute;bottom:8px;left:9px}#mcb-settings .mcb-theme-meta{flex-direction:column;gap:2px;min-width:0;padding:0 2px 1px;display:flex}#mcb-settings .mcb-theme-name{text-overflow:ellipsis;white-space:nowrap;align-items:center;gap:4px;font-size:12.5px;font-weight:600;line-height:1.35;display:flex;overflow:hidden}#mcb-settings .mcb-theme-card.is-active .mcb-theme-name:before{content:\"✓\";color:var(--v2-active-ring);font-weight:700}#mcb-settings .mcb-theme-desc{color:var(--v2-muted);-webkit-line-clamp:2;-webkit-box-orient:vertical;font-size:10.5px;line-height:1.45;display:-webkit-box;overflow:hidden}#mcb-settings .mcb-theme-del{z-index:2;color:#fff;cursor:pointer;opacity:.62;background:#0f172a75;border:0;border-radius:7px;justify-content:center;align-items:center;width:22px;height:22px;padding:0;transition:opacity .14s,background-color .14s;display:inline-flex;position:absolute;top:10px;right:10px}#mcb-settings .mcb-theme-del:hover,#mcb-settings .mcb-theme-del:focus-visible{opacity:1;background:#be2832db}#mcb-settings .mcb-theme-del svg{width:13px;height:13px}#mcb-settings .mcb-theme-del.is-confirm{opacity:1;background:#dc2626}#mcb-settings .mcb-theme-actions{flex-wrap:wrap;gap:8px;padding:10px 0 2px;display:flex}#mcb-settings .mcb-theme-actions .mcb-btn{flex:150px;min-height:32px;font-size:12px}#mcb-settings .mcb-theme-actions .mcb-btn:disabled{opacity:.45;cursor:not-allowed}#mcb-settings .mcb-theme-save-form{gap:8px;padding:8px 0 2px;display:flex}#mcb-settings .mcb-theme-save-form input{border:1px solid var(--v2-border);background:var(--mcb-input-bg,var(--v2-card-elev));min-width:0;height:32px;color:var(--v2-fg);font:inherit;border-radius:9px;flex:1;padding:0 10px;font-size:12.5px}#mcb-settings .mcb-theme-save-form input:focus-visible{outline:2px solid var(--v2-active-ring);outline-offset:1px}#mcb-settings .mcb-theme-save-form .mcb-btn-primary{border-color:var(--v2-active-ring);background:var(--v2-active-bg);color:var(--v2-active-fg)}#mcb-settings .mcb-theme-status{min-height:17px;color:var(--v2-muted);padding-top:4px;font-size:11.5px;line-height:1.4}#mcb-settings .mcb-theme-status.is-err{color:#dc2626}";
	var SPARKLES_SVG$1 = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
  <path d="M9.937 15.5A2 2 0 0 0 8.5 14.063l-6.135-1.582a.5.5 0 0 1 0-.962L8.5 9.936A2 2 0 0 0 9.937 8.5l1.582-6.135a.5.5 0 0 1 .963 0L14.063 8.5A2 2 0 0 0 15.5 9.937l6.135 1.581a.5.5 0 0 1 0 .964L15.5 14.063a2 2 0 0 0-1.437 1.437l-1.582 6.135a.5.5 0 0 1-.963 0z"/>
  <path d="M20 3v4"/><path d="M22 5h-4"/>
</svg>`;
	var CALL_LABEL_RE = /通话|call|voice|audio/i;
	function isElementVisible(el) {
		const cs = getComputedStyle(el);
		if (cs.display === "none" || cs.visibility === "hidden" || parseFloat(cs.opacity) === 0) return false;
		const r = el.getBoundingClientRect();
		return r.width > 0 && r.height > 0;
	}
	function findTopbarCallAnchor(doc = document, win = window) {
		const vw = win.innerWidth;
		if (vw < 640) return null;
		const buttons = [...doc.querySelectorAll("button")].filter((el) => {
			if (el.closest("#mcb-root, #mcb-native-embed, [role=\"dialog\"], [aria-modal=\"true\"], dialog, [data-message-item]")) return false;
			if (!isElementVisible(el)) return false;
			const r = el.getBoundingClientRect();
			if (r.top < 4 || r.top > 92 || r.height < 26 || r.height > 48 || r.width < 44 || r.width > 160) return false;
			if (r.left < vw * .35) return false;
			const label = `${el.textContent || ""} ${el.getAttribute("aria-label") || ""} ${el.getAttribute("title") || ""}`;
			return CALL_LABEL_RE.test(label);
		});
		if (!buttons.length) return null;
		buttons.sort((a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top);
		const r = buttons[0].getBoundingClientRect();
		return {
			right: Math.max(12, Math.round(vw - r.left + 8)),
			top: Math.round(r.top),
			height: Math.round(r.height),
			element: buttons[0]
		};
	}
	var EntryTriggerController = class {
		topbarBtn;
		fallbackBtn;
		opts;
		activeTarget = "native";
		constructor(opts) {
			this.opts = opts;
			this.topbarBtn = document.createElement("button");
			this.topbarBtn.id = "mcb-trigger-topbar";
			this.topbarBtn.type = "button";
			this.topbarBtn.className = "mcb-trigger mcb-trigger-topbar";
			this.topbarBtn.setAttribute("aria-label", "打开 Muse 美化设置 (Alt+,)");
			this.topbarBtn.title = "美化设置 (Alt+,)";
			this.topbarBtn.innerHTML = `${SPARKLES_SVG$1}<span>美化</span>`;
			this.topbarBtn.hidden = true;
			this.fallbackBtn = document.createElement("button");
			this.fallbackBtn.id = "mcb-trigger-fallback";
			this.fallbackBtn.type = "button";
			this.fallbackBtn.className = "mcb-trigger mcb-trigger-fallback";
			this.fallbackBtn.setAttribute("aria-label", "打开 Muse 美化设置 (Alt+,)");
			this.fallbackBtn.title = "Muse 美化设置 (Alt+,)";
			this.fallbackBtn.innerHTML = SPARKLES_SVG$1;
			this.fallbackBtn.hidden = true;
			for (const btn of [this.topbarBtn, this.fallbackBtn]) {
				btn.addEventListener("click", (e) => {
					e.stopPropagation();
					this.opts.onToggle();
				});
				this.opts.root.appendChild(btn);
			}
		}
		setOpenState(isOpen) {
			for (const btn of [this.topbarBtn, this.fallbackBtn]) {
				btn.classList.toggle("is-open", isOpen);
				btn.setAttribute("aria-expanded", String(isOpen));
			}
		}
		update() {
			const mode = normalizeEntryMode(this.opts.getMode());
			if (mode !== "native" && isBlockingOverlayOpen()) {
				this.topbarBtn.hidden = true;
				this.fallbackBtn.hidden = true;
				return;
			}
			if (mode === "native") {
				this.topbarBtn.hidden = true;
				this.fallbackBtn.hidden = true;
				this.activeTarget = "native";
				return;
			}
			if (mode === "topbar") {
				const topbarAnchor = findTopbarCallAnchor();
				if (topbarAnchor && !isElementOccluded(topbarAnchor.element)) {
					this.topbarBtn.style.right = `${topbarAnchor.right}px`;
					this.topbarBtn.style.top = `${topbarAnchor.top}px`;
					this.topbarBtn.style.height = `${topbarAnchor.height}px`;
					this.topbarBtn.hidden = false;
					this.fallbackBtn.hidden = true;
					this.activeTarget = "topbar";
					return;
				}
				this.topbarBtn.hidden = true;
				this.fallbackBtn.hidden = true;
				this.activeTarget = "native";
				return;
			}
			this.topbarBtn.hidden = true;
			this.fallbackBtn.hidden = false;
			this.activeTarget = "floating";
		}
		getActiveTarget() {
			return this.activeTarget;
		}
	};
	var NATIVE_TAB_LABEL_RE = /^(通用|浏览器|连接器|钱包|安全存储|权限|消息渠道|设备|数据控制|声音和虚拟形象|帮助与支持|法律信息|general|browser|connectors?|wallet|secure storage|permissions?|channels?|devices?|data controls?|voice.*avatar|help.*support|legal(?: information)?)$/i;
	var LOGOUT_LABEL_RE = /^(退出|退出登录|登出|log\s*out|sign\s*out)$/i;
	var CLOSE_LABEL_RE = /^(?:关闭(?:设置|弹窗|对话框|窗口)?|(?:close|dismiss)(?: settings| dialog| modal)?|[×✕✖])$/i;
	var NAV_ITEM = "button, [role=\"tab\"], [role=\"menuitem\"], [role=\"button\"], a";
	var DIALOG = "[role=\"dialog\"], [aria-modal=\"true\"], dialog[open]";
	var EXCLUDED = "#mcb-root, #mcb-native-embed, [data-mcb-gen], [role=\"log\"], [data-message-item]";
	var SPARKLES_SVG = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
  <path d="M9.937 15.5A2 2 0 0 0 8.5 14.063l-6.135-1.582a.5.5 0 0 1 0-.962L8.5 9.936A2 2 0 0 0 9.937 8.5l1.582-6.135a.5.5 0 0 1 .963 0L14.063 8.5A2 2 0 0 0 15.5 9.937l6.135 1.581a.5.5 0 0 1 0 .964L15.5 14.063a2 2 0 0 0-1.437 1.437l-1.582 6.135a.5.5 0 0 1-.963 0z"/>
  <path d="M20 3v4"/><path d="M22 5h-4"/>
</svg>`;
	function cleanLabel(el) {
		return el.textContent?.replace(/\s+/g, " ").trim() || el.getAttribute("aria-label")?.trim() || "";
	}
	function isOpenDialog(el) {
		if (!el.isConnected || el.closest(`${EXCLUDED}, [hidden], [aria-hidden="true"], dialog:not([open])`)) return false;
		if (el.dataset.state === "closed") return false;
		const cs = getComputedStyle(el);
		if (cs.display === "none" || cs.visibility === "hidden") return false;
		return !el.ownerDocument.documentElement.clientWidth || el.getClientRects().length > 0;
	}
	function findCloseButton(dialog) {
		return [...dialog.querySelectorAll("button, [role=\"button\"]")].filter((btn) => !btn.closest(`${EXCLUDED}, [hidden], [disabled], [aria-hidden="true"]`)).find((btn) => {
			const label = btn.getAttribute("aria-label") || btn.title || cleanLabel(btn);
			return label ? CLOSE_LABEL_RE.test(label.trim()) : !!btn.querySelector("svg.lucide-x, [data-icon=\"x\"], [data-icon=\"close\"]");
		});
	}
	function findColumns(dialog) {
		const items = [...dialog.querySelectorAll(NAV_ITEM)].filter((el) => !el.closest(`${EXCLUDED}, [hidden], [aria-hidden="true"]`));
		const matched = items.filter((el) => NATIVE_TAB_LABEL_RE.test(cleanLabel(el)));
		if (matched.length < 3) return null;
		for (const item of matched) {
			let navList = item.parentElement;
			while (navList && navList !== dialog && matched.filter((el) => navList.contains(el)).length < 3) navList = navList.parentElement;
			if (!navList || navList === dialog || navList.closest(NAV_ITEM)) continue;
			const nativeItems = items.filter((el) => navList.contains(el) && !LOGOUT_LABEL_RE.test(cleanLabel(el)));
			for (let side = navList; side && side !== dialog; side = side.parentElement) {
				if (!side.parentElement) break;
				const candidates = [...side.parentElement.children].filter((el) => el instanceof HTMLElement && el !== side && !el.matches(`${NAV_ITEM}, script, style, [hidden], [data-mcb-gen]`) && !items.some((btn) => el.contains(btn) && LOGOUT_LABEL_RE.test(cleanLabel(btn))) && !/^(?:设置|settings)$/i.test(cleanLabel(el)));
				const sideRect = side.getBoundingClientRect();
				const contentCol = candidates.find((el) => {
					const r = el.getBoundingClientRect();
					if (!sideRect.width && !r.width) return el.childElementCount > 0;
					return r.width >= 240 && r.left >= sideRect.right - 2;
				});
				if (contentCol) return {
					dialog,
					navList,
					sidebarCol: side,
					contentCol,
					nativeItems
				};
			}
		}
		return null;
	}
	function findNativeSettingsDialog(doc = document) {
		for (const dialog of doc.querySelectorAll(DIALOG)) {
			if (!isOpenDialog(dialog)) continue;
			const found = findColumns(dialog);
			if (found) return found;
		}
		const titles = doc.querySelectorAll("h1, h2, h3, [role=\"heading\"], [aria-label=\"设置\"], [aria-label=\"Settings\"]");
		for (const title of titles) {
			if (title.closest(`${DIALOG}, ${EXCLUDED}`) || !/^(?:设置|settings)$/i.test(cleanLabel(title))) continue;
			let parent = title.parentElement;
			for (let depth = 0; parent && parent !== doc.body && depth < 6; depth++, parent = parent.parentElement) {
				const r = parent.getBoundingClientRect();
				if (r.width < 480 || r.height < 320 || !isOpenDialog(parent)) continue;
				const found = findColumns(parent);
				if (found) return found;
			}
		}
		return null;
	}
	var NativeSettingsHost = class {
		current = null;
		navBtn = document.createElement("button");
		embed = document.createElement("div");
		active = false;
		callbacks;
		constructor(callbacks) {
			this.callbacks = callbacks;
			const btn = this.navBtn;
			btn.type = "button";
			btn.id = "mcb-native-nav-btn";
			btn.className = "mcb-native-nav-btn";
			btn.dataset.mcbGen = "1";
			btn.dataset.mcbNativeNav = "1";
			btn.setAttribute("role", "tab");
			btn.setAttribute("aria-selected", "false");
			btn.setAttribute("aria-controls", "mcb-native-embed");
			btn.innerHTML = `${SPARKLES_SVG}<span>美化设置</span>`;
			btn.addEventListener("click", (e) => {
				e.preventDefault();
				e.stopPropagation();
				this.activateBeautify();
			});
			this.embed.id = "mcb-native-embed";
			this.embed.className = "mcb-native-embed";
			this.embed.dataset.mcbGen = "1";
			this.embed.setAttribute("role", "tabpanel");
			this.embed.setAttribute("aria-labelledby", btn.id);
			this.embed.hidden = true;
		}
		onSidebarClick = (event) => {
			const target = event.target instanceof Element ? event.target.closest(NAV_ITEM) : null;
			if (target && target !== this.navBtn) this.deactivateBeautify();
		};
		isDialogOpen() {
			return !!this.current && isOpenDialog(this.current.dialog);
		}
		isBeautifyActive() {
			return this.active && this.isDialogOpen();
		}
		sync() {
			const found = findNativeSettingsDialog();
			if (!found) {
				this.cleanup();
				return false;
			}
			const old = this.current;
			if (old && old.dialog !== found.dialog) this.cleanup();
			else if (old && (old.sidebarCol !== found.sidebarCol || old.navList !== found.navList || old.contentCol !== found.contentCol)) this.releaseColumns(old);
			this.current = found;
			found.sidebarCol.addEventListener("click", this.onSidebarClick, true);
			for (const item of found.nativeItems) if (!item.dataset.mcbNativeItem) item.dataset.mcbNativeItem = "1";
			let last = found.nativeItems.find((el) => /^(法律信息|legal(?: information)?)$/i.test(cleanLabel(el))) ?? found.nativeItems.at(-1);
			while (last.parentElement && last.parentElement !== found.navList) last = last.parentElement;
			if (last.nextElementSibling !== this.navBtn) last.after(this.navBtn);
			if (this.embed.parentElement !== found.contentCol) found.contentCol.appendChild(this.embed);
			if (this.active) this.setSelected(true);
			return true;
		}
		setSelected(selected) {
			this.active = selected;
			this.current?.navList.classList.toggle("mcb-native-beautify-selected", selected);
			this.current?.contentCol.classList.toggle("mcb-native-host-active", selected);
			this.navBtn.classList.toggle("is-active", selected);
			this.navBtn.setAttribute("aria-selected", String(selected));
			this.embed.hidden = !selected;
		}
		activateBeautify() {
			if (!this.isDialogOpen() && !this.sync()) return false;
			this.setSelected(true);
			this.callbacks.onSelectBeautify(this.embed);
			return true;
		}
		deactivateBeautify() {
			if (!this.active) return;
			this.setSelected(false);
			this.callbacks.onDeselectBeautify();
		}
		closeNativeDialog() {
			const dialog = this.current?.dialog;
			this.deactivateBeautify();
			if (!dialog?.isConnected) return;
			const close = findCloseButton(dialog);
			if (close) close.click();
			else if (dialog instanceof HTMLDialogElement) dialog.close();
			else dialog.dispatchEvent(new KeyboardEvent("keydown", {
				key: "Escape",
				code: "Escape",
				bubbles: true,
				cancelable: true
			}));
		}
		releaseColumns(host) {
			host.sidebarCol.removeEventListener("click", this.onSidebarClick, true);
			host.navList.classList.remove("mcb-native-beautify-selected");
			host.contentCol.classList.remove("mcb-native-host-active");
			for (const item of host.nativeItems) delete item.dataset.mcbNativeItem;
		}
		cleanup() {
			if (!this.current) return;
			this.deactivateBeautify();
			this.releaseColumns(this.current);
			this.navBtn.remove();
			this.embed.remove();
			this.current = null;
		}
	};
	var TRASH_ICON = "<svg viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.8\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><path d=\"M3 6h18\"/><path d=\"M8 6V4h8v2\"/><path d=\"m19 6-1 14H6L5 6\"/><path d=\"M10 11v5M14 11v5\"/></svg>";
	function formatTime(iso) {
		const date = new Date(iso);
		if (Number.isNaN(date.getTime())) return "";
		const now = new Date();
		return date.toDateString() === now.toDateString() ? date.toLocaleTimeString("zh-CN", {
			hour: "2-digit",
			minute: "2-digit"
		}) : date.toLocaleDateString("zh-CN", {
			month: "numeric",
			day: "numeric"
		});
	}
	function updateThumbVisual(thumb, patch, fallbackTone) {
		const preview = themePreview(patch, fallbackTone);
		thumb.dataset.tone = preview.tone;
		thumb.style.background = preview.background;
		thumb.style.setProperty("--t-accent", preview.accent);
		thumb.style.setProperty("--t-accent2", preview.accent2);
		thumb.style.setProperty("--t-ai", preview.bubbleAi);
		thumb.style.setProperty("--t-user", preview.bubbleUser);
		thumb.style.setProperty("--t-ink", preview.ink);
		thumb.style.setProperty("--t-muted", preview.muted);
		const type = thumb.querySelector(".mcb-theme-thumb-type");
		if (type) {
			type.style.fontFamily = themeFontFamily(patch);
			type.style.color = preview.ink;
		}
		const ai = thumb.querySelector(".mcb-theme-thumb-ai");
		if (ai) ai.classList.toggle("is-frameless", preview.aiFrameless);
		const user = thumb.querySelector(".mcb-theme-thumb-user");
		if (user) user.style.borderRadius = preview.userRadius >= 20 ? "999px" : `${Math.max(3, Math.round(preview.userRadius / 4.2))}px`;
	}
	function makeCard(theme, patch, fallbackTone, custom, onApply, onDelete) {
		const wrap = document.createElement("div");
		wrap.className = "mcb-theme-card-wrap";
		const card = document.createElement("button");
		card.type = "button";
		card.className = "mcb-theme-card";
		card.dataset.themeId = theme.id;
		card.dataset.custom = custom ? "1" : "0";
		card.setAttribute("aria-pressed", "false");
		const thumb = document.createElement("span");
		thumb.className = "mcb-theme-thumb";
		const type = document.createElement("span");
		type.className = "mcb-theme-thumb-type";
		type.textContent = "Aa";
		const ai = document.createElement("span");
		ai.className = "mcb-theme-thumb-ai";
		const user = document.createElement("span");
		user.className = "mcb-theme-thumb-user";
		const accent = document.createElement("span");
		accent.className = "mcb-theme-thumb-accent";
		thumb.append(type, ai, user, accent);
		updateThumbVisual(thumb, patch, fallbackTone);
		const meta = document.createElement("span");
		meta.className = "mcb-theme-meta";
		const name = document.createElement("span");
		name.className = "mcb-theme-name";
		name.textContent = theme.label;
		const desc = document.createElement("span");
		desc.className = "mcb-theme-desc";
		desc.textContent = custom ? "自定义搭配" : theme.description;
		meta.append(name, desc);
		card.append(thumb, meta);
		card.addEventListener("click", onApply);
		wrap.appendChild(card);
		if (custom && onDelete) {
			const del = document.createElement("button");
			del.type = "button";
			del.className = "mcb-theme-del";
			del.title = "删除自定义主题";
			del.setAttribute("aria-label", `删除自定义主题 ${theme.label}`);
			del.innerHTML = TRASH_ICON;
			del.addEventListener("click", (event) => {
				event.stopPropagation();
				onDelete();
			});
			wrap.appendChild(del);
		}
		return wrap;
	}
	function createThemeBundleControls(cfg, commit, getPageDark = () => document.documentElement.classList.contains("mcb-dark")) {
		const controls = document.createElement("div");
		controls.className = "mcb-theme-bundles";
		controls.innerHTML = `
    <div class="mcb-theme-mode-row">
      <div class="mcb-theme-mode-text">
        <span class="mcb-theme-mode-label">主题明暗</span>
        <span class="mcb-theme-mode-hint">内置主题均支持浅/深双模自动切换</span>
      </div>
      <div class="mcb-seg" id="mcb-theme-mode-seg" role="group" aria-label="主题明暗模式">
        <button type="button" data-theme-mode="auto">跟随系统</button>
        <button type="button" data-theme-mode="light">始终浅色</button>
        <button type="button" data-theme-mode="dark">始终深色</button>
      </div>
    </div>
    <div class="mcb-theme-grid" id="mcb-theme-grid"></div>
    <div class="mcb-theme-actions">
      <button type="button" class="mcb-btn" id="mcb-theme-save">保存当前搭配为自定义主题</button>
      <button type="button" class="mcb-btn" id="mcb-theme-restore">恢复切换前外观</button>
    </div>
    <div class="mcb-theme-save-form" id="mcb-theme-save-form" hidden>
      <input id="mcb-theme-name" type="text" maxlength="24" placeholder="给这套搭配起个名字" autocomplete="off" spellcheck="false">
      <button type="button" class="mcb-btn mcb-btn-primary" id="mcb-theme-save-ok">保存</button>
      <button type="button" class="mcb-btn" id="mcb-theme-save-cancel">取消</button>
    </div>
    <div class="mcb-theme-status" id="mcb-theme-status" role="status" aria-live="polite"></div>`;
		const modeSeg = controls.querySelector("#mcb-theme-mode-seg");
		const grid = controls.querySelector("#mcb-theme-grid");
		const saveBtn = controls.querySelector("#mcb-theme-save");
		const restoreBtn = controls.querySelector("#mcb-theme-restore");
		const form = controls.querySelector("#mcb-theme-save-form");
		const nameInput = controls.querySelector("#mcb-theme-name");
		const saveOk = controls.querySelector("#mcb-theme-save-ok");
		const saveCancel = controls.querySelector("#mcb-theme-save-cancel");
		const statusEl = controls.querySelector("#mcb-theme-status");
		let custom = loadCustomThemes();
		let backups = loadThemeBackups();
		let statusTimer;
		let deleteTimer;
		let pendingDelete = null;
		const effectiveTone = () => resolveEffectiveTone(cfg.themeMode || "auto", getPageDark());
		const status = (message, error = false) => {
			statusEl.textContent = message;
			statusEl.classList.toggle("is-err", error);
			clearTimeout(statusTimer);
			statusTimer = setTimeout(() => {
				statusEl.textContent = "";
				statusEl.classList.remove("is-err");
			}, 5e3);
		};
		const currentThemeLabel = () => activeThemeLabel(cfg, custom, effectiveTone());
		const applyBuiltIn = (theme) => {
			const tone = effectiveTone();
			const targetPatch = resolveThemePatch(theme, tone);
			if (cfg.activeThemeId === theme.id && matchesTheme(cfg, targetPatch)) {
				status(`「${theme.label}」已是当前搭配`);
				return;
			}
			pushThemeBackup(cfg, currentThemeLabel());
			applyBuiltInTheme(cfg, theme, tone, false);
			commit();
			backups = loadThemeBackups();
			sync();
			const modeLabel = tone === "dark" ? "深色" : "浅色";
			status(`已应用「${theme.label}」（${modeLabel}），切换前外观已备份`);
		};
		const applyCustom = (theme) => {
			if (!cfg.activeThemeId && matchesTheme(cfg, theme.patch)) {
				status(`「${theme.label}」已是当前搭配`);
				return;
			}
			pushThemeBackup(cfg, currentThemeLabel());
			cfg.activeThemeId = "";
			applyThemePatch(cfg, theme.patch);
			commit();
			backups = loadThemeBackups();
			sync();
			status(`已应用「${theme.label}」，切换前外观已备份`);
		};
		const resetDelete = () => {
			clearTimeout(deleteTimer);
			if (pendingDelete) {
				pendingDelete.button.dataset.confirm = "";
				pendingDelete.button.classList.remove("is-confirm");
				pendingDelete.button.title = "删除自定义主题";
			}
			pendingDelete = null;
		};
		const requestDelete = (theme, button) => {
			if (pendingDelete?.id === theme.id) {
				resetDelete();
				removeCustomTheme(theme.id);
				custom = loadCustomThemes();
				render();
				status(`已删除自定义主题「${theme.label}」`);
				return;
			}
			resetDelete();
			pendingDelete = {
				id: theme.id,
				button
			};
			button.dataset.confirm = "1";
			button.classList.add("is-confirm");
			button.title = "再次点击确认删除";
			deleteTimer = setTimeout(resetDelete, 2600);
		};
		function render() {
			resetDelete();
			const tone = effectiveTone();
			const cards = [];
			for (const theme of BUILT_IN_THEMES) cards.push(makeCard(theme, resolveThemePatch(theme, tone), tone, false, () => applyBuiltIn(theme)));
			for (const theme of custom) {
				let deleteButton = null;
				const wrap = makeCard(theme, theme.patch, theme.tone, true, () => applyCustom(theme), () => {
					if (deleteButton) requestDelete(theme, deleteButton);
				});
				deleteButton = wrap.querySelector(".mcb-theme-del");
				cards.push(wrap);
			}
			grid.replaceChildren(...cards);
			sync();
		}
		function sync() {
			const tone = effectiveTone();
			if (cfg.activeThemeId) {
				const bound = getBuiltInTheme(cfg.activeThemeId);
				if (!bound || !themePaletteMatches(cfg, bound.light) && !themePaletteMatches(cfg, bound.dark)) cfg.activeThemeId = "";
			}
			modeSeg.querySelectorAll("button[data-theme-mode]").forEach((btn) => {
				const on = btn.dataset.themeMode === (cfg.themeMode || "auto");
				btn.classList.toggle("mcb-seg-on", on);
				btn.setAttribute("aria-pressed", String(on));
			});
			const activeId = findActiveTheme(cfg, custom, tone);
			grid.querySelectorAll(".mcb-theme-card").forEach((card) => {
				const id = card.dataset.themeId || "";
				const active = id === activeId;
				card.classList.toggle("is-active", active);
				card.setAttribute("aria-pressed", String(active));
				if (card.dataset.custom === "0") {
					const builtIn = getBuiltInTheme(id);
					const thumb = card.querySelector(".mcb-theme-thumb");
					if (builtIn && thumb) updateThumbVisual(thumb, resolveThemePatch(builtIn, tone), tone);
				}
			});
			restoreBtn.disabled = backups.length === 0;
			restoreBtn.title = backups[0] ? `恢复 ${formatTime(backups[0].at)} 的「${backups[0].label}」` : "还没有主题切换记录";
		}
		modeSeg.querySelectorAll("button[data-theme-mode]").forEach((btn) => {
			btn.addEventListener("click", () => {
				const nextMode = btn.dataset.themeMode;
				if (!nextMode || nextMode === cfg.themeMode) return;
				cfg.themeMode = nextMode;
				const tone = effectiveTone();
				const bound = cfg.activeThemeId ? getBuiltInTheme(cfg.activeThemeId) : void 0;
				if (bound && bound.id !== "default") applyBuiltInTheme(cfg, bound, tone, true);
				commit();
				sync();
				const label = nextMode === "auto" ? `跟随系统/站点（当前${tone === "dark" ? "深色" : "浅色"}）` : nextMode === "dark" ? "始终深色" : "始终浅色";
				status(bound && bound.id !== "default" ? `已将「${bound.label}」设为${label}` : `主题明暗已设为${label}`);
			});
		});
		const showForm = () => {
			form.hidden = false;
			nameInput.value = "";
			nameInput.focus({ preventScroll: true });
		};
		const hideForm = () => {
			form.hidden = true;
			nameInput.value = "";
		};
		const saveCustom = () => {
			const label = nameInput.value.trim();
			if (!label) {
				status("请先输入主题名称", true);
				nameInput.focus({ preventScroll: true });
				return;
			}
			addCustomTheme(label, cfg);
			custom = loadCustomThemes();
			hideForm();
			render();
			status(`已保存自定义主题「${label}」`);
		};
		saveBtn.addEventListener("click", showForm);
		saveOk.addEventListener("click", saveCustom);
		saveCancel.addEventListener("click", hideForm);
		nameInput.addEventListener("keydown", (event) => {
			if (event.isComposing) return;
			if (event.key === "Enter") {
				event.preventDefault();
				saveCustom();
			} else if (event.key === "Escape") {
				event.preventDefault();
				event.stopPropagation();
				hideForm();
				saveBtn.focus({ preventScroll: true });
			}
		});
		restoreBtn.addEventListener("click", () => {
			const backup = popThemeBackup();
			if (!backup) {
				status("没有可恢复的切换记录", true);
				return;
			}
			applyThemePatch(cfg, backup.patch);
			cfg.activeThemeId = backup.activeThemeId || "";
			commit();
			backups = loadThemeBackups();
			sync();
			status(`已恢复「${backup.label}」`);
		});
		render();
		return {
			controls,
			sync
		};
	}
	var V2_TABS = [
		{
			id: "appearance",
			label: "外观主题",
			subtitle: "整套主题预设、背景画布与阅读遮罩氛围",
			icon: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="13.5" cy="6.5" r=".5" fill="currentColor"/><circle cx="17.5" cy="10.5" r=".5" fill="currentColor"/><circle cx="8.5" cy="7.5" r=".5" fill="currentColor"/><circle cx="6.5" cy="12.5" r=".5" fill="currentColor"/><path d="M12 2C6.5 2 2 6.5 2 12s4.5 10 10 10c.926 0 1.648-.746 1.648-1.688 0-.437-.18-.835-.437-1.125-.29-.289-.438-.652-.438-1.125a1.64 1.64 0 0 1 1.668-1.668h1.996c3.051 0 5.555-2.503 5.555-5.554C21.965 6.012 17.461 2 12 2z"/></svg>`
		},
		{
			id: "bubbles",
			label: "气泡材质",
			subtitle: "AI 回复与提问气泡的配色、渐变与液态毛玻璃质感",
			icon: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m12.83 2.18a2 2 0 0 0-1.66 0L2.6 6.08a1 1 0 0 0 0 1.83l8.58 3.91a2 2 0 0 0 1.66 0l8.58-3.9a1 1 0 0 0 0-1.83Z"/><path d="m22 17.65-9.17 4.16a2 2 0 0 1-1.66 0L2 17.65"/><path d="m22 12.65-9.17 4.16a2 2 0 0 1-1.66 0L2 12.65"/></svg>`
		},
		{
			id: "typography",
			label: "排版阅读",
			subtitle: "字体与间距、Phycat Markdown 风格、代码块与行号",
			icon: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="4 7 4 4 20 4 20 7"/><line x1="9" x2="15" y1="20" y2="20"/><line x1="12" x2="12" y1="4" y2="20"/></svg>`
		},
		{
			id: "layout",
			label: "布局导航",
			subtitle: "聊天列宽、提问目录的位置与展开方式",
			icon: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect width="18" height="18" x="3" y="3" rx="2"/><path d="M9 3v18"/><path d="M14 9h4"/><path d="M14 14h4"/></svg>`
		},
		{
			id: "general",
			label: "通用与数据",
			subtitle: "入口偏好、快捷键速查、配置备份与诊断",
			icon: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="21" x2="14" y1="4" y2="4"/><line x1="10" x2="3" y1="4" y2="4"/><line x1="21" x2="12" y1="12" y2="12"/><line x1="8" x2="3" y1="12" y2="12"/><line x1="21" x2="16" y1="20" y2="20"/><line x1="12" x2="3" y1="20" y2="20"/><line x1="14" x2="14" y1="2" y2="6"/><line x1="8" x2="8" y1="10" y2="14"/><line x1="16" x2="16" y1="18" y2="22"/></svg>`
		}
	];
	var DOCK_ICON_SVG = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect width="18" height="18" x="3" y="3" rx="2"/><path d="M15 3v18"/></svg>`;
	var CLOSE_ICON_SVG = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>`;
	function mapLegacyTab(raw) {
		switch (raw) {
			case "bg":
			case "appearance": return "appearance";
			case "msg":
			case "bubbles": return "bubbles";
			case "font":
			case "phycat":
			case "typography": return "typography";
			case "layout": return "layout";
			case "general": return "general";
			default: return "appearance";
		}
	}
	function makeGroup(title, nodes, extraCardClass = "") {
		const group = document.createElement("section");
		group.className = "mcb-v2-group";
		if (title) {
			const label = document.createElement("div");
			label.className = "mcb-v2-group-title";
			label.textContent = title;
			group.appendChild(label);
		}
		const card = document.createElement("div");
		card.className = `mcb-v2-card${extraCardClass ? ` ${extraCardClass}` : ""}`;
		for (const node of nodes) if (node) card.appendChild(node);
		group.appendChild(card);
		return group;
	}
	function mountSettingsV2(version$1 = version, cfg = loadConfig(), onAppearance, applyAppearance) {
		const root = document.getElementById("mcb-root");
		const settingsEl = document.getElementById("mcb-settings");
		if (!root || !settingsEl) return null;
		if (root.classList.contains("mcb-v2")) return null;
		root.classList.add("mcb-v2");
		let v2Style = document.getElementById("mcb-v2-style");
		if (!v2Style) {
			v2Style = document.createElement("style");
			v2Style.id = "mcb-v2-style";
			v2Style.textContent = settings_v2_default;
			(document.head || document.documentElement).appendChild(v2Style);
		}
		const q = (sel) => settingsEl.querySelector(sel);
		const oldPane = (name) => q(`.mcb-pane[data-pane="${name}"]`);
		const paneFont = oldPane("font");
		const paneBg = oldPane("bg");
		const paneMsg = oldPane("msg");
		const panePhycat = oldPane("phycat");
		const widthCol = q("#mcb-width-range")?.closest(".mcb-col");
		const timelineRow = q("#mcb-timeline-toggle")?.closest(".mcb-row");
		const bubblesRow = q("#mcb-bubbles-toggle")?.closest(".mcb-row");
		const polishRow = q("#mcb-polish-toggle")?.closest(".mcb-row");
		const diagBtn = q("#mcb-diag");
		const resetBtn = q("#mcb-reset");
		const bgPreview = paneBg?.querySelector(".mcb-bg-preview");
		const bgModeCol = q("#mcb-bg-mode-seg")?.closest(".mcb-col");
		const bgPresetWrap = q("#mcb-bg-preset-wrap");
		const bgColorWrap = q("#mcb-bg-color-wrap");
		const bgImageWrap = q("#mcb-bg-image-wrap");
		const bgControls = q("#mcb-bg-controls");
		const bgResetRow = q("#mcb-bg-reset")?.closest(".mcb-row");
		const gotoMsgBtn = q("#mcb-goto-msg");
		const msgPreview = paneMsg?.querySelector(".mcb-msg-preview");
		const msgPresetCol = q("#mcb-msg-presets")?.closest(".mcb-col");
		const msgSecs = paneMsg ? [...paneMsg.querySelectorAll(".mcb-msg-sec")] : [];
		const msgResetRow = q("#mcb-msg-reset")?.closest(".mcb-row");
		const fontPreview = paneFont?.querySelector(".mcb-preview");
		const fontPresetCol = q("#mcb-font-preset")?.closest(".mcb-col");
		const customFontWrap = q("#mcb-custom-font-wrap");
		const monoPresetCol = q("#mcb-mono-preset")?.closest(".mcb-col");
		const customMonoWrap = q("#mcb-custom-mono-wrap");
		const fontScopeRow = q("#mcb-scope-seg")?.closest(".mcb-row");
		const fsCol = q("#mcb-fontsize-range")?.closest(".mcb-col");
		const lhCol = q("#mcb-lh-range")?.closest(".mcb-col");
		const lsCol = q("#mcb-ls-range")?.closest(".mcb-col");
		const webFontRow = q("#mcb-webfont-toggle")?.closest(".mcb-row");
		const fontUrlDetails = paneFont?.querySelector("details");
		const fontResetRow = q("#mcb-font-reset")?.closest(".mcb-row");
		const phyPreview = panePhycat?.querySelector(".mcb-phy-preview");
		const phyToggleRow = q("#mcb-phy-toggle")?.closest(".mcb-row");
		const phyControls = q("#mcb-phy-controls");
		const phyResetRow = q("#mcb-phy-reset")?.closest(".mcb-row");
		const backdrop = document.createElement("div");
		backdrop.id = "mcb-backdrop";
		backdrop.hidden = true;
		root.insertBefore(backdrop, settingsEl);
		settingsEl.innerHTML = `
    <div class="mcb-v2-header">
      <div class="mcb-v2-header-left">
        <h3>美化设置</h3>
        <span class="mcb-v2-ver">v${version$1}</span>
      </div>
      <div class="mcb-v2-header-actions">
        <button class="mcb-v2-peek-btn" id="mcb-v2-peek-btn" type="button" title="弹到右侧贴边实时预览，边看聊天区边调参">
          ${DOCK_ICON_SVG}<span>贴边预览</span>
        </button>
        <button class="mcb-v2-close-btn" id="mcb-v2-close" type="button" aria-label="关闭设置">
          ${CLOSE_ICON_SVG}
        </button>
      </div>
    </div>
    <div class="mcb-v2-top-tabs-wrap">
      <div class="mcb-v2-top-tabs" role="tablist" aria-label="美化设置分栏">
        ${V2_TABS.map((t, i) => `
          <button class="mcb-v2-tab-btn${i === 0 ? " is-active" : ""}" type="button" role="tab" data-v2-tab="${t.id}" aria-selected="${i === 0 ? "true" : "false"}" title="${t.label}">
            ${t.icon}<span>${t.label}</span>
          </button>`).join("")}
      </div>
      <div class="mcb-v2-tab-sub" id="mcb-v2-subtitle">${V2_TABS[0].subtitle}</div>
    </div>
    <div class="mcb-v2-content" id="mcb-v2-content">
      <div class="mcb-v2-panel" data-v2-panel="appearance"></div>
      <div class="mcb-v2-panel" data-v2-panel="bubbles" hidden></div>
      <div class="mcb-v2-panel" data-v2-panel="typography" hidden></div>
      <div class="mcb-v2-panel" data-v2-panel="layout" hidden></div>
      <div class="mcb-v2-panel" data-v2-panel="general" hidden></div>
    </div>
  `;
		const panelOf = (id) => settingsEl.querySelector(`[data-v2-panel="${id}"]`);
		const pAppearance = panelOf("appearance");
		const commitTheme = () => {
			saveConfig(cfg);
			if (applyAppearance) applyAppearance();
			else onAppearance?.();
			syncBubbleThemeBanner();
		};
		const themes = createThemeBundleControls(cfg, commitTheme, () => document.documentElement.classList.contains("mcb-dark"));
		pAppearance.appendChild(makeGroup("主题预设包", [themes.controls]));
		const themeNote = document.createElement("div");
		themeNote.className = "mcb-v2-subnote";
		themeNote.textContent = "每套主题均内置浅/深双模并可跟随系统自动切换；切换前自动备份，自定义主题仅保存在本机。";
		pAppearance.appendChild(themeNote);
		if (bgPreview) pAppearance.appendChild(makeGroup(null, [bgPreview], "mcb-v2-card-preview"));
		pAppearance.appendChild(makeGroup("背景画布", [
			bgModeCol,
			bgPresetWrap,
			bgColorWrap,
			bgImageWrap
		]));
		if (bgControls) pAppearance.appendChild(makeGroup("遮罩与氛围", [bgControls]));
		if (bgResetRow) pAppearance.appendChild(makeGroup(null, [bgResetRow]));
		const bgNote = document.createElement("div");
		bgNote.className = "mcb-v2-subnote";
		bgNote.textContent = "本地壁纸存于浏览器 IndexedDB；点右上角「贴边预览」可收起原版弹窗并在右侧边看聊天区边精调。";
		pAppearance.appendChild(bgNote);
		const pBubbles = panelOf("bubbles");
		if (msgPreview) pBubbles.appendChild(makeGroup(null, [msgPreview], "mcb-v2-card-preview"));
		const bubbleThemeBanner = document.createElement("div");
		bubbleThemeBanner.className = "mcb-v2-theme-banner";
		bubbleThemeBanner.id = "mcb-v2-bubble-theme-banner";
		bubbleThemeBanner.hidden = true;
		bubbleThemeBanner.innerHTML = `
    <span class="mcb-v2-theme-banner-text" id="mcb-v2-bubble-theme-text"></span>
    <button type="button" class="mcb-v2-theme-banner-btn" id="mcb-v2-bubble-theme-reset" hidden>还原主题默认质感</button>`;
		const bubbleThemeText = bubbleThemeBanner.querySelector("#mcb-v2-bubble-theme-text");
		const bubbleThemeReset = bubbleThemeBanner.querySelector("#mcb-v2-bubble-theme-reset");
		function syncBubbleThemeBanner() {
			const bound = cfg.activeThemeId ? getBuiltInTheme(cfg.activeThemeId) : void 0;
			if (!bound || bound.id === "default" || !themePaletteMatches(cfg, bound.light) && !themePaletteMatches(cfg, bound.dark)) {
				bubbleThemeBanner.hidden = true;
				return;
			}
			const basePatch = resolveThemePatch(bound, resolveEffectiveTone(cfg.themeMode || "auto", document.documentElement.classList.contains("mcb-dark")));
			const materialChanged = cfg.msgPreset !== basePatch.msgPreset || cfg.msgAiMode !== basePatch.msgAiMode || cfg.msgBlur !== basePatch.msgBlur || cfg.msgBorder !== basePatch.msgBorder || cfg.msgShadow !== basePatch.msgShadow;
			bubbleThemeBanner.hidden = false;
			bubbleThemeText.textContent = materialChanged ? `当前配色：${bound.label}（已叠加自定义气泡质感）` : `当前配色：${bound.label}（切换下方质感不清除主题配色）`;
			bubbleThemeReset.hidden = !materialChanged;
		}
		bubbleThemeReset.addEventListener("click", () => {
			const bound = cfg.activeThemeId ? getBuiltInTheme(cfg.activeThemeId) : void 0;
			if (!bound) return;
			applyBuiltInTheme(cfg, bound, resolveEffectiveTone(cfg.themeMode || "auto", document.documentElement.classList.contains("mcb-dark")), false);
			commitTheme();
			themes.sync();
		});
		pBubbles.appendChild(bubbleThemeBanner);
		pBubbles.appendChild(makeGroup("对话布局与质感", [bubblesRow, msgPresetCol]));
		if (msgSecs[0]) pBubbles.appendChild(makeGroup("AI 回复消息框", [msgSecs[0]]));
		if (msgSecs[1]) pBubbles.appendChild(makeGroup("我的提问气泡", [msgSecs[1]]));
		if (msgSecs[2]) pBubbles.appendChild(makeGroup("毛玻璃材质与立体感", [msgSecs[2]]));
		if (msgResetRow) pBubbles.appendChild(makeGroup(null, [msgResetRow]));
		const pTypography = panelOf("typography");
		if (fontPreview) pTypography.appendChild(makeGroup(null, [fontPreview], "mcb-v2-card-preview"));
		const fontGroup = makeGroup("字体与阅读间距", [
			fontPresetCol,
			customFontWrap,
			monoPresetCol,
			customMonoWrap,
			fontScopeRow,
			fsCol,
			lhCol,
			lsCol,
			webFontRow,
			fontUrlDetails,
			fontResetRow
		]);
		fontGroup.dataset.v2Anchor = "font";
		pTypography.appendChild(fontGroup);
		const phyGroup = makeGroup("Phycat Markdown 风格", [
			phyPreview,
			phyToggleRow,
			phyControls,
			phyResetRow
		]);
		phyGroup.dataset.v2Anchor = "phycat";
		pTypography.appendChild(phyGroup);
		const codeBlock = createCodeBlockControls(cfg, () => {
			saveConfig(cfg);
			onAppearance?.();
		});
		pTypography.appendChild(makeGroup("代码块", [codeBlock.controls]));
		if (polishRow) pTypography.appendChild(makeGroup("基础视觉增强", [polishRow]));
		const pLayout = panelOf("layout");
		pLayout.appendChild(makeGroup("聊天列宽与视野", [widthCol]));
		const timeline = createTimelineControls(cfg, () => {
			saveConfig(cfg);
			onAppearance?.();
		});
		timelineRow?.querySelector("input")?.addEventListener("change", timeline.sync);
		pLayout.appendChild(makeGroup("Timeline 提问目录", [timelineRow, timeline.controls]));
		const layoutNote = document.createElement("div");
		layoutNote.className = "mcb-v2-subnote";
		layoutNote.textContent = "Alt+W 切换列宽，Alt+T 开关目录。至少两条提问时显示，窄屏下点击目录图标展开。";
		pLayout.appendChild(layoutNote);
		const pGeneral = panelOf("general");
		const entryWrap = document.createElement("div");
		entryWrap.innerHTML = `
    <div class="mcb-row">
      <span>额外快捷入口</span>
      <div class="mcb-seg" id="mcb-v2-entry-seg">
        <button type="button" data-entry="native">仅原生设置</button>
        <button type="button" data-entry="topbar">右上胶囊</button>
        <button type="button" data-entry="floating">左下悬浮</button>
      </div>
    </div>
    <div class="mcb-row">
      <label for="mcb-v2-default-peek">快捷键呼出时默认「贴边预览」</label>
      <input id="mcb-v2-default-peek" type="checkbox">
    </div>
  `;
		pGeneral.appendChild(makeGroup("入口与打开方式", [...entryWrap.children]));
		const kbdCardBody = document.createElement("div");
		kbdCardBody.className = "mcb-v2-kbd-grid";
		kbdCardBody.innerHTML = `
    <div class="mcb-v2-kbd-item"><span>打开 / 关闭设置</span><span><kbd>Alt</kbd>+<kbd>,</kbd></span></div>
    <div class="mcb-v2-kbd-item"><span>循环切换聊天宽度</span><span><kbd>Alt</kbd>+<kbd>W</kbd></span></div>
    <div class="mcb-v2-kbd-item"><span>开关提问目录</span><span><kbd>Alt</kbd>+<kbd>T</kbd></span></div>
    <div class="mcb-v2-kbd-item"><span>直达外观主题</span><span><kbd>Alt</kbd>+<kbd>B</kbd></span></div>
    <div class="mcb-v2-kbd-item"><span>直达气泡材质</span><span><kbd>Alt</kbd>+<kbd>M</kbd></span></div>
    <div class="mcb-v2-kbd-item"><span>直达排版与 Phycat</span><span><kbd>Alt</kbd>+<kbd>F</kbd> / <kbd>P</kbd></span></div>
  `;
		pGeneral.appendChild(makeGroup("快捷键速查", [kbdCardBody]));
		const ioNode = document.createElement("div");
		ioNode.innerHTML = `
    <div class="mcb-v2-io-actions">
      <button class="mcb-btn" id="mcb-v2-export-btn" type="button">复制配置 JSON</button>
      <button class="mcb-btn" id="mcb-v2-import-toggle" type="button">导入配置 JSON</button>
    </div>
    <div class="mcb-v2-io-box" id="mcb-v2-import-box" hidden>
      <textarea id="mcb-v2-import-text" placeholder="粘贴之前导出的 Muse 美化配置 JSON…"></textarea>
      <button class="mcb-btn" id="mcb-v2-import-apply" type="button">应用导入并刷新</button>
    </div>
    <div class="mcb-v2-io-msg" id="mcb-v2-io-msg"></div>
  `;
		pGeneral.appendChild(makeGroup("配置备份与分享", [...ioNode.children]));
		const maintRow = document.createElement("div");
		maintRow.className = "mcb-v2-btn-row";
		if (diagBtn) maintRow.appendChild(diagBtn);
		if (resetBtn) maintRow.appendChild(resetBtn);
		pGeneral.appendChild(makeGroup("维护与诊断", [maintRow]));
		let activeTab = "appearance";
		let embedded = false;
		const contentEl = settingsEl.querySelector("#mcb-v2-content");
		const subtitleEl = settingsEl.querySelector("#mcb-v2-subtitle");
		const peekBtn = settingsEl.querySelector("#mcb-v2-peek-btn");
		const closeBtn = settingsEl.querySelector("#mcb-v2-close");
		const entrySegBtns = [...settingsEl.querySelectorAll("#mcb-v2-entry-seg button")];
		const defaultPeekInput = settingsEl.querySelector("#mcb-v2-default-peek");
		const ioMsgEl = settingsEl.querySelector("#mcb-v2-io-msg");
		const importBoxEl = settingsEl.querySelector("#mcb-v2-import-box");
		const importTextEl = settingsEl.querySelector("#mcb-v2-import-text");
		const syncGeneralControls = () => {
			timeline.sync();
			themes.sync();
			const mode = normalizeEntryMode(cfg.entryMode);
			entrySegBtns.forEach((b) => {
				const selected = b.dataset.entry === mode;
				b.classList.toggle("mcb-seg-on", selected);
				b.setAttribute("aria-pressed", String(selected));
			});
			defaultPeekInput.checked = !!cfg.settingsPeek;
		};
		const updatePeekButtonLabel = () => {
			const span = peekBtn.querySelector("span");
			if (!span) return;
			if (embedded) {
				span.textContent = "贴边预览";
				peekBtn.setAttribute("aria-pressed", "false");
			} else {
				const isPeek = root.classList.contains("mcb-v2-peek");
				span.textContent = isPeek ? "居中窗口" : "贴边预览";
				peekBtn.setAttribute("aria-pressed", String(isPeek));
			}
		};
		const setPeek = (peek) => {
			root.classList.toggle("mcb-v2-peek", peek);
			updatePeekButtonLabel();
		};
		const dockToRoot = () => {
			embedded = false;
			settingsEl.classList.remove("mcb-v2-embedded");
			if (settingsEl.parentElement !== root) root.appendChild(settingsEl);
			updatePeekButtonLabel();
		};
		const dockIntoNative = (embedContainer) => {
			embedded = true;
			backdrop.hidden = true;
			root.classList.remove("mcb-v2-scrubbing");
			settingsEl.classList.add("mcb-v2-embedded");
			if (settingsEl.parentElement !== embedContainer) embedContainer.appendChild(settingsEl);
			settingsEl.hidden = false;
			syncGeneralControls();
			updatePeekButtonLabel();
		};
		const switchTab = (rawTab, anchorSection) => {
			const target = mapLegacyTab(rawTab);
			activeTab = target;
			const meta = V2_TABS.find((t) => t.id === target) || V2_TABS[0];
			subtitleEl.textContent = meta.subtitle;
			settingsEl.querySelectorAll(".mcb-v2-tab-btn").forEach((btn) => {
				const on = btn.dataset.v2Tab === target;
				btn.classList.toggle("is-active", on);
				btn.setAttribute("aria-selected", String(on));
			});
			settingsEl.querySelectorAll(".mcb-v2-panel").forEach((p) => {
				p.hidden = p.dataset.v2Panel !== target;
			});
			contentEl.scrollTop = 0;
			if (anchorSection) {
				const anchorEl = panelOf(target).querySelector(`[data-v2-anchor="${anchorSection}"]`);
				if (anchorEl) requestAnimationFrame(() => anchorEl.scrollIntoView({
					behavior: "smooth",
					block: "start"
				}));
			}
			syncGeneralControls();
		};
		const triggerCtrl = new EntryTriggerController({
			root,
			getMode: () => cfg.entryMode,
			onToggle: () => {
				if (!embedded && !settingsEl.hidden) close();
				else open();
			}
		});
		const nativeHost = new NativeSettingsHost({
			onSelectBeautify: (embedContainer) => {
				dockIntoNative(embedContainer);
				triggerCtrl.setOpenState(true);
			},
			onDeselectBeautify: () => {
				if (embedded) {
					dockToRoot();
					settingsEl.hidden = true;
					backdrop.hidden = true;
					triggerCtrl.setOpenState(false);
				}
			}
		});
		const openStandalone = (tab, anchorSection, forcePeek) => {
			dockToRoot();
			setPeek(forcePeek !== void 0 ? forcePeek : !!cfg.settingsPeek);
			settingsEl.hidden = false;
			backdrop.hidden = false;
			if (tab) switchTab(tab, anchorSection);
			else syncGeneralControls();
			triggerCtrl.setOpenState(true);
		};
		const open = (tab, anchorSection) => {
			if (nativeHost.sync() && nativeHost.isDialogOpen()) {
				nativeHost.activateBeautify();
				if (tab) switchTab(tab, anchorSection);
				return;
			}
			openStandalone(tab, anchorSection);
		};
		const close = () => {
			if (embedded) {
				nativeHost.closeNativeDialog();
				return;
			}
			settingsEl.hidden = true;
			backdrop.hidden = true;
			root.classList.remove("mcb-v2-scrubbing");
			triggerCtrl.setOpenState(false);
		};
		const toggle = (tab) => {
			if (embedded && nativeHost.isBeautifyActive()) {
				if (!tab || mapLegacyTab(tab) === activeTab) close();
				else switchTab(tab);
				return;
			}
			if (!settingsEl.hidden && (!tab || mapLegacyTab(tab) === activeTab)) close();
			else open(tab);
		};
		new MutationObserver(() => {
			if (embedded) return;
			const isOpen = !settingsEl.hidden;
			backdrop.hidden = !isOpen;
			triggerCtrl.setOpenState(isOpen);
			if (isOpen) syncGeneralControls();
		}).observe(settingsEl, {
			attributes: true,
			attributeFilter: ["hidden"]
		});
		settingsEl.querySelectorAll(".mcb-v2-tab-btn").forEach((btn) => {
			btn.addEventListener("click", () => switchTab(btn.dataset.v2Tab || "appearance"));
		});
		let themeSyncRaf = 0;
		const syncThemeUi = () => {
			themes.sync();
			syncBubbleThemeBanner();
		};
		const scheduleThemeSync = () => {
			if (themeSyncRaf) return;
			themeSyncRaf = requestAnimationFrame(() => {
				themeSyncRaf = 0;
				syncThemeUi();
			});
		};
		settingsEl.addEventListener("click", scheduleThemeSync);
		settingsEl.addEventListener("input", scheduleThemeSync);
		settingsEl.addEventListener("change", scheduleThemeSync);
		if (gotoMsgBtn) gotoMsgBtn.addEventListener("click", (e) => {
			e.stopImmediatePropagation();
			switchTab("bubbles");
		}, true);
		peekBtn.addEventListener("click", () => {
			if (embedded) {
				const scrollTop = contentEl.scrollTop;
				nativeHost.closeNativeDialog();
				openStandalone(void 0, void 0, true);
				contentEl.scrollTop = scrollTop;
				peekBtn.focus({ preventScroll: true });
				return;
			}
			setPeek(!root.classList.contains("mcb-v2-peek"));
		});
		closeBtn.addEventListener("click", close);
		backdrop.addEventListener("click", close);
		settingsEl.addEventListener("pointerdown", (e) => {
			if (!embedded && e.target instanceof HTMLInputElement && e.target.type === "range") root.classList.add("mcb-v2-scrubbing");
		});
		const endScrub = () => root.classList.remove("mcb-v2-scrubbing");
		window.addEventListener("pointerup", endScrub, { passive: true });
		window.addEventListener("pointercancel", endScrub, { passive: true });
		entrySegBtns.forEach((btn) => {
			btn.addEventListener("click", () => {
				cfg.entryMode = normalizeEntryMode(btn.dataset.entry);
				saveConfig(cfg);
				syncGeneralControls();
				triggerCtrl.update();
			});
		});
		defaultPeekInput.addEventListener("change", () => {
			cfg.settingsPeek = defaultPeekInput.checked;
			saveConfig(cfg);
			if (!embedded) setPeek(cfg.settingsPeek);
		});
		const showIoMsg = (msg, state = "") => {
			ioMsgEl.textContent = msg;
			ioMsgEl.classList.toggle("is-ok", state === "ok");
			ioMsgEl.classList.toggle("is-err", state === "err");
		};
		settingsEl.querySelector("#mcb-v2-export-btn")?.addEventListener("click", async () => {
			const json = exportConfigToJson(cfg);
			try {
				await navigator.clipboard.writeText(json);
				showIoMsg("配置 JSON 已复制到剪贴板 ✓", "ok");
			} catch {
				importBoxEl.hidden = false;
				importTextEl.value = json;
				importTextEl.select();
				showIoMsg("无法写入剪贴板，已展开 JSON 供手动复制", "");
			}
		});
		settingsEl.querySelector("#mcb-v2-import-toggle")?.addEventListener("click", () => {
			importBoxEl.hidden = !importBoxEl.hidden;
			if (!importBoxEl.hidden) importTextEl.focus();
		});
		settingsEl.querySelector("#mcb-v2-import-apply")?.addEventListener("click", () => {
			const res = parseImportedConfig(importTextEl.value);
			if (!res.ok) {
				showIoMsg(res.error, "err");
				return;
			}
			Object.assign(cfg, res.patch);
			saveConfig(cfg);
			showIoMsg("配置已导入，正在刷新页面生效…", "ok");
			setTimeout(() => location.reload(), 420);
		});
		document.addEventListener("keydown", (e) => {
			if (e.key === "Escape" && !embedded && !settingsEl.hidden) {
				e.preventDefault();
				e.stopImmediatePropagation();
				close();
				return;
			}
			if (!e.altKey || e.metaKey || e.ctrlKey) return;
			if (e.code === "Comma" || e.key === ",") {
				if (e.shiftKey || e.isComposing) return;
				e.preventDefault();
				e.stopImmediatePropagation();
				if (!e.repeat) toggle();
			} else if (e.code === "KeyB") {
				e.preventDefault();
				e.stopImmediatePropagation();
				toggle("appearance");
			} else if (e.code === "KeyM") {
				e.preventDefault();
				e.stopImmediatePropagation();
				toggle("bubbles");
			} else if (e.code === "KeyF") {
				e.preventDefault();
				e.stopImmediatePropagation();
				if (!settingsEl.hidden && activeTab === "typography") close();
				else open("typography", "font");
			} else if (e.code === "KeyP") {
				e.preventDefault();
				e.stopImmediatePropagation();
				if (!settingsEl.hidden && activeTab === "typography") close();
				else open("typography", "phycat");
			}
		}, true);
		let syncRaf = 0;
		const scheduleNativeSync = () => {
			if (syncRaf) return;
			syncRaf = requestAnimationFrame(() => {
				syncRaf = 0;
				nativeHost.sync();
				triggerCtrl.update();
			});
		};
		new MutationObserver((mutations) => {
			if (mutations.some((m) => {
				const target = m.target instanceof Element ? m.target : m.target.parentElement;
				if (!target || target.closest("#mcb-root, #mcb-native-embed, [data-mcb-gen], [role=\"log\"], [data-message-item]")) return false;
				if (m.type === "attributes") return target.matches("[role=\"dialog\"], [aria-modal=\"true\"], dialog") || !!target.querySelector("[role=\"dialog\"], [aria-modal=\"true\"], dialog");
				return [...m.addedNodes, ...m.removedNodes].some((node) => node instanceof Element && !node.matches("#mcb-root, #mcb-bg-layer, [data-message-item], [data-mcb-gen]")) || [...m.removedNodes].some((node) => !node.isConnected && node instanceof Element && node.matches("#mcb-native-nav-btn, #mcb-native-embed"));
			})) scheduleNativeSync();
		}).observe(document.documentElement, {
			childList: true,
			subtree: true,
			attributes: true,
			attributeFilter: [
				"hidden",
				"aria-hidden",
				"data-state",
				"open"
			]
		});
		nativeHost.sync();
		triggerCtrl.update();
		window.addEventListener("resize", scheduleNativeSync, { passive: true });
		syncGeneralControls();
		syncThemeUi();
		return {
			open,
			close,
			toggle,
			switchTab: (t) => switchTab(t),
			setPeek,
			sync: () => {
				syncThemeUi();
				if (!settingsEl.hidden) syncGeneralControls();
			},
			refreshHost: () => {
				nativeHost.sync();
				triggerCtrl.update();
				codeBlock.sync();
				syncThemeUi();
				if (!settingsEl.hidden) syncGeneralControls();
			},
			getActiveTab: () => activeTab,
			getTriggerTarget: () => triggerCtrl.getActiveTarget(),
			isEmbeddedInNative: () => embedded && nativeHost.isBeautifyActive()
		};
	}
	var registry = new FeatureRegistry();
	for (const plugin of FEATURE_PLUGINS) registry.register(plugin);
	if (window.top === window.self) {
		const config = loadConfig();
		const ctx = {
			getConfig: () => ({ ...config }),
			isDark: () => document.documentElement.classList.contains("mcb-dark")
		};
		registry.runInit(ctx);
		let settingsV2 = null;
		let legacyRuntime;
		let cycleWidthFn = null;
		let toggleTimelineFn = null;
		const ensureV2Mounted = () => {
			if (!settingsV2) {
				settingsV2 = mountSettingsV2(version, config, () => registry.runAppearance(ctx), () => {
					legacyRuntime?.applyAppearance();
					legacyRuntime?.syncSettingsUI();
				});
				if (settingsV2) console.info(`[Muse 美化] v${version} 设置面板 v2 已挂载 (入口: ${settingsV2.getTriggerTarget()})`);
			}
			return settingsV2;
		};
		let syncingTone = false;
		const handleToneChange = (dark) => {
			if (syncingTone) return;
			syncingTone = true;
			try {
				if (syncActiveThemeForTone(config, dark)) {
					saveConfig(config);
					legacyRuntime?.applyAppearance();
					legacyRuntime?.syncSettingsUI();
					registry.runAppearance(ctx);
				}
				settingsV2?.sync();
			} finally {
				syncingTone = false;
			}
		};
		legacyRuntime = bootLegacyRuntime({
			config,
			registerMenuCommand: (name, fn) => {
				if (name.includes("宽度")) cycleWidthFn = fn;
				else if (name.includes("Timeline")) toggleTimelineFn = fn;
			},
			onRefresh: (getChat) => {
				ctx.getChat = getChat;
				ensureV2Mounted()?.refreshHost();
				registry.runRefresh(ctx);
			},
			onAppearance: () => {
				ensureV2Mounted();
				registry.runAppearance(ctx);
			},
			onThemeToneChange: handleToneChange
		});
		handleToneChange(ctx.isDark());
		if (document.body) ensureV2Mounted();
		else document.addEventListener("DOMContentLoaded", () => ensureV2Mounted(), { once: true });
		if (typeof _GM_registerMenuCommand === "function") {
			_GM_registerMenuCommand("打开美化设置 (Alt+,)", () => ensureV2Mounted()?.toggle());
			_GM_registerMenuCommand("外观主题与背景 (Alt+B)", () => ensureV2Mounted()?.open("appearance"));
			_GM_registerMenuCommand("气泡材质与毛玻璃 (Alt+M)", () => ensureV2Mounted()?.open("bubbles"));
			_GM_registerMenuCommand("字体与阅读间距 (Alt+F)", () => ensureV2Mounted()?.open("typography", "font"));
			_GM_registerMenuCommand("排版阅读与 Phycat (Alt+P)", () => ensureV2Mounted()?.open("typography", "phycat"));
			_GM_registerMenuCommand("切换聊天宽度 (Alt+W)", () => cycleWidthFn?.());
			_GM_registerMenuCommand("开关 Timeline 目录 (Alt+T)", () => toggleTimelineFn?.());
		}
	}
})();
