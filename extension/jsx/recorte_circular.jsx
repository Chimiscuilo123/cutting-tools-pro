/*
    Recorte Circular PRO + Relleno de Fondo Estabilizado
    Desarrollado para Diego Tools
    Ajusta el encuadre con sliders, rellena en Blanco/Negro y mantiene la ventana estable.
*/

function ejecutarRecorteCircularPRO() {
    if (app.documents.length === 0) { 
        alert("Por favor, abre un documento en Illustrator."); 
        return; 
    }
    
    var doc = app.activeDocument;
    if (doc.selection.length === 0) { 
        alert("Selecciona la imagen o diseño que deseas hacer redondo."); 
        return; 
    }
    
    var objetoObjetivo = doc.selection[0];
    
    // --- CÁLCULO DE DIMENSIONES INICIALES ---
    var bounds = objetoObjetivo.visibleBounds; 
    var origX = bounds[0];
    var origY = bounds[1];
    var origW = Math.abs(bounds[2] - bounds[0]);
    var origH = Math.abs(bounds[1] - bounds[3]);
    
    var centroX = origX + (origW / 2);
    var centroY = origY - (origH / 2);
    
    var diametroInicial = Math.min(origW, origH);
    var ptPorMm = 2.834645;

    // --- CREACIÓN DEL OBJETO DE VISTA PREVIA ---
    var colorPreview = new CMYKColor();
    colorPreview.cyan = 100; colorPreview.magenta = 0; colorPreview.yellow = 0; colorPreview.black = 0;
    
    var circuloPreview = doc.activeLayer.pathItems.ellipse(
        centroY + (diametroInicial / 2), 
        centroX - (diametroInicial / 2), 
        diametroInicial, 
        diametroInicial
    );
    circuloPreview.filled = false;
    circuloPreview.strokeColor = colorPreview;
    circuloPreview.strokeWidth = 2;
    
    app.redraw();

    // --- INTERFAZ SCRIPTUI ---
    var win = new Window("dialog", "Encuadre Circular + Relleno PRO");
    win.orientation = "column"; win.alignChildren = ["fill", "top"]; win.margins = 15;

    // Panel de Ajuste Manual
    var pControles = win.add("panel", undefined, "Ajuste de Medida y Posición");
    pControles.orientation = "column"; pControles.alignChildren = ["fill", "top"]; pControles.margins = 15;

    var gDiam = pControles.add("group");
    gDiam.add("statictext", undefined, "Diámetro:");
    var sliderDiam = gDiam.add("slider", undefined, Math.round(diametroInicial / ptPorMm), 1, Math.round(Math.max(origW, origH) * 1.8 / ptPorMm));
    var txtDiam = gDiam.add("statictext", undefined, Math.round(diametroInicial / ptPorMm) + " mm");
    txtDiam.characters = 6;

    var gX = pControles.add("group");
    gX.add("statictext", undefined, "Mover en X:");
    var sliderX = gX.add("slider", undefined, 0, -Math.round(origW / ptPorMm), Math.round(origW / ptPorMm));
    var txtX = gX.add("statictext", undefined, "0 mm");
    txtX.characters = 6;

    var gY = pControles.add("group");
    gY.add("statictext", undefined, "Mover en Y:");
    var sliderY = gY.add("slider", undefined, 0, -Math.round(origH / ptPorMm), Math.round(origH / ptPorMm));
    var txtY = gY.add("statictext", undefined, "0 mm");
    txtY.characters = 6;

    // --- PANEL: MOTOR DE RELLENO OPTIMIZADO ---
    var pRelleno = win.add("panel", undefined, "Relleno de Esquinas Faltantes");
    pRelleno.orientation = "column"; pRelleno.alignChildren = ["left", "top"]; pRelleno.margins = 15;
    
    var chkActivarRelleno = pRelleno.add("checkbox", undefined, "Activar fondo de color para rellenar faltantes");
    chkActivarRelleno.value = true;

    var gColores = pRelleno.add("group");
    gColores.add("statictext", undefined, "Color base:");
    var rbNegro = gColores.add("radiobutton", undefined, "Negro (Recomendado)");
    var rbBlanco = gColores.add("radiobutton", undefined, "Blanco");
    rbNegro.value = true;

    // --- LEYENDA INFORMATIVA ---
    var pInfo = win.add("panel", undefined, "Nota de producción");
    pInfo.orientation = "column"; pInfo.alignChildren = ["left", "top"]; pInfo.margins = 10;
    var txtLeyenda1 = pInfo.add("statictext", undefined, "Si el color de relleno no es el que necesitas o esperas,");
    var txtLeyenda2 = pInfo.add("statictext", undefined, "puedes modificarlo en Illustrator manualmente antes de");
    var txtLeyenda3 = pInfo.add("statictext", undefined, "duplicar el objeto.");
    
    // Estilizar la leyenda para que se vea sutil
    txtLeyenda1.graphics.font = ScriptUI.newFont("sans", "REGULAR", 11);
    txtLeyenda2.graphics.font = ScriptUI.newFont("sans", "REGULAR", 11);
    txtLeyenda3.graphics.font = ScriptUI.newFont("sans", "REGULAR", 11);

    // Vinculación de los sliders con refresco en vivo
    function actualizarVistaPrevia() {
        var nuevoDiam = sliderDiam.value * ptPorMm;
        var despX = sliderX.value * ptPorMm;
        var despY = sliderY.value * ptPorMm;

        txtDiam.text = Math.round(sliderDiam.value) + " mm";
        txtX.text = Math.round(sliderX.value) + " mm";
        txtY.text = Math.round(sliderY.value) + " mm";

        var nuevoCentroX = centroX + despX;
        var nuevoCentroY = centroY + despY;

        circuloPreview.width = nuevoDiam;
        circuloPreview.height = nuevoDiam;
        circuloPreview.left = nuevoCentroX - (nuevoDiam / 2);
        circuloPreview.top = nuevoCentroY + (nuevoDiam / 2);

        app.redraw();
    }

    sliderDiam.onChanging = actualizarVistaPrevia;
    sliderX.onChanging = actualizarVistaPrevia;
    sliderY.onChanging = actualizarVistaPrevia;

    // Botones de salida
    var gBtns = win.add("group"); gBtns.alignment = "right";
    var btnCan = gBtns.add("button", undefined, "Cancelar", {name:"cancel"});
    var btnAplicar = gBtns.add("button", undefined, "Crear Máscara", {name:"ok"});

    var exito = false;
    btnAplicar.onClick = function() { exito = true; win.close(1); };
    btnCan.onClick = function() { exito = false; win.close(0); };

    if (win.show() !== 1 || !exito) {
        circuloPreview.remove();
        app.redraw();
        return;
    }

    // --- PROCESAMIENTO FINAL ---
    var finalLeft = circuloPreview.left;
    var finalTop = circuloPreview.top;
    var finalW = circuloPreview.width;
    var finalH = circuloPreview.height;

    circuloPreview.remove();

    var grupoMascara = doc.groupItems.add();
    grupoMascara.name = "Sticker Redondo Optimizado";

    if (chkActivarRelleno.value) {
        var fondoSolido = doc.activeLayer.pathItems.ellipse(finalTop, finalLeft, finalW, finalH);
        
        if (doc.documentColorSpace === DocumentColorSpace.CMYK) {
            var colorCMYK = new CMYKColor();
            if (rbNegro.value) {
                colorCMYK.cyan = 0; colorCMYK.magenta = 0; colorCMYK.yellow = 0; colorCMYK.black = 100;
            } else {
                colorCMYK.cyan = 0; colorCMYK.magenta = 0; colorCMYK.yellow = 0; colorCMYK.black = 0;
            }
            fondoSolido.fillColor = colorCMYK;
        } else {
            var colorRGB = new RGBColor();
            if (rbNegro.value) {
                colorRGB.red = 0; colorRGB.green = 0; colorRGB.blue = 0;
            } else {
                colorRGB.red = 255; colorRGB.green = 255; colorRGB.blue = 255;
            }
            fondoSolido.fillColor = colorRGB;
        }
        
        fondoSolido.filled = true;
        fondoSolido.strokeColor = new NoColor();
        fondoSolido.moveToBeginning(grupoMascara);
    }

    var mascaraReal = doc.activeLayer.pathItems.ellipse(finalTop, finalLeft, finalW, finalH);
    mascaraReal.filled = false;
    mascaraReal.strokeColor = new NoColor();

    objetoObjetivo.moveToBeginning(grupoMascara);
    mascaraReal.moveToBeginning(grupoMascara);

    grupoMascara.clipped = true;

    doc.selection = null;
    app.redraw();

    alert("¡Encuadre completado y esquinas rellenadas con éxito!", "Diego Tools");
}

ejecutarRecorteCircularPRO();