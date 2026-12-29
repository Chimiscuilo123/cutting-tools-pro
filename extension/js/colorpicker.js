/*
 * Selector de color interactivo del panel.
 * Cuadrado saturación/brillo, barra de matiz, campos HEX y RGB, cuentagotas
 * (EyeDropper del navegador cuando existe) y muestras rápidas.
 * Se ancla a un botón-muestra y trabaja siempre con #RRGGBB.
 */
(function (global) {
	'use strict';

	var NOMBRES = { rojo: '#D63028', negro: '#141414', cian: '#00A0BE', magenta: '#C828A0', azul: '#285ADC' };
	var MUESTRAS = ['#FFFFFF', '#141414', '#D63028', '#FFD400', '#46B071', '#00A0BE', '#285ADC', '#C828A0', '#F5B041'];
	var activo = null;

	function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }

	function parseHex(texto) {
		var h = String(texto == null ? '' : texto).trim().replace(/^#/, '');
		if (/^[0-9a-fA-F]{3}$/.test(h)) { h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2]; }
		if (!/^[0-9a-fA-F]{6}$/.test(h)) { return null; }
		return [parseInt(h.substr(0, 2), 16), parseInt(h.substr(2, 2), 16), parseInt(h.substr(4, 2), 16)];
	}

	function aHex(rgb) {
		var s = '#';
		for (var i = 0; i < 3; i++) {
			var p = clamp(Math.round(rgb[i]), 0, 255).toString(16).toUpperCase();
			s += p.length < 2 ? '0' + p : p;
		}
		return s;
	}

	function normalizar(valor, porDefecto) {
		var v = String(valor == null ? '' : valor).trim();
		if (NOMBRES[v.toLowerCase()]) { return NOMBRES[v.toLowerCase()]; }
		var rgb = parseHex(v);
		if (rgb) { return aHex(rgb); }
		if (porDefecto) { return normalizar(porDefecto, '#FFFFFF'); }
		return '';
	}

	function rgbAHsv(r, g, b, hConservado) {
		r /= 255; g /= 255; b /= 255;
		var max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min;
		var h = hConservado || 0;
		if (d > 0) {
			if (max === r) { h = 60 * (((g - b) / d) % 6); }
			else if (max === g) { h = 60 * ((b - r) / d + 2); }
			else { h = 60 * ((r - g) / d + 4); }
			if (h < 0) { h += 360; }
		}
		return { h: h, s: max === 0 ? 0 : d / max, v: max };
	}

	function hsvARgb(h, s, v) {
		h = ((h % 360) + 360) % 360;
		var c = v * s;
		var x = c * (1 - Math.abs((h / 60) % 2 - 1));
		var m = v - c;
		var r = 0, g = 0, b = 0;
		if (h < 60) { r = c; g = x; }
		else if (h < 120) { r = x; g = c; }
		else if (h < 180) { g = c; b = x; }
		else if (h < 240) { g = x; b = c; }
		else if (h < 300) { r = x; b = c; }
		else { r = c; b = x; }
		return [Math.round((r + m) * 255), Math.round((g + m) * 255), Math.round((b + m) * 255)];
	}

	function cerrar() {
		if (!activo) { return; }
		var c = activo;
		activo = null;
		if (c.destruir) { c.destruir(); }
	}

	/**
	 * Engancha un selector a un botón.  onChange(hex) se llama en vivo con cada cambio.
	 */
	function attach(anchor, valorInicial, onChange) {
		if (!anchor) { return null; }

		var ctrl = { anchor: anchor, pop: null, valor: normalizar(valorInicial, '#FFFFFF') };
		var est = { h: 0, s: 0, v: 1 };
		var nodos = null;
		var listeners = [];

		function on(target, tipo, fn, opt) {
			target.addEventListener(tipo, fn, opt || false);
			listeners.push([target, tipo, fn, opt || false]);
		}

		function destruir() {
			for (var i = 0; i < listeners.length; i++) {
				try { listeners[i][0].removeEventListener(listeners[i][1], listeners[i][2], listeners[i][3]); } catch (e) { }
			}
			listeners.length = 0;
			if (nodos && nodos.pop && nodos.pop.parentNode) { nodos.pop.parentNode.removeChild(nodos.pop); }
			nodos = null;
			ctrl.pop = null;
			if (activo === ctrl) { activo = null; }
		}
		ctrl.destruir = destruir;

		function pintar(notificar, origen) {
			if (!nodos) { return; }
			var rgb = hsvARgb(est.h, est.s, est.v);
			var hex = aHex(rgb);
			ctrl.valor = hex;
			nodos.sv.style.background = 'linear-gradient(to top, #000, rgba(0,0,0,0)), linear-gradient(to right, #fff, hsl(' + est.h.toFixed(1) + ', 100%, 50%))';
			nodos.svDot.style.left = (est.s * 100) + '%';
			nodos.svDot.style.top = ((1 - est.v) * 100) + '%';
			nodos.hueDot.style.top = (est.h / 360 * 100) + '%';
			nodos.prev.style.backgroundColor = hex;
			if (origen !== 'hex') { nodos.hexIn.value = hex; }
			if (origen !== 'rgb') {
				nodos.r.value = rgb[0];
				nodos.g.value = rgb[1];
				nodos.b.value = rgb[2];
			}
			if (notificar && typeof onChange === 'function') { onChange(hex); }
		}

		function ponerHex(hex, notificar, origen) {
			var rgb = parseHex(hex);
			if (!rgb) { return false; }
			var hsv = rgbAHsv(rgb[0], rgb[1], rgb[2], est.h);
			est.h = hsv.h; est.s = hsv.s; est.v = hsv.v;
			pintar(notificar, origen);
			return true;
		}

		function leerRgb() {
			var r = parseInt(nodos.r.value, 10), g = parseInt(nodos.g.value, 10), b = parseInt(nodos.b.value, 10);
			if (!(r >= 0 && r <= 255 && g >= 0 && g <= 255 && b >= 0 && b <= 255)) { return; }
			var hsv = rgbAHsv(r, g, b, est.h);
			est.h = hsv.h; est.s = hsv.s; est.v = hsv.v;
			pintar(true, 'rgb');
		}

		function arrastrarSobre(el) {
			on(el, 'mousedown', function (ev) {
				if (ev.button != null && ev.button !== 0) { return; }
				ev.preventDefault();
				var rect = el.getBoundingClientRect();
				function aplicar(e) {
					var x = clamp((e.clientX - rect.left) / rect.width, 0, 1);
					var y = clamp((e.clientY - rect.top) / rect.height, 0, 1);
					if (el === nodos.sv) { est.s = x; est.v = 1 - y; }
					else { est.h = y * 360; }
					pintar(true);
				}
				aplicar(ev);
				function mover(e) { aplicar(e); }
				function soltar() {
					window.removeEventListener('mousemove', mover);
					window.removeEventListener('mouseup', soltar);
				}
				window.addEventListener('mousemove', mover);
				window.addEventListener('mouseup', soltar);
			});
		}

		function abrir() {
			cerrar();
			var rgb0 = parseHex(ctrl.valor) || [255, 255, 255];
			est = rgbAHsv(rgb0[0], rgb0[1], rgb0[2], 0);

			var pop = document.createElement('div');
			pop.className = 'cp-pop';
			pop.setAttribute('role', 'dialog');
			pop.setAttribute('aria-label', 'Selector de color');
			pop.innerHTML =
				'<div class="cp-top">' +
					'<div class="cp-sv" role="slider" aria-label="Saturación y brillo" tabindex="0"><div class="cp-sv-dot"></div></div>' +
					'<div class="cp-hue" role="slider" aria-label="Matiz" tabindex="0"><div class="cp-hue-dot"></div></div>' +
				'</div>' +
				'<div class="cp-row">' +
					'<span class="cp-prev" title="Color actual"></span>' +
					'<input class="cp-hex-in" type="text" maxlength="7" spellcheck="false" autocomplete="off" aria-label="Color hexadecimal" />' +
					'<button class="cp-eye" type="button" title="Cuentagotas: toma un color de la pantalla" aria-label="Cuentagotas">' +
						'<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m19 3 2 2-7.5 7.5-2-2L19 3Z"/><path d="m11.5 10.5-6.2 6.2a2.5 2.5 0 0 0-.7 1.3L4 21l3-.6a2.5 2.5 0 0 0 1.3-.7l6.2-6.2"/></svg>' +
					'</button>' +
				'</div>' +
				'<div class="cp-rgb-row">' +
					'<label>R<input class="cp-r" type="number" min="0" max="255" step="1" aria-label="Rojo" /></label>' +
					'<label>G<input class="cp-g" type="number" min="0" max="255" step="1" aria-label="Verde" /></label>' +
					'<label>B<input class="cp-b" type="number" min="0" max="255" step="1" aria-label="Azul" /></label>' +
				'</div>' +
				'<div class="cp-presets" aria-label="Colores rápidos"></div>' +
				'<div class="cp-note" role="status"></div>';
			document.body.appendChild(pop);

			nodos = {
				pop: pop,
				sv: pop.querySelector('.cp-sv'),
				svDot: pop.querySelector('.cp-sv-dot'),
				hue: pop.querySelector('.cp-hue'),
				hueDot: pop.querySelector('.cp-hue-dot'),
				prev: pop.querySelector('.cp-prev'),
				hexIn: pop.querySelector('.cp-hex-in'),
				eye: pop.querySelector('.cp-eye'),
				r: pop.querySelector('.cp-r'),
				g: pop.querySelector('.cp-g'),
				b: pop.querySelector('.cp-b'),
				presets: pop.querySelector('.cp-presets'),
				note: pop.querySelector('.cp-note')
			};
			ctrl.pop = pop;
			activo = ctrl;

			MUESTRAS.forEach(function (col) {
				var mb = document.createElement('button');
				mb.type = 'button';
				mb.className = 'cp-preset';
				mb.style.backgroundColor = col;
				mb.title = col;
				mb.setAttribute('aria-label', 'Usar ' + col);
				mb.addEventListener('click', function () { ponerHex(col, true); });
				nodos.presets.appendChild(mb);
			});

			arrastrarSobre(nodos.sv);
			arrastrarSobre(nodos.hue);

			on(nodos.hexIn, 'input', function () {
				var t = String(nodos.hexIn.value || '').trim();
				if (t && t.charAt(0) !== '#') { t = '#' + t; }
				ponerHex(t, true, 'hex');
			});
			on(nodos.hexIn, 'blur', function () { if (nodos) { nodos.hexIn.value = ctrl.valor; } });
			on(nodos.r, 'change', leerRgb);
			on(nodos.g, 'change', leerRgb);
			on(nodos.b, 'change', leerRgb);

			on(nodos.eye, 'click', function () {
				var ED = global.EyeDropper;
				if (typeof ED !== 'function') {
					nodos.note.textContent = 'Cuentagotas no disponible en este Illustrator: escribe el HEX o usa las muestras.';
					return;
				}
				try {
					var ed = new ED();
					ed.open().then(function (res) {
						var hx = res && res.sRGBHex ? String(res.sRGBHex).toUpperCase() : '';
						if (hx && nodos) { ponerHex(hx, true); }
					}).catch(function () { /* cancelado */ });
				} catch (e) { }
			});

			on(document, 'mousedown', function (ev) {
				if (!ctrl.pop) { return; }
				if (pop.contains(ev.target) || anchor === ev.target || anchor.contains(ev.target)) { return; }
				destruir();
			});
			on(document, 'keydown', function (ev) {
				if (ev.key === 'Escape' || ev.keyCode === 27) { destruir(); try { anchor.focus(); } catch (e) { } }
			});
			on(window, 'resize', destruir);
			on(window, 'scroll', function () { destruir(); }, true);

			pintar(false);

			var r = anchor.getBoundingClientRect();
			var pw = pop.offsetWidth, ph = pop.offsetHeight;
			var left = clamp(r.left, 8, Math.max(8, window.innerWidth - pw - 8));
			var top = r.bottom + 6;
			if (top + ph > window.innerHeight - 8) { top = Math.max(8, r.top - ph - 6); }
			pop.style.left = Math.round(left) + 'px';
			pop.style.top = Math.round(top) + 'px';
		}

		anchor.addEventListener('click', function (ev) {
			ev.preventDefault();
			ev.stopPropagation();
			if (ctrl.pop) { destruir(); } else { abrir(); }
		});

		ctrl.open = function () { if (!ctrl.pop) { abrir(); } };
		ctrl.close = function () { if (ctrl.pop) { destruir(); } };
		ctrl.set = function (v) {
			var hx = normalizar(v, '');
			if (!hx) { return; }
			ctrl.valor = hx;
			if (nodos) {
				var rgb = parseHex(hx);
				var hsv = rgbAHsv(rgb[0], rgb[1], rgb[2], est.h);
				est.h = hsv.h; est.s = hsv.s; est.v = hsv.v;
				pintar(false);
			}
		};
		ctrl.getValue = function () { return ctrl.valor; };
		ctrl.cerrar = function () { if (ctrl.pop) { destruir(); } };
		return ctrl;
	}

	global.ColorPicker = {
		attach: attach,
		closeAll: cerrar,
		normalizar: normalizar,
		parseHex: parseHex,
		aHex: aHex,
		hsvARgb: hsvARgb
	};
})(typeof window !== 'undefined' ? window : globalThis);
