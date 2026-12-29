/*
 * Espacio de trabajo: herramientas a la izquierda, cama y opciones a la derecha.
 */
(function () {
	'use strict';

	var el = {};
	var S = {
		machineId: 'doc',
		docBed: { w: 210, h: 297 },
		customBed: { w: 400, h: 400 },
		flip: false,
		bed: { w: 210, h: 297, grid: 25.4 },
		pieces: [],
		docName: null,
		selCount: 0,
		liveSel: null,
		syncing: false,
		demo: false,
		toolId: 'acomodar',
		query: '',
		opts: {},
		last: null,
		busy: false,
		exporting: false,
		exportCancel: false,
		exportJob: null,
		layers: [],
		layersSig: '',
		layersNombres: '',
		docMeta: null,
		timer: null,
		previewSnap: null,
		previewKey: '',
		previewPending: '',
		previewToken: 0,
		previewEnabled: false,
		siluetaAutoCache: {},
		siluetaAutoCacheLoaded: false,
		autoSiluetaPending: '',
		zoom: 1,
		panX: 0,
		panY: 0
	};
	var EXPORT_CFG_KEY = 'hcp_export_cfg_v1';

	function TR(s) {
		return (typeof window !== 'undefined' && window.I18N) ? window.I18N.t(s) : s;
	}

	function esIdiomaIngles() {
		return !!(typeof window !== 'undefined' && window.I18N && window.I18N.getLang() === 'en');
	}

	function previewActiva() {
		return S.toolId === 'silueta' || S.previewEnabled === true;
	}

	function actualizarPreviewToggle() {
		if (!el.previewToggle) { return; }
		var activo = previewActiva();
		var forzado = S.toolId === 'silueta';
		el.previewToggle.textContent = TR('Preview real');
		el.previewToggle.setAttribute('aria-label', TR('Vista previa real de la selección'));
		el.previewToggle.setAttribute('aria-pressed', activo ? 'true' : 'false');
		el.previewToggle.classList.toggle('on', activo);
		el.previewToggle.disabled = forzado;
		var titulo = forzado
			? 'Siempre activo en Siluetas de imagen'
			: (activo ? 'Desactivar vista previa real (más rápido)' : 'Activar vista previa real de la selección (puede tardar)');
		el.previewToggle.title = TR(titulo);
	}

	function actualizarBotonMultiSheet() {
		if (!el.btnMultiSheet) { return; }
		el.btnMultiSheet.hidden = S.toolId !== 'acomodar';
		el.btnMultiSheet.disabled = !!el.btnApply.disabled || S.busy === true;
	}

	function aplicarIdioma() {
		if (!window.I18N) { return; }
		var en = window.I18N.getLang() === 'en';
		document.documentElement.lang = en ? 'en' : 'es';
		document.title = TR('Herramientas de Corte PRO');
		var h1 = document.querySelector('.brand-text h1');
		if (h1) { h1.textContent = TR('Herramientas de Corte'); }
		if (el.q) { el.q.placeholder = TR('Buscar herramienta…'); }
		if (el.langToggle) {
			el.langToggle.textContent = en ? 'ES' : 'EN';
			el.langToggle.title = en ? 'Cambiar a español' : 'Switch to English';
			el.langToggle.setAttribute('aria-label', el.langToggle.title);
		}
		if (el.refresh) { var rr = TR('Actualizar estado del documento'); el.refresh.title = rr; el.refresh.setAttribute('aria-label', rr); }
		if (el.btnImport) {
			el.btnImport.title = TR('Importar un proyecto .cwprj de Brother CanvasWorkspace o un SVG');
			var si = el.btnImport.querySelector('span');
			if (si) { si.textContent = TR('Importar'); }
		}
		if (el.btnLimpiar) {
			el.btnLimpiar.title = TR('Limpiar cama: vacía solo la vista previa del panel, como si no hubiera selección. No borra ni modifica nada en las capas de Illustrator');
			var sl = el.btnLimpiar.querySelector('span');
			if (sl) { sl.textContent = TR('Limpiar cama'); }
		}
		if (el.btnPull) {
			el.btnPull.title = TR('Leer la selección de Illustrator');
			var sp = el.btnPull.querySelector('span');
			if (sp) { sp.textContent = TR('Traer selección'); }
		}
		if (el.btnDemo) {
			el.btnDemo.title = TR('Cargar piezas de ejemplo');
			if (!S.exporting) { el.btnDemo.textContent = TR('Ejemplo'); }
		}
		if (el.btnMultiSheet) {
			el.btnMultiSheet.textContent = TR('Aplicar en capas');
			el.btnMultiSheet.title = TR('Llena la mesa actual y reparte el resto en capas nuevas');
			el.btnMultiSheet.setAttribute('aria-label', el.btnMultiSheet.title);
		}
		if (el.emptyHint) {
			var es = el.emptyHint.querySelector('strong');
			var ss = el.emptyHint.querySelector('span');
			if (es) { es.textContent = TR('La cama está vacía'); }
			if (ss) { ss.textContent = TR('Selecciona objetos en Illustrator y pulsa «Traer selección»'); }
		}
		if (el.swap) {
			el.swap.title = TR('Girar la cama (vertical / horizontal)');
			el.swap.setAttribute('aria-label', TR('Girar la cama'));
		}
		if (el.zoomIn) { el.zoomIn.title = TR('Acercar (rueda del ratón sobre la vista)'); }
		if (el.zoomOut) { el.zoomOut.title = TR('Alejar (rueda del ratón sobre la vista)'); }
		if (el.zoomPct) { el.zoomPct.title = TR('Restablecer zoom al 100% (doble clic en la vista)'); }
		actualizarPreviewToggle();
	}

	/* ---------------- utilidades ---------------- */

	function num(v, def) {
		var x = parseFloat(String(v).replace(',', '.'));
		return isFinite(x) ? x : def;
	}

	function bedSourceInfo() {
		if (S.machineId === 'doc') {
			return { id: 'doc', name: 'Mesa del documento', w: S.docBed.w, h: S.docBed.h, grid: 25.4 };
		}
		if (S.machineId === 'custom') {
			return { id: 'custom', name: 'Tamaño personalizado (para Mosaico)', w: S.customBed.w, h: S.customBed.h, grid: 25.4 };
		}
		return machineById(S.machineId) || { id: 'doc', name: 'Mesa del documento', w: S.docBed.w, h: S.docBed.h, grid: 25.4 };
	}

	function currentMachine() {
		return bedSourceInfo();
	}

	function toolById(id) {
		for (var i = 0; i < TOOLS.length; i++) {
			if (TOOLS[i].id === id) {
				return TOOLS[i];
			}
		}
		return null;
	}

	function catOf(id) {
		for (var i = 0; i < CAT_CATS.length; i++) {
			if (CAT_CATS[i].id === id) {
				return CAT_CATS[i];
			}
		}
		return CAT_CATS[0];
	}

	function isStale() {
		if (S.demo || !S.pieces.length) {
			return false;
		}
		var live = S.liveSel == null ? S.selCount : S.liveSel;
		return live < S.selCount;
	}

	function defaultsFor(id) {
		var model = TOOL_MODELS[id];
		var out = {};
		if (!model) {
			return out;
		}
		(model.options || []).forEach(function (o) {
			if (o.type !== 'note') {
				out[o.key] = o.value;
			}
		});
		out.resizeArt = true;
		return out;
	}

	function optsFor(id) {
		if (!S.opts[id]) {
			S.opts[id] = defaultsFor(id);
		}
		return S.opts[id];
	}

	/* ---------------- estado del documento ---------------- */

	var STATUS_SCRIPT =
		'(function(){try{' +
		'if(!app.documents||app.documents.length===0){return "NODOC";}' +
		'var d=app.activeDocument;' +
		'var s=(d.selection&&d.selection.length)?d.selection.length:0;' +
		'var ab=d.artboards[d.artboards.getActiveArtboardIndex()].artboardRect;' +
		'return "DOC\\n"+d.name+"\\n"+s+"\\n"+Math.abs(ab[2]-ab[0])+"\\n"+Math.abs(ab[3]-ab[1]);' +
		'}catch(e){return "ERR|"+(e&&e.message?e.message:e);}})()';

	function applyDocState(hasDoc, name, selection, abWpt, abHpt) {
		var changed = hasDoc && S.docName && name && name !== S.docName;

		// Si el selector cambió sin que llegara su evento, nos ponemos al día.
		if (el.machine && el.machine.value && el.machine.value !== S.machineId) {
			S.machineId = el.machine.value;
			S.flip = false;
			syncBed();
		}

		S.docName = hasDoc ? name : null;
		S.selCount = hasDoc ? (selection || 0) : 0;
		S.liveSel = hasDoc ? (selection || 0) : 0;

		if (hasDoc && abWpt > 0 && abHpt > 0) {
			var antes = { w: S.docBed.w, h: S.docBed.h };
			S.docBed = {
				w: Math.round((abWpt / Host.PT_PER_MM) * 100) / 100,
				h: Math.round((abHpt / Host.PT_PER_MM) * 100) / 100
			};
			if (S.machineId === 'doc') {
				syncBed();
			}
			var cambioMesa = Math.abs(antes.w - S.docBed.w) > 0.5 || Math.abs(antes.h - S.docBed.h) > 0.5;
			if (cambioMesa && S.pieces.length && !S.demo) {
				S.pieces = [];
				S.layout = null;
				UI.toast('info', 'La mesa cambió', 'Vuelve a traer la selección para verla en su sitio.');
			}
		}

		document.body.classList.toggle('has-doc', !!hasDoc);
		el.chipDoc.querySelector('.chip-label').textContent = hasDoc ? (name || TR('Documento sin título')) : TR('Sin documento');
		var nSelChip = hasDoc ? S.selCount : 0;
		var enChip = window.I18N && window.I18N.getLang() === 'en';
		el.chipSelection.textContent = nSelChip === 1 ? (enChip ? '1 object' : '1 objeto') : (nSelChip + (enChip ? ' objects' : ' objetos'));

		if (changed && S.pieces.length && !S.demo) {
			S.pieces = [];
			UI.toast('info', 'Documento cambiado', 'Vuelve a traer la selección.');
		}
		if (hasDoc) { loadInspect(); }
		recalc();
	}

	function refreshStatus() {
		if (S.busy || S.exporting) {
			return;
		}
		CEP.evalScript(STATUS_SCRIPT, function (res) {
			var r = String(res == null ? '' : res).trim();
			if (r.indexOf('DOC\n') === 0) {
				var p = r.split('\n');
				applyDocState(true, p[1] || '', parseInt(p[2], 10), parseFloat(p[3]), parseFloat(p[4]));
				maybeLiveSync();
			} else if (r === 'NODOC') {
				applyDocState(false, '', 0, 0, 0);
			}
		});
	}

	/* ---------------- máquina / cama ---------------- */

	function buildMachineSelect() {
		el.machine.innerHTML = '';
		el.docOption = document.createElement('option');
		el.docOption.value = 'doc';
		el.docOption.textContent = TR('Mesa del documento');
		el.machine.appendChild(el.docOption);

		// Tamaños predefinidos de "mesa de trabajo" en CanvasWorkspace.
		var gCW = document.createElement('optgroup');
		gCW.label = TR('CanvasWorkspace (mesa de trabajo)');
		CW_SIZES_CL.forEach(function (s) {
			gCW.appendChild(option(s.id, s.name));
		});
		gCW.appendChild(option('custom', TR('Tamaño personalizado (para Mosaico)…')));

		var gMachines = document.createElement('optgroup');
		gMachines.label = TR('Máquinas y tapetes');
		MACHINES_CL.forEach(function (m) {
			gMachines.appendChild(option(m.id, TR(m.name)));
		});

		var gSheets = document.createElement('optgroup');
		gSheets.label = TR('Tamaños de hoja');
		SHEETS_CL.forEach(function (s) {
			gSheets.appendChild(option(s.id, TR(s.name)));
		});

		el.machine.appendChild(gCW);
		el.machine.appendChild(gMachines);
		el.machine.appendChild(gSheets);
		el.machine.value = S.machineId;

		el.customRow = document.getElementById('customRow');

		function option(value, label) {
			var o = document.createElement('option');
			o.value = value;
			o.textContent = label;
			return o;
		}
	}

	function syncBed() {
		var m = bedSourceInfo();
		var w = S.flip ? m.h : m.w;
		var h = S.flip ? m.w : m.h;
		S.bed = { w: w, h: h, grid: m.grid || 25.4 };
		el.dims.textContent = UI.num(w) + ' × ' + UI.num(h) + ' mm' +
			(S.machineId === 'doc' ? ' · ' + TR('mesa del documento') : '');
		if (el.docOption) {
			el.docOption.textContent = TR('Mesa del documento') + ' (' + UI.num(S.docBed.w) + ' × ' + UI.num(S.docBed.h) + ' mm)';
		}
		el.customRow.hidden = S.machineId !== 'custom';
		if (S.machineId === 'custom') {
			el.bedW.value = UI.num(w);
			el.bedH.value = UI.num(h);
		}
	}

	var resizeTimer = null;
	var resizing = false;

	function resizeBoardNow() {
		if (resizing || !el.autoResize || !el.autoResize.checked || !S.docName) {
			return;
		}
		if (Math.abs(S.bed.w - S.docBed.w) < 0.5 && Math.abs(S.bed.h - S.docBed.h) < 0.5) {
			return;
		}
		resizing = true;
		var objetivo = { w: S.bed.w, h: S.bed.h };
		CEP.evalScript(Host.resizeBoardScript(objetivo.w, objetivo.h), function (raw) {
			resizing = false;
			var out = Host.parseApply(raw);
			if (!out.ok) {
				UI.toast('err', 'No se pudo redimensionar la mesa', out.error || '');
				return;
			}
			S.docBed = objetivo;
			syncBed();
			refreshStatus();
			// tras redimensionar la mesa hay que releer las piezas en su sitio
			pull(true);
		});
	}

	function scheduleResizeBoard() {
		clearTimeout(resizeTimer);
		resizeTimer = setTimeout(resizeBoardNow, 350);
	}


	/* ---------------- lista de herramientas ---------------- */

	function renderTools() {
		var q = UI.norm(S.query).trim();
		var byCat = {};
		TOOLS.forEach(function (t) {
			var match = !q || UI.norm(TR(t.name)).indexOf(q) !== -1 || UI.norm(TR(t.desc)).indexOf(q) !== -1;
			if (!match) {
				return;
			}
			(byCat[t.cat] = byCat[t.cat] || []).push(t);
		});

		el.toolList.innerHTML = '';

		CAT_CATS.forEach(function (c) {
			if (c.id === 'todas') {
				return;
			}
			var list = byCat[c.id];
			if (!list || !list.length) {
				return;
			}
			var head = document.createElement('div');
			head.className = 'tool-group';
			head.textContent = TR(c.label);
			el.toolList.appendChild(head);

			list.forEach(function (t) {
				var native = !!TOOL_MODELS[t.id];
				var b = document.createElement('button');
				b.type = 'button';
				b.className = 'tool-item' + (t.id === S.toolId ? ' active' : '');
				b.dataset.id = t.id;
				b.title = TR(t.desc);
				b.style.setProperty('--accent', (catOf(t.cat).color || '#2d8ceb'));
				b.innerHTML =
					'<span class="ico"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" ' +
					'stroke-linecap="round" stroke-linejoin="round">' + (TOOL_ICONS[t.id] || '') + '</svg></span>' +
					'<span class="tname">' + UI.esc(TR(t.name)) + '</span>' +
					(native ? '' : '<span class="badge-dialog">diálogo</span>');
				b.addEventListener('click', function () {
					selectTool(t.id);
				});
				el.toolList.appendChild(b);
			});
		});

		if (!el.toolList.children.length) {
			var empty = document.createElement('div');
			empty.className = 'tool-group';
			empty.textContent = TR('sin resultados');
			el.toolList.appendChild(empty);
		}
	}

	function selectTool(id) {
		if (S.toolId === id) {
			return;
		}
		S.toolId = id;
		if (!previewActiva()) { olvidarPreviewSeleccion(); }
		actualizarPreviewToggle();
		Array.prototype.forEach.call(el.toolList.querySelectorAll('.tool-item'), function (b) {
			b.classList.toggle('active', b.dataset.id === id);
		});
		renderOptions();
		recalc();
		if (previewActiva()) { pedirPreviewSeleccion(); }
		if (id === 'acomodar') { autoSiluetasPNG(); }
		if (id === 'exportador') { loadInspect(); }
	}

	/* ---------------- opciones ---------------- */

	function renderOptions() {
		var model = TOOL_MODELS[S.toolId];
		var tool = toolById(S.toolId);
		if (window.ColorPicker) { ColorPicker.closeAll(); }
		el.options.innerHTML = '';

		if (!model) {
			var note = document.createElement('div');
			note.className = 'dialog-note';
			note.innerHTML = '<strong>' + UI.esc(tool ? tool.name : '') + '</strong>' +
				'<span>Esta herramienta mantiene su propio diálogo de Illustrator, pero puedes ' +
				'previsualizar el punto de partida en la cama.</span>' +
				'<em>' + UI.esc(tool ? tool.desc : '') + '</em>';
			el.options.appendChild(note);
			return;
		}

		var opts = optsFor(S.toolId);

		if (S.toolId === 'silueta' && opts && !opts.archivo && S.imagenSel) { opts.archivo = S.imagenSel; }

		if (S.toolId === 'exportador' && opts && !opts.folder) {
			opts.folder = (S.docMeta && S.docMeta.docsFolder) || defaultFolder();
		}

		(model.options || []).forEach(function (o) {
			if (typeof o.when === 'function' && !o.when(opts)) { return; }
			var wrap = document.createElement('div');

			if (o.type === 'note') {
				wrap.className = 'field note span2';
				wrap.textContent = TR(o.label);
				el.options.appendChild(wrap);
				return;
			}

			if (o.type === 'button') {
				wrap.className = 'field span2';
				var bbtn = document.createElement('button');
				bbtn.type = 'button';
				bbtn.className = 'btn btn-ghost';
				bbtn.textContent = TR(o.label);
				bbtn.addEventListener('click', function () { limpiarCama(); });
				wrap.appendChild(bbtn);
				el.options.appendChild(wrap);
				return;
			}

			if (o.type === 'check') {
				wrap.className = 'field check' + (o.span === 2 ? ' span2' : '');
				var cb = document.createElement('input');
				cb.type = 'checkbox';
				cb.checked = !!opts[o.key];
				cb.addEventListener('change', function () {
					opts[o.key] = cb.checked;
					if (o.refresh) { renderOptions(); }
					recalc();
				});
				var lb = document.createElement('label');
				lb.textContent = TR(o.label);
				lb.addEventListener('click', function () {
					cb.click();
				});
				wrap.appendChild(cb);
				wrap.appendChild(lb);
				el.options.appendChild(wrap);
				return;
			}

			wrap.className = 'field' + (o.span === 2 ? ' span2' : '');
			var label = document.createElement('label');
			label.textContent = TR(o.label);
			wrap.appendChild(label);

			var control = document.createElement('div');
			control.className = 'control';

			if (o.type === 'select') {
				var sel = document.createElement('select');
				var vals = (typeof o.values === 'function') ? o.values(S) : (o.values || []);
				vals.forEach(function (pair) {
					var op = document.createElement('option');
					op.value = pair[0];
					op.textContent = TR(pair[1]);
					sel.appendChild(op);
				});
				var existeValor = false;
				for (var vi = 0; vi < vals.length; vi++) {
					if (String(vals[vi][0]) === String(opts[o.key])) { existeValor = true; break; }
				}
				if (!existeValor && vals.length) { opts[o.key] = String(vals[0][0]); }
				sel.value = String(opts[o.key]);
				sel.addEventListener('change', function () {
					opts[o.key] = sel.value;
					if (o.refresh) { renderOptions(); }
					recalc();
				});
				control.appendChild(sel);
			} else if (o.type === 'file') {
				var finp = document.createElement('input');
				finp.type = 'text';
				finp.value = opts[o.key] == null ? '' : opts[o.key];
				finp.addEventListener('input', function () { opts[o.key] = finp.value; });
				control.appendChild(finp);
				var fbtn = document.createElement('button');
				fbtn.type = 'button';
				fbtn.textContent = TR('Elegir…');
				fbtn.addEventListener('click', function () {
					pickImageFile(function (rutaElegida) { opts[o.key] = rutaElegida; finp.value = rutaElegida; recalc(); });
				});
				control.appendChild(fbtn);
			} else if (o.type === 'color') {
				var chex = window.ColorPicker ? ColorPicker.normalizar(opts[o.key], o.value || '#FFFFFF') : String(opts[o.key] || o.value || '#FFFFFF');
				opts[o.key] = chex;
				var cbtn = document.createElement('button');
				cbtn.type = 'button';
				cbtn.className = 'cp-swatch';
				cbtn.title = 'Elegir color…';
				cbtn.setAttribute('aria-label', 'Elegir color: ' + o.label);
				cbtn.style.backgroundColor = chex;
				var ctxt = document.createElement('input');
				ctxt.type = 'text';
				ctxt.className = 'cp-hextext';
				ctxt.value = chex;
				ctxt.maxLength = 7;
				ctxt.spellcheck = false;
				ctxt.setAttribute('aria-label', o.label + ' (HEX)');
				control.appendChild(cbtn);
				control.appendChild(ctxt);
				var cpick = window.ColorPicker ? ColorPicker.attach(cbtn, chex, function (hex) {
					opts[o.key] = hex;
					cbtn.style.backgroundColor = hex;
					ctxt.value = hex;
					scheduleRecalc();
				}) : null;
				ctxt.addEventListener('input', function () {
					var hx = window.ColorPicker ? ColorPicker.normalizar(ctxt.value, '') : '';
					if (hx) {
						opts[o.key] = hx;
						cbtn.style.backgroundColor = hx;
						if (cpick) { cpick.set(hx); }
						scheduleRecalc();
					}
				});
				ctxt.addEventListener('blur', function () { ctxt.value = opts[o.key]; });
			} else if (o.type === 'text') {
				var tinp = document.createElement('input');
				tinp.type = 'text';
				tinp.value = opts[o.key] == null ? '' : opts[o.key];
				if (o.placeholder) { tinp.placeholder = o.placeholder; }
				tinp.addEventListener('input', function () {
					opts[o.key] = tinp.value;
				});
				control.appendChild(tinp);
			} else {
				var inp = document.createElement('input');
				inp.type = 'number';
				inp.value = opts[o.key];
				if (o.min != null) { inp.min = o.min; }
				if (o.max != null) { inp.max = o.max; }
				if (o.step != null) { inp.step = o.step; }
				inp.addEventListener('input', function () {
					opts[o.key] = num(inp.value, o.value);
					scheduleRecalc();
				});
				inp.addEventListener('wheel', function (ev) {
					ev.preventDefault();
					var st = Number(inp.step) || (o.step != null ? o.step : 1) || 1;
					var v2 = num(inp.value, o.value) + (ev.deltaY < 0 ? st : -st);
					if (o.min != null && v2 < o.min) { v2 = o.min; }
					if (o.max != null && v2 > o.max) { v2 = o.max; }
					inp.value = v2;
					opts[o.key] = v2;
					scheduleRecalc();
				}, { passive: false });
				control.appendChild(inp);
				if (o.unit && o.unit !== 'u') {
					var unit = document.createElement('span');
					unit.className = 'unit';
					unit.textContent = o.unit;
					control.appendChild(unit);
				}
			}

			wrap.appendChild(control);
			el.options.appendChild(wrap);
		});

		// opción común de los modos que colocan piezas
		if (model.apply) {
			var appliesToBed = ['acomodar', 'rellenar_mesa', 'centrar', 'escalar_cama'].indexOf(S.toolId) !== -1;
			if (appliesToBed) {
				var wrap2 = document.createElement('div');
				wrap2.className = 'field check span2';
				var cb2 = document.createElement('input');
				cb2.type = 'checkbox';
				cb2.checked = opts.resizeArt !== false;
				cb2.addEventListener('change', function () {
					opts.resizeArt = cb2.checked;
				});
				var lb2 = document.createElement('label');
				lb2.textContent = 'Ajustar la mesa al tamaño de la cama';
				lb2.addEventListener('click', function () {
					cb2.click();
				});
				wrap2.appendChild(cb2);
				wrap2.appendChild(lb2);
				el.options.appendChild(wrap2);
			}
		}

		// Barra compacta de acciones sobre las opciones (icono + etiqueta corta, con tooltip)
		var barra = document.createElement('div');
		barra.className = 'opt-tools';
		barra.setAttribute('role', 'group');
		barra.setAttribute('aria-label', 'Acciones sobre las opciones');

		function botonOpcion(icono, texto, titulo, alPulsar) {
			var b = document.createElement('button');
			b.type = 'button';
			b.className = 'opt-tool';
			b.title = TR(titulo);
			b.setAttribute('aria-label', TR(titulo));
			b.innerHTML = icono + '<span>' + UI.esc(TR(texto)) + '</span>';
			b.addEventListener('click', alPulsar);
			return b;
		}

		var ICO_RESET = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4.5 12a7.5 7.5 0 1 0 2.2-5.3"/><path d="M4 4.5V9h4.5"/></svg>';
		var ICO_GUARDAR = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 3.5h11.2L19.5 7v13.5H5Z"/><path d="M8.5 3.5v5h7v-5"/><path d="M8.5 20.5V13h7v7.5"/></svg>';
		var ICO_CARGAR = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3.5 7.5a1 1 0 0 1 1-1h4.6l2 2h8.4a1 1 0 0 1 1 1v1h-17Z"/><path d="M3.5 10.5h17l-1.6 8a1 1 0 0 1-1 .8H6.1a1 1 0 0 1-1-.8Z"/></svg>';
		var ICO_DESHACER = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9.5 6.5 5 11l4.5 4.5"/><path d="M5.5 11h8.5a5 5 0 0 1 0 10h-3"/></svg>';

		barra.appendChild(botonOpcion(ICO_RESET, 'Restablecer', 'Restablecer parámetros: volver a los valores por defecto de esta herramienta', function () {
			S.opts[S.toolId] = defaultsFor(S.toolId);
			renderOptions();
			recalc();
		}));
		barra.appendChild(botonOpcion(ICO_GUARDAR, 'Guardar plantilla', 'Guardar las opciones actuales como plantilla de esta herramienta', function () {
			try { localStorage.setItem('hcp_plantilla_' + S.toolId, JSON.stringify(S.opts[S.toolId])); UI.toast('ok', 'Plantilla guardada', 'Opciones guardadas para esta herramienta.'); } catch (e) { UI.toast('err', 'Plantilla', e.message); }
		}));
		barra.appendChild(botonOpcion(ICO_CARGAR, 'Cargar plantilla', 'Cargar la plantilla guardada de esta herramienta', function () {
			try {
				var s = localStorage.getItem('hcp_plantilla_' + S.toolId);
				if (!s) { UI.toast('info', 'Plantilla', 'No hay plantilla guardada para esta herramienta.'); return; }
				var tplCargada = JSON.parse(s);
				var defT = defaultsFor(S.toolId);
				for (var kk in defT) {
					if (Object.prototype.hasOwnProperty.call(defT, kk) && !(kk in tplCargada)) { tplCargada[kk] = defT[kk]; }
				}
				S.opts[S.toolId] = tplCargada;
				renderOptions(); recalc();
			} catch (e2) { UI.toast('err', 'Plantilla', e2.message); }
		}));
		barra.appendChild(botonOpcion(ICO_DESHACER, 'Deshacer', 'Deshacer el último cambio en Illustrator (Ctrl+Z)', function () {
			CEP.evalScript('(function(){try{app.undo();return "OK";}catch(e){return "ERR|"+e;}})()', function (raw) {
				var s = String(raw == null ? '' : raw).trim();
				if (s.indexOf('OK') === 0) { refreshStatus(); } else { UI.toast('err', 'Deshacer', s); }
			});
		}));
		el.options.appendChild(barra);
	}

	function scheduleRecalc() {
		clearTimeout(S.timer);
		S.timer = setTimeout(recalc, 80);
	}

	/* ---------------- zoom de la vista previa ---------------- */

	var ZOOM_MIN = 0.5, ZOOM_MAX = 8;

	function actualizarZoomUI() {
		if (el.zoomPct) { el.zoomPct.textContent = Math.round(S.zoom * 100) + '%'; }
		if (el.canvasWrap) { el.canvasWrap.classList.toggle('zoomed', S.zoom > 1.001); }
	}

	function cambiarZoom(nuevo, cx, cy) {
		nuevo = Math.max(ZOOM_MIN, Math.min(ZOOM_MAX, nuevo));
		if (Math.abs(nuevo - S.zoom) < 0.0001) { return; }
		var w = el.canvas.clientWidth || 1;
		var h = el.canvas.clientHeight || 1;
		if (cx == null) { cx = w / 2; }
		if (cy == null) { cy = h / 2; }
		var ccx = w / 2, ccy = h / 2;
		var bx = ccx + (cx - ccx - S.panX) / S.zoom;
		var by = ccy + (cy - ccy - S.panY) / S.zoom;
		S.zoom = nuevo;
		if (nuevo <= 1.0001) {
			S.panX = 0; S.panY = 0;
		} else {
			S.panX = cx - ccx - nuevo * (bx - ccx);
			S.panY = cy - ccy - nuevo * (by - ccy);
		}
		recalc();
	}

	function restablecerZoom() {
		S.zoom = 1; S.panX = 0; S.panY = 0;
		if (el.canvasWrap) { el.canvasWrap.classList.remove('panning'); }
		recalc();
	}

	/* ---------------- cálculo y dibujo ---------------- */

	function recalc() {
		var model = TOOL_MODELS[S.toolId];
		var opts = optsFor(S.toolId);
		if (S.toolId === 'exportador') {
			try { localStorage.setItem(EXPORT_CFG_KEY, JSON.stringify(opts)); } catch (eCfg) { }
		}
		var ctx = {
			bed: S.bed,
			pieces: S.pieces,
			opts: opts,
			selCount: S.selCount,
			layers: S.layers,
			boardName: currentMachine().name
		};

		var scene = { placements: [], overlays: [] };
		var result = null;

		if (model) {
			try {
				result = model.build(ctx);
			} catch (e) {
				result = { placements: [], overlays: [], error: e.message };
			}
			scene.placements = result.placements || [];
			scene.overlays = result.overlays || [];
			scene.sheets = result.sheets || null;
		} else if (S.pieces.length) {
			scene.placements = S.pieces.map(function (p) {
				return { p: p.index, x: p.x, y: p.y, w: p.w, h: p.h, rot: 0, label: p.index + 1 };
			});
		}

		if (model && model.kind === 'silueta') {
			siluetaPreviewOverlay(scene);
		}
		if (S.toolId === 'marcas_registro' && model) {
			var prf = ctx.opts.perfil || 'generico';
			var fmx = prf === 'leonardo' ? 11 : (prf === 'brother' ? 7 : 0);
			var fmy = prf === 'leonardo' ? 16 : (prf === 'brother' ? 7 : 0);
			if (fmx > 0 || fmy > 0) {
				scene.overlays.push({ type: 'rect', x: fmx, y: fmy, w: ctx.bed.w - fmy * 0 - fmx * 2, h: ctx.bed.h - fmy * 2, color: 'rgba(226, 60, 60, .95)', width: 1.4, dash: [5, 3] });
			}
		}

		S.last = { scene: scene, result: result, ctx: ctx };

		if (model && model.kind === 'silueta') {
			try { maybeSiluetaPreview(opts); } catch (eSp) { siluetaLog('EXC ' + (eSp && eSp.message)); }
		}

		var superficie = (S.docBed && S.docBed.w > 0) ? S.docBed : S.bed;
		scene.cama = S.bed;

		if (!S.pieces.length) { S.previewSnap = null; S.previewKey = ''; S.previewPending = ''; S.previewToken++; }
		var picture = null;
		if (S.toolId === 'silueta' && S.siluetaImg && S.siluetaImg.img && S.pieces.length) {
			picture = { img: S.siluetaImg.img, x: S.pieces[0].x, y: S.pieces[0].y, w: S.pieces[0].w, h: S.pieces[0].h };
		} else if (previewActiva() && S.previewSnap && S.previewSnap.img) {
			picture = S.previewSnap;
		}

		Preview.draw(el.canvas, {
			bed: superficie,
			scene: scene,
			margin: S.toolId === 'cama_trabajo' ? 0 : num(opts.margin, 0),
			picture: picture,
			fuente: S.pieces,
			sheets: scene.sheets || null,
			zoom: S.zoom,
			panX: S.panX,
			panY: S.panY,
			maxHeight: Math.max(160, el.canvasWrap.clientHeight - 8)
		});

		actualizarZoomUI();
		updateMeta();
	}

	function updateMeta() {
		var model = TOOL_MODELS[S.toolId];
		var result = S.last ? S.last.result : null;
		var scene = S.last ? S.last.scene : null;
		var pieceCount = scene ? scene.placements.length : 0;
		var hasPieces = S.pieces.length > 0;
		var needsPieces = model ? model.needsPieces !== false : true;
		var badges = [];
		var hint = '';
		var warn = false;

		var placements = scene ? scene.placements : [];
		if (placements.length > 0 && !S.pieces.length) {
			hasPieces = true;
		}

		var fuera = 0;
		placements.forEach(function (pl) {
			if (pl.x < -0.5 || pl.y < -0.5 ||
				pl.x + pl.w > S.bed.w + 0.5 || pl.y + pl.h > S.bed.h + 0.5) {
				fuera += 1;
			}
		});

		el.emptyHint.classList.toggle('hidden', hasPieces || !needsPieces || S.toolId === 'marcas_registro' || S.toolId === 'cama_trabajo');

		if (model) {
			if (result && result.error) {
				badges.push({ kind: 'bad', html: UI.esc(result.error) });
			} else if (hasPieces || !needsPieces) {
				if (S.toolId === 'rellenar_mesa') {
					badges.push({ kind: '', html: '<b>' + pieceCount + '</b> ' + TR('copias') });
				} else if (needsPieces) {
					badges.push({ kind: '', html: '<b>' + pieceCount + '</b> ' + TR('piezas') });
				}
				if (result && result.detail) {
					badges.push({ kind: '', html: UI.esc(result.detail) });
				}
				if (result && result.overflow > 0) {
					badges.push({ kind: 'bad', html: '<b>' + result.overflow + '</b> ' + TR('no caben') });
				}
				if (fuera > 0) {
					badges.push({ kind: 'bad', html: '<b>' + fuera + '</b> ' + TR('fuera de la cama') });
				}
			}
			if (isStale()) {
				badges.push({ kind: 'warn', html: TR('selección perdida') });
			}
		}

		el.meta.innerHTML = badges.map(function (b) {
			return '<span class="badge ' + (b.kind || '') + '">' + b.html + '</span>';
		}).join('');

		var enoughPieces = needsPieces ? hasPieces : true;
		var canApply = !!model
			? (!S.demo && !isStale() && enoughPieces && (!result || !result.error))
			: !!S.docName; // las herramientas con diálogo solo necesitan un documento abierto
		if (model && model.kind === 'export') {
			canApply = !!S.docName && !S.exporting;
		}
		el.btnApply.disabled = !canApply;
		actualizarBotonMultiSheet();
		var etiquetaExportar = 'Exportar';
		if (model && model.kind === 'export') {
			var fmtB = optsFor(S.toolId).formato || 'cwprj';
			etiquetaExportar = fmtB === 'svg' ? 'Exportar SVG' : fmtB === 'png' ? 'Exportar PNG' : fmtB === 'todos' ? 'Exportar todo' : 'Exportar CWPRJ';
		}
		el.btnApply.textContent = S.exporting
			? TR('Exportando…')
			: (model ? (model.kind === 'export' ? TR(etiquetaExportar) : TR('Aplicar a la cama')) : TR('Abrir diálogo de la herramienta'));

		if (!model) {
			hint = 'Abre el diálogo original de la herramienta; el resultado se aplica allí.';
		} else if (isStale()) {
			hint = 'La selección cambió: vuelve a pulsar «Traer selección».';
			warn = true;
		} else if (result && result.error) {
			hint = result.error;
			warn = true;
		} else if (needsPieces && !hasPieces) {
			hint = 'Selecciona piezas en Illustrator y pulsa «Traer selección» para verlas aquí.';
		} else if (fuera > 0) {
			hint = esIdiomaIngles()
				? (fuera === 1 ? '1 piece is' : fuera + ' pieces are') + ' outside the ' + UI.num(S.bed.w) + ' × ' + UI.num(S.bed.h) +
					' mm bed. Choose “Document bed” or bring the selection again.'
				: fuera + ' pieza(s) quedan fuera de la cama de ' + UI.num(S.bed.w) + ' × ' + UI.num(S.bed.h) +
					' mm. Elige «Mesa del documento» o vuelve a traer la selección.';
			warn = true;
		} else if (result && result.overflow > 0) {
			hint = esIdiomaIngles()
				? result.overflow + (result.overflow === 1 ? ' piece does not fit: reduce spacing or margin, or choose another bed.' : ' pieces do not fit: reduce spacing or margin, or choose another bed.')
				: result.overflow + ' pieza(s) no caben: reduce separación o margen, o elige otra cama.';
			warn = true;
		} else if (S.demo) {
			hint = 'Modo ejemplo: son piezas de muestra, no se aplican a Illustrator.';
		} else if (model.kind === 'export') {
			var fmtH = optsFor(S.toolId).formato || 'cwprj';
			hint = fmtH === 'svg' ? 'Se exportará el SVG de corte de la mesa activa.'
				: fmtH === 'png' ? 'Se exportará el PNG de impresión de la mesa activa.'
				: fmtH === 'todos' ? 'Se exportarán los 3 formatos: CWPRJ, SVG y PNG.'
				: 'Se exportará el proyecto CWPRJ para Brother (CanvasWorkspace).';
		} else {
			hint = 'Ajusta las opciones y aplica cuando el acomodo te convenza.';
			var cambiaMesa = ['acomodar', 'rellenar_mesa', 'centrar', 'escalar_cama', 'cama_trabajo'].indexOf(S.toolId) !== -1;
			if (cambiaMesa && S.machineId !== 'doc' && S.docName &&
				(Math.abs(S.bed.w - S.docBed.w) > 0.5 || Math.abs(S.bed.h - S.docBed.h) > 0.5)) {
				hint = esIdiomaIngles()
					? 'When applied, the bed will change from ' + UI.num(S.docBed.w) + ' × ' + UI.num(S.docBed.h) +
						' mm to ' + UI.num(S.bed.w) + ' × ' + UI.num(S.bed.h) + ' mm.'
					: 'Al aplicar, la mesa pasará de ' + UI.num(S.docBed.w) + ' × ' + UI.num(S.docBed.h) +
						' a ' + UI.num(S.bed.w) + ' × ' + UI.num(S.bed.h) + ' mm.';
			}
		}

		el.hint.textContent = TR(hint);
		el.hint.classList.toggle('warn', warn);
	}

	/* ---------------- acciones ---------------- */

	function pull(silent) {
		if (S.busy) {
			return;
		}
		el.btnPull.disabled = true;
		CEP.evalScript(Host.infoScript(), function (raw) {
			el.btnPull.disabled = false;
			var info = Host.parseInfo(raw);

			if (!info.ok) {
				if (silent) {
					S.pieces = [];
					S.layout = null;
					recalc();
					return;
				}
				if (info.reason === 'no-doc') {
					UI.toast('err', 'Sin documento', 'Abre o crea un documento en Illustrator.');
				} else {
					UI.toast('err', 'No se pudo leer la selección', info.reason);
				}
				return;
			}

			S.docName = info.doc.name;
			S.selCount = info.doc.selCount;
			S.liveSel = info.doc.selCount;
			S.demo = false;
			S.pieces = info.pieces;
			leerImagenSeleccion();

			if (info.doc.abW > 0 && info.doc.abH > 0) {
				S.docBed = { w: info.doc.abW, h: info.doc.abH };
				if (S.machineId === 'doc') {
					syncBed();
				}
			}

			if (!S.pieces.length) {
				if (!silent) {
					UI.toast('info', 'Nada seleccionado', 'Selecciona las piezas en Illustrator y vuelve a pulsar.');
				}
				recalc();
				return;
			}
			if (info.capped) {
				UI.toast('info', 'Selección grande', 'Solo se previsualizan las primeras ' + S.pieces.length + ' piezas.');
			}
			recalc();
			if (S.toolId === 'acomodar') { autoSiluetasPNG(); }
			pedirPreviewSeleccion();
		});
	}

	/* ---------------- sincronización en vivo de la selección ---------------- */

	function maybeLiveSync() {
		if (S.demo || S.busy || S.exporting || S.syncing || !S.pieces.length) {
			return;
		}
		S.syncing = true;
		CEP.evalScript(Host.infoScript(), function (raw) {
			S.syncing = false;
			var info = Host.parseInfo(raw);
			if (!info.ok || !info.pieces || info.pieces.length !== S.pieces.length) {
				return;
			}
			var changed = false;
			for (var i = 0; i < info.pieces.length; i++) {
				var a = S.pieces[i];
				var b = info.pieces[i];
				if (Math.abs(a.x - b.x) > 0.05 || Math.abs(a.y - b.y) > 0.05 ||
					Math.abs(a.w - b.w) > 0.05 || Math.abs(a.h - b.h) > 0.05 || a.name !== b.name) {
					changed = true;
					break;
				}
			}
			if (changed) {
				S.pieces = info.pieces;
				recalc();
				if (S.toolId === 'acomodar') { autoSiluetasPNG(); }
				pedirPreviewSeleccion();
			}
		});
	}
	function demo() {
		S.demo = true;
		olvidarPreviewSeleccion();
		S.docName = null;
		S.selCount = 0;
		S.liveSel = 0;
		S.pieces = [
			{ index: 0, name: 'Sticker 8×5', x: 10, y: 10, w: 80, h: 50 },
			{ index: 1, name: 'Sticker 5×8', x: 100, y: 10, w: 50, h: 80 },
			{ index: 2, name: 'Etiqueta 7×3', x: 160, y: 20, w: 70, h: 30 },
			{
				index: 3, name: 'Círculo 60', x: 10, y: 80, w: 60, h: 60,
				shape: [[[30, 0], [45, 4.02], [55.98, 15], [60, 30], [55.98, 45], [45, 55.98],
					[30, 60], [15, 55.98], [4.02, 45], [0, 30], [4.02, 15], [15, 4.02]]]
			},
			{ index: 4, name: 'Recta 12×2', x: 80, y: 100, w: 120, h: 20 },
			{ index: 5, name: 'Cuadro 9×9', x: 210, y: 80, w: 90, h: 90 },
			{
				index: 6, name: 'Estrella 64', x: 20, y: 170, w: 64, h: 64,
				shape: [[[32, 0], [39.94, 21.08], [62.43, 22.11], [44.84, 36.17], [50.81, 57.89],
					[32, 45.5], [13.19, 57.89], [19.16, 36.17], [1.57, 22.11], [24.06, 21.08]]]
			}
		];
		recalc();
		UI.toast('info', 'Ejemplo cargado', 'Piezas de muestra para probar la previsualización.');
	}

	function apply() {
		var forceMulti = arguments[0] === true;
		siluetaLog('apply forceMulti=' + forceMulti + ' tool=' + S.toolId + ' sel=' + S.selCount + ' pieces=' + S.pieces.length);
		var model = TOOL_MODELS[S.toolId];
		var tool = toolById(S.toolId);

		if (!model) {
			openDialog(tool);
			return;
		}
		if (model.kind === 'export') {
			runExport();
			return;
		}
		if (model.kind === 'silueta') {
			runSilueta();
			return;
		}
		if (S.busy || S.demo || isStale()) {
			return;
		}

		var ctx = S.last.ctx;
		if (forceMulti && S.toolId === 'acomodar') {
			ctx = {};
			for (var ck in S.last.ctx) {
				if (Object.prototype.hasOwnProperty.call(S.last.ctx, ck)) { ctx[ck] = S.last.ctx[ck]; }
			}
			ctx.multiSheet = true;
		}
		var res;
		try {
			res = model.apply(ctx);
		} catch (e) {
			UI.toast('err', 'No se pudo preparar', e.message);
			return;
		}
		siluetaLog('apply boards=' + (res.sheets ? res.sheets.length : 0) + ' placements=' + ((res.placements || []).length) + ' overflow=' + (res.overflow || 0));

		var script;
		var esPlace = res.kind === 'place';
		if (esPlace) {
			script = Host.applyScript({
				bedW: S.bed.w,
				bedH: S.bed.h,
				resize: ctx.opts.resizeArt !== false,
				fill: !!res.fill,
				expect: S.selCount,
				placements: res.placements,
				layerPrefix: (window.I18N && window.I18N.getLang() === 'en') ? 'Layer' : 'Capa',
				boards: res.sheets ? res.sheets.map(function (b) { return { placements: b.placements }; }) : null
			});
		} else {
			script = res.es;
		}

		S.busy = true;
		document.body.classList.add('busy');
		el.btnApply.disabled = true;
		actualizarBotonMultiSheet();
		var label = el.btnApply.textContent;
		el.btnApply.textContent = 'Aplicando…';

		CEP.evalScript(script, function (raw) {
			S.busy = false;
			document.body.classList.remove('busy');
			el.btnApply.textContent = label;
			updateMeta();

			var out = Host.parseApply(raw);
			siluetaLog('apply result ' + String(raw).slice(0, 180));
			if (!out.ok) {
				UI.toast('err', 'No se pudo aplicar', out.error || 'Error desconocido.');
			} else {
				var extra = '';
				var md = /^capas=(\d+)/.exec(String(out.detail || ''));
				if (md && parseInt(md[1], 10) > 1) { extra = ' en ' + md[1] + ' capas'; }
				var msg = out.made === 0
					? 'Sin cambios: ya estaba así.'
					: out.made + (out.made === 1 ? ' elemento procesado' : ' elementos procesados') + extra + '.';
				if (S.toolId === 'acomodar' && res.overflow > 0) {
					msg += forceMulti
						? ' Quedaron ' + res.overflow + (res.overflow === 1 ? ' pieza fuera.' : ' piezas fuera.')
						: ' Quedaron ' + res.overflow + (res.overflow === 1 ? ' pieza fuera: pulsa «Aplicar en capas» para repartirla.' : ' piezas fuera: pulsa «Aplicar en capas» para repartirlas.');
				}
				UI.toast('ok', tool ? tool.name : 'Aplicado', msg);
			}

			refreshStatus();
			// tras colocar piezas conviene releerlas; tras dibujar (guías, marcos…)
			// se conserva la vista para no quedarse con el lienzo vacío.
			if (esPlace) {
				pull(true);
			}
		});
	}

	function openDialog(tool) {
		if (!tool || S.busy) {
			return;
		}
		var folder = CEP.extensionFolder();
		if (!folder) {
			UI.toast('err', 'Sin conexión', 'No se pudo localizar la carpeta de la extensión.');
			return;
		}

		var path = folder + '/jsx/' + tool.file;
		var nativePath = /^[A-Za-z]:/.test(path) ? path.replace(/\//g, '\\') : path;
		var script = '(function(){try{' +
			'var f=new File(' + JSON.stringify(nativePath) + ');' +
			'if(!f.exists){return "ERR|No se encontró ' + tool.file + '";}' +
			'f.encoding="UTF-8";' +
			'if(!f.open("r")){return "ERR|No se pudo leer ' + tool.file + '";}' +
			'var src=f.read();f.close();eval(src);return "OK";' +
			'}catch(e){return "ERR|"+(e&&e.message?e.message:e);}})()';

		S.busy = true;
		document.body.classList.add('busy');
		CEP.evalScript(script, function (raw) {
			S.busy = false;
			document.body.classList.remove('busy');
			var text = String(raw == null ? '' : raw).trim();
			if (text !== 'OK') {
				UI.toast('err', tool.name, text.replace(/^ERR\|/, '') || 'No se pudo abrir.');
			}
			refreshStatus();
		});
	}

	/* ---------------- importar .cwprj / .svg ---------------- */

	function importFile(file) {
		if (!CWPRJ || !CWPRJ.available()) {
			UI.toast('err', 'Importar', 'El panel no tiene Node habilitado. Revisa el manifiesto.');
			return;
		}
		var req = CWPRJ.nodeRequire();
		var fs = req('fs');
		var name = file.name || 'proyecto.cwprj';
		var ext = name.toLowerCase().split('.').pop();

		if (ext !== 'cwprj' && ext !== 'svg') {
			UI.toast('err', 'Importar', 'Formato no soportado: usa .cwprj o .svg.');
			return;
		}

		document.body.classList.add('busy');
		UI.toast('info', 'Importando…', name);

		var reader = new FileReader();
		reader.onerror = function () {
			document.body.classList.remove('busy');
			UI.toast('err', 'Importar', 'No se pudo leer el archivo.');
		};
		reader.onload = function () {
			try {
				var os = req('os');
				var pathm = req('path');
				var dir = pathm.join(os.tmpdir(), 'herramientas_corte_import', String(Date.now()));
				fs.mkdirSync(dir, { recursive: true });
				var input = pathm.join(dir, name);
				var Buf = (typeof Buffer !== 'undefined') ? Buffer : req('buffer').Buffer;
				fs.writeFileSync(input, Buf.from(new Uint8Array(reader.result)));

				if (ext === 'svg') {
					openSvg(input);
					return;
				}

				var scriptPath = CEP.extensionFolder() + '/python/cwprj_a_svg.py';
				CWPRJ.convert({ scriptPath: scriptPath, inputPath: input, outDir: dir }, function (res) {
					if (!res.ok) {
						document.body.classList.remove('busy');
						UI.toast('err', 'No se pudo convertir el .cwprj', res.error || '');
						return;
					}
					openSvg(res.svg);
				});
			} catch (e) {
				document.body.classList.remove('busy');
				UI.toast('err', 'Importar', e.message);
			}
		};
		reader.readAsArrayBuffer(file);
	}

	function openSvg(svgPath) {
		CEP.evalScript(Host.openSvgScript(svgPath), function (raw) {
			document.body.classList.remove('busy');
			var text = String(raw == null ? '' : raw).trim();
			if (text.indexOf('OK|') === 0) {
				UI.toast('ok', 'Importado', text.slice(3) || 'SVG abierto en Illustrator.');
				refreshStatus();
				setTimeout(function () { pull(true); }, 400);
			} else {
				UI.toast('err', 'No se pudo abrir en Illustrator', text.replace(/^ERR\|/, '') || 'Error desconocido.');
			}
		});
	}
	/* ---------------- exportador integrado ---------------- */

	function defaultFolder() {
		try {
			if (window.CWPRJ && CWPRJ.available()) {
				var req = CWPRJ.nodeRequire();
				var os = req('os');
				var pathm = req('path');
				return pathm.join(os.homedir(), 'Documents');
			}
		} catch (e) { }
		return '';
	}

	function normName(s) {
		return String(s).toUpperCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
	}

	function autoPickLayers(opts) {
		var imp = -1;
		var cort = -1;
		S.layers.forEach(function (l, i) {
			var n = normName(l.name);
			if (imp < 0 && (n.indexOf('IMPRES') >= 0 || n.indexOf('PRINT') >= 0 || n.indexOf('DISEN') >= 0 || n.indexOf('COLOR') >= 0 || n.indexOf('ARTE') >= 0)) { imp = i; }
			if (cort < 0 && (n.indexOf('CORT') >= 0 || n.indexOf('CUT') >= 0 || n.indexOf('TROQUEL') >= 0 || n.indexOf('PLOTTER') >= 0)) { cort = i; }
		});
		var impDet = imp >= 0;
		var cortDet = cort >= 0;
		if (!impDet) { imp = 0; }
		if (!cortDet) { cort = 0; }
		if (imp === cort && S.layers.length > 1) {
			var alt = -1;
			for (var k = 0; k < S.layers.length; k++) {
				if (k !== imp) { alt = k; break; }
			}
			if (alt >= 0) {
				if (cortDet && !impDet) { imp = alt; } else { cort = alt; }
			}
		}
		opts.printLayer = String(imp);
		opts.cutLayer = String(cort);
	}

	function loadInspect() {
		if (!S.docName || S.exporting) {
			return;
		}
		CEP.evalScript(Host.inspectScript(), function (raw) {
			var info = Host.parseInspect(raw);
			if (!info) {
				return;
			}
			var sig = info.layers.map(function (l) { return l.name; }).join('\u0001') + '|' + info.artboards + '|' + info.active;
			var sigNombres = info.layers.map(function (l) { return l.name; }).join('\u0001');
			var antes = S.layersSig;
			var antesNombres = S.layersNombres;
			S.layers = info.layers;
			S.docMeta = { artboards: info.artboards, active: info.active, docsFolder: info.docsFolder || '' };
			S.layersSig = sig;
			S.layersNombres = sigNombres;

			var opts = optsFor('exportador');
			var pi = parseInt(opts.printLayer, 10);
			var ci = parseInt(opts.cutLayer, 10);
			var invalidas = isNaN(pi) || isNaN(ci) || pi >= S.layers.length || ci >= S.layers.length || pi === ci;
			if (invalidas || antesNombres !== sigNombres) {
				autoPickLayers(opts);
			}

			if (antes !== sig && S.toolId === 'exportador') {
				renderOptions();
				recalc();
			}
		});
	}

	function registroLayer() {
		for (var i = 0; i < S.layers.length; i++) {
			var n = normName(S.layers[i].name);
			if (n.indexOf('REGISTRO') >= 0 || n.indexOf('MARCAS') >= 0) { return i; }
		}
		return -1;
	}

	function openFolder(path) {
		CEP.evalScript('(function(){try{Folder(' + JSON.stringify(path) + ').execute();return "OK";}catch(e){return "ERR|";}})()', function () { });
	}

	function runExport() {
		if (S.exporting) {
			return;
		}
		var opts = optsFor('exportador');
		if (!S.layers || !S.layers.length) {
			UI.toast('err', 'Exportar', 'No hay capas en el documento.');
			return;
		}
		var todas = opts.scope === 'all';
		var pi = parseInt(opts.printLayer, 10);
		var ci = parseInt(opts.cutLayer, 10);
		if (!todas && pi === ci) {
			UI.toast('err', 'Exportar', 'La capa de impresión y la de corte deben ser distintas.');
			return;
		}
		var folder = String(opts.folder || '').trim();
		if (!folder) {
			UI.toast('err', 'Exportar', 'Escribe la carpeta destino.');
			return;
		}
		try {
			if (window.CWPRJ && CWPRJ.available()) {
				CWPRJ.nodeRequire()('fs').mkdirSync(folder, { recursive: true });
			}
		} catch (e) { }
		var formato = (opts.formato === 'svg' || opts.formato === 'png' || opts.formato === 'todos') ? opts.formato : 'cwprj';
		var wantPng = formato === 'png' || formato === 'todos';
		var wantSvg = formato === 'svg' || formato === 'todos';
		var wantCwprj = formato === 'cwprj' || formato === 'todos';
		var cwprjImg = opts.cwprjImg === 'piezas' ? 'piezas' : 'una';
		if (wantCwprj && cwprjImg === 'piezas') {
			if (!S.pieces || !S.pieces.length) {
				// Sin piezas cargadas no se puede separar una imagen por pieza; no se
				// detiene la exportación: el CWPRJ lleva la imagen completa.
				cwprjImg = 'una';
				UI.toast('info', 'Exportar', 'La cama no tiene piezas cargadas: el CWPRJ llevará la imagen completa. Pulsa «Traer selección» si quieres una imagen por pieza.');
			} else if (opts.allBoards) {
				UI.toast('err', 'Exportar', '«Piezas separadas» usa las piezas de la mesa activa. Desactiva «Todas las mesas» o elige «Una: imagen completa».');
				return;
			}
		}

		var total = S.docMeta ? S.docMeta.artboards : 1;
		var active = S.docMeta ? S.docMeta.active : 0;
		var boards = [];
		if (opts.allBoards) {
			for (var i = 0; i < total; i++) { boards.push(i); }
		} else {
			boards.push(active);
		}

		var base = String(opts.baseName || '').trim() ||
			(S.docName || 'export').replace(/\.[^.]+$/, '').replace(/[\\/:*?"<>|]/g, '_');

		var cfg = {
			mode: todas ? 'all' : 'layers',
			marksCanvas: opts.marksCanvas !== false,
			printLayer: isNaN(pi) ? 0 : pi,
			cutLayer: isNaN(ci) ? 0 : ci,
			regLayer: registroLayer(),
			includeReg: !!opts.includeReg,
			// El CWPRJ necesita internamente el PNG y el SVG, pero al final solo se
			// conservan los formatos que el usuario marcó (ver limpiarSalidasNoPedidas).
			png: wantPng || wantCwprj,
			svg: wantSvg || wantCwprj,
			cwprj: wantCwprj,
			imagenMode: cwprjImg,
			dpi: parseInt(opts.dpi, 10) || 300,
			fondo: opts.fondo || 'transparent',
			baseName: base,
			folder: folder,
			overwrite: opts.overwrite !== false,
			multi: boards.length > 1
		};

		S.exporting = true;
		S.exportCancel = false;
		S.exportJob = { boards: boards, i: 0, cfg: cfg, ok: 0, err: null, svgs: [], pngs: [], pares: [], cwprjOk: 0, deseados: { png: wantPng, svg: wantSvg } };
		el.btnDemo.textContent = 'Cancelar';
		el.btnDemo.disabled = false;
		el.btnDemo.title = 'Cancelar la exportación';
		exportNext();
	}

	function exportNext() {
		var job = S.exportJob;
		if (!job) { return; }
		if (S.exportCancel) {
			finishExport('cancelado');
			return;
		}
		if (job.i >= job.boards.length) {
			if (job.cfg.cwprj && job.svgs.length) {
				convertCwprj(job, function (err, count) {
					if (err) { job.err = err; finishExport('error'); return; }
					job.cwprjOk = count || 0;
					finishExport(null);
				});
			} else {
				finishExport(null);
			}
			return;
		}

		var m = job.boards[job.i];
		el.btnApply.textContent = 'Exportando ' + (job.i + 1) + ' / ' + job.boards.length + '…';
		el.btnApply.disabled = true;
		el.hint.textContent = 'Exportando mesa ' + (m + 1) + ' de ' + job.boards.length + '…';
		el.hint.classList.remove('warn');

		CEP.evalScript(Exporter.oneBoardScript(job.cfg, m), function (raw) {
			var text = String(raw == null ? '' : raw).trim();
			if (text.indexOf('ERR|') === 0) {
				job.err = text.slice(4);
				finishExport('error');
				return;
			}
			if (text.indexOf('OK|') !== 0) {
				job.err = text || 'Respuesta inesperada de Illustrator.';
				finishExport('error');
				return;
			}
			var partes = text.split('|');
			try {
				if (window.CWPRJ && CWPRJ.available()) {
					var nd = CWPRJ.nodeRequire();
					var logPath = nd('path').join(nd('os').tmpdir(), 'herramientas_corte_export.log');
					nd('fs').appendFileSync(logPath, JSON.stringify({ t: Date.now(), board: m, resp: partes.slice(1) }) + '\n');
				}
			} catch (eLog) { }
			if (partes[3]) { job.pngs.push(partes[3]); }
			if (partes[4]) { job.svgs.push(partes[4]); }
			var geoPar = null;
			try {
				if (partes[6]) {
					// El script ES no trae JSON: el panel recibe "cap;art" con las 4 coordenadas en pt de cada rectángulo.
					var gg = String(partes[6]).split(';');
					if (gg.length === 2) {
						var aNums = function (arr) { return arr.map(function (x) { return parseFloat(x); }); };
						var cA = aNums(gg[0].split(',')), aA = aNums(gg[1].split(','));
						if (cA.length === 4 && aA.length === 4 && cA.every(isFinite) && aA.every(isFinite)) { geoPar = { cap: cA, art: aA }; }
					}
				}
			} catch (eGeoPar) { geoPar = null; }
			job.pares.push({ png: partes[3] || '', svg: partes[4] || '', geo: geoPar });

			try {
				if (window.CWPRJ && CWPRJ.available()) {
					var fsn = CWPRJ.nodeRequire()('fs');
					var rutas = [];
					if (partes[3]) { rutas.push(partes[3]); }
					if (partes[4]) { rutas.push(partes[4]); }
					var faltan = [];
					for (var rfi = 0; rfi < rutas.length; rfi++) {
						if (!fsn.existsSync(rutas[rfi])) { faltan.push(rutas[rfi]); }
					}
					if (faltan.length) {
						job.err = 'Illustrator respondió OK pero el archivo no existe: ' + faltan.join(', ');
						finishExport('error');
						return;
					}
				}
			} catch (e) { }

			job.ok++;
			job.i++;
			setTimeout(exportNext, 60);
		});
	}

	function convertCwprj(job, cb) {
		var idx = 0;
		var okc = 0;
		var script = CEP.extensionFolder() + '/python/svg_a_cwprj.py';
		function next() {
			var pares = job.pares || [];
			if (idx >= pares.length) { cb(null, okc); return; }
			el.hint.textContent = 'Generando CWPRJ ' + (idx + 1) + ' / ' + pares.length + '…';
			el.btnApply.textContent = 'CWPRJ ' + (idx + 1) + ' / ' + pares.length + '…';
			var par = pares[idx++];
			var sepJson = prepararSepararJson(par, job.cfg);
			if (job.cfg.imagenMode === 'piezas' && !sepJson) { cb('No se pudieron preparar las siluetas para las piezas separadas.'); return; }
			CWPRJ.svgToCwprj({ scriptPath: script, inputPath: par.svg, outDir: job.cfg.folder, overwrite: true, imagePath: par.png || '', registrosCanvas: !!job.cfg.marksCanvas, separarJson: sepJson }, function (res) {
				if (!res.ok) { cb(res.error || 'Error al convertir a CWPRJ.'); return; }
				okc++;
				next();
			});
		}
		next();
	}

	function prepararSepararJson(par, cfg) {
		if (!cfg || cfg.imagenMode !== 'piezas') { return ''; }
		if (!S.pieces || !S.pieces.length) { return ''; }
		var geo = par && par.geo;
		if (!geo || !geo.cap || !geo.art) { return ''; }
		var k = 25.4 / 72;
		var art = geo.art, cap = geo.cap;
		var redondear = function (v) { return Math.round(v * 1000) / 1000; };
		var captura = {
			x: redondear((cap[0] - art[0]) * k),
			y: redondear((art[1] - cap[1]) * k),
			w: redondear(Math.abs(cap[2] - cap[0]) * k),
			h: redondear(Math.abs(cap[1] - cap[3]) * k)
		};
		// Piezas actuales de la cama: con varias copias se genera una imagen por
		// pieza (aunque no haya silueta analizada, p. ej. círculos pegados).
		var piezasCama = [];
		for (var pci = 0; pci < S.pieces.length; pci++) {
			var pc = S.pieces[pci];
			if (pc.arte === false) { continue; }
			piezasCama.push({ x: redondear(pc.x), y: redondear(pc.y), w: redondear(pc.w), h: redondear(pc.h) });
		}
		if (!piezasCama.length) {
			// Respaldo: información de piezas de una versión anterior (sin marca arte).
			for (var pcr = 0; pcr < S.pieces.length; pcr++) {
				var prc = S.pieces[pcr];
				piezasCama.push({ x: redondear(prc.x), y: redondear(prc.y), w: redondear(prc.w), h: redondear(prc.h) });
			}
		}
		if (!piezasCama.length) { return ''; }
		var datos = { w: 0, h: 0, silhouettes: [], captura: captura, piezas: piezasCama };
		// Si hay un análisis vigente de Siluetas de imagen, se incluye para el
		// recorte con máscara cuando hay una sola pieza.
		var pr = S.siluetaPrev;
		if (pr && pr.silhouettes && pr.silhouettes.length && pr.pieza && (!pr.doc || !S.docName || pr.doc === S.docName)) {
			datos.w = pr.w;
			datos.h = pr.h;
			datos.silhouettes = pr.silhouettes;
			datos.pieza = { x: pr.pieza.x, y: pr.pieza.y, w: pr.pieza.w, h: pr.pieza.h };
		}
		try {
			var req = CWPRJ.nodeRequire();
			var pathm = req('path'), osm = req('os'), fsm = req('fs');
			var dir = pathm.join(osm.tmpdir(), 'herramientas_corte_export');
			fsm.mkdirSync(dir, { recursive: true });
			var destino = pathm.join(dir, 'separar_' + Date.now() + '_' + Math.floor(Math.random() * 100000) + '.json');
			fsm.writeFileSync(destino, JSON.stringify(datos), 'utf8');
			siluetaLog('separarJson ' + destino + ' sil=' + datos.silhouettes.length + ' piezas=' + piezasCama.length + ' cap=' + JSON.stringify(captura));
			return destino;
		} catch (e) {
			siluetaLog('separarJson ERROR ' + (e && e.message));
			return '';
		}
	}

	function limpiarSalidasNoPedidas(job) {
		if (!job || !job.deseados) { return; }
		if (job.deseados.png && job.deseados.svg) { return; }
		try {
			var fsn = CWPRJ.nodeRequire()('fs');
			(job.pares || []).forEach(function (par) {
				var borrar = [];
				if (!job.deseados.png && par.png) { borrar.push(par.png); }
				if (!job.deseados.svg && par.svg) { borrar.push(par.svg); }
				borrar.forEach(function (r) {
					try { if (r && fsn.existsSync(r)) { fsn.unlinkSync(r); } } catch (e) { }
				});
			});
		} catch (e2) { }
	}

	function finishExport(mode) {
		var job = S.exportJob;
		if (mode !== 'error') { limpiarSalidasNoPedidas(job); }
		S.exporting = false;
		S.exportJob = null;
		S.exportCancel = false;
		el.btnDemo.textContent = 'Ejemplo';
		el.btnDemo.disabled = false;
		el.btnDemo.title = 'Cargar piezas de ejemplo';
		el.btnApply.textContent = 'Exportar todo';
		el.btnApply.disabled = false;

		if (mode === 'error') {
			UI.toast('err', 'Exportación interrumpida', job && job.err ? job.err : 'Error desconocido.');
		} else if (mode === 'cancelado') {
			UI.toast('info', 'Exportación cancelada', 'Se exportaron ' + (job ? job.ok : 0) + ' mesa(s).');
		} else {
			UI.toast('ok', 'Exportación completada', (job ? job.ok : 0) + ' mesa(s) exportada(s).' + (job && job.cfg.cwprj ? ' · CWPRJ: ' + (job.cwprjOk || 0) : ''));
			if (optsFor('exportador').openFolder) {
				openFolder(optsFor('exportador').folder);
			}
		}
		recalc();
		if (mode === 'error') {
			el.hint.textContent = 'Error al exportar: ' + ((job && job.err) || 'Error desconocido.');
			el.hint.classList.add('warn');
		}
	}
	/* ---------------- siluetas de imagen ---------------- */

	function pickImageFile(cb) {
		var inp = document.createElement('input');
		inp.type = 'file';
		inp.accept = 'image/*';
		inp.style.display = 'none';
		document.body.appendChild(inp);
		inp.addEventListener('change', function () {
			var f = inp.files && inp.files[0];
			if (!f) { try { document.body.removeChild(inp); } catch (e) {} return; }
			var rd = new FileReader();
			rd.onload = function () {
				try {
					var req = CWPRJ.nodeRequire();
					var pathm = req('path'), osm = req('os'), fsm = req('fs');
					var dir = pathm.join(osm.tmpdir(), 'herramientas_corte_siluetas');
					fsm.mkdirSync(dir, { recursive: true });
					var dest = pathm.join(dir, f.name);
					var Buf = (typeof Buffer !== 'undefined') ? Buffer : req('buffer').Buffer;
					fsm.writeFileSync(dest, Buf.from(new Uint8Array(rd.result)));
					cb(dest);
				} catch (e) { UI.toast('err', 'Imagen', e.message); }
				try { document.body.removeChild(inp); } catch (e2) {}
			};
			rd.readAsArrayBuffer(f);
		});
		inp.click();
	}

	function execPython(scriptPath, args, cb) {
		var req = CWPRJ.nodeRequire();
		var cp = req('child_process');
		var cands = [['python', []], ['py', ['-3']], ['C:\\Program Files\\PyManager\\python.exe', []]];
		function attempt(i) {
			if (i >= cands.length) { cb('No se encontró Python.'); return; }
			var c = cands[i];
			cp.execFile(c[0], c[1].concat([scriptPath]).concat(args), { windowsHide: true, timeout: 120000, maxBuffer: 32 * 1024 * 1024 }, function (err, stdout, stderr) {
				if (err && (err.code === 'ENOENT' || err.code === 2 || err.code === 9009)) { attempt(i + 1); return; }
				if (err) { cb(String((stderr || err.message || err)).slice(-400)); return; }
				cb(null, String(stdout));
			});
		}
		attempt(0);
	}

	function autoSiluetaCacheArchivo() {
		try {
			var req = CWPRJ.nodeRequire();
			return req('path').join(req('os').tmpdir(), 'herramientas_corte_silueta_auto_cache.json');
		} catch (e) {
			return '';
		}
	}

	function cargarCacheSiluetaAuto() {
		if (S.siluetaAutoCacheLoaded) { return; }
		S.siluetaAutoCacheLoaded = true;
		try {
			var archivo = autoSiluetaCacheArchivo();
			if (!archivo) { return; }
			var req = CWPRJ.nodeRequire();
			var fsm = req('fs');
			if (!fsm.existsSync(archivo)) { return; }
			var datos = JSON.parse(fsm.readFileSync(archivo, 'utf8'));
			if (datos && typeof datos === 'object') {
				for (var k in datos) {
					if (Object.prototype.hasOwnProperty.call(datos, k)) {
						S.siluetaAutoCache[k] = datos[k];
					}
				}
			}
		} catch (e) { }
	}

	function guardarCacheSiluetaAuto() {
		try {
			var archivo = autoSiluetaCacheArchivo();
			if (!archivo) { return; }
			var req = CWPRJ.nodeRequire();
			var out = {};
			for (var k in S.siluetaAutoCache) {
				if (Object.prototype.hasOwnProperty.call(S.siluetaAutoCache, k)) {
					var v = S.siluetaAutoCache[k];
					if (v && !v.error) { out[k] = v; }
				}
			}
			req('fs').writeFileSync(archivo, JSON.stringify(out), 'utf8');
		} catch (e) { }
	}

	/** Detecta automáticamente la silueta de PNG/JPG colocados que no tienen contorno vectorial. */
	function autoSiluetasPNG() {
		if (S.toolId !== 'acomodar' || S.demo || !S.pieces.length) {
			return;
		}
		if (optsFor('acomodar').autoPngSil === false) {
			return;
		}
		if (!(window.CEP && window.CWPRJ && CWPRJ.available())) {
			return;
		}
		cargarCacheSiluetaAuto();
		var candidatos = S.pieces.filter(function (p) {
			return !p.shape && p.file && !p._siluetaAutoTried && !p._siluetaAutoPending;
		});
		if (!candidatos.length) {
			return;
		}
		var cache = S.siluetaAutoCache;
		var files = [];
		candidatos.forEach(function (p) {
			if (Object.prototype.hasOwnProperty.call(cache, p.file)) {
				if (cache[p.file] && !cache[p.file].error && window.AutoSilueta) {
					var sh = window.AutoSilueta.normShape(p, cache[p.file]);
					if (sh) { p.shape = sh; p.shapeAuto = true; }
				}
				p._siluetaAutoTried = true;
			} else if (files.indexOf(p.file) === -1) {
				files.push(p.file);
			}
		});
		if (!files.length) {
			recalc();
			return;
		}
		var firma = files.slice().sort().join('|');
		if (S.autoSiluetaPending === firma) {
			return;
		}
		S.autoSiluetaPending = firma;
		files.forEach(function (f) {
			S.pieces.forEach(function (p) {
				if (p.file === f && !p.shape && !p._siluetaAutoTried) {
					p._siluetaAutoPending = true;
				}
			});
		});
		var req = CWPRJ.nodeRequire();
		var tmp = req('path').join(req('os').tmpdir(), 'herramientas_corte_siluetas_lote_' + Date.now() + '.json');
		try {
			req('fs').writeFileSync(tmp, JSON.stringify(files), 'utf8');
		} catch (eW) {
			S.autoSiluetaPending = '';
			files.forEach(function (f) {
				S.pieces.forEach(function (p) {
					if (p.file === f) { p._siluetaAutoPending = false; }
				});
			});
			return;
		}
		var script = CEP.extensionFolder() + '/python/siluetas_lote.py';
		siluetaLog('auto png lote n=' + files.length);
		execPython(script, [tmp, '700'], function (err, out) {
			var res = null;
			if (!err) {
				try { res = JSON.parse(out); } catch (eP) { res = null; }
			}
			if (res && !res.error) {
				files.forEach(function (f) {
					if (res[f]) { cache[f] = res[f]; }
				});
			}
			guardarCacheSiluetaAuto();
			S.autoSiluetaPending = '';
			S.pieces.forEach(function (p) {
				if (files.indexOf(p.file) >= 0 && !p.shape) {
					if (Object.prototype.hasOwnProperty.call(cache, p.file) &&
						cache[p.file] && !cache[p.file].error && window.AutoSilueta) {
						var sh = window.AutoSilueta.normShape(p, cache[p.file]);
						if (sh) { p.shape = sh; p.shapeAuto = true; }
					}
					p._siluetaAutoPending = false;
					p._siluetaAutoTried = true;
				} else if (p._siluetaAutoPending && files.indexOf(p.file) >= 0) {
					p._siluetaAutoPending = false;
				}
			});
			recalc();
		});
	}

	function siluetaClave(o) {
		var p = S.pieces[0] || { w: 0, h: 0 };
		return [o.archivo, o.margen, o.areaMin, o.eps, o.tolFondo, o.suavizar, o.sinCentros ? 1 : 0, o.ink, p.w, p.h].join('|');
	}

	function siluetaArgs(archivo, pxPorMm, o, margen) {
		var args = [archivo, '--px-por-mm', String(pxPorMm), '--area-min', String(num(o.areaMin, 10)), '--margen-mm', String(margen), '--eps', String(num(o.eps, 1.2)), '--suavizar', String(Math.max(0, Math.round(num(o.suavizar, 0)))), '--tol-fondo', String(num(o.tolFondo, 16))];
		if (o.sinCentros) { args.push('--sin-centros'); }
		return args;
	}

	function colorTinta(txt) {
		var h = String(txt == null ? '' : txt).replace('#', '').trim();
		if (h.length === 3) { h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2]; }
		if (!/^[0-9a-fA-F]{6}$/.test(h)) { return '#FFFFFF'; }
		return '#' + h.toUpperCase();
	}

	/* ---------------- miniatura real de la selección para la vista previa ---------------- */

	function clavePreviewSeleccion() {
		var s = [S.docName || ''];
		for (var i = 0; i < S.pieces.length; i++) {
			var p = S.pieces[i];
			s.push([p.index, p.x, p.y, p.w, p.h].join(','));
		}
		return s.join('|');
	}

	function olvidarPreviewSeleccion() {
		S.previewSnap = null;
		S.previewKey = '';
		S.previewPending = '';
		S.previewToken++;
	}

	function pedirPreviewSeleccion() {
		if (!previewActiva()) { return; }
		if (!S.pieces.length || S.demo) { return; }
		if (!window.CEP || !Host.previewScript) { return; }
		if (!(window.CWPRJ && CWPRJ.available())) { return; }
		var key = clavePreviewSeleccion();
		if (key === S.previewKey || key === S.previewPending) { return; }
		var req, ruta;
		try {
			req = CWPRJ.nodeRequire();
			ruta = req('path').join(req('os').tmpdir(), 'herramientas_corte_preview.png');
		} catch (e) { return; }
		S.previewPending = key;
		var tok = ++S.previewToken;
		CEP.evalScript(Host.previewScript(ruta), function (raw) {
			if (tok !== S.previewToken) { return; }
			var txt = String(raw == null ? '' : raw).trim();
			var nums = txt.indexOf('OK|') === 0 ? txt.slice(3).split(',') : [];
			if (nums.length !== 4) { S.previewPending = ''; return; }
			var rx = parseFloat(nums[0]), ry = parseFloat(nums[1]), rw = parseFloat(nums[2]), rh = parseFloat(nums[3]);
			if (!(rw > 0 && rh > 0)) { S.previewPending = ''; return; }
			var buf;
			try { buf = req('fs').readFileSync(ruta); } catch (eR) { S.previewPending = ''; return; }
			var img = new Image();
			img.onload = function () {
				if (tok !== S.previewToken) { return; }
				S.previewSnap = { img: img, x: rx, y: ry, w: rw, h: rh, porPieza: true };
				S.previewKey = key;
				S.previewPending = '';
				recalc();
			};
			img.onerror = function () { if (tok === S.previewToken) { S.previewPending = ''; } };
			img.src = 'data:image/png;base64,' + buf.toString('base64');
		});
	}

	function siluetaPreviewOverlay(scene) {
		if (!S.siluetaPrev || !S.pieces.length) { return; }
		var piece = S.pieces[0];
		var pr = S.siluetaPrev;
		if (pr.w <= 0 || pr.h <= 0) { return; }
		(pr.polys || []).forEach(function (poly) {
			var pts = poly.map(function (q) {
				return [piece.x + (q[0] / pr.w) * piece.w, piece.y + (q[1] / pr.h) * piece.h];
			});
			scene.overlays.push({ type: 'poly', pts: pts, color: 'rgba(200,40,160,.95)', width: 1.3 });
		});
		if (num(optsFor('silueta').ink, 0) > 0 && pr.ink && pr.ink.polys && pr.ink.w > 0) {
			pr.ink.polys.forEach(function (poly) {
				var pts = poly.map(function (q) {
					return [piece.x + (q[0] / pr.ink.w) * piece.w, piece.y + (q[1] / pr.ink.h) * piece.h];
				});
				scene.overlays.push({ type: 'poly', pts: pts, color: 'rgba(0,150,220,.8)', width: 1.1, dash: [4, 3] });
			});
		}
	}

	function siluetaLog(msg) {
		try {
			if (window.CWPRJ && CWPRJ.available()) {
				var rq = CWPRJ.nodeRequire();
				var fpl = rq('path').join(rq('os').tmpdir(), 'herramientas_corte_siluetas.log');
				rq('fs').appendFileSync(fpl, new Date().toISOString() + ' ' + msg + '\n');
			}
		} catch (e) { }
	}

	function ensureSiluetaImagen(archivo) {
		if (!archivo || !(window.CWPRJ && CWPRJ.available())) { return; }
		if (S.siluetaImg && S.siluetaImg.path === archivo) { return; }
		if (S.siluetaImgLoading === archivo) { return; }
		S.siluetaImgLoading = archivo;
		try {
			var req = CWPRJ.nodeRequire();
			var buf = req('fs').readFileSync(archivo);
			var ex = archivo.toLowerCase().split('.').pop();
			var mime = (ex === 'jpg' || ex === 'jpeg') ? 'image/jpeg' : (ex === 'webp' ? 'image/webp' : 'image/png');
			var img = new Image();
			img.onload = function () { S.siluetaImg = { path: archivo, img: img }; S.siluetaImgLoading = ''; recalc(); };
			img.onerror = function () { S.siluetaImgLoading = ''; };
			img.src = 'data:' + mime + ';base64,' + buf.toString('base64');
		} catch (e) { S.siluetaImgLoading = ''; }
	}

	function maybeSiluetaPreview(opts) {
		var archivo = String(opts.archivo || '').trim();
		if (!archivo || !S.pieces.length) { return; }
		ensureSiluetaImagen(archivo);
		var key = siluetaClave(opts);
		if (S.siluetaKey === key || S.siluetaPending === key || S.siluetaBusy) { return; }
		S.siluetaBusy = true;
		S.siluetaPending = key;
		try { el.hint.textContent = 'Analizando imagen…'; el.hint.classList.remove('warn'); } catch (eH) {}
		var script = CEP.extensionFolder() + '/python/siluetas.py';
		var piece = S.pieces[0];
		siluetaLog('start ' + script + ' | ' + archivo + ' | pw=' + piece.w + ' ph=' + piece.h);
		execPython(script, [archivo], function (e1, o1) {
			if (e1) { S.siluetaBusy = false; S.siluetaPending = ''; siluetaLog('e1=' + e1); UI.toast('err', 'Siluetas', e1); return; }
			var j1;
			try { j1 = JSON.parse(o1); } catch (e) { S.siluetaBusy = false; S.siluetaPending = ''; siluetaLog('parse1 ' + e.message); return; }
			if (j1.error) { S.siluetaBusy = false; S.siluetaPending = ''; siluetaLog('j1err=' + j1.error); UI.toast('err', 'Siluetas', j1.error); return; }
			siluetaLog('j1 w=' + j1.w + ' h=' + j1.h + ' n=' + j1.n);
			var pxPorMm = j1.w / Math.max(0.1, piece.w);
			execPython(script, siluetaArgs(archivo, pxPorMm, opts, num(opts.margen, 0.5)), function (e2, o2) {
				S.siluetaBusy = false;
				S.siluetaPending = '';
				if (e2) { siluetaLog('e2=' + e2); UI.toast('err', 'Siluetas', e2); return; }
				var j;
				try { j = JSON.parse(o2); } catch (e3) { siluetaLog('parse2 ' + e3.message); return; }
				if (j.error || !j.polys) { siluetaLog('j2err=' + (j.error || 'sin polys')); return; }
				S.siluetaPrev = {
					key: key, polys: j.polys, silhouettes: j.silhouettes || [], w: j.w, h: j.h, n: j.n,
					pieza: { x: piece.x, y: piece.y, w: piece.w, h: piece.h }, archivo: archivo, doc: S.docName || '', ink: null
				};
				S.siluetaKey = key;
				siluetaLog('prev n=' + j.n + ' polys=' + j.polys.length + ' sil=' + (j.silhouettes || []).length + ' pts=' + j.polys.reduce(function (s2, q) { return s2 + q.length; }, 0));
				recalc();
				var inkPrev = Math.max(0, num(opts.ink, 0));
				if (inkPrev > 0) { siluetaInkPrev(archivo, pxPorMm, opts, key, inkPrev); }
			});
		});
	}

	function siluetaInkPrev(archivo, pxPorMm, opts, key, inkMm) {
		var script = CEP.extensionFolder() + '/python/siluetas.py';
		execPython(script, siluetaArgs(archivo, pxPorMm, opts, num(opts.margen, 0.5) + inkMm), function (eI, oI) {
			if (eI) { siluetaLog('inkPrev err=' + eI); return; }
			var jI;
			try { jI = JSON.parse(oI); } catch (eP) { return; }
			if (!jI || jI.error) { siluetaLog('inkPrev jerr=' + (jI && jI.error)); return; }
			if (!S.siluetaPrev || S.siluetaPrev.key !== key) { return; }
			S.siluetaPrev.ink = { polys: jI.polys || [], silhouettes: jI.silhouettes || [], w: jI.w, h: jI.h, n: jI.n };
			siluetaLog('inkPrev n=' + jI.n + ' polys=' + (jI.polys || []).length);
			if (S.toolId === 'silueta') { recalc(); }
		});
	}

	function leerImagenSeleccion() {
		if (!window.CEP || !Host.imagenSelScript) { return; }
		CEP.evalScript(Host.imagenSelScript(), function (raw) {
			var tx = String(raw == null ? '' : raw).trim();
			S.imagenSel = tx.indexOf('FILE|') === 0 ? tx.slice(5) : '';
			if (S.imagenSel && S.toolId === 'silueta') {
				var oo = optsFor('silueta');
				if (!oo.archivo) { oo.archivo = S.imagenSel; renderOptions(); recalc(); }
			}
		});
	}

	function limpiarCama() {
		// Solo vacía la vista previa del panel (como si no hubiera selección).
		// No toca el documento, las capas ni la selección de Illustrator.
		S.pieces = [];
		S.layout = null;
		S.demo = false;
		S.siluetaPrev = null;
		S.siluetaKey = '';
		S.siluetaPending = '';
		S.zoom = 1; S.panX = 0; S.panY = 0;
		if (S.timer) { clearTimeout(S.timer); S.timer = null; }
		olvidarPreviewSeleccion();
		recalc();
		UI.toast('ok', 'Cama limpia', 'Vista previa vacía. No se modificó nada en Illustrator; pulsa «Traer selección» para volver a mostrarla.');
	}

	function runSilueta() {
		if (!(window.CWPRJ && CWPRJ.available())) { UI.toast('err', 'Siluetas', 'El panel no tiene Node habilitado.'); return; }
		var o = optsFor('silueta');
		var archivo = String(o.archivo || '').trim();
		if (!archivo) { UI.toast('err', 'Siluetas', 'Elige la imagen con el botón «Elegir…».'); return; }
		if (!S.pieces.length) { UI.toast('err', 'Siluetas', 'Selecciona la imagen en Illustrator y pulsa «Traer selección».'); return; }
		var script = CEP.extensionFolder() + '/python/siluetas.py';
		var piece = S.pieces[0];
		var inkMm = Math.max(0, num(o.ink, 0));
		siluetaLog('RUN archivo=' + archivo + ' pw=' + piece.w + ' ph=' + piece.h + ' ink=' + inkMm);
		el.btnApply.disabled = true;
		el.btnApply.textContent = 'Detectando siluetas…';
		function done() {
			el.btnApply.disabled = false;
			el.btnApply.textContent = 'Aplicar a la cama';
			updateMeta();
		}
		execPython(script, [archivo], function (err1, out1) {
			if (err1) { done(); UI.toast('err', 'Siluetas', err1); return; }
			var j1;
			try { j1 = JSON.parse(out1); } catch (e) { done(); UI.toast('err', 'Siluetas', 'Respuesta inesperada de Python.'); return; }
			if (j1.error) { done(); UI.toast('err', 'Siluetas', j1.error); return; }
			var pxPorMm = j1.w / Math.max(0.1, piece.w);
			execPython(script, siluetaArgs(archivo, pxPorMm, o, num(o.margen, 0.5)), function (err2, out2) {
				if (err2) { done(); UI.toast('err', 'Siluetas', err2); return; }
				var j;
				try { j = JSON.parse(out2); } catch (e2) { done(); UI.toast('err', 'Siluetas', 'Respuesta inesperada de Python.'); return; }
				if (j.error) { done(); UI.toast('err', 'Siluetas', j.error); return; }
				if (!j.polys || !j.polys.length) { done(); UI.toast('info', 'Siluetas', 'No se detectaron siluetas.'); return; }
				siluetaLog('RUN polys=' + j.polys.length + ' sil=' + ((j.silhouettes || []).length));
				function aplicar(jTinta) {
					var datos = {
						polys: j.polys, iw: j.w, ih: j.h, stroke: num(o.stroke, 0.2),
						suave: Math.round(num(o.suavizar, 0)) > 0,
						separar: !!o.separar, reemplazar: true,
						sil: j.silhouettes || [],
						fillColor: (inkMm > 0 ? colorTinta(o.inkColor) : ''),
						fillSil: (inkMm > 0 && jTinta ? (jTinta.silhouettes || []) : [])
					};
					if (inkMm > 0 && datos.fillSil.length === 0) {
						done();
						UI.toast('err', 'Siluetas', 'El escurrimiento no produjo ninguna silueta.');
						return;
					}
					var prevNueva = {
						key: siluetaClave(o), polys: j.polys, silhouettes: j.silhouettes || [], w: j.w, h: j.h, n: j.n,
						pieza: { x: piece.x, y: piece.y, w: piece.w, h: piece.h }, archivo: archivo, doc: S.docName || '',
						ink: (jTinta ? { polys: jTinta.polys || [], silhouettes: jTinta.silhouettes || [], w: jTinta.w, h: jTinta.h, n: jTinta.n } : null)
					};
					CEP.evalScript(Host.siluetaScript(datos), function (raw) {
						done();
						siluetaLog('RUN ES=' + String(raw).slice(0, 200));
						var s = String(raw == null ? '' : raw).trim();
						if (s.indexOf('OK|') === 0) {
							S.siluetaPrev = prevNueva;
							S.siluetaKey = prevNueva.key;
							UI.toast('ok', 'Siluetas creadas', s.slice(3) + ' contorno(s) en la capa CORTE.' + (inkMm > 0 ? ' Escurrimiento +' + inkMm + ' mm detrás del arte.' : ''));
							setTimeout(function () { pull(true); }, 300);
						} else {
							UI.toast('err', 'Siluetas', s.replace(/^ERR\|/, '') || 'Error.');
						}
					});
				}
				if (inkMm > 0) {
					el.btnApply.textContent = 'Calculando escurrimiento…';
					execPython(script, siluetaArgs(archivo, pxPorMm, o, num(o.margen, 0.5) + inkMm), function (errI, outI) {
						if (errI) { done(); UI.toast('err', 'Siluetas', errI); return; }
						var jI;
						try { jI = JSON.parse(outI); } catch (eI) { done(); UI.toast('err', 'Siluetas', 'Respuesta inesperada de Python.'); return; }
						if (jI.error) { done(); UI.toast('err', 'Siluetas', jI.error); return; }
						siluetaLog('RUN ink polys=' + ((jI.polys || []).length) + ' sil=' + ((jI.silhouettes || []).length));
						aplicar(jI);
					});
				} else {
					aplicar(null);
				}
			});
		});
	}

	/* ---------------- inicio ---------------- */

	function init() {
		el.chipDoc = document.getElementById('chipDoc');
		el.chipSelection = document.getElementById('chipSelection');
		el.hostInfo = document.getElementById('hostInfo');
		el.refresh = document.getElementById('refresh');
		el.q = document.getElementById('q');
		el.toolList = document.getElementById('toolList');
		el.machine = document.getElementById('machine');
		el.bedW = document.getElementById('bedW');
		el.bedH = document.getElementById('bedH');
		el.autoResize = document.getElementById('autoResize');
		el.dims = document.getElementById('dims');
		el.swap = document.getElementById('swap');
		el.btnPull = document.getElementById('btnPull');
		el.btnLimpiar = document.getElementById('btnLimpiar');
		el.btnImport = document.getElementById('btnImport');
		el.fileInput = document.getElementById('fileInput');
		el.btnDemo = document.getElementById('btnDemo');
		el.btnApply = document.getElementById('btnApply');
		el.btnMultiSheet = document.getElementById('btnMultiSheet');
		el.langToggle = document.getElementById('langToggle');
		el.previewToggle = document.getElementById('previewToggle');
		el.canvas = document.getElementById('canvas');
		el.canvasWrap = document.getElementById('canvasWrap');
		el.zoomIn = document.getElementById('zoomIn');
		el.zoomOut = document.getElementById('zoomOut');
		el.zoomPct = document.getElementById('zoomPct');
		el.emptyHint = document.getElementById('emptyHint');
		el.meta = document.getElementById('meta');
		el.options = document.getElementById('options');
		el.hint = document.getElementById('hint');

		var host = CEP.hostEnvironment();
		var appName = host.appName && /ILST|Illustrator/i.test(host.appName) ? 'Illustrator' : (host.appName || 'Illustrator');
		el.hostInfo.textContent = host.appVersion
			? appName + ' ' + host.appVersion + ' · ' + TOOLS.length + ' ' + TR('herramientas')
			: TOOLS.length + ' ' + TR('herramientas');
		aplicarIdioma();

		buildMachineSelect();
		syncBed();
		try {
			var cfgSave = JSON.parse(localStorage.getItem(EXPORT_CFG_KEY) || 'null');
			if (cfgSave && typeof cfgSave === 'object') {
				var cfgBase = defaultsFor('exportador');
				for (var ck in cfgBase) {
					if (Object.prototype.hasOwnProperty.call(cfgBase, ck) && cfgSave[ck] !== undefined && cfgSave[ck] !== null) { cfgBase[ck] = cfgSave[ck]; }
				}
				S.opts.exportador = cfgBase;
			}
		} catch (eCfgLoad) { }
		optsFor(S.toolId);
		renderTools();
		renderOptions();
		recalc();
		refreshStatus();

		el.q.addEventListener('input', function () {
			S.query = el.q.value;
			renderTools();
		});
		el.q.addEventListener('keydown', function (e) {
			if (e.key === 'Escape') {
				el.q.value = '';
				S.query = '';
				renderTools();
				el.q.blur();
			}
		});

		function applyMachineChoice() {
			S.machineId = el.machine.value;
			S.flip = false;
			syncBed();
			recalc();
			scheduleResizeBoard();
		}

		el.machine.addEventListener('input', applyMachineChoice);
		el.machine.addEventListener('change', applyMachineChoice);
		el.machine.addEventListener('keyup', applyMachineChoice);
		el.machine.addEventListener('blur', applyMachineChoice);

		el.bedW.addEventListener('input', function () {
			S.customBed.w = Math.max(10, num(el.bedW.value, S.customBed.w));
			syncBed();
			scheduleRecalc();
			scheduleResizeBoard();
		});
		el.bedH.addEventListener('input', function () {
			S.customBed.h = Math.max(10, num(el.bedH.value, S.customBed.h));
			syncBed();
			scheduleRecalc();
			scheduleResizeBoard();
		});

		el.swap.addEventListener('click', function () {
			if (S.machineId === 'custom') {
				var w = S.customBed.w;
				S.customBed.w = S.customBed.h;
				S.customBed.h = w;
			} else {
				S.flip = !S.flip;
			}
			syncBed();
			recalc();
			scheduleResizeBoard();
		});

		el.btnPull.addEventListener('click', pull);
		el.btnLimpiar.addEventListener('click', limpiarCama);
		el.btnDemo.addEventListener('click', function () {
			if (S.exporting) {
				S.exportCancel = true;
				el.btnDemo.textContent = 'Cancelando…';
				el.btnDemo.disabled = true;
				return;
			}
			demo();
		});
		el.btnApply.addEventListener('click', apply);
		el.btnMultiSheet.addEventListener('click', function () { apply(true); });

		el.btnImport.addEventListener('click', function () {
			el.fileInput.value = '';
			el.fileInput.click();
		});

		// Zoom de la vista previa: rueda del ratón, botones; arrastrar para mover.
		el.canvas.addEventListener('wheel', function (e) {
			e.preventDefault();
			var r = el.canvas.getBoundingClientRect();
			var factor = Math.exp(-e.deltaY * 0.0012);
			cambiarZoom(S.zoom * factor, e.clientX - r.left, e.clientY - r.top);
		}, { passive: false });
		el.zoomIn.addEventListener('click', function () { cambiarZoom(S.zoom * 1.25); });
		el.zoomOut.addEventListener('click', function () { cambiarZoom(S.zoom / 1.25); });
		el.zoomPct.addEventListener('click', restablecerZoom);
		el.canvas.addEventListener('dblclick', restablecerZoom);

		var zoomArrastre = null;
		el.canvas.addEventListener('mousedown', function (e) {
			if (e.button !== 0 || S.zoom <= 1.001) { return; }
			zoomArrastre = { x: e.clientX, y: e.clientY, panX: S.panX, panY: S.panY };
			el.canvasWrap.classList.add('panning');
			e.preventDefault();
		});
		window.addEventListener('mousemove', function (e) {
			if (!zoomArrastre) { return; }
			S.panX = zoomArrastre.panX + (e.clientX - zoomArrastre.x);
			S.panY = zoomArrastre.panY + (e.clientY - zoomArrastre.y);
			recalc();
		});
		window.addEventListener('mouseup', function () {
			if (zoomArrastre) {
				zoomArrastre = null;
				el.canvasWrap.classList.remove('panning');
			}
		});

		el.fileInput.addEventListener('change', function () {
			var f = el.fileInput.files && el.fileInput.files[0];
			if (f) {
				importFile(f);
			}
		});
		el.refresh.addEventListener('click', refreshStatus);
		el.previewToggle.addEventListener('click', function () {
			if (S.toolId === 'silueta') { return; }
			S.previewEnabled = !S.previewEnabled;
			if (!S.previewEnabled) { olvidarPreviewSeleccion(); }
			actualizarPreviewToggle();
			recalc();
			if (S.previewEnabled) { pedirPreviewSeleccion(); }
		});
		el.langToggle.addEventListener('click', function () {
			if (!window.I18N) { return; }
			window.I18N.toggle();
			aplicarIdioma();
			buildMachineSelect();
			syncBed();
			renderTools();
			renderOptions();
			recalc();
			refreshStatus();
		});
		el.options.addEventListener('input', function () {
			if (S.toolId === 'exportador' && !S.exporting) {
				try { localStorage.setItem(EXPORT_CFG_KEY, JSON.stringify(optsFor('exportador'))); } catch (eCfgIn) { }
			}
			if (S.toolId === 'acomodar') { autoSiluetasPNG(); }
		});

		document.addEventListener('keydown', function (e) {
			if ((e.ctrlKey || e.metaKey) && (e.key === 'f' || e.key === 'F')) {
				e.preventDefault();
				el.q.focus();
				el.q.select();
			}
		});

		window.addEventListener('resize', scheduleRecalc);
		window.addEventListener('focus', function () {
			refreshStatus();
			scheduleRecalc();
		});

		// Al entrar con el ratón en el panel, sincronizamos sin esperar al sondeo.
		var lastEnter = 0;
		document.body.addEventListener('mouseenter', function () {
			if (Date.now() - lastEnter > 1500) {
				lastEnter = Date.now();
				refreshStatus();
			}
		});
		document.addEventListener('visibilitychange', function () {
			if (!document.hidden) {
				scheduleRecalc();
			}
		});

		if (window.ResizeObserver) {
			var ro = new ResizeObserver(function () {
				scheduleRecalc();
			});
			ro.observe(el.canvasWrap);
		}

		setInterval(refreshStatus, 2000);

		CEP.on('documentAfterActivate', refreshStatus);
		CEP.on('com.adobe.csxs.events.AppOffline', function () {
			applyDocState(false, '', 0);
		});
	}

	if (document.readyState === 'loading') {
		document.addEventListener('DOMContentLoaded', init);
	} else {
		init();
	}
})();
