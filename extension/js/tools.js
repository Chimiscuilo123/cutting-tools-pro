/*
 * Registro de herramientas de la extensión.
 * Cada entrada apunta a un .jsx autocontenido en /jsx.
 */
var CAT_CATS = [
	{ id: 'todas', label: 'Todas' },
	{ id: 'mesa', label: 'Mesa', color: '#4a9eff' },
	{ id: 'corte', label: 'Corte', color: '#ff8a5c' },
	{ id: 'ajuste', label: 'Ajustes', color: '#e9a13b' },
	{ id: 'vector', label: 'Vector', color: '#a78bfa' },
	{ id: 'export', label: 'Exportar', color: '#3ecf8e' }
];

var TOOL_ICONS = {
	cama_trabajo: '<rect x="3.5" y="5" width="17" height="14" rx="2"/><path d="M3.5 9.5h17"/><path d="M9 9.5V19"/><path d="M15 9.5V19" stroke-dasharray="2.2 2.2"/>',
	plantilla_impresion: '<path d="M12 3.2 3.2 7.6 12 12l8.8-4.4L12 3.2Z"/><path d="m3.2 12 8.8 4.4 8.8-4.4"/><path d="m3.2 16.4 8.8 4.4 8.8-4.4"/>',
	redimensionar: '<path d="M4 9.5V4h5.5"/><path d="m4 4 5.5 5.5"/><path d="M20 14.5V20h-5.5"/><path d="m20 20-5.5-5.5"/><rect x="9" y="9" width="6" height="6" rx="1.4"/>',
	acomodar: '<rect x="3.5" y="3.5" width="7" height="7" rx="1.6"/><rect x="13.5" y="3.5" width="7" height="7" rx="1.6"/><rect x="3.5" y="13.5" width="7" height="7" rx="1.6"/><rect x="13.5" y="13.5" width="7" height="7" rx="1.6"/>',
	rellenar_mesa: '<rect x="3.2" y="3.2" width="7.6" height="7.6" rx="1.4"/><rect x="13.2" y="3.2" width="7.6" height="7.6" rx="1.4" stroke-dasharray="2.4 2"/><rect x="3.2" y="13.2" width="7.6" height="7.6" rx="1.4" stroke-dasharray="2.4 2"/><rect x="13.2" y="13.2" width="7.6" height="7.6" rx="1.4" stroke-dasharray="2.4 2"/>',
	cuadro_despegar: '<rect x="2.8" y="2.8" width="18.4" height="18.4" rx="3" stroke-dasharray="3 2.6"/><circle cx="12" cy="12" r="4"/>',
	guias: '<path d="M3.5 8.5h17M3.5 15.5h17"/><path d="M8.5 3.5v17M15.5 3.5v17" stroke-dasharray="3 2.4"/>',
	silueta: '<path d="M4 5.5c2.2-3.2 5.3-3.2 7.5 0s5.3 3.2 7.5 0"/><path d="M4 12c2.2-3.2 5.3-3.2 7.5 0s5.3 3.2 7.5 0"/><path d="M4 18.5c2.2-3.2 5.3-3.2 7.5 0s5.3 3.2 7.5 0"/>',
	planilla: '<rect x="3.4" y="3.4" width="7.2" height="7.2"/><rect x="13.4" y="3.4" width="7.2" height="7.2"/><rect x="3.4" y="13.4" width="7.2" height="7.2"/><rect x="13.4" y="13.4" width="7.2" height="7.2"/>',
	contorno: '<path d="M12 3.4c4.75 0 8.6 3.85 8.6 8.6s-3.85 8.6-8.6 8.6S3.4 16.75 3.4 12 7.25 3.4 12 3.4Z" stroke-dasharray="3 2.6"/><path d="M12 7.4a4.6 4.6 0 1 1 0 9.2 4.6 4.6 0 0 1 0-9.2Z"/>',
	marcas_registro: '<path d="M4 8V4h4M20 8V4h-4M4 16v4h4M20 16v4h-4"/><circle cx="12" cy="12" r="3.2"/><path d="M12 6.6v2.4M12 15v2.4"/>',
	espejo: '<path d="M12 3.2v17.6"/><path d="M8.6 6.4 4 12l4.6 5.6z"/><path d="m15.4 6.4 4.6 5.6-4.6 5.6z"/><path d="M12 6.5v11" stroke-dasharray="1.6 2"/>',
	centrar: '<rect x="3" y="3" width="18" height="18" rx="2.2" stroke-dasharray="3 2.4"/><circle cx="12" cy="12" r="1.7"/><path d="M12 6.2v3.4M12 14.4v3.4M6.2 12h3.4M14.4 12h3.4"/>',
	escalar_cama: '<rect x="2.8" y="2.8" width="18.4" height="18.4" rx="2.4" stroke-dasharray="3 2.4"/><rect x="8" y="8" width="8" height="8" rx="1.4"/><path d="m15.2 8.8 2.6-2.6M17.8 9.6V6.2h-3.4"/>',
	corte_snake: '<path d="M4 6.5h9.5a2.3 2.3 0 0 1 0 4.6H8.5a2.3 2.3 0 0 0 0 4.6H20"/><path d="M4 4.2v2.3M20 15.7v2.3" stroke-dasharray="1.2 1.8"/>',
	recorte_circular: '<circle cx="12" cy="12" r="7.6" stroke-dasharray="3 2.6"/><path d="m4.2 4.2 2.8 2.8M19.8 4.2l-2.8 2.8M4.2 19.8l2.8-2.8M19.8 19.8l-2.8-2.8"/>',
	malla: '<rect x="3.4" y="3.4" width="17.2" height="17.2" rx="2"/><path d="M9.1 3.4v17.2M14.9 3.4v17.2M3.4 9.1h17.2M3.4 14.9h17.2"/>',
	exportador: '<path d="M12 3.6v10"/><path d="m8.2 10 3.8 3.8L15.8 10"/><path d="M4 15.5v3.3A1.6 1.6 0 0 0 5.6 20.4h12.8a1.6 1.6 0 0 0 1.6-1.6v-3.3"/>'
};

var TOOLS = [
	{
		id: 'cama_trabajo',
		file: 'cama_trabajo.jsx',
		name: 'Cama de Trabajo',
		desc: 'Ajusta la mesa al tapete de tu máquina (Cricut, Silhouette, Brother…) con cuadrícula.',
		cat: 'mesa',
		needsSelection: false
	},
	{
		id: 'redimensionar',
		file: 'redimensionar.jsx',
		name: 'Redimensionar Selección',
		desc: 'Fija ancho y alto exactos en centímetros para cada objeto seleccionado.',
		cat: 'mesa',
		needsSelection: true
	},
	{
		id: 'acomodar',
		file: 'acomodar.jsx',
		name: 'Acomodar Objetos',
		desc: 'Nesting automático por forma, rectángulos o rejilla: detecta silueta PNG, separación, giro, copias y huecos.',
		cat: 'mesa',
		needsSelection: true
	},
	{
		id: 'rellenar_mesa',
		file: 'rellenar_mesa.jsx',
		name: 'Rellenar Mesa',
		desc: 'Duplica el objeto seleccionado en filas y columnas hasta llenar el área de trabajo.',
		cat: 'mesa',
		needsSelection: true
	},
	{
		id: 'silueta',
		file: 'silueta.jsx',
		name: 'Siluetas de imagen',
		desc: 'Detecta las siluetas de una imagen (PNG/JPG) y crea su contorno de corte en la capa CORTE.',
		cat: 'corte',
		needsSelection: true
	},
	{
		id: 'guias',
		file: 'guias.jsx',
		name: 'Guías de Corte',
		desc: 'Genera líneas verticales y horizontales con sangrado, grosor y color personalizados (mm).',
		cat: 'corte',
		needsSelection: true
	},
	{
		id: 'contorno',
		file: 'contorno.jsx',
		name: 'Contorno / Cuadro para Despegar',
		desc: 'Un solo contorno por objeto (recto, redondeado, círculo o automático) con margen, color y escurrimiento de tinta.',
		cat: 'corte',
		needsSelection: true
	},
	{
		id: 'marcas_registro',
		file: 'marcas_registro.jsx',
		name: 'Marcas de Registro',
		desc: 'Esquinas de corte y dianas de registro alrededor de la mesa, en capa propia.',
		cat: 'corte',
		needsSelection: false
	},
	{
		id: 'corte_snake',
		file: 'corte_snake.jsx',
		name: 'Corte Snake',
		desc: 'Detecta filas y columnas de círculos y traza un recorrido continuo tipo serpiente.',
		cat: 'corte',
		needsSelection: true
	},
	{
		id: 'recorte_circular',
		file: 'recorte_circular.jsx',
		name: 'Recorte Circular',
		desc: 'Encuadra la imagen en círculo con sliders y relleno de fondo.',
		cat: 'corte',
		needsSelection: true
	},
	{
		id: 'espejo',
		file: 'espejo.jsx',
		name: 'Espejo (vinilo textil)',
		desc: 'Refleja la selección en su sitio; ideal para cortar por el revés, con copia opcional.',
		cat: 'ajuste',
		needsSelection: true
	},
	{
		id: 'centrar',
		file: 'centrar.jsx',
		name: 'Centrar en la Mesa',
		desc: 'Centra la selección en la mesa activa, en un eje o en ambos, con margen opcional.',
		cat: 'ajuste',
		needsSelection: true
	},
	{
		id: 'escalar_cama',
		file: 'escalar_cama.jsx',
		name: 'Ajustar a la Cama',
		desc: 'Escala la selección para que quepa en la mesa, conservando proporciones y capas.',
		cat: 'ajuste',
		needsSelection: true
	},
	{
		id: 'malla',
		file: 'malla.jsx',
		name: 'Malla de Vectorización',
		desc: 'Superpone una cuadrícula de guías sobre la imagen para vectorizar a mano con precisión.',
		cat: 'vector',
		needsSelection: true
	},
	{
		id: 'exportador',
		file: 'exportador.jsx',
		name: 'Exportador PRO',
		desc: 'Exporta impresión y corte por capas y subcapas, con marcas de registro.',
		cat: 'export',
		needsSelection: false
	}
];

if (typeof module !== 'undefined' && module.exports) {
	module.exports = { TOOLS: TOOLS, CAT_CATS: CAT_CATS, TOOL_ICONS: TOOL_ICONS };
}
