/*
 * Previsualización de la cama en <canvas>.
 * Dibuja el tapete, la cuadrícula, el margen, las piezas y las capas de la herramienta
 * (líneas de corte, marcos, marcas de registro…).
 */
(function (global) {
	'use strict';

	var COLORS = {
		matTop: '#f4f1e9',
		matBottom: '#e7e3d8',
		matEdge: '#b5ae9f',
		grid: 'rgba(20, 30, 40, .07)',
		gridStrong: 'rgba(20, 30, 40, .12)',
		margin: 'rgba(45, 140, 235, .55)',
		pieceFill: 'rgba(45, 140, 235, .16)',
		pieceStroke: 'rgba(45, 140, 235, .95)',
		pieceText: '#174a7d',
		outside: '#141414'
	};

	function niceStep(mm, minPx, scale) {
		var steps = [5, 10, 20, 25.4, 50, 100, 200, 500];
		for (var i = 0; i < steps.length; i++) {
			if (steps[i] * scale >= minPx) {
				return steps[i];
			}
		}
		return steps[steps.length - 1];
	}

	function roundRect(ctx, x, y, w, h, r) {
		var rr = Math.max(0, Math.min(r, w / 2, h / 2));
		ctx.beginPath();
		ctx.moveTo(x + rr, y);
		ctx.arcTo(x + w, y, x + w, y + h, rr);
		ctx.arcTo(x + w, y + h, x, y + h, rr);
		ctx.arcTo(x, y + h, x, y, rr);
		ctx.arcTo(x, y, x + w, y, rr);
		ctx.closePath();
	}

	function worldOf(bed, scene) {
		var w = { x0: 0, y0: 0, x1: bed.w, y1: bed.h };

		function add(x0, y0, x1, y1) {
			if (x0 < w.x0) { w.x0 = x0; }
			if (y0 < w.y0) { w.y0 = y0; }
			if (x1 > w.x1) { w.x1 = x1; }
			if (y1 > w.y1) { w.y1 = y1; }
		}

		(scene.placements || []).forEach(function (p) {
			add(p.x, p.y, p.x + p.w, p.y + p.h);
		});

		(scene.overlays || []).forEach(function (o) {
			if (o.type === 'line') {
				add(Math.min(o.x1, o.x2), Math.min(o.y1, o.y2), Math.max(o.x1, o.x2), Math.max(o.y1, o.y2));
			} else if (o.type === 'rect') {
				add(o.x, o.y, o.x + o.w, o.y + o.h);
			} else if (o.type === 'circle') {
				add(o.cx - o.r, o.cy - o.r, o.cx + o.r, o.cy + o.r);
			} else if (o.type === 'arc') {
				add(o.cx - o.r, o.cy - o.r, o.cx + o.r, o.cy + o.r);
			} else if (o.type === 'poly' && o.pts && o.pts.length) {
				var bx0 = o.pts[0][0], by0 = o.pts[0][1], bx1 = bx0, by1 = by0;
				for (var pi = 1; pi < o.pts.length; pi++) {
					if (o.pts[pi][0] < bx0) { bx0 = o.pts[pi][0]; }
					if (o.pts[pi][0] > bx1) { bx1 = o.pts[pi][0]; }
					if (o.pts[pi][1] < by0) { by0 = o.pts[pi][1]; }
					if (o.pts[pi][1] > by1) { by1 = o.pts[pi][1]; }
				}
				add(bx0, by0, bx1, by1);
			}
		});

		// La cama (objetivo) también forma parte del encuadre.
		if (scene.cama) {
			add(0, 0, scene.cama.w, scene.cama.h);
		}

		// margen visual
		w.x0 -= 1;
		w.y0 -= 1;
		w.x1 += 1;
		w.y1 += 1;
		return w;
	}

	function drawOverlay(ctx, o, sx, sy, offX, offY) {
		ctx.save();
		ctx.strokeStyle = o.color || 'rgba(0,0,0,.6)';
		ctx.lineWidth = o.width || 1;
		if (o.dash) {
			ctx.setLineDash(o.dash);
		}
		if (o.type === 'line') {
			ctx.beginPath();
			ctx.moveTo(offX + o.x1 * sx, offY + o.y1 * sy);
			ctx.lineTo(offX + o.x2 * sx, offY + o.y2 * sy);
			ctx.stroke();
		} else if (o.type === 'rect') {
			roundRect(ctx, offX + o.x * sx, offY + o.y * sy, o.w * sx, o.h * sy, (o.radius || 0) * sx);
			ctx.stroke();
		} else if (o.type === 'circle') {
			ctx.beginPath();
			ctx.arc(offX + o.cx * sx, offY + o.cy * sy, Math.max(1, o.r * sx), 0, Math.PI * 2);
			ctx.stroke();
		} else if (o.type === 'arc') {
			ctx.beginPath();
			ctx.arc(offX + o.cx * sx, offY + o.cy * sy, Math.max(1, o.r * sx), o.start, o.end, o.end < o.start);
			ctx.stroke();
		} else if (o.type === 'poly' && o.pts && o.pts.length) {
			ctx.beginPath();
			ctx.moveTo(offX + o.pts[0][0] * sx, offY + o.pts[0][1] * sy);
			for (var pi = 1; pi < o.pts.length; pi++) {
				ctx.lineTo(offX + o.pts[pi][0] * sx, offY + o.pts[pi][1] * sy);
			}
			ctx.closePath();
			ctx.stroke();
		}
		ctx.restore();
	}

	function buscarPieza(fuente, p) {
		if (!fuente) { return null; }
		for (var i = 0; i < fuente.length; i++) {
			if (fuente[i].index === p) { return fuente[i]; }
		}
		return null;
	}

	function esFormaCompleja(shape) {
		if (!shape || !shape.length) { return false; }
		if (shape.length > 1) { return true; }
		var c = shape[0];
		if (!c || c.length < 3) { return false; }
		if (c.length !== 4) { return true; }
		var minx = Infinity, miny = Infinity, maxx = -Infinity, maxy = -Infinity, area = 0;
		for (var i = 0, j = c.length - 1; i < c.length; j = i++) {
			var x = c[i][0], y = c[i][1];
			if (x < minx) { minx = x; }
			if (y < miny) { miny = y; }
			if (x > maxx) { maxx = x; }
			if (y > maxy) { maxy = y; }
			area += c[j][0] * y - x * c[j][1];
		}
		return Math.abs(area / 2) < 0.94 * (maxx - minx) * (maxy - miny);
	}

	/** Traza los contornos reales de una pieza ya girada, en coordenadas de pantalla. */
	function trazarFormaPieza(ctx, ps, pl, offX, offY, sx, sy) {
		var shape = ps.shape || [];
		ctx.beginPath();
		for (var i = 0; i < shape.length; i++) {
			var c = shape[i];
			for (var j = 0; j < c.length; j++) {
				var x = c[j][0], y = c[j][1];
				var tx = x, ty = y;
				if (pl.rot === 90) {
					tx = ps.h - y; ty = x;
				} else if (pl.rot === 180) {
					tx = ps.w - x; ty = ps.h - y;
				} else if (pl.rot === 270) {
					tx = y; ty = ps.w - x;
				}
				var rw = (pl.rot === 90 || pl.rot === 270) ? ps.h : ps.w;
				var rh = (pl.rot === 90 || pl.rot === 270) ? ps.w : ps.h;
				if (pl.mirror === 'h') { tx = rw - tx; }
				else if (pl.mirror === 'v') { ty = rh - ty; }
				var X = offX + (pl.x + tx) * sx;
				var Y = offY + (pl.y + ty) * sy;
				if (j === 0) { ctx.moveTo(X, Y); } else { ctx.lineTo(X, Y); }
			}
			ctx.closePath();
		}
	}

	/* Dibuja el recorte de la miniatura real que corresponde a una pieza colocada
	   (respeta el giro de 90° y el espejo que usa la herramienta). */
	function dibujarImagenPieza(ctx, pl, pic, fuente, offX, offY, sx, sy) {
		var ps = buscarPieza(fuente, pl.p);
		if (!ps) { return false; }
		var img = pic.img;
		var iw = img.naturalWidth || img.width;
		var ih = img.naturalHeight || img.height;
		if (!iw || !ih || !(pic.w > 0) || !(pic.h > 0)) { return false; }
		var rx = (ps.x - pic.x) / pic.w * iw;
		var ry = (ps.y - pic.y) / pic.h * ih;
		var rw = ps.w / pic.w * iw;
		var rh = ps.h / pic.h * ih;
		if (!(rw > 0) || !(rh > 0)) { return false; }
		rx = Math.max(0, Math.min(iw, rx));
		ry = Math.max(0, Math.min(ih, ry));
		rw = Math.min(rw, iw - rx);
		rh = Math.min(rh, ih - ry);
		if (!(rw > 0) || !(rh > 0)) { return false; }
		var dx = offX + pl.x * sx;
		var dy = offY + pl.y * sy;
		var dw = Math.max(1, pl.w * sx);
		var dh = Math.max(1, pl.h * sy);
		var rr = Math.min(2.5, dw / 4, dh / 4);
		ctx.save();
		if (esFormaCompleja(ps.shape)) {
			trazarFormaPieza(ctx, ps, pl, offX, offY, sx, sy);
			ctx.clip('evenodd');
		} else {
			roundRect(ctx, dx, dy, dw, dh, rr);
			ctx.clip();
		}
		ctx.translate(dx + dw / 2, dy + dh / 2);
		if (pl.rot) { ctx.rotate(pl.rot * Math.PI / 180); }
		if (pl.mirror === 'h') { ctx.scale(-1, 1); } else if (pl.mirror === 'v') { ctx.scale(1, -1); }
		var uw = dw, uh = dh;
		if (pl.rot === 90 || pl.rot === 270) { uw = dh; uh = dw; }
		try { ctx.drawImage(img, rx, ry, rw, rh, -uw / 2, -uh / 2, uw, uh); } catch (e) { ctx.restore(); return false; }
		ctx.restore();
		return true;
	}

	/** Vista previa de varias capas: dibuja cada grupo con el motor normal y los compone. */
	function drawMulti(canvas, state) {
		var bed = state.bed || { w: 300, h: 300 };
		var scene = state.scene || { placements: [], overlays: [] };
		var sheets = state.sheets || [];
		var host = canvas.parentElement;
		var availW = Math.max(180, host ? host.clientWidth : 320);
		var availH = state.maxHeight || 420;
		var rendered = [];
		var maxW = 0, maxH = 0;
		for (var i = 0; i < sheets.length; i++) {
			var sh = sheets[i] || {};
			var tmp = document.createElement('canvas');
			var sub = draw(tmp, {
				bed: bed,
				scene: {
					placements: sh.placements || [],
					overlays: sh.overlays || scene.overlays || [],
					cama: scene.cama || null
				},
				margin: state.margin,
				picture: state.picture,
				fuente: state.fuente,
				zoom: 1,
				panX: 0,
				panY: 0,
				maxHeight: state.maxHeight,
				sheets: null
			});
			rendered.push({ canvas: tmp, cssW: sub.cssW, cssH: sub.cssH });
			if (sub.cssW > maxW) { maxW = sub.cssW; }
			if (sub.cssH > maxH) { maxH = sub.cssH; }
		}
		var n = rendered.length;
		var cols = Math.min(n, 4);
		var rows = Math.ceil(n / cols);
		var gap = 12, labelH = 16;
		var totalW = cols * maxW + (cols - 1) * gap;
		var totalH = rows * (maxH + labelH) + (rows - 1) * gap;
		var scale = Math.min(availW / totalW, availH / totalH);
		if (!isFinite(scale) || scale <= 0) { scale = 1; }
		scale = Math.min(1, scale);
		var cssW = Math.max(1, Math.round(totalW * scale));
		var cssH = Math.max(1, Math.round(totalH * scale));
		var dpr = global.devicePixelRatio || 1;
		canvas.style.width = cssW + 'px';
		canvas.style.height = cssH + 'px';
		canvas.width = Math.round(cssW * dpr);
		canvas.height = Math.round(cssH * dpr);
		var ctx = canvas.getContext('2d');
		if (!ctx) { return { cssW: cssW, cssH: cssH }; }
		ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
		ctx.clearRect(0, 0, cssW, cssH);
		var zView = state.zoom || 1;
		var panX = state.panX || 0;
		var panY = state.panY || 0;
		if (zView !== 1 || panX || panY) {
			ctx.translate(panX, panY);
			ctx.translate(cssW / 2, cssH / 2);
			ctx.scale(zView, zView);
			ctx.translate(-cssW / 2, -cssH / 2);
		}
		ctx.font = '600 11px "Segoe UI", system-ui, sans-serif';
		ctx.textBaseline = 'alphabetic';
		ctx.fillStyle = '#cfe3ff';
		for (var k = 0; k < n; k++) {
			var col = k % cols;
			var row = Math.floor(k / cols);
			var cx = col * (maxW + gap);
			var cy = row * (maxH + labelH + gap);
			ctx.fillText('Capa ' + (k + 1), cx + 2, cy + 11);
			ctx.drawImage(
				rendered[k].canvas,
				0, 0, rendered[k].canvas.width, rendered[k].canvas.height,
				cx, cy + labelH,
				rendered[k].cssW * scale, rendered[k].cssH * scale
			);
		}
		return { cssW: cssW, cssH: cssH, scale: scale * zView, zoom: zView };
	}

	function draw(canvas, state) {
		if (state.sheets && state.sheets.length > 1) {
			return drawMulti(canvas, state);
		}
		var bed = state.bed || { w: 300, h: 300 };
		var scene = state.scene || { placements: [], overlays: [] };

		var host = canvas.parentElement;
		var availW = Math.max(180, host ? host.clientWidth : 320);
		var availH = state.maxHeight || 420;
		var world = worldOf(bed, scene);
		var worldW = Math.max(1, world.x1 - world.x0);
		var worldH = Math.max(1, world.y1 - world.y0);

		var cssW = availW;
		var cssH = (availW * worldH) / worldW;
		if (cssH > availH) {
			cssH = availH;
			cssW = (availH * worldW) / worldH;
		}
		cssW = Math.round(cssW);
		cssH = Math.round(cssH);

		var dpr = global.devicePixelRatio || 1;
		canvas.style.width = cssW + 'px';
		canvas.style.height = cssH + 'px';
		canvas.width = Math.round(cssW * dpr);
		canvas.height = Math.round(cssH * dpr);

		var ctx = canvas.getContext('2d');
		if (!ctx) {
			return { cssW: cssW, cssH: cssH };
		}
		ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
		ctx.clearRect(0, 0, cssW, cssH);

		// Zoom / desplazamiento de la vista (alrededor del centro del lienzo).
		var zView = state.zoom || 1;
		var panX = state.panX || 0;
		var panY = state.panY || 0;
		if (zView !== 1 || panX || panY) {
			ctx.translate(panX, panY);
			ctx.translate(cssW / 2, cssH / 2);
			ctx.scale(zView, zView);
			ctx.translate(-cssW / 2, -cssH / 2);
		}

		var sx = cssW / worldW;
		var sy = cssH / worldH;
		var offX = -world.x0 * sx;
		var offY = -world.y0 * sy;

		var bx = offX;
		var by = offY;
		var bw = bed.w * sx;
		var bh = bed.h * sy;

		// --- tapete ---
		var grad = ctx.createLinearGradient(0, by, 0, by + bh);
		grad.addColorStop(0, COLORS.matTop);
		grad.addColorStop(1, COLORS.matBottom);
		ctx.save();
		ctx.shadowColor = 'rgba(0,0,0,.5)';
		ctx.shadowBlur = 12;
		ctx.shadowOffsetY = 2;
		roundRect(ctx, bx, by, bw, bh, 6);
		ctx.fillStyle = grad;
		ctx.fill();
		ctx.restore();

		ctx.save();
		roundRect(ctx, bx + 0.5, by + 0.5, bw - 1, bh - 1, 6);
		ctx.strokeStyle = COLORS.matEdge;
		ctx.lineWidth = 1;
		ctx.stroke();
		ctx.restore();

		// --- cuadrícula ---
		var step = niceStep(bed.grid || 25.4, 12, sx);
		ctx.save();
		roundRect(ctx, bx, by, bw, bh, 6);
		ctx.clip();
		ctx.lineWidth = 1;
		for (var gx = step; gx < bed.w; gx += step) {
			var px = bx + gx * sx;
			ctx.strokeStyle = Math.abs(gx % (step * 4)) < 0.001 ? COLORS.gridStrong : COLORS.grid;
			ctx.beginPath();
			ctx.moveTo(Math.round(px) + 0.5, by);
			ctx.lineTo(Math.round(px) + 0.5, by + bh);
			ctx.stroke();
		}
		for (var gy = step; gy < bed.h; gy += step) {
			var py = by + gy * sy;
			ctx.strokeStyle = Math.abs(gy % (step * 4)) < 0.001 ? COLORS.gridStrong : COLORS.grid;
			ctx.beginPath();
			ctx.moveTo(bx, Math.round(py) + 0.5);
			ctx.lineTo(bx + bw, Math.round(py) + 0.5);
			ctx.stroke();
		}
		ctx.restore();

		// --- imagen de fondo (vista previa de siluetas) ---
		var pic = state.picture;
		if (pic && pic.img && !pic.porPieza) {
			ctx.save();
			ctx.globalAlpha = 0.95;
			try { ctx.drawImage(pic.img, offX + pic.x * sx, offY + pic.y * sy, pic.w * sx, pic.h * sy); } catch (ePic) {}
			ctx.restore();
		}

		// --- cama objetivo (tamaño al que se llevará la mesa) ---
		var cama = scene.cama;
		var areaW = bed.w;
		var areaH = bed.h;
		if (cama && (Math.abs(cama.w - bed.w) > 0.5 || Math.abs(cama.h - bed.h) > 0.5)) {
			ctx.save();
			roundRect(ctx, bx, by, cama.w * sx, cama.h * sy, 6);
			ctx.fillStyle = 'rgba(45, 140, 235, .07)';
			ctx.fill();
			ctx.setLineDash([6, 4]);
			ctx.strokeStyle = 'rgba(45, 140, 235, .95)';
			ctx.lineWidth = 1.5;
			ctx.stroke();
			ctx.restore();
			areaW = cama.w;
			areaH = cama.h;
		}

		// --- margen de seguridad, medido desde la cama ---
		var margin = state.margin || 0;
		if (margin > 0) {
			ctx.save();
			ctx.setLineDash([4, 3]);
			ctx.strokeStyle = COLORS.margin;
			ctx.lineWidth = 1;
			ctx.strokeRect(
				bx + margin * sx + 0.5,
				by + margin * sy + 0.5,
				Math.max(0, (areaW - margin * 2) * sx),
				Math.max(0, (areaH - margin * 2) * sy)
			);
			ctx.restore();
		}

		// --- capas explícitamente bajo las piezas ---
		(scene.overlays || []).forEach(function (o) {
			if (o.layer === 'under') {
				drawOverlay(ctx, o, sx, sy, offX, offY);
			}
		});

		// --- piezas ---
		var placements = scene.placements || [];
		placements.forEach(function (pl, i) {
			var x = offX + pl.x * sx;
			var y = offY + pl.y * sy;
			var pw = Math.max(1, pl.w * sx);
			var ph = Math.max(1, pl.h * sy);
			var r = Math.min(2.5, pw / 4, ph / 4);
			var ps = buscarPieza(state.fuente, pl.p);
			var forma = ps && esFormaCompleja(ps.shape);

			var conImagen = false;
			if (pic && pic.img && pic.porPieza && state.fuente && state.fuente.length) {
				conImagen = dibujarImagenPieza(ctx, pl, pic, state.fuente, offX, offY, sx, sy);
			}
			// En Siluetas la foto de fondo ya se dibujó para la primera pieza: tampoco lleva marco.
			if (!conImagen && pic && pic.img && !pic.porPieza && state.fuente && state.fuente.length && pl.p === state.fuente[0].index) {
				conImagen = true;
			}

			if (forma) {
				trazarFormaPieza(ctx, ps, pl, offX, offY, sx, sy);
				if (!conImagen) {
					ctx.fillStyle = COLORS.pieceFill;
					ctx.fill('evenodd');
					ctx.strokeStyle = COLORS.pieceStroke;
					ctx.lineWidth = 1;
					ctx.stroke();
				} else {
					ctx.strokeStyle = COLORS.pieceStroke;
					ctx.lineWidth = 1;
					ctx.stroke();
				}
			} else {
				roundRect(ctx, x, y, pw, ph, r);
				if (!conImagen) {
					ctx.fillStyle = COLORS.pieceFill;
					ctx.fill();
					ctx.strokeStyle = COLORS.pieceStroke;
					ctx.lineWidth = 1;
					ctx.stroke();
				}
			}
			if (!conImagen) {
				if (pl.rot) {
					ctx.save();
					ctx.strokeStyle = COLORS.pieceText;
					ctx.globalAlpha = 0.75;
					ctx.lineWidth = 1;
					ctx.beginPath();
					ctx.arc(x + pw - 4, y + 4, 2.4, Math.PI * 0.2, Math.PI * 1.5);
					ctx.stroke();
					ctx.restore();
				}

				if (pw > 15 && ph > 11) {
					var label = String(pl.label != null ? pl.label : i + 1);
					ctx.save();
					ctx.fillStyle = COLORS.pieceText;
					ctx.textAlign = 'center';
					ctx.textBaseline = 'middle';
					ctx.globalAlpha = 0.92;

					// el reflejo se ve en la etiqueta
					if (pl.mirror === 'h') {
						ctx.translate(x + pw / 2, y + ph / 2);
						ctx.scale(-1, 1);
						ctx.translate(-(x + pw / 2), -(y + ph / 2));
					} else if (pl.mirror === 'v') {
						ctx.translate(x + pw / 2, y + ph / 2);
						ctx.scale(1, -1);
						ctx.translate(-(x + pw / 2), -(y + ph / 2));
					}

					if (pw > 42 && ph > 30) {
						ctx.font = '600 9px "Segoe UI", system-ui, sans-serif';
						ctx.fillText(label, x + pw / 2, y + ph / 2 - 5);
						ctx.globalAlpha = 0.66;
						ctx.font = '8px "Segoe UI", system-ui, sans-serif';
						ctx.fillText(Math.round(pl.w) + '×' + Math.round(pl.h), x + pw / 2, y + ph / 2 + 6);
					} else {
						ctx.font = '600 8.5px "Segoe UI", system-ui, sans-serif';
						ctx.fillText(label, x + pw / 2, y + ph / 2);
					}
					ctx.restore();
				}
			}
			// Con la miniatura real de la pieza no se dibuja marco, relleno ni etiqueta:
			// el PNG se ve tal cual sobre la cama (los transparentes dejan ver la cuadrícula).
		});

		// --- capas sobre las piezas (cortes, guías y contornos) ---
		(scene.overlays || []).forEach(function (o) {
			if (o.layer !== 'under') {
				drawOverlay(ctx, o, sx, sy, offX, offY);
			}
		});

		return { cssW: cssW, cssH: cssH, scale: sx * zView, zoom: zView };
	}

	var api = { draw: draw, _niceStep: niceStep, _worldOf: worldOf };
	global.Preview = api;

	if (typeof module !== 'undefined' && module.exports) {
		module.exports = api;
	}
})(typeof window !== 'undefined' ? window : globalThis);
