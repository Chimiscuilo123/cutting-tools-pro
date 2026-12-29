/*
    Acomodar Objetos PRO (Nesting Inteligente por Bloques)
    Desarrollado para Diego Tools
    Ordena por tamaño, rota para optimizar y crea nuevas mesas si falta espacio.
*/

function ejecutarAcomodarObjetosPRO() {
    if (app.documents.length === 0) { 
        alert("Por favor, abre un documento en Illustrator."); 
        return; 
    }
    
    var doc = app.activeDocument;
    if (doc.selection.length === 0) { 
        alert("Selecciona todos los objetos descabalados que deseas acomodar."); 
        return; 
    }

    // --- INTERFAZ SCRIPTUI ---
    var win = new Window("dialog", "Acomodar Objetos PRO");
    win.orientation = "column"; win.alignChildren = ["fill", "top"]; win.margins = 15;

    // Panel de Configuración
    var pConfig = win.add("panel", undefined, "Configuración de Espaciado");
    pConfig.orientation = "column"; pConfig.alignChildren = ["left", "top"]; pConfig.margins = 15;
    
    var gX = pConfig.add("group");
    gX.add("statictext", undefined, "Espacio Horizontal (X):");
    var inX = gX.add("edittext", undefined, "2"); inX.characters = 5;
    gX.add("statictext", undefined, "mm");
    
    var gY = pConfig.add("group");
    gY.add("statictext", undefined, "Espacio Vertical (Y) :");
    var inY = gY.add("edittext", undefined, "2"); inY.characters = 5;
    gY.add("statictext", undefined, "mm");

    // Panel de Opciones
    var pOps = win.add("panel", undefined, "Opciones de Optimización");
    pOps.orientation = "column"; pOps.alignChildren = ["left", "top"]; pOps.margins = 15;
    
    var chkCentrar = pOps.add("checkbox", undefined, "Centrar conjunto en la mesa");
    var chkRotar   = pOps.add("checkbox", undefined, "Rotar automáticamente (90°) para optimizar");
    var chkMesas   = pOps.add("checkbox", undefined, "Crear otra mesa si los objetos no caben");
    
    chkCentrar.value = true;
    chkRotar.value = true;
    chkMesas.value = true;

    // Botones
    var gBtns = win.add("group"); gBtns.alignment = "right";
    var btnCan = gBtns.add("button", undefined, "Cancelar", {name:"cancel"});
    var btnAcomodar = gBtns.add("button", undefined, "Acomodar", {name:"ok"});

    var datosSalida = null;

    btnAcomodar.onClick = function() {
        var xVal = parseFloat(inX.text);
        var yVal = parseFloat(inY.text);
        if (isNaN(xVal) || xVal < 0 || isNaN(yVal) || yVal < 0) {
            alert("Introduce valores de espaciado válidos.");
            return;
        }
        datosSalida = {
            espacioX: xVal,
            espacioY: yVal,
            centrar: chkCentrar.value,
            rotarAuto: chkRotar.value,
            crearMesas: chkMesas.value
        };
        win.close(1);
    };

    btnCan.onClick = function() { win.close(0); };

    if (win.show() !== 1 || datosSalida === null) return;

    // --- MOTOR DE ACOMODO INTELIGENTE (NESTING DE BLOQUES) ---
    var pt = 2.834645; // 1 mm = 2.834645 pt
    var espX = datosSalida.espacioX * pt;
    var espY = datosSalida.espacioY * pt;

    // 1. Recolectar objetos e información de sus tamaños reales iniciales
    var items = [];
    for (var s = 0; s < doc.selection.length; s++) {
        var obj = doc.selection[s];
        var bounds = obj.visibleBounds;
        var w = Math.abs(bounds[2] - bounds[0]);
        var h = Math.abs(bounds[1] - bounds[3]);
        
        // Si la optimización por rotación está activa y el objeto es más alto que ancho,
        // lo guardamos marcado para acostarlo de fábrica y aprovechar mejor las filas.
        var requiereRotarOriginal = false;
        if (datosSalida.rotarAuto && h > w) {
            var temp = w; w = h; h = temp; // Intercambio de dimensiones en simulación
            requiereRotarOriginal = true;
        }

        items.push({
            elemento: obj,
            ancho: w,
            alto: h,
            rotar: requiereRotarOriginal,
            area: w * h
        });
    }

    // 2. ORDENAR DE MAYOR A MENOR TAMAÑO (Algoritmo clave para evitar huecos gigantes)
    items.sort(function(a, b) {
        return b.area - a.area;
    });

    // 3. Obtener dimensiones de la mesa de trabajo inicial
    var indiceMesaActual = doc.artboards.getActiveArtboardIndex();
    var artboardActivo = doc.artboards[indiceMesaActual];
    var abRect = artboardActivo.artboardRect;
    var limiteW = Math.abs(abRect[2] - abRect[0]);
    var limiteH = Math.abs(abRect[1] - abRect[3]);

    var origenX = abRect[0];
    var origenY = abRect[1];

    var coordX = 0;
    var coordY = 0;
    var altoMaxFilaActual = 0;
    var mesasCreadasContador = 1;

    // --- EJECUCIÓN DEL BUCLE DE ACOMODO ---
    for (var i = 0; i < items.length; i++) {
        var item = items[i];
        
        // Si el objeto actual se pasa del ancho de la mesa, saltamos a la siguiente fila abajo
        if (coordX + item.ancho > limiteW) {
            coordX = 0;
            coordY += altoMaxFilaActual + espY;
            altoMaxFilaActual = 0;
        }

        // Si el objeto se pasa también del alto disponible de la mesa actual...
        if (coordY + item.alto > limiteH) {
            if (datosSalida.crearMesas) {
                // CREAR NUEVA MESA DE TRABAJO AUTOMÁTICAMENTE
                var separacionMesas = 150; // Puntos de separación en el lienzo
                var nuevaIzq = abRect[0] + (limiteW + separacionMesas) * mesasCreadasContador;
                var nuevaTop = abRect[1];
                
                var nuevaMesa = doc.artboards.add([nuevaIzq, nuevaTop, nuevaIzq + limiteW, nuevaTop - limiteH]);
                nuevaMesa.name = "Acomodo - Parte " + (mesasCreadasContador + 1);
                
                // Resetear coordenadas apuntando a la nueva mesa fantasma
                origenX = nuevaIzq;
                origenY = nuevaTop;
                coordX = 0;
                coordY = 0;
                altoMaxFilaActual = 0;
                mesasCreadasContador++;
            } else {
                // Si el usuario desactivó crear mesas nuevas, acumula hacia abajo en el vacío técnico
                if (coordX > 0) {
                    coordX = 0;
                    coordY += altoMaxFilaActual + espY;
                    altoMaxFilaActual = 0;
                }
            }
        }

        // Aplicar rotación física real si el cálculo determinó que entra mejor optimizado
        if (item.rotar) {
            item.elemento.rotate(90, true, true, true, true, Transformation.CENTER);
        }

        // Mover el objeto físicamente a su coordenada asignada de la grilla optimizada
        item.elemento.left = origenX + coordX;
        item.elemento.top = origenY - coordY;

        // Registrar el objeto más alto de la fila actual para saber cuánto debe saltar el renglón
        if (item.alto > altoMaxFilaActual) {
            altoMaxFilaActual = item.alto;
        }

        // Desplazar el puntero X para el siguiente sticker de la lista
        coordX += item.ancho + espX;
    }

    // --- SISTEMA DE ENCAJAR SEGURO (SIN ERROR 'PARM') ---
    doc.artboards.setActiveArtboardIndex(doc.artboards.length - 1);
    if (doc.views.length > 0) {
        doc.views[0].zoom = 1; // Reseteo de visualización seguro
    }

    // Reporte final al operario
    var textoResumen = "¡Acomodo Masivo Completado!\n\n" +
                       "• Objetos ordenados y procesados: " + items.length + "\n" +
                       "• Total de mesas de trabajo ocupadas: " + mesasCreadasContador;
    
    if (mesasCreadasContador > 1) {
        textoResumen += "\n\n(Se crearon " + (mesasCreadasContador - 1) + " mesas adicionales automáticamente porque el material no bastaba).";
    }

    alert(textoResumen, "Diego Tools");
}

ejecutarAcomodarObjetosPRO();