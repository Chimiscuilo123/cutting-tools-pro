
function crearGuiasDeCorteMM() {
    if (app.documents.length === 0) {
        alert("Abre un documento primero.");
        return;
    }

    var doc = app.activeDocument;
    var seleccion = doc.selection;

    if (!seleccion || seleccion.length === 0) {
        alert("Por favor, selecciona los objetos sobre los cuales generar las líneas.");
        return;
    }

    // Factor de conversión: 1 mm = 2.83464567 puntos
    var mmToPt = 2.83464567;

    // --- INTERFAZ GRÁFICA (DIALOG) ---
    var win = new Window("dialog", "Configurador Avanzado de Líneas de Corte (mm)");
    win.orientation = "column";
    win.alignChildren = ["fill", "top"];
    win.spacing = 12;
    win.margins = 15;

    // 1. Panel de Tipo de Líneas
    var panelTipos = win.add("panel", undefined, "Orientación y Ubicación");
    panelTipos.orientation = "column";
    panelTipos.alignChildren = ["left", "top"];
    panelTipos.margins = 10;
    panelTipos.spacing = 6;

    var chkVerticales = panelTipos.add("checkbox", undefined, "Líneas Verticales");
    chkVerticales.value = true;

    var chkHorizontales = panelTipos.add("checkbox", undefined, "Líneas Horizontales");
    chkHorizontales.value = true;

    var chkBordes = panelTipos.add("checkbox", undefined, "Incluir Bordes Exteriores");
    chkBordes.value = true;

    // 2. Panel de Extensión (Sobresalir)
    var panelExtension = win.add("panel", undefined, "Límites de Líneas");
    panelExtension.orientation = "column";
    panelExtension.alignChildren = ["left", "top"];
    panelExtension.margins = 10;

    var chkSalir = panelExtension.add("checkbox", undefined, "Sobresalir / Salir de los objetos");
    chkSalir.value = true;

    var grpSangrado = panelExtension.add("group");
    grpSangrado.add("statictext", undefined, "Distancia exterior (mm):");
    var txtSangrado = grpSangrado.add("edittext", undefined, "5"); // 5 mm por defecto
    txtSangrado.characters = 5;
    txtSangrado.enabled = true;

    chkSalir.onClick = function() {
        txtSangrado.enabled = chkSalir.value;
    };

    // 3. Panel de Estilo y Color
    var panelEstilo = win.add("panel", undefined, "Estilo y Color de Línea");
    panelEstilo.orientation = "column";
    panelEstilo.alignChildren = ["left", "top"];
    panelEstilo.margins = 10;
    panelEstilo.spacing = 8;

    // Grosor en mm
    var grpGrosor = panelEstilo.add("group");
    grpGrosor.add("statictext", undefined, "Grosor (mm):");
    var txtGrosor = grpGrosor.add("edittext", undefined, "0.2"); // 0.2 mm por defecto
    txtGrosor.characters = 5;

    // Colores Predefinidos
    var grpPredefinidos = panelEstilo.add("group");
    grpPredefinidos.add("statictext", undefined, "Color predefinido:");
    var dropdownColors = grpPredefinidos.add("dropdownlist", undefined, [
        "Rojo (#FF0000)",
        "Negro (#000000)",
        "Cian / Muestra (#00FFFF)",
        "Magenta (#FF00FF)",
        "Verde (#00FF00)",
        "Azul (#0000FF)",
        "Personalizado (HEX)"
    ]);
    dropdownColors.selection = 0;

    // Color HEX manual
    var grpHex = panelEstilo.add("group");
    grpHex.add("statictext", undefined, "Código HEX:");
    var txtHex = grpHex.add("edittext", undefined, "FF0000");
    txtHex.characters = 8;

    // Botón Color Picker (Gotero)
    var btnColorPicker = panelEstilo.add("button", undefined, "🎨 Selector de Color (Gotero)");

    var pickedColor = null;

    dropdownColors.onChange = function() {
        var sel = dropdownColors.selection.index;
        switch(sel) {
            case 0: txtHex.text = "FF0000"; break; // Rojo
            case 1: txtHex.text = "000000"; break; // Negro
            case 2: txtHex.text = "00FFFF"; break; // Cian
            case 3: txtHex.text = "FF00FF"; break; // Magenta
            case 4: txtHex.text = "00FF00"; break; // Verde
            case 5: txtHex.text = "0000FF"; break; // Azul
        }
        pickedColor = null;
    };

    btnColorPicker.onClick = function() {
        var c = strokeColorPicker();
        if (c) {
            pickedColor = c;
            dropdownColors.selection = 6;
            var hexR = (c.red < 16 ? "0" : "") + Math.round(c.red).toString(16);
            var hexG = (c.green < 16 ? "0" : "") + Math.round(c.green).toString(16);
            var hexB = (c.blue < 16 ? "0" : "") + Math.round(c.blue).toString(16);
            txtHex.text = (hexR + hexG + hexB).toUpperCase();
        }
    };

    // Botones OK / Cancelar
    var grpBotones = win.add("group");
    grpBotones.alignment = "right";
    grpBotones.add("button", undefined, "Cancelar", {name: "cancel"});
    grpBotones.add("button", undefined, "Generar Líneas", {name: "ok"});

    if (win.show() !== 1) return;

    // --- PROCESAR CONFIGURACIÓN ---
    var hacerVerticales = chkVerticales.value;
    var hacerHorizontales = chkHorizontales.value;
    var incluirBordes = chkBordes.value;

    if (!hacerVerticales && !hacerHorizontales) {
        alert("Debes seleccionar al menos una orientación (Vertical u Horizontal).");
        return;
    }

    // Convertir mm a pt para el grosor de línea
    var grosorMM = parseFloat(txtGrosor.text);
    if (isNaN(grosorMM) || grosorMM <= 0) grosorMM = 0.2;
    var grosorPt = grosorMM * mmToPt;

    // Convertir mm a pt para el sangrado / extensión
    var sangradoPt = 0;
    if (chkSalir.value) {
        var sangradoMM = parseFloat(txtSangrado.text);
        if (isNaN(sangradoMM) || sangradoMM < 0) sangradoMM = 5;
        sangradoPt = sangradoMM * mmToPt;
    }

    // Definir objeto RGBColor final
    var lineColor = new RGBColor();

    if (pickedColor !== null) {
        lineColor = pickedColor;
    } else {
        var hex = txtHex.text.replace("#", "");
        if (hex.length !== 6) hex = "FF0000";
        lineColor.red = parseInt(hex.substring(0, 2), 16);
        lineColor.green = parseInt(hex.substring(2, 4), 16);
        lineColor.blue = parseInt(hex.substring(4, 6), 16);
    }

    // --- RECOPILAR COORDENADAS DE OBJETOS ---
    var xCoords = [];
    var yCoords = [];

    var overallLeft = Infinity;
    var overallTop = -Infinity;
    var overallRight = -Infinity;
    var overallBottom = Infinity;

    for (var i = 0; i < seleccion.length; i++) {
        var obj = seleccion[i];
        if (obj.typename === "GroupItem" && obj.pageItems.length > 0) {
            for (var j = 0; j < obj.pageItems.length; j++) {
                extraerLimites(obj.pageItems[j]);
            }
        } else {
            extraerLimites(obj);
        }
    }

    function extraerLimites(item) {
        var b = item.visibleBounds; // [left, top, right, bottom]
        xCoords.push(b[0]);
        xCoords.push(b[2]);
        yCoords.push(b[1]);
        yCoords.push(b[3]);

        if (b[0] < overallLeft) overallLeft = b[0];
        if (b[1] > overallTop) overallTop = b[1];
        if (b[2] > overallRight) overallRight = b[2];
        if (b[3] < overallBottom) overallBottom = b[3];
    }

    // Filtrar coordenadas duplicadas
    function filtrarUnicos(arr) {
        arr.sort(function(a, b) { return a - b; });
        var unicos = [];
        for (var k = 0; k < arr.length; k++) {
            if (k === 0 || Math.abs(arr[k] - unicos[unicos.length - 1]) > 1) {
                unicos.push(arr[k]);
            }
        }
        return unicos;
    }

    var xUnicos = filtrarUnicos(xCoords);
    var yUnicos = filtrarUnicos(yCoords);

    // Si el usuario eligió QUITAR los bordes exteriores:
    if (!incluirBordes) {
        if (xUnicos.length > 2) {
            xUnicos.shift();
            xUnicos.pop();
        } else if (xUnicos.length <= 2) {
            xUnicos = [];
        }

        if (yUnicos.length > 2) {
            yUnicos.shift();
            yUnicos.pop();
        } else if (yUnicos.length <= 2) {
            yUnicos = [];
        }
    }

    // Crear capa dedicada
    var capaLineas = doc.layers.add();
    capaLineas.name = "Líneas de Corte";

    // --- DIBUJAR LÍNEAS VERTICALES ---
    if (hacerVerticales) {
        for (var v = 0; v < xUnicos.length; v++) {
            var lineV = capaLineas.pathItems.add();
            lineV.setEntirePath([
                [xUnicos[v], overallTop + sangradoPt],
                [xUnicos[v], overallBottom - sangradoPt]
            ]);
            lineV.stroked = true;
            lineV.strokeColor = lineColor;
            lineV.strokeWidth = grosorPt;
            lineV.filled = false;
        }
    }

    // --- DIBUJAR LÍNEAS HORIZONTALES ---
    if (hacerHorizontales) {
        for (var h = 0; h < yUnicos.length; h++) {
            var lineH = capaLineas.pathItems.add();
            lineH.setEntirePath([
                [overallLeft - sangradoPt, yUnicos[h]],
                [overallRight + sangradoPt, yUnicos[h]]
            ]);
            lineH.stroked = true;
            lineH.strokeColor = lineColor;
            lineH.strokeWidth = grosorPt;
            lineH.filled = false;
        }
    }
}

// Selector de color del sistema
function strokeColorPicker() {
    var dummy = app.activeDocument.pathItems.add();
    dummy.stroked = true;
    dummy.strokeColor = app.activeDocument.defaultStrokeColor;
    
    if (app.showColorPicker(dummy.strokeColor)) {
        var col = dummy.strokeColor;
        dummy.remove();
        if (col.typename === "RGBColor") {
            return col;
        } else if (col.typename === "CMYKColor") {
            var rgb = new RGBColor();
            rgb.red = Math.round(255 * (1 - col.cyan / 100) * (1 - col.black / 100));
            rgb.green = Math.round(255 * (1 - col.magenta / 100) * (1 - col.black / 100));
            rgb.blue = Math.round(255 * (1 - col.yellow / 100) * (1 - col.black / 100));
            return rgb;
        }
    }
    dummy.remove();
    return null;
}

crearGuiasDeCorteMM();