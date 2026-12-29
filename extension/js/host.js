/*
 * Comandos ExtendScript y su lectura.
 * Todo lo que se envía a Illustrator se construye aquí.
 */
(function (global) {
	'use strict';

	var PT_PER_MM = 2.834645;
	var MAX_ITEMS = 120;

	function n(v, def) {
		var x = parseFloat(v);
		return isFinite(x) ? x : def;
	}

	function q(v) {
		return JSON.stringify(n(v, 0));
	}

	/* ---------------- lectura del documento ---------------- */

	function infoScript() {
		return '(function(){try{' +
			'if(!app.documents||app.documents.length===0){return "NODOC";}' +
			'var d=app.activeDocument;' +
			'var ab=d.artboards[d.artboards.getActiveArtboardIndex()];' +
			'var r=ab.artboardRect;' +
			'var sel=d.selection?d.selection.length:0;' +
			'var abL=r[0], abT=r[1];' +
			'var L=["DOC", d.name, [r[0],r[1],Math.abs(r[2]-r[0]),Math.abs(r[3]-r[1]),sel].join("|")];' +
			'var cap=Math.min(sel,' + MAX_ITEMS + ');' +
			'var pt=' + PT_PER_MM + ';' +
			'function red(v){return Math.round(v*100)/100;}' +
			'function archivoDe(it){try{var t=it.typename;if(t==="PlacedItem"){return it.file.fsName;}if(t==="GroupItem"){for(var k=0;k<it.pageItems.length;k++){var f=archivoDe(it.pageItems[k]);if(f){return f;}}}return "";}catch(e){return "";}}' +
			'function rec(it,b,cs){try{' +
				'var tn=it.typename;' +
				'if(tn==="PathItem"){' +
					'if(!it.closed){return;}' +
					'var pp=it.pathPoints;if(!pp||pp.length<2||pp.length>260){return;}' +
					'var pts=[];var n=pp.length;' +
					'for(var k=0;k<n;k++){' +
						'var a=pp[k],c=pp[(k+1)%n];' +
						'var p0=a.anchor,p1=a.rightDirection,p2=c.leftDirection,p3=c.anchor;' +
						'var cur=(Math.abs(p1[0]-p0[0])>0.01||Math.abs(p1[1]-p0[1])>0.01||Math.abs(p2[0]-p3[0])>0.01||Math.abs(p2[1]-p3[1])>0.01);' +
						'var pasos=cur?4:1;' +
						'for(var s=0;s<pasos;s++){' +
							'var t=s/pasos,u=1-t;var x,y;' +
							'if(cur){x=u*u*u*p0[0]+3*u*u*t*p1[0]+3*u*t*t*p2[0]+t*t*t*p3[0];y=u*u*u*p0[1]+3*u*u*t*p1[1]+3*u*t*t*p2[1]+t*t*t*p3[1];}' +
							'else{x=p0[0];y=p0[1];}' +
							'pts.push([red((x-b[0])/pt),red((b[1]-y)/pt)]);' +
						'}' +
					'}' +
					'if(pts.length>=3){cs.push(pts);}' +
				'}' +
				'else if(tn==="CompoundPathItem"){for(var ci=0;ci<it.pathItems.length;ci++){rec(it.pathItems[ci],b,cs);}}' +
				'else if(tn==="GroupItem"){for(var gi=0;gi<it.pageItems.length;gi++){rec(it.pageItems[gi],b,cs);}}' +
			'}catch(e){}}' +
			'function esArte(it){try{if(it.typename==="PlacedItem"||it.typename==="RasterItem"){return true;}if(it.typename==="GroupItem"){for(var ka=0;ka<it.pageItems.length;ka++){if(esArte(it.pageItems[ka])){return true;}}}return false;}catch(ea){return false;}}' +
			'for(var i=0;i<cap;i++){' +
			'var it=d.selection[i];' +
			'var b=null;' +
			'try{b=it.visibleBounds;}catch(e1){b=null;}' +
			'if(!b){L.push([i,0,0,0,0,"?"].join("|"));continue;}' +
			'L.push([i,b[0]-abL,abT-b[1],Math.abs(b[2]-b[0]),Math.abs(b[3]-b[1]),it.name,(esArte(it)?1:0)].join("|"));' +
			'try{' +
				'var cs=[];rec(it,b,cs);' +
				'if(cs.length){' +
					'var tot=0;for(var ck=0;ck<cs.length;ck++){tot+=cs[ck].length;}' +
					'if(tot<=420){' +
						'var sc=[];' +
						'for(var ck2=0;ck2<cs.length;ck2++){' +
							'var pp2=[];' +
							'for(var pk=0;pk<cs[ck2].length;pk++){pp2.push(cs[ck2][pk][0]+","+cs[ck2][pk][1]);}' +
							'sc.push(pp2.join(" "));' +
						'}' +
						'L.push("G|"+i+"|"+sc.join(";"));' +
					'}' +
				'}' +
			'}catch(eG){}' +
			'try{var ar=archivoDe(it);if(ar){L.push("F|"+i+"|"+ar);}}catch(eF){}' +
			'}' +
			'return L.join("\\n");' +
			'}catch(e){return "ERR|"+(e&&e.message?e.message:e);}})()';
	}

	function toMm(pt) {
		return Math.round((Number(pt) / PT_PER_MM) * 100) / 100;
	}

	function parseShapeText(text) {
		if (!text) {
			return null;
		}
		var contours = [];
		var parts = String(text).split(';');
		for (var i = 0; i < parts.length; i++) {
			var raw = parts[i].trim();
			if (!raw) {
				continue;
			}
			var tokens = raw.split(/\s+/);
			var poly = [];
			for (var j = 0; j < tokens.length; j++) {
				var xy = tokens[j].split(',');
				var x = parseFloat(xy[0]);
				var y = parseFloat(xy[1]);
				if (isFinite(x) && isFinite(y)) {
					poly.push([x, y]);
				}
			}
			if (poly.length >= 3) {
				contours.push(poly);
			}
		}
		return contours.length ? contours : null;
	}

	function parseInfo(raw) {
		var text = String(raw == null ? '' : raw).trim();
		if (!text) {
			return { ok: false, reason: 'Sin respuesta de Illustrator.' };
		}
		if (text === 'NODOC') {
			return { ok: false, reason: 'no-doc' };
		}
		if (text.indexOf('ERR|') === 0) {
			return { ok: false, reason: text.slice(4) };
		}

		var lines = text.split('\n');
		if (lines[0] !== 'DOC') {
			return { ok: false, reason: 'Respuesta inesperada: ' + text.slice(0, 60) };
		}

		var head = (lines[2] || '').split('|');
		var doc = {
			name: lines[1] || 'Documento sin título',
			abW: toMm(head[2]),
			abH: toMm(head[3]),
			selCount: parseInt(head[4], 10) || 0
		};

		var shapes = {};
		var files = {};
		for (var g = 3; g < lines.length; g++) {
			if (lines[g] && lines[g].indexOf('G|') === 0) {
				var gf = lines[g].split('|');
				var gi = parseInt(gf[1], 10);
				if (isFinite(gi)) {
					shapes[gi] = gf.slice(2).join('|');
				}
			} else if (lines[g] && lines[g].indexOf('F|') === 0) {
				var ff = lines[g].split('|');
				var fi = parseInt(ff[1], 10);
				if (isFinite(fi)) {
					files[fi] = ff.slice(2).join('|');
				}
			}
		}

		var pieces = [];
		for (var i = 3; i < lines.length; i++) {
			if (!lines[i]) {
				continue;
			}
			if (lines[i].indexOf('G|') === 0 || lines[i].indexOf('F|') === 0) {
				continue;
			}
			var f = lines[i].split('|');
			var index = parseInt(f[0], 10);
			var w = toMm(f[3]);
			var h = toMm(f[4]);
			var nombreSinArte = f.length > 6 ? f.slice(5, f.length - 1).join('|') : f.slice(5).join('|');
			var name = nombreSinArte || ('Objeto ' + (index + 1));
			if (!isFinite(index) || w <= 0 || h <= 0) {
				continue;
			}
			pieces.push({
				index: index,
				name: name,
				x: toMm(f[1]),
				y: toMm(f[2]),
				w: w,
				h: h,
				arte: f.length > 6 ? f[f.length - 1] === '1' : true,
				shape: parseShapeText(shapes[index]),
				file: files[index] || ''
			});
		}

		return {
			ok: true,
			doc: doc,
			pieces: pieces,
			capped: doc.selCount > MAX_ITEMS,
			total: doc.selCount
		};
	}

	/* ---------------- colocar piezas (acomodar / rellenar / centrar) ---------------- */

	function serializarPlacements(list) {
		return (list || []).map(function (p) {
			return {
				i: p.p,
				x: round3(p.x),
				y: round3(p.y),
				rot: ((Number(p.rot) || 0) % 360 + 360) % 360
			};
		});
	}

	function applyScript(plan) {
		var boardPlans = (plan.boards && plan.boards.length)
			? plan.boards.map(function (b) {
				return { placements: serializarPlacements(b.placements || b) };
			})
			: null;
		var json = JSON.stringify({
			bedW: plan.bedW,
			bedH: plan.bedH,
			resize: !!plan.resize,
			fill: !!plan.fill,
			expect: plan.expect || 0,
			layerPrefix: plan.layerPrefix || 'Capa',
			placements: serializarPlacements(plan.placements || []),
			boards: boardPlans
		});

		var src = [];
		src.push('(function(){try{');
		src.push('var plan=' + json + ';');
		src.push('if(!app.documents||app.documents.length===0){return "ERR|No hay documento abierto.";}');
		src.push('var doc=app.activeDocument;var pt=' + PT_PER_MM + ';');
		src.push('var active=doc.artboards.getActiveArtboardIndex();var ab=doc.artboards[active];var r0=ab.artboardRect;');
		src.push('if(plan.resize){ab.artboardRect=[r0[0],r0[1],r0[0]+plan.bedW*pt,r0[1]-plan.bedH*pt];r0=ab.artboardRect;}');
		src.push('var sel=doc.selection;if(!sel||sel.length===0){return "ERR|No hay objetos seleccionados.";}');
		src.push('if(plan.expect&&sel.length<plan.expect){return "ERR|La selección cambió ("+sel.length+" de "+plan.expect+"). Vuelve a traer la selección.";}');
		src.push('var selSrc=[];for(var i=0;i<sel.length;i++){selSrc.push(sel[i]);}');
		src.push('var boards=(plan.boards&&plan.boards.length)?plan.boards:[{placements:plan.placements||[]}];');
		src.push('var layerBase=plan.layerPrefix||"Capa";');
		src.push('var capas=[];');
		src.push('if(boards.length>1){');
		src.push('var capa0=doc.activeLayer;if(capa0.locked||capa0.visible===false){capa0=null;}');
		src.push('function existeCapa(nm){for(var lz=0;lz<doc.layers.length;lz++){if(doc.layers[lz].name===nm){return true;}}return false;}');
		src.push('if(!capa0){capa0=doc.layers.add();var nm0=layerBase+" 1",ex0=1;while(existeCapa(nm0)){ex0++;nm0=layerBase+" 1 ("+ex0+")";}capa0.name=nm0;}');
		src.push('capas.push(capa0);');
		src.push('for(var lc=1;lc<boards.length;lc++){var nm=layerBase+" "+(lc+1),ex=1;while(existeCapa(nm)){ex++;nm=layerBase+" "+(lc+1)+" ("+ex+")";}var cp=doc.layers.add();cp.name=nm;capas.push(cp);}');
		src.push('}');
		src.push('doc.artboards.setActiveArtboardIndex(active);');
		src.push('var counts={};for(var bci=0;bci<boards.length;bci++){var BB=boards[bci];for(var q=0;q<BB.placements.length;q++){var pq=BB.placements[q];counts[pq.i]=(counts[pq.i]||0)+1;}}');
		src.push('var pool={};for(var key in counts){if(!counts.hasOwnProperty(key)){continue;}var base=selSrc[parseInt(key,10)];if(!base){continue;}var arr=[base];if(plan.fill){for(var cp=1;cp<counts[key];cp++){var dup=base.duplicate();if(dup){arr.push(dup);}}}pool[key]=arr;}');
		src.push('var made=0;');
		src.push('for(var bj=0;bj<boards.length;bj++){var P=boards[bj].placements||[];for(var kk=0;kk<P.length;kk++){var pl=P[kk];var arr2=pool[pl.i];if(!arr2||!arr2.length){continue;}var it=arr2.shift();if(!it){continue;}if(capas.length){try{it.move(capas[bj],ElementPlacement.PLACEATEND);}catch(eM){}}if(pl.rot){try{it.rotate(-pl.rot,true,true,true,true,Transformation.CENTER);}catch(e0){}}it.left=r0[0]+pl.x*pt;it.top=r0[1]-pl.y*pt;made++;}}');
		src.push('if(capas.length){try{doc.activeLayer=capas[0];}catch(eAL){}}');
		src.push('return "OK|"+made+"|capas="+boards.length;');
		src.push('}catch(e){return "ERR|"+(e&&e.message?e.message:e);}})()');
		return src.join('');
	}

	function round3(v) {
		return Math.round(Number(v) * 1000) / 1000;
	}

	function parseApply(raw) {
		var text = String(raw == null ? '' : raw).trim();
		if (text.indexOf('OK|') === 0) {
			var parts = text.split('|');
			return { ok: true, made: parseInt(parts[1], 10) || 0, detail: parts.slice(2).join('|') };
		}
		if (text.indexOf('ERR|') === 0) {
			return { ok: false, error: text.slice(4) };
		}
		return { ok: false, error: text || 'Sin respuesta de Illustrator.' };
	}

	/* ---------------- guardas comunes en ExtendScript ---------------- */

	var GUARD = 'var doc=app.activeDocument;' +
		'var pt=' + PT_PER_MM + ';' +
		'var sel=doc.selection;' +
		'if(!sel||sel.length===0){return "ERR|No hay objetos seleccionados.";}';

	var BOOT = '(function(){try{' +
		'if(!app.documents||app.documents.length===0){return "ERR|No hay documento abierto.";}';

	var TAIL = '}catch(e){return "ERR|"+(e&&e.message?e.message:e);}})()';

	/* ---------------- centrar ---------------- */

	function centerScript(o) {
		var h = o.horizontal !== false;
		var v = o.vertical !== false;
		return BOOT + GUARD +
			'var ab=doc.artboards[doc.artboards.getActiveArtboardIndex()].artboardRect;' +
			'var minLeft=1e20,maxRight=-1e20,minBottom=1e20,maxTop=-1e20,items=[];' +
			'for(var i=0;i<sel.length;i++){var b=sel[i].visibleBounds;items.push(sel[i]);' +
			'if(b[0]<minLeft){minLeft=b[0];}if(b[2]>maxRight){maxRight=b[2];}' +
			'if(b[3]<minBottom){minBottom=b[3];}if(b[1]>maxTop){maxTop=b[1];}}' +
			'var dx=' + (h ? '((ab[0]+ab[2])/2)-((minLeft+maxRight)/2)' : '0') + ';' +
			'var dy=' + (v ? '((ab[1]+ab[3])/2)-((maxTop+minBottom)/2)' : '0') + ';' +
			'var made=0;' +
			'for(var k=0;k<items.length;k++){try{items[k].translate(dx,dy);made++;}catch(e1){}}' +
			'return "OK|"+made;' + TAIL;
	}

	/* ---------------- escalar a la cama ---------------- */

	function scaleScript(o) {
		return BOOT + GUARD +
			'var m=' + q(o.margin) + '*pt;' +
			'var AB=doc.artboards[doc.artboards.getActiveArtboardIndex()];' +
			(o.resize
				? 'var rr0=AB.artboardRect;AB.artboardRect=[rr0[0],rr0[1],rr0[0]+' + q(o.bedW) + '*pt,rr0[1]-' + q(o.bedH) + '*pt];'
				: '') +
			'var ab=AB.artboardRect;' +
			'var izq=ab[0]+m, der=ab[2]-m, abajo=ab[3]+m, arriba=ab[1]-m;' +
			'var dispW=der-izq, dispH=arriba-abajo;' +
			'if(dispW<=0||dispH<=0){return "ERR|El margen es mayor que la mesa.";}' +
			'var minLeft=1e20,maxRight=-1e20,minBottom=1e20,maxTop=-1e20,items=[];' +
			'for(var i=0;i<sel.length;i++){var b=sel[i].visibleBounds;items.push({o:sel[i],b:[b[0],b[1],b[2],b[3]]});' +
			'if(b[0]<minLeft){minLeft=b[0];}if(b[2]>maxRight){maxRight=b[2];}' +
			'if(b[3]<minBottom){minBottom=b[3];}if(b[1]>maxTop){maxTop=b[1];}}' +
			'var w=maxRight-minLeft,h=maxTop-minBottom;' +
			'if(w<=0||h<=0){return "ERR|La selección no tiene tamaño medible.";}' +
			'var f=Math.min(dispW/w,dispH/h);' +
			(o.onlyShrink !== false ? 'if(f>1){f=1;}' : '') +
			'if(Math.abs(f-1)<0.001){return "OK|0|ya cabe";}' +
			'var destIzq=izq, destAbajo=abajo;' +
			(o.center !== false ? 'destIzq+=(dispW-w*f)/2;destAbajo+=(dispH-h*f)/2;' : '') +
			'var made=0;' +
			'for(var k=0;k<items.length;k++){try{' +
			'var it=items[k].o, b0=items[k].b;' +
			'var rx=b0[0]-minLeft, ry=b0[3]-minBottom;' +
			'it.resize(f*100,f*100,true,true,true,true,f*100,Transformation.TOPLEFT);' +
			'var b1=it.visibleBounds;' +
			'it.translate((destIzq+rx*f)-b1[0], (destAbajo+ry*f)-b1[3]);' +
			'made++;}catch(e2){}}' +
			'doc.selection=null;' +
			'return "OK|"+made+"|"+(Math.round(f*1000)/10);' + TAIL;
	}

	/* ---------------- espejo ---------------- */

	function mirrorScript(o) {
		var horizontal = o.horizontal !== false;
		return BOOT + GUARD +
			'var made=0;' +
			'for(var i=0;i<sel.length;i++){try{' +
			'var it=sel[i];' +
			(o.duplicate ? 'it=it.duplicate();' : '') +
			'var b=it.visibleBounds;' +
			'var cx=(b[0]+b[2])/2, cy=(b[1]+b[3])/2;' +
			'var m=app.getIdentityMatrix();' +
			(horizontal
				? 'm.mValueA=-1;m.mValueTX=2*cx;'
				: 'm.mValueD=-1;m.mValueTY=2*cy;') +
			'it.transform(m);' +
			'made++;}catch(e1){}}' +
			'return "OK|"+made;' + TAIL;
	}

	/* ---------------- redimensionar ---------------- */

	function resizeScript(o) {
		return BOOT + GUARD +
			'var w=' + q(o.width) + '*pt, h=' + q(o.height) + '*pt;' +
			'if(w<=0||h<=0){return "ERR|Medidas no válidas.";}' +
			'var made=0;' +
			'for(var i=0;i<sel.length;i++){try{sel[i].width=w;sel[i].height=h;made++;}catch(e1){}}' +
			'return "OK|"+made;' + TAIL;
	}

	/* ---------------- cuadro para despegar ---------------- */

	function frameScript(o) {
		return BOOT + GUARD +
			'var m=' + q(o.margin) + '*pt;' +
			'var rad=' + q(o.radius) + '*pt;' +
			'var capa=doc.layers.add();capa.name="CUADROS_DESPEGAR";' +
			'var negro=new CMYKColor();negro.cyan=0;negro.magenta=0;negro.yellow=0;negro.black=100;' +
			'var items=[];for(var i=0;i<sel.length;i++){items.push(sel[i]);}' +
			'var made=0;' +
			'for(var k=0;k<items.length;k++){try{' +
			'var b=items[k].visibleBounds;' +
			'var izq=b[0]-m, arriba=b[1]+m;' +
			'var w=(b[2]-b[0])+2*m, h=(b[1]-b[3])+2*m;' +
			'var p;' +
			'if(rad>0){p=capa.pathItems.roundedRectangle(arriba,izq,w,h,Math.min(rad,w/2),Math.min(rad,h/2));}' +
			'else{p=capa.pathItems.rectangle(arriba,izq,w,h);}' +
			'p.filled=false;p.stroked=true;p.strokeColor=negro;p.strokeWidth=0.5;' +
			'p.move(items[k],ElementPlacement.PLACEAFTER);' +
			'made++;}catch(e1){}}' +
			'return "OK|"+made;' + TAIL;
	}

	/* ---------------- guías de corte ---------------- */

	function guidesScript(o) {
		var vertical = o.vertical !== false;
		var horizontal = o.horizontal !== false;
		var borders = o.borders !== false;
		var color = o.color || [255, 0, 0];
		return BOOT + GUARD +
			'var bleed=' + q(o.bleed) + '*pt;' +
			'var grosor=' + q(o.thickness) + '*pt;' +
			'var items=[];var xs=[],ys=[];' +
			'var ol=1e20,ot=-1e20,orr=-1e20,ob=1e20;' +
			'for(var i=0;i<sel.length;i++){var b=sel[i].visibleBounds;' +
			'xs.push(b[0]);xs.push(b[2]);ys.push(b[1]);ys.push(b[3]);' +
			'if(b[0]<ol){ol=b[0];}if(b[1]>ot){ot=b[1];}if(b[2]>orr){orr=b[2];}if(b[3]<ob){ob=b[3];}}' +
			'function unicos(a){a.sort(function(p,q){return p-q;});var r=[];' +
			'for(var j=0;j<a.length;j++){if(j===0||Math.abs(a[j]-r[r.length-1])>1){r.push(a[j]);}}return r;}' +
			'var ux=unicos(xs), uy=unicos(ys);' +
			(borders ? '' : 'if(ux.length>2){ux.shift();ux.pop();}else{ux=[];}' +
				'if(uy.length>2){uy.shift();uy.pop();}else{uy=[];}') +
			'var capa=doc.layers.add();capa.name="LINEAS_DE_CORTE";' +
			'var col=new RGBColor();col.red=' + q(color[0]) + ';col.green=' + q(color[1]) + ';col.blue=' + q(color[2]) + ';' +
			'var made=0;' +
			(vertical ? 'for(var v=0;v<ux.length;v++){var lv=capa.pathItems.add();' +
				'lv.setEntirePath([[ux[v],ot+bleed],[ux[v],ob-bleed]]);' +
				'lv.stroked=true;lv.filled=false;lv.strokeColor=col;lv.strokeWidth=grosor;made++;}' : '') +
			(horizontal ? 'for(var hh=0;hh<uy.length;hh++){var lh=capa.pathItems.add();' +
				'lh.setEntirePath([[ol-bleed,uy[hh]],[orr+bleed,uy[hh]]]);' +
				'lh.stroked=true;lh.filled=false;lh.strokeColor=col;lh.strokeWidth=grosor;made++;}' : '') +
			'return "OK|"+made;' + TAIL;
	}

	/* ---------------- malla de vectorización ---------------- */

	function meshScript(o) {
		return BOOT + GUARD +
			'var filas=' + q(o.rows) + ', cols=' + q(o.cols) + ';' +
			'if(filas<1||cols<1){return "ERR|Filas y columnas deben ser al menos 1.";}' +
			'var minX=1e20,minY=1e20,maxX=-1e20,maxY=-1e20;' +
			'for(var i=0;i<sel.length;i++){var b=sel[i].visibleBounds;' +
			'if(b[0]<minX){minX=b[0];}if(b[1]<minY){minY=b[1];}if(b[2]>maxX){maxX=b[2];}if(b[3]>maxY){maxY=b[3];}}' +
			'var w=maxX-minX,h=maxY-minY;' +
			'var capa=doc.layers.add();capa.name="MALLA_VECTORIZACION";' +
			'var gris=new CMYKColor();gris.cyan=0;gris.magenta=0;gris.yellow=0;gris.black=20;' +
			'var made=0;' +
			'for(var c=1;c<cols;c++){var x=minX+(w*c/cols);var pv=capa.pathItems.add();' +
			'pv.setEntirePath([[x,minY],[x,maxY]]);pv.stroked=true;pv.filled=false;' +
			'pv.strokeColor=gris;pv.strokeWidth=0.3;' + (o.guides ? 'pv.guides=true;' : '') + 'made++;}' +
			'for(var f=1;f<filas;f++){var y=minY+(h*f/filas);var ph=capa.pathItems.add();' +
			'ph.setEntirePath([[minX,y],[maxX,y]]);ph.stroked=true;ph.filled=false;' +
			'ph.strokeColor=gris;ph.strokeWidth=0.3;' + (o.guides ? 'ph.guides=true;' : '') + 'made++;}' +
			'return "OK|"+made;' + TAIL;
	}

	/* ---------------- marcas de registro ---------------- */

	function marksScript(o) {
		if (o.perfil === 'leonardo') { return leonardoMarksScript(o); }
		if (o.perfil === 'brother') { return brotherMarksScript(o); }
		var tipo = o.type == null ? 2 : o.type;
		var hacerEsquinas = tipo === 0 || tipo === 2;
		var hacerDianas = tipo === 1 || tipo === 2;
		return BOOT +
			'var doc=app.activeDocument, pt=' + PT_PER_MM + ';' +
			'var largo=' + q(o.length) + '*pt, sep=' + q(o.separation) + '*pt;' +
			'var dia=' + q(o.diameter) + '*pt, grosor=' + q(o.thickness) + '*pt;' +
			'var capa=null;' +
			'for(var i=0;i<doc.layers.length;i++){if(doc.layers[i].name.toUpperCase()==="MARCAS_REGISTRO"){capa=doc.layers[i];break;}}' +
			'if(!capa){capa=doc.layers.add();capa.name="MARCAS_REGISTRO";}' +
			'capa.locked=false;capa.pageItems.removeAll();capa.zOrder(ZOrderMethod.BRINGTOFRONT);' +
			'var negro=new CMYKColor();negro.cyan=0;negro.magenta=0;negro.yellow=0;negro.black=100;' +
			'function linea(x1,y1,x2,y2){var p=capa.pathItems.add();p.setEntirePath([[x1,y1],[x2,y2]]);' +
			'p.filled=false;p.stroked=true;p.strokeColor=negro;p.strokeWidth=grosor;}' +
			'function circulo(cx,cy,d){var p=capa.pathItems.ellipse(cy-(d/2),cx-(d/2),d,d);' +
			'p.filled=false;p.stroked=true;p.strokeColor=negro;p.strokeWidth=grosor;}' +
			'function esquinas(r){' +
			'linea(r[0]-sep-largo,r[1]-sep,r[0]-sep,r[1]-sep);linea(r[0]-sep,r[1]-sep-largo,r[0]-sep,r[1]-sep);' +
			'linea(r[2]+sep,r[1]-sep,r[2]+sep+largo,r[1]-sep);linea(r[2]+sep,r[1]-sep-largo,r[2]+sep,r[1]-sep);' +
			'linea(r[0]-sep-largo,r[3]+sep,r[0]-sep,r[3]+sep);linea(r[0]-sep,r[3]+sep,r[0]-sep,r[3]+sep+largo);' +
			'linea(r[2]+sep,r[3]+sep,r[2]+sep+largo,r[3]+sep);linea(r[2]+sep,r[3]+sep,r[2]+sep,r[3]+sep+largo);}' +
			'function diana(cx,cy){circulo(cx,cy,dia);circulo(cx,cy,dia*0.55);' +
			'linea(cx-dia*0.8,cy,cx+dia*0.8,cy);linea(cx,cy-dia*0.8,cx,cy+dia*0.8);}' +
			'var mesas=[];' +
			(o.allBoards
				? 'for(var m=0;m<doc.artboards.length;m++){mesas.push(doc.artboards[m]);}'
				: 'mesas.push(doc.artboards[doc.artboards.getActiveArtboardIndex()]);') +
			'var d=dia/2;' +
			'for(var k=0;k<mesas.length;k++){var r=mesas[k].artboardRect;' +
			(hacerEsquinas ? 'esquinas(r);' : '') +
			(hacerDianas ? 'diana(r[0]-sep-d,r[1]-sep-d);diana(r[2]+sep+d,r[1]-sep-d);' +
				'diana(r[0]-sep-d,r[3]+sep+d);diana(r[2]+sep+d,r[3]+sep+d);' : '') +
			'}' +
			'return "OK|"+mesas.length;' + TAIL;
	}

	/* ---------------- marcas perfil Brother CanvasWorkspace ---------------- */

	function brotherMarksScript(o) {
		return BOOT +
			'var doc=app.activeDocument, pt=' + PT_PER_MM + ';' +
			'var capa=null;' +
			'for(var i=0;i<doc.layers.length;i++){if(doc.layers[i].name.toUpperCase()==="MARCAS_REGISTRO"){capa=doc.layers[i];break;}}' +
			'if(!capa){capa=doc.layers.add();capa.name="MARCAS_REGISTRO";}' +
			'capa.locked=false;capa.pageItems.removeAll();capa.zOrder(ZOrderMethod.BRINGTOFRONT);' +
			'var negro=new CMYKColor();negro.cyan=0;negro.magenta=0;negro.yellow=0;negro.black=100;' +
			'function anillo(cx,cy,rd,gr){var p=capa.pathItems.ellipse(cy+rd,cx-rd,rd*2,rd*2);' +
			'p.filled=false;p.stroked=true;p.strokeColor=negro;p.strokeWidth=gr;}' +
			'function punto(cx,cy,rd){var p=capa.pathItems.ellipse(cy+rd,cx-rd,rd*2,rd*2);' +
			'p.filled=true;p.fillColor=negro;p.stroked=false;}' +
			'function barra(cx,cy){var p=capa.pathItems.rectangle(cy+7*pt,cx-5*pt,10*pt,1*pt);' +
			'p.filled=true;p.fillColor=negro;p.stroked=false;}' +
			'function marca(cx,cy){anillo(cx,cy,4.5*pt,1*pt);anillo(cx,cy,2.5*pt,1*pt);punto(cx,cy,1*pt);barra(cx,cy);}' +
			'var mesas=[];' +
			(o.allBoards
				? 'for(var m=0;m<doc.artboards.length;m++){mesas.push(doc.artboards[m]);}'
				: 'mesas.push(doc.artboards[doc.artboards.getActiveArtboardIndex()]);') +
			'for(var k=0;k<mesas.length;k++){var r=mesas[k].artboardRect;' +
			'var L=r[0],T=r[1],R=r[2],B=r[3];' +
			'marca(L+12*pt,T-14*pt);marca(R-12*pt,T-14*pt);marca(R-12*pt,B+12*pt);marca(L+12*pt,B+12*pt);' +
			'}' +
			'return "OK|"+mesas.length;' + TAIL;
	}

	/* ---------------- marcas perfil Leonardo Design ---------------- */

	function leonardoMarksScript(o) {
		return BOOT +
			'var doc=app.activeDocument, pt=' + PT_PER_MM + ';' +
			'var capa=null;' +
			'for(var i=0;i<doc.layers.length;i++){if(doc.layers[i].name.toUpperCase()==="MARCAS_REGISTRO"){capa=doc.layers[i];break;}}' +
			'if(!capa){capa=doc.layers.add();capa.name="MARCAS_REGISTRO";}' +
			'capa.locked=false;capa.pageItems.removeAll();capa.zOrder(ZOrderMethod.BRINGTOFRONT);' +
			'var negro=new CMYKColor();negro.cyan=0;negro.magenta=0;negro.yellow=0;negro.black=100;' +
			'var lg=13*pt, ix=11*pt, iy=16*pt, thor=1*pt;' +
			'function barra(x1,y1,x2,y2){var p=capa.pathItems.add();p.setEntirePath([[x1,y1],[x2,y2]]);' +
			'p.filled=false;p.stroked=true;p.strokeColor=negro;p.strokeWidth=thor;}' +
			'function esquina(x,y,sx,sy){barra(x,y,x+sx*lg,y);barra(x,y,x,y+sy*lg);}' +
			'var mesas=[];' +
			(o.allBoards
				? 'for(var m=0;m<doc.artboards.length;m++){mesas.push(doc.artboards[m]);}'
				: 'mesas.push(doc.artboards[doc.artboards.getActiveArtboardIndex()]);') +
			'for(var k=0;k<mesas.length;k++){var r=mesas[k].artboardRect;' +
			'var L=r[0],T=r[1],R=r[2],B=r[3];' +
			// Siempre inicia desde abajo: abajo-izq, abajo-der, arriba-der, arriba-izq.
			'esquina(L+ix,B+iy,1,1);esquina(R-ix,B+iy,-1,1);esquina(R-ix,T-iy,-1,-1);esquina(L+ix,T-iy,1,-1);' +
			'}' +
			'return "OK|"+mesas.length;' + TAIL;
	}

	/* ---------------- cama de trabajo ---------------- */

	function bedScript(o) {
		return BOOT +
			'var doc=app.activeDocument, pt=' + PT_PER_MM + ';' +
			'var w=' + q(o.width) + '*pt, h=' + q(o.height) + '*pt;' +
			'var paso=' + q(o.gridStep) + '*pt;' +
			'var capaDiseno=doc.activeLayer;' +
			'var ab=doc.artboards[doc.artboards.getActiveArtboardIndex()];' +
			'var r0=ab.artboardRect;' +
			(typeof o.newBoard === 'boolean' && o.newBoard
				? 'var last=doc.artboards[doc.artboards.length-1].artboardRect;' +
					'ab=doc.artboards.add([last[2]+100*pt,last[1],last[2]+100*pt+w,last[1]-h]);'
				: 'ab.artboardRect=[r0[0],r0[1],r0[0]+w,r0[1]-h];') +
			'ab.name=' + JSON.stringify(String(o.boardName || 'Cama')) + ';' +
			'var abr=ab.artboardRect;' +
			(o.showGrid
				? 'var capa=null;' +
					'for(var i=0;i<doc.layers.length;i++){if(doc.layers[i].name.toUpperCase()==="CUADRICULA_GUIA"){capa=doc.layers[i];break;}}' +
					'if(!capa){capa=doc.layers.add();capa.name="CUADRICULA_GUIA";}' +
					'capa.locked=false;capa.pageItems.removeAll();capa.zOrder(ZOrderMethod.SENDBACK);' +
					'var gris=new CMYKColor();gris.cyan=0;gris.magenta=0;gris.yellow=0;gris.black=15;' +
					'for(var gx=abr[0]+paso;gx<abr[2];gx+=paso){var lv=capa.pathItems.add();' +
					'lv.setEntirePath([[gx,abr[1]],[gx,abr[3]]]);lv.filled=false;lv.stroked=true;' +
					'lv.strokeColor=gris;lv.strokeWidth=0.3;lv.guides=true;}' +
					'for(var gy=abr[1]-paso;gy>abr[3];gy-=paso){var lh=capa.pathItems.add();' +
					'lh.setEntirePath([[abr[0],gy],[abr[2],gy]]);lh.filled=false;lh.stroked=true;' +
					'lh.strokeColor=gris;lh.strokeWidth=0.3;lh.guides=true;}' +
					'capa.locked=true;'
				: '') +
			'doc.activeLayer=capaDiseno;' +
			(o.center
				? 'try{var sel2=doc.selection;var items=[];' +
					'if(sel2&&sel2.length){for(var s2=0;s2<sel2.length;s2++){var it2=sel2[s2];var b2=null;try{b2=it2.visibleBounds;}catch(eB2){b2=null;}if(!b2){continue;}var cx2=(b2[0]+b2[2])/2,cy2=(b2[1]+b2[3])/2;if(cx2>=r0[0]&&cx2<=r0[2]&&cy2<=r0[1]&&cy2>=r0[3]){items.push(it2);}}}' +
					'if(items.length){var gi=doc.groupItems.add();' +
					'for(var mm=items.length-1;mm>=0;mm--){items[mm].moveToBeginning(gi);}' +
					'var gb=gi.visibleBounds;' +
					'var cgx=gb[0]+(Math.abs(gb[2]-gb[0])/2), cgy=gb[1]-(Math.abs(gb[1]-gb[3])/2);' +
					'gi.translate((abr[0]+w/2)-cgx, (abr[1]-h/2)-cgy);' +
					'for(var d2=gi.pageItems.length-1;d2>=0;d2--){gi.pageItems[d2].moveToBeginning(capaDiseno);}' +
					'gi.remove();}}catch(e9){}'
				: '') +
			'try{ab.artboardRect=[abr[0],abr[1],abr[0]+w,abr[1]-h];}catch(e8){}' +
			'return "OK|1";' + TAIL;
	}


	/* ---------------- siluetas de imagen (contornos) ---------------- */

	function siluetaScript(data) {
		var polys = JSON.stringify(data.polys || []);
		var sils = JSON.stringify(data.sil || []);
		var separar = data.separar ? 'true' : 'false';
		var suave = data.suave ? 'true' : 'false';
		// Con contornos densos el bucle de puntos Bézier bloquea a Illustrator varios
		// segundos; Python ya entregó el contorno suavizado y reducido, así que solo
		// se remata con Bézier cuando quedan pocos puntos.
		var totalPts = 0;
		(data.polys || []).forEach(function (pl) { totalPts += (pl && pl.length) || 0; });
		var suaveCurva = (data.suave && totalPts <= 2500) ? 'true' : 'false';
		var reemplazar = data.reemplazar ? 'true' : 'false';
		var fillColor = data.fillColor || '';
		var fillSils = JSON.stringify(data.fillSil || []);
		var iw = Number(data.iw || 1), ih = Number(data.ih || 1);
		var stroke = Number(data.stroke || 0.2) * PT_PER_MM;
		return '(function(){try{' +
			'if(!app.documents||app.documents.length===0){return "ERR|No hay documento abierto.";}' +
			'var doc=app.activeDocument;var sel=doc.selection;' +
			'if(!sel||!sel.length){return "ERR|Selecciona la imagen en Illustrator.";}' +
			'var b=sel[0].visibleBounds;var l=b[0],t=b[1],r=b[2],bt=b[3];' +
			'var polys=' + polys + ';' +
			'var iw=' + iw + ',ih=' + ih + ';' +
			'var capa=null;for(var i=0;i<doc.layers.length;i++){if(doc.layers[i].name.toUpperCase()==="CORTE"){capa=doc.layers[i];break;}}' +
			'if(!capa){capa=doc.layers.add();capa.name="CORTE";}' +
			'function ponPuntos(pi,arr){if(!arr||!arr.length){return;}if(arr.length>8191){var pasoSub=Math.ceil(arr.length/8000);var red=[];for(var ir=0;ir<arr.length;ir+=pasoSub){red.push(arr[ir]);}arr=red;}if(arr.length<=1000){pi.setEntirePath(arr);}else{for(var ii=0;ii<arr.length;ii++){var pp=pi.pathPoints.add();pp.anchor=arr[ii];pp.leftDirection=arr[ii];pp.rightDirection=arr[ii];pp.pointType=PointType.CORNER;}}}' +
			'if(' + reemplazar + '){for(var kr=capa.pathItems.length-1;kr>=0;kr--){try{var pr=capa.pathItems[kr];var pbr=pr.geometricBounds;if(pbr[0]<=r&&pbr[2]>=l&&pbr[3]<=t&&pbr[1]>=bt){pr.remove();}}catch(eR){}}}' +
			'if(' + reemplazar + '){var capaTinta=null;try{capaTinta=sel[0].layer;}catch(eLt){}' +
			'if(capaTinta){for(var rt=capaTinta.pathItems.length-1;rt>=0;rt--){try{var rti=capaTinta.pathItems[rt];if(rti.name&&rti.name.indexOf("ESCURRIMIENTO")===0){var rtb=rti.geometricBounds;if(!(rtb[0]>r||rtb[2]<l||rtb[1]<bt||rtb[3]>t)){rti.remove();}}}catch(eRt){}}' +
			'for(var rc=capaTinta.compoundPathItems.length-1;rc>=0;rc--){try{var rci=capaTinta.compoundPathItems[rc];if(rci.name&&rci.name.indexOf("ESCURRIMIENTO")===0){var rcb=rci.geometricBounds;if(!(rcb[0]>r||rcb[2]<l||rcb[1]<bt||rcb[3]>t)){rci.remove();}}}catch(eRc){}}}' +
			'}' +
			'var magenta=new CMYKColor();magenta.cyan=0;magenta.magenta=100;magenta.yellow=0;magenta.black=0;' +
			'var made=0;' +
			'for(var k=0;k<polys.length;k++){var pts=polys[k];if(!pts||pts.length<3){continue;}' +
			'var arr=[];for(var p=0;p<pts.length;p++){arr.push([l+(pts[p][0]/iw)*(r-l), t-(pts[p][1]/ih)*(t-bt)]);}' +
			'var pi=capa.pathItems.add();ponPuntos(pi,arr);pi.closed=true;pi.filled=false;pi.stroked=true;pi.strokeWidth=' + stroke + ';pi.strokeColor=magenta;' +
			'if(' + suaveCurva + '){try{var np=pi.pathPoints.length;for(var sj=0;sj<np;sj++){var pj=pi.pathPoints[sj];var pv=pi.pathPoints[(sj+np-1)%np].anchor;var nx=pi.pathPoints[(sj+1)%np].anchor;var kx=(nx[0]-pv[0])*0.1667;var ky=(nx[1]-pv[1])*0.1667;pj.pointType=PointType.SMOOTH;pj.leftDirection=[pj.anchor[0]-kx,pj.anchor[1]-ky];pj.rightDirection=[pj.anchor[0]+kx,pj.anchor[1]+ky];}}catch(eSm){}}' +
			'made++;}' +
			'if(' + JSON.stringify(fillColor) + '!==""){' +
			'var fcs=' + JSON.stringify(fillColor) + ';' +
			'var fR=parseInt(fcs.substr(1,2),16),fG=parseInt(fcs.substr(3,2),16),fB=parseInt(fcs.substr(5,2),16);var fc=new RGBColor();fc.red=fR;fc.green=fG;fc.blue=fB;' +
			'var fsils=' + fillSils + ';' +
			'var capaInk=null;try{capaInk=sel[0].layer;}catch(eLi){}if(!capaInk){capaInk=capa;}' +
			'function aPts(poly){var a=[];for(var q=0;q<poly.length;q++){a.push([l+(poly[q][0]/iw)*(r-l), t-(poly[q][1]/ih)*(t-bt)]);}return a;}' +
			'for(var fi=0;fi<fsils.length;fi++){try{' +
			'var fsi=fsils[fi];var fo=fsi.outer;if(!fo||fo.length<3){continue;}' +
			'var hfs=fsi.holes||[];' +
			'if(hfs.length>0){' +
			'var cpi=capaInk.compoundPathItems.add();' +
			'var po=cpi.pathItems.add();ponPuntos(po,aPts(fo));po.closed=true;po.filled=true;po.fillColor=fc;po.stroked=false;po.evenodd=true;' +
			'for(var fh=0;fh<hfs.length;fh++){var hpoly=hfs[fh];if(!hpoly||hpoly.length<3){continue;}var ph=cpi.pathItems.add();ponPuntos(ph,aPts(hpoly));ph.closed=true;ph.filled=true;ph.fillColor=fc;ph.stroked=false;ph.evenodd=true;}' +
			'cpi.name="ESCURRIMIENTO "+(fi+1);cpi.zOrder(ZOrderMethod.SENDTOBACK);' +
			'}else{' +
			'var pfi=capaInk.pathItems.add();ponPuntos(pfi,aPts(fo));pfi.closed=true;pfi.filled=true;pfi.fillColor=fc;pfi.stroked=false;pfi.name="ESCURRIMIENTO "+(fi+1);pfi.zOrder(ZOrderMethod.SENDTOBACK);' +
			'}' +
			'}catch(eFi){}}' +
			'}' +
			'var sils=' + sils + ';' +
			'if(' + separar + ' && sils.length){' +
			'var capaP=null;for(var ip=0;ip<doc.layers.length;ip++){if(doc.layers[ip].name.toUpperCase()==="PIEZAS"){capaP=doc.layers[ip];break;}}' +
			'if(!capaP){capaP=doc.layers.add();capaP.name="PIEZAS";}' +
			'for(var kk=0;kk<sils.length;kk++){try{' +
			'var so=sils[kk].outer;if(!so||so.length<3){continue;}' +
			'var arr2=[];for(var q=0;q<so.length;q++){arr2.push([l+(so[q][0]/iw)*(r-l), t-(so[q][1]/ih)*(t-bt)]);}' +
			'var cp=capaP.pathItems.add();ponPuntos(cp,arr2);cp.closed=true;cp.filled=false;cp.stroked=false;' +
			'var copia=sel[0].duplicate(capaP,ElementPlacement.PLACEATBEGINNING);' +
			'var gr=capaP.groupItems.add();copia.move(gr,ElementPlacement.PLACEATEND);cp.move(gr,ElementPlacement.PLACEATBEGINNING);' +
			'cp.clipping=true;gr.clipped=true;' +
			'}catch(eSep){}}' +
			'}' +
			'doc.selection=null;' +
			'return "OK|"+made;' +
			'}catch(e){return "ERR|"+(e&&e.message?e.message:e);}})()';
	}

	/* ---------------- archivo de la imagen seleccionada ---------------- */

	function imagenSelScript() {
		return '(function(){try{' +
			'if(!app.documents||app.documents.length===0){return "NONE";}' +
			'var d=app.activeDocument;var s=d.selection;if(!s||!s.length){return "NONE";}' +
			'for(var i=0;i<s.length;i++){var it=s[i];if(it.typename==="PlacedItem"){try{return "FILE|"+it.file.fsName;}catch(e){}}}' +
			'return "NOFILE";' +
			'}catch(e){return "ERR|"+(e&&e.message?e.message:e);}})()';
	}

	/* ---------------- limpiar cortes de la selección ---------------- */

	function limpiarCortesScript() {
		return '(function(){try{' +
			'if(!app.documents||app.documents.length===0){return "ERR|No hay documento abierto.";}' +
			'var doc=app.activeDocument;var sel=doc.selection;' +
			'if(!sel||!sel.length){return "ERR|Selecciona los objetos cuyos cortes quieres limpiar.";}' +
			'var u=null;' +
			'for(var s=0;s<sel.length;s++){var b=sel[s].visibleBounds;if(!u){u=[b[0],b[1],b[2],b[3]];}else{if(b[0]<u[0])u[0]=b[0];if(b[1]>u[1])u[1]=b[1];if(b[2]>u[2])u[2]=b[2];if(b[3]<u[3])u[3]=b[3];}}' +
			'var capa=null;for(var i=0;i<doc.layers.length;i++){if(doc.layers[i].name.toUpperCase()==="CORTE"){capa=doc.layers[i];break;}}' +
			'if(!capa){return "OK|0";}' +
			'capa.locked=false;' +
			'var quitar=[];' +
			'for(var k=0;k<capa.pathItems.length;k++){var p=capa.pathItems[k];var pb=p.geometricBounds;' +
			'if(pb[0]<=u[2]&&pb[2]>=u[0]&&pb[3]<=u[1]&&pb[1]>=u[3]){quitar.push(p);}}' +
			'for(var q=quitar.length-1;q>=0;q--){try{quitar[q].remove();}catch(e1){}}' +
			'try{doc.selection=null;}catch(eSel){}' +
			'return "OK|"+quitar.length;' +
			'}catch(e){return "ERR|"+(e&&e.message?e.message:e);}})()';
	}

	/* ---------------- inspección de capas / mesas ---------------- */

	function inspectScript() {
		return '(function(){try{' +
			'if(!app.documents||app.documents.length===0){return "NODOC";}' +
			'var d=app.activeDocument;' +
			'var L=["META",d.name,d.artboards.length,d.artboards.getActiveArtboardIndex(),Folder.myDocuments.fsName];' +
			'var idx=0;' +
			'function walk(c,lvl){for(var i=0;i<c.layers.length;i++){var l=c.layers[i];' +
			'L.push([idx,lvl,l.name,l.locked?1:0].join("|"));idx++;' +
			'if(l.layers.length>0){walk(l,lvl+1);}}}' +
			'walk(d,0);' +
			'return L.join("\\n");' +
			'}catch(e){return "ERR|"+(e&&e.message?e.message:e);}})()';
	}

	function parseInspect(raw) {
		var text = String(raw == null ? '' : raw).trim();
		if (!text || text === 'NODOC' || text.indexOf('ERR|') === 0) {
			return null;
		}
		var lines = text.split('\n');
		if (lines[0] !== 'META') {
			return null;
		}
		var layers = [];
		for (var i = 5; i < lines.length; i++) {
			if (!lines[i]) { continue; }
			var f = lines[i].split('|');
			var depth = parseInt(f[1], 10) || 0;
			var pad = '';
			for (var d = 0; d < depth; d++) { pad += '   '; }
			layers.push({
				index: parseInt(f[0], 10),
				depth: depth,
				name: f[2] || ('Capa ' + f[0]),
				label: pad + (depth > 0 ? '» ' : '') + (f[2] || ('Capa ' + f[0])),
				locked: f[3] === '1'
			});
		}
		return {
			docName: lines[1],
			artboards: parseInt(lines[2], 10) || 1,
			active: parseInt(lines[3], 10) || 0,
			docsFolder: lines[4] || '',
			layers: layers
		};
	}
	/* ---------------- abrir un SVG en Illustrator ---------------- */

	function openSvgScript(svgPath) {
		var ruta = String(svgPath).replace(/\//g, '\\');
		return '(function(){try{' +
			'var f=new File(' + JSON.stringify(ruta) + ');' +
			'if(!f.exists){return "ERR|No se encontró el SVG convertido.";}' +
			'var d=app.open(f);' +
			'try{app.executeMenuCommand("selectall");}catch(e1){' +
			'for(var i=0;i<d.pageItems.length;i++){try{d.pageItems[i].selected=true;}catch(e2){}}' +
			'}' +
			'return "OK|"+d.name;' +
			'}catch(e){return "ERR|"+(e&&e.message?e.message:e);}})()';
	}

	/* ---------------- redimensionar la mesa ---------------- */

	function resizeBoardScript(wmm, hmm) {
		var src = [];
		src.push('var doc=app.activeDocument, pt=' + PT_PER_MM + ';');
		src.push('var active=doc.artboards.getActiveArtboardIndex();var ab=doc.artboards[active];var r=ab.artboardRect;');
		src.push('var w=' + q(wmm) + '*pt, h=' + q(hmm) + '*pt;');
		src.push('var oldL=r[0],oldT=r[1],oldR=r[2],oldB=r[3];');
		// Si la mesa activa se encima con otra, no se mueve arte: solo se redimensiona.
		src.push('var solapa=false;for(var ai=0;ai<doc.artboards.length;ai++){if(ai===active){continue;}var ar=doc.artboards[ai].artboardRect;if(!(ar[2]<=oldL||ar[0]>=oldR||ar[1]<=oldB||ar[3]>=oldT)){solapa=true;break;}}');
		src.push('if(!solapa){');
		src.push('var items=[];');
		src.push('for(var li=0;li<doc.layers.length;li++){var L=doc.layers[li];if(L.locked||!L.visible){continue;}if(String(L.name).toUpperCase()==="CUADRICULA_GUIA"){continue;}');
		src.push('var its=L.pageItems;for(var ii=0;ii<its.length;ii++){var it=its[ii];if(it.hidden){continue;}try{if(it.guides){continue;}}catch(eG){}if(!it.parent||it.parent.typename!=="Layer"){continue;}');
		src.push('var b=null;try{b=it.visibleBounds;}catch(eB){b=null;}if(!b){continue;}var cx=(b[0]+b[2])/2,cy=(b[1]+b[3])/2;if(cx>=oldL&&cx<=oldR&&cy<=oldT&&cy>=oldB){items.push(it);}}}');
		src.push('if(items.length){var minX=1e9,minY=1e9,maxX=-1e9,maxY=-1e9;for(var k=0;k<items.length;k++){try{var bb=items[k].visibleBounds;if(bb[0]<minX){minX=bb[0];}if(bb[1]>maxY){maxY=bb[1];}if(bb[2]>maxX){maxX=bb[2];}if(bb[3]<minY){minY=bb[3];}}catch(eU){}}');
		src.push('var ncx=oldL+w/2,ncy=oldT-h/2;var dx=ncx-(minX+maxX)/2,dy=ncy-(minY+maxY)/2;for(var m=0;m<items.length;m++){try{items[m].translate(dx,dy);}catch(eT){}}');
		src.push('}');
		src.push('}');
		src.push('ab.artboardRect=[oldL,oldT,oldL+w,oldT-h];');
		src.push('return "OK|1";');
		return BOOT + src.join('') + TAIL;
	}

	/* ---------------- corte snake ---------------- */

	function snakeScript(o) {
		return BOOT +
			'var doc=app.activeDocument, pt=' + PT_PER_MM + ';' +
			'var sel=doc.selection;if(!sel||!sel.length){return "ERR|Selecciona las columnas de circulos.";}' +
			'var cutColor=new RGBColor();cutColor.red=255;cutColor.green=0;cutColor.blue=0;' +
			'var raw=[];' +
			'function collect(it){' +
			'if(it.typename==="GroupItem"){' +
			'if(it.clipped){for(var i=0;i<it.pageItems.length;i++){if(it.pageItems[i].clipping){raw.push(it.pageItems[i].geometricBounds);return;}}}' +
			'else{for(var j=0;j<it.pageItems.length;j++){collect(it.pageItems[j]);}}' +
			'}else if(it.typename==="CompoundPathItem"){for(var k=0;k<it.pathItems.length;k++){raw.push(it.pathItems[k].geometricBounds);}}' +
			'else if(it.typename==="PathItem"){if(it.filled||it.stroked||it.clipping){raw.push(it.geometricBounds);}}' +
			'else if(it.typename==="PlacedItem"||it.typename==="RasterItem"){raw.push(it.geometricBounds);}}' +
			'for(var s0=0;s0<sel.length;s0++){collect(sel[s0]);}' +
			'if(!raw.length){return "ERR|No se detectaron circulos en la seleccion.";}' +
			'var circles=[];' +
			'for(var i2=0;i2<raw.length;i2++){var bb=raw[i2];var ww=bb[2]-bb[0],hh=bb[1]-bb[3];' +
			'if(ww<1||hh<1){continue;}' +
			'circles.push({cx:bb[0]+ww/2,cy:bb[1]-hh/2,r:Math.max(ww,hh)/2});}' +
			'var horiz=' + (o.orient==='horizontal' ? 'true' : 'false') + ';' +
			'for(var h0=0;h0<circles.length;h0++){var c0=circles[h0];c0.ax=horiz?c0.cy:c0.cx;c0.ay=horiz?c0.cx:c0.cy;}' +
			'circles.sort(function(a,b9){return horiz?(b9.ax-a.ax):(a.ax-b9.ax);});' +
			'var cols=[];' +
			'for(var c1=0;c1<circles.length;c1++){var cc=circles[c1];var placed=false;' +
			'for(var ci=0;ci<cols.length;ci++){if(Math.abs(cc.ax-cols[ci][0].ax)<cc.r*0.8){cols[ci].push(cc);placed=true;break;}}' +
			'if(!placed){cols.push([cc]);}}' +
			'for(var c2=0;c2<cols.length;c2++){cols[c2].sort(function(a,b8){return horiz?(a.ay-b8.ay):(b8.ay-a.ay);});}' +
			'var cutLayer=null;for(var lx=0;lx<doc.layers.length;lx++){if(doc.layers[lx].name==="Snake_Cut_Contorno"){cutLayer=doc.layers[lx];break;}}' +
			'if(cutLayer){try{cutLayer.locked=false;cutLayer.visible=true;cutLayer.remove();}catch(eLy){}}' +
			'cutLayer=doc.layers.add();cutLayer.name="Snake_Cut_Contorno";' +
			'function appendArc(pathItem,cx,cy,R,startAng,endAng,reuseFirst){' +
			'var total=endAng-startAng;' +
			'var steps=Math.max(1,Math.ceil(Math.abs(total)/(Math.PI/2)));' +
			'var stepAng=total/steps;' +
			'var kk=(4/3)*Math.tan(stepAng/4);' +
			'for(var st=0;st<=steps;st++){' +
			'var ang=startAng+st*stepAng;' +
			'var cosA=Math.cos(ang),sinA=Math.sin(ang);' +
			'var px=cx+R*cosA,py=cy+R*sinA;' +
			'var tx=-sinA*R*kk,ty=cosA*R*kk;' +
			'var np;' +
			'if(st===0&&reuseFirst){np=pathItem.pathPoints[pathItem.pathPoints.length-1];}' +
			'else{np=pathItem.pathPoints.add();np.anchor=[px,py];np.pointType=PointType.SMOOTH;if(st===0){np.leftDirection=[px,py];}}' +
			'if(st>0){np.leftDirection=[px-tx,py-ty];}' +
			'if(st<steps){np.rightDirection=[px+tx,py+ty];}else{np.rightDirection=[px,py];}' +
			'}}' +
			'function ang(a9){return -a9;}' +
			'var bleed=' + q(o.bleed) + '*pt;' +
			'var strokeW=' + q(o.stroke) + '*pt;' +
			'var made=0;' +
			'for(var colIdx=0;colIdx<cols.length;colIdx++){' +
			'var col=cols[colIdx];' +
			'var colGroup=cutLayer.groupItems.add();colGroup.name="Columna_Snake_"+(colIdx+1);' +
			// Ida: medias lunas alternadas. Si split=true se entrega como dos
			// trazos separados (ida y regreso); si no, se unen en un trazo cerrado.
			'var pth=colGroup.pathItems.add();pth.filled=false;pth.stroked=true;' +
			'pth.strokeWidth=strokeW;pth.strokeColor=cutColor;' +
			'var firstArc=true;' +
			'for(var i3=0;i3<col.length;i3++){' +
			'var c3=col[i3];var R3=c3.r+bleed;var aS3,aE3;' +
			'if(horiz){if(i3%2===0){aS3=Math.PI;aE3=2*Math.PI;}else{aS3=Math.PI;aE3=0;}}' +
			'else{if(i3%2===0){aS3=-Math.PI/2;aE3=Math.PI/2;}else{aS3=-Math.PI/2;aE3=-3*Math.PI/2;}}' +
			'appendArc(pth,c3.cx,c3.cy,R3,ang(aS3),ang(aE3),!firstArc);firstArc=false;' +
			'}' +
			(o.split
				? 'pth.closed=false;' +
					'var pthR=colGroup.pathItems.add();pthR.filled=false;pthR.stroked=true;' +
					'pthR.strokeWidth=strokeW;pthR.strokeColor=cutColor;' +
					'var firstBack=true;' +
					'for(var i4=col.length-1;i4>=0;i4--){' +
					'var c4b=col[i4];var R4b=c4b.r+bleed;var aS4b,aE4b;' +
					'if(horiz){if(i4%2===0){aS4b=0;aE4b=Math.PI;}else{aS4b=0;aE4b=-Math.PI;}}' +
					'else{if(i4%2===0){aS4b=Math.PI/2;aE4b=3*Math.PI/2;}else{aS4b=Math.PI/2;aE4b=-Math.PI/2;}}' +
					'appendArc(pthR,c4b.cx,c4b.cy,R4b,ang(aS4b),ang(aE4b),!firstBack);firstBack=false;' +
					'}' +
					'pthR.closed=false;made+=2;'
				: 'for(var i4=col.length-1;i4>=0;i4--){' +
					'var c4=col[i4];var R4=c4.r+bleed;var aS4,aE4;' +
					'if(horiz){if(i4%2===0){aS4=0;aE4=Math.PI;}else{aS4=0;aE4=-Math.PI;}}' +
					'else{if(i4%2===0){aS4=Math.PI/2;aE4=3*Math.PI/2;}else{aS4=Math.PI/2;aE4=-Math.PI/2;}}' +
					'appendArc(pth,c4.cx,c4.cy,R4,ang(aS4),ang(aE4),true);' +
					'}' +
					'if(pth.pathPoints.length>2){var fp=pth.pathPoints[0];var lp=pth.pathPoints[pth.pathPoints.length-1];' +
					'fp.leftDirection=lp.leftDirection;lp.remove();}' +
					'pth.closed=true;made++;') +
			'}' +
			'app.redraw();' +
			'if(doc.selection&&doc.selection.length){ }' +
			'return "OK|"+made+"|"+cols.length;' + TAIL;
	}

	/* ---------------- contorno de recorte ---------------- */

	function contourScript(o) {
		var col = o.color || [200, 40, 160];
		var inkCol = o.inkColor || [255, 255, 255];
		return BOOT + GUARD +
			'var m=' + q(o.margin) + '*pt;' +
			'var rad=' + q(o.radius) + '*pt;' +
			'var ink=' + q(o.ink || 0) + '*pt;' +
			'var tipo=' + JSON.stringify(String(o.type || 'auto')) + ';' +
			'var capa=doc.activeLayer;' +
			(o.useLayer
				? 'var encontrada=null;' +
					'for(var i0=0;i0<doc.layers.length;i0++){if(doc.layers[i0].name.toUpperCase()==="CORTE"){encontrada=doc.layers[i0];break;}}' +
					'if(encontrada){capa=encontrada;}else{capa=doc.layers.add();capa.name="CORTE";}'
				: '') +
			'var col=new RGBColor();col.red=' + col[0] + ';col.green=' + col[1] + ';col.blue=' + col[2] + ';' +
			'var colInk=new RGBColor();colInk.red=' + inkCol[0] + ';colInk.green=' + inkCol[1] + ';colInk.blue=' + inkCol[2] + ';' +
			'function forma(x,y,w,hg,tf,e){var mm=m+e;if(tf==="rectangulo"){return capa.pathItems.rectangle(y+mm,x-mm,w+2*mm,hg+2*mm);}' +
			'if(tf==="redondeado"){return capa.pathItems.roundedRectangle(y+mm,x-mm,w+2*mm,hg+2*mm,Math.min(rad,(w+2*mm)/2),Math.min(rad,(hg+2*mm)/2));}' +
			'var d=Math.max(w,hg)+2*mm;var cx=x+w/2,cy=y-hg/2;return capa.pathItems.ellipse(cy+d/2,cx-d/2,d,d);}' +
			'var items=[];for(var i1=0;i1<sel.length;i1++){items.push(sel[i1]);}' +
			'var made=0;' +
			'for(var k=0;k<items.length;k++){try{' +
			'var it=items[k];var b=it.visibleBounds;var x=b[0],y=b[1],w=b[2]-b[0],hg=b[1]-b[3];' +
			'var tf=tipo;' +
			'if(tf==="auto"){var pr=(hg!==0)?(w/hg):1;tf=(pr>=0.95&&pr<=1.05)?"circulo":"redondeado";}' +
			'var g=null;' +
			(o.group ? 'g=doc.groupItems.add();g.name="Sticker "+(k+1);' : '') +
			'if(ink>0){var pi=forma(x,y,w,hg,tf,ink);pi.filled=true;pi.stroked=false;pi.fillColor=colInk;if(g){pi.moveToBeginning(g);}else{pi.zOrder(ZOrderMethod.SENDTOBACK);}}' +
			'var p=forma(x,y,w,hg,tf,0);' +
			'p.filled=false;p.stroked=true;p.strokeColor=col;p.strokeWidth=1;' +
			'if(g){it.moveToBeginning(g);p.moveToBeginning(g);}' +
			'made++;}catch(e1){}}' +
			'doc.selection=null;' +
			'return "OK|"+made;' + TAIL;
	}

	/* ---------------- recorte circular ---------------- */

	function circleCropScript(o) {
		return BOOT + GUARD +
			'var m=' + q(o.margin) + '*pt;' +
			'var capa=doc.activeLayer;' +
			'var items=[];for(var i0=0;i0<sel.length;i0++){items.push(sel[i0]);}' +
			'var made=0;' +
			'for(var k=0;k<items.length;k++){try{' +
			'var it=items[k];var b=it.visibleBounds;var w=b[2]-b[0],hg=b[1]-b[3];' +
			'var d=Math.min(w,hg)+2*m;if(d<=0){continue;}' +
			'var cx=b[0]+w/2,cy=b[1]-hg/2;' +
			'var circ=capa.pathItems.ellipse(cy+d/2,cx-d/2,d,d);' +
			'circ.filled=false;circ.stroked=false;' +
			'var g=doc.groupItems.add();' +
			'it.moveToBeginning(g);' +
			'circ.moveToBeginning(g);' +
			'g.clipped=true;' +
			'g.name="Recorte circular "+(k+1);' +
			'made++;}catch(e1){}}' +
			'doc.selection=null;' +
			'return "OK|"+made;' + TAIL;
	}
	/* ---------------- miniatura de la selección para la vista previa ---------------- */

	function previewScript(pngPath) {
		var ruta = String(pngPath).replace(/\\/g, '/');
		return '(function(){try{' +
			'if(!app.documents||app.documents.length===0){return "NOP";}' +
			'var d=app.activeDocument;var s=d.selection;' +
			'if(!s||!s.length){return "NOP";}' +
			'var u=null;' +
			'for(var i=0;i<s.length;i++){try{var b=s[i].visibleBounds;if(!b){continue;}if(!u){u=[b[0],b[1],b[2],b[3]];}else{if(b[0]<u[0]){u[0]=b[0];}if(b[1]>u[1]){u[1]=b[1];}if(b[2]>u[2]){u[2]=b[2];}if(b[3]<u[3]){u[3]=b[3];}}}catch(eB){}}' +
			'if(!u||u[2]-u[0]<=0.01||u[1]-u[3]<=0.01){return "NOP";}' +
			'var ab=d.artboards[d.artboards.getActiveArtboardIndex()].artboardRect;' +
			'var f=new File(' + JSON.stringify(ruta) + ');' +
			'if(f.exists){try{f.remove();}catch(eF){}}' +
			'var op=new ImageCaptureOptions();op.antiAliasing=true;op.resolution=72;op.matte=false;' +
			'try{op.transparency=true;}catch(eT){}' +
			'try{op.artBoardClipping=false;}catch(eC){}' +
			'd.imageCapture(f,[u[0],u[1],u[2],u[3]],op);' +
			'if(!f.exists){return "ERR|No se pudo capturar la vista previa.";}' +
			'var pt=72/25.4;' +
			'var rx=(u[0]-ab[0])/pt,ry=(ab[1]-u[1])/pt,rw=(u[2]-u[0])/pt,rh=(u[1]-u[3])/pt;' +
			'return "OK|"+rx+","+ry+","+rw+","+rh;' +
			'}catch(e){return "ERR|"+(e&&e.message?e.message:e);}})()';
	}

	var api = {
		infoScript: infoScript,
		parseInfo: parseInfo,
		applyScript: applyScript,
		parseApply: parseApply,
		centerScript: centerScript,
		scaleScript: scaleScript,
		mirrorScript: mirrorScript,
		resizeScript: resizeScript,
		frameScript: frameScript,
		guidesScript: guidesScript,
		meshScript: meshScript,
		marksScript: marksScript,
		bedScript: bedScript,
		resizeBoardScript: resizeBoardScript,
		openSvgScript: openSvgScript,
		inspectScript: inspectScript,
		parseInspect: parseInspect,
		snakeScript: snakeScript,
		siluetaScript: siluetaScript,
		previewScript: previewScript,
		limpiarCortesScript: limpiarCortesScript,
		imagenSelScript: imagenSelScript,
		contourScript: contourScript,
		circleCropScript: circleCropScript,
		PT_PER_MM: PT_PER_MM
	};

	global.Host = api;

	if (typeof module !== 'undefined' && module.exports) {
		module.exports = api;
	}
})(typeof window !== 'undefined' ? window : globalThis);
