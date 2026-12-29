/*
    ==========================================================================================
    SCRIPT: Exportador PRO para Imprimir y Cortar (Soporte Total para Subcapas) v1.0.8
    COMPATIBILIDAD: Adobe Illustrator CC 2020 o superior
    ==========================================================================================
*/


function ejecutarExportadorProDiegoTools() {
    if (app.documents.length === 0) {
        alert("Error: No hay ningún documento activo en Adobe Illustrator.", "Exportador PRO");
        return;
    }

    var docOriginal = app.activeDocument;
    var archivoPref = new File(Folder.userData + "/ExportadorProImpresionCorte_Prefs.json");
    
    var nombresMesas = [];
    for (var m = 0; m < docOriginal.artboards.length; m++) {
        nombresMesas.push("Mesa " + (m + 1) + ": " + docOriginal.artboards[m].name);
    }
    
    var listaObjetosCapas = [];
    var nombresMenuCapas = [];  
    
    function escanearCapasRecursivo(contenedor, nivel) {
        var prefijoSangria = "";
        for (var s = 0; s < nivel; s++) {
            prefijoSangria += "   » ";
        }
        for (var i = 0; i < contenedor.layers.length; i++) {
            var capaActual = contenedor.layers[i];
            listaObjetosCapas.push(capaActual);
            nombresMenuCapas.push(prefijoSangria + capaActual.name);
            if (capaActual.layers.length > 0) {
                escanearCapasRecursivo(capaActual, nivel + 1);
            }
        }
    }
    
    escanearCapasRecursivo(docOriginal, 0);

    function normalizarNombreCapa(txt) {
        return String(txt).toUpperCase()
            .replace(/[ÁÀÄÂ]/g, "A").replace(/[ÉÈËÊ]/g, "E").replace(/[ÍÌÏÎ]/g, "I")
            .replace(/[ÓÒÖÔ]/g, "O").replace(/[ÚÙÜÛ]/g, "U").replace(/Ñ/g, "N");
    }

    var indiceCapaImpresionDefecto = -1;
    var indiceCapaCorteDefecto = -1;
    var impresionDetectada = false;
    var corteDetectado = false;
    var existeCapaRegistro = false;
    var capaRegistroRef = null;

    for (var cIdx = 0; cIdx < listaObjetosCapas.length; cIdx++) {
        var nombreU = normalizarNombreCapa(listaObjetosCapas[cIdx].name);
        var esImpresion = nombreU.indexOf("IMPRES") !== -1 || nombreU.indexOf("PRINT") !== -1 ||
            nombreU.indexOf("DISEN") !== -1 || nombreU.indexOf("COLOR") !== -1 || nombreU.indexOf("ARTE") !== -1;
        var esCorte = nombreU.indexOf("CORT") !== -1 || nombreU.indexOf("CUT") !== -1 ||
            nombreU.indexOf("TROQUEL") !== -1 || nombreU.indexOf("PLOTTER") !== -1;
        if (esImpresion && !impresionDetectada) { indiceCapaImpresionDefecto = cIdx; impresionDetectada = true; }
        if (esCorte && !corteDetectado) { indiceCapaCorteDefecto = cIdx; corteDetectado = true; }
        if (nombreU === "REGISTRO" || nombreU === "MARCAS" || nombreU === "MARCAS_REGISTRO") {
            existeCapaRegistro = true;
            capaRegistroRef = listaObjetosCapas[cIdx];
        }
    }

    if (indiceCapaImpresionDefecto === -1) { indiceCapaImpresionDefecto = 0; }
    if (indiceCapaCorteDefecto === -1) { indiceCapaCorteDefecto = 0; }

    // Nunca arrancar con la misma capa para impresión y corte.
    if (indiceCapaCorteDefecto === indiceCapaImpresionDefecto && listaObjetosCapas.length > 1) {
        var indiceAlternativo = -1;
        for (var altIdx = 0; altIdx < listaObjetosCapas.length; altIdx++) {
            if (altIdx !== indiceCapaImpresionDefecto) { indiceAlternativo = altIdx; break; }
        }
        if (indiceAlternativo !== -1) {
            if (corteDetectado && !impresionDetectada) { indiceCapaImpresionDefecto = indiceAlternativo; }
            else { indiceCapaCorteDefecto = indiceAlternativo; }
        }
    }

    // --- INTERFAZ GRÁFICA SCRIPTUI ---
    var win = new Window("dialog", "Exportador PRO para Imprimir y Cortar");
    win.orientation = "column"; win.alignChildren = ["fill", "top"]; win.margins = 18; win.spacing = 12;

    var pCapas = win.add("panel", undefined, "1. Mapeo de Capas y Subcapas Tecnológicas");
    pCapas.orientation = "column"; pCapas.alignChildren = ["fill", "center"]; pCapas.margins = 15; pCapas.spacing = 8;

    var gCapaImp = pCapas.add("group"); gCapaImp.orientation = "row";
    gCapaImp.add("statictext", [0, 0, 130, 20], "Capa de IMPRESIÓN:");
    var ddCapaImp = gCapaImp.add("dropdownlist", [0, 0, 240, 20], nombresMenuCapas);
    ddCapaImp.selection = indiceCapaImpresionDefecto;

    var gCapaCort = pCapas.add("group"); gCapaCort.orientation = "row";
    gCapaCort.add("statictext", [0, 0, 130, 20], "Capa de CORTE:");
    var ddCapaCort = gCapaCort.add("dropdownlist", [0, 0, 240, 20], nombresMenuCapas);
    ddCapaCort.selection = indiceCapaCorteDefecto;

    var chkIncluirReg = pCapas.add("checkbox", undefined, "Incluir capa/subcapa 'REGISTRO' en el archivo vectorial de corte");
    chkIncluirReg.value = existeCapaRegistro; chkIncluirReg.enabled = existeCapaRegistro;

    var pDestino = win.add("panel", undefined, "2. Configuración de Destino y Nomenclatura");
    pDestino.orientation = "column"; pDestino.alignChildren = ["fill", "center"]; pDestino.margins = 15; pDestino.spacing = 8;

    var gArtboards = pDestino.add("group"); gArtboards.orientation = "row";
    var chkTodasLasMesas = gArtboards.add("checkbox", [0, 0, 130, 20], "Exportar todas");
    var ddMesas = gArtboards.add("dropdownlist", [0, 0, 240, 20], nombresMesas);
    ddMesas.selection = docOriginal.artboards.getActiveArtboardIndex();
    chkTodasLasMesas.onClick = function() { ddMesas.enabled = !chkTodasLasMesas.value; };

    var gCarpeta = pDestino.add("group"); gCarpeta.orientation = "row";
    var btnCarpeta = gCarpeta.add("button", [0, 0, 120, 23], "Carpeta Destino...");
    var txtCarpetaRuta = gCarpeta.add("edittext", [0, 0, 250, 23], Folder.myDocuments.fsName);
    txtCarpetaRuta.editable = false;

    var folderDestinoRef = Folder.myDocuments;
    btnCarpeta.onClick = function() {
        var selFolder = Folder.selectDialog("Selecciona la carpeta de destino para la producción:");
        if (selFolder !== null) { txtCarpetaRuta.text = selFolder.fsName; folderDestinoRef = selFolder; }
    };

    var gNombreBase = pDestino.add("group"); gNombreBase.orientation = "row";
    gNombreBase.add("statictext", [0, 0, 120, 20], "Nombre Base:");
    var inNombreBase = gNombreBase.add("edittext", [0, 0, 250, 20], docOriginal.name.replace(/\.[^\.]+$/, "").replace(/\s+/g, "_"));

    var pAtributos = win.add("panel", undefined, "3. Atributos Técnicos de Salida");
    pAtributos.orientation = "row"; pAtributos.alignChildren = ["fill", "top"]; pAtributos.margins = 15; pAtributos.spacing = 15;

    var gColPNG = pAtributos.add("group"); gColPNG.orientation = "column"; gColPNG.alignChildren = ["left", "top"];
    gColPNG.add("statictext", undefined, "Resolución PNG (Impresión):", {font: "bold"});
    var rbRes300 = gColPNG.add("radiobutton", undefined, "300 DPI (Estándar)");
    var rbRes150 = gColPNG.add("radiobutton", undefined, "150 DPI (Baja)");
    var rbRes600 = gColPNG.add("radiobutton", undefined, "600 DPI (Alta)");
    var rbResPers = gColPNG.add("radiobutton", undefined, "Personalizada:");
    
    var gResPersCampos = gColPNG.add("group"); gResPersCampos.orientation = "row";
    var inResPersValue = gResPersCampos.add("edittext", [0, 0, 50, 20], "450");
    gResPersCampos.add("statictext", undefined, "DPI"); inResPersValue.enabled = false; rbRes300.value = true;
    rbResPers.onClick = function() { inResPersValue.enabled = rbResPers.value; };
    rbRes300.onClick = rbRes150.onClick = rbRes600.onClick = function() { inResPersValue.enabled = false; };

    var gFondo = gColPNG.add("group"); gFondo.orientation = "column"; gFondo.alignChildren = ["left", "top"]; gFondo.spacing = 3;
    gFondo.add("statictext", undefined, "Fondo del PNG:", {font: "bold"});
    var rbFondoTrans = gFondo.add("radiobutton", undefined, "Transparente");
    var rbFondoBlanco = gFondo.add("radiobutton", undefined, "Blanco Sólido");
    var rbFondoNegro = gFondo.add("radiobutton", undefined, "Negro Sólido"); rbFondoTrans.value = true;

    var gColSVG = pAtributos.add("group"); gColSVG.orientation = "column"; gColSVG.alignChildren = ["left", "top"];
    gColSVG.add("statictext", undefined, "Compatibilidad SVG (Corte):", {font: "bold"});
    var rbCompBrother = gColSVG.add("radiobutton", undefined, "Brother CanvasWorkspace");
    var rbCompCricut = gColSVG.add("radiobutton", undefined, "Cricut Design Space");
    var rbCompSilh = gColSVG.add("radiobutton", undefined, "Silhouette Studio");
    var rbCompUniv = gColSVG.add("radiobutton", undefined, "Universal SVG Estándar"); rbCompBrother.value = true;

    var pOpciones = win.add("panel", undefined, "4. Opciones de Ejecución");
    pOpciones.orientation = "column"; pOpciones.alignChildren = ["left", "top"]; pOpciones.margins = 15; pOpciones.spacing = 6;
    var chkAbrirCarpeta = pOpciones.add("checkbox", undefined, "Abrir carpeta de salida al finalizar el proceso");
    var chkSobrescribir = pOpciones.add("checkbox", undefined, "Sobrescribir archivos existentes sin preguntar");
    var chkRecordarPrefs = pOpciones.add("checkbox", undefined, "Recordar configuración (Guardar en JSON)");
    chkAbrirCarpeta.value = true; chkSobrescribir.value = true; chkRecordarPrefs.value = true;

    var gBotonesAccion = win.add("group"); gBotonesAccion.alignment = "right"; gBotonesAccion.spacing = 10;
    var btnCancelar = gBotonesAccion.add("button", undefined, "Cancelar", {name: "cancel"});
    var btnExportar = gBotonesAccion.add("button", undefined, "Iniciar Exportación");
    win.defaultElement = btnExportar;
    btnExportar.onClick = function() {
        if (ddCapaImp.selection && ddCapaCort.selection && ddCapaImp.selection.index === ddCapaCort.selection.index) {
            if (listaObjetosCapas.length < 2) {
                alert("Tu documento sólo tiene una capa.\n\nEl exportador necesita una capa para IMPRESIÓN y otra distinta para CORTE. Crea una segunda capa (por ejemplo «CORTE») o una subcapa y vuelve a intentarlo.", "Exportador PRO");
            } else {
                alert("La capa de IMPRESIÓN y la de CORTE no pueden ser la misma.\n\nElige una capa distinta en «Capa de CORTE» (o en «Capa de IMPRESIÓN») y vuelve a intentarlo.", "Exportador PRO");
            }
            return;
        }
        win.close(1);
    };

    if (archivoPref.exists) {
        try {
            archivoPref.open("r"); var datosJson = archivoPref.read(); archivoPref.close();
            var prefs = eval("(" + datosJson + ")");
            if (prefs.nombreBase) inNombreBase.text = prefs.nombreBase;
            if (prefs.rutaCarpeta && Folder(prefs.rutaCarpeta).exists) { txtCarpetaRuta.text = prefs.rutaCarpeta; folderDestinoRef = Folder(prefs.rutaCarpeta); }
            chkTodasLasMesas.value = prefs.todasLasMesas; ddMesas.enabled = !prefs.todasLasMesas;
            chkAbrirCarpeta.value = prefs.abrirCarpeta; chkSobrescribir.value = prefs.sobrescribir;
            chkIncluirReg.value = prefs.incluirReg && existeCapaRegistro;
            if (prefs.resolucionIndex === 0) rbRes300.value = true;
            if (prefs.resolucionIndex === 1) rbRes150.value = true;
            if (prefs.resolucionIndex === 2) rbRes600.value = true;
            if (prefs.resolucionIndex === 3) { rbResPers.value = true; inResPersValue.enabled = true; inResPersValue.text = prefs.resolucionPersonalizada; }
            if (prefs.fondoIndex === 0) rbFondoTrans.value = true;
            if (prefs.fondoIndex === 1) rbFondoBlanco.value = true;
            if (prefs.fondoIndex === 2) rbFondoNegro.value = true;
            if (prefs.compatibilidadIndex === 0) rbCompBrother.value = true;
            if (prefs.compatibilidadIndex === 1) rbCompCricut.value = true;
            if (prefs.compatibilidadIndex === 2) rbCompSilh.value = true;
            if (prefs.compatibilidadIndex === 3) rbCompUniv.value = true;
        } catch(e) {}
    }

    if (win.show() !== 1) return;

    if (chkRecordarPrefs.value) {
        var prefeObjeto = {
            nombreBase: inNombreBase.text, rutaCarpeta: folderDestinoRef.fsName, todasLasMesas: chkTodasLasMesas.value,
            abrirCarpeta: chkAbrirCarpeta.value, sobrescribir: chkSobrescribir.value, incluirReg: chkIncluirReg.value,
            resolucionIndex: rbRes300.value ? 0 : (rbRes150.value ? 1 : (rbRes600.value ? 2 : 3)),
            resolucionPersonalizada: inResPersValue.text, fondoIndex: rbFondoTrans.value ? 0 : (rbFondoBlanco.value ? 1 : 2),
            compatibilidadIndex: rbCompBrother.value ? 0 : (rbCompCricut.value ? 1 : (rbCompSilh.value ? 2 : 3))
        };
        try { archivoPref.open("w"); archivoPref.write(prefeObjeto.toSource()); archivoPref.close(); } catch(e) {}
    }

    var capaImpresionSeleccionada = listaObjetosCapas[ddCapaImp.selection.index];
    var capaCorteSeleccionada = listaObjetosCapas[ddCapaCort.selection.index];

    if (capaImpresionSeleccionada === capaCorteSeleccionada) {
        alert("Error crítico: La capa de impresión y la capa de corte no pueden ser la misma subcapa.", "Exportador PRO");
        return;
    }

    var indicesMesasAProcesar = [];
    if (chkTodasLasMesas.value) {
        for (var a = 0; a < docOriginal.artboards.length; a++) { indicesMesasAProcesar.push(a); }
    } else {
        indicesMesasAProcesar.push(ddMesas.selection.index);
    }

    var resolucionDPI = 300;
    if (rbRes150.value) resolucionDPI = 150;
    if (rbRes600.value) resolucionDPI = 600;
    if (rbResPers.value) { var parsedRes = parseInt(inResPersValue.text, 10); if (!isNaN(parsedRes) && parsedRes > 0) resolucionDPI = parsedRes; }

    // Guardar estado inicial de todas las capas
    var estadoInicialCapas = [];
    for (var c = 0; c < listaObjetosCapas.length; c++) {
        var cp = listaObjetosCapas[c];
        estadoInicialCapas.push({ capa: cp, visible: cp.visible, locked: cp.locked });
    }

    var indiceMesaInicialRestaurar = docOriginal.artboards.getActiveArtboardIndex();

    function estaObjetoEnMesa(objetoBounds, mesaBounds) {
        return !(objetoBounds[0] > mesaBounds[2] || 
                 objetoBounds[2] < mesaBounds[0] || 
                 objetoBounds[1] < mesaBounds[3] || 
                 objetoBounds[3] > mesaBounds[1]);
    }

    // Función para mostrar una capa y todas sus subcapas recursivamente
    function mostrarCapaYSubcapas(capa) {
        capa.visible = true;
        capa.locked = false;
        for (var i = 0; i < capa.layers.length; i++) {
            mostrarCapaYSubcapas(capa.layers[i]);
        }
        for (var j = 0; j < capa.pageItems.length; j++) {
            capa.pageItems[j].hidden = false;
            capa.pageItems[j].locked = false;
        }
    }

    // =======================================================================================
    // BUCLE DE EXPORTACIÓN MESA POR MESA
    // =======================================================================================
    for (var idx = 0; idx < indicesMesasAProcesar.length; idx++) {
        var mIndex = indicesMesasAProcesar[idx];
        docOriginal.artboards.setActiveArtboardIndex(mIndex);
        
        var objetoMesaActual = docOriginal.artboards[mIndex];
        var coordsMesa = objetoMesaActual.artboardRect;
        var anchoMesaPt = Math.abs(coordsMesa[2] - coordsMesa[0]);
        var altoMesaPt = Math.abs(coordsMesa[1] - coordsMesa[3]);

        var sufijoArchivo = inNombreBase.text;
        if (chkTodasLasMesas.value) {
            var numMesaString = (mIndex + 1).toString();
            if (numMesaString.length < 2) numMesaString = "0" + numMesaString;
            sufijoArchivo = "Mesa" + numMesaString + "_" + inNombreBase.text;
        }

        var filePNGOutput = new File(folderDestinoRef.fsName + "/" + sufijoArchivo + "_IMPRESION.png");
        var fileSVGOutput = new File(folderDestinoRef.fsName + "/" + sufijoArchivo + "_CORTE.svg");

        if (!chkSobrescribir.value && (filePNGOutput.exists || fileSVGOutput.exists)) {
            if (!confirm("El archivo " + sufijoArchivo + " ya existe. ¿Sobrescribir?", true, "Almacenamiento")) continue;
        }

        // --- PASO 1: EXPORTACIÓN PNG (IMPRESIÓN) ---
        // Ocultar todas las capas
        for (var i = 0; i < listaObjetosCapas.length; i++) {
            listaObjetosCapas[i].locked = false;
            listaObjetosCapas[i].visible = false;
        }
        
        // Mostrar la capa de impresión y sus subcapas
        mostrarCapaYSubcapas(capaImpresionSeleccionada);
        
        // Mostrar también los padres para que sea visible
        var padre = capaImpresionSeleccionada.parent;
        while (padre !== undefined && padre.typename === "Layer") {
            padre.visible = true;
            padre = padre.parent;
        }
        
        app.redraw();

        var opcionesCaptura = new ImageCaptureOptions();
        opcionesCaptura.antiAliasing = true; opcionesCaptura.resolution = resolucionDPI;
        if (rbFondoTrans.value) { opcionesCaptura.matte = false; } else {
            opcionesCaptura.matte = true; var cColor = new RGBColor();
            if (rbFondoBlanco.value) { cColor.red = 255; cColor.green = 255; cColor.blue = 255; } else { cColor.red = 0; cColor.green = 0; cColor.blue = 0; }
            opcionesCaptura.matteColor = cColor;
        }

        docOriginal.imageCapture(filePNGOutput, coordsMesa, opcionesCaptura);

        // --- PASO 2: EXPORTACIÓN SVG CON SOPORTE TOTAL PARA SUBCAPAS ---
        docOriginal.selection = null;

        // Crear documento temporal sin activarlo (volver al original inmediatamente)
        var docTemporal = app.documents.add(docOriginal.documentColorSpace, anchoMesaPt, altoMesaPt, 1);
        // Volver al documento original para que el usuario no vea el cambio
        app.activeDocument = docOriginal;
        
        var activeArtboardTemp = docTemporal.artboards[0];
        activeArtboardTemp.artboardRect = [0, altoMesaPt, anchoMesaPt, 0];

        // Función recursiva para clonar trazados desde cualquier objeto (capas, grupos, subcapas)
        function clonarTrazosDesdeObjeto(objeto) {
            if (objeto.typename === "Layer") {
                for (var p = 0; p < objeto.pageItems.length; p++) {
                    clonarTrazosDesdeObjeto(objeto.pageItems[p]);
                }
                for (var l = 0; l < objeto.layers.length; l++) {
                    clonarTrazosDesdeObjeto(objeto.layers[l]);
                }
            } else if (objeto.typename === "GroupItem") {
                for (var g = 0; g < objeto.pageItems.length; g++) {
                    clonarTrazosDesdeObjeto(objeto.pageItems[g]);
                }
            } else if (objeto.typename === "PathItem" || objeto.typename === "CompoundPathItem" || objeto.typename === "TextFrame") {
                try {
                    if (estaObjetoEnMesa(objeto.visibleBounds, coordsMesa)) {
                        var clonado = objeto.duplicate(docTemporal.activeLayer, ElementPlacement.PLACEATBEGINNING);
                        clonado.left = clonado.left - coordsMesa[0];
                        clonado.top = clonado.top - coordsMesa[1];
                    }
                } catch(e) {}
            }
        }

        // Clonar desde la capa de corte (incluye subcapas)
        clonarTrazosDesdeObjeto(capaCorteSeleccionada);

        // Incluir registro si está activado
        if (chkIncluirReg.value && capaRegistroRef !== null) {
            clonarTrazosDesdeObjeto(capaRegistroRef);
        }

        // Procesar el documento temporal solo si hay objetos
        if (docTemporal.pageItems.length > 0) {
            // Agrupar para aplicar limpieza
            var grupoFiltroPro = docTemporal.groupItems.add();
            for (var s = docTemporal.pageItems.length - 1; s >= 0; s--) {
                var itemTemp = docTemporal.pageItems[s];
                if (itemTemp !== grupoFiltroPro) { itemTemp.moveToBeginning(grupoFiltroPro); }
            }

            // ---------- LIMPIEZA EXHAUSTIVA ----------
            function limpiarDocumento(doc) {
                // Desbloquear y mostrar todo
                for (var l = 0; l < doc.layers.length; l++) {
                    doc.layers[l].locked = false;
                    doc.layers[l].visible = true;
                    var itemsLayer = doc.layers[l].pageItems;
                    for (var li = 0; li < itemsLayer.length; li++) {
                        itemsLayer[li].locked = false;
                        itemsLayer[li].hidden = false;
                    }
                }
                // Texto a curvas
                var tfs = doc.textFrames;
                for (var tf = tfs.length - 1; tf >= 0; tf--) {
                    try { tfs[tf].createOutline(); } catch(e) {}
                }
                // Expandir apariencia
                doc.selection = null;
                var allItems = doc.pageItems;
                if (allItems.length > 0) {
                    var sel = [];
                    for (var si = 0; si < allItems.length; si++) sel.push(allItems[si]);
                    doc.selection = sel;
                    try { app.executeMenuCommand("Expand"); } catch(e) {}
                    doc.selection = null;
                }
                // Eliminar rellenos, asignar trazo si solo relleno
                var items = doc.pageItems;
                for (var it = 0; it < items.length; it++) {
                    var item = items[it];
                    if (item.typename === "PathItem" || item.typename === "CompoundPathItem") {
                        var fill = item.fillColor;
                        var stroke = item.strokeColor;
                        var sw = item.strokeWidth || 0;
                        if (fill && sw === 0) {
                            try {
                                item.strokeColor = fill;
                                item.strokeWidth = 0.5;
                            } catch(e) {
                                var gray = new GrayColor(); gray.gray = 0;
                                item.strokeColor = gray;
                                item.strokeWidth = 0.5;
                            }
                        }
                        try { item.fillColor = null; } catch(e) {}
                    }
                }
                // Eliminar objetos sin trazo ni relleno
                var toRemove = [];
                for (var i = 0; i < doc.pageItems.length; i++) {
                    var itm = doc.pageItems[i];
                    if (itm.typename === "PathItem" || itm.typename === "CompoundPathItem") {
                        var hasStroke = (itm.strokeWidth > 0 && itm.strokeColor);
                        var hasFill = (itm.fillColor);
                        if (!hasStroke && !hasFill) toRemove.push(itm);
                    }
                }
                for (var rmv = 0; rmv < toRemove.length; rmv++) try { toRemove[rmv].remove(); } catch(e) {}
                // Eliminar máscaras de recorte
                var groups = doc.groupItems;
                for (var g = groups.length - 1; g >= 0; g--) {
                    var grp = groups[g];
                    if (grp.clippingMask) {
                        var children = grp.pageItems;
                        var childList = [];
                        for (var ch = 0; ch < children.length; ch++) childList.push(children[ch]);
                        for (var ch2 = 0; ch2 < childList.length; ch2++) {
                            childList[ch2].move(grp, ElementPlacement.PLACEATEND);
                        }
                        grp.remove();
                    }
                }
                // Aplanar transparencias
                doc.selection = null;
                var all = doc.pageItems;
                if (all.length > 0) {
                    var selAll = [];
                    for (var sa = 0; sa < all.length; sa++) selAll.push(all[sa]);
                    doc.selection = selAll;
                    try {
                        var flattenOpts = new FlattenTransparencyOptions();
                        flattenOpts.vectorBalance = 100;
                        flattenOpts.rasterResolution = 300;
                        flattenOpts.convertStrokesToOutlines = false;
                        flattenOpts.convertTextToOutlines = true;
                        app.executeMenuCommand("Flatten Transparency");
                    } catch(e) {}
                    doc.selection = null;
                }
                // Romper símbolos
                var syms = doc.symbolItems;
                for (var sym = syms.length - 1; sym >= 0; sym--) try { syms[sym].breakLink(); } catch(e) {}
                // Eliminar efectos
                doc.selection = null;
                var allEff = doc.pageItems;
                if (allEff.length > 0) {
                    var selEff = [];
                    for (var se = 0; se < allEff.length; se++) selEff.push(allEff[se]);
                    doc.selection = selEff;
                    try { app.executeMenuCommand("Clear Effects"); } catch(e) {}
                    doc.selection = null;
                }
                // Eliminar ocultos y desbloquear
                var hiddenRemove = [];
                for (var h = 0; h < doc.pageItems.length; h++) {
                    var hid = doc.pageItems[h];
                    if (hid.hidden) hiddenRemove.push(hid);
                    hid.locked = false;
                }
                for (var hr = 0; hr < hiddenRemove.length; hr++) try { hiddenRemove[hr].remove(); } catch(e) {}
                // Eliminar raster
                var rasters = doc.rasterItems;
                for (var ras = rasters.length - 1; ras >= 0; ras--) try { rasters[ras].remove(); } catch(e) {}
                // Eliminar compound paths vacíos
                var cps = doc.compoundPathItems;
                for (var cp = cps.length - 1; cp >= 0; cp--) {
                    if (cps[cp].pathItems.length === 0) try { cps[cp].remove(); } catch(e) {}
                }
                // Eliminar grupos vacíos
                var changed = true;
                while (changed) {
                    changed = false;
                    var grps = doc.groupItems;
                    for (var gv = grps.length - 1; gv >= 0; gv--) {
                        if (grps[gv].pageItems.length === 0) {
                            try { grps[gv].remove(); changed = true; } catch(e) {}
                        }
                    }
                }
                // Eliminar puntos sueltos
                var paths = doc.pathItems;
                for (var pp = paths.length - 1; pp >= 0; pp--) {
                    if (paths[pp].pathPoints.length < 2) try { paths[pp].remove(); } catch(e) {}
                }
                // Resetear estilos gráficos
                var defStyle = doc.graphicStyles[0];
                if (defStyle) {
                    for (var st = 0; st < doc.pageItems.length; st++) {
                        try { doc.pageItems[st].graphicStyle = defStyle; } catch(e) {}
                    }
                }
            }

            limpiarDocumento(docTemporal);

            // Desagrupar todo y colocar en la capa raíz (sin centrar)
            for (var gItem = grupoFiltroPro.pageItems.length - 1; gItem >= 0; gItem--) {
                grupoFiltroPro.pageItems[gItem].moveToBeginning(docTemporal.activeLayer);
            }
            grupoFiltroPro.remove();

            // ---------- EXPORTACIÓN SVG CON PARÁMETROS EXACTOS ----------
            var opcionesSVG = new ExportOptionsSVG();
            opcionesSVG.embedRasterImages = false;
            opcionesSVG.fontSubsetting = SVGFontSubsetting.NONE;
            opcionesSVG.fontType = SVGFontType.SVG;
            opcionesSVG.includeXMP = false;
            opcionesSVG.includeUnusedStyles = false;
            opcionesSVG.optimizeForSVG = false;
            opcionesSVG.DTD = SVGDTD.SVG_1_1;
            opcionesSVG.encoding = SVGSaveEncoding.UTF8;
            opcionesSVG.cssProperties = SVGCSSProperties.PRESENTATIONATTRIBUTES;
            opcionesSVG.decimalPrecision = 3;
            opcionesSVG.preserveEditability = false;
            opcionesSVG.lessTspan = true;
            opcionesSVG.includeSlicerData = false;
            opcionesSVG.textPath = false;
            try { opcionesSVG.compressed = false; } catch(e) {}

            docTemporal.exportFile(fileSVGOutput, ExportType.SVG, opcionesSVG);
        }
        
        // Cerrar temporal sin guardar
        docTemporal.close(SaveOptions.DONOTSAVECHANGES);
    }

    // --- RESTAURAR ESTADO ORIGINAL DE CAPAS ---
    for (var r = 0; r < estadoInicialCapas.length; r++) {
        estadoInicialCapas[r].capa.visible = estadoInicialCapas[r].visible;
        estadoInicialCapas[r].capa.locked = estadoInicialCapas[r].locked;
    }
    
    docOriginal.artboards.setActiveArtboardIndex(indiceMesaInicialRestaurar);
    docOriginal.selection = null; app.redraw();

    if (chkAbrirCarpeta.value && folderDestinoRef.exists) { folderDestinoRef.execute(); }

    alert("¡Exportación completada con éxito!\n\n• Mesas procesadas: " + indicesMesasAProcesar.length + "\n• Soporte total para subcapas\n• SVG con parámetros exactos para Brother CanvasWorkspace", "Diego Tools - Control Final");
}

ejecutarExportadorProDiegoTools();