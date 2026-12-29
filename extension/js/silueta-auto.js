/*
 * Convierte las siluetas detectadas por siluetas.py (coordenadas en píxeles
 * de la imagen) a contornos locales en milímetros de una pieza de Acomodar.
 */
(function (global) {
	'use strict';

	function decimar(contorno, maxPts) {
		if (!contorno || contorno.length <= maxPts) {
			return contorno;
		}
		var out = [];
		var paso = contorno.length / maxPts;
		for (var i = 0; i < contorno.length; i += paso) {
			out.push(contorno[Math.floor(i)]);
		}
		return out.length >= 3 ? out : contorno;
	}

	function normShape(piece, res) {
		if (!piece || !res || res.error) {
			return null;
		}
		var w = Number(piece.w);
		var h = Number(piece.h);
		if (!(w > 0 && h > 0)) {
			return null;
		}
		var sils = res.silhouettes && res.silhouettes.length
			? res.silhouettes
			: (res.polys || []).map(function (poly) { return { outer: poly, holes: [] }; });
		if (!sils.length) {
			return null;
		}

		var minx = Infinity, miny = Infinity, maxx = -Infinity, maxy = -Infinity;
		function recorrer(c) {
			if (!c) { return; }
			for (var i = 0; i < c.length; i++) {
				var x = Number(c[i][0]), y = Number(c[i][1]);
				if (!isFinite(x) || !isFinite(y)) { continue; }
				if (x < minx) { minx = x; }
				if (y < miny) { miny = y; }
				if (x > maxx) { maxx = x; }
				if (y > maxy) { maxy = y; }
			}
		}
		for (var si = 0; si < sils.length; si++) {
			recorrer(sils[si].outer);
			var holes = sils[si].holes || [];
			for (var hi = 0; hi < holes.length; hi++) {
				recorrer(holes[hi]);
			}
		}
		var sw = maxx - minx, sh = maxy - miny;
		if (!(sw > 0 && sh > 0) || !(res.w > 0 && res.h > 0)) {
			return null;
		}

		// Illustrator puede conservar el marco completo del PNG o recortar los
		// márgenes transparentes en visibleBounds. Se elige la proporción que
		// coincide con la pieza; si es una imagen girada, se deja el rectángulo.
		var pa = w / h;
		var fa = res.w / res.h;
		var sa = sw / sh;
		var df = Math.abs(pa - fa);
		var ds = Math.abs(pa - sa);
		if (Math.min(df, ds) > 0.12) {
			return null;
		}
		var usarContenido = ds < df - 0.01;
		var ox = usarContenido ? minx : 0;
		var oy = usarContenido ? miny : 0;
		var sx = w / (usarContenido ? sw : res.w);
		var sy = h / (usarContenido ? sh : res.h);
		if (!(sx > 0 && sy > 0)) {
			return null;
		}

		var out = [];
		function agregar(c) {
			if (!c || c.length < 3) { return; }
			c = decimar(c, 160);
			var arr = [];
			for (var i = 0; i < c.length; i++) {
				var x = (Number(c[i][0]) - ox) * sx;
				var y = (Number(c[i][1]) - oy) * sy;
				if (!isFinite(x) || !isFinite(y)) { return; }
				x = Math.max(0, Math.min(w, x));
				y = Math.max(0, Math.min(h, y));
				arr.push([Math.round(x * 100) / 100, Math.round(y * 100) / 100]);
			}
			if (arr.length >= 3) {
				out.push(arr);
			}
		}
		for (var sj = 0; sj < sils.length; sj++) {
			agregar(sils[sj].outer);
			var hs = sils[sj].holes || [];
			for (var hj = 0; hj < hs.length; hj++) {
				agregar(hs[hj]);
			}
		}
		return out.length ? out : null;
	}

	var api = { normShape: normShape, decimar: decimar };
	global.AutoSilueta = api;
	if (typeof module !== 'undefined' && module.exports) {
		module.exports = api;
	}
})(typeof window !== 'undefined' ? window : globalThis);
