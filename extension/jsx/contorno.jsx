/*
    Contorno de Recorte PRO (Soporte Multi-Selección)
    Desarrollado para Diego Tools
    Soporta procesar múltiples objetos seleccionados a la vez.
*/

function ejecutarContornoPRO() {
    if (app.documents.length === 0) { 
        alert("Por favor, abre un documento en Illustrator."); 
        return; 
    }
    
    var doc = app.activeDocument;
    if (doc.selection.length === 0) { 
        alert("Selecciona los diseños a los que deseas aplicarles el contorno."); 
        return; 
    }
    
    // Guardamos la lista completa de objetos seleccionados
    var seleccionOriginal = [];
    for (var s = 0; s < doc.selection.length; s++) {
        seleccionOriginal.push(doc.selection[s]);
    }

    // --- INTERFAZ SCRIPTUI ---
    var win = new Window("dialog", "Contorno de Recorte PRO (Masivo)");
    win.orientation = "column"; 
    win.alignChildren = ["fill", "top"]; 
    win.margins = 15;

    // Panel de Margen
    var pConfig = win.add("panel", undefined, "Configuración");
    pConfig.orientation = "column"; pConfig.alignChildren = ["left", "top"]; pConfig.margins = 15;
    
    var gM = pConfig.add("group");
    gM.add("statictext", undefined, "Margen (Offset):");
    var inMargen = gM.add("edittext", undefined, "2");
    inMargen.characters = 5;
    gM.add("statictext", undefined, "mm");

    var gR = pConfig.add("group");
    gR.add("statictext", undefined, "Radio Esquinas:");
    var inRadio = gR.add("edittext", undefined, "4");
    inRadio.characters = 5;
    gR.add("statictext", undefined, "mm");

    // Panel de Tipo de Recorte
    var pTipo = win.add("panel", undefined, "Tipo de Recorte");
    pTipo.orientation = "column"; pTipo.alignChildren = ["left", "top"]; pTipo.margins = 15;
    
    var rbAuto = pTipo.add("radiobutton", undefined, "Automático (Detectar forma)");
    var rbRect = pTipo.add("radiobutton", undefined, "Rectángulo");
    var rbRand = pTipo.add("radiobutton", undefined, "Rectángulo Redondeado");
    var rbCirc = pTipo.add("radiobutton", undefined, "Círculo");
    var rbCont = pTipo.add("radiobutton", undefined, "Contorno (Sticker Silueta) ★");
    rbCont.value = true; 

    // Panel de Opciones Técnicas
    var pOps = win.add("panel", undefined, "Opciones de Salida");
    pOps.orientation = "column"; pOps.alignChildren = ["left", "top"]; pOps.margins = 15;
    
    var chkCapa = pOps.add("checkbox", undefined, "Crear o usar capa 'CORTE'"); chkCapa.value = true;
    var chkMagenta = pOps.add("checkbox", undefined, "Asignar Trazo Magenta Técnico"); chkMagenta.value = true;
    var chkAgrupar = pOps.add("checkbox", undefined, "Agrupar cada uno con su original"); chkAgrupar.value = true;

    // Botones
    var gBtns = win.add("group"); gBtns.alignment = "right";
    var btnCan = gBtns.add("button", undefined, "Cancelar", {name:"cancel"});
    var btnGen = gBtns.add("button", undefined, "Crear Masivo", {name:"ok"});

    var datosSalida = null;

    btnGen.onClick = function() {
        var mVal = parseFloat(inMargen.text);
        var rVal = parseFloat(inRadio.text);
        if (isNaN(mVal) || isNaN(rVal)) {
            alert("Por favor, ingresa números válidos.");
            return;
        }
        
        var tipoSeleccionado = "CONTORNO";
        if (rbAuto.value) tipoSeleccionado = "AUTO";
        if (rbRect.value) tipoSeleccionado = "RECTANGULO";
        if (rbRand.value) tipoSeleccionado = "REDONDEADO";
        if (rbCirc.value) tipoSeleccionado = "CIRCULO";

        datosSalida = {
            margen: mVal,
            radio: rVal,
            tipo: tipoSeleccionado,
            crearCapa: chkCapa.value,
            magenta: chkMagenta.value,
            agrupar: chkAgrupar.value
        };
        win.close(1);
    };

    btnCan.onClick = function() { win.close(0); };

    if (win.show() !== 1 || datosSalida === null) return;

    // --- CONFIGURACIÓN DE CAPA DE CORTE ---
    var capaObjetivo = doc.activeLayer;
    if (datosSalida.crearCapa) {
        var encontrarCapa = null;
        for (var i = 0; i < doc.layers.length; i++) {
            if (doc.layers[i].name.toUpperCase() === "CORTE") {
                encontrarCapa = doc.layers[i];
                break;
            }
        }
        if (encontrarCapa === null) {
            capaObjetivo = doc.layers.add();
            capaObjetivo.name = "CORTE";
        } else {
            capaObjetivo = encontrarCapa;
        }
    }

    // Factor de conversión
    var pt = 2.834645; 
    var margenPt = datosSalida.margen * pt;
    var radioPt = datosSalida.radio * pt;

    // Color Magenta Técnico
    var colorMagenta = new CMYKColor();
    colorMagenta.cyan = 0; colorMagenta.magenta = 100; colorMagenta.yellow = 0; colorMagenta.black = 0;

    // --- BUCLE PRINCIPAL: PROCESAR CADA OBJETO SELECCIONADO ---
    for (var n = 0; n < seleccionOriginal.length; n++) {
        var objetoAct = seleccionOriginal[n];
        
        // Medidas del objeto actual
        var bounds = objetoAct.visibleBounds; 
        var x = bounds[0];
        var y = bounds[1];
        var w = Math.abs(bounds[2] - bounds[0]);
        var h = Math.abs(bounds[1] - bounds[3]);

        // Determinar tipo automático por objeto
        var tipoFinal = datosSalida.tipo;
        if (tipoFinal === "AUTO") {
            var proporcion = w / h;
            tipoFinal = (proporcion >= 0.95 && proporcion <= 1.05) ? "CIRCULO" : "REDONDEADO";
        }

        var trazoCorte = null;

        if (tipoFinal === "RECTANGULO") {
            trazoCorte = capaObjetivo.pathItems.rectangle(y + margenPt, x - margenPt, w + (margenPt * 2), h + (margenPt * 2));
        } 
        else if (tipoFinal === "REDONDEADO") {
            trazoCorte = capaObjetivo.pathItems.roundedRectangle(y + margenPt, x - margenPt, w + (margenPt * 2), h + (margenPt * 2), radioPt, radioPt);
        } 
        else if (tipoFinal === "CIRCULO") {
            var diametro = Math.max(w, h) + (margenPt * 2);
            var centroX = x + (w / 2);
            var centroY = y - (h / 2);
            trazoCorte = capaObjetivo.pathItems.ellipse(centroY + (diametro / 2), centroX - (diametro / 2), diametro, diametro);
        } 
        else if (tipoFinal === "CONTORNO") {
            // Duplicado temporal para la silueta del objeto actual
            var copiaTemporal = objetoAct.duplicate();
            doc.selection = null;
            copiaTemporal.selected = true;
            
            try {
                // Invoca la ventana de desplazamiento de Illustrator
                app.executeMenuCommand('Adobe Offset Path');
                
                if (doc.selection.length > 0) {
                    trazoCorte = doc.selection[0];
                    trazoCorte.moveToBeginning(capaObjetivo);
                    copiaTemporal.remove();
                }
            } catch(e) {
                // Fallback por si cancelan la ventana nativa
                trazoCorte = capaObjetivo.pathItems.roundedRectangle(y + margenPt, x - margenPt, w + (margenPt * 2), h + (margenPt * 2), radioPt, radioPt);
                copiaTemporal.remove();
            }
        }

        // Aplicar estilo al trazo generado
        if (trazoCorte !== null) {
            trazoCorte.filled = false;
            if (datosSalida.magenta) {
                trazoCorte.strokeColor = colorMagenta;
                trazoCorte.strokeWidth = 1;
            }

            // Agrupar el objeto actual con su respectivo trazo de corte
            if (datosSalida.agrupar) {
                var grupoSticker = doc.groupItems.add();
                grupoSticker.name = "Sticker - " + (n + 1);
                objetoAct.moveToBeginning(grupoSticker);
                trazoCorte.moveToBeginning(grupoSticker);
            }
        }
    }

    doc.selection = null; // Limpiar mesa de trabajo al finalizar
}

ejecutarContornoPRO();