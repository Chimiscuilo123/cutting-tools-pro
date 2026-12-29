/*
    Marcas de Registro PRO
    Dibuja esquinas de corte y/o dianas de registro alrededor de cada mesa.
    Desarrollado para Diego Tools.
*/

function ejecutarMarcasRegistro() {
    if (!app.documents || app.documents.length === 0) {
        alert("Abre un documento primero.");
        return;
    }

    var doc = app.activeDocument;

    var win = new Window("dialog", "Marcas de Registro PRO");
    win.orientation = "column";
    win.alignChildren = ["fill", "top"];
    win.margins = 15;
    win.spacing = 10;

    var pTipo = win.add("panel", undefined, "Tipo de marca");
    pTipo.orientation = "column";
    pTipo.alignChildren = ["left", "top"];
    pTipo.margins = 12;
    pTipo.spacing = 6;

    var ddlTipo = pTipo.add("dropdownlist", undefined, ["Esquinas de corte", "Dianas de registro", "Ambas"]);
    ddlTipo.selection = 2;

    var chkLimpiar = pTipo.add("checkbox", undefined, "Limpiar marcas anteriores (capa MARCAS_REGISTRO)");
    chkLimpiar.value = true;

    var pMedidas = win.add("panel", undefined, "Medidas (mm)");
    pMedidas.orientation = "column";
    pMedidas.alignChildren = ["left", "top"];
    pMedidas.margins = 12;
    pMedidas.spacing = 6;

    var gL = pMedidas.add("group");
    gL.add("statictext", undefined, "Longitud de esquina:");
    var inLong = gL.add("edittext", undefined, "5");
    inLong.characters = 5;
    gL.add("statictext", undefined, "mm");

    var gS = pMedidas.add("group");
    gS.add("statictext", undefined, "Separación del borde:");
    var inSep = gS.add("edittext", undefined, "2");
    inSep.characters = 5;
    gS.add("statictext", undefined, "mm");

    var gD = pMedidas.add("group");
    gD.add("statictext", undefined, "Diámetro de diana:");
    var inDia = gD.add("edittext", undefined, "4");
    inDia.characters = 5;
    gD.add("statictext", undefined, "mm");

    var gT = pMedidas.add("group");
    gT.add("statictext", undefined, "Grosor de línea:");
    var inGrosor = gT.add("edittext", undefined, "0.25");
    inGrosor.characters = 5;
    gT.add("statictext", undefined, "mm");

    var pAlcance = win.add("panel", undefined, "Alcance");
    pAlcance.orientation = "column";
    pAlcance.alignChildren = ["left", "top"];
    pAlcance.margins = 12;

    var rbActiva = pAlcance.add("radiobutton", undefined, "Solo la mesa activa");
    var rbTodas = pAlcance.add("radiobutton", undefined, "Todas las mesas");
    rbActiva.value = true;

    var gBotones = win.add("group");
    gBotones.alignment = "right";
    gBotones.add("button", undefined, "Cancelar", { name: "cancel" });
    gBotones.add("button", undefined, "Generar marcas", { name: "ok" });

    if (win.show() !== 1) return;

    var longMM = parseFloat(inLong.text.replace(",", "."));
    var sepMM = parseFloat(inSep.text.replace(",", "."));
    var diaMM = parseFloat(inDia.text.replace(",", "."));
    var grosorMM = parseFloat(inGrosor.text.replace(",", "."));

    if (isNaN(longMM) || longMM <= 0 || isNaN(sepMM) || sepMM < 0 ||
        isNaN(diaMM) || diaMM <= 0 || isNaN(grosorMM) || grosorMM <= 0) {
        alert("Introduce medidas válidas en milímetros.");
        return;
    }

    var MM = 2.834645;
    var largo = longMM * MM;
    var sep = sepMM * MM;
    var diametro = diaMM * MM;
    var grosor = grosorMM * MM;

    var hacerEsquinas = (ddlTipo.selection.index === 0 || ddlTipo.selection.index === 2);
    var hacerDianas = (ddlTipo.selection.index === 1 || ddlTipo.selection.index === 2);

    var capa = null;
    for (var i = 0; i < doc.layers.length; i++) {
        if (doc.layers[i].name.toUpperCase() === "MARCAS_REGISTRO") {
            capa = doc.layers[i];
            break;
        }
    }
    if (capa === null) {
        capa = doc.layers.add();
        capa.name = "MARCAS_REGISTRO";
    }
    capa.locked = false;
    if (chkLimpiar.value) {
        capa.pageItems.removeAll();
    }
    capa.zOrder(ZOrderMethod.BRINGTOFRONT);

    var negro = new CMYKColor();
    negro.cyan = 0;
    negro.magenta = 0;
    negro.yellow = 0;
    negro.black = 100;

    function linea(x1, y1, x2, y2) {
        var p = capa.pathItems.add();
        p.setEntirePath([[x1, y1], [x2, y2]]);
        p.filled = false;
        p.stroked = true;
        p.strokeColor = negro;
        p.strokeWidth = grosor;
    }

    function circulo(cx, cy, d) {
        var p = capa.pathItems.ellipse(cy - (d / 2), cx - (d / 2), d, d);
        p.filled = false;
        p.stroked = true;
        p.strokeColor = negro;
        p.strokeWidth = grosor;
    }

    function esquinas(r) {
        linea(r[0] - sep - largo, r[1] - sep, r[0] - sep, r[1] - sep);
        linea(r[0] - sep, r[1] - sep - largo, r[0] - sep, r[1] - sep);

        linea(r[2] + sep, r[1] - sep, r[2] + sep + largo, r[1] - sep);
        linea(r[2] + sep, r[1] - sep - largo, r[2] + sep, r[1] - sep);

        linea(r[0] - sep - largo, r[3] + sep, r[0] - sep, r[3] + sep);
        linea(r[0] - sep, r[3] + sep, r[0] - sep, r[3] + sep + largo);

        linea(r[2] + sep, r[3] + sep, r[2] + sep + largo, r[3] + sep);
        linea(r[2] + sep, r[3] + sep, r[2] + sep, r[3] + sep + largo);
    }

    function diana(cx, cy) {
        circulo(cx, cy, diametro);
        circulo(cx, cy, diametro * 0.55);
        linea(cx - diametro * 0.8, cy, cx + diametro * 0.8, cy);
        linea(cx, cy - diametro * 0.8, cx, cy + diametro * 0.8);
    }

    function dianas(r) {
        var d = diametro / 2;
        diana(r[0] - sep - d, r[1] - sep - d);
        diana(r[2] + sep + d, r[1] - sep - d);
        diana(r[0] - sep - d, r[3] + sep + d);
        diana(r[2] + sep + d, r[3] + sep + d);
    }

    var mesas = [];
    if (rbTodas.value) {
        for (var m = 0; m < doc.artboards.length; m++) {
            mesas.push(doc.artboards[m]);
        }
    } else {
        mesas.push(doc.artboards[doc.artboards.getActiveArtboardIndex()]);
    }

    for (var k = 0; k < mesas.length; k++) {
        var r = mesas[k].artboardRect;
        if (hacerEsquinas) esquinas(r);
        if (hacerDianas) dianas(r);
    }

    alert("Marcas generadas en " + mesas.length + (mesas.length === 1 ? " mesa." : " mesas.") +
        "\n\nCapa: MARCAS_REGISTRO", "Diego Tools");
}

ejecutarMarcasRegistro();
