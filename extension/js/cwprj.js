/*
 * Importación de proyectos Brother CanvasWorkspace (.cwprj).
 * Usa el convertidor cwprj_a_svg.py incluido en /python mediante Node + Python.
 */
(function (global) {
	'use strict';

	function nodeRequire() {
		try {
			if (typeof require === 'function') {
				return require;
			}
			if (global.cep_node && typeof global.cep_node.require === 'function') {
				return function (name) { return global.cep_node.require(name); };
			}
		} catch (e) { /* sin node */ }
		return null;
	}

	function available() {
		return !!nodeRequire();
	}

	function pythonCandidates() {
		return [
			{ cmd: 'python', pre: [] },
			{ cmd: 'py', pre: ['-3'] },
			{ cmd: 'C:\\Program Files\\PyManager\\python.exe', pre: [] }
		];
	}

	/**
	 * Convierte un .cwprj a SVG.
	 * opts = { scriptPath, inputPath, outDir }
	 * cb({ ok, svg, error, log })
	 */
	function convert(opts, cb) {
		cb = cb || function () { };
		var req = nodeRequire();
		if (!req) {
			cb({ ok: false, error: 'Node no está disponible en el panel. Revisa el manifiesto (--enable-nodejs).' });
			return;
		}

		var cp = req('child_process');
		var fs = req('fs');
		var path = req('path');

		var candidates = pythonCandidates();
		var intento = 0;

		function intentar() {
			if (intento >= candidates.length) {
				cb({ ok: false, error: 'No se encontró Python 3 en el sistema. Necesitas Python para importar .cwprj.' });
				return;
			}
			var cand = candidates[intento++];
			var args = cand.pre.concat([opts.scriptPath, opts.inputPath, '-o', opts.outDir, '--sin-png']);

			cp.execFile(cand.cmd, args, { windowsHide: true, timeout: 300000, maxBuffer: 1024 * 1024 * 32 }, function (err, stdout, stderr) {
				if (err && (err.code === 'ENOENT' || err.code === 2 || err.code === 9009)) {
					intentar();
					return;
				}
				if (err) {
					var msg = String(stderr || err.message || 'Error al convertir').trim();
					cb({ ok: false, error: msg.slice(-600), log: String(stdout || '') });
					return;
				}

				var stem = path.basename(opts.inputPath).replace(/\.[^.]+$/, '');
				var principal = path.join(opts.outDir, stem + '.svg');

				if (!fs.existsSync(principal)) {
					var encontrado = null;
					try {
						var lista = fs.readdirSync(opts.outDir);
						for (var i = 0; i < lista.length; i++) {
							var n = lista[i];
							if (/\.svg$/i.test(n) && !/_solo_contornos|_completo_con_ocultos|_lineas_division/i.test(n)) {
								encontrado = path.join(opts.outDir, n);
								break;
							}
						}
					} catch (e2) { encontrado = null; }
					if (!encontrado) {
						cb({ ok: false, error: 'La conversión terminó pero no se encontró el SVG principal.', log: String(stdout || '') });
						return;
					}
					principal = encontrado;
				}

				cb({ ok: true, svg: principal, log: String(stdout || '') });
			});
		}

		intentar();
	}


	/**
	 * Convierte un SVG (contornos) a proyecto Brother CanvasWorkspace (.cwprj).
	 * opts = { scriptPath, inputPath, outDir, overwrite }
	 * cb({ ok, cwprj, error })
	 */
	function svgToCwprj(opts, cb) {
		cb = cb || function () { };
		var req = nodeRequire();
		if (!req) {
			cb({ ok: false, error: 'Node no está disponible en el panel.' });
			return;
		}
		var cp = req('child_process');
		var fs = req('fs');
		var path = req('path');
		var candidates = pythonCandidates();
		var intento = 0;

		function intentar() {
			if (intento >= candidates.length) {
				cb({ ok: false, error: 'No se encontró Python 3 para generar el CWPRJ.' });
				return;
			}
			var cand = candidates[intento++];
			var extra = opts.imagePath ? ['--imagen-fondo', opts.imagePath] : [];
			if (opts.registrosCanvas) { extra.push('--registros-canvas'); }
			if (opts.separarJson) { extra.push('--separar-json', opts.separarJson); }
			var args = cand.pre.concat([opts.scriptPath, opts.inputPath, '-o', opts.outDir, '--sobrescribir'].concat(extra));
			cp.execFile(cand.cmd, args, { windowsHide: true, timeout: 300000, maxBuffer: 1024 * 1024 * 32 }, function (err, stdout, stderr) {
				if (err && (err.code === 'ENOENT' || err.code === 2 || err.code === 9009)) {
					intentar();
					return;
				}
				if (err) {
					var msg = String(stderr || err.message || 'Error al convertir a CWPRJ').trim();
					cb({ ok: false, error: msg.slice(-600) });
					return;
				}
				var stem = path.basename(opts.inputPath).replace(/\.[^.]+$/, '');
				var salida = path.join(opts.outDir, stem + '.cwprj');
				cb({ ok: true, cwprj: salida });
			});
		}
		intentar();
	}
	var api = {
		available: available,
		nodeRequire: nodeRequire,
		convert: convert,
		svgToCwprj: svgToCwprj,
		pythonCandidates: pythonCandidates
	};

	global.CWPRJ = api;

	if (typeof module !== 'undefined' && module.exports) {
		module.exports = api;
	}
})(typeof window !== 'undefined' ? window : globalThis);
