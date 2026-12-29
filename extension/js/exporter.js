/*
 * Exportador PRO para el panel: exporta UNA mesa por llamada (PNG de impresión y/o SVG de corte).
 * El panel encadena las mesas para poder mostrar progreso y permitir cancelar.
 */
(function (global) {
	'use strict';

	function json(v) { return JSON.stringify(v); }

	function oneBoardScript(cfg, mIndex) {
		var c = json(cfg);
		return `(function(){try{
var cfg=${c};
var mIndex=${Number(mIndex)};
var docOriginal=app.activeDocument;
var layers=[];
function recorrer(cont){for(var i=0;i<cont.layers.length;i++){var L=cont.layers[i];layers.push(L);if(L.layers.length>0){recorrer(L);}}}
recorrer(docOriginal);
var todas=(cfg.mode==="all");
var capaImp=layers[cfg.printLayer];
var capaCorte=layers[cfg.cutLayer];
if(!todas){
if(!capaImp||!capaCorte){return "ERR|No se encontraron las capas seleccionadas.";}
if(cfg.printLayer===cfg.cutLayer){return "ERR|La capa de impresion y la de corte no pueden ser la misma.";}
}
var capaReg=null;
if(cfg.regLayer>=0&&cfg.regLayer<layers.length){capaReg=layers[cfg.regLayer];}
if(cfg.includeReg&&capaReg){ }
var estado=[];
for(var ec=0;ec<layers.length;ec++){estado.push({capa:layers[ec],visible:layers[ec].visible,locked:layers[ec].locked});}
var mesa=docOriginal.artboards[mIndex];
docOriginal.artboards.setActiveArtboardIndex(mIndex);
var artRect0=mesa.artboardRect;
var coordsMesa=mesa.artboardRect;
var wMesa=Math.abs(coordsMesa[2]-coordsMesa[0]);
var hMesa=Math.abs(coordsMesa[1]-coordsMesa[3]);
try{
 var ubc=docOriginal.visibleBounds;
 if(ubc){
  var zx0=Math.min(coordsMesa[0],ubc[0]), zy1=Math.max(coordsMesa[1],ubc[1]), zx1=Math.max(coordsMesa[2],ubc[2]), zy0=Math.min(coordsMesa[3],ubc[3]);
  if(zx0<coordsMesa[0]-0.01||zy1>coordsMesa[1]+0.01||zx1>coordsMesa[2]+0.01||zy0<coordsMesa[3]-0.01){
   var zpad=2.83465;
   coordsMesa=[zx0-zpad,zy1+zpad,zx1+zpad,zy0-zpad];
   wMesa=Math.abs(coordsMesa[2]-coordsMesa[0]); hMesa=Math.abs(coordsMesa[1]-coordsMesa[3]);
  }
 }
}catch(eUb){}
var base=cfg.baseName||"export";
var sufijo=base;
if(cfg.multi){var nn=(mIndex+1).toString();if(nn.length<2){nn="0"+nn;}sufijo="Mesa"+nn+"_"+base;}
var carpeta=Folder(cfg.folder);
if(!carpeta.exists){return "ERR|La carpeta de destino no existe: "+cfg.folder;}
var filePNG=new File(carpeta.fsName+"/"+sufijo+"_IMPRESION.png");
var fileSVG=new File(carpeta.fsName+"/"+sufijo+"_CORTE.svg");
var hechoPNG=false, hechoSVG=false;
if(!cfg.overwrite && ((cfg.png&&filePNG.exists)||(cfg.svg&&fileSVG.exists))){return "ERR|El archivo ya existe ("+sufijo+"). Activa Sobrescribir o cambia el nombre base.";}
if(cfg.png){
 function mostrar(capa){capa.visible=true;capa.locked=false;for(var k=0;k<capa.layers.length;k++){mostrar(capa.layers[k]);}for(var j=0;j<capa.pageItems.length;j++){try{capa.pageItems[j].hidden=false;capa.pageItems[j].locked=false;}catch(e){}}}
 if(!todas){
 for(var i=0;i<layers.length;i++){layers[i].locked=false;layers[i].visible=false;}
 mostrar(capaImp);
 var padre=capaImp.parent;
 while(padre&&padre.typename==="Layer"){padre.visible=true;padre=padre.parent;}
 }
 app.redraw();
 var op=new ImageCaptureOptions();
 op.antiAliasing=true;op.resolution=cfg.dpi;
 if(cfg.fondo==="transparent"){op.matte=false;}else{op.matte=true;var col=new RGBColor();if(cfg.fondo==="white"){col.red=255;col.green=255;col.blue=255;}else{col.red=0;col.green=0;col.blue=0;}op.matteColor=col;}
 docOriginal.imageCapture(filePNG,coordsMesa,op);
 hechoPNG=filePNG.exists;
}
var errorSvg=""; var svgInfo=""; var svgOptFallos=[];
if(cfg.svg){
 try{
 docOriginal.selection=null;
 for(var lk=0;lk<layers.length;lk++){layers[lk].locked=false;}
 var docTemporal=app.documents.add(docOriginal.documentColorSpace,wMesa,hMesa,1);
 app.activeDocument=docOriginal;
 docTemporal.artboards[0].artboardRect=coordsMesa;
 function enMesa(ob,mb){return !(ob[0]>mb[2]||ob[2]<mb[0]||ob[1]<mb[3]||ob[3]>mb[1]);}
  // Preservar capas y grupos del documento: cada capa/grupo original se
  // reconstruye en el documento temporal (y luego pasa como <g> al SVG).
  function clonarItem(objeto,padre,capa){
   var tn=objeto.typename;
   if(tn==="GroupItem"){
    var gr=padre.groupItems.add();try{gr.name=objeto.name;}catch(eGr){}
    for(var g=0;g<objeto.pageItems.length;g++){clonarItem(objeto.pageItems[g],gr,capa);}
   }else if(tn==="PathItem"||tn==="CompoundPathItem"||tn==="TextFrame"){
    try{var bb=objeto.visibleBounds;if(enMesa(bb,coordsMesa)){var cl=objeto.duplicate(capa,ElementPlacement.PLACEATBEGINNING);try{cl.left=bb[0];cl.top=bb[1];}catch(ePos){}if(padre!==capa){try{cl.move(padre,ElementPlacement.PLACEATEND);}catch(eMv){}}}}catch(e){}
   }
  }
  function clonarSublayers(layer,padre,capa){
   for(var l=0;l<layer.layers.length;l++){
    var sl=layer.layers[l];
    var sg=padre.groupItems.add();try{sg.name=sl.name;}catch(eSl){}
    for(var q=0;q<sl.pageItems.length;q++){clonarItem(sl.pageItems[q],sg,capa);}
    clonarSublayers(sl,sg,capa);
   }
  }
  function clonarCapa(capa){
   var nueva=docTemporal.layers.add();try{nueva.name=capa.name;}catch(eCn){}
   for(var p=0;p<capa.pageItems.length;p++){clonarItem(capa.pageItems[p],nueva,nueva);}
   clonarSublayers(capa,nueva,nueva);
   return nueva;
  }
  var capaBaseDocTemp=docTemporal.activeLayer;
  if(todas){for(var tl=docOriginal.layers.length-1;tl>=0;tl--){clonarCapa(docOriginal.layers[tl]);}}
  else {clonarCapa(capaCorte); if(cfg.includeReg&&capaReg){clonarCapa(capaReg);}}
  try{if(capaBaseDocTemp.pageItems.length===0&&docTemporal.layers.length>1){capaBaseDocTemp.remove();}}catch(eBase){}
 var ajY=0; var dbgTxt='';
  try{ var ubT=docTemporal.visibleBounds; dbgTxt='ub0='+ubT.join(';'); if(ubT[1]<=coordsMesa[3]+1 && (ubT[1]-ubT[3])>1){ var hMt=coordsMesa[1]-coordsMesa[3]; for(var zm=0; zm<docTemporal.pageItems.length; zm++){ var zmi=docTemporal.pageItems[zm]; if(zmi.parent&&zmi.parent.typename==="Layer"){ try{ zmi.top += hMt; }catch(eZm){} } } ajY=hMt; } }catch(eUb){}
 try{ var ubD=docTemporal.visibleBounds; dbgTxt+=' ub='+ubD.join(';')+' ab='+coordsMesa.join(';')+' aj='+ajY+' items='+docTemporal.pageItems.length+' pngFlag='+cfg.png+' dpi='+cfg.dpi; }catch(eDb){}
  if(docTemporal.pageItems.length>0){
   function limpiar(doc){
   for(var l2=0;l2<doc.layers.length;l2++){doc.layers[l2].locked=false;doc.layers[l2].visible=true;var its=doc.layers[l2].pageItems;for(var li=0;li<its.length;li++){its[li].locked=false;its[li].hidden=false;}}
   var tfs=doc.textFrames;for(var tf=tfs.length-1;tf>=0;tf--){try{tfs[tf].createOutline();}catch(e){}}
   doc.selection=null;var allItems=doc.pageItems;
   if(allItems.length>0){var sel=[];for(var si=0;si<allItems.length;si++){sel.push(allItems[si]);}doc.selection=sel;try{app.executeMenuCommand("Expand");}catch(e){}doc.selection=null;}
   var items=doc.pageItems;
   for(var it2=0;it2<items.length;it2++){var item=items[it2];if(item.typename==="PathItem"||item.typename==="CompoundPathItem"){var fill=item.fillColor;var stroke=item.strokeColor;var sw=item.strokeWidth||0;if(fill&&sw===0){try{item.strokeColor=fill;item.strokeWidth=0.5;}catch(e){var gray=new GrayColor();gray.gray=0;item.strokeColor=gray;item.strokeWidth=0.5;}}try{item.fillColor=null;}catch(e){}}}
   var quitar=[];for(var q=0;q<doc.pageItems.length;q++){var qi=doc.pageItems[q];if(qi.typename==="PathItem"||qi.typename==="CompoundPathItem"){var hs=(qi.strokeWidth>0&&qi.strokeColor);var hf=(qi.fillColor);if(!hs&&!hf){quitar.push(qi);}}}
   for(var qr=0;qr<quitar.length;qr++){try{quitar[qr].remove();}catch(e){}}
   var grps=doc.groupItems;for(var gi=grps.length-1;gi>=0;gi--){var gr=grps[gi];if(gr.clippingMask){var chs=gr.pageItems;var lista=[];for(var ch=0;ch<chs.length;ch++){lista.push(chs[ch]);}for(var ch2=0;ch2<lista.length;ch2++){lista[ch2].move(gr,ElementPlacement.PLACEATEND);}gr.remove();}}
   doc.selection=null;var all=doc.pageItems;
   if(all.length>0){var sa=[];for(var s3=0;s3<all.length;s3++){sa.push(all[s3]);}doc.selection=sa;try{new FlattenTransparencyOptions();}catch(e){}doc.selection=null;}
   var syms=doc.symbolItems;for(var sy=syms.length-1;sy>=0;sy--){try{syms[sy].breakLink();}catch(e){}}
   doc.selection=null;var allEff=doc.pageItems;
   if(allEff.length>0){var se=[];for(var e4=0;e4<allEff.length;e4++){se.push(allEff[e4]);}doc.selection=se;try{app.executeMenuCommand("Clear Effects");}catch(e){}doc.selection=null;}
   var ocultos=[];for(var h=0;h<doc.pageItems.length;h++){var hid=doc.pageItems[h];if(hid.hidden){ocultos.push(hid);}hid.locked=false;}
   for(var hr=0;hr<ocultos.length;hr++){try{ocultos[hr].remove();}catch(e){}}
   var rasters=doc.rasterItems;for(var ras=rasters.length-1;ras>=0;ras--){try{rasters[ras].remove();}catch(e){}}
   var cps=doc.compoundPathItems;for(var cp=cps.length-1;cp>=0;cp--){if(cps[cp].pathItems.length===0){try{cps[cp].remove();}catch(e){}}}
   var cambio=true;while(cambio){cambio=false;var gs=doc.groupItems;for(var gv=gs.length-1;gv>=0;gv--){if(gs[gv].pageItems.length===0){try{gs[gv].remove();cambio=true;}catch(e){}}}}
   var paths=doc.pathItems;for(var pp=paths.length-1;pp>=0;pp--){if(paths[pp].pathPoints.length<2){try{paths[pp].remove();}catch(e){}}}
   var defStyle=doc.graphicStyles[0];if(defStyle){for(var st=0;st<doc.pageItems.length;st++){try{doc.pageItems[st].graphicStyle=defStyle;}catch(e){}}}
  }
   app.activeDocument=docTemporal;
   limpiar(docTemporal);
   for(var lv=docTemporal.layers.length-1;lv>=0;lv--){try{var lyv=docTemporal.layers[lv];if(lyv.pageItems.length===0&&docTemporal.layers.length>1){lyv.remove();}}catch(eLv){}}
   try{
   var ubE=docTemporal.visibleBounds;
   dbgTxt+=" ubPost="+ubE.join(";");
   var hM2=coordsMesa[1]-coordsMesa[3];
   var dz=0;
   if(ubE[1]<=coordsMesa[3]+1){ dz=hM2; } else if(ubE[3]>=coordsMesa[1]-1){ dz=-hM2; }
   if(dz!==0){
     for(var zz2=0; zz2<docTemporal.pageItems.length; zz2++){
       var zi2=docTemporal.pageItems[zz2];
       if(zi2.parent && zi2.parent.typename==="Layer"){ try{ zi2.top += dz; }catch(eZ2){} }
     }
     dbgTxt+=" dzPost="+dz;
   }
   try{ var ubF=docTemporal.visibleBounds; dbgTxt+=" ubFinal="+ubF.join(";"); }catch(eUF){}
  }catch(eUb2){}
  try{
   var dCapX=artRect0[0]-coordsMesa[0], dCapY=artRect0[1]-coordsMesa[1];
   if(Math.abs(dCapX)>0.001||Math.abs(dCapY)>0.001){
     for(var zc=0; zc<docTemporal.pageItems.length; zc++){
       var zci=docTemporal.pageItems[zc];
       try{ if(zci.parent && zci.parent.typename==="Layer"){ zci.translate(dCapX, dCapY); } }catch(eZc){}
     }
     dbgTxt+=" capShift="+dCapX+","+dCapY;
   }
  }catch(eCap){}
  var opt=new ExportOptionsSVG();
  try{opt.embedRasterImages=false;}catch(e1){svgOptFallos.push("embedRasterImages");}
  try{opt.includeXMP=false;}catch(e4){svgOptFallos.push("includeXMP");}
  try{opt.includeUnusedStyles=false;}catch(e5){svgOptFallos.push("includeUnusedStyles");}
  try{opt.optimizeForSVG=false;}catch(e6){svgOptFallos.push("optimizeForSVG");}
  try{opt.decimalPrecision=3;}catch(e10){svgOptFallos.push("decimalPrecision");}
  try{opt.preserveEditability=false;}catch(e11){svgOptFallos.push("preserveEditability");}
  try{opt.includeSlicerData=false;}catch(e13){svgOptFallos.push("includeSlicerData");}
  try{opt.textPath=false;}catch(e14){svgOptFallos.push("textPath");}
  try{ docTemporal.exportFile(fileSVG,ExportType.SVG,opt); }
  catch(eExp){
    errorSvg=(eExp&&eExp.message?eExp.message:eExp);
    try{ docTemporal.exportFile(fileSVG,ExportType.SVG,new ExportOptionsSVG()); errorSvg=""; }catch(eExp2){ errorSvg=(eExp2&&eExp2.message?eExp2.message:eExp2); }
  }
  hechoSVG=fileSVG.exists;
  try{app.activeDocument=docOriginal;}catch(eA){}
 }
 }catch(eSvg){ errorSvg=(eSvg&&eSvg.message?eSvg.message:eSvg); }
 try{if(docTemporal){ svgInfo="items="+docTemporal.pageItems.length+" fallosOpt="+svgOptFallos.join(",")+" ruta="+fileSVG.fsName; docTemporal.close(SaveOptions.DONOTSAVECHANGES);}}catch(eC){}
}
for(var rr=0;rr<estado.length;rr++){estado[rr].capa.visible=estado[rr].visible;estado[rr].capa.locked=estado[rr].locked;}
try{app.activeDocument=docOriginal;}catch(e){}
docOriginal.selection=null;
if(cfg.svg&&!hechoSVG){return "ERR|No se pudo generar el SVG de corte"+(errorSvg?" ("+errorSvg+")":"")+(svgInfo?" ["+svgInfo+"]":"")+(hechoPNG?" — el PNG sí se creó.":"");}
if(!hechoPNG&&!hechoSVG){return "ERR|No se generó ningún archivo. Comprueba que la capa de CORTE tenga contornos dentro de la mesa y que la capa de IMPRESIÓN exista.";}
var geoInfo="";
try{geoInfo=coordsMesa.join(",")+";"+artRect0.join(",");}catch(eGeo){}
return "OK|"+(hechoPNG?"1":"0")+"|"+(hechoSVG?"1":"0")+"|"+(hechoPNG?filePNG.fsName:"")+"|"+(hechoSVG?fileSVG.fsName:"")+"|"+dbgTxt+"|"+geoInfo;
}catch(e){return "ERR|"+(e&&e.message?e.message:e);}})()`;
	}

	var api = { oneBoardScript: oneBoardScript };
	global.Exporter = api;
	if (typeof module !== 'undefined' && module.exports) {
		module.exports = api;
	}
})(typeof window !== 'undefined' ? window : globalThis);
