/*
    Espejo PRO (vinilo textil)
    Refleja la selección en su sitio, con opción de conservar el original.
    Desarrollado para Diego Tools.
*/

function ejecutarEspejo() {
    if (!app.documents || app.documents.length === 0) {
        alert("Abre un documento primero.");
        return;
    }

    var doc = app.activeDocument;
    var sel = doc.selection;
    if (!sel || sel.length === 0) {
        alert("Selecciona los objetos que quieres reflejar.");
        return;
    }

    var win = new Window("dialog", "Espejo PRO");
    win.orientation = "column";
    win.alignChildren = ["fill", "top"];
    win.margins = 15;
    win.spacing = 10;

    var pDir = win.add("panel", undefined, "Dirección");
    pDir.orientation = "column";
    pDir.alignChildren = ["left", "top"];
    pDir.margins = 12;
    pDir.spacing = 6;

    var rbHorizontal = pDir.add("radiobutton", undefined, "Horizontal (izquierda ↔ derecha)");
    var rbVertical = pDir.add("radiobutton", undefined, "Vertical (arriba ↕ abajo)");
    rbHorizontal.value = true;

    var pOps = win.add("panel", undefined, "Opciones");
    pOps.orientation = "column";
    pOps.alignChildren = ["left", "top"];
    pOps.margins = 12;

    var chkDuplicar = pOps.add("checkbox", undefined, "Conservar el original (crear copia reflejada)");
    chkDuplicar.value = false;

    var gBotones = win.add("group");
    gBotones.alignment = "right";
    gBotones.add("button", undefined, "Cancelar", { name: "cancel" });
    gBotones.add("button", undefined, "Reflejar", { name: "ok" });

    if (win.show() !== 1) return;

    var horizontal = rbHorizontal.value;
    var duplicar = chkDuplicar.value;

    var items = [];
    for (var i = 0; i < sel.length; i++) {
        items.push(sel[i]);
    }

    var hechos = 0;

    for (var k = 0; k < items.length; k++) {
        try {
            var it = items[k];
            if (duplicar) {
                it = it.duplicate();
            }

            var b = it.visibleBounds;
            var cx = (b[0] + b[2]) / 2;
            var cy = (b[1] + b[3]) / 2;

            var m = app.getIdentityMatrix();
            if (horizontal) {
                m.mValueA = -1;
                m.mValueTX = 2 * cx;
            } else {
                m.mValueD = -1;
                m.mValueTY = 2 * cy;
            }
            it.transform(m);
            hechos++;
        } catch (e) {
            // Un objeto bloqueado no debe detener el resto.
        }
    }

    alert("Objetos reflejados: " + hechos + (duplicar ? "\n(se conservaron los originales)." : "."), "Diego Tools");
}

ejecutarEspejo();
