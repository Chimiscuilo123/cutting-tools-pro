/*
    Centrar en la Mesa PRO
    Centra la selección en la mesa activa (horizontal, vertical o ambos).
    Desarrollado para Diego Tools.
*/

function ejecutarCentrarEnMesa() {
    if (!app.documents || app.documents.length === 0) {
        alert("Abre un documento primero.");
        return;
    }

    var doc = app.activeDocument;
    var sel = doc.selection;
    if (!sel || sel.length === 0) {
        alert("Selecciona los objetos que quieres centrar.");
        return;
    }

    var win = new Window("dialog", "Centrar en la Mesa PRO");
    win.orientation = "column";
    win.alignChildren = ["fill", "top"];
    win.margins = 15;
    win.spacing = 10;

    var pEjes = win.add("panel", undefined, "Ejes");
    pEjes.orientation = "column";
    pEjes.alignChildren = ["left", "top"];
    pEjes.margins = 12;
    pEjes.spacing = 6;

    var chkH = pEjes.add("checkbox", undefined, "Centrar horizontalmente");
    var chkV = pEjes.add("checkbox", undefined, "Centrar verticalmente");
    chkH.value = true;
    chkV.value = true;

    var pMargen = win.add("panel", undefined, "Área de referencia");
    pMargen.orientation = "column";
    pMargen.alignChildren = ["left", "top"];
    pMargen.margins = 12;

    var rbMesa = pMargen.add("radiobutton", undefined, "Mesa activa completa");
    var rbUtil = pMargen.add("radiobutton", undefined, "Mesa activa menos un margen");
    rbMesa.value = true;

    var gM = pMargen.add("group");
    gM.add("statictext", undefined, "Margen:");
    var inMargen = gM.add("edittext", undefined, "0");
    inMargen.characters = 5;
    gM.add("statictext", undefined, "mm");

    inMargen.enabled = false;
    rbUtil.onClick = function () { inMargen.enabled = true; };
    rbMesa.onClick = function () { inMargen.enabled = false; };

    var gBotones = win.add("group");
    gBotones.alignment = "right";
    gBotones.add("button", undefined, "Cancelar", { name: "cancel" });
    gBotones.add("button", undefined, "Centrar", { name: "ok" });

    if (win.show() !== 1) return;

    if (!chkH.value && !chkV.value) {
        alert("Marca al menos un eje.");
        return;
    }

    var MM = 2.834645;
    var margen = 0;
    if (rbUtil.value) {
        margen = parseFloat(inMargen.text.replace(",", "."));
        if (isNaN(margen) || margen < 0) {
            alert("El margen debe ser un número mayor o igual a cero.");
            return;
        }
        margen = margen * MM;
    }

    // Unión de los límites de la selección
    var minX = 1e20;
    var minY = 1e20;
    var maxX = -1e20;
    var maxY = -1e20;

    var items = [];
    for (var i = 0; i < sel.length; i++) {
        items.push(sel[i]);
        var b = sel[i].visibleBounds;
        if (b[0] < minX) minX = b[0];
        if (b[1] < minY) minY = b[1];
        if (b[2] > maxX) maxX = b[2];
        if (b[3] > maxY) maxY = b[3];
    }

    var ab = doc.artboards[doc.artboards.getActiveArtboardIndex()].artboardRect;
    var centroMesaX = (ab[0] + ab[2]) / 2;
    var centroMesaY = (ab[1] + ab[3]) / 2;

    // Si se pide margen, el centro útil no cambia (el margen es simétrico),
    // pero se valida que la selección quepa.
    var anchoMesa = Math.abs(ab[2] - ab[0]) - (margen * 2);
    var altoMesa = Math.abs(ab[3] - ab[1]) - (margen * 2);

    if (margen > 0) {
        var anchoSel = maxX - minX;
        var altoSel = maxY - minY;
        if (anchoSel > anchoMesa || altoSel > altoMesa) {
            alert("La selección es más grande que el área útil con ese margen.\nSe centrará igualmente.");
        }
    }

    var dx = 0;
    var dy = 0;

    if (chkH.value) {
        dx = centroMesaX - ((minX + maxX) / 2);
    }
    if (chkV.value) {
        dy = centroMesaY - ((minY + maxY) / 2);
    }

    var movidos = 0;
    for (var k = 0; k < items.length; k++) {
        try {
            items[k].translate(dx, dy);
            movidos++;
        } catch (e) {
            // Objetos bloqueados se omiten.
        }
    }

    alert("Objetos centrados: " + movidos, "Diego Tools");
}

ejecutarCentrarEnMesa();
