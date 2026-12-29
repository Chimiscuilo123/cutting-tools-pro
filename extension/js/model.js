/*
 * Modelo de herramientas del espacio de trabajo.
 * Cada herramienta declara sus opciones, cómo se dibuja su resultado sobre la cama
 * y cómo se aplica a Illustrator (colocando piezas o con un comando propio).
 */
(function (global) {
	'use strict';

	var MM = 2.834645;

	function MTR(s) {
		return (typeof window !== 'undefined' && window.I18N) ? window.I18N.t(s) : s;
	}

	function num(v, def) {
		var x = parseFloat(v);
		return isFinite(x) ? x : def;
	}

	function union(pieces) {
		if (!pieces || !pieces.length) {
			return null;
		}
		var minX = Infinity;
		var minY = Infinity;
		var maxX = -Infinity;
		var maxY = -Infinity;
		pieces.forEach(function (p) {
			if (p.x < minX) { minX = p.x; }
			if (p.y < minY) { minY = p.y; }
			if (p.x + p.w > maxX) { maxX = p.x + p.w; }
			if (p.y + p.h > maxY) { maxY = p.y + p.h; }
		});
		return { x: minX, y: minY, w: maxX - minX, h: maxY - minY };
	}

	function place(p, x, y, w, h, extra) {
		var o = { p: p.index, x: x, y: y, w: w, h: h, rot: 0, label: p.index + 1 };
		if (extra) {
			for (var k in extra) {
				if (extra.hasOwnProperty(k)) { o[k] = extra[k]; }
			}
		}
		return o;
	}

	function asPlacements(pieces) {
		return pieces.map(function (p) {
			return place(p, p.x, p.y, p.w, p.h);
		});
	}

	function copiasDePiezas(pieces, copies) {
		var out = [];
		var n = Math.max(1, Math.round(num(copies, 1)));
		for (var c = 0; c < n; c++) {
			for (var i = 0; i < pieces.length; i++) {
				out.push(pieces[i]);
			}
		}
		return out;
	}

	var MODELS = {};

	/* ============================ ACOMODAR ============================ */

	/* ============================ SILUETAS DE IMAGEN ============================ */

	MODELS.silueta = {
		kind: 'silueta',
		needsPieces: true,
		options: [
			{ key: 'archivo', label: 'Imagen (PNG/JPG)', type: 'file', value: '', span: 2 },
			{ key: 'margen', label: 'Margen alrededor', type: 'number', value: 0.5, unit: 'mm', min: 0, max: 10, step: 0.5 },
			{ key: 'ink', label: 'Escurrimiento de tinta (mm)', type: 'number', value: 0, unit: 'mm', min: 0, max: 5, step: 0.5 },
			{ key: 'inkColor', label: 'Color del escurrimiento (silueta)', type: 'color', value: '#FFFFFF', span: 2 },
			{ key: 'areaMin', label: 'Área mínima', type: 'number', value: 10, unit: 'mm²', min: 0, step: 1 },
			{ key: 'eps', label: 'Simplificar', type: 'number', value: 1.2, unit: 'px', min: 0.2, max: 10, step: 0.2 },
			{ key: 'stroke', label: 'Grosor de corte', type: 'number', value: 0.2, unit: 'mm', min: 0.05, step: 0.05 },
			{ key: 'tolFondo', label: 'Tolerancia de fondo', type: 'number', value: 16, unit: 'px', min: 4, max: 40, step: 1 },
			{ key: 'suavizar', label: 'Suavizado (pasadas)', type: 'number', value: 1, unit: 'u', min: 0, max: 4, step: 1 },
			{ key: 'sinCentros', label: 'No incluir centros (solo contorno exterior)', type: 'check', value: true, span: 2 },
			{ key: 'separar', label: 'Separar siluetas (recortar la imagen en cada una → capa PIEZAS)', type: 'check', value: false, span: 2 },
			{ key: 'note', label: 'Elige la misma imagen que tienes seleccionada en Illustrator (Traer selección). Detecta cada silueta (fondo transparente o blanco) y dibuja su contorno en la capa CORTE. El escurrimiento hace una segunda pasada con margen + mm, rellena en color por detrás del arte; el corte se queda en el margen original.', type: 'note', span: 2 }
		],
		build: function (ctx) {
			var ink = Math.max(0, num(ctx.opts.ink, 0));
			return { placements: asPlacements(ctx.pieces), overlays: [], detail: MTR('siluetas de imagen') + (ink > 0 ? ' · ' + MTR('tinta +') + ink + ' mm' : '') };
		},
		apply: function () { return { kind: 'silueta' }; }
	};

	MODELS.acomodar = {
		needsPieces: true,
		options: [
			{
				key: 'strategy', label: 'Estrategia', type: 'select', value: 'auto', span: 2,
				values: [['auto', 'Automático (por forma)'], ['rect', 'Rectángulos (rápido)'], ['grid', 'Rejilla uniforme']]
			},
			{ key: 'gap', label: 'Separación mínima entre piezas', type: 'number', value: 2, unit: 'mm', min: 0, step: 0.5 },
			{ key: 'margin', label: 'Margen de seguridad', type: 'number', value: 2, unit: 'mm', min: 0, step: 0.5 },
			{
				key: 'rotation', label: 'Rotación', type: 'select', value: 'auto', span: 2,
				values: [['none', 'Sin rotar'], ['90', 'Girar 90° si mejora'], ['auto', 'Automática (0°, 90°, 180°, 270°)']]
			},
			{ key: 'copies', label: 'Copias por pieza', type: 'number', value: 1, unit: 'u', min: 1, step: 1 },
			{ key: 'useShape', label: 'Ajustar por forma / silueta de corte', type: 'check', value: true, span: 2 },
			{ key: 'autoPngSil', label: 'Detectar silueta de PNG automáticamente', type: 'check', value: true, span: 2 },
			{ key: 'useHoles', label: 'Aprovechar huecos internos', type: 'check', value: false, span: 2 },
			{
				key: 'effort', label: 'Esfuerzo de búsqueda', type: 'select', value: '3', span: 2,
				values: [['1', 'Rápido'], ['2', 'Equilibrado'], ['3', 'Exhaustivo'], ['4', 'Máximo (más lento)']]
			},
			{
				key: 'sortBy', label: 'Orden de las piezas', type: 'select', value: 'auto', span: 2,
				values: [['auto', 'Automático (prueba varios)'], ['area', 'Área (mayor primero)'], ['shapeArea', 'Área real de la forma'], ['max', 'Lado mayor'], ['height', 'Altura'], ['width', 'Ancho'], ['input', 'Orden original']]
			},
			{ key: 'center', label: 'Centrar el conjunto', type: 'check', value: true },
			{
				key: 'note', type: 'note', span: 2,
				label: 'El modo Automático usa los contornos cerrados de corte de cada pieza (si existen) para encajar por su forma real; si una imagen enlazada (PNG/JPG) no tiene contorno, analiza su transparencia/fondo para detectar la silueta. Una imagen incrustada o girada sin contorno se acomoda como rectángulo. «Copias por pieza» duplica cada objeto. «Aprovechar huecos internos» permite colocar piezas dentro de los huecos de otras (desactivado por defecto). La rotación automática puede girar 180°; si el arte lleva texto, elige «Girar 90°» o «Sin rotar».'
			}
		],
		build: function (ctx) {
			var o = ctx.opts || {};
			var strategy = o.strategy || 'auto';
			if (strategy === 'nest') { strategy = 'auto'; }
			var copies = Math.max(1, Math.round(num(o.copies, 1)));
			var rotation = o.rotation;
			if (rotation == null && typeof o.rotate === 'boolean') {
				rotation = o.rotate ? '90' : 'none';
			}
			if (rotation == null) { rotation = 'auto'; }
			var gap = o.gap != null
				? Math.max(0, num(o.gap, 2))
				: Math.max(0, Math.max(num(o.gapX, 2), num(o.gapY, 2)));
			var list = copiasDePiezas(ctx.pieces, copies);
			var r = Layout.multiSheetLayout(strategy, list, ctx.bed, {
				gap: gap,
				margin: Math.max(0, num(o.margin, 2)),
				rotation: rotation,
				useShape: o.useShape !== false,
				useHoles: o.useHoles !== false,
				center: o.center !== false,
				effort: o.effort || '3',
				sortBy: o.sortBy || 'auto',
				maxSheets: ctx.multiSheet === true ? 0 : 1
			});
			var util = typeof r.utilization === 'number'
				? r.utilization
				: Layout.usedPercent(r.placements, ctx.bed);
			var capas = r.boards ? r.boards.length : (r.placements.length ? 1 : 0);
			var baseMode = r.boards && r.boards.length ? r.boards[0].mode : r.mode;
			var modo = baseMode === 'shape' ? MTR('por forma')
				: (baseMode === 'grid' ? MTR('rejilla') : (baseMode === 'rect' ? MTR('rectángulos') : MTR('acomodo')));
			var hayAuto = (ctx.pieces || []).some(function (p) { return p.shapeAuto === true; });
			return {
				placements: r.placements,
				overflow: r.overflow,
				utilization: util,
				sheets: r.boards || null,
				detail: (capas > 1 ? capas + ' ' + MTR('capas') + ' · ' : '') +
					(copies > 1 ? copies + ' ' + MTR('copias c/u') + ' · ' : '') + modo +
					(util ? ' · ' + Math.round(util) + '%' : '') +
					(hayAuto ? ' · ' + MTR('silueta PNG') : '')
			};
		},
		apply: function (ctx) {
			var b = MODELS.acomodar.build(ctx);
			return { kind: 'place', fill: true, placements: b.placements, sheets: b.sheets, overflow: b.overflow };
		}
	};

	/* ============================ RELLENAR ============================ */

	MODELS.rellenar_mesa = {
		needsPieces: true,
		options: [
			{ key: 'modo', label: 'Modo de relleno', type: 'select', span: 2, value: 'auto', refresh: true, values: [['auto', 'Automático (llenar la mesa)'], ['manual', 'Manual (columnas × filas)']] },
			{ key: 'copies', label: 'Copias exactas (0 = llenar)', type: 'number', value: 0, unit: 'u', min: 0, step: 1, span: 2, when: function (o) { return o.modo !== 'manual'; } },
			{ key: 'cols', label: 'Columnas (horizontal)', type: 'number', value: 2, unit: 'u', min: 1, max: 200, step: 1, when: function (o) { return o.modo === 'manual'; } },
			{ key: 'rows', label: 'Filas (vertical)', type: 'number', value: 2, unit: 'u', min: 1, max: 200, step: 1, when: function (o) { return o.modo === 'manual'; } },
			{ key: 'noteManual', label: 'Manual: coloca exactamente esas columnas × filas con la separación y el margen de abajo. Si no caben en la mesa, la vista previa te lo marca.', type: 'note', span: 2, when: function (o) { return o.modo === 'manual'; } },
			{ key: 'gapX', label: 'Separación X', type: 'number', value: 2, unit: 'mm', min: 0, step: 0.5 },
			{ key: 'gapY', label: 'Separación Y', type: 'number', value: 2, unit: 'mm', min: 0, step: 0.5 },
			{ key: 'margin', label: 'Margen de seguridad', type: 'number', value: 2, unit: 'mm', min: 0, step: 0.5 },
			{ key: 'rotate', label: 'Rotar 90° si mejora', type: 'check', value: false },
			{ key: 'brick', label: 'Patrón ladrillo', type: 'check', value: false },
			{ key: 'center', label: 'Centrar el conjunto', type: 'check', value: true }
		],
		build: function (ctx) {
			var manual = ctx.opts.modo === 'manual';
			var manCols = Math.max(1, Math.round(num(ctx.opts.cols, 2)));
			var manRows = Math.max(1, Math.round(num(ctx.opts.rows, 2)));
			var r = Layout.fillLayout(ctx.pieces, ctx.bed, {
				gapX: ctx.opts.gapX,
				gapY: ctx.opts.gapY,
				margin: ctx.opts.margin,
				rotate: ctx.opts.rotate,
				brick: ctx.opts.brick,
				center: ctx.opts.center,
				maxCopies: manual ? 0 : Math.floor(num(ctx.opts.copies, 0)),
				manual: manual,
				cols: manCols,
				rows: manRows
			});
			return {
				placements: r.placements,
				detail: manual
					? MTR('Manual') + ' · ' + manCols + ' ' + MTR('columnas') + ' × ' + manRows + ' ' + MTR('filas')
					: MTR(r.variant || '') + (r.cols && r.rows ? ' · ' + r.cols + ' × ' + r.rows : ''),
				capacity: r.capacity,
				truncated: r.truncated,
				overflow: r.overflow
			};
		},
		apply: function (ctx) {
			return { kind: 'place', fill: true, placements: MODELS.rellenar_mesa.build(ctx).placements };
		}
	};

	/* ============================ CENTRAR ============================ */

	MODELS.centrar = {
		needsPieces: true,
		options: [
			{
				key: 'eje', label: 'Ejes', type: 'select', value: 'ambos', span: 2,
				values: [['ambos', 'Horizontal y vertical'], ['horizontal', 'Solo horizontal'], ['vertical', 'Solo vertical']]
			}
		],
		build: function (ctx) {
			var u = union(ctx.pieces);
			if (!u) {
				return { placements: [], error: 'Sin piezas' };
			}
			var dx = 0;
			var dy = 0;
			if (ctx.opts.eje !== 'vertical') {
				dx = (ctx.bed.w - u.w) / 2 - u.x;
			}
			if (ctx.opts.eje !== 'horizontal') {
				dy = (ctx.bed.h - u.h) / 2 - u.y;
			}
			return {
				placements: ctx.pieces.map(function (p) {
					return place(p, p.x + dx, p.y + dy, p.w, p.h);
				}),
				detail: MTR('centrado')
			};
		},
		apply: function (ctx) {
			return { kind: 'place', fill: false, placements: MODELS.centrar.build(ctx).placements };
		}
	};

	/* ============================ ESCALAR ============================ */

	MODELS.escalar_cama = {
		needsPieces: true,
		options: [
			{ key: 'margin', label: 'Margen alrededor', type: 'number', value: 2, unit: 'mm', min: 0, step: 0.5 },
			{ key: 'center', label: 'Centrar el resultado', type: 'check', value: true },
			{ key: 'onlyShrink', label: 'Solo reducir (nunca ampliar)', type: 'check', value: true, span: 2 }
		],
		build: function (ctx) {
			var u = union(ctx.pieces);
			if (!u) {
				return { placements: [], error: 'Sin piezas' };
			}
			var m = num(ctx.opts.margin, 2);
			var availW = ctx.bed.w - m * 2;
			var availH = ctx.bed.h - m * 2;
			if (availW <= 0 || availH <= 0) {
				return { placements: [], error: 'El margen es mayor que la cama' };
			}
			var f = Math.min(availW / u.w, availH / u.h);
			if (ctx.opts.onlyShrink && f > 1) {
				f = 1;
			}
			var destX = m;
			var destY = m;
			if (ctx.opts.center) {
				destX += (availW - u.w * f) / 2;
				destY += (availH - u.h * f) / 2;
			}
			return {
				placements: ctx.pieces.map(function (p) {
					return place(p, destX + (p.x - u.x) * f, destY + (p.y - u.y) * f, p.w * f, p.h * f);
				}),
				detail: Math.round(f * 1000) / 10 + ' %'
			};
		},
		apply: function (ctx) {
			return {
				kind: 'script',
				es: Host.scaleScript({
					margin: num(ctx.opts.margin, 2),
					onlyShrink: !!ctx.opts.onlyShrink,
					center: !!ctx.opts.center,
					bedW: ctx.bed.w,
					bedH: ctx.bed.h,
					resize: !!ctx.opts.resizeArt
				})
			};
		}
	};

	/* ============================ ESPEJO ============================ */

	MODELS.espejo = {
		needsPieces: true,
		options: [
			{
				key: 'direction', label: 'Dirección', type: 'select', value: 'h', span: 2,
				values: [['h', 'Horizontal (izquierda ↔ derecha)'], ['v', 'Vertical (arriba ↕ abajo)']]
			},
			{ key: 'duplicate', label: 'Conservar el original', type: 'check', value: false, span: 2 }
		],
		build: function (ctx) {
			var horizontal = ctx.opts.direction !== 'v';
			return {
				placements: ctx.pieces.map(function (p) {
					return place(p, p.x, p.y, p.w, p.h, { mirror: horizontal ? 'h' : 'v' });
				}),
				detail: horizontal ? MTR('reflejo horizontal') : MTR('reflejo vertical')
			};
		},
		apply: function (ctx) {
			return {
				kind: 'script',
				es: Host.mirrorScript({
					horizontal: ctx.opts.direction !== 'v',
					duplicate: !!ctx.opts.duplicate
				})
			};
		}
	};

	/* ============================ REDIMENSIONAR ============================ */

	MODELS.redimensionar = {
		needsPieces: true,
		options: [
			{ key: 'wmm', label: 'Ancho', type: 'number', value: 70, unit: 'mm', min: 1, step: 1 },
			{ key: 'hmm', label: 'Alto', type: 'number', value: 25, unit: 'mm', min: 1, step: 1 },
			{ key: 'note', label: 'Medidas en milímetros (mm). Ejemplo: 50 = 5 cm. Si el tamaño no cabe en la cama, se marca en rojo.', type: 'note', span: 2 }
		],
		build: function (ctx) {
			var w = num(ctx.opts.wmm, 70);
			var h = num(ctx.opts.hmm, 25);
			return {
				placements: ctx.pieces.map(function (p) {
					return place(p, p.x, p.y, w, h);
				}),
				detail: w + ' × ' + h + ' mm'
			};
		},
		apply: function (ctx) {
			return {
				kind: 'script',
				es: Host.resizeScript({
					width: num(ctx.opts.wmm, 70),
					height: num(ctx.opts.hmm, 25)
				})
			};
		}
	};

	/* ============================ GUÍAS DE CORTE ============================ */

	MODELS.guias = {
		needsPieces: true,
		options: [
			{ key: 'vertical', label: 'Líneas verticales', type: 'check', value: true },
			{ key: 'horizontal', label: 'Líneas horizontales', type: 'check', value: true },
			{ key: 'borders', label: 'Incluir bordes exteriores', type: 'check', value: true },
			{ key: 'bleed', label: 'Sobresalir', type: 'number', value: 5, unit: 'mm', min: 0, step: 0.5 },
			{ key: 'thickness', label: 'Grosor', type: 'number', value: 0.2, unit: 'mm', min: 0.05, step: 0.05 },
			{
				key: 'color', label: 'Color', type: 'color', value: '#D63028'
			}
		],
		build: function (ctx) {
			var u = union(ctx.pieces);
			if (!u) {
				return { placements: [], error: 'Sin piezas' };
			}
			var bleed = num(ctx.opts.bleed, 5);
			var xs = [];
			var ys = [];
			ctx.pieces.forEach(function (p) {
				xs.push(p.x, p.x + p.w);
				ys.push(p.y, p.y + p.h);
			});
			var ux = unique(xs);
			var uy = unique(ys);
			if (!ctx.opts.borders) {
				ux = ux.length > 2 ? ux.slice(1, -1) : [];
				uy = uy.length > 2 ? uy.slice(1, -1) : [];
			}
			var color = colorHex(ctx.opts.color);
			var overlays = [];
			if (ctx.opts.vertical) {
				ux.forEach(function (x) {
					overlays.push({ type: 'line', x1: x, y1: u.y - bleed, x2: x, y2: u.y + u.h + bleed, color: color, width: 1 });
				});
			}
			if (ctx.opts.horizontal) {
				uy.forEach(function (y) {
					overlays.push({ type: 'line', x1: u.x - bleed, y1: y, x2: u.x + u.w + bleed, y2: y, color: color, width: 1 });
				});
			}
			return {
				placements: asPlacements(ctx.pieces),
				overlays: overlays,
				detail: overlays.length + ' ' + MTR('líneas')
			};
		},
		apply: function (ctx) {
			return {
				kind: 'script',
				es: Host.guidesScript({
					vertical: !!ctx.opts.vertical,
					horizontal: !!ctx.opts.horizontal,
					borders: !!ctx.opts.borders,
					bleed: num(ctx.opts.bleed, 5),
					thickness: num(ctx.opts.thickness, 0.2),
					color: colorRgb(ctx.opts.color)
				})
			};
		}
	};

	/* ============================ MALLA ============================ */

	MODELS.malla = {
		needsPieces: true,
		options: [
			{ key: 'rows', label: 'Filas', type: 'number', value: 10, unit: 'u', min: 1, step: 1 },
			{ key: 'cols', label: 'Columnas', type: 'number', value: 10, unit: 'u', min: 1, step: 1 },
			{ key: 'guides', label: 'Convertir en guías', type: 'check', value: true, span: 2 }
		],
		build: function (ctx) {
			var u = union(ctx.pieces);
			if (!u) {
				return { placements: [], error: 'Sin piezas' };
			}
			var rows = Math.max(1, Math.round(num(ctx.opts.rows, 10)));
			var cols = Math.max(1, Math.round(num(ctx.opts.cols, 10)));
			var overlays = [];
			for (var c = 1; c < cols; c++) {
				var x = u.x + (u.w * c) / cols;
				overlays.push({ type: 'line', x1: x, y1: u.y, x2: x, y2: u.y + u.h, color: 'rgba(20,30,40,.45)', width: 1 });
			}
			for (var f = 1; f < rows; f++) {
				var y = u.y + (u.h * f) / rows;
				overlays.push({ type: 'line', x1: u.x, y1: y, x2: u.x + u.w, y2: y, color: 'rgba(20,30,40,.45)', width: 1 });
			}
			return { placements: asPlacements(ctx.pieces), overlays: overlays, detail: rows + ' × ' + cols };
		},
		apply: function (ctx) {
			return {
				kind: 'script',
				es: Host.meshScript({
					rows: Math.max(1, Math.round(num(ctx.opts.rows, 10))),
					cols: Math.max(1, Math.round(num(ctx.opts.cols, 10))),
					guides: !!ctx.opts.guides
				})
			};
		}
	};

	/* ============================ MARCAS DE REGISTRO ============================ */

	MODELS.marcas_registro = {
		needsPieces: false,
		options: [
			{
				key: 'perfil', label: 'Perfil de marcas', type: 'select', value: 'generico', span: 2,
				values: [['generico', 'Genérico (esquinas / dianas)'], ['leonardo', 'Leonardo Design (esquinas en L: 13 mm, 1 mm; 11 mm lados, 16 mm arriba/abajo)'], ['brother', 'Brother CanvasWorkspace (diana 10/6/2 mm + barra 10×1)']]
			},
			{
				key: 'type', label: 'Tipo (genérico)', type: 'select', value: '2', span: 2,
				values: [['0', 'Esquinas de corte'], ['1', 'Dianas de registro'], ['2', 'Ambas']]
			},
			{ key: 'length', label: 'Longitud', type: 'number', value: 5, unit: 'mm', min: 1, step: 0.5 },
			{ key: 'separation', label: 'Separación', type: 'number', value: 2, unit: 'mm', min: 0, step: 0.5 },
			{ key: 'diameter', label: 'Diámetro diana', type: 'number', value: 4, unit: 'mm', min: 1, step: 0.5 },
			{ key: 'thickness', label: 'Grosor', type: 'number', value: 0.25, unit: 'mm', min: 0.05, step: 0.05 },
			{ key: 'allBoards', label: 'Todas las mesas', type: 'check', value: false, span: 2 }
		],
		build: function (ctx) {
			return {
				placements: asPlacements(ctx.pieces),
				overlays: marksOverlay(ctx),
				detail: ctx.opts.perfil === 'leonardo' ? 'Leonardo Design' : (ctx.opts.perfil === 'brother' ? 'Brother Canvas' : MTR('esquinas y dianas'))
			};
		},
		apply: function (ctx) {
			return {
				kind: 'script',
				es: Host.marksScript({
					perfil: ctx.opts.perfil === 'leonardo' ? 'leonardo' : (ctx.opts.perfil === 'brother' ? 'brother' : 'generico'),
					type: parseInt(ctx.opts.type, 10),
					length: num(ctx.opts.length, 5),
					separation: num(ctx.opts.separation, 2),
					diameter: num(ctx.opts.diameter, 4),
					thickness: num(ctx.opts.thickness, 0.25),
					allBoards: !!ctx.opts.allBoards
				})
			};
		},
		/* Las marcas dependen de la cama, así que se dibujan aquí. */
		overlay: function (ctx) {
			return marksOverlay(ctx);
		}
	};

	/* ============================ CORTE SNAKE ============================ */

	MODELS.corte_snake = {
		needsPieces: true,
		options: [
			{ key: 'orient', label: 'Orientación del snake', type: 'select', span: 2, value: 'vertical', values: [['vertical', 'Vertical (columnas)'], ['horizontal', 'Horizontal (filas)']] },
			{ key: 'trazo', label: 'Entrega del snake', type: 'select', span: 2, value: 'dos', values: [['dos', 'Dos trazos separados (ida y regreso)'], ['cerrado', 'Un solo trazo cerrado (Snake Cut)']] },
			{ key: 'bleed', label: 'Margen / sangrado', type: 'number', value: 0, unit: 'mm', min: -3, max: 5, step: 0.5 },
			{ key: 'stroke', label: 'Grosor de corte', type: 'number', value: 0.2, unit: 'mm', min: 0.05, step: 0.05 },
			{ key: 'note', label: 'La ida hace las medias lunas alternadas y el regreso las complementarias; juntas completan cada círculo. «Dos trazos» las deja como objetos separados; «Un trazo cerrado» las une en un solo recorrido tipo Snake Cut. Los círculos deben tocarse y el sangrado ir en 0 para que empalme.', type: 'note', span: 2 }
		],
		build: function (ctx) {
			var horiz = ctx.opts.orient === 'horizontal';
			var geo = snakeGeometry(ctx.pieces, num(ctx.opts.bleed, 0), ctx.opts.orient);
			return {
				placements: asPlacements(ctx.pieces),
				overlays: geo.arcs,
				detail: geo.columns + ' ' + (geo.columns === 1 ? (horiz ? MTR('fila') : MTR('columna')) : (horiz ? MTR('filas') : MTR('columnas')))
			};
		},
		apply: function (ctx) {
			return {
				kind: 'script',
				es: Host.snakeScript({
					bleed: num(ctx.opts.bleed, 0),
					stroke: num(ctx.opts.stroke, 0.2),
					split: ctx.opts.trazo === 'dos',
					orient: ctx.opts.orient === 'horizontal' ? 'horizontal' : 'vertical'
				})
			};
		}
	};

	/* ============================ CONTORNO DE RECORTE ============================ */

	MODELS.contorno = {
		needsPieces: true,
		options: [
			{
				key: 'tipo', label: 'Tipo de contorno', type: 'select', value: 'auto', span: 2,
				values: [['auto', 'Automático (círculo si es cuadrado)'], ['rectangulo', 'Rectángulo'], ['redondeado', 'Rectángulo redondeado'], ['circulo', 'Círculo']]
			},
			{ key: 'margin', label: 'Margen', type: 'number', value: 2, unit: 'mm', min: 0, step: 0.5 },
			{ key: 'radius', label: 'Radio de esquina', type: 'number', value: 4, unit: 'mm', min: 0, step: 0.5 },
			{ key: 'color', label: 'Color del contorno', type: 'color', value: '#C828A0' },
			{ key: 'useLayer', label: 'Crear o usar capa CORTE', type: 'check', value: true },
			{ key: 'group', label: 'Agrupar con el original', type: 'check', value: true },
			{ key: 'ink', label: 'Escurrimiento de tinta', type: 'number', value: 0, unit: 'mm', min: 0, max: 5, step: 0.5 },
			{ key: 'inkColor', label: 'Color del escurrimiento', type: 'color', value: '#FFFFFF', span: 2 },
			{ key: 'inkNote', label: 'El escurrimiento añade un borde de color alrededor del arte, por detrás del contorno. Úsalo si el borde de tu arte es todo de un mismo color: cubre los desalineados al cortar. 0 = sin escurrimiento.', type: 'note', span: 2 }
		],
		build: function (ctx) {
			var m = num(ctx.opts.margin, 2);
			var r = num(ctx.opts.radius, 4);
			var col = colorHex(ctx.opts.color || 'magenta');
			var ink = Math.max(0, num(ctx.opts.ink, 0));
			var overlays = [];
			ctx.pieces.forEach(function (p) {
				var tipo = contourType(ctx.opts.tipo, p);
				if (ink > 0) {
					overlays.push(contourOverlay(p, tipo, m + ink, r, 'rgba(255,255,255,.55)'));
				}
				overlays.push(contourOverlay(p, tipo, m, r, col));
			});
			return {
				placements: asPlacements(ctx.pieces),
				overlays: overlays,
				detail: m + ' mm' + (ink > 0 ? ' + ' + MTR('escurrimiento') + ' ' + ink + ' mm' : '')
			};
		},
		apply: function (ctx) {
			return {
				kind: 'script',
				es: Host.contourScript({
					type: ctx.opts.tipo,
					margin: num(ctx.opts.margin, 2),
					radius: num(ctx.opts.radius, 4),
					useLayer: ctx.opts.useLayer !== false,
					group: ctx.opts.group !== false,
					color: colorRgb(ctx.opts.color || 'magenta'),
					ink: Math.max(0, num(ctx.opts.ink, 0)),
					inkColor: hexToRgb(ctx.opts.inkColor)
				})
			};
		}
	};

	/* ============================ RECORTE CIRCULAR ============================ */

	MODELS.recorte_circular = {
		needsPieces: true,
		options: [
			{ key: 'margin', label: 'Margen al círculo', type: 'number', value: 0, unit: 'mm', min: 0, step: 0.5 },
			{ key: 'note', label: 'Recorta al lado menor de cada pieza con máscara real', type: 'note', span: 2 }
		],
		build: function (ctx) {
			var m = num(ctx.opts.margin, 0);
			var overlays = ctx.pieces.map(function (p) {
				var d = Math.min(p.w, p.h) + m * 2;
				return {
					type: 'circle',
					cx: p.x + p.w / 2,
					cy: p.y + p.h / 2,
					r: d / 2,
					color: 'rgba(45, 140, 235, .95)',
					width: 1.4
				};
			});
			return {
				placements: asPlacements(ctx.pieces),
				overlays: overlays,
				detail: MTR('recorte circular')
			};
		},
		apply: function (ctx) {
			return {
				kind: 'script',
				es: Host.circleCropScript({ margin: num(ctx.opts.margin, 0) })
			};
		}
	};
	/* ============================ CAMA DE TRABAJO ============================ */

	MODELS.cama_trabajo = {
		needsPieces: false,
		options: [
			{
				key: 'marginPreset', label: 'Margen', type: 'select', span: 2, value: 'ninguno',
				values: [['ninguno', 'Sin margen'], ['leonardo', 'Leonardo Design (11 mm lados · 16 mm arriba/abajo)'], ['brother', 'Brother Canvas (7 mm)'], ['personalizado', 'Personalizado']]
			},
			{ key: 'marginX', label: 'Margen lados (mm)', type: 'number', value: 11, unit: 'mm', min: 0, step: 0.5 },
			{ key: 'marginY', label: 'Margen arriba/abajo (mm)', type: 'number', value: 16, unit: 'mm', min: 0, step: 0.5 },
			{ key: 'gridStep', label: 'Paso de cuadrícula', type: 'number', value: 25.4, unit: 'mm', min: 1, step: 1 },
			{ key: 'showGrid', label: 'Cuadrícula bloqueada', type: 'check', value: true },
			{ key: 'center', label: 'Centrar la selección', type: 'check', value: true },
			{ key: 'note', label: 'La mesa toma el tamaño elegido arriba', type: 'note', span: 2 }
		],
		build: function (ctx) {
			var overlays = [];
			var step = Math.max(1, num(ctx.opts.gridStep, 25.4));
			if (ctx.opts.showGrid) {
				for (var x = step; x < ctx.bed.w; x += step) {
					overlays.push({ type: 'line', x1: x, y1: 0, x2: x, y2: ctx.bed.h, color: 'rgba(30,40,50,.16)', width: 1 });
				}
				for (var y = step; y < ctx.bed.h; y += step) {
					overlays.push({ type: 'line', x1: 0, y1: y, x2: ctx.bed.w, y2: y, color: 'rgba(30,40,50,.16)', width: 1 });
				}
			}
			var mx = ctx.opts.marginPreset === 'leonardo' ? 11 : (ctx.opts.marginPreset === 'brother' ? 7 : (ctx.opts.marginPreset === 'personalizado' ? Math.max(0, num(ctx.opts.marginX, 0)) : 0));
			var my = ctx.opts.marginPreset === 'leonardo' ? 16 : (ctx.opts.marginPreset === 'brother' ? 7 : (ctx.opts.marginPreset === 'personalizado' ? Math.max(0, num(ctx.opts.marginY, 0)) : 0));
			if (mx > 0 || my > 0) {
				overlays.push({ type: 'rect', x: mx, y: my, w: ctx.bed.w - mx * 2, h: ctx.bed.h - my * 2, color: 'rgba(245, 176, 65, .95)', width: 1.6, radius: 0, dash: [5, 3] });
			}
			return { placements: asPlacements(ctx.pieces), overlays: overlays, detail: step + ' mm' + ((mx > 0 || my > 0) ? ' · ' + MTR('margen') + ' ' + mx + '/' + my + ' mm' : '') };
		},
		apply: function (ctx) {
			return {
				kind: 'script',
				es: Host.bedScript({
					width: ctx.bed.w,
					height: ctx.bed.h,
					gridStep: Math.max(1, num(ctx.opts.gridStep, 25.4)),
					showGrid: !!ctx.opts.showGrid,
					center: !!ctx.opts.center,
					boardName: ctx.boardName || 'Cama',
					newBoard: false,
					resize: true
				})
			};
		}
	};

	/* ---------------- geometría de apoyo ---------------- */

	var MAGENTA = 'rgba(214, 40, 160, .95)';

	function snakeGeometry(pieces, bleed, orient) {
		var horiz = orient === 'horizontal';
		var circles = (pieces || []).map(function (p) {
			return { cx: p.x + p.w / 2, cy: p.y + p.h / 2, r: Math.max(p.w, p.h) / 2 };
		});
		// Ejes: en vertical se agrupa por columna (cx) y se recorre de arriba abajo;
		// en horizontal se agrupa por fila (cy) y se recorre de izquierda a derecha.
		circles.forEach(function (c) {
			c.ax = horiz ? c.cy : c.cx;
			c.ay = horiz ? c.cx : c.cy;
		});
		circles.sort(function (a, b) { return a.ax - b.ax; });

		var cols = [];
		circles.forEach(function (c) {
			var placed = false;
			for (var i = 0; i < cols.length; i++) {
				if (Math.abs(c.ax - cols[i][0].ax) < c.r * 0.8) {
					cols[i].push(c);
					placed = true;
					break;
				}
			}
			if (!placed) { cols.push([c]); }
		});
		cols.forEach(function (col) {
			col.sort(function (a, b) { return a.ay - b.ay; });
		});

		var arcs = [];
		var color = 'rgba(226, 60, 60, .95)';

		// Snake Cut: UN trazo cerrado por columna/fila. La ida baja por las
		// medias lunas alternadas (derecha/izquierda en vertical; arriba/abajo
		// en horizontal) y el regreso sube por las complementarias. Juntos
		// completan el contorno de cada círculo sin levantar el cutter.
		function addArc(c, i, back) {
			var R = c.r + bleed;
			if (R <= 0.5) { return; }
			var start;
			var end;
			if (!horiz) {
				if (!back) {
					start = -Math.PI / 2;
					end = (i % 2 === 0) ? Math.PI / 2 : -3 * Math.PI / 2;
				} else {
					start = Math.PI / 2;
					end = (i % 2 === 0) ? 3 * Math.PI / 2 : -Math.PI / 2;
				}
			} else {
				if (!back) {
					start = Math.PI;
					end = (i % 2 === 0) ? 2 * Math.PI : 0;
				} else {
					start = 0;
					end = (i % 2 === 0) ? Math.PI : -Math.PI;
				}
			}
			arcs.push({ type: 'arc', cx: c.cx, cy: c.cy, r: R, start: start, end: end, color: color, width: 1.4 });
		}

		cols.forEach(function (col) {
			col.forEach(function (c, i) { addArc(c, i, false); });
			for (var j = col.length - 1; j >= 0; j--) { addArc(col[j], j, true); }
		});
		return { arcs: arcs, columns: cols.length };
	}

	function contourType(tipo, p) {
		if (tipo && tipo !== 'auto') {
			return tipo;
		}
		var r = p.h > 0 ? p.w / p.h : 1;
		return (r >= 0.95 && r <= 1.05) ? 'circulo' : 'redondeado';
	}

	function contourOverlay(p, tipo, m, r, color) {
		if (tipo === 'circulo') {
			var d = Math.max(p.w, p.h) + m * 2;
			return { type: 'circle', cx: p.x + p.w / 2, cy: p.y + p.h / 2, r: d / 2, color: color || MAGENTA, width: 1.4 };
		}
		var rad = tipo === 'redondeado'
			? Math.min(r, (p.w + m * 2) / 2, (p.h + m * 2) / 2)
			: 0;
		return {
			type: 'rect',
			x: p.x - m,
			y: p.y - m,
			w: p.w + m * 2,
			h: p.h + m * 2,
			radius: rad,
			color: color || MAGENTA,
			width: 1.4
		};
	}
	/* ============================ EXPORTADOR PRO ============================ */

	function layerValues(ctx) {
		var out = [];
		(ctx && ctx.layers || []).forEach(function (l) {
			out.push([String(l.index), l.label]);
		});
		if (!out.length) {
			out.push(['0', '(sin capas)']);
		}
		return out;
	}

	MODELS.exportador = {
		kind: 'export',
		needsPieces: false,
		options: [
			{ key: 'resumenExport', label: 'Elige qué quieres exportar: CWPRJ para Brother (CanvasWorkspace), SVG de corte o PNG de impresión. Con «Todo» salen los tres. Lo avanzado ya viene configurado.', type: 'note', span: 2 },
			{ key: 'formato', label: '¿Qué exportar?', type: 'select', span: 2, value: 'cwprj', refresh: true, values: [['cwprj', 'CWPRJ para Brother (CanvasWorkspace)'], ['svg', 'SVG de corte'], ['png', 'PNG de impresión'], ['todos', 'Todo: CWPRJ + SVG + PNG']] },
			{ key: 'folder', label: 'Carpeta destino', type: 'text', value: '', span: 2 },
			{ key: 'avanzado', label: 'Mostrar opciones avanzadas', type: 'check', value: false, span: 2, refresh: true },
			{ key: 'scope', label: 'Qué exportar', type: 'select', span: 2, value: 'all', when: function (o) { return o.avanzado === true; }, values: [['all', 'Todas las capas: imágenes + siluetas + texto'], ['layers', 'Por capas: IMPRESIÓN (PNG) y CORTE (SVG)']] },
			{ key: 'scopeNote', label: 'Con «Todas las capas» se exporta todo el dibujo tal como se ve (el PNG incluye imágenes) y el SVG lleva todos los trazados de todas las capas. Las capas de abajo no se usan en ese modo.', type: 'note', span: 2, when: function (o) { return o.avanzado === true; } },
			{ key: 'printLayer', label: 'Capa de IMPRESIÓN (imagen)', type: 'select', span: 2, value: '0', values: layerValues, when: function (o) { return o.avanzado === true && o.scope === 'layers'; } },
			{ key: 'cutLayer', label: 'Capa de CORTE (contorno)', type: 'select', span: 2, value: '1', values: layerValues, when: function (o) { return o.avanzado === true && o.scope === 'layers'; } },
			{ key: 'includeReg', label: 'Incluir REGISTRO en el SVG de corte', type: 'check', value: true, when: function (o) { return o.avanzado === true; } },
			{ key: 'allBoards', label: 'Todas las mesas', type: 'check', value: false, when: function (o) { return o.avanzado === true; } },
			{ key: 'marksCanvas', label: 'Registros de Canvas en el CWPRJ (quita las marcas vectoriales de las esquinas)', type: 'check', value: true, when: function (o) { return o.avanzado === true && (o.formato === 'cwprj' || o.formato === 'todos'); } },
			{ key: 'cwprjImg', label: 'Imagen en el CWPRJ', type: 'select', span: 2, value: 'una', when: function (o) { return o.avanzado === true && (o.formato === 'cwprj' || o.formato === 'todos'); }, values: [['una', 'Una: imagen completa'], ['piezas', 'Piezas separadas (una imagen por pieza)']] },
			{ key: 'cwprjImgNote', label: 'Con «Piezas separadas» se recorta el PNG de impresión para cada pieza actual de la cama (aunque las copias se toquen) y cada imagen se incrusta en su posición real. No hace falta analizar siluetas. Usa la mesa activa: desactiva «Todas las mesas».', type: 'note', span: 2, when: function (o) { return o.avanzado === true && (o.formato === 'cwprj' || o.formato === 'todos'); } },
			{
				key: 'dpi', label: 'Resolución del PNG', type: 'select', value: '750', when: function (o) { return o.avanzado === true && o.formato !== 'svg'; },
				values: [['150', '150 DPI'], ['300', '300 DPI'], ['450', '450 DPI'], ['600', '600 DPI'], ['750', '750 DPI (calidad original)']]
			},
			{
				key: 'fondo', label: 'Fondo del PNG', type: 'select', value: 'transparent', when: function (o) { return o.avanzado === true && o.formato !== 'svg'; },
				values: [['transparent', 'Transparente'], ['white', 'Blanco'], ['black', 'Negro']]
			},
			{ key: 'baseName', label: 'Nombre base (vacío = documento)', type: 'text', value: '', span: 2, when: function (o) { return o.avanzado === true; } },
			{ key: 'overwrite', label: 'Sobrescribir si existe', type: 'check', value: true, when: function (o) { return o.avanzado === true; } },
			{ key: 'openFolder', label: 'Abrir la carpeta al terminar', type: 'check', value: false, when: function (o) { return o.avanzado === true; } },
			{ key: 'note', label: 'Se exporta mesa por mesa: el panel muestra el progreso y permite cancelar entre mesas. Solo se guarda el formato elegido: con CWPRJ, el PNG y el SVG que usa internamente se borran al terminar.', type: 'note', span: 2, when: function (o) { return o.avanzado === true; } }
		],
		build: function (ctx) {
			return { placements: asPlacements(ctx.pieces), overlays: [] };
		},
		apply: function () {
			return { kind: 'export' };
		}
	};
	/* ============================ utilidades ============================ */

	function unique(arr) {
		var a = arr.slice().sort(function (x, y) { return x - y; });
		var out = [];
		for (var i = 0; i < a.length; i++) {
			if (i === 0 || Math.abs(a[i] - out[out.length - 1]) > 1) {
				out.push(a[i]);
			}
		}
		return out;
	}

	var COLORES_NOMBRE = { rojo: [214, 48, 40], negro: [20, 20, 20], cian: [0, 160, 190], magenta: [200, 40, 160], azul: [40, 90, 220] };

	// Acepta un color #RRGGBB (lo nuevo) o el nombre de los selectores viejos.
	function _colorARgb(valor, def) {
		var s = String(valor == null ? '' : valor).trim().toLowerCase();
		if (COLORES_NOMBRE[s]) { return COLORES_NOMBRE[s].slice(); }
		var h = s.replace('#', '');
		if (h.length === 3) { h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2]; }
		if (/^[0-9a-f]{6}$/.test(h)) {
			return [parseInt(h.substr(0, 2), 16), parseInt(h.substr(2, 2), 16), parseInt(h.substr(4, 2), 16)];
		}
		return (def || [214, 48, 40]).slice();
	}

	function colorHex(valor) {
		var c = _colorARgb(valor, [214, 48, 40]);
		return 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',.95)';
	}

	function hexToRgb(txt) {
		var h = String(txt == null ? '' : txt).replace('#', '').trim();
		if (h.length === 3) { h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2]; }
		if (!/^[0-9a-fA-F]{6}$/.test(h)) { return [255, 255, 255]; }
		return [parseInt(h.substr(0, 2), 16), parseInt(h.substr(2, 2), 16), parseInt(h.substr(4, 2), 16)];
	}

	function colorRgb(valor) {
		return _colorARgb(valor, [214, 48, 40]);
	}

	function marksOverlay(ctx) {
		var o = ctx.opts;
		if (o.perfil === 'brother') {
			// Perfil Brother CanvasWorkspace (medido de sus PDF A3, A4 y Carta):
			// diana: anillo 10/8 mm, anillo 6/4 mm, punto 2 mm; barra 10x1 mm arriba.
			var bw = ctx.bed.w, bh = ctx.bed.h;
			var bc = 'rgba(20, 20, 20, .95)';
			var bov = [];
			var bdefs = [[12, 14], [bw - 12, 14], [bw - 12, bh - 12], [12, bh - 12]];
			bdefs.forEach(function (c) {
				[4.5, 2.5, 1].forEach(function (r) {
					bov.push({ type: 'circle', cx: c[0], cy: c[1], r: r, color: bc, width: r === 1 ? 1.4 : 1.6 });
				});
				bov.push({ type: 'rect', x: c[0] - 5, y: c[1] - 7, w: 10, h: 1, color: bc, width: 1 });
			});
			return bov;
		}
		if (o.perfil === 'leonardo') {
			// Perfil Leonardo Design (medido de sus PDF A4, Carta y Tabloide):
			// L de 13 mm, grosor 1 mm, línea a 11 mm del lado y 16 mm arriba/abajo.
			var w = ctx.bed.w, h = ctx.bed.h;
			var lg = 13, th = 1, ix = 11, iy = 16;
			var col = 'rgba(245, 176, 65, .95)';
			var ov = [];
			var defs = [
				[ix, h - iy, 1, -1], [w - ix, h - iy, -1, -1], [w - ix, iy, -1, 1], [ix, iy, 1, 1]
			];
			defs.forEach(function (d) {
				ov.push({ type: 'line', x1: d[0], y1: d[1], x2: d[0] + d[2] * lg, y2: d[1], color: col, width: th * 2.2 });
				ov.push({ type: 'line', x1: d[0], y1: d[1], x2: d[0], y2: d[1] + d[3] * lg, color: col, width: th * 2.2 });
			});
			return ov;
		}
		var tipo = parseInt(o.type, 10);
		var L = num(o.length, 5);
		var sep = num(o.separation, 2);
		var dia = num(o.diameter, 4);
		var t = Math.max(0.6, num(o.thickness, 0.25) * 2.2);
		var color = 'rgba(245, 176, 65, .95)';
		var ov = [];
		var w = ctx.bed.w;
		var h = ctx.bed.h;
		var corners = [
			[-1, -1], [1, -1], [-1, 1], [1, 1]
		];

		if (tipo === 0 || tipo === 2) {
			corners.forEach(function (c) {
				var x = c[0] < 0 ? 0 : w;
				var y = c[1] < 0 ? 0 : h;
				var hx = c[0] < 0 ? x - sep - L : x + sep;
				var hy = y + c[1] * sep;
				ov.push({ type: 'line', x1: hx, y1: hy, x2: hx + L, y2: hy, color: color, width: t });
				var vx = x + c[0] * sep;
				var vy = c[1] < 0 ? y - sep - L : y + sep;
				ov.push({ type: 'line', x1: vx, y1: vy, x2: vx, y2: vy + L, color: color, width: t });
			});
		}

		if (tipo === 1 || tipo === 2) {
			corners.forEach(function (c) {
				var cx = (c[0] < 0 ? 0 : w) + c[0] * (sep + dia / 2);
				var cy = (c[1] < 0 ? 0 : h) + c[1] * (sep + dia / 2);
				ov.push({ type: 'circle', cx: cx, cy: cy, r: dia / 2, color: color, width: t });
				ov.push({ type: 'circle', cx: cx, cy: cy, r: dia * 0.28, color: color, width: t });
				ov.push({ type: 'line', x1: cx - dia * 0.8, y1: cy, x2: cx + dia * 0.8, y2: cy, color: color, width: t });
				ov.push({ type: 'line', x1: cx, y1: cy - dia * 0.8, x2: cx, y2: cy + dia * 0.8, color: color, width: t });
			});
		}
		return ov;
	}

	var api = {
		MODELS: MODELS,
		get: function (id) { return MODELS[id] || null; },
		_union: union,
		_marksOverlay: marksOverlay
	};

	global.TOOL_MODELS = MODELS;
	global.toolModel = api.get;

	if (typeof module !== 'undefined' && module.exports) {
		module.exports = api;
	}
})(typeof window !== 'undefined' ? window : globalThis);
