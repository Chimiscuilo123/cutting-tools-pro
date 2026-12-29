/*
    Ajustar a la Cama PRO
    Escala la selección para que quepa en la mesa activa, conservando proporciones
    y la posición relativa entre objetos.
    Desarrollado para Diego Tools.
*/

function ejecutarAjustarACama() {
    if (!app.documents || app.documents.length === 0) {
        alert("Abre un documento primero.");
        return;
    }

    var doc = app.activeDocument;
    var sel = doc.selection;
    if (!sel || sel.length === 0) {
        alert("Selecciona los objetos que quieres ajustar a la mesa.");
        return;
    }

    var win = new Window("dialog", "Ajustar a la Cama PRO");
    win.orientation = "column";
    win.alignChildren = ["fill", "top"];
    win.margins = 15;
    win.spacing = 10;

    var pOps = win.add("panel", undefined, "Ajuste");
    pOps.orientation = "column";
    pOps.alignChildren = ["left", "top"];
    pOps.margins = 12;
    pOps.spacing = 6;

    var gM = pOps.add("group");
    gM.add("statictext", undefined, "Margen alrededor:");
    var inMargen = gM.add("edittext", undefined, "2");
    inMargen.characters = 5;
    gM.add("statictext", undefined, "mm");

    var chkSoloReducir = pOps.add("checkbox", undefined, "Solo reducir (nunca ampliar)");
    chkSoloReducir.value = true;

    var chkCentrar = pOps.add("checkbox", undefined, "Centrar el resultado en la mesa");
    chkCentrar.value = true;

    var info = win.add("statictext", undefined, "Se conservan las proporciones y las capas.");
    info.enabled = false;

    var gBotones = win.add("group");
    gBotones.alignment = "right";
    gBotones.add("button", undefined, "Cancelar", { name: "cancel" });
    gBotones.add("button", undefined, "Ajustar", { name: "ok" });

    if (win.show() !== 1) return;

    var MM = 2.834645;
    var margenMM = parseFloat(inMargen.text.replace(",", "."));
    if (isNaN(margenMM) || margenMM < 0) {
        alert("El margen debe ser un número mayor o igual a cero.");
        return;
    }
    var margen = margenMM * MM;

    var ab = doc.artboards[doc.artboards.getActiveArtboardIndex()].artboardRect;
    var anchoMesa = Math.abs(ab[2] - ab[0]) - (margen * 2);
    var altoMesa = Math.abs(ab[3] - ab[1]) - (margen * 2);

    if (anchoMesa <= 0 || altoMesa <= 0) {
        alert("El margen es demasiado grande para esta mesa.");
        return;
    }

    var minX = 1e20;
    var minY = 1e20;
    var maxX = -1e20;
    var maxY = -1e20;

    var items = [];
    for (var i = 0; i < sel.length; i++) {
        var b = sel[i].visibleBounds;
        items.push({ obj: sel[i], b: [b[0], b[1], b[2], b[3]] });
        if (b[0] < minX) minX = b[0];
        if (b[1] < minY) minY = b[1];
        if (b[2] > maxX) maxX = b[2];
        if (b[3] > maxY) maxY = b[3];
    }

    var anchoSel = maxX - minX;
    var altoSel = maxY - minY;

    if (anchoSel <= 0 || altoSel <= 0) {
        alert("La selección no tiene un tamaño medible.");
        return;
    }

    var factor = Math.min(anchoMesa / anchoSel, altoMesa / altoSel);

    if (chkSoloReducir.value && factor > 1) {
        factor = 1;
    }

    if (Math.abs(factor - 1) < 0.0005) {
        alert("La selección ya cabe en la mesa; no hay nada que escalar.", "Diego Tools");
        return;
    }

    var nuevoAncho = anchoSel * factor;
    var nuevoAlto = altoSel * factor;

    var destinoX = ab[0] + margen;
    var destinoY = ab[1] + margen;

    if (chkCentrar.value) {
        destinoX += (anchoMesa - nuevoAncho) / 2;
        destinoY += (altoMesa - nuevoAlto) / 2;
    }

    var escalados = 0;
    var porcentaje = factor * 100;

    for (var k = 0; k < items.length; k++) {
        try {
            var it = items[k].obj;
            var b0 = items[k].b;
            var relX = b0[0] - minX;
            var relY = b0[1] - minY;

            it.resize(porcentaje, porcentaje, true, true, true, true, porcentaje, Transformation.TOPLEFT);

            var b1 = it.visibleBounds;
            var objetivoX = destinoX + (relX * factor);
            var objetivoY = destinoY + (relY * factor);

            it.translate(objetivoX - b1[0], objetivoY - b1[1]);
            escalados++;
        } catch (e) {
            // Objetos bloqueados se omiten.
        }
    }

    doc.selection = null;

    alert("Objetos ajustados: " + escalados +
        "\nEscala aplicada: " + (Math.round(factor * 1000) / 10) + " %", "Diego Tools");
}

ejecutarAjustarACama();
