'use strict';
'require view';
'require fs';
'require ui';

// Pure-JS LuCI view for luci-app-h5000m-net-tune.
// Backend contract: Rust/Tokio binary /usr/sbin/h5000m-net-tune invoked via
// LuCI fs.exec (ubus file.exec, authorized by rpcd ACL). No Lua controllers,
// no templates and no Lua script endpoints are used anywhere.

var BACKEND_BIN = '/usr/sbin/h5000m-net-tune';
var CSS_URL = '/luci-static/resources/h5000m-net-tune/net-tune.css';

function el(tag, attrs, children) {
	var node = document.createElement(tag);
	attrs = attrs || {};
	Object.keys(attrs).forEach(function(k) {
		var v = attrs[k];
		if (k === 'class') node.className = v;
		else if (k === 'text') node.textContent = v;
		else if (k === 'checked') node.checked = !!v;
		else if (k === 'value') node.value = (v === undefined || v === null) ? '' : String(v);
		else if (k === 'disabled') node.disabled = !!v;
		else if (k.indexOf('on') === 0 && typeof v === 'function') {
			node.addEventListener(k.substring(2), v);
		} else {
			node.setAttribute(k, v);
		}
	});
	(children || []).forEach(function(c) {
		if (c === null || c === undefined) return;
		node.appendChild(typeof c === 'string' ? document.createTextNode(c) : c);
	});
	return node;
}

function btn(label, cls, onClick, disabled) {
	return el('button', {
		class: 'cbi-button ' + (cls || 'cbi-button-action'),
		type: 'button',
		text: label,
		click: onClick,
		disabled: !!disabled
	});
}

function deepCopy(obj) {
	return JSON.parse(JSON.stringify(obj));
}

function backendExec(args) {
	return fs.exec(BACKEND_BIN, args).then(function(res) {
		var raw = ((res && res.stdout) || '').trim();
		var data = null;
		try {
			data = JSON.parse(raw);
		} catch (e) {
			throw new Error('后端返回非 JSON 数据（退出码 ' + (res && res.code) + '）：' + raw.slice(0, 300));
		}
		if (data && data.ok === false && data.error) {
			throw new Error(String(data.error));
		}
		return data;
	}).catch(function(err) {
		if (err instanceof Error) throw err;
		var msg = (err && (err.stderr || err.stdout)) || String(err);
		throw new Error('调用后端失败：' + String(msg).slice(0, 300));
	});
}

function badge(text, level) {
	return el('span', { class: 'hnt-badge ' + (level || ''), text: text });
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
		if (document.querySelector('link[data-h5000m-net-tune]')) return;
		document.head.appendChild(el('link', {
			rel: 'stylesheet',
			href: CSS_URL,
			'data-h5000m-net-tune': '1'
		}));
	},

	callApi: function(args) {
		var self = this;
		this.busy = true;
		return backendExec(args).then(function(data) {
			return self.refreshData(false).then(function() { return data; });
		}).finally(function() {
			self.busy = false;
		});
	},

	refreshData: function(rebuildRules) {
		var self = this;
		return backendExec([ 'status' ]).then(function(data) {
			self.data = data;
			if (!self.formDirty || rebuildRules) {
				self.draft = deepCopy(data.config);
				self.renderGlobalControls();
				self.renderRulesTable();
				self.formDirty = false;
			}
			self.renderBadges();
			self.renderIrqTable();
			self.renderSysctls();
			self.renderLogs();
			return data;
		}).catch(function(err) {
			self.showAlert('刷新状态失败：' + (err.message || err), 'err');
		});
	},

	showAlert: function(msg, level) {
		if (!this.alertBox) return;
		this.alertBox.className = 'hnt-alert ' + (level || 'ok');
		this.alertBox.textContent = msg;
		this.alertBox.style.display = 'block';
	},

	renderGlobalControls: function() {
		var self = this;
		var c = this.draft;
		if (!c || !this.globalHost) return;
		while (this.globalHost.firstChild) this.globalHost.removeChild(this.globalHost.firstChild);

		var ps = el('input', {
			type: 'checkbox', checked: c.packet_steering,
			change: function(ev) { self.draft.packet_steering = ev.target.checked; self.formDirty = true; }
		});
		var sysOn = el('input', {
			type: 'checkbox', checked: c.sysctl_enabled,
			change: function(ev) { self.draft.sysctl_enabled = ev.target.checked; self.formDirty = true; }
		});
		var sysFile = el('input', {
			type: 'text', value: c.sysctl_file,
			'input': function(ev) { self.draft.sysctl_file = ev.target.value; self.formDirty = true; }
		});
		var tag = el('input', {
			type: 'text', value: c.log_tag,
			'input': function(ev) { self.draft.log_tag = ev.target.value; self.formDirty = true; }
		});

		this.globalHost.appendChild(el('div', { class: 'hnt-grid' }, [
			el('label', { class: 'hnt-kv' }, [ ps, ' 启用原生 packet steering（network.globals.packet_steering = 1 并 reload）' ]),
			el('label', { class: 'hnt-kv' }, [ sysOn, ' 应用 sysctl 稳定性参数（等价 sysctl -p）' ]),
			el('div', { class: 'hnt-kv' }, [ el('b', { text: 'sysctl 文件：' }), sysFile ]),
			el('div', { class: 'hnt-kv' }, [ el('b', { text: 'syslog tag：' }), tag ])
		]));
	},

	renderRulesTable: function() {
		var self = this;
		if (!this.rulesHost || !this.draft) return;
		while (this.rulesHost.firstChild) this.rulesHost.removeChild(this.rulesHost.firstChild);

		var rows = (this.draft.rules || []).map(function(rule, idx) {
			return el('tr', {}, [
				el('td', {}, [ el('input', {
					type: 'checkbox', checked: rule.enabled,
					change: function(ev) { rule.enabled = ev.target.checked; self.formDirty = true; }
				}) ]),
				el('td', {}, [ el('input', {
					type: 'text', value: rule.label, placeholder: '规则名称',
					'input': function(ev) { rule.label = ev.target.value; self.formDirty = true; }
				}) ]),
				el('td', {}, [ el('input', {
					type: 'text', class: 'hnt-mono', value: rule.pattern, placeholder: '如 mt7996e',
					'input': function(ev) { rule.pattern = ev.target.value; self.formDirty = true; self.renderIrqTable(); }
				}) ]),
				el('td', {}, [ el('input', {
					type: 'text', class: 'hnt-mono', value: rule.cpus, placeholder: '如 1 或 0-3',
					'input': function(ev) { rule.cpus = ev.target.value; self.formDirty = true; }
				}) ]),
				el('td', { class: 'hnt-num' }, [ String(self.countMatches(rule.pattern)) ]),
				el('td', {}, [ btn('删除', 'cbi-button-remove', function() {
					self.draft.rules.splice(idx, 1);
					self.formDirty = true;
					self.renderRulesTable();
					self.renderIrqTable();
				}) ])
			]);
		});

		var table = el('table', { class: 'hnt-table' }, [
			el('thead', {}, [ el('tr', {}, [
				el('th', { text: '启用' }),
				el('th', { text: '名称' }),
				el('th', { text: '匹配正则（匹配 /proc/interrupts 整行）' }),
				el('th', { text: '绑定 CPU 列表' }),
				el('th', { text: '命中数', style: 'text-align:right' }),
				el('th', { text: '操作' })
			]) ]),
			el('tbody', {}, rows)
		]);

		this.rulesHost.appendChild(el('div', { class: 'hnt-table-scroll' }, [ table ]));
		this.rulesHost.appendChild(el('div', { class: 'hnt-btn-row' }, [
			btn('+ 新增规则', 'cbi-button-add', function() {
				self.draft.rules.push({ enabled: true, label: 'New Rule', pattern: 'pattern', cpus: '1' });
				self.formDirty = true;
				self.renderRulesTable();
			}),
			el('span', { class: 'hnt-muted', text: 'CPU 列表语法：如 2、0-3、0,2（写入 /proc/irq/N/smp_affinity_list）' })
		]));
	},

	// Client-side preview of rule hits, mirroring backend regex match on raw line.
	countMatches: function(pattern) {
		if (!this.data || !pattern) return 0;
		var re = null;
		try { re = new RegExp(pattern); } catch (e) { re = null; }
		return (this.data.irqs || []).filter(function(ir) {
			return re ? re.test(ir.raw) : ir.raw.indexOf(pattern) !== -1;
		}).length;
	},

	renderBadges: function() {
		if (!this.badgesHost || !this.data) return;
		while (this.badgesHost.firstChild) this.badgesHost.removeChild(this.badgesHost.firstChild);
		var d = this.data;
		var psVal = (d.packet_steering_uci || '').trim();
		this.badgesHost.appendChild(badge('CPU：' + d.cpu_count + ' 核（' + (d.cpu_model || '') + '）', ''));
		this.badgesHost.appendChild(badge('packet_steering：' + (psVal || '(未设置)'), psVal === '1' ? 'ok' : 'warn'));
		this.badgesHost.appendChild(badge('sysctl 文件' + (d.sysctl_file_exists ? '存在' : '不存在'), d.sysctl_file_exists ? 'ok' : 'warn'));
		this.badgesHost.appendChild(badge('配置来源：' + d.config_source, d.config_source === 'uci' ? 'ok' : 'warn'));
	},

	renderSysctls: function() {
		if (!this.sysctlHost || !this.data) return;
		while (this.sysctlHost.firstChild) this.sysctlHost.removeChild(this.sysctlHost.firstChild);
		var items = this.data.sysctls || [];
		if (!items.length) {
			this.sysctlHost.appendChild(el('div', { class: 'hnt-muted', text: '未读取到 sysctl 项（检查文件路径或 sysctl_enabled 开关）。' }));
			return;
		}
		this.sysctlHost.appendChild(el('table', { class: 'hnt-table' }, [
			el('thead', {}, [ el('tr', {}, [ el('th', { text: '参数名' }), el('th', { text: '当前值' }) ]) ]),
			el('tbody', {}, items.map(function(it) {
				return el('tr', {}, [
					el('td', { class: 'hnt-mono', text: it.name }),
					el('td', { class: 'hnt-mono', text: it.value })
				]);
			}))
		]));
	},

	renderIrqTable: function() {
		var self = this;
		if (!this.irqHost || !this.data) return;
		while (this.irqHost.firstChild) this.irqHost.removeChild(this.irqHost.firstChild);
		var filter = (this.irqFilter || '').toLowerCase();
		var list = (this.data.irqs || []).filter(function(ir) {
			if (!filter) return true;
			return (String(ir.irq) + ' ' + ir.desc + ' ' + ir.matched_rules.join(' ')).toLowerCase().indexOf(filter) !== -1;
		});

		var rows = list.map(function(ir) {
			var bindInput = el('input', { type: 'text', class: 'hnt-mono', value: ir.affinity_list || '' });
			var bindBtn = btn('绑定', 'cbi-button-action', function() {
				var cpus = bindInput.value.trim();
				if (!cpus) { self.showAlert('请输入 CPU 列表', 'warn'); return; }
				self.busy = true;
				backendExec([ 'bind-irq', String(ir.irq), cpus ]).then(function(res) {
					self.busy = false;
					var r = res.result || {};
					var msg = 'IRQ ' + ir.irq + ' 目标 ' + cpus +
						'\n写入成功：' + (r.write_ok ? '是' : '否') +
						'\nsmp_affinity_list：' + r.smp_affinity_list +
						'\neffective_affinity_list：' + (r.effective_affinity_list || '(空)') +
						(r.effective_match ? '' : '\n警告：effective 亲和性与目标不一致（内核/驱动可能拒绝或重置该 MSI 中断绑定）。');
					self.showAlert(msg, r.effective_match ? 'ok' : (r.write_ok ? 'warn' : 'err'));
					self.refreshData(false);
				}).catch(function(e) {
					self.busy = false;
					self.showAlert(String(e.message || e), 'err');
				});
			});
			return el('tr', {}, [
				el('td', { class: 'hnt-num hnt-mono', text: String(ir.irq) }),
				el('td', { class: 'hnt-mono', text: ir.desc }),
				el('td', {}, ir.matched_rules.map(function(m) { return el('span', { class: 'hnt-pill', text: m }); })),
				el('td', { class: 'hnt-mono', text: ir.affinity_list || '-' }),
				el('td', { class: 'hnt-mono', text: ir.effective_affinity_list || '(空)' }),
				el('td', { class: 'hnt-mono', text: (ir.counts || []).join(' / ') }),
				el('td', {}, [ el('div', { class: 'hnt-bind-box' }, [ bindInput, bindBtn ]) ])
			]);
		});

		this.irqHost.appendChild(el('div', { class: 'hnt-table-scroll' }, [
			el('table', { class: 'hnt-table' }, [
				el('thead', {}, [ el('tr', {}, [
					el('th', { text: 'IRQ' }),
					el('th', { text: '设备 / 描述' }),
					el('th', { text: '命中规则' }),
					el('th', { text: 'smp_affinity_list' }),
					el('th', { text: 'effective_affinity' }),
					el('th', { text: '各 CPU 计数' }),
					el('th', { text: '手动绑定（立即生效，不改配置）' })
				]) ]),
				el('tbody', {}, rows)
			])
		]));
	},

	renderLogs: function() {
		if (!this.logHost || !this.data) return;
		this.logHost.textContent = (this.data.recent_logs && this.data.recent_logs.length)
			? this.data.recent_logs.join('\n')
			: '暂无该插件的 syslog 记录。';
	},

	renderApplyReport: function(rep) {
		var lines = [ '应用完成时间：' + new Date(rep.unix_time * 1000).toLocaleString() ];
		(rep.rules || []).forEach(function(r) {
			var okCnt = (r.results || []).filter(function(w) { return w.write_ok; }).length;
			var effOkCnt = (r.results || []).filter(function(w) { return w.effective_match; }).length;
			lines.push('规则 [' + (r.label || r.pattern) + '] → 目标 CPU ' + r.target_cpus +
				'：命中 IRQ [' + (r.matched_irqs || []).join(', ') + ']，写入成功 ' + okCnt + ' 个，effective 生效 ' + effOkCnt + ' 个');
			(r.results || []).forEach(function(w) {
				if (!w.effective_match) {
					lines.push('   - IRQ ' + w.irq + ' 异常：write_ok=' + w.write_ok +
						'，smp=' + w.smp_affinity_list + '，effective=' + (w.effective_affinity_list || '(空)') +
						(w.error ? '，错误：' + w.error : ''));
				}
			});
		});
		(rep.steering || []).forEach(function(s) {
			lines.push('steering 步骤 ' + s.name + '：' + (s.success ? 'OK' : '失败') + (s.detail ? ' (' + s.detail + ')' : ''));
		});
		(rep.sysctl || []).forEach(function(s) {
			lines.push('sysctl 步骤 ' + s.name + '：' + (s.success ? 'OK' : '失败') + (s.detail ? ' (' + s.detail + ')' : ''));
		});
		if (rep.logger) {
			lines.push('syslog 记录：' + (rep.logger.success ? 'OK (' + rep.logger.name + ')' : '失败'));
		}
		return lines.join('\n');
	},

	saveConfig: function(thenApply) {
		var self = this;
		var c = deepCopy(this.draft);
		c.sysctl_file = String(c.sysctl_file || '').trim();
		c.log_tag = String(c.log_tag || '').trim();
		return this.callApi([ 'set-config', JSON.stringify(c) ]).then(function() {
			self.formDirty = false;
			self.showAlert('配置已保存到 UCI /etc/config/h5000m_net_tune。', 'ok');
			if (thenApply) {
				return backendExec([ 'apply' ]).then(function(rep) {
					return self.refreshData(false).then(function() {
						self.showAlert(self.renderApplyReport(rep), rep.ok ? 'ok' : 'warn');
					});
				});
			}
			return null;
		}).catch(function(err) {
			self.showAlert('操作失败：' + (err.message || err), 'err');
		});
	},

	render: function(loadRes) {
		var self = this;
		this.ensureCss();
		this.busy = false;
		this.formDirty = false;
		this.irqFilter = '';
		this.autoRefresh = false;

		if (!loadRes || !loadRes.ok) {
			return el('div', { class: 'hnt-wrap' }, [
				el('h2', { text: '中断亲和性与网络调优（H5000M）' }),
				el('div', { class: 'hnt-alert err', text: '无法加载后端状态：' + ((loadRes && loadRes.error) || '未知错误') +
					'\n请确认已安装 /usr/sbin/h5000m-net-tune 并已重启 rpcd 使 ACL 生效。' })
			]);
		}

		this.data = loadRes.data;
		this.draft = deepCopy(loadRes.data.config);

		this.alertBox = el('div', { class: 'hnt-alert ok', style: 'display:none;' });
		this.badgesHost = el('div', { class: 'hnt-badges' });
		this.globalHost = el('div');
		this.rulesHost = el('div');
		this.sysctlHost = el('div');
		this.logHost = el('div', { class: 'hnt-pre' });
		this.irqHost = el('div');

		var filterInput = el('input', {
			type: 'text', class: 'hnt-filter', placeholder: '按 IRQ / 设备名 / 规则过滤…',
			'input': function(ev) { self.irqFilter = ev.target.value; self.renderIrqTable(); }
		});
		var autoCb = el('input', {
			type: 'checkbox',
			change: function(ev) { self.autoRefresh = ev.target.checked; }
		});

		this.rootEl = el('div', { class: 'hnt-wrap' }, [
			el('h2', { text: '中断亲和性与网络调优（H5000M）' }),
			el('div', { class: 'hnt-muted', text: '对应原 h5000m-net-tune 插件：IRQ CPU 亲和性绑定 + 原生 packet steering + TCP sysctl 稳定性调优。开机 START=30 自动执行。' }),
			this.alertBox,
			this.badgesHost,
			el('div', { class: 'hnt-toolbar' }, [
				btn('立即应用（按已保存配置）', 'cbi-button-action', function() {
					self.busy = true;
					backendExec([ 'apply' ]).then(function(rep) {
						return self.refreshData(false).then(function() {
							self.busy = false;
							self.showAlert(self.renderApplyReport(rep), rep.ok ? 'ok' : 'warn');
						});
					}).catch(function(e) {
						self.busy = false;
						self.showAlert(String(e.message || e), 'err');
					});
				}),
				btn('保存并应用', 'cbi-button-action', function() { self.saveConfig(true); }),
				btn('仅保存配置', 'cbi-button-save', function() { self.saveConfig(false); }),
				btn('恢复默认策略', 'cbi-button-reset', function() {
					if (!window.confirm('确认将规则与开关恢复为原插件默认策略？（保存后生效）')) return;
					self.draft = deepCopy(self.data.default_config);
					self.formDirty = true;
					self.renderGlobalControls();
					self.renderRulesTable();
					self.renderIrqTable();
					self.showAlert('已载入默认策略，请点击“保存并应用”或“仅保存配置”使其生效。', 'warn');
				}),
				el('span', { class: 'hnt-spacer' }),
				btn('刷新状态', 'cbi-button-neutral', function() {
					self.formDirty = false;
					self.refreshData(true);
				})
			]),

			el('div', { class: 'hnt-card' }, [
				el('h3', { text: '全局选项' }),
				this.globalHost
			]),

			el('div', { class: 'hnt-card' }, [
				el('h3', { text: 'IRQ 亲和性规则（与原 set_irq_cpu 一致：正则匹配 /proc/interrupts）' }),
				this.rulesHost
			]),

			el('div', { class: 'hnt-card' }, [
				el('h3', { text: 'sysctl 当前值（Rust 原生读取 /proc/sys）' }),
				this.sysctlHost
			]),

			el('div', { class: 'hnt-card' }, [
				el('h3', { text: '实时 IRQ 与 CPU 亲和性状态' }),
				el('div', { style: 'display:flex;align-items:center;gap:12px;flex-wrap:wrap;' }, [
					filterInput,
					el('label', { class: 'hnt-kv' }, [ autoCb, ' 每 5 秒自动刷新（仅刷新状态区，不覆盖编辑中的表单）' ])
				]),
				this.irqHost
			]),

			el('div', { class: 'hnt-card' }, [
				el('h3', { text: '插件日志（logread）' }),
				this.logHost
			])
		]);

		this.renderGlobalControls();
		this.renderRulesTable();
		this.renderBadges();
		this.renderSysctls();
		this.renderIrqTable();
		this.renderLogs();

		this._timer = window.setInterval(function() {
			if (!self.rootEl || !document.documentElement.contains(self.rootEl)) {
				window.clearInterval(self._timer);
				self._timer = null;
				return;
			}
			if (self.autoRefresh && !self.busy) {
				self.refreshData(false);
			}
		}, 5000);

		return this.rootEl;
	}
});
