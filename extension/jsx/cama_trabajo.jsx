/*
    Redimensionar Cama de Trabajo PRO + Cuadrícula Base (Capa Bloqueada)
    Desarrollado para Diego Tools
    Genera cuadrículas guía según la marca y bloquea la capa de forma automática.
*/

function ejecutarRedimensionarCamaPRO() {
    if (app.documents.length === 0) { 
        alert("Por favor, abre un documento en Illustrator."); 
        return; 
    }
    
    var doc = app.activeDocument;

    // --- BASE DE DATOS DE MÁQUINAS (ÁREA ÚTIL EN mm) ---
    var maquinasBD = {
        "Brother ScanNCut - Tapete 12x12": [296.67, 296.67, 25.4],
        "Brother ScanNCut - Tapete 12x24": [296.67, 603.60, 25.4],
        "Cricut Maker / Explore - Tapete 12x12": [292.10, 292.10, 25.4],
        "Cricut Maker / Explore - Tapete 12x24": [292.10, 596.90, 25.4],
        "Cricut Joy Xtra": [208.20, 292.10, 25.4],
        "Cricut Joy": [107.90, 304.80, 25.4],
        "Silhouette Cameo - Tapete 12x12": [300.00, 300.00, 25.4],
        "Silhouette Cameo - Tapete 12x24": [300.00, 600.00, 25.4],
        "Silhouette Cameo Pro (24x24)": [600.00, 600.00, 25.4],
        "Silhouette Portrait (3/4)": [203.20, 304.80, 25.4],
        "Siser Juliet (12x12)": [300.00, 300.00, 10.0],
        "Siser Romeo (24x24)": [600.00, 600.00, 10.0],
        "Roland GS-24 (Área Máx)": [584.00, 1000.00, 50.0],
        "Graphtec CE7000-60": [603.00, 1000.00, 50.0],
        "xTool M1 / Ultra (Láser)": [385.00, 300.00, 10.0],
        "Glowforge (Aura/Plus/Pro)": [508.00, 304.80, 25.4],
        "[ Área Personalizada ]": [400.00, 400.00, 10.0]
    };

    var nombresMaquinas = [];
    for (var marca in maquinasBD) {
        if (maquinasBD.hasOwnProperty(marca)) nombresMaquinas.push(marca);
    }

    // --- INTERFAZ SCRIPTUI ---
    var win = new Window("dialog", "Redimensionar Cama de Trabajo PRO");
    win.orientation = "column"; win.alignChildren = ["fill", "top"]; win.margins = 15;

    var pMaquina = win.add("panel", undefined, "Equipo y Tipo de Tapete");
    pMaquina.orientation = "column"; pMaquina.alignChildren = ["fill", "top"]; pMaquina.margins = 15;
    var dropdown = pMaquina.add("dropdownlist", undefined, nombresMaquinas);
    dropdown.selection = 0;

    var pMedidas = win.add("panel", undefined, "Área Útil de Corte");
    pMedidas.orientation = "column"; pMedidas.alignChildren = ["left", "top"]; pMedidas.margins = 15;
    
    var gCampos = pMedidas.add("group");
    gCampos.add("statictext", undefined, "Ancho:");
    var inAncho = gCampos.add("edittext", undefined, maquinasBD[nombresMaquinas[0]][0].toString());
    inAncho.characters = 7;
    gCampos.add("statictext", undefined, " mm  x  Alto:");
    var inAlto = gCampos.add("edittext", undefined, maquinasBD[nombresMaquinas[0]][1].toString());
    inAlto.characters = 7;
    gCampos.add("statictext", undefined, " mm");

    var chkMargenSeguro = pMedidas.add("checkbox", undefined, "☑ Aplicar margen seguro de producción (-2 mm)");
    chkMargenSeguro.value = true;

    var pCuadricula = win.add("panel", undefined, "Configuración de Cuadrícula");
    pCuadricula.orientation = "column"; pCuadricula.alignChildren = ["left", "top"]; pCuadricula.margins = 15;
    
    var chkMostrarGrid = pCuadricula.add("checkbox", undefined, "Mostrar cuadrícula base (Bloqueada)");
    chkMostrarGrid.value = true;
    
    var gGridVal = pCuadricula.add("group");
    gGridVal.add("statictext", undefined, "Espaciado:");
    var inGridPaso = gGridVal.add("edittext", undefined, maquinasBD[nombresMaquinas[0]][2].toString());
    inGridPaso.characters = 5;
    gGridVal.add("statictext", undefined, " mm");

    dropdown.onChange = function() {
        if (dropdown.selection !== null) {
            var datos = maquinasBD[dropdown.selection.text];
            inAncho.text = datos[0].toString();
            inAlto.text = datos[1].toString();
            inGridPaso.text = datos[2].toString();
            var esPersonalizado = (dropdown.selection.text === "[ Área Personalizada ]");
            inAncho.enabled = esPersonalizado; inAlto.enabled = esPersonalizado; inGridPaso.enabled = esPersonalizado;
        }
    };
    inAncho.enabled = false; inAlto.enabled = false; inGridPaso.enabled = false;

    var pOrientacion = win.add("panel", undefined, "Orientación");
    pOrientacion.orientation = "row"; pOrientacion.margins = 15;
    var rbVertical = pOrientacion.add("radiobutton", undefined, "Vertical");
    var rbHorizontal = pOrientacion.add("radiobutton", undefined, "Horizontal");
    rbVertical.value = true;

    rbHorizontal.onClick = function() {
        var w = parseFloat(inAncho.text); var h = parseFloat(inAlto.text);
        if (w < h) { inAncho.text = h.toString(); inAlto.text = w.toString(); }
    };
    rbVertical.onClick = function() {
        var w = parseFloat(inAncho.text); var h = parseFloat(inAlto.text);
        if (w > h) { inAncho.text = h.toString(); inAlto.text = w.toString(); }
    };

    var pOps = win.add("panel", undefined, "Opciones de Ajuste");
    pOps.orientation = "column"; pOps.alignChildren = ["left", "top"]; pOps.margins = 15;
    var chkCentrar = pOps.add("checkbox", undefined, "Centrar diseño automáticamente");
    var chkNuevaMesa = pOps.add("checkbox", undefined, "Generar en una nueva mesa");
    chkCentrar.value = true;

    var gBtns = win.add("group"); gBtns.alignment = "right";
    var btnCan = gBtns.add("button", undefined, "Cancelar", {name:"cancel"});
    var btnAplicar = gBtns.add("button", undefined, "Aplicar", {name:"ok"});

    var datosSalida = null;

    btnAplicar.onClick = function() {
        var wVal = parseFloat(inAncho.text); var hVal = parseFloat(inAlto.text); var gVal = parseFloat(inGridPaso.text);
        if (isNaN(wVal) || wVal <= 0 || isNaN(hVal) || hVal <= 0 || isNaN(gVal) || gVal <= 0) {
            alert("Introduce dimensiones válidas."); return;
        }
        if (chkMargenSeguro.value) { wVal -= 2.0; hVal -= 2.0; }
        datosSalida = {
            anchoMm: wVal, altoMm: hVal, gridPaso: gVal, mostrarGrid: chkMostrarGrid.value,
            centrar: chkCentrar.value, nuevaMesa: chkNuevaMesa.value, maquinaNombre: dropdown.selection.text,
            margenAplicado: chkMargenSeguro.value
        };
        win.close(1);
    };

    if (win.show() !== 1 || datosSalida === null) return;

    // Guardar cuál era la capa activa original del usuario antes de trazar
    var capaDisenoOriginal = doc.activeLayer;

    // --- MOTOR DE REDIMENSIONAMIENTO ---
    var ptPorMm = 2.834645; 
    var nuevoAncho = datosSalida.anchoMm * ptPorMm;
    var nuevoAlto = datosSalida.altoMm * ptPorMm;
    var artboard;
    
    if (datosSalida.nuevaMesa) {
        var uRect = doc.artboards[doc.artboards.length - 1].artboardRect;
        var nuevaIzq = uRect[2] + (100 * ptPorMm);
        artboard = doc.artboards.add([nuevaIzq, uRect[1], nuevaIzq + nuevoAncho, uRect[1] - nuevoAlto]);
    } else {
        artboard = doc.artboards[doc.artboards.getActiveArtboardIndex()];
        var rectAct = artboard.artboardRect;
        artboard.artboardRect = [rectAct[0], rectAct[1], rectAct[0] + nuevoAncho, rectAct[1] - nuevoAlto];
    }
    artboard.name = datosSalida.maquinaNombre;
    var abRect = artboard.artboardRect;

    // --- MOTOR DE GENERACIÓN DE CUADRÍCULA (CAPA BLINDA) ---
    if (datosSalida.mostrarGrid) {
        var capaGrid = null;
        for (var i = 0; i < doc.layers.length; i++) {
            if (doc.layers[i].name.toUpperCase() === "CUADRICULA_GUIA") {
                capaGrid = doc.layers[i]; break;
            }
        }
        
        // Si ya existía, la desbloqueamos temporalmente para poder limpiarla y reescribirla
        if (capaGrid !== null) {
            capaGrid.locked = false;
            capaGrid.pageItems.removeAll();
        } else {
            capaGrid = doc.layers.add();
            capaGrid.name = "CUADRICULA_GUIA";
        }

        // Mover la capa de la cuadrícula abajo de todo para que no tape los stickers
        capaGrid.zOrder(ZOrderMethod.SENDTOBACK);

        var pasoPt = datosSalida.gridPaso * ptPorMm;
        var colorGris = new CMYKColor();
        colorGris.cyan = 0; colorGris.magenta = 0; colorGris.yellow = 0; colorGris.black = 15;

        // Trazado de líneas verticales
        for (var gx = abRect[0] + pasoPt; gx < abRect[2]; gx += pasoPt) {
            var lineaV = capaGrid.pathItems.add();
            lineaV.setEntirePath([[gx, abRect[1]], [gx, abRect[3]]]);
            lineaV.filled = false; lineaV.strokeColor = colorGris; lineaV.strokeWidth = 0.3;
            lineaV.guides = true; 
        }

        // Trazado de líneas horizontales
        for (var gy = abRect[1] - pasoPt; gy > abRect[3]; gy -= pasoPt) {
            var lineaH = capaGrid.pathItems.add();
            lineaH.setEntirePath([[abRect[0], gy], [abRect[2], gy]]);
            lineaH.filled = false; lineaH.strokeColor = colorGris; lineaH.strokeWidth = 0.3;
            lineaH.guides = true;
        }

        // --- EL CAMBIO CLAVE: CERRAR CAPA CON CANDADO ---
        capaGrid.locked = true; 
    }

    // Regresar el foco de edición a la capa original del diseño
    doc.activeLayer = capaDisenoOriginal;

    // --- CENTRAR DISEÑO ---
    if (datosSalida.centrar) {
        var itemsFisicos = [];
        if (doc.selection.length > 0) {
            for (var s = 0; s < doc.selection.length; s++) { itemsFisicos.push(doc.selection[s]); }
        } else {
            // Evitamos tocar la capa bloqueada de cuadrícula
            for (var a = 0; a < capaDisenoOriginal.pageItems.length; a++) { 
                itemsFisicos.push(capaDisenoOriginal.pageItems[a]); 
            }
        }

        if (itemsFisicos.length > 0) {
            var grupoTemporal = doc.groupItems.add();
            for (var m = itemsFisicos.length - 1; m >= 0; m--) { itemsFisicos[m].moveToBeginning(grupoTemporal); }

            var centroMesaX = abRect[0] + (nuevoAncho / 2);
            var centroMesaY = abRect[1] - (nuevoAlto / 2);
            var gBounds = grupoTemporal.visibleBounds;
            var centroGrupoX = gBounds[0] + (Math.abs(gBounds[2] - gBounds[0]) / 2);
            var centroGrupoY = gBounds[1] - (Math.abs(gBounds[1] - gBounds[3]) / 2);

            grupoTemporal.translate(centroMesaX - centroGrupoX, centroMesaY - centroGrupoY);

            for (var d = grupoTemporal.pageItems.length - 1; d >= 0; d--) {
                grupoTemporal.pageItems[d].moveToBeginning(capaDisenoOriginal);
            }
            grupoTemporal.remove();
        }
    }

    // Ajuste visual seguro de zoom
    doc.artboards.setActiveArtboardIndex(doc.artboards.length - 1);
    if (doc.views.length > 0) { doc.views[0].zoom = 1; }

    var msgMargen = datosSalida.margenAplicado ? " (Margen Seguro Activo)" : "";
    alert("¡Mesa configurada con éxito!\n\nLa cuadrícula se generó bloqueada en la capa inferior 'CUADRICULA_GUIA' para no interferir con tu diseño.", "Diego Tools");
}

ejecutarRedimensionarCamaPRO();