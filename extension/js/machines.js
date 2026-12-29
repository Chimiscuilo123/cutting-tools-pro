/*
 * Catálogo de camas y hojas de material (mm).
 * - Máquinas: área útil del tapete (mismos valores que "Cama de trabajo.jsx").
 * - Hojas: formatos de papel/pliego estándar.
 */
(function (global) {
	'use strict';

	var MACHINES = [
		{ id: 'brother12', name: 'Brother ScanNCut 12×12', w: 296.67, h: 296.67, grid: 25.4 },
		{ id: 'brother1224', name: 'Brother ScanNCut 12×24', w: 296.67, h: 603.60, grid: 25.4 },
		{ id: 'cricut12', name: 'Cricut Maker / Explore 12×12', w: 292.10, h: 292.10, grid: 25.4 },
		{ id: 'cricut1224', name: 'Cricut Maker / Explore 12×24', w: 292.10, h: 596.90, grid: 25.4 },
		{ id: 'joyxtra', name: 'Cricut Joy Xtra', w: 208.20, h: 292.10, grid: 25.4 },
		{ id: 'joy', name: 'Cricut Joy', w: 107.90, h: 304.80, grid: 25.4 },
		{ id: 'cameo12', name: 'Silhouette Cameo 12×12', w: 300.00, h: 300.00, grid: 25.4 },
		{ id: 'cameo1224', name: 'Silhouette Cameo 12×24', w: 300.00, h: 600.00, grid: 25.4 },
		{ id: 'cameopro', name: 'Silhouette Cameo Pro 24×24', w: 600.00, h: 600.00, grid: 25.4 },
		{ id: 'portrait', name: 'Silhouette Portrait 3/4', w: 203.20, h: 304.80, grid: 25.4 },
		{ id: 'juliet', name: 'Siser Juliet 12×12', w: 300.00, h: 300.00, grid: 10.0 },
		{ id: 'romeo', name: 'Siser Romeo 24×24', w: 600.00, h: 600.00, grid: 10.0 },
		{ id: 'roland', name: 'Roland GS-24 (área máx.)', w: 584.00, h: 1000.00, grid: 50.0 },
		{ id: 'graphtec', name: 'Graphtec CE7000-60', w: 603.00, h: 1000.00, grid: 50.0 },
		{ id: 'xtool', name: 'xTool M1 / Ultra (láser)', w: 385.00, h: 300.00, grid: 10.0 },
		{ id: 'glowforge', name: 'Glowforge Aura / Plus / Pro', w: 508.00, h: 304.80, grid: 25.4 }
	];

	// Tamaños de "mesa de trabajo" predefinidos en Brother CanvasWorkspace.
	// Se usan tal como aparecen en su selector para que el CWPRJ coincida con
	// el tamaño de hoja/tapete que se elige en la aplicación.
	var CW_SIZES = [
		{ id: 'cw12', name: '12" × 12" (305 × 305 mm)', w: 305.00, h: 305.00, grid: 25.4 },
		{ id: 'cw1224', name: '12" × 24" (305 × 610 mm)', w: 305.00, h: 610.00, grid: 25.4 },
		{ id: 'a4', name: 'A4 (210 × 297 mm)', w: 210.00, h: 297.00, grid: 10 },
		{ id: 'postal', name: 'Postal (100 × 148 mm)', w: 100.00, h: 148.00, grid: 10 },
		{ id: 'carta', name: 'Carta (215.9 × 279.4 mm)', w: 215.90, h: 279.40, grid: 25.4 },
		{ id: 'a3', name: 'A3 (297 × 420 mm)', w: 297.00, h: 420.00, grid: 10 },
		// "tabloide" se conserva como id para no invalidar selecciones guardadas.
		{ id: 'tabloide', name: 'Ledger (279.4 × 431.8 mm)', w: 279.40, h: 431.80, grid: 25.4 }
	];

	var SHEETS = [
		{ id: 'a6', name: 'A6 (105 × 148 mm)', w: 105.00, h: 148.00, grid: 10 },
		{ id: 'a5', name: 'A5 (148 × 210 mm)', w: 148.00, h: 210.00, grid: 10 },
		{ id: 'a2', name: 'A2 (420 × 594 mm)', w: 420.00, h: 594.00, grid: 10 },
		{ id: 'a1', name: 'A1 (594 × 841 mm)', w: 594.00, h: 841.00, grid: 25.4 },
		{ id: 'legal', name: 'Legal 8.5 × 14" (216 × 356 mm)', w: 215.90, h: 355.60, grid: 25.4 },
		{ id: 'oficio', name: 'Oficio 8.5 × 13.4" (216 × 340 mm)', w: 215.90, h: 340.36, grid: 25.4 },
		{ id: 'doce', name: '12 × 18" (305 × 457 mm)', w: 304.80, h: 457.20, grid: 25.4 },
		{ id: 'sra3', name: 'SRA3 (320 × 450 mm)', w: 320.00, h: 450.00, grid: 10 },
		{ id: 'pliego', name: 'Pliego 70 × 100 cm', w: 700.00, h: 1000.00, grid: 50 }
	];

	var ALL = MACHINES.concat(CW_SIZES, SHEETS);

	function byId(id) {
		for (var i = 0; i < ALL.length; i++) {
			if (ALL[i].id === id) {
				return ALL[i];
			}
		}
		return null;
	}

	var api = { MACHINES: MACHINES, CW_SIZES: CW_SIZES, SHEETS: SHEETS, ALL: ALL, byId: byId };
	global.MACHINES_CL = MACHINES;
	global.CW_SIZES_CL = CW_SIZES;
	global.SHEETS_CL = SHEETS;
	global.machineById = byId;

	if (typeof module !== 'undefined' && module.exports) {
		module.exports = api;
	}
})(typeof window !== 'undefined' ? window : globalThis);
