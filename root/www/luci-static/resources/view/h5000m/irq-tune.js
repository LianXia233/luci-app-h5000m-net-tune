'use strict';
'require view';
'require fs';
'require ui';

// Pure-JS visual LuCI view for luci-app-h5000m-net-tune.
// Backend: Rust/Tokio binary /usr/sbin/h5000m-net-tune via fs.exec (rpcd file.exec).
// All configuration is produced through presets, device cards and CPU chip selectors;
// no manual regex, cpulist or path input is required from the user.

var BACKEND_BIN = '/usr/sbin/h5000m-net-tune';
var CSS_URL = '/luci-static/resources/h5000m-net-tune/net-tune.css?v=1.0.0-r4';
var SVG_NS = 'http://www.w3.org/2000/svg';

var CPU_PALETTE = [
	{ hex: '#2563eb', rgb: '37,99,235' },
	{ hex: '#0f766e', rgb: '15,118,110' },
	{ hex: '#6d28d9', rgb: '109,40,217' },
	{ hex: '#b45309', rgb: '180,83,9' },
	{ hex: '#be185d', rgb: '190,24,93' },
	{ hex: '#0e7490', rgb: '14,116,144' }
];

var ICONS = {
	cpu: [['rect', { x: 5, y: 5, width: 14, height: 14, rx: 2 }], ['rect', { x: 9, y: 9, width: 6, height: 6, rx: 1 }], ['path', { d: 'M9 2v3M15 2v3M9 19v3M15 19v3M2 9h3M2 15h3M19 9h3M19 15h3' }]],
	usb: [['path', { d: 'M12 19V4M12 4l-3 3M12 4l3 3' }], ['circle', { cx: 7, cy: 12, r: 2 }], ['path', { d: 'M7 14v2l5 3' }], ['rect', { x: 15, y: 11, width: 4, height: 4, rx: 0.6 }], ['path', { d: 'M17 15v1.5l-5 2.5' }]],
	wifi: [['path', { d: 'M3 9.5a14 14 0 0 1 18 0M6.5 13a8.5 8.5 0 0 1 11 0M9.8 16.4a3.5 3.5 0 0 1 4.4 0' }], ['circle', { cx: 12, cy: 19.5, r: 0.8, fill: 'currentColor' }]],
	eth: [['rect', { x: 3, y: 4, width: 18, height: 16, rx: 2 }], ['path', { d: 'M7 20v-4h10v4M8 11h8M7 8v3M10.3 8v3M13.6 8v3M17 8v3' }]],
	storage: [['rect', { x: 4, y: 3, width: 16, height: 18, rx: 2 }], ['path', { d: 'M4 15h16' }], ['circle', { cx: 8, cy: 7.5, r: 0.8, fill: 'currentColor' }], ['path', { d: 'M8 18h8' }]],
	shield: [['path', { d: 'M12 3l8 3v6c0 4.8-3.3 7.8-8 9-4.7-1.2-8-4.2-8-9V6z' }], ['path', { d: 'M9 12l2 2 4-4' }]],
	pulse: [['path', { d: 'M3 12h4l3-8 4 16 3-8h4' }]],
	refresh: [['path', { d: 'M20 11a8 8 0 0 0-14.9-3M4 5v4h4M4 13a8 8 0 0 0 14.9 3M20 19v-4h-4' }]],
	check: [['path', { d: 'M5 12.5l4.5 4.5L19 7.5' }]],
	alert: [['path', { d: 'M12 3l10 18H2z' }], ['path', { d: 'M12 9v5M12 17.5v.5' }]],
	info: [['circle', { cx: 12, cy: 12, r: 9 }], ['path', { d: 'M12 11v5M12 8v.2' }]],
	close: [['path', { d: 'M6 6l12 12M18 6L6 18' }]],
	layers: [['path', { d: 'M12 3l9 5-9 5-9-5z' }], ['path', { d: 'M3 12.5l9 5 9-5M3 17l9 5 9-5' }]],
	grid: [['rect', { x: 3, y: 3, width: 7, height: 7, rx: 1.2 }], ['rect', { x: 14, y: 3, width: 7, height: 7, rx: 1.2 }], ['rect', { x: 3, y: 14, width: 7, height: 7, rx: 1.2 }], ['rect', { x: 14, y: 14, width: 7, height: 7, rx: 1.2 }]],
	heat: [['rect', { x: 3, y: 3, width: 18, height: 18, rx: 2 }], ['path', { d: 'M3 9h18M3 15h18M9 3v18M15 3v18' }]],
	list: [['path', { d: 'M8 6h13M8 12h13M8 18h13' }], ['circle', { cx: 3.5, cy: 6, r: 0.8, fill: 'currentColor' }], ['circle', { cx: 3.5, cy: 12, r: 0.8, fill: 'currentColor' }], ['circle', { cx: 3.5, cy: 18, r: 0.8, fill: 'currentColor' }]],
	zap: [['path', { d: 'M13 2L4 14h7l-1 8 9-12h-7z' }]],
	plus: [['path', { d: 'M12 5v14M5 12h14' }]],
	trash: [['path', { d: 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5' }]],
	settings: [['circle', { cx: 12, cy: 12, r: 3 }], ['path', { d: 'M19 12a7 7 0 0 0-.1-1.2l2-1.5-2-3.4-2.3 1a7 7 0 0 0-2.1-1.2L14 3h-4l-.5 2.7a7 7 0 0 0-2.1 1.2l-2.3-1-2 3.4 2 1.5a7 7 0 0 0 0 2.4l-2 1.5 2 3.4 2.3-1a7 7 0 0 0 2.1 1.2L10 21h4l.5-2.7a7 7 0 0 0 2.1-1.2l2.3 1 2-3.4-2-1.5c.06-.4.1-.8.1-1.2z' }]]
};

var CATALOG = [
	{
		key: 'usb5g', title: '5G 模组与 USB 通道', short: '5G USB', pattern: 'xhci-hcd:', icon: 'usb', color: '#0f766e',
		desc: 'USB 数据通道中断，承载 5G 模组上网与转发流量',
		matchRe: /xhci-hcd:|usb\d/i
	},
	{
		key: 'wifi', title: 'Wi-Fi 无线射频', short: 'Wi-Fi', pattern: 'mt7996e', icon: 'wifi', color: '#6d28d9',
		desc: '无线网卡数据收发中断（由系统无线驱动智能调度）',
		matchRe: /mt7996e|mt76/i
	},
	{
		key: 'eth', title: '有线网络接口', short: '以太网', pattern: '15100000.ethernet', icon: 'eth', color: '#2563eb',
		desc: 'SoC 以太网控制器（eth0 / eth1 有线数据通道）',
		matchRe: /15100000\.ethernet/i
	},
	{
		key: 'emmc', title: 'eMMC 存储', short: '存储', pattern: '11230000.mmc', icon: 'storage', color: '#b45309',
		desc: '板载 eMMC 闪存控制器读写中断',
		matchRe: /11230000\.mmc|\.mmc\b/i
	},
	{
		key: 'crypto', title: '硬件加密引擎', short: '硬件加密', pattern: 'crypto', icon: 'shield', color: '#be185d',
		desc: '硬件加解密队列中断（VPN / IPSec 卸载加速）',
		matchRe: /crypto/i
	}
];

var SYSCTL_INFO = {
	'net.core.netdev_budget': { title: '网络轮询预算', unit: '包 / 轮', hint: '单次软中断轮询处理的最大报文数' },
	'net.core.netdev_max_backlog': { title: '收包队列深度', unit: '包', hint: '网卡到内核协议栈之间的突发缓冲长度' },
	'net.ipv4.tcp_max_syn_backlog': { title: '半连接队列上限', unit: '条', hint: '高并发连接建立时的 SYN 队列容量' },
	'net.ipv4.tcp_synack_retries': { title: '握手重试次数', unit: '次', hint: 'SYN-ACK 最大重传次数，降低可防半连接耗尽' },
	'net.netfilter.nf_conntrack_tcp_timeout_close_wait': { title: 'CLOSE_WAIT 超时', unit: '秒', hint: '连接关闭等待阶段的回收时间' },
	'net.netfilter.nf_conntrack_tcp_timeout_time_wait': { title: 'TIME_WAIT 时长', unit: '秒', hint: 'TCP 连接完全关闭前的残留保持时间' }
};

function cpuPal(i) {
	return CPU_PALETTE[i % CPU_PALETTE.length];
}

function el(tag, attrs, children) {
	var node = document.createElement(tag);
	attrs = attrs || {};
	Object.keys(attrs).forEach(function(k) {
		var v = attrs[k];
		if (v === null || v === undefined) return;
		if (k === 'class') node.className = v;
		else if (k === 'text') node.textContent = String(v);
		else if (k === 'checked') node.checked = !!v;
		else if (k === 'value') node.value = v;
		else if (k === 'disabled') node.disabled = !!v;
		else if (k === 'style' && typeof v === 'object') {
			Object.keys(v).forEach(function(sk) { node.style[sk] = v[sk]; });
		} 		else if (typeof v === 'function') {
			var evName = k.indexOf('on') === 0 ? k.substring(2) : k;
			node.addEventListener(evName.toLowerCase(), v);
		} else {
			node.setAttribute(k, v);
		}
	});
	function appendKids(parent, list) {
		(list || []).forEach(function(c) {
			if (c === null || c === undefined || c === false || c === true) return;
			if (Array.isArray(c)) { appendKids(parent, c); return; }
			parent.appendChild(typeof c === 'string' || typeof c === 'number' ? document.createTextNode(String(c)) : c);
		});
	}
	appendKids(node, children);
	return node;
}

function svgEl(tag, attrs, children) {
	var node = document.createElementNS(SVG_NS, tag);
	attrs = attrs || {};
	Object.keys(attrs).forEach(function(k) {
		if (attrs[k] !== null && attrs[k] !== undefined) node.setAttribute(k, String(attrs[k]));
	});
	(children || []).forEach(function(c) { if (c) node.appendChild(c); });
	return node;
}

function icon(name, size) {
	var holder = el('span', { class: 'hnt-icon' });
	var svg = svgEl('svg', {
		viewBox: '0 0 24 24', width: size || 18, height: size || 18,
		fill: 'none', stroke: 'currentColor', 'stroke-width': 1.8,
		'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true'
	});
	(ICONS[name] || ICONS.pulse).forEach(function(spec) {
		svg.appendChild(svgEl(spec[0], spec[1]));
	});
	holder.appendChild(svg);
	return holder;
}

function clear(node) {
	if (!node) return;
	while (node.firstChild) node.removeChild(node.firstChild);
}

function deepCopy(o) {
	return JSON.parse(JSON.stringify(o));
}

function fmtNum(n) {
	n = Number(n) || 0;
	if (n >= 1000000) return (n / 1000000).toFixed(2) + 'M';
	if (n >= 10000) return (n / 1000).toFixed(1) + 'k';
	if (n >= 1000) return (n / 1000).toFixed(2) + 'k';
	return String(Math.round(n));
}

function escapeRegExp(s) {
	return String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function safeRegex(pattern) {
	try { return new RegExp(pattern); } catch (e) { return null; }
}

function ruleMatches(rule, ir) {
	if (!rule || !ir) return false;
	var re = safeRegex(rule.pattern);
	return re ? re.test(ir.raw) : ir.raw.indexOf(rule.pattern) !== -1;
}

function parseCpuSet(cpulist, maxCpu) {
	var out = {};
	if (!cpulist) return out;
	String(cpulist).split(',').forEach(function(part) {
		part = part.trim();
		if (!part) return;
		var seg = part.split('-');
		var a = parseInt(seg[0], 10);
		var b = seg.length > 1 ? parseInt(seg[1], 10) : a;
		if (isNaN(a) || isNaN(b)) return;
		for (var i = Math.min(a, b); i <= Math.max(a, b); i++) {
			if (i >= 0 && i < maxCpu) out[i] = true;
		}
	});
	return out;
}

function formatCpuSet(set) {
	var nums = Object.keys(set).map(Number).filter(function(n) { return set[n]; }).sort(function(a, b) { return a - b; });
	if (!nums.length) return '';
	var ranges = [];
	var start = nums[0], prev = nums[0];
	for (var i = 1; i <= nums.length; i++) {
		var cur = nums[i];
		if (cur === prev + 1) { prev = cur; continue; }
		ranges.push(start === prev ? String(start) : start + '-' + prev);
		start = cur; prev = cur;
	}
	return ranges.join(',');
}

function cpuSetFromList(cpulist) {
	return parseCpuSet(cpulist, 1024);
}

function sameCpuSet(a, b) {
	return formatCpuSet(cpuSetFromList(a)) === formatCpuSet(cpuSetFromList(b));
}

function catalogForPattern(pattern) {
	for (var i = 0; i < CATALOG.length; i++) {
		if (CATALOG[i].pattern === pattern) return CATALOG[i];
	}
	return null;
}

function classifyIrq(ir) {
	var s = (ir.raw || '') + ' ' + (ir.desc || '');
	for (var i = 0; i < CATALOG.length; i++) {
		if (CATALOG[i].matchRe.test(s)) return CATALOG[i];
	}
	return { key: 'other', title: '系统与其他中断', short: '系统', icon: 'pulse', color: '#64748b', matchRe: /$^/ };
}

function deviceTail(ir) {
	var parts = String(ir.desc || '').trim().split(/\s+/);
	return parts.length ? parts[parts.length - 1] : ('irq' + ir.irq);
}

function friendlyIrqName(ir) {
	var tail = deviceTail(ir);
	if (/xhci/i.test(tail)) return 'USB 主控 ' + tail;
	if (/mt7996e/i.test(tail)) return 'Wi-Fi 射频 ' + tail;
	if (/ethernet/i.test(tail)) return '有线网口 ' + tail;
	if (/\.mmc/i.test(tail)) return 'eMMC 存储 ' + tail;
	if (/crypto/i.test(tail)) return '加密引擎 ' + tail;
	if (/arch_timer/i.test(tail)) return '高精度内核定时器';
	if (/ttyS/i.test(tail)) return '串口 ' + tail;
	if (/gpio-keys/i.test(tail)) return '板载按键 GPIO';
	if (/mdio/i.test(tail)) return '网口 PHY 管理总线';
	return tail;
}

function backendExec(args) {
	return fs.exec(BACKEND_BIN, args).then(function(res) {
		var raw = ((res && res.stdout) || '').trim();
		var data = null;
		try { data = JSON.parse(raw); } catch (e) {
			throw new Error('读取运行状态失败，请确认插件服务已正确安装');
		}
		if (data && data.ok === false && data.error) throw new Error(String(data.error));
		return data;
	}, function(err) {
		var msg = (err && (err.stderr || err.stdout)) || '无法连接调优服务，请稍后重试';
		throw new Error(String(msg).slice(0, 200));
	});
}

function badge(text, tone, iconName) {
	return el('span', { class: 'hnt-badge ' + (tone || 'neutral') }, [
		iconName ? icon(iconName, 13) : null,
		el('span', { text: text })
	]);
}

function toggleSwitch(checked, onChange, label) {
	var input = el('input', { type: 'checkbox', checked: checked, 'aria-label': label || '开关' });
	input.addEventListener('change', function(ev) { onChange(ev.target.checked); });
	return el('label', { class: 'hnt-switch' }, [
		input,
		el('span', { class: 'hnt-switch-track' }, [ el('span', { class: 'hnt-switch-dot' }) ])
	]);
}

function cpuChipsRow(maxCpu, cpulist, onToggle, compact) {
	var set = parseCpuSet(cpulist, maxCpu);
	var wrap = el('div', { class: 'hnt-cpu-chips' + (compact ? ' compact' : '') });
	for (var i = 0; i < maxCpu; i++) {
		(function(idx) {
			var pal = cpuPal(idx);
			var selected = !!set[idx];
			var chip = el('button', {
				type: 'button',
				class: 'hnt-cpu-chip' + (selected ? ' selected' : ''),
				title: selected ? ('CPU ' + idx + ' 已选中（点击取消）') : ('CPU ' + idx + ' 点击加入绑定'),
				'aria-pressed': selected ? 'true' : 'false'
			}, [
				el('span', { class: 'hnt-cpu-dot' }),
				el('span', { text: 'CPU ' + idx }),
				selected ? icon('check', 12) : null
			]);
			if (selected) {
				chip.style.background = pal.hex;
				chip.style.borderColor = pal.hex;
				chip.style.color = '#ffffff';
			}
			chip.addEventListener('click', function() { onToggle(idx); });
			wrap.appendChild(chip);
		})(i);
	}
	return wrap;
}

function presetList(maxCpu) {
	function c(idx) { return String(idx < maxCpu ? idx : maxCpu - 1); }
	function multi(a, b) {
		var s = {};
		s[a % maxCpu] = true;
		s[b % maxCpu] = true;
		return formatCpuSet(s);
	}
	function all() {
		var s = {};
		for (var i = 0; i < maxCpu; i++) s[i] = true;
		return formatCpuSet(s);
	}
	return [
		{
			id: 'default', title: '原厂均衡方案', tag: '推荐默认', icon: 'layers',
			desc: '与原插件策略完全一致：5G 走 CPU1、Wi-Fi 走 CPU2、网口与存储走 CPU3。',
			map: { usb5g: c(1), wifi: c(2), eth: c(3), emmc: c(3) },
			packet_steering: true, sysctl_enabled: true
		},
		{
			id: 'usb-boost', title: '5G 吞吐增强', tag: '多核分担', icon: 'zap',
			desc: '5G USB 通道开放 CPU1+CPU3 双核处理，存储分担至 CPU1，缓解 USB 单核瓶颈。',
			map: { usb5g: multi(1, 3), wifi: c(2), eth: c(3), emmc: c(1) },
			packet_steering: true, sysctl_enabled: true
		},
		{
			id: 'wifi-priority', title: '无线响应优先', tag: '游戏 / 低延迟', icon: 'wifi',
			desc: 'Wi-Fi 独占 CPU2，5G USB 前移至 CPU0/1 分担，减少无线与模组争抢同一核心。',
			map: { usb5g: multi(0, 1), wifi: c(2), eth: c(3), emmc: c(3) },
			packet_steering: true, sysctl_enabled: true
		},
		{
			id: 'open-all', title: '全核开放对照', tag: '基准测试', icon: 'cpu',
			desc: '取消核心范围限制（0 至 ' + (maxCpu - 1) + ' 全开放），交由 Linux 内核自由调度，适合跑分对比。',
			map: { usb5g: all(), wifi: all(), eth: all(), emmc: all() },
			packet_steering: true, sysctl_enabled: true
		}
	];
}

function buildConfigFromPreset(preset, baseDraft, maxCpu) {
	var c = deepCopy(baseDraft);
	c.packet_steering = preset.packet_steering;
	c.sysctl_enabled = preset.sysctl_enabled;
	var rules = [];
	CATALOG.slice(0, 4).forEach(function(cat) {
		var exist = null;
		(c.rules || []).forEach(function(r) { if (r.pattern === cat.pattern && !exist) exist = r; });
		rules.push(exist ? {
			enabled: true, label: exist.label || cat.title, pattern: cat.pattern, cpus: preset.map[cat.key]
		} : { enabled: true, label: cat.title, pattern: cat.pattern, cpus: preset.map[cat.key] });
	});
	(c.rules || []).forEach(function(r) {
		var isCore = CATALOG.slice(0, 4).some(function(cat) { return cat.pattern === r.pattern; });
		if (!isCore) rules.push(deepCopy(r));
	});
	c.rules = rules;
	return c;
}

function detectPresetId(cfg, maxCpu) {
	var presets = presetList(maxCpu);
	for (var i = 0; i < presets.length; i++) {
		var p = presets[i];
		if (cfg.packet_steering !== p.packet_steering || cfg.sysctl_enabled !== p.sysctl_enabled) continue;
		var ok = CATALOG.slice(0, 4).every(function(cat) {
			var r = (cfg.rules || []).filter(function(x) { return x.pattern === cat.pattern; })[0];
			return r && r.enabled && sameCpuSet(r.cpus, p.map[cat.key]);
		});
		if (ok) return p.id;
	}
	return 'custom';
}

return view.extend({
	handleSave: null,
	handleSaveApply: null,
	handleReset: null,

	load: function() {
		return backendExec([ 'status' ]).then(function(data) {
			return { ok: true, data: data };
		}).catch(function(err) {
			return { ok: false, error: String(err.message || err) };
		});
	},

	ensureCss: function() {
		var link = document.querySelector('link[data-h5000m-net-tune]');
		if (link) {
			if (link.getAttribute('href') !== CSS_URL) link.setAttribute('href', CSS_URL);
			return;
		}
		document.head.appendChild(el('link', { rel: 'stylesheet', href: CSS_URL, 'data-h5000m-net-tune': '1' }));
	},

	notify: function(msg, tone, timeoutMs) {
		var self = this;
		if (!this.toastHost) return;
		var item = el('div', { class: 'hnt-toast ' + (tone || 'info') }, [
			icon(tone === 'err' ? 'alert' : (tone === 'warn' ? 'alert' : 'check'), 18),
			el('div', { class: 'hnt-toast-msg', text: msg }),
			el('button', { type: 'button', class: 'hnt-toast-close', 'aria-label': '关闭提示', click: function() { item.remove(); } }, [ icon('close', 14) ])
		]);
		this.toastHost.appendChild(item);
		while (this.toastHost.childNodes.length > 3) this.toastHost.removeChild(this.toastHost.firstChild);
		var ms = timeoutMs || (tone === 'err' ? 8000 : (tone === 'warn' ? 6500 : 3600));
		window.setTimeout(function() { if (item.parentNode) item.remove(); }, ms);
	},

	openModal: function(title, contentNode, actions) {
		var self = this;
		this.closeModal();
		var modal = el('div', { class: 'hnt-modal' }, [
			el('div', { class: 'hnt-modal-head' }, [
				el('h3', { text: title }),
				el('button', { type: 'button', class: 'hnt-icon-btn', 'aria-label': '关闭', click: function() { self.closeModal(); } }, [ icon('close', 18) ])
			]),
			el('div', { class: 'hnt-modal-body' }, [ contentNode ]),
			actions && actions.length ? el('div', { class: 'hnt-modal-foot' }, actions) : null
		]);
		var mask = el('div', {
			class: 'hnt-modal-mask',
			click: function(ev) { if (ev.target === mask) self.closeModal(); }
		}, [ modal ]);
		this._modalKeyHandler = function(ev) {
			if (ev.key === 'Escape') self.closeModal();
		};
		document.addEventListener('keydown', this._modalKeyHandler);
		this.modalMask = mask;
		document.body.appendChild(mask);
	},

	closeModal: function() {
		if (this._modalKeyHandler) {
			document.removeEventListener('keydown', this._modalKeyHandler);
			this._modalKeyHandler = null;
		}
		if (this.modalMask && this.modalMask.parentNode) {
			this.modalMask.parentNode.removeChild(this.modalMask);
		}
		this.modalMask = null;
	},

	makeButton: function(label, kind, iconName, onClick) {
		var b = el('button', { type: 'button', class: 'hnt-btn ' + (kind || 'secondary'), click: onClick }, [
			iconName ? icon(iconName, 15) : null,
			el('span', { text: label })
		]);
		return b;
	},

	buildRateMap: function(prevData, curData) {
		if (!prevData || !curData) return null;
		var dt = curData.unix_time - prevData.unix_time;
		if (dt < 1) return null;
		var prevMap = {};
		(prevData.irqs || []).forEach(function(ir) { prevMap[ir.irq] = ir.counts || []; });
		var out = {};
		(curData.irqs || []).forEach(function(ir) {
			var pc = prevMap[ir.irq];
			if (!pc) return;
			out[ir.irq] = (ir.counts || []).map(function(v, i) { return Math.max(0, (v - (pc[i] || 0)) / dt); });
		});
		return out;
	},

	callAction: function(fn, workingMsg) {
		var self = this;
		if (this.busy) { this.notify('上一项操作仍在执行中，请稍候', 'warn'); return Promise.resolve(null); }
		this.busy = true;
		this.renderStickyBar();
		if (workingMsg) this.notify(workingMsg, 'info', 4000);
		return fn().then(function(res) {
			return self.refreshData(false).then(function() { return res; });
		}).catch(function(err) {
			self.notify(String(err && err.message ? err.message : err), 'err');
			return null;
		}).then(function(res) {
			self.busy = false;
			self.renderAll(false);
			return res;
		});
	},

	refreshData: function(resetDraft) {
		var self = this;
		return backendExec([ 'status' ]).then(function(data) {
			var rates = self.buildRateMap(self.data, data);
			if (rates) self.rates = rates;
			self.data = data;
			if (resetDraft || !self.formDirty) {
				self.draft = deepCopy(data.config);
				self.formDirty = false;
			}
			return data;
		}).catch(function(err) {
			self.notify('刷新状态失败：' + (err.message || err), 'err');
			return null;
		});
	},

	applyRuleNow: function(rule) {
		var self = this;
		var matched = (this.data.irqs || []).filter(function(ir) { return ruleMatches(rule, ir); });
		if (!matched.length) { this.notify('该分组当前没有运行中的中断，无需下发', 'warn'); return; }
		this.callAction(function() {
			return Promise.all(matched.map(function(ir) {
				return backendExec([ 'bind-irq', String(ir.irq), rule.cpus ]);
			})).then(function(results) {
				var okCnt = results.filter(function(r) { return r && r.ok; }).length;
				self.notify('「' + rule.label + '」已下发 ' + matched.length + ' 个中断绑定（完全生效 ' + okCnt + ' 个）', okCnt === matched.length ? 'ok' : 'warn');
			});
		}, '正在下发「' + rule.label + '」…');
	},

	saveDraft: function(thenApply) {
		var self = this;
		if (!this.draft.rules.length) {
			this.notify('至少需要保留一个设备分组或一条规则', 'warn');
			return;
		}
		var c = deepCopy(this.draft);
		return this.callAction(function() {
			return backendExec([ 'set-config', JSON.stringify(c) ]).then(function() {
				self.formDirty = false;
				if (!thenApply) {
					self.notify('配置已保存，重启后自动按此策略执行', 'ok');
					return { saved: true };
				}
				return backendExec([ 'apply' ]).then(function(rep) {
					self.showApplyReport(rep);
					return rep;
				});
			});
		}, thenApply ? '正在保存并应用调优策略…' : '正在保存配置…');
	},

	renderAll: function() {
		this.renderOverview();
		this.renderPresetSection();
		this.renderRulesSection();
		this.renderMonitor();
		this.renderSysctlSection();
		this.renderLogs();
		this.renderStickyBar();
	},

	// ---------------- Overview & CPU board ----------------

	renderOverview: function() {
		if (!this.overviewHost || !this.data) return;
		clear(this.overviewHost);
		var self = this;
		var d = this.data;
		var cfg = this.draft;
		var maxCpu = d.cpu_count || 4;

		// Rule alignment stats
		var managedCount = 0, alignedCount = 0;
		(d.irqs || []).forEach(function(ir) {
			var matchedRules = (cfg.rules || []).filter(function(r) { return r.enabled && ruleMatches(r, ir); });
			if (!matchedRules.length) return;
			managedCount++;
			var targetSet = {};
			matchedRules.forEach(function(r) {
				var s = parseCpuSet(r.cpus, maxCpu);
				Object.keys(s).forEach(function(k) { targetSet[k] = true; });
			});
			var eff = ir.effective_affinity_list ? ir.effective_affinity_list : ir.affinity_list;
			if (sameCpuSet(eff, formatCpuSet(targetSet))) alignedCount++;
		});

		// Health ring SVG
		var ringSvg = svgEl('svg', { viewBox: '0 0 84 84', width: 84, height: 84, class: 'hnt-ring' });
		ringSvg.appendChild(svgEl('circle', { cx: 42, cy: 42, r: 34, fill: 'none', 'stroke-width': 9, class: 'hnt-ring-bg' }));
		var pct = managedCount ? Math.round((alignedCount / managedCount) * 100) : 100;
		var circ = 2 * Math.PI * 34;
		ringSvg.appendChild(svgEl('circle', {
			cx: 42, cy: 42, r: 34, fill: 'none', 'stroke-width': 9, 'stroke-linecap': 'round',
			stroke: pct >= 100 ? 'var(--ok)' : (pct >= 50 ? 'var(--warn)' : 'var(--err)'),
			'stroke-dasharray': (circ * pct / 100).toFixed(1) + ' ' + circ.toFixed(1),
			transform: 'rotate(-90 42 42)'
		}));
		var centerTxt = svgEl('text', { x: 42, y: 47, 'text-anchor': 'middle', class: 'hnt-ring-txt' });
		centerTxt.textContent = managedCount ? pct + '%' : '-';
		ringSvg.appendChild(centerTxt);

		var presetId = detectPresetId(cfg, maxCpu);
		var psOk = String(d.packet_steering_uci || '').trim() === '1';
		var kpis = el('div', { class: 'hnt-kpi-grid' }, [
			el('div', { class: 'hnt-kpi' }, [
				el('div', { class: 'hnt-kpi-top' }, [ el('span', { class: 'hnt-kpi-ico blue' }, [ icon('cpu', 18) ]), el('span', { class: 'hnt-kpi-label', text: '处理器平台' }) ]),
				el('div', { class: 'hnt-kpi-val', text: maxCpu + ' 核 Cortex-A53' }),
				el('div', { class: 'hnt-kpi-sub', text: (d.cpu_model || 'ARMv8') + ' · aarch64' })
			]),
			el('div', { class: 'hnt-kpi clickable', click: function() { self.toggleGlobal('packet_steering'); } }, [
				el('div', { class: 'hnt-kpi-top' }, [
					el('span', { class: 'hnt-kpi-ico teal' }, [ icon('zap', 18) ]),
					el('span', { class: 'hnt-kpi-label', text: '数据包分流' }),
					badge(cfg.packet_steering ? '策略开启' : '策略关闭', cfg.packet_steering ? 'ok' : 'neutral')
				]),
				el('div', { class: 'hnt-kpi-val', text: cfg.packet_steering ? '已分流至全核' : '单核收包模式' }),
				el('div', { class: 'hnt-kpi-sub', text: '内核当前状态：' + (psOk ? '已开启 (1)' : '未开启 (' + (d.packet_steering_uci || '0') + ')') + ' · 点击切换' })
			]),
			el('div', { class: 'hnt-kpi clickable', click: function() { self.toggleGlobal('sysctl_enabled'); } }, [
				el('div', { class: 'hnt-kpi-top' }, [
					el('span', { class: 'hnt-kpi-ico violet' }, [ icon('settings', 18) ]),
					el('span', { class: 'hnt-kpi-label', text: 'TCP 稳定参数' }),
					badge(cfg.sysctl_enabled ? '启用' : '停用', cfg.sysctl_enabled ? 'ok' : 'neutral')
				]),
				el('div', { class: 'hnt-kpi-val', text: (d.sysctls || []).length + ' 项参数已加载' }),
				el('div', { class: 'hnt-kpi-sub', text: '配置文件：' + (d.sysctl_file_exists ? '正常' : '缺失') + ' · 点击开关' })
			]),
			el('div', { class: 'hnt-kpi ring-kpi' }, [
				ringSvg,
				el('div', {}, [
					el('div', { class: 'hnt-kpi-label', text: '实时亲和性对齐度' }),
					el('div', { class: 'hnt-kpi-val', text: alignedCount + ' / ' + managedCount + ' 个 IRQ' }),
					el('div', { class: 'hnt-kpi-sub', text: managedCount > alignedCount ? '未对齐项多由系统驱动自动调度' : '所有受管中断均按策略运行' })
				])
			])
		]);

		// CPU core cards
		var metric = this.metricMode;
		var cpuCards = el('div', { class: 'hnt-cpu-board' });
		for (var i = 0; i < maxCpu; i++) {
			(function(idx) {
				var pal = cpuPal(idx);
				var boundRules = (cfg.rules || []).filter(function(r) { return r.enabled && parseCpuSet(r.cpus, maxCpu)[idx]; });
				var pointIrqs = 0;
				var cpuVal = 0, totalVal = 0;
				(d.irqs || []).forEach(function(ir) {
					var vals = metric === 'rate' && self.rates ? (self.rates[ir.irq] || []) : (ir.counts || []);
					var rowSum = vals.reduce(function(a, b) { return a + b; }, 0);
					totalVal += rowSum;
					cpuVal += vals[idx] || 0;
					var eff = ir.effective_affinity_list || ir.affinity_list;
					if (parseCpuSet(eff, maxCpu)[idx]) pointIrqs++;
				});
				var share = totalVal > 0 ? Math.round(cpuVal / totalVal * 1000) / 10 : 0;
				var focused = self.cpuFocus === idx;
				cpuCards.appendChild(el('div', {
					class: 'hnt-core-card' + (focused ? ' focused' : ''),
					style: { borderTopColor: pal.hex },
					title: '点击聚焦查看分配给 CPU ' + idx + ' 的中断',
					click: function() {
						self.cpuFocus = focused ? null : idx;
						self.renderOverview();
						self.renderMonitor();
					}
				}, [
					el('div', { class: 'hnt-core-head' }, [
						el('span', { class: 'hnt-core-badge', style: { background: pal.hex, color: '#fff' }, text: 'CPU ' + idx }),
						focused ? el('span', { class: 'hnt-core-focus-tag', text: '已聚焦' }) : el('span', { class: 'hnt-muted-sm', text: (metric === 'rate' ? '实时负载占比' : '累计中断占比') })
					]),
					el('div', { class: 'hnt-core-share' }, [
						el('strong', { text: (metric === 'rate' && !self.rates ? '—' : share + '%') }),
						el('div', { class: 'hnt-core-meter' }, [
							el('div', { class: 'hnt-core-meter-fill', style: { width: Math.min(100, share) + '%', background: pal.hex } })
						])
					]),
					el('div', { class: 'hnt-core-meta', text: pointIrqs + ' 个 IRQ 当前指向此核' }),
					el('div', { class: 'hnt-core-tags' }, boundRules.length ? boundRules.slice(0, 4).map(function(r) {
						return el('span', { class: 'hnt-mini-tag', text: self.ruleShortLabel(r) });
					}) : [ el('span', { class: 'hnt-muted-sm', text: '无固定规则指向' }) ])
				]));
			})(i);
		}

		this.overviewHost.appendChild(kpis);
		this.overviewHost.appendChild(el('div', { class: 'hnt-subhead-row' }, [
			el('div', {}, [
				el('h3', { class: 'hnt-block-title', text: 'CPU 核心亲和性看板' }),
				el('span', { class: 'hnt-muted-sm', text: '颜色在全页统一对应各核心 · 点击核心卡片可聚焦筛选下方中断列表' })
			]),
			badge('当前方案：' + this.presetName(presetId), presetId === 'custom' ? 'info' : 'ok')
		]));
		this.overviewHost.appendChild(cpuCards);
	},

	toggleGlobal: function(key) {
		this.draft[key] = !this.draft[key];
		this.formDirty = true;
		this.renderOverview();
		this.renderPresetSection();
		this.renderRulesSection();
		this.renderSysctlSection();
		this.renderStickyBar();
	},

	ruleShortLabel: function(rule) {
		var cat = catalogForPattern(rule.pattern);
		if (cat) return cat.short;
		var lbl = rule.label || rule.pattern || '自定义';
		return lbl.length > 8 ? lbl.slice(0, 8) : lbl;
	},

	presetName: function(id) {
		if (id === 'custom') return '自定义组合';
		var list = presetList(this.data.cpu_count || 4);
		for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i].title;
		return id;
	},

	// ---------------- Presets ----------------

	drawPresetTopology: function(preset, maxCpu) {
		var svg = svgEl('svg', { viewBox: '0 0 210 108', class: 'hnt-preset-topo', 'aria-hidden': 'true' });
		var keys = ['usb5g', 'wifi', 'eth', 'emmc'];
		var labels = ['5G', 'Wi-Fi', '网口', '存储'];
		var ys = [17, 41, 65, 89];
		var cpuY = [];
		for (var c = 0; c < maxCpu; c++) cpuY.push(17 + (maxCpu === 1 ? 0 : c * (72 / Math.max(1, maxCpu - 1))));

		keys.forEach(function(k, idx) {
			var cat = CATALOG.filter(function(x) { return x.key === k; })[0];
			var set = parseCpuSet(preset.map[k] || '', maxCpu);
			Object.keys(set).forEach(function(cpuIdx) {
				var ci = Number(cpuIdx);
				var y2 = cpuY[ci] !== undefined ? cpuY[ci] : 54;
				var y1 = ys[idx];
				svg.appendChild(svgEl('path', {
					d: 'M 52 ' + y1 + ' C 95 ' + y1 + ', 120 ' + y2 + ', 154 ' + y2,
					fill: 'none', stroke: cat.color, 'stroke-opacity': 0.5, 'stroke-width': 2
				}));
			});
		});
		keys.forEach(function(k, idx) {
			var cat = CATALOG.filter(function(x) { return x.key === k; })[0];
			svg.appendChild(svgEl('rect', { x: 4, y: ys[idx] - 10, width: 48, height: 20, rx: 6, fill: cat.color, 'fill-opacity': 0.14, stroke: cat.color, 'stroke-opacity': 0.35 }));
			var t = svgEl('text', { x: 28, y: ys[idx] + 4, 'text-anchor': 'middle', 'font-size': 10, 'font-weight': 600, fill: 'var(--text)' });
			t.textContent = labels[idx];
			svg.appendChild(t);
		});
		for (var i = 0; i < maxCpu; i++) {
			var pal = cpuPal(i);
			svg.appendChild(svgEl('rect', { x: 154, y: cpuY[i] - 10, width: 50, height: 20, rx: 6, fill: pal.hex }));
			var ct = svgEl('text', { x: 179, y: cpuY[i] + 4, 'text-anchor': 'middle', 'font-size': 10, 'font-weight': 600, fill: '#ffffff' });
			ct.textContent = 'CPU ' + i;
			svg.appendChild(ct);
		}
		return svg;
	},

	renderPresetSection: function() {
		if (!this.presetHost || !this.data) return;
		clear(this.presetHost);
		var self = this;
		var maxCpu = this.data.cpu_count || 4;
		var activeId = detectPresetId(this.draft, maxCpu);
		var cards = presetList(maxCpu).map(function(p) {
			var selected = activeId === p.id;
			var card = el('div', { class: 'hnt-preset-card' + (selected ? ' active' : '') }, [
				el('div', { class: 'hnt-preset-head' }, [
					el('span', { class: 'hnt-preset-ico' }, [ icon(p.icon, 18) ]),
					el('div', { class: 'hnt-preset-titlebox' }, [
						el('div', { class: 'hnt-preset-title', text: p.title }),
						el('span', { class: 'hnt-preset-tag', text: p.tag })
					]),
					selected ? el('span', { class: 'hnt-active-check' }, [ icon('check', 14) ]) : null
				]),
				el('p', { class: 'hnt-preset-desc', text: p.desc }),
				self.drawPresetTopology(p, maxCpu),
				el('div', { class: 'hnt-preset-foot' }, [
					selected ? badge('当前预览', 'ok', 'check') : el('span', { class: 'hnt-muted-sm', text: '点击预览分配拓扑' }),
					el('button', {
						type: 'button', class: 'hnt-link-btn',
						click: function(ev) {
							ev.stopPropagation();
							self.draft = buildConfigFromPreset(p, self.draft, maxCpu);
							self.formDirty = true;
							self.saveDraft(true);
						}
					}, [ '一键应用' ])
				])
			]);
			card.addEventListener('click', function() {
				self.draft = buildConfigFromPreset(p, self.draft, maxCpu);
				self.formDirty = true;
				self.renderAll();
				self.notify('已载入「' + p.title + '」预览（尚未写入系统），确认后点击「保存并应用」', 'info');
			});
			return card;
		});

		if (activeId === 'custom') {
			cards.push(el('div', { class: 'hnt-preset-card active custom' }, [
				el('div', { class: 'hnt-preset-head' }, [
					el('span', { class: 'hnt-preset-ico' }, [ icon('settings', 18) ]),
					el('div', { class: 'hnt-preset-titlebox' }, [
						el('div', { class: 'hnt-preset-title', text: '自定义组合' }),
						el('span', { class: 'hnt-preset-tag', text: '当前微调状态' })
					])
				]),
				el('p', { class: 'hnt-preset-desc', text: '当前设备分组或开关与内置方案不同，代表你已通过下方的 CPU 按钮进行了个性化微调。' }),
				el('div', { class: 'hnt-preset-foot' }, [
					badge(this.formDirty ? '含未保存修改' : '已保存配置', this.formDirty ? 'warn' : 'ok'),
					el('button', {
						type: 'button', class: 'hnt-link-btn',
						click: function(ev) {
							ev.stopPropagation();
							self.draft = deepCopy(self.data.default_config);
							self.formDirty = true;
							self.renderAll();
						}
					}, [ '恢复原厂默认' ])
				])
			]));
		}

		this.presetHost.appendChild(el('div', { class: 'hnt-preset-grid' }, cards));
	},

	// ---------------- Rules as device cards ----------------

	ruleStatusInfo: function(rule) {
		if (!rule.enabled) return { tone: 'neutral', text: '已停用' };
		var maxCpu = this.data.cpu_count || 4;
		var matched = (this.data.irqs || []).filter(function(ir) { return ruleMatches(rule, ir); });
		if (!matched.length) return { tone: 'neutral', text: '当前无匹配中断' };
		var synced = 0;
		matched.forEach(function(ir) {
			if (sameCpuSet(ir.affinity_list, rule.cpus)) synced++;
		});
		if (synced === matched.length) return { tone: 'ok', text: '已生效' };
		var cat = catalogForPattern(rule.pattern);
		if (cat && cat.key === 'wifi') return { tone: 'info', text: '由无线驱动调度' };
		return { tone: 'warn', text: '与当前运行不同' };
	},

	renderRulesSection: function() {
		if (!this.rulesHost || !this.data) return;
		clear(this.rulesHost);
		var self = this;
		var maxCpu = this.data.cpu_count || 4;

		var cards = (this.draft.rules || []).map(function(rule, idx) {
			var cat = catalogForPattern(rule.pattern) || {
				title: rule.label || '自定义规则', short: rule.label || '自定义', icon: 'pulse', color: '#475569', desc: '自定义中断匹配分组'
			};
			var matched = (this.data.irqs || []).filter(function(ir) { return ruleMatches(rule, ir); });
			var st = this.ruleStatusInfo(rule);

			var card = el('div', { class: 'hnt-rule-card' + (rule.enabled ? '' : ' disabled') }, [
				el('div', { class: 'hnt-rule-top' }, [
					el('span', { class: 'hnt-rule-ico', style: { background: cat.color + '1f', color: cat.color } }, [ icon(cat.icon, 20) ]),
					el('div', { class: 'hnt-rule-titlebox' }, [
						el('div', { class: 'hnt-rule-title', text: cat.title }),
						el('div', { class: 'hnt-rule-desc', text: cat.desc })
					]),
					toggleSwitch(rule.enabled, function(v) {
						rule.enabled = v;
						self.formDirty = true;
						self.renderRulesSection();
						self.renderOverview();
						self.renderStickyBar();
					}, rule.enabled ? '停用此分组' : '启用此分组')
				]),
				el('div', { class: 'hnt-rule-irqs' }, [
					badge('命中 ' + matched.length + ' 个 IRQ', matched.length ? 'info' : 'neutral'),
					matched.slice(0, 5).map(function(ir) {
						return el('button', {
							type: 'button', class: 'hnt-irq-chip', title: friendlyIrqName(ir) + ' · 点击查看详情',
							click: function() { self.openIrqModal(ir.irq); }
						}, [ 'IRQ ' + ir.irq ]);
					}),
					matched.length > 5 ? el('span', { class: 'hnt-muted-sm', text: '等' }) : null
				]),
				el('div', { class: 'hnt-cpu-pick-label' }, [
					el('span', { text: '目标运行核心（点击按钮多选）' }),
					el('span', { class: 'hnt-target-tag', text: '当前选择：CPU ' + rule.cpus })
				]),
				cpuChipsRow(maxCpu, rule.cpus, function(cpuIdx) {
					var set = parseCpuSet(rule.cpus, maxCpu);
					if (set[cpuIdx]) {
						if (Object.keys(set).length <= 1) {
							self.notify('每组至少保留一个目标 CPU；如需禁用请使用右上角开关', 'warn');
							return;
						}
						delete set[cpuIdx];
					} else {
						set[cpuIdx] = true;
					}
					rule.cpus = formatCpuSet(set);
					self.formDirty = true;
					self.renderRulesSection();
					self.renderOverview();
					self.renderStickyBar();
				}),
				el('div', { class: 'hnt-quick-links' }, [
					el('button', { type: 'button', class: 'hnt-mini-btn', click: function() { self.setRuleAllCpus(rule, true); } }, [ '全部核心' ]),
					el('button', { type: 'button', class: 'hnt-mini-btn', click: function() { self.setRuleNonZeroCpus(rule); } }, [ '避开 CPU 0' ]),
					el('span', { class: 'hnt-flex-spacer' }),
					badge(st.text, st.tone)
				]),
				el('div', { class: 'hnt-rule-foot' }, [
					el('button', {
						type: 'button', class: 'hnt-link-btn', click: function() { self.applyRuleNow(rule); }
					}, [ '单独应用此分组' ]),
					el('button', {
						type: 'button', class: 'hnt-link-btn danger', click: function() { self.confirmRemoveRule(idx); }
					}, [ '移除此分组' ])
				])
			]);
			return card;
		}, this);

		cards.push(el('button', {
			type: 'button', class: 'hnt-rule-add-card',
			click: function() { self.openAddRuleModal(); }
		}, [
			el('span', { class: 'hnt-add-circle' }, [ icon('plus', 24) ]),
			el('strong', { text: '添加设备分组' }),
			el('span', { class: 'hnt-muted-sm', text: '从已识别的硬件中断中勾选添加，无需输入任何表达式' })
		]));

		this.rulesHost.appendChild(el('div', { class: 'hnt-rules-grid' }, cards));
	},

	setRuleAllCpus: function(rule, allCpus) {
		var maxCpu = this.data.cpu_count || 4;
		var set = {};
		for (var i = 0; i < maxCpu; i++) if (allCpus || i > 0) set[i] = true;
		rule.cpus = formatCpuSet(set);
		this.formDirty = true;
		this.renderRulesSection();
		this.renderOverview();
		this.renderStickyBar();
	},

	setRuleNonZeroCpus: function(rule) {
		var maxCpu = this.data.cpu_count || 4;
		var set = {};
		for (var i = 1; i < maxCpu; i++) set[i] = true;
		rule.cpus = formatCpuSet(set);
		this.formDirty = true;
		this.renderRulesSection();
		this.renderOverview();
		this.renderStickyBar();
	},

	confirmRemoveRule: function(idx) {
		var self = this;
		var rule = this.draft.rules[idx];
		if (!rule) return;
		var box = el('div', {}, [
			el('p', { class: 'hnt-modal-text', text: '确定从策略配置中移除「' + (rule.label || rule.pattern) + '」分组吗？' }),
			el('p', { class: 'hnt-muted-sm', text: '仅修改配置草稿，点击「保存并应用」后才会生效；如不再匹配规则，对应中断将交由系统默认策略管理。' })
		]);
		this.openModal('移除设备分组', box, [
			this.makeButton('取消', 'secondary', '', function() { self.closeModal(); }),
			this.makeButton('确认移除', 'danger', 'trash', function() {
				self.draft.rules.splice(idx, 1);
				self.formDirty = true;
				self.closeModal();
				self.renderAll();
			})
		]);
	},

	openAddRuleModal: function() {
		var self = this;
		var maxCpu = this.data.cpu_count || 4;
		var existingPatterns = {};
		(this.draft.rules || []).forEach(function(r) { existingPatterns[r.pattern] = true; });

		var candidates = [];
		CATALOG.forEach(function(cat) {
			if (!existingPatterns[cat.pattern]) {
				candidates.push({ title: cat.title, desc: cat.desc, pattern: cat.pattern, icon: cat.icon, color: cat.color, count: self.countPattern(cat.pattern) });
			}
		});
		// Also offer distinct auto-discovered IRQ device signatures not covered by existing rules.
		var seenToken = {};
		(this.data.irqs || []).forEach(function(ir) {
			var alreadyMatched = self.draft.rules.some(function(r) { return ruleMatches(r, ir); });
			if (alreadyMatched) return;
			var tok = deviceTail(ir);
			if (!tok || seenToken[tok] || /^\d+$/.test(tok)) return;
			seenToken[tok] = true;
			candidates.push({
				title: friendlyIrqName(ir), desc: '自动识别自系统中断列表（设备标识 ' + tok + '）',
				pattern: escapeRegExp(tok), icon: classifyIrq(ir).icon, color: '#475569', count: 1
			});
		});

		if (!candidates.length) {
			this.notify('当前系统中所有已识别的中断类型都已在设备分组列表中', 'info');
			return;
		}

		var selected = {};
		selected[candidates[0].pattern] = true;
		var pickCpus = String(maxCpu > 1 ? 1 : 0);

		var grid = el('div', { class: 'hnt-add-cand-grid' });
		function drawGrid() {
			clear(grid);
			candidates.forEach(function(c) {
				var on = !!selected[c.pattern];
				var card = el('div', {
					class: 'hnt-cand-card' + (on ? ' selected' : ''),
					click: function() {
						if (selected[c.pattern]) delete selected[c.pattern];
						else selected[c.pattern] = c.title;
						drawGrid();
					}
				}, [
					el('div', { class: 'hnt-cand-head' }, [
						el('span', { class: 'hnt-rule-ico', style: { background: c.color + '1f', color: c.color } }, [ icon(c.icon, 18) ]),
						el('strong', { text: c.title }),
						on ? icon('check', 16) : null
					]),
					el('div', { class: 'hnt-muted-sm', text: c.desc }),
					el('div', { class: 'hnt-cand-meta', text: '匹配 ' + c.count + ' 个实时 IRQ' })
				]);
				grid.appendChild(card);
			});
		}
		drawGrid();

		var cpuBox = el('div');
		function drawCpuBox() {
			clear(cpuBox);
			cpuBox.appendChild(cpuChipsRow(maxCpu, pickCpus, function(idx) {
				var set = parseCpuSet(pickCpus, maxCpu);
				if (set[idx] && Object.keys(set).length <= 1) return;
				if (set[idx]) delete set[idx]; else set[idx] = true;
				pickCpus = formatCpuSet(set);
				drawCpuBox();
			}));
		}
		drawCpuBox();

		var body = el('div', {}, [
			el('p', { class: 'hnt-modal-text', text: '点选要纳入管理的中断类型（可多选），并选择它们的目标 CPU：' }),
			grid,
			el('div', { class: 'hnt-modal-section-title', text: '新分组的目标 CPU' }),
			cpuBox
		]);

		this.openModal('添加设备分组（零输入点选）', body, [
			this.makeButton('取消', 'secondary', '', function() { self.closeModal(); }),
			this.makeButton('加入草稿', 'primary', 'plus', function() {
				Object.keys(selected).forEach(function(pat) {
					var c = candidates.filter(function(x) { return x.pattern === pat; })[0];
					self.draft.rules.push({ enabled: true, label: selected[pat] || c.title, pattern: pat, cpus: pickCpus });
				});
				self.formDirty = true;
				self.closeModal();
				self.renderAll();
			})
		]);
	},

	countPattern: function(pattern) {
		var self = this;
		return (this.data.irqs || []).filter(function(ir) { return ruleMatches({ pattern: pattern }, ir); }).length;
	},

	// ---------------- Live IRQ monitor (3 views + filters + metrics) ----------------

	computeIrRates: function(ir) {
		return (this.rates && this.rates[ir.irq]) ? this.rates[ir.irq] : null;
	},

	irqHealthFor: function(ir) {
		var maxCpu = this.data.cpu_count || 4;
		var rules = (this.draft.rules || []).filter(function(r) { return r.enabled && ruleMatches(r, ir); });
		if (!rules.length) return { cls: 'neutral', label: '未纳管', color: '#94a3b8', rules: rules };
		var targetSet = {};
		rules.forEach(function(r) {
			var s = parseCpuSet(r.cpus, maxCpu);
			Object.keys(s).forEach(function(k) { targetSet[k] = true; });
		});
		var eff = ir.effective_affinity_list || ir.affinity_list;
		var ok = sameCpuSet(eff, formatCpuSet(targetSet));
		var cat = rules.map(function(r) { return catalogForPattern(r.pattern); }).filter(Boolean)[0];
		if (ok) return { cls: 'ok', label: '已对齐', color: '#0f766e', rules: rules };
		if (cat && cat.key === 'wifi') return { cls: 'info', label: '内核托管', color: '#1d4ed8', rules: rules };
		return { cls: 'warn', label: '待同步', color: '#b45309', rules: rules };
	},

	filteredIrqs: function() {
		var self = this;
		var f = this.irqFilterMode || 'all';
		var maxCpu = this.data.cpu_count || 4;
		return (this.data.irqs || []).filter(function(ir) {
			var sum = (ir.counts || []).reduce(function(a, b) { return a + b; }, 0);
			var cat = classifyIrq(ir);
			var h = self.irqHealthFor(ir);
			if (f === 'active' && sum <= 0) return false;
			if (f === 'warn' && (h.cls === 'neutral' || h.cls === 'ok')) return false;
			if (['usb5g', 'wifi', 'eth', 'emmc', 'crypto', 'other'].indexOf(f) !== -1 && cat.key !== f) return false;
			if (self.cpuFocus !== null && self.cpuFocus !== undefined) {
				var eff = ir.effective_affinity_list || ir.affinity_list;
				if (!parseCpuSet(eff, maxCpu)[self.cpuFocus]) return false;
			}
			return true;
		});
	},

	renderMonitor: function() {
		if (!this.monitorHost || !this.data) return;
		clear(this.monitorHost);
		var self = this;
		var maxCpu = this.data.cpu_count || 4;

		// Visualization toolbar: view mode + metric mode
		function segBtn(label, iconName, on, onClick) {
			var b = el('button', { type: 'button', class: 'hnt-seg-btn' + (on ? ' active' : ''), click: onClick }, [
				iconName ? icon(iconName, 15) : null, el('span', { text: label })
			]);
			return b;
		}

		var viewSeg = el('div', { class: 'hnt-seg' }, [
			segBtn('设备卡片', 'grid', this.viewMode === 'cards', function() { self.viewMode = 'cards'; self.renderMonitor(); }),
			segBtn('CPU 热力矩阵', 'heat', this.viewMode === 'heat', function() { self.viewMode = 'heat'; self.renderMonitor(); }),
			segBtn('亲和性对照表', 'list', this.viewMode === 'table', function() { self.viewMode = 'table'; self.renderMonitor(); })
		]);

		var metricSeg = el('div', { class: 'hnt-seg' }, [
			segBtn('累计中断量', 'layers', this.metricMode === 'total', function() { self.metricMode = 'total'; self.renderOverview(); self.renderMonitor(); }),
			segBtn('实时速率 (/s)', 'pulse', this.metricMode === 'rate', function() {
				self.metricMode = 'rate';
				if (!self.rates) self.sampleRates();
				else { self.renderOverview(); self.renderMonitor(); }
			})
		]);

		var refreshSeg = el('div', { class: 'hnt-seg' }, [
			segBtn('暂停刷新', '', this.refreshSec === 0, function() { self.setRefreshSec(0); }),
			segBtn('3 秒', '', this.refreshSec === 3, function() { self.setRefreshSec(3); }),
			segBtn('5 秒', '', this.refreshSec === 5, function() { self.setRefreshSec(5); }),
			segBtn('10 秒', '', this.refreshSec === 10, function() { self.setRefreshSec(10); })
		]);

		var filterChips = el('div', { class: 'hnt-filter-chips' });
		[
			{ k: 'all', label: '全部中断' },
			{ k: 'active', label: '仅活跃' },
			{ k: 'usb5g', label: '5G / USB' },
			{ k: 'wifi', label: 'Wi-Fi' },
			{ k: 'eth', label: '有线网络' },
			{ k: 'emmc', label: '存储' },
			{ k: 'crypto', label: '加密' },
			{ k: 'other', label: '系统其他' },
			{ k: 'warn', label: '未对齐' }
		].forEach(function(f) {
			var on = self.irqFilterMode === f.k;
			filterChips.appendChild(el('button', {
				type: 'button', class: 'hnt-chip' + (on ? ' active' : ''), click: function() { self.irqFilterMode = f.k; self.renderMonitor(); }
			}, [ f.label ]));
		});
		if (this.cpuFocus !== null && this.cpuFocus !== undefined) {
			filterChips.appendChild(el('button', {
				type: 'button', class: 'hnt-chip cpu-focus active',
				title: '点击取消核心聚焦',
				click: function() { self.cpuFocus = null; self.renderOverview(); self.renderMonitor(); }
			}, [ '聚焦 CPU ' + self.cpuFocus + ' ✕' ]));
		}

		var list = this.filteredIrqs();
		var toolbar = el('div', { class: 'hnt-mon-toolbar' }, [
			el('div', { class: 'hnt-mon-toolbar-row' }, [
				el('div', { class: 'hnt-control-group' }, [ el('span', { class: 'hnt-ctl-label', text: '视图' }), viewSeg ]),
				el('div', { class: 'hnt-control-group' }, [ el('span', { class: 'hnt-ctl-label', text: '指标' }), metricSeg ]),
				el('div', { class: 'hnt-control-group' }, [ el('span', { class: 'hnt-ctl-label', text: '刷新' }), refreshSeg ])
			]),
			el('div', { class: 'hnt-mon-toolbar-row second' }, [
				filterChips,
				el('span', { class: 'hnt-flex-spacer' }),
				this.makeButton('采样实时速率', 'secondary sm', 'pulse', function() { self.sampleRates(); }),
				this.makeButton('刷新状态', 'secondary sm', 'refresh', function() {
					self.refreshData(false).then(function() { self.renderAll(); self.notify('状态已刷新', 'ok', 2000); });
				})
			])
		]);

		var bodyHost = el('div', { class: 'hnt-mon-body' });
		if (this.viewMode === 'heat') this.renderHeatmap(bodyHost, list, maxCpu);
		else if (this.viewMode === 'table') this.renderTableView(bodyHost, list, maxCpu);
		else this.renderCardView(bodyHost, list, maxCpu);

		this.monitorHost.appendChild(toolbar);
		this.monitorHost.appendChild(el('div', { class: 'hnt-mon-count', text: '当前显示 ' + list.length + ' / ' + (this.data.irqs || []).length + ' 个数字硬件中断' }));
		this.monitorHost.appendChild(bodyHost);
	},

	setRefreshSec: function(sec) {
		var self = this;
		this.refreshSec = sec;
		if (this._timer) { window.clearInterval(this._timer); this._timer = null; }
		if (sec > 0) {
			this._timer = window.setInterval(function() {
				if (!self.rootEl || !document.documentElement.contains(self.rootEl)) {
					window.clearInterval(self._timer);
					self._timer = null;
					self.closeModal();
					return;
				}
				if (!self.busy && !self.modalMask) {
					self.refreshData(false).then(function() {
						self.renderOverview();
						self.renderMonitor();
						self.renderSysctlSection();
						self.renderLogs();
					});
				}
			}, sec * 1000);
		}
		this.renderMonitor();
	},

	sampleRates: function() {
		var self = this;
		if (this.sampling) return;
		this.sampling = true;
		var first = null;
		return backendExec([ 'status' ]).then(function(s1) {
			first = s1;
			return new Promise(function(resolve) { window.setTimeout(resolve, 1200); });
		}).then(function() {
			return backendExec([ 'status' ]);
		}).then(function(s2) {
			var rates = self.buildRateMap(first, s2);
			if (rates) self.rates = rates;
			self.sampling = false;
			self.data = s2;
			self.metricMode = 'rate';
			self.renderOverview();
			self.renderMonitor();
			self.notify('已完成 1.2 秒实时中断速率采样', 'ok');
		}).catch(function(err) {
			self.sampling = false;
			self.notify('采样失败：' + (err.message || err), 'err');
		});
	},

	renderCardView: function(host, list, maxCpu) {
		var self = this;
		if (!list.length) { host.appendChild(this.emptyState('当前筛选条件下没有中断')); return; }
		var grid = el('div', { class: 'hnt-irq-grid' });
		list.forEach(function(ir) {
			var cat = classifyIrq(ir);
			var h = self.irqHealthFor(ir);
			var vals = self.metricMode === 'rate' && self.rates ? (self.computeIrRates(ir) || [0, 0, 0, 0]) : (ir.counts || []);
			var total = vals.reduce(function(a, b) { return a + b; }, 0);
			var bars = el('div', { class: 'hnt-dist-bar' });
			var legend = el('div', { class: 'hnt-dist-legend' });
			for (var c = 0; c < maxCpu; c++) {
				var v = vals[c] || 0;
				var pct = total > 0 ? (v / total * 100) : 0;
				var pal = cpuPal(c);
				bars.appendChild(el('div', {
					class: 'hnt-dist-seg',
					style: { width: pct + '%', background: pal.hex },
					title: 'CPU ' + c + '：' + (self.metricMode === 'rate' ? v.toFixed(1) + ' 次/秒' : v) + ' (' + pct.toFixed(1) + '%)'
				}));
				legend.appendChild(el('span', { class: 'hnt-dist-leg-item', title: 'CPU ' + c }, [
					el('i', { style: { background: pal.hex } }),
					el('span', { text: self.metricMode === 'rate' ? String(Math.round(v)) : fmtNum(v) })
				]));
			}

			// Inline quick-bind CPU buttons (single click -> bind to that CPU immediately)
			var quickRow = el('div', { class: 'hnt-quick-bind-row' });
			for (var q = 0; q < maxCpu; q++) {
				(function(qi) {
					var eff = ir.effective_affinity_list || ir.affinity_list;
					var isCur = sameCpuSet(eff, String(qi));
					quickRow.appendChild(el('button', {
						type: 'button',
						class: 'hnt-quick-cpu' + (isCur ? ' current' : ''),
						title: '点击将 IRQ ' + ir.irq + ' 立即绑定到 CPU ' + qi + '（单次生效，不改配置）',
						click: function() { self.bindSingleIrq(ir.irq, String(qi)); }
					}, [ 'C' + qi ]));
				})(q);
			}

			grid.appendChild(el('div', { class: 'hnt-irq-card' }, [
				el('div', { class: 'hnt-irq-card-top' }, [
					el('button', { type: 'button', class: 'hnt-irq-id', click: function() { self.openIrqModal(ir.irq); } }, [ 'IRQ ' + ir.irq ]),
					badge(h.label, h.cls)
				]),
				el('div', { class: 'hnt-irq-name', title: ir.desc, text: friendlyIrqName(ir) }),
				el('div', { class: 'hnt-irq-sub' }, [
					el('span', { class: 'hnt-mini-tag', text: cat.short }),
					(h.rules || []).length ? el('span', { class: 'hnt-muted-sm', text: '策略 → CPU ' + h.rules[0].cpus }) : el('span', { class: 'hnt-muted-sm', text: '未配置固定规则' })
				]),
				el('div', { class: 'hnt-dist-head' }, [
					el('span', { class: 'hnt-muted-sm', text: self.metricMode === 'rate' ? '实时各核速率' : '各核累计分布' }),
					el('strong', { class: 'hnt-mono-sm', text: (self.metricMode === 'rate' ? total.toFixed(1) + ' 次/s' : fmtNum(total) + ' 次') })
				]),
				bars,
				legend,
				el('div', { class: 'hnt-quick-bind-box' }, [
					el('span', { class: 'hnt-muted-sm', text: '临时绑定' }),
					quickRow
				])
			]));
		});
		host.appendChild(grid);
	},

	bindSingleIrq: function(irq, cpus) {
		var self = this;
		this.callAction(function() {
			return backendExec([ 'bind-irq', String(irq), cpus ]).then(function(res) {
				var r = res.result || {};
				if (r.write_ok && r.effective_match) {
					self.notify('IRQ ' + irq + ' 已成功绑定到 CPU ' + cpus, 'ok');
				} else if (r.write_ok) {
					self.notify('IRQ ' + irq + ' 已写入，但内核生效值仍为 ' + (r.effective_affinity_list || '(默认)') + '（驱动托管）', 'warn');
				} else {
					self.notify('IRQ ' + irq + ' 未能手动指定核心：该中断由系统统一调度，保持默认即可', 'warn');
				}
			});
		});
	},

	renderHeatmap: function(host, list, maxCpu) {
		var self = this;
		if (!list.length) { host.appendChild(this.emptyState('当前筛选条件下没有中断')); return; }
		// Determine per-cell values and maxima for coloring
		var rows = list.map(function(ir) {
			var vals = self.metricMode === 'rate' ? (self.computeIrRates(ir) || new Array(maxCpu).fill(0)) : (ir.counts || []);
			return { ir: ir, vals: vals, rowMax: Math.max.apply(null, vals.concat([1])) };
		});
		var globalMax = 1;
		rows.forEach(function(r) { r.vals.forEach(function(v) { if (v > globalMax) globalMax = v; }); });

		var switcher = el('div', { class: 'hnt-heat-tools' }, [
			el('div', { class: 'hnt-seg small' }, [
				el('button', { type: 'button', class: 'hnt-seg-btn' + (this.heatScale === 'row' ? ' active' : ''), click: function() { self.heatScale = 'row'; self.renderMonitor(); } }, [ '按每行强度着色' ]),
				el('button', { type: 'button', class: 'hnt-seg-btn' + (this.heatScale !== 'row' ? ' active' : ''), click: function() { self.heatScale = 'global'; self.renderMonitor(); } }, [ '全局强度对比' ])
			]),
			el('div', { class: 'hnt-heat-legend' }, [
				el('span', { class: 'hnt-muted-sm', text: '弱' }),
				el('span', { class: 'hnt-heat-grad' }),
				el('span', { class: 'hnt-muted-sm', text: '强' }),
				el('span', { class: 'hnt-heat-underline-key' }),
				el('span', { class: 'hnt-muted-sm', text: '底部彩线 = 当前生效绑定核心' })
			])
		]);

		var headCells = [ el('th', { class: 'hnt-heat-label-col', text: 'IRQ / 设备' }) ];
		for (var i = 0; i < maxCpu; i++) headCells.push(el('th', { class: 'hnt-heat-cpu-th' }, [
			el('span', { class: 'hnt-cpu-dot', style: { background: cpuPal(i).hex } }), ' CPU ' + i
		]));
		headCells.push(el('th', { text: '状态' }));

		var trs = rows.map(function(r) {
			var eff = r.ir.effective_affinity_list || r.ir.affinity_list;
			var effSet = parseCpuSet(eff, maxCpu);
			var tds = [ el('td', { class: 'hnt-heat-label-col' }, [
				el('button', { type: 'button', class: 'hnt-heat-irq-link', click: function() { self.openIrqModal(r.ir.irq); } }, [
					el('strong', { text: 'IRQ ' + r.ir.irq }),
					el('span', { class: 'hnt-heat-dev', text: friendlyIrqName(r.ir) })
				])
			]) ];
			for (var c = 0; c < maxCpu; c++) {
				var v = r.vals[c] || 0;
				var ratio = self.heatScale === 'row' ? (v / r.rowMax) : (v / globalMax);
				var alpha = (0.04 + Math.min(1, ratio) * 0.72).toFixed(3);
				var style = { background: 'rgba(' + cpuPal(c).rgb + ',' + alpha + ')' };
				if (effSet[c]) style.boxShadow = 'inset 0 -3px 0 ' + cpuPal(c).hex;
				tds.push(el('td', { class: 'hnt-heat-cell', style: style, title: friendlyIrqName(r.ir) + ' · CPU ' + c + '：' + (self.metricMode === 'rate' ? v.toFixed(2) + ' 次/秒' : v + ' 次') }, [
					el('span', { class: 'hnt-heat-num', text: v >= 1000 ? fmtNum(v) : (self.metricMode === 'rate' ? v.toFixed(1) : String(Math.round(v))) })
				]));
			}
			var h = self.irqHealthFor(r.ir);
			tds.push(el('td', {}, [ badge(h.label, h.cls) ]));
			return el('tr', {}, tds);
		});

		host.appendChild(switcher);
		host.appendChild(el('div', { class: 'hnt-heat-wrap' }, [
			el('table', { class: 'hnt-heat-table' }, [ el('thead', {}, [ el('tr', {}, headCells) ]), el('tbody', {}, trs) ])
		]));
	},

	renderTableView: function(host, list, maxCpu) {
		var self = this;
		if (!list.length) { host.appendChild(this.emptyState('当前筛选条件下没有中断')); return; }
		var rows = list.map(function(ir) {
			var h = self.irqHealthFor(ir);
			var rates = self.computeIrRates(ir);
			var sel = el('select', { class: 'hnt-select-sm', 'aria-label': '为 IRQ ' + ir.irq + ' 选择立即绑定核心' });
			[
				{ v: '', t: '选择目标 CPU…' },
				{ v: '0', t: 'CPU 0' }, { v: '1', t: 'CPU 1' }, { v: '2', t: 'CPU 2' }, { v: '3', t: 'CPU 3' },
				{ v: '1-3', t: 'CPU 1-3（避开 0）' },
				{ v: (function() { var s = {}; for (var k = 0; k < maxCpu; k++) s[k] = true; return formatCpuSet(s); })(), t: '全核均衡' }
			].forEach(function(o) { sel.appendChild(el('option', { value: o.v, text: o.t })); });
			sel.addEventListener('change', function() {
				if (sel.value) self.bindSingleIrq(ir.irq, sel.value);
			});

			return el('tr', {}, [
				el('td', {}, [ el('button', { type: 'button', class: 'hnt-irq-link', click: function() { self.openIrqModal(ir.irq); } }, [ 'IRQ ' + ir.irq ]) ]),
				el('td', {}, [
					el('div', { class: 'hnt-tbl-dev', text: friendlyIrqName(ir) }),
					el('div', { class: 'hnt-tbl-sub mono', text: deviceTail(ir) })
				]),
				el('td', {}, [ el('span', { class: 'hnt-mono-sm', text: ir.affinity_list || '-' }) ]),
				el('td', {}, [ el('span', { class: 'hnt-mono-sm', text: ir.effective_affinity_list || ir.affinity_list || '-' }) ]),
				el('td', { class: 'hnt-tbl-rate' }, [
					el('div', { class: 'hnt-mono-sm', text: (self.metricMode === 'rate' ? (rates ? rates.reduce(function(a, b) { return a + b; }, 0).toFixed(1) + ' /s' : '采样中') : fmtNum((ir.counts || []).reduce(function(a, b) { return a + b; }, 0))) })
				]),
				el('td', {}, [ badge(h.label, h.cls) ]),
				el('td', {}, [ sel ])
			]);
		});

		host.appendChild(el('div', { class: 'hnt-table-wrap' }, [
			el('table', { class: 'hnt-modern-table' }, [
				el('thead', {}, [ el('tr', {}, [
					el('th', { text: 'IRQ' }), el('th', { text: '设备' }), el('th', { text: '配置亲和性' }),
					el('th', { text: '生效亲和性' }), el('th', { text: self.metricMode === 'rate' ? '实时速率' : '累计中断' }),
					el('th', { text: '对齐状态' }), el('th', { text: '临时绑定' })
				]) ]),
				el('tbody', {}, rows)
			])
		]));
	},

	emptyState: function(text) {
		return el('div', { class: 'hnt-empty' }, [ icon('info', 22), el('div', { text: text }) ]);
	},

	openIrqModal: function(irqNum) {
		var self = this;
		var ir = (this.data.irqs || []).filter(function(x) { return x.irq === irqNum; })[0];
		if (!ir) return;
		var maxCpu = this.data.cpu_count || 4;
		var h = this.irqHealthFor(ir);
		var cat = classifyIrq(ir);
		var eff = ir.effective_affinity_list || ir.affinity_list;
		var bindTarget = eff || '0';

		var cpuGrid = el('div', { class: 'hnt-modal-cpu-grid' });
		for (var i = 0; i < maxCpu; i++) {
			var pal = cpuPal(i);
			cpuGrid.appendChild(el('div', { class: 'hnt-modal-cpu-stat' }, [
				el('div', { class: 'hnt-core-head' }, [
					el('span', { class: 'hnt-cpu-dot', style: { background: pal.hex } }),
					el('strong', { text: 'CPU ' + i })
				]),
				el('div', { class: 'hnt-modal-cpu-val', text: (ir.counts[i] || 0).toLocaleString() }),
				el('div', { class: 'hnt-muted-sm', text: '实时：' + (self.computeIrRates(ir) ? self.computeIrRates(ir)[i].toFixed(1) + ' 次/s' : '—') })
			]));
		}

		var pickBox = el('div');
		function drawPick() {
			clear(pickBox);
			pickBox.appendChild(cpuChipsRow(maxCpu, bindTarget, function(idx) {
				var set = parseCpuSet(bindTarget, maxCpu);
				if (set[idx] && Object.keys(set).length <= 1) return;
				if (set[idx]) delete set[idx]; else set[idx] = true;
				bindTarget = formatCpuSet(set);
				drawPick();
			}));
		}
		drawPick();

		var body = el('div', {}, [
			el('div', { class: 'hnt-irq-modal-tags' }, [
				badge(cat.short, 'info'), badge(h.label, h.cls),
				el('span', { class: 'hnt-muted-sm', text: '目标分组：' + ((h.rules || []).map(function(r) { return r.label; }).join('、') || '无') })
			]),
			el('div', { class: 'hnt-kv-grid' }, [
				el('div', {}, [ el('span', { class: 'hnt-muted-sm', text: '硬件中断描述' }), el('div', { class: 'mono hnt-kv-val', text: ir.desc || '-' }) ]),
				el('div', {}, [ el('span', { class: 'hnt-muted-sm', text: '亲和性掩码 / 当前配置 / 硬件生效' }), el('div', { class: 'mono hnt-kv-val', text: (ir.affinity || '-') + ' / ' + (ir.affinity_list || '-') + ' / ' + (ir.effective_affinity_list || '(未指定)') }) ])
			]),
			el('div', { class: 'hnt-modal-section-title', text: '各核心中断计数' }),
			cpuGrid,
			el('div', { class: 'hnt-modal-section-title', text: '临时调整此 IRQ（立即生效，不修改配置文件）' }),
			pickBox,
			el('p', { class: 'hnt-muted-sm', text: '提示：重启或驱动重载后恢复配置；如需持久生效，请在「设备亲和性分组」中修改对应分组的 CPU 并保存。' })
		]);

		this.openModal('IRQ ' + ir.irq + ' · ' + friendlyIrqName(ir), body, [
			this.makeButton('关闭', 'secondary', '', function() { self.closeModal(); }),
			this.makeButton('立即绑定选中核心', 'primary', 'zap', function() {
				var target = bindTarget;
				self.closeModal();
				self.bindSingleIrq(ir.irq, target);
			})
		]);
	},

	// ---------------- Sysctl & logs ----------------

	renderSysctlSection: function() {
		if (!this.sysctlHost || !this.data) return;
		clear(this.sysctlHost);
		var self = this;
		var d = this.data;
		var cfg = this.draft;

		var switchCards = el('div', { class: 'hnt-sysctl-switches' }, [
			el('div', { class: 'hnt-toggle-card' }, [
				el('div', {}, [
					el('div', { class: 'hnt-toggle-title', text: '网络收包分流' }),
					el('div', { class: 'hnt-muted-sm', text: '将网络收包软中断分发到多个 CPU 核心处理，提升 5G 高并发转发吞吐' })
				]),
				toggleSwitch(cfg.packet_steering, function(v) {
					cfg.packet_steering = v; self.formDirty = true; self.renderAll();
				})
			]),
			el('div', { class: 'hnt-toggle-card' }, [
				el('div', {}, [
					el('div', { class: 'hnt-toggle-title', text: '网络稳定性参数' }),
					el('div', { class: 'hnt-muted-sm', text: '调整收包队列、SYN 半连接队列及 TCP 连接回收超时参数' })
				]),
				toggleSwitch(cfg.sysctl_enabled, function(v) {
					cfg.sysctl_enabled = v; self.formDirty = true; self.renderAll();
				})
			])
		]);

		var items = (d.sysctls || []).map(function(it) {
			var info = SYSCTL_INFO[it.name] || { title: it.name, unit: '', hint: '' };
			return el('div', { class: 'hnt-sysctl-tile' }, [
				el('div', { class: 'hnt-sysctl-title', text: info.title }),
				el('div', { class: 'hnt-sysctl-val' }, [
					el('strong', { text: it.value }),
					info.unit ? el('span', { class: 'hnt-sysctl-unit', text: info.unit }) : null
				]),
				el('div', { class: 'hnt-sysctl-hint', text: info.hint }),
				el('div', { class: 'mono hnt-sysctl-key', text: it.name })
			]);
		});

		this.sysctlHost.appendChild(switchCards);
		this.sysctlHost.appendChild(el('div', { class: 'hnt-sysctl-grid' }, items.length ? items : [ this.emptyState('参数调优已停用或未加载配置文件') ]));
	},

	renderLogs: function() {
		if (!this.logHost || !this.data) return;
		clear(this.logHost);
		var logs = this.data.recent_logs || [];
		if (!logs.length) {
			this.logHost.appendChild(this.emptyState('暂无运行记录（执行一次调优后会自动生成）'));
			return;
		}
		var list = el('div', { class: 'hnt-log-list' });
		logs.slice().reverse().forEach(function(line) {
			var m = line.match(/^([A-Za-z]+\s+\d+\s+[\d:]+)\s+(\S+)\s+(.*)$/);
			var msg = m ? m[3] : line;
			msg = msg.replace(/^h5000m-net-tune(?:\[\d+\])?:\s*/, '');
			if (/Applied IRQ affinity \+ packet steering \+ TCP sysctl stability tune/.test(msg)) {
				msg = '已完成中断分配与网络稳定性调优';
			}
			list.appendChild(el('div', { class: 'hnt-log-row' }, [
				el('span', { class: 'hnt-log-time', text: m ? m[1] : '' }),
				el('div', { class: 'hnt-log-msg', text: msg })
			]));
		});
		this.logHost.appendChild(list);
	},

	// ---------------- Apply report modal & sticky bar ----------------

	friendlyWriteReason: function(w) {
		var e = String(w.error || '');
		if (/Operation not permitted|EPERM|Permission denied|EACCES/i.test(e)) {
			return '系统驱动已接管该中断的核心分配，不支持外部指定；保持当前设置即可正常运行。';
		}
		return '该中断暂不支持外部调整，保持系统自动调度即可。';
	},

	showApplyReport: function(rep) {
		var self = this;
		var rules = rep.rules || [];
		var okWrites = 0, effMatches = 0, totalResults = 0;
		rules.forEach(function(r) {
			(r.results || []).forEach(function(w) {
				totalResults++;
				if (w.write_ok) okWrites++;
				if (w.effective_match) effMatches++;
			});
		});
		var cmdFails = (rep.steering || []).concat(rep.sysctl || []).filter(function(c) { return !c.success; }).length;
		var tone = cmdFails > 0 || okWrites < totalResults ? 'warn' : 'ok';

		var banner = el('div', { class: 'hnt-report-banner ' + tone }, [
			icon(tone === 'ok' ? 'check' : 'alert', 22),
			el('div', {}, [
				el('div', { class: 'hnt-report-title', text: tone === 'ok' ? '调优策略已应用并全部生效' : '调优已应用，部分中断由系统统一调度' }),
				el('div', { class: 'hnt-muted-sm', text: '执行时间：' + new Date((rep.unix_time || 0) * 1000).toLocaleString() + ' · 写入成功 ' + okWrites + '/' + totalResults + ' · 完全对齐 ' + effMatches + '/' + totalResults })
			])
		]);

		var ruleBlocks = rules.map(function(r) {
			var results = r.results || [];
			var effOk = results.filter(function(w) { return w.effective_match; }).length;
			return el('div', { class: 'hnt-report-rule' }, [
				el('div', { class: 'hnt-report-rule-head' }, [
					el('strong', { text: (catalogForPattern(r.pattern) || {}).title || r.label || r.pattern }),
					el('span', { class: 'hnt-muted-sm', text: ' → CPU ' + r.target_cpus + ' · 命中 ' + (r.matched_irqs || []).join(', ') })
				]),
				results.length ? el('div', { class: 'hnt-report-items' }, results.map(function(w) {
					var good = w.effective_match;
					return el('div', { class: 'hnt-report-item' }, [
						icon(good ? 'check' : 'info', 15),
						el('div', {}, [
							el('div', { class: 'hnt-report-item-title', text: 'IRQ ' + w.irq + (good ? '：已按所选核心运行' : (w.write_ok ? '：已保存目标设置，当前由系统自动调度' : '：当前系统不支持手动调整此项')) }),
							!good ? el('div', { class: 'hnt-muted-sm', text: self.friendlyWriteReason(w) + (w.effective_affinity_list ? ' 当前运行核心：CPU ' + w.effective_affinity_list : '') }) : null
						])
					]);
				})) : el('div', { class: 'hnt-muted-sm', text: '此分组未命中任何中断' })
			]);
		});

		var steps = [];
		(rep.steering || []).forEach(function(s) {
			steps.push(el('div', { class: 'hnt-step-chip ' + (s.success ? 'ok' : 'err') }, [
				icon(s.success ? 'check' : 'close', 13), '数据包转向：' + (s.success ? '已更新' : '未更新')
			]));
		});
		var sysSteps = rep.sysctl || [];
		if (sysSteps.length) {
			var sysOk = sysSteps.every(function(s) { return s.success; });
			steps.push(el('div', { class: 'hnt-step-chip ' + (sysOk ? 'ok' : 'err') }, [
				icon(sysOk ? 'check' : 'close', 13), 'TCP 稳定参数：' + (sysOk ? '已应用 ' + sysSteps.length + ' 项' : '部分未应用')
			]));
		}

		var body = el('div', {}, [
			banner,
			ruleBlocks,
			el('div', { class: 'hnt-modal-section-title', text: '网络与稳定性参数执行结果' }),
			el('div', { class: 'hnt-step-wrap' }, steps.length ? steps : [ el('span', { class: 'hnt-muted-sm', text: '无额外步骤' }) ])
		]);
		this.openModal('策略执行报告', body, [
			this.makeButton('完成', 'primary', 'check', function() { self.closeModal(); })
		]);
	},

	renderStickyBar: function() {
		if (!this.stickyBar) return;
		clear(this.stickyBar);
		var self = this;
		var dirty = this.formDirty;
		this.stickyBar.className = 'hnt-actionbar' + (dirty ? ' dirty' : '');

		var info = dirty
			? el('div', { class: 'hnt-actionbar-info' }, [
				el('span', { class: 'hnt-dirty-dot' }),
				el('div', {}, [
					el('div', { class: 'hnt-actionbar-title', text: '有尚未保存的修改' }),
					el('div', { class: 'hnt-muted-sm', text: '预览已更新，写入设备后才会在内核与开机脚本中生效' })
				])
			])
			: el('div', { class: 'hnt-actionbar-info' }, [
				el('span', { class: 'hnt-ok-dot' }),
				el('div', {}, [
					el('div', { class: 'hnt-actionbar-title', text: this.busy ? '正在执行操作，请稍候…' : '配置已同步 · 开机自启已启用' }),
					el('div', { class: 'hnt-muted-sm', text: '每次开机将自动应用已保存的调优方案' })
				])
			]);

		var buttons = el('div', { class: 'hnt-actionbar-btns' }, [
			dirty ? this.makeButton('放弃更改', 'ghost', '', function() {
				self.draft = deepCopy(self.data.config);
				self.formDirty = false;
				self.renderAll();
			}) : null,
			dirty ? this.makeButton('仅保存配置', 'secondary', '', function() { self.saveDraft(false); }) : null,
			dirty
				? this.makeButton(this.busy ? '执行中…' : '保存并应用', 'primary lg', 'zap', function() { self.saveDraft(true); })
				: this.makeButton(this.busy ? '执行中…' : '立即执行当前策略', 'primary', 'zap', function() {
					self.callAction(function() {
						return backendExec([ 'apply' ]).then(function(rep) { self.showApplyReport(rep); return rep; });
					}, '正在应用已保存的调优策略…');
				})
		]);
		buttons.querySelectorAll('button').forEach(function(b) { b.disabled = !!self.busy; });

		this.stickyBar.appendChild(info);
		this.stickyBar.appendChild(buttons);
	},

	render: function(loadRes) {
		var self = this;
		this.ensureCss();
		this.busy = false;
		this.sampling = false;
		this.formDirty = false;
		this.viewMode = 'cards';
		this.metricMode = 'total';
		this.heatScale = 'row';
		this.irqFilterMode = 'all';
		this.cpuFocus = null;
		this.refreshSec = 5;
		this.rates = null;

		if (!loadRes || !loadRes.ok) {
			return el('div', { class: 'hnt-app' }, [
				el('div', { class: 'hnt-report-banner err' }, [
					icon('alert', 22),
					el('div', {}, [
						el('div', { class: 'hnt-report-title', text: '无法加载后端服务' }),
						el('div', { text: (loadRes && loadRes.error) || '未知错误' })
					])
				])
			]);
		}

		this.data = loadRes.data;
		this.draft = deepCopy(loadRes.data.config);

		this.overviewHost = el('div');
		this.presetHost = el('div');
		this.rulesHost = el('div');
		this.monitorHost = el('div');
		this.sysctlHost = el('div');
		this.logHost = el('div');
		this.stickyBar = el('div');
		this.toastHost = el('div', { class: 'hnt-toast-host' });

		this.rootEl = el('div', { class: 'hnt-app' }, [
			el('div', { class: 'hnt-hero' }, [
				el('div', { class: 'hnt-hero-left' }, [
					el('div', { class: 'hnt-hero-logo' }, [ icon('cpu', 26) ]),
					el('div', {}, [
						el('div', { class: 'hnt-hero-eyebrow', text: 'H5000M 智能网络调优' }),
						el('div', { class: 'hnt-hero-title', role: 'heading', 'aria-level': '2', text: '中断亲和性与网络调优' }),
						el('p', { class: 'hnt-hero-sub', text: '点选场景方案或核心按钮即可调整 5G 模组、Wi-Fi 与网口中断分布，无需手写规则' })
					])
				]),
				el('div', { class: 'hnt-hero-meta' }, [
					badge('开机自动生效', 'ok'),
					badge('实时状态监控', 'info')
				])
			]),
			this.stickyBar,
			el('section', { class: 'hnt-section' }, [ this.overviewHost ]),
			el('section', { class: 'hnt-section' }, [
				el('div', { class: 'hnt-section-head' }, [
					el('div', {}, [
						el('h3', { class: 'hnt-section-title', text: '场景方案（一键预设）' }),
						el('div', { class: 'hnt-muted-sm', text: '每张卡片展示「5G / Wi-Fi / 有线网口 / 存储」到 4 个 CPU 核心的映射关系' })
					])
				]),
				this.presetHost
			]),
			el('section', { class: 'hnt-section' }, [
				el('div', { class: 'hnt-section-head' }, [
					el('div', {}, [
						el('h3', { class: 'hnt-section-title', text: '设备亲和性分组' }),
						el('div', { class: 'hnt-muted-sm', text: '点击彩色 CPU 按钮多选目标核心；「立即下发此分组」可只调整该设备而不影响其他参数' })
					])
				]),
				this.rulesHost
			]),
			el('section', { class: 'hnt-section' }, [
				el('div', { class: 'hnt-section-head' }, [
					el('div', {}, [
						el('h3', { class: 'hnt-section-title', text: '实时中断监控与分布' }),
						el('div', { class: 'hnt-muted-sm', text: '支持设备卡片、CPU 热力矩阵与对照表三种可视化视图，以及实时速率采样' })
					])
				]),
				this.monitorHost
			]),
			el('div', { class: 'hnt-bottom-grid' }, [
				el('section', { class: 'hnt-section hnt-plain' }, [
					el('h3', { class: 'hnt-section-title', text: '网络与稳定性参数' }),
					this.sysctlHost
				]),
				el('section', { class: 'hnt-section hnt-plain' }, [
					el('div', { class: 'hnt-section-head' }, [
						el('h3', { class: 'hnt-section-title', text: '最近运行日志' }),
						el('button', { type: 'button', class: 'hnt-link-btn', click: function() { self.refreshData(false).then(function() { self.renderLogs(); }); } }, [ '刷新日志' ])
					]),
					this.logHost
				])
			]),
			this.toastHost
		]);

		this.renderAll();

		this.setRefreshSec(5);

		return this.rootEl;
	}
});
