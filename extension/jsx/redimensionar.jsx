
(function () {

    if (app.documents.length === 0) {
        alert("No hay documentos abiertos.");
        return;
    }

    var doc = app.activeDocument;

    if (doc.selection.length === 0) {
        alert("Selecciona uno o más objetos.");
        return;
    }

    var CM = 28.3464567;

    //========================
    // VENTANA
    //========================
    var w = new Window("dialog", "Redimensionar Objetos");

    w.orientation = "column";
    w.alignChildren = "fill";

    var g1 = w.add("group");
    g1.add("statictext", undefined, "Ancho (cm):");
    var txtAncho = g1.add("edittext", undefined, "7");
    txtAncho.characters = 8;

    var g2 = w.add("group");
    g2.add("statictext", undefined, "Alto (cm):");
    var txtAlto = g2.add("edittext", undefined, "2.5");
    txtAlto.characters = 8;

    var botones = w.add("group");
    botones.alignment = "center";

    botones.add("button", undefined, "Cancelar", {name:"cancel"});
    botones.add("button", undefined, "Aplicar", {name:"ok"});

    if (w.show() != 1)
        return;

    var ancho = parseFloat(txtAncho.text.replace(",", "."));
    var alto = parseFloat(txtAlto.text.replace(",", "."));

    if (isNaN(ancho) || isNaN(alto) || ancho <= 0 || alto <= 0) {
        alert("Introduce medidas válidas.");
        return;
    }

    ancho *= CM;
    alto *= CM;

    for (var i = 0; i < doc.selection.length; i++) {
        var item = doc.selection[i];
        item.width = ancho;
        item.height = alto;
    }

    alert(doc.selection.length + " objeto(s) redimensionados.");

})();