/*
    Duplicar y Rellenar Mesa PRO (Versión Original Integrado)
    Desarrollado para Diego Tools
*/

function ejecutarScriptPRO() {
    if (app.documents.length === 0) { 
        alert("Por favor, abre un documento en Illustrator."); 
        return; 
    }
    
    var doc = app.activeDocument;
    if (doc.selection.length === 0) { 
        alert("Selecciona el objeto que deseas duplicar primero."); 
        return; 
    }
    
    var itemOriginal = doc.selection[0];

    // --- CONSTRUCCIÓN DE LA INTERFAZ SCRIPTUI ---
    var win = new Window("dialog", "Duplicar y Rellenar Mesa PRO");
    win.orientation = "column"; 
    win.alignChildren = ["fill", "top"]; 
    win.margins = 15;

    var pConfig = win.add("panel", undefined, "Configuración de Espacio");
    pConfig.orientation = "column"; 
    pConfig.alignChildren = ["left", "top"];
    pConfig.margins = 15;
    
    var gX = pConfig.add("group"); 
    gX.add("statictext", undefined, "Separación Horizontal (X):"); 
    var inX = gX.add("edittext", undefined, "2"); 
    inX.characters = 5;
    gX.add("statictext", undefined, "mm");
    
    var gY = pConfig.add("group"); 
    gY.add("statictext", undefined, "Separación Vertical (Y) :"); 
    var inY = gY.add("edittext", undefined, "2"); 
    inY.characters = 5;
    gY.add("statictext", undefined, "mm");
    
    var gM = pConfig.add("group"); 
    gM.add("statictext", undefined, "Margen de la Mesa      :"); 
    var inM = gM.add("edittext", undefined, "5"); 
    inM.characters = 5;
    gM.add("statictext", undefined, "mm");

    var pMetodo = win.add("panel", undefined, "Método de Distribución");
    pMetodo.margins = 15;
    var rbAuto = pMetodo.add("radiobutton", undefined, "Automático (Optimizado)");
    var rbGrid = pMetodo.add("radiobutton", undefined, "Grid Estándar");
    rbAuto.value = true;

    var pOps = win.add("panel", undefined, "Opciones");
    pOps.margins = 15;
    var chkRotar = pOps.add("checkbox", undefined, "Permitir rotar piezas a 90°"); 
    chkRotar.value = true;
    var chkCentrar = pOps.add("checkbox", undefined, "Centrar resultado en la mesa"); 
    chkCentrar.value = true;
    var chkAgrupar = pOps.add("checkbox", undefined, "Agrupar copias generadas"); 
    chkAgrupar.value = true;

    var gBtns = win.add("group"); 
    gBtns.alignment = "right";
    var btnCan = gBtns.add("button", undefined, "Cancelar", {name:"cancel"});
    var btnGen = gBtns.add("button", undefined, "Generar", {name:"ok"});

    var datosSalida = null;

    btnGen.onClick = function() {
        var xVal = parseFloat(inX.text);
        var yVal = parseFloat(inY.text);
        var mVal = parseFloat(inM.text);

        if (isNaN(xVal) || xVal < 0 || isNaN(yVal) || yVal < 0 || isNaN(mVal) || mVal < 0) {
            alert("Por favor, introduce valores numéricos válidos.");
            return;
        }

        datosSalida = {
            sepX: xVal,
            sepY: yVal,
            margen: mVal,
            auto: rbAuto.value,
            rotar: chkRotar.value,
            centrar: chkCentrar.value,
            agrupar: chkAgrupar.value
        };

        win.close(1);
    };

    btnCan.onClick = function() {
        win.close(0);
    };

    if (win.show() !== 1 || datosSalida === null) {
        return; 
    }

    // --- MOTOR DE RELLENO ---
    var pt = 2.834645; 
    var sX = datosSalida.sepX * pt;
    var sY = datosSalida.sepY * pt;
    var marg = datosSalida.margen * pt;

    var artboard = doc.artboards[doc.artboards.getActiveArtboardIndex()];
    var abRect = artboard.artboardRect; 
    var abW = Math.abs(abRect[2] - abRect[0]) - (marg * 2);
    var abH = Math.abs(abRect[1] - abRect[3]) - (marg * 2);
    
    var bounds = itemOriginal.visibleBounds;
    var origW = Math.abs(bounds[2] - bounds[0]);
    var origH = Math.abs(bounds[1] - bounds[3]);

    function calcularDistribucion(w, h, modo, rotado) {
        var lista = [];
        var fila = 0;
        var dY = 0;
        
        while (dY + h <= abH) {
            var dX = 0;
            if (modo === "BRICK" && fila % 2 !== 0) {
                dX = (w / 2) + (sX / 2); 
            }
            while (dX + w <= abW) {
                lista.push({x: dX, y: dY, r: rotado});
                dX += w + sX;
            }
            dY += h + sY;
            fila++;
        }
        return { matriz: lista, total: lista.length };
    }

    var opciones = [];
    opciones.push({ nombre: "Grid Estándar", res: calcularDistribucion(origW, origH, "GRID", false) });
    
    if (datosSalida.rotar) {
        opciones.push({ nombre: "Grid Rotado 90°", res: calcularDistribucion(origH, origW, "GRID", true) });
    }
    if (datosSalida.auto) {
        opciones.push({ nombre: "Brick Optimizado", res: calcularDistribucion(origW, origH, "BRICK", false) });
        if (datosSalida.rotar) {
            opciones.push({ nombre: "Brick Rotado 90°", res: calcularDistribucion(origH, origW, "BRICK", true) });
        }
    }

    var ganadora = opciones[0];
    for (var i = 1; i < opciones.length; i++) {
        if (opciones[i].res.total > ganadora.res.total) {
            ganadora = opciones[i];
        }
    }

    if (ganadora.res.total === 0) {
        alert("El objeto es demasiado grande para caber en la mesa con el margen actual.");
        return;
    }

    var origenX = abRect[0] + marg;
    var origenY = abRect[1] - marg;
    var planoCopias = ganadora.res.matriz;

    if (datosSalida.centrar) {
        var bloqueMaxX = 0;
        var bloqueMaxY = 0;
        for (var m = 0; m < planoCopias.length; m++) {
            var itemW = planoCopias[m].r ? origH : origW;
            var itemH = planoCopias[m].r ? origW : origH;
            if (planoCopias[m].x + itemW > bloqueMaxX) bloqueMaxX = planoCopias[m].x + itemW;
            if (planoCopias[m].y + itemH > bloqueMaxY) bloqueMaxY = planoCopias[m].y + itemH;
        }
        origenX += (abW - bloqueMaxX) / 2;
        origenY -= (abH - bloqueMaxY) / 2;
    }

    var grupoDestino = datosSalida.agrupar ? doc.groupItems.add() : null;
    if (grupoDestino) grupoDestino.name = "Relleno - " + ganadora.nombre;

    // --- DUPLICACIÓN Y POSICIONAMIENTO REAL ---
    for (var j = 0; j < planoCopias.length; j++) {
        var infoCopia = planoCopias[j];
        var elementoActual;

        if (j === 0) {
            // El primer elemento es el objeto ORIGINAL que ya teníamos en la mesa
            elementoActual = itemOriginal;
        } else {
            // Para el resto de posiciones, creamos un duplicado del original
            elementoActual = itemOriginal.duplicate();
        }
        
        if (infoCopia.r) {
            elementoActual.rotate(90, true, true, true, true, Transformation.CENTER);
        }
        
        elementoActual.left = origenX + infoCopia.x;
        elementoActual.top = origenY - infoCopia.y;
        
        if (grupoDestino) {
            elementoActual.moveToBeginning(grupoDestino);
        }
    }

    // Deseleccionar todo para dejar el documento limpio
    doc.selection = null;

    var areaMesaTotal = Math.abs(abRect[2] - abRect[0]) * Math.abs(abRect[1] - abRect[3]);
    var areaOcupada = (origW * origH) * ganadora.res.total;
    var porcentajeUso = Math.round((areaOcupada / areaMesaTotal) * 100);
    if (porcentajeUso > 100) porcentajeUso = 100;

    alert("¡Mesa rellenada con éxito!\n\n" +
          "• Configuración aplicada: " + ganadora.nombre + "\n" +
          "• Cantidad de copias: " + ganadora.res.total + "\n" +
          "• Aprovechamiento del material: " + porcentajeUso + "%", "Diego Tools");
}

ejecutarScriptPRO();