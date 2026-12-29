/*
 * Puente CEP mínimo (sin dependencias externas).
 * Expone window.CEP con lo necesario para hablar con Illustrator.
 */
(function (global) {
	'use strict';

	var host = global.__adobe_cep__;
	var hasHost = typeof host !== 'undefined' && host !== null;

	function noop() { }

	var CEP = {
		available: hasHost,

		/** Ejecuta ExtendScript en Illustrator. cb recibe siempre un string. */
		evalScript: function (script, cb) {
			cb = cb || noop;
			if (!hasHost) {
				cb('ERR|Sin conexión con Illustrator');
				return;
			}
			try {
				host.evalScript(String(script), function (result) {
					cb(result === undefined || result === null ? '' : String(result));
				});
			} catch (e) {
				cb('ERR|' + (e && e.message ? e.message : e));
			}
		},

		/** Datos del host: appName, appVersion, appLocale, appId... */
		hostEnvironment: function () {
			if (!hasHost) {
				return { appName: 'Desconocido', appVersion: '' };
			}
			try {
				return JSON.parse(host.getHostEnvironment());
			} catch (e) {
				return { appName: 'Desconocido', appVersion: '' };
			}
		},

		systemPath: function (name) {
			if (!hasHost) {
				return '';
			}
			try {
				return host.getSystemPath(name) || '';
			} catch (e) {
				return '';
			}
		},

		/** Carpeta de la extensión como ruta nativa con barras normales. */
		extensionFolder: function () {
			var p = CEP.systemPath('extension');
			if (!p) {
				return '';
			}
			if (p.indexOf('file://') === 0) {
				p = p.replace(/^file:\/{2,3}/, '');
				try {
					p = decodeURIComponent(p);
				} catch (e) { /* ruta sin escapes */ }
			}
			p = p.replace(/\\/g, '/').replace(/\/+$/, '');
			// Windows: "C:/..." ; macOS/Linux: "/Users/..."
			return p;
		},

		/** Suscripción a eventos CEP (AppOnline, DocumentAfterActivate...). */
		on: function (type, fn) {
			if (!hasHost) {
				return;
			}
			try {
				host.addEventListener(type, fn);
			} catch (e) { /* evento no soportado por el host */ }
		}
	};

	global.CEP = CEP;
})(window);
