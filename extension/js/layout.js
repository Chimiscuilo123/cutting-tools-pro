/*
 * Motor de acomodo sobre la cama.
 * Unidades: milímetros. Origen en la esquina superior izquierda, Y hacia abajo.
 * Funciones puras: no tocan el DOM ni Illustrator (testeables en Node).
 *
 * Modos:
 *   grid  -> rejilla de celdas uniformes (tamaño de la pieza mayor)
 *   nest  -> estanterías por filas, ordenadas de mayor a menor área (port de "Acomodar Objetos")
 *   fill  -> repetición de una pieza hasta llenar la cama (port de "Rellenar Mesa")
 */
(function (global) {
	'use strict';

	var EPS = 1e-6;

	function num(v, def) {
		var n = parseFloat(v);
		return isFinite(n) && n >= 0 ? n : def;
	}

	function clampBed(bed) {
		return {
			w: Math.max(1, num(bed && bed.w, 300)),
			h: Math.max(1, num(bed && bed.h, 300))
		};
	}

	function cleanPieces(pieces) {
		var out = [];
		(pieces || []).forEach(function (p, i) {
			var w = num(p.w, 0);
			var h = num(p.h, 0);
			if (w > 0 && h > 0) {
				var sh = normalizarForma(p.shape);
				var areaForma = w * h;
				if (sh) {
					var tmp = prepararForma({ w: w, h: h, shape: sh }, 0, true);
					areaForma = tmp.areaAll;
				}
				out.push({
					index: p.index == null ? i : p.index,
					w: w,
					h: h,
					name: p.name || ('#' + (i + 1)),
					shape: sh,
					areaForma: areaForma,
					seq: i
				});
			}
		});
		return out;
	}

	/** Copia los contornos locales de una pieza (mm) y descarta puntos inválidos. */
	function normalizarForma(shape) {
		if (!shape || !shape.length) {
			return null;
		}
		var out = [];
		for (var i = 0; i < shape.length; i++) {
			var c = shape[i];
			if (!c || c.length < 3) {
				continue;
			}
			var poly = [];
			for (var j = 0; j < c.length; j++) {
				var x = Number(c[j][0]);
				var y = Number(c[j][1]);
				if (isFinite(x) && isFinite(y)) {
					poly.push([x, y]);
				}
			}
			if (poly.length >= 3) {
				out.push(poly);
			}
		}
		return out.length ? out : null;
	}

	function usedPercent(placements, bed) {
		var area = 0;
		(placements || []).forEach(function (p) {
			area += p.w * p.h;
		});
		var total = bed.w * bed.h;
		if (total <= 0) {
			return 0;
		}
		return Math.min(100, Math.round((area / total) * 1000) / 10);
	}

	/** Centra el conjunto de piezas dentro del área útil, sin sacarlas del margen. */
	function centerBlock(placements, bed, margin) {
		if (!placements || !placements.length) {
			return placements;
		}
		var minX = Infinity;
		var minY = Infinity;
		var maxX = -Infinity;
		var maxY = -Infinity;
		placements.forEach(function (p) {
			if (p.x < minX) { minX = p.x; }
			if (p.y < minY) { minY = p.y; }
			if (p.x + p.w > maxX) { maxX = p.x + p.w; }
			if (p.y + p.h > maxY) { maxY = p.y + p.h; }
		});

		var availW = Math.max(0, bed.w - margin * 2);
		var availH = Math.max(0, bed.h - margin * 2);

		var dx = margin - minX + Math.max(0, (availW - (maxX - minX)) / 2);
		var dy = margin - minY + Math.max(0, (availH - (maxY - minY)) / 2);

		if (Math.abs(dx) < 0.001 && Math.abs(dy) < 0.001) {
			return placements;
		}
		placements.forEach(function (p) {
			p.x += dx;
			p.y += dy;
		});
		return placements;
	}

	/** Celdas uniformes del tamaño de la pieza mayor, con la pieza centrada. */
	function gridLayout(pieces, bed, opts) {
		opts = opts || {};
		bed = clampBed(bed);
		var margin = num(opts.margin, 0);
		var gapX = num(opts.gap != null ? opts.gap : opts.gapX, 0);
		var gapY = num(opts.gap != null ? opts.gap : opts.gapY, 0);
		var list = cleanPieces(pieces);

		var availW = bed.w - margin * 2;
		var availH = bed.h - margin * 2;
		var maxW = 0;
		var maxH = 0;
		list.forEach(function (p) {
			if (p.w > maxW) { maxW = p.w; }
			if (p.h > maxH) { maxH = p.h; }
		});

		var result = {
			mode: 'grid',
			placements: [],
			overflow: list.length,
			fitted: 0,
			cols: 0,
			rows: 0,
			bedsNeeded: list.length ? 1 : 0
		};

		if (!list.length || maxW <= 0 || maxH <= 0 || availW <= 0 || availH <= 0) {
			return result;
		}

		var cols = Math.floor((availW + gapX + EPS) / (maxW + gapX));
		var rows = Math.floor((availH + gapY + EPS) / (maxH + gapY));
		result.cols = Math.max(0, cols);
		result.rows = Math.max(0, rows);

		if (cols <= 0 || rows <= 0) {
			return result;
		}

		list.forEach(function (p, i) {
			var col = i % cols;
			var row = Math.floor(i / cols);
			if (row >= rows) {
				return;
			}
			var cellX = margin + col * (maxW + gapX);
			var cellY = margin + row * (maxH + gapY);
			result.placements.push({
				p: p.index,
				x: cellX + (maxW - p.w) / 2,
				y: cellY + (maxH - p.h) / 2,
				w: p.w,
				h: p.h,
				rot: 0
			});
		});

		if (opts.center !== false) {
			centerBlock(result.placements, bed, margin);
		}

		result.fitted = result.placements.length;
		result.overflow = list.length - result.fitted;
		return result;
	}

	/** Estanterías: izquierda a derecha y salto de fila cuando no cabe. */
	function nestLayout(pieces, bed, opts) {
		opts = opts || {};
		bed = clampBed(bed);
		var margin = num(opts.margin, 0);
		var gapX = num(opts.gapX, 0);
		var gapY = num(opts.gapY, 0);
		var rotate = !!opts.rotate;
		var list = cleanPieces(pieces);

		var availW = bed.w - margin * 2;
		var availH = bed.h - margin * 2;

		var result = {
			mode: 'nest',
			placements: [],
			overflow: 0,
			fitted: 0,
			cols: 0,
			rows: 0,
			bedsNeeded: 0
		};

		if (!list.length || availW <= 0 || availH <= 0) {
			result.overflow = list.length;
			return result;
		}

		var items = list.map(function (p) {
			var w = p.w;
			var h = p.h;
			var rot = 0;
			if (rotate && h > w) {
				var t = w;
				w = h;
				h = t;
				rot = 90;
			}
			return { p: p.index, w: w, h: h, rot: rot, area: w * h };
		});

		items.sort(function (a, b) {
			return b.area - a.area || b.w - a.w;
		});

		var x = 0;
		var y = 0;
		var rowH = 0;
		var rows = 0;
		var colCount = 0;

		items.forEach(function (it) {
			if (it.w > availW + EPS || it.h > availH + EPS) {
				result.overflow += 1;
				return;
			}
			if (x + it.w > availW + EPS) {
				x = 0;
				y += rowH + gapY;
				rowH = 0;
			}
			if (y + it.h > availH + EPS) {
				result.overflow += 1;
				return;
			}
			result.placements.push({
				p: it.p,
				x: margin + x,
				y: margin + y,
				w: it.w,
				h: it.h,
				rot: it.rot
			});
			x += it.w + gapX;
			colCount += 1;
			if (it.h > rowH) {
				rowH = it.h;
				rows += 1;
			}
		});

		if (opts.center !== false) {
			centerBlock(result.placements, bed, margin);
		}

		result.fitted = result.placements.length;
		result.rows = rows;
		result.cols = rows > 0 ? Math.ceil(colCount / rows) : 0;
		return result;
	}

	/* ====================== acomodo por forma (automático) ====================== */

	function modoRotacion(opts) {
		var m = opts && opts.rotation;
		if (m == null && opts && typeof opts.rotate === 'boolean') {
			m = opts.rotate ? '90' : 'none';
		}
		if (m === true) { m = '90'; }
		if (m === false) { m = 'none'; }
		return (m === 'none' || m === '90' || m === 'auto') ? m : 'auto';
	}

	function angulosForma(mode) {
		if (mode === 'none') { return [0]; }
		if (mode === '90') { return [0, 90, 270]; }
		return [0, 90, 180, 270];
	}

	function angulosRect(mode) {
		return mode === 'none' ? [0] : [0, 90];
	}

	function gapOpt(opts) {
		if (opts && opts.gap != null) {
			return num(opts.gap, 0);
		}
		// compatibilidad con plantillas anteriores que tenían gapX/gapY
		return Math.max(num(opts && opts.gapX, 0), num(opts && opts.gapY, 0));
	}

	function bboxPoligono(poly) {
		var x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
		for (var i = 0; i < poly.length; i++) {
			var x = poly[i][0], y = poly[i][1];
			if (x < x0) { x0 = x; }
			if (y < y0) { y0 = y; }
			if (x > x1) { x1 = x; }
			if (y > y1) { y1 = y; }
		}
		return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
	}

	function areaFirmada(poly) {
		var a = 0;
		for (var i = 0, j = poly.length - 1; i < poly.length; j = i++) {
			a += poly[j][0] * poly[i][1] - poly[i][0] * poly[j][1];
		}
		return a / 2;
	}

	function puntoEnPoligono(poly, x, y) {
		var inside = false;
		for (var i = 0, j = poly.length - 1; i < poly.length; j = i++) {
			var xi = poly[i][0], yi = poly[i][1];
			var xj = poly[j][0], yj = poly[j][1];
			if (((yi > y) !== (yj > y)) && (x < (xj - xi) * (y - yi) / (yj - yi) + xi)) {
				inside = !inside;
			}
		}
		return inside;
	}

	function transformarContornos(contours, w, h, rot) {
		var out = [];
		for (var i = 0; i < contours.length; i++) {
			var src = contours[i];
			var dst = [];
			for (var j = 0; j < src.length; j++) {
				var x = src[j][0], y = src[j][1];
				var nx = x, ny = y;
				if (rot === 90) {
					nx = h - y; ny = x;
				} else if (rot === 180) {
					nx = w - x; ny = h - y;
				} else if (rot === 270) {
					nx = y; ny = w - x;
				}
				dst.push([nx, ny]);
			}
			out.push(dst);
		}
		return out;
	}

	function esRectangulo(shape, w, h) {
		if (!shape || shape.length !== 1 || shape[0].length !== 4) {
			return false;
		}
		var a = Math.abs(areaFirmada(shape[0]));
		return a > 0.94 * w * h;
	}

	/** Prepara una pieza girada. Los contornos usan mm locales con origen arriba-izquierda. */
	function prepararForma(piece, rot,useShape) {
		var w = piece.w, h = piece.h;
		var contours;
		if (useShape && piece.shape && piece.shape.length) {
			contours = transformarContornos(piece.shape, w, h, rot);
		} else {
			contours = transformarContornos([[[0, 0], [w, 0], [w, h], [0, h]]], w, h, rot);
		}
		var nw = (rot === 90 || rot === 270) ? h : w;
		var nh = (rot === 90 || rot === 270) ? w : h;
		var all = [];
		var solid = [];
		var areaAll = 0;
		var areaSolid = 0;
		for (var i = 0; i < contours.length; i++) {
			var poly = contours[i];
			var bb = bboxPoligono(poly);
			var depth = 0;
			var px = poly[0][0], py = poly[0][1];
			for (var j = 0; j < contours.length; j++) {
				if (j !== i && puntoEnPoligono(contours[j], px, py)) {
					depth += 1;
				}
			}
			var item = { pts: poly, bb: bb, depth: depth };
			all.push(item);
			var ar = Math.abs(areaFirmada(poly));
			areaAll += (depth % 2 === 0 ? 1 : -1) * ar;
			if (depth % 2 === 0) {
				solid.push(item);
				areaSolid += ar;
			}
		}
		return {
			w: nw,
			h: nh,
			all: all,
			solid: solid,
			areaAll: Math.max(0, areaAll),
			areaSolid: Math.max(0, areaSolid)
		};
	}

	function bboxConGap(ax, ay, aw, ah, bx, by, bw, bh, gap) {
		return ax < bx + bw + gap - EPS &&
			ax + aw + gap > bx + EPS &&
			ay < by + bh + gap - EPS &&
			ay + ah + gap > by + EPS;
	}

	function orientacion(a, b, c) {
		return (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
	}

	function enSegmento(a, b, p) {
		return p[0] >= Math.min(a[0], b[0]) - EPS && p[0] <= Math.max(a[0], b[0]) + EPS &&
			p[1] >= Math.min(a[1], b[1]) - EPS && p[1] <= Math.max(a[1], b[1]) + EPS;
	}

	function segmentosCortan(a, b, c, d) {
		var o1 = orientacion(a, b, c);
		var o2 = orientacion(a, b, d);
		var o3 = orientacion(c, d, a);
		var o4 = orientacion(c, d, b);
		if (((o1 > EPS && o2 < -EPS) || (o1 < -EPS && o2 > EPS)) &&
			((o3 > EPS && o4 < -EPS) || (o3 < -EPS && o4 > EPS))) {
			return true;
		}
		if (Math.abs(o1) <= EPS && enSegmento(a, b, c)) { return true; }
		if (Math.abs(o2) <= EPS && enSegmento(a, b, d)) { return true; }
		if (Math.abs(o3) <= EPS && enSegmento(c, d, a)) { return true; }
		if (Math.abs(o4) <= EPS && enSegmento(c, d, b)) { return true; }
		return false;
	}

	function distanciaPuntoSegmento(px, py, ax, ay, bx, by) {
		var dx = bx - ax, dy = by - ay;
		var l2 = dx * dx + dy * dy;
		var t = l2 > 0 ? ((px - ax) * dx + (py - ay) * dy) / l2 : 0;
		t = Math.max(0, Math.min(1, t));
		var qx = ax + t * dx, qy = ay + t * dy;
		return Math.sqrt((px - qx) * (px - qx) + (py - qy) * (py - qy));
	}

	function distanciaSegmentos(a, b, c, d) {
		if (segmentosCortan(a, b, c, d)) {
			return 0;
		}
		return Math.min(
			distanciaPuntoSegmento(a[0], a[1], c[0], c[1], d[0], d[1]),
			distanciaPuntoSegmento(b[0], b[1], c[0], c[1], d[0], d[1]),
			distanciaPuntoSegmento(c[0], c[1], a[0], a[1], b[0], b[1]),
			distanciaPuntoSegmento(d[0], d[1], a[0], a[1], b[0], b[1])
		);
	}

	function dentroDe(info, x, y, holes) {
		var cs = holes ? info.all : info.solid;
		if (holes) {
			var inside = false;
			for (var i = 0; i < cs.length; i++) {
				if (puntoEnPoligono(cs[i].pts, x, y)) {
					inside = !inside;
				}
			}
			return inside;
		}
		for (var k = 0; k < cs.length; k++) {
			if (puntoEnPoligono(cs[k].pts, x, y)) {
				return true;
			}
		}
		return false;
	}

	/** true si A y B no se tocan y dejan al menos `gap` mm entre sus contornos. */
	function formasLibres(a, b, ax, ay, bx, by, gap, holes) {
		if (!bboxConGap(ax, ay, a.w, a.h, bx, by, b.w, b.h, gap)) {
			return true;
		}
		var ca = holes ? a.all : a.solid;
		var cb = holes ? b.all : b.solid;
		var i, j, u, v;
		for (i = 0; i < ca.length; i++) {
			var A = ca[i];
			for (j = 0; j < cb.length; j++) {
				var B = cb[j];
				if (!bboxConGap(ax + A.bb.x, ay + A.bb.y, A.bb.w, A.bb.h,
					bx + B.bb.x, by + B.bb.y, B.bb.w, B.bb.h, gap)) {
					continue;
				}
				for (u = 0; u < A.pts.length; u++) {
					var a1 = [A.pts[u][0] + ax, A.pts[u][1] + ay];
					var a2 = [A.pts[(u + 1) % A.pts.length][0] + ax, A.pts[(u + 1) % A.pts.length][1] + ay];
					for (v = 0; v < B.pts.length; v++) {
						var b1 = [B.pts[v][0] + bx, B.pts[v][1] + by];
						var b2 = [B.pts[(v + 1) % B.pts.length][0] + bx, B.pts[(v + 1) % B.pts.length][1] + by];
						if (segmentosCortan(a1, a2, b1, b2)) {
							return false;
						}
					}
				}
			}
		}
		// Sin cruces de contornos: comprobar si una pieza quedó dentro del
		// material de la otra (los huecos no cuentan como material).
		for (i = 0; i < ca.length; i++) {
			if (dentroDe(b, ca[i].pts[0][0] + ax - bx, ca[i].pts[0][1] + ay - by, holes)) {
				return false;
			}
		}
		for (i = 0; i < cb.length; i++) {
			if (dentroDe(a, cb[i].pts[0][0] + bx - ax, cb[i].pts[0][1] + by - ay, holes)) {
				return false;
			}
		}
		if (gap > EPS) {
			for (i = 0; i < ca.length; i++) {
				var A2 = ca[i];
				for (j = 0; j < cb.length; j++) {
					var B2 = cb[j];
					if (!bboxConGap(ax + A2.bb.x, ay + A2.bb.y, A2.bb.w, A2.bb.h,
						bx + B2.bb.x, by + B2.bb.y, B2.bb.w, B2.bb.h, gap)) {
						continue;
					}
					for (u = 0; u < A2.pts.length; u++) {
						var c1 = [A2.pts[u][0] + ax, A2.pts[u][1] + ay];
						var c2 = [A2.pts[(u + 1) % A2.pts.length][0] + ax, A2.pts[(u + 1) % A2.pts.length][1] + ay];
						for (v = 0; v < B2.pts.length; v++) {
							var d1 = [B2.pts[v][0] + bx, B2.pts[v][1] + by];
							var d2 = [B2.pts[(v + 1) % B2.pts.length][0] + bx, B2.pts[(v + 1) % B2.pts.length][1] + by];
							if (distanciaSegmentos(c1, c2, d1, d2) < gap - 0.001) {
								return false;
							}
						}
					}
				}
			}
		}
		return true;
	}

	function buscarPosicionForma(info, colocadas, availW, availH, gap, holes, step) {
		var maxX = availW - info.w;
		var maxY = availH - info.h;
		if (maxX < -EPS || maxY < -EPS) {
			return null;
		}
		for (var y = 0; y <= maxY + EPS; y += step) {
			for (var x = 0; x <= maxX + EPS; x += step) {
				var ok = true;
				for (var i = 0; i < colocadas.length; i++) {
					var pl = colocadas[i];
					if (!bboxConGap(x, y, info.w, info.h, pl.x, pl.y, pl.w, pl.h, gap)) {
						continue;
					}
					if (!formasLibres(info, pl.info, x, y, pl.x, pl.y, gap, holes)) {
						ok = false;
						break;
					}
				}
				if (ok) {
					return { x: x, y: y };
				}
			}
		}
		return null;
	}

	function resultadoVacio(mode) {
		return {
			mode: mode,
			placements: [],
			overflow: 0,
			fitted: 0,
			cols: 0,
			rows: 0,
			bedsNeeded: 0,
			usedArea: 0,
			usedWidth: 0,
			usedHeight: 0,
			utilization: 0
		};
	}

	function finalizarResultado(result, total, bed, opts) {
		if (opts.center !== false) {
			centerBlock(result.placements, bed, num(opts.margin, 0));
		}
		result.fitted = result.placements.length;
		result.overflow = Math.max(0, total - result.fitted);
		result.bedsNeeded = result.fitted ? 1 : 0;
		var minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
		for (var i = 0; i < result.placements.length; i++) {
			var p = result.placements[i];
			if (p.x < minX) { minX = p.x; }
			if (p.y < minY) { minY = p.y; }
			if (p.x + p.w > maxX) { maxX = p.x + p.w; }
			if (p.y + p.h > maxY) { maxY = p.y + p.h; }
		}
		result.usedWidth = result.placements.length ? maxX - minX : 0;
		result.usedHeight = result.placements.length ? maxY - minY : 0;
		var totalArea = bed.w * bed.h;
		result.utilization = totalArea > 0
			? Math.min(100, Math.round((result.usedArea / totalArea) * 1000) / 10)
			: 0;
		return result;
	}

	function ordenarParaAcomodo(list, seed) {
		var a = list.slice();
		function area(p) { return p.w * p.h; }
		function maxlado(p) { return Math.max(p.w, p.h); }
		a.sort(function (p, q) {
			var d = 0;
			if (seed === 0) {
				d = area(q) - area(p) || maxlado(q) - maxlado(p) || q.h - p.h || q.w - p.w;
			} else if (seed === 1) {
				d = maxlado(q) - maxlado(p) || area(q) - area(p) || q.h - p.h;
			} else if (seed === 2) {
				d = q.h - p.h || q.w - p.w || area(q) - area(p);
			} else if (seed === 3) {
				d = q.w - p.w || q.h - p.h || area(q) - area(p);
			} else if (seed === 4) {
				d = area(p) - area(q) || maxlado(q) - maxlado(p);
			} else if (seed === 5) {
				d = 0;
			} else if (seed === 6) {
				d = (q.areaForma || area(q)) - (p.areaForma || area(p)) ||
					maxlado(q) - maxlado(p) || area(q) - area(p);
			} else {
				// Órdenes alternativos deterministas para buscar un acomodo más
				// compacto cuando el esfuerzo de búsqueda es alto.
				var ha = Math.sin(p.seq * 12.9898 + seed * 78.233) * 43758.5453;
				var hb = Math.sin(q.seq * 12.9898 + seed * 78.233) * 43758.5453;
				d = (ha - Math.floor(ha)) - (hb - Math.floor(hb));
			}
			return d || (p.seq - q.seq);
		});
		return a;
	}

	function pasoForma(bed, total) {
		var area = bed.w * bed.h;
		if (area > 600000 || total > 80) { return 3; }
		if (area > 180000 || total > 40) { return 2; }
		return 1;
	}

	/** Rasteriza la forma (con huecos si holes=true) a una rejilla de `res` mm. */
	function bitmapDesdeForma(info, holes, res) {
		var W = Math.max(1, Math.ceil(info.w / res));
		var H = Math.max(1, Math.ceil(info.h / res));
		var words = Math.ceil(W / 32);
		var rows = [];
		for (var i = 0; i < H; i++) {
			rows.push(new Uint32Array(words));
		}
		var cells = [];

		function marcarFila(r, x0, x1) {
			if (x1 < 0 || x0 > W * res) { return; }
			var c0 = Math.ceil(x0 / res - 0.5);
			var c1 = Math.floor(x1 / res - 0.5);
			if (c0 < 0) { c0 = 0; }
			if (c1 >= W) { c1 = W - 1; }
			for (var c = c0; c <= c1; c++) {
				var wi = c >> 5;
				var bit = 1 << (c & 31);
				if (!(rows[r][wi] & bit)) {
					rows[r][wi] |= bit;
					cells.push([r, c]);
				}
			}
		}

		function rellenar(polys, paridad) {
			for (var r = 0; r < H; r++) {
				var y = (r + 0.5) * res;
				var xs = [];
				for (var pi = 0; pi < polys.length; pi++) {
					var poly = polys[pi];
					for (var j = 0, k = poly.length - 1; j < poly.length; k = j++) {
						var ya = poly[k][1], yb = poly[j][1];
						if ((ya <= y && yb > y) || (yb <= y && ya > y)) {
							var xa = poly[k][0], xb = poly[j][0];
							xs.push(xa + (y - ya) * (xb - xa) / (yb - ya));
						}
					}
				}
				if (!xs.length) { continue; }
				xs.sort(function (a, b) { return a - b; });
				var desde = paridad ? 0 : 0;
				for (var t = desde; t + 1 < xs.length; t += 2) {
					marcarFila(r, xs[t], xs[t + 1]);
				}
			}
		}

		if (holes) {
			rellenar(info.all.map(function (c) { return c.pts; }), true);
		} else {
			for (var q = 0; q < info.solid.length; q++) {
				rellenar([info.solid[q].pts], true);
			}
		}

		// Piezas más delgadas que la rejilla: usar el rectángulo para no perderlas.
		if (!cells.length) {
			for (var r2 = 0; r2 < H; r2++) {
				for (var c2 = 0; c2 < W; c2++) {
					var wi2 = c2 >> 5;
					var bit2 = 1 << (c2 & 31);
					if (!(rows[r2][wi2] & bit2)) {
						rows[r2][wi2] |= bit2;
						cells.push([r2, c2]);
					}
				}
			}
		}
		return { w: W, h: H, rows: rows, cells: cells, res: res };
	}

	function bitmapSolapa(bmp, bedRows, cx, cy) {
		var wordShift = cx >> 5;
		var bitShift = cx & 31;
		for (var r = 0; r < bmp.rows.length; r++) {
			var pr = bmp.rows[r];
			var br = bedRows[cy + r];
			if (!br) { continue; }
			for (var k = 0; k < pr.length; k++) {
				var v = pr[k];
				if (!v) { continue; }
				if (bitShift) {
					var idx = k + wordShift;
					if (idx < br.length && ((v << bitShift) & br[idx])) { return true; }
					if (idx + 1 < br.length && ((v >>> (32 - bitShift)) & br[idx + 1])) { return true; }
				} else if (k + wordShift < br.length && (v & br[k + wordShift])) {
					return true;
				}
			}
		}
		return false;
	}

	function buscarPosicionBitmap(bmp, info, bedRows, availW, availH, colocadas, gap, holes) {
		var res = bmp.res;
		var maxCX = Math.floor((availW - info.w) / res + 1e-9);
		var maxCY = Math.floor((availH - info.h) / res + 1e-9);
		if (maxCX < 0 || maxCY < 0) {
			return null;
		}
		for (var cy = 0; cy <= maxCY; cy++) {
			for (var cx = 0; cx <= maxCX; cx++) {
				if (!bitmapSolapa(bmp, bedRows, cx, cy)) {
					var x = cx * res, y = cy * res;
					// La rejilla es un filtro rápido. La comprobación exacta con
					// los contornos evita que un pico fino o un hueco se colisionen.
					var ok = true;
					for (var i = 0; i < colocadas.length; i++) {
						var pl = colocadas[i];
						if (!bboxConGap(x, y, info.w, info.h, pl.x, pl.y, pl.info.w, pl.info.h, gap)) {
							continue;
						}
						if (!formasLibres(info, pl.info, x, y, pl.x, pl.y, gap, holes)) {
							ok = false;
							break;
						}
					}
					if (ok) {
						return { cx: cx, cy: cy, x: x, y: y };
					}
				}
			}
		}
		return null;
	}

	function marcarCama(bedRows, bedWc, bedHc, bmp, cx, cy, rad) {
		for (var i = 0; i < bmp.cells.length; i++) {
			var r = cy + bmp.cells[i][0];
			var c = cx + bmp.cells[i][1];
			for (var dr = -rad; dr <= rad; dr++) {
				var rr = r + dr;
				if (rr < 0 || rr >= bedHc) { continue; }
				for (var dc = -rad; dc <= rad; dc++) {
					var cc = c + dc;
					if (cc < 0 || cc >= bedWc) { continue; }
					bedRows[rr][cc >> 5] |= (1 << (cc & 31));
				}
			}
		}
	}

	function empaquetarForma(list, bed, opts, seed, cache) {
		var margin = num(opts.margin, 0);
		var gap = gapOpt(opts);
		var holes = opts.useHoles !== false;
		var useShape = opts.useShape !== false;
		var mode = modoRotacion(opts);
		var angles = angulosForma(mode);
		var availW = bed.w - margin * 2;
		var availH = bed.h - margin * 2;
		var result = resultadoVacio('shape');
		if (!list.length || availW <= 0 || availH <= 0) {
			result.overflow = list.length;
			return result;
		}
		var ordered = ordenarParaAcomodo(list, seed);
		var res = pasoForma(bed, list.length);
		var bedWc = Math.max(1, Math.ceil(availW / res));
		var bedHc = Math.max(1, Math.ceil(availH / res));
		var bedWords = Math.ceil(bedWc / 32);
		var bedRows = [];
		for (var bi = 0; bi < bedHc; bi++) {
			bedRows.push(new Uint32Array(bedWords));
		}
		var rad = Math.ceil(gap / res);
		cache = cache || { infos: {}, bitmaps: {} };
		var colocadas = [];
		for (var i = 0; i < ordered.length; i++) {
			var piece = ordered[i];
			var best = null;
			for (var ai = 0; ai < angles.length; ai++) {
				var rot = angles[ai];
				var ikey = piece.seq + '|' + rot + '|' + (useShape ? 1 : 0) + '|' + list.length;
				var info = cache.infos[ikey];
				if (!info) {
					info = prepararForma(piece, rot, useShape);
					cache.infos[ikey] = info;
				}
				if (info.w > availW + EPS || info.h > availH + EPS) {
					continue;
				}
				var bkey = ikey + '|' + (holes ? 1 : 0) + '|' + res;
				var bmp = cache.bitmaps[bkey];
				if (!bmp) {
					bmp = bitmapDesdeForma(info, holes, res);
					cache.bitmaps[bkey] = bmp;
				}
				var pos = buscarPosicionBitmap(bmp, info, bedRows, availW, availH, colocadas, gap, holes);
				if (!pos) {
					continue;
				}
				var rank = rot === 0 ? 0 : (rot === 90 ? 1 : (rot === 180 ? 2 : 3));
				var score = pos.y * 1000000 + pos.x * 1000 + rank;
				if (!best || score < best.score) {
					best = {
						score: score,
						cx: pos.cx,
						cy: pos.cy,
						x: pos.x,
						y: pos.y,
						w: info.w,
						h: info.h,
						rot: rot,
						info: info,
						bmp: bmp
					};
				}
			}
			if (!best) {
				continue;
			}
			result.placements.push({
				p: piece.index,
				x: margin + best.x,
				y: margin + best.y,
				w: best.w,
				h: best.h,
				rot: best.rot
			});
			colocadas.push({ x: best.x, y: best.y, info: best.info });
			marcarCama(bedRows, bedWc, bedHc, best.bmp, best.cx, best.cy, rad);
			result.usedArea += holes ? best.info.areaAll : best.info.areaSolid;
		}
		return finalizarResultado(result, list.length, bed, opts);
	}

	function podarLibres(free) {
		var out = [];
		for (var i = 0; i < free.length; i++) {
			var r = free[i];
			if (r.w <= EPS || r.h <= EPS) {
				continue;
			}
			var contained = false;
			for (var j = 0; j < free.length; j++) {
				if (i === j) { continue; }
				var q = free[j];
				if (r.x >= q.x - EPS && r.y >= q.y - EPS &&
					r.x + r.w <= q.x + q.w + EPS && r.y + r.h <= q.y + q.h + EPS) {
					if (r.x > q.x + EPS || r.y > q.y + EPS ||
						r.x + r.w < q.x + q.w - EPS || r.y + r.h < q.y + q.h - EPS ||
						j < i) {
						contained = true;
						break;
					}
				}
			}
			if (!contained) {
				out.push(r);
			}
		}
		return out;
	}

	function rectsSeCruzan(a, b) {
		return a.x < b.x + b.w - EPS && a.x + a.w > b.x + EPS &&
			a.y < b.y + b.h - EPS && a.y + a.h > b.y + EPS;
	}

	function empaquetarRectangulos(list, bed, opts, seed, heur) {
		var margin = num(opts.margin, 0);
		var gap = gapOpt(opts);
		var availW = bed.w - margin * 2;
		var availH = bed.h - margin * 2;
		var result = resultadoVacio('rect');
		if (!list.length || availW <= 0 || availH <= 0) {
			result.overflow = list.length;
			return result;
		}
		var ordered = ordenarParaAcomodo(list, seed);
		var angles = angulosRect(modoRotacion(opts));
		var free = [{ x: 0, y: 0, w: availW + gap, h: availH + gap }];
		for (var i = 0; i < ordered.length; i++) {
			var piece = ordered[i];
			var best = null;
			for (var ai = 0; ai < angles.length; ai++) {
				var rot = angles[ai];
				var ow = (rot === 90 || rot === 270) ? piece.h : piece.w;
				var oh = (rot === 90 || rot === 270) ? piece.w : piece.h;
				var ew = ow + gap, eh = oh + gap;
				for (var fi = 0; fi < free.length; fi++) {
					var fr = free[fi];
					if (ew > fr.w + EPS || eh > fr.h + EPS) {
						continue;
					}
					var score = heur === 'baf'
						? fr.w * fr.h - ew * eh
						: Math.min(fr.w - ew, fr.h - eh);
					var cand = {
						score: score,
						x: fr.x,
						y: fr.y,
						ow: ow,
						oh: oh,
						rot: rot,
						ew: ew,
						eh: eh
					};
					if (!best || cand.score < best.score - EPS ||
						(Math.abs(cand.score - best.score) <= EPS && (cand.y < best.y - EPS ||
							(Math.abs(cand.y - best.y) <= EPS && (cand.x < best.x - EPS ||
								(Math.abs(cand.x - best.x) <= EPS && cand.rot < best.rot)))))) {
						best = cand;
					}
				}
			}
			if (!best) {
				continue;
			}
			result.placements.push({
				p: piece.index,
				x: margin + best.x,
				y: margin + best.y,
				w: best.ow,
				h: best.oh,
				rot: best.rot
			});
			result.usedArea += (opts.useShape !== false && piece.areaForma != null)
				? piece.areaForma
				: piece.w * piece.h;
			var used = { x: best.x, y: best.y, w: best.ew, h: best.eh };
			var next = [];
			for (var k = 0; k < free.length; k++) {
				var r = free[k];
				if (!rectsSeCruzan(r, used)) {
					next.push(r);
					continue;
				}
				if (used.x > r.x + EPS) {
					next.push({ x: r.x, y: r.y, w: used.x - r.x, h: r.h });
				}
				if (used.x + used.w < r.x + r.w - EPS) {
					next.push({ x: used.x + used.w, y: r.y, w: r.x + r.w - (used.x + used.w), h: r.h });
				}
				if (used.y > r.y + EPS) {
					next.push({ x: r.x, y: r.y, w: r.w, h: used.y - r.y });
				}
				if (used.y + used.h < r.y + r.h - EPS) {
					next.push({ x: r.x, y: used.y + used.h, w: r.w, h: r.y + r.h - (used.y + used.h) });
				}
			}
			free = podarLibres(next);
		}
		return finalizarResultado(result, list.length, bed, opts);
	}

	/** ¿Es `nuevo` mejor que `actual`? */
	function resultadoMejor(actual, nuevo) {
		if (!nuevo) { return false; }
		if (!actual) { return true; }
		if (nuevo.fitted !== actual.fitted) {
			return nuevo.fitted > actual.fitted;
		}
		if (Math.abs(nuevo.usedArea - actual.usedArea) > 0.5) {
			return nuevo.usedArea > actual.usedArea;
		}
		var ba = actual.usedWidth * actual.usedHeight;
		var bb = nuevo.usedWidth * nuevo.usedHeight;
		if (Math.abs(ba - bb) > 0.5) {
			return bb < ba;
		}
		if (Math.abs(nuevo.usedHeight - actual.usedHeight) > 0.5) {
			return nuevo.usedHeight < actual.usedHeight;
		}
		return nuevo.usedWidth < actual.usedWidth;
	}

	function intentosBusqueda(opts) {
		var sortBy = opts && opts.sortBy ? opts.sortBy : 'auto';
		if (sortBy !== 'auto') {
			var mapa = { area: 0, max: 1, height: 2, width: 3, input: 5, shapeArea: 6 };
			return [mapa[sortBy] == null ? 0 : mapa[sortBy]];
		}
		var e = Math.round(num(opts.effort, 2));
		if (e <= 1) { return [0, 1]; }
		if (e === 2) { return [0, 1, 2, 3]; }
		if (e === 3) { return [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]; }
		if (e >= 4) { return [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15]; }
		return [0, 1, 2, 3];
	}

	function rectNestLayout(pieces, bed, opts) {
		opts = opts || {};
		bed = clampBed(bed);
		var list = cleanPieces(pieces);
		var result = resultadoVacio('rect');
		if (!list.length) { return result; }
		var seeds = intentosBusqueda(opts);
		var best = null;
		for (var i = 0; i < seeds.length; i++) {
			var r = empaquetarRectangulos(list, bed, opts, seeds[i], 'bssf');
			if (resultadoMejor(best, r)) { best = r; }
			if (Math.round(num(opts.effort, 2)) >= 3) {
				var r2 = empaquetarRectangulos(list, bed, opts, seeds[i], 'baf');
				if (resultadoMejor(best, r2)) { best = r2; }
			}
		}
		return best || result;
	}

	function shapeNestLayout(pieces, bed, opts) {
		opts = opts || {};
		bed = clampBed(bed);
		var list = cleanPieces(pieces);
		var result = resultadoVacio('shape');
		if (!list.length) { return result; }
		var seeds = intentosBusqueda(opts);
		var best = null;
		var cache = { infos: {}, bitmaps: {} };
		for (var i = 0; i < seeds.length; i++) {
			var r = empaquetarForma(list, bed, opts, seeds[i], cache);
			if (resultadoMejor(best, r)) { best = r; }
		}
		return best || result;
	}

	function autoNestLayout(pieces, bed, opts) {
		opts = opts || {};
		var list = cleanPieces(pieces);
		var complex = false;
		if (opts.useShape !== false) {
			for (var i = 0; i < list.length; i++) {
				var sh = list[i].shape;
				if (sh && !esRectangulo(sh, list[i].w, list[i].h)) {
					complex = true;
					break;
				}
			}
		}
		if (!complex) {
			return rectNestLayout(list, bed, opts);
		}
		// El acomodo por forma no siempre gana: en círculos o piezas simples
		// una cuadrícula de rectángulos puede colocar más. Se prueban ambos y
		// se queda el que más piezas coloque y, a igualdad, el más compacto.
		var porForma = shapeNestLayout(list, bed, opts);
		var porRect = rectNestLayout(list, bed, opts);
		return resultadoMejor(porRect, porForma) ? porForma : porRect;
	}

	/**
	 * Llena mesas sucesivamente: coloca lo que cabe en una, crea otra con el
	 * resto y repite. `maxSheets = 0` significa automático (sin límite práctico).
	 */
	function multiSheetLayout(strategy, pieces, bed, opts) {
		opts = opts || {};
		bed = clampBed(bed);
		var remaining = (pieces || []).slice();
		var boards = [];
		var maxSheets = Math.round(num(opts.maxSheets, 0));
		var limite = maxSheets > 0 ? Math.min(maxSheets, 100) : 60;
		while (remaining.length && boards.length < limite) {
			var r = buildLayout(strategy || 'auto', remaining, bed, opts);
			if (!r.placements || !r.placements.length) {
				break;
			}
			boards.push(r);
			var counts = {};
			r.placements.forEach(function (pl) {
				counts[pl.p] = (counts[pl.p] || 0) + 1;
			});
			var next = [];
			remaining.forEach(function (p) {
				var c = counts[p.index] || 0;
				if (c > 0) {
					counts[p.index] = c - 1;
				} else {
					next.push(p);
				}
			});
			remaining = next;
		}
		if (!boards.length) {
			var empty = resultadoVacio(strategy || 'auto');
			empty.overflow = remaining.length;
			return empty;
		}
		boards.forEach(function (b) {
			if (b.usedArea == null) {
				var ua = 0;
				b.placements.forEach(function (pl) { ua += pl.w * pl.h; });
				b.usedArea = ua;
			}
			if (b.utilization == null) {
				var total = bed.w * bed.h;
				b.utilization = total > 0
					? Math.min(100, Math.round((b.usedArea / total) * 1000) / 10)
					: 0;
			}
		});
		if (boards.length === 1) {
			return boards[0];
		}
		var flat = [];
		var totalUsed = 0;
		boards.forEach(function (b, bi) {
			b.placements.forEach(function (pl) {
				pl.board = bi;
				flat.push(pl);
			});
			totalUsed += b.usedArea;
		});
		var totalArea = bed.w * bed.h * boards.length;
		return {
			mode: 'multi',
			placements: flat,
			boards: boards,
			overflow: remaining.length,
			fitted: flat.length,
			cols: 0,
			rows: 0,
			bedsNeeded: boards.length,
			usedArea: totalUsed,
			utilization: totalArea > 0
				? Math.min(100, Math.round((totalUsed / totalArea) * 1000) / 10)
				: 0
		};
	}

	/** Repetición de una sola pieza (cuadrícula, ladrillo y variante girada). */
	function fillLayout(pieces, bed, opts) {
		opts = opts || {};
		bed = clampBed(bed);
		var margin = num(opts.margin, 0);
		var gapX = num(opts.gapX, 0);
		var gapY = num(opts.gapY, 0);
		var rotate = !!opts.rotate;
		var brick = !!opts.brick;
		var center = opts.center !== false;
		var maxCopies = Math.floor(num(opts.maxCopies, 0));
		var manual = !!opts.manual;
		var manCols = Math.max(1, Math.round(num(opts.cols, 1)));
		var manRows = Math.max(1, Math.round(num(opts.rows, 1)));
		var list = cleanPieces(pieces);

		var result = {
			mode: 'fill',
			placements: [],
			overflow: 0,
			fitted: 0,
			cols: 0,
			rows: 0,
			variant: '',
			bedsNeeded: 0
		};

		if (!list.length) {
			return result;
		}

		var piece = list[0];
		var availW = bed.w - margin * 2;
		var availH = bed.h - margin * 2;

		if (availW <= 0 || availH <= 0) {
			return result;
		}

		function distribute(w, h, useBrick, rot) {
			var cells = [];
			var y = 0;
			var row = 0;
			while (y + h <= availH + EPS) {
				var x = (useBrick && row % 2 === 1) ? (w / 2 + gapX / 2) : 0;
				while (x + w <= availW + EPS) {
					cells.push({ x: x, y: y, w: w, h: h, rot: rot });
					x += w + gapX;
				}
				y += h + gapY;
				row += 1;
			}
			return cells;
		}

		// Manual: exactamente las columnas × filas pedidas, con la misma separación.
		function manualCells(w, h, useBrick, rot) {
			var cells = [];
			for (var row = 0; row < manRows; row++) {
				for (var col = 0; col < manCols; col++) {
					var bx = (useBrick && row % 2 === 1) ? (w / 2 + gapX / 2) : 0;
					cells.push({ x: bx + col * (w + gapX), y: row * (h + gapY), w: w, h: h, rot: rot });
				}
			}
			return cells;
		}

		function fueraDeArea(cells) {
			var n = 0;
			for (var q = 0; q < cells.length; q++) {
				var c = cells[q];
				if (c.x < -EPS || c.y < -EPS || c.x + c.w > availW + EPS || c.y + c.h > availH + EPS) { n++; }
			}
			return n;
		}

		// El patrón (cuadrícula / ladrillo) lo elige el usuario; rotar compite dentro de ese patrón.
		var style = brick ? 'Ladrillo' : 'Cuadrícula';
		var variants = [{ name: style, cells: manual ? manualCells(piece.w, piece.h, brick, 0) : distribute(piece.w, piece.h, brick, 0) }];
		if (rotate) {
			variants.push({ name: style + ' girada', cells: manual ? manualCells(piece.h, piece.w, brick, 90) : distribute(piece.h, piece.w, brick, 90) });
		}

		var best = variants[0];
		if (manual) {
			var bestFuera = fueraDeArea(best.cells);
			for (var vm = 1; vm < variants.length; vm++) {
				var vf = fueraDeArea(variants[vm].cells);
				if (vf < bestFuera) { best = variants[vm]; bestFuera = vf; }
			}
		} else {
			for (var v = 1; v < variants.length; v++) {
				if (variants[v].cells.length > best.cells.length) {
					best = variants[v];
				}
			}
		}

		var cells = best.cells;
		var truncated = false;
		if (!manual && maxCopies > 0 && cells.length > maxCopies) {
			cells = cells.slice(0, maxCopies);
			truncated = true;
		}

		var ox = margin;
		var oy = margin;

		if (center && cells.length) {
			var maxX = 0;
			var maxY = 0;
			cells.forEach(function (c) {
				if (c.x + c.w > maxX) { maxX = c.x + c.w; }
				if (c.y + c.h > maxY) { maxY = c.y + c.h; }
			});
			ox += Math.max(0, (availW - maxX) / 2);
			oy += Math.max(0, (availH - maxY) / 2);
		}

		var rows = 0;
		var lastY = null;
		cells.forEach(function (c) {
			result.placements.push({ p: piece.index, x: ox + c.x, y: oy + c.y, w: c.w, h: c.h, rot: c.rot });
			if (lastY === null || Math.abs(c.y - lastY) > EPS) {
				rows += 1;
				lastY = c.y;
			}
		});

		result.variant = best.name;
		result.fitted = result.placements.length;
		result.rows = rows;
		result.cols = rows > 0 ? Math.round(result.placements.length / rows) : 0;
		result.bedsNeeded = result.fitted ? 1 : 0;
		result.truncated = truncated;
		result.capacity = best.cells.length;
		result.manual = manual;
		if (manual) { result.overflow = fueraDeArea(cells); }
		return result;
	}

	function buildLayout(mode, pieces, bed, opts) {
		if (mode === 'grid') {
			return gridLayout(pieces, bed, opts);
		}
		if (mode === 'fill') {
			return fillLayout(pieces, bed, opts);
		}
		if (mode === 'rect') {
			return rectNestLayout(pieces, bed, opts);
		}
		return autoNestLayout(pieces, bed, opts);
	}

	var api = {
		gridLayout: gridLayout,
		nestLayout: nestLayout,
		rectNestLayout: rectNestLayout,
		shapeNestLayout: shapeNestLayout,
		autoNestLayout: autoNestLayout,
		multiSheetLayout: multiSheetLayout,
		fillLayout: fillLayout,
		buildLayout: buildLayout,
		usedPercent: usedPercent,
		centerBlock: centerBlock,
		_cleanPieces: cleanPieces,
		_formasLibres: formasLibres,
		_prepararForma: prepararForma,
		_dentroDe: dentroDe,
		_segmentosCortan: segmentosCortan
	};

	global.Layout = api;

	if (typeof module !== 'undefined' && module.exports) {
		module.exports = api;
	}
})(typeof window !== 'undefined' ? window : globalThis);
