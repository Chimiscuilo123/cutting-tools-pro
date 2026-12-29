/*
 * Utilidades compartidas de interfaz: avisos, escapado y formato.
 */
(function (global) {
	'use strict';

	var timer = null;

	var UI = {
		esc: function (s) {
			return String(s == null ? '' : s)
				.replace(/&/g, '&amp;')
				.replace(/</g, '&lt;')
				.replace(/>/g, '&gt;')
				.replace(/"/g, '&quot;');
		},

		norm: function (s) {
			return String(s || '').toLowerCase().replace(/[\u0300-\u036f]/g, '');
		},

		hexToRgba: function (hex, alpha) {
			var h = String(hex || '').replace('#', '');
			if (h.length === 3) {
				h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
			}
			var n = parseInt(h, 16);
			if (isNaN(n)) {
				n = 0x2d8ceb;
			}
			return 'rgba(' + ((n >> 16) & 255) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + alpha + ')';
		},

		/** Número con separadores y decimales recortados. */
		num: function (v, dec) {
			var n = Number(v);
			if (!isFinite(n)) {
				return '—';
			}
			var d = dec == null ? 1 : dec;
			var s = n.toFixed(d);
			if (d > 0) {
				s = s.replace(/\.?0+$/, '');
			}
			return s;
		},

		kilo: function (v) {
			var n = Number(v) || 0;
			if (n >= 1000) {
				return (n / 1000).toFixed(n >= 10000 ? 0 : 1).replace(/\.0$/, '') + 'k';
			}
			return String(Math.round(n));
		},

		toast: function (kind, title, body) {
			var el = document.getElementById('toast');
			if (!el) {
				return;
			}
			if (global.I18N) {
				title = global.I18N.t(title);
				if (body) { body = global.I18N.t(body); }
			}
			el.className = 'toast ' + (kind || 'info') + ' show';
			el.innerHTML = '<span class="t-title">' + UI.esc(title) + '</span>' +
				(body ? '<span class="t-body">' + UI.esc(body) + '</span>' : '');
			clearTimeout(timer);
			timer = setTimeout(function () {
				el.className = 'toast ' + (kind || 'info');
			}, 4200);
		}
	};

	global.UI = UI;

	if (typeof module !== 'undefined' && module.exports) {
		module.exports = UI;
	}
})(typeof window !== 'undefined' ? window : globalThis);
