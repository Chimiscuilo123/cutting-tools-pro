
(function () {
    if (app.documents.length === 0 || app.activeDocument.selection.length === 0) {
        alert("Selecciona todas tus columnas de círculos/imágenes en la mesa de trabajo.");
        return;
    }

    var doc = app.activeDocument;
    var cutColor = new RGBColor();
    cutColor.red = 255;
    cutColor.green = 0;
    cutColor.blue = 0;

    // 1. EXTRAER TODOS LOS CÍRCULOS INDIVIDUALES DE LA SELECCIÓN
    var rawCircles = [];

    function collectItems(item) {
        if (item.typename === "GroupItem") {
            if (item.clipped) {
                for (var i = 0; i < item.pageItems.length; i++) {
                    if (item.pageItems[i].clipping) {
                        rawCircles.push(item.pageItems[i].geometricBounds);
                        return;
                    }
                }
            } else {
                for (var j = 0; j < item.pageItems.length; j++) {
                    collectItems(item.pageItems[j]);
                }
            }
        } else if (item.typename === "CompoundPathItem") {
            for (var k = 0; k < item.pathItems.length; k++) {
                rawCircles.push(item.pathItems[k].geometricBounds);
            }
        } else if (item.typename === "PathItem") {
            if (item.filled || item.stroked || item.clipping) {
                rawCircles.push(item.geometricBounds);
            }
        } else if (item.typename === "PlacedItem" || item.typename === "RasterItem") {
            rawCircles.push(item.geometricBounds);
        }
    }

    for (var s = 0; s < doc.selection.length; s++) {
        collectItems(doc.selection[s]);
    }

    if (rawCircles.length === 0) {
        alert("No se detectaron círculos válidos en la selección.");
        return;
    }

    var circles = [];
    for (var i = 0; i < rawCircles.length; i++) {
        var b = rawCircles[i];
        var w = b[2] - b[0];
        var h = b[1] - b[3];
        if (w < 5 || h < 5) continue;
        circles.push({
            cx: b[0] + w / 2,
            cy: b[3] + h / 2,
            r: Math.max(w, h) / 2
        });
    }

    // 2. AGRUPAR CÍRCULOS POR COLUMNAS VERTICALES
    circles.sort(function (a, b) { return a.cx - b.cx; });

    var columns = [];
    for (var i = 0; i < circles.length; i++) {
        var c = circles[i];
        var placed = false;
        for (var colIdx = 0; colIdx < columns.length; colIdx++) {
            if (Math.abs(c.cx - columns[colIdx][0].cx) < c.r * 0.8) {
                columns[colIdx].push(c);
                placed = true;
                break;
            }
        }
        if (!placed) {
            columns.push([c]);
        }
    }

    for (var colIdx = 0; colIdx < columns.length; colIdx++) {
        columns[colIdx].sort(function (a, b) { return b.cy - a.cy; });
    }

    var cutLayer = doc.layers.add();
    cutLayer.name = "Snake_Cut_Contorno";

    // Función auxiliar para dibujar un arco Bézier exacto entre dos ángulos
    function appendArc(pathItem, cx, cy, R, startAng, endAng, reuseFirstPoint) {
        var totalAng = endAng - startAng;
        var steps = Math.max(1, Math.ceil(Math.abs(totalAng) / (Math.PI / 2)));
        var stepAng = totalAng / steps;
        var k = (4 / 3) * Math.tan(stepAng / 4);

        for (var s = 0; s <= steps; s++) {
            var ang = startAng + s * stepAng;
            var cosA = Math.cos(ang);
            var sinA = Math.sin(ang);
            var px = cx + R * cosA;
            var py = cy + R * sinA;

            var tx = -sinA * R * k;
            var ty = cosA * R * k;

            var pt;
            if (s === 0 && reuseFirstPoint) {
                pt = pathItem.pathPoints[pathItem.pathPoints.length - 1];
            } else {
                pt = pathItem.pathPoints.add();
                pt.anchor = [px, py];
                pt.pointType = PointType.SMOOTH;
                if (s === 0) pt.leftDirection = [px, py];
            }

            if (s > 0) {
                pt.leftDirection = [px - tx, py - ty];
            }
            if (s < steps) {
                pt.rightDirection = [px + tx, py + ty];
            } else {
                pt.rightDirection = [px, py];
            }
        }
    }

    // 3. GENERAR TRAZADO CONTINUO Y CERRADO ALREDEDOR DE CADA COLUMNA
    function renderSnakeCut(bleedOffset, wrapAngleDeg, strokeW, closeLoop) {
        while (cutLayer.pageItems.length > 0) {
            cutLayer.pageItems[0].remove();
        }

        var alpha = (wrapAngleDeg * Math.PI) / 180;

        for (var colIdx = 0; colIdx < columns.length; colIdx++) {
            var col = columns[colIdx];
            var colGroup = cutLayer.groupItems.add();
            colGroup.name = "Columna_Snake_" + (colIdx + 1);

            if (closeLoop) {
                // UN SOLO TRAZADO CONTINUO CERRADO (Baja por strand 0 y sube por strand 1 uniéndose arriba y abajo)
                var pathItem = colGroup.pathItems.add();
                pathItem.filled = false;
                pathItem.stroked = true;
                pathItem.strokeWidth = strokeW;
                pathItem.strokeColor = cutColor;

                // Bajada (desde polo norte del primer círculo hasta polo sur del último)
                for (var i = 0; i < col.length; i++) {
                    var c = col[i];
                    var R = c.r + bleedOffset;
                    var side = i % 2;
                    var reuse = (i > 0);

                    if (side === 0) {
                        var aStart = (i === 0) ? (Math.PI / 2) : (Math.PI / 2 - alpha);
                        var aEnd   = (i === col.length - 1) ? (3 * Math.PI / 2) : (3 * Math.PI / 2 + alpha);
                        appendArc(pathItem, c.cx, c.cy, R, aStart, aEnd, reuse);
                    } else {
                        var aStart = (i === 0) ? (Math.PI / 2) : (Math.PI / 2 + alpha);
                        var aEnd   = (i === col.length - 1) ? (-Math.PI / 2) : (-Math.PI / 2 - alpha);
                        appendArc(pathItem, c.cx, c.cy, R, aStart, aEnd, reuse);
                    }
                }

                // Subida (desde polo sur del último círculo hasta polo norte del primero)
                for (var i = col.length - 1; i >= 0; i--) {
                    var c = col[i];
                    var R = c.r + bleedOffset;
                    var side = (i + 1) % 2; // Lado opuesto al de bajada

                    if (side === 0) {
                        // Lado IZQUIERDO de abajo hacia arriba (de 3*PI/2 a PI/2)
                        var aStart = (i === col.length - 1) ? (3 * Math.PI / 2) : (3 * Math.PI / 2 + alpha);
                        var aEnd   = (i === 0) ? (Math.PI / 2) : (Math.PI / 2 - alpha);
                        appendArc(pathItem, c.cx, c.cy, R, aStart, aEnd, true);
                    } else {
                        // Lado DERECHO de abajo hacia arriba (de -PI/2 a PI/2)
                        var aStart = (i === col.length - 1) ? (-Math.PI / 2) : (-Math.PI / 2 - alpha);
                        var aEnd   = (i === 0) ? (Math.PI / 2) : (Math.PI / 2 + alpha);
                        appendArc(pathItem, c.cx, c.cy, R, aStart, aEnd, true);
                    }
                }

                // Eliminar nodo duplicado del polo norte y cerrar el trazado
                if (pathItem.pathPoints.length > 2) {
                    var firstPt = pathItem.pathPoints[0];
                    var lastPt = pathItem.pathPoints[pathItem.pathPoints.length - 1];
                    firstPt.leftDirection = lastPt.leftDirection;
                    lastPt.remove();
                }
                pathItem.closed = true;

            } else {
                // Dos líneas separadas pero tocándose exactamente en los polos superior e inferior
                for (var strand = 0; strand < 2; strand++) {
                    var pathItem = colGroup.pathItems.add();
                    pathItem.filled = false;
                    pathItem.stroked = true;
                    pathItem.strokeWidth = strokeW;
                    pathItem.strokeColor = cutColor;

                    for (var i = 0; i < col.length; i++) {
                        var c = col[i];
                        var R = c.r + bleedOffset;
                        var side = (i + strand) % 2;
                        var reuse = (i > 0);

                        if (side === 0) {
                            var aStart = (i === 0) ? (Math.PI / 2) : (Math.PI / 2 - alpha);
                            var aEnd   = (i === col.length - 1) ? (3 * Math.PI / 2) : (3 * Math.PI / 2 + alpha);
                            appendArc(pathItem, c.cx, c.cy, R, aStart, aEnd, reuse);
                        } else {
                            var aStart = (i === 0) ? (Math.PI / 2) : (Math.PI / 2 + alpha);
                            var aEnd   = (i === col.length - 1) ? (-Math.PI / 2) : (-Math.PI / 2 - alpha);
                            appendArc(pathItem, c.cx, c.cy, R, aStart, aEnd, reuse);
                        }
                    }
                }
            }
        }

        app.redraw();
    }

    // 4. INTERFAZ EN TIEMPO REAL
    var win = new Window("dialog", "Snake Cut Contorno - Vista Previa");
    win.orientation = "column";
    win.alignChildren = ["fill", "top"];
    win.spacing = 12;
    win.margins = 16;

    function addSlider(parent, label, minV, maxV, initV, dec) {
        var g = parent.add("group");
        g.orientation = "column";
        g.alignChildren = ["fill", "top"];
        g.spacing = 2;

        var row = g.add("group");
        var lbl = row.add("statictext", undefined, label);
        lbl.preferredSize.width = 190;
        var val = row.add("statictext", undefined, initV.toFixed(dec));
        val.characters = 6;
        val.justify = "right";

        var sld = g.add("slider", undefined, initV, minV, maxV);
        sld.preferredSize.width = 260;
        return { sld: sld, val: val, dec: dec };
    }

    var ctrlBleed  = addSlider(win, "Margen / Sangrado (pt):", -10, 15, 0, 1);
    var ctrlWrap   = addSlider(win, "Envoltura en unión (°):", 0, 35, 12, 0);
    var ctrlStroke = addSlider(win, "Grosor de corte (pt):", 0.1, 2.0, 0.5, 2);

    var chkClose = win.add("checkbox", undefined, "Unir y cerrar extremos superior e inferior");
    chkClose.value = true;

    var btns = win.add("group");
    btns.alignment = "center";
    btns.add("button", undefined, "Cancelar", { name: "cancel" });
    btns.add("button", undefined, "Aplicar Corte", { name: "ok" });

    function update() {
        var b = ctrlBleed.sld.value;
        var w = ctrlWrap.sld.value;
        var s = ctrlStroke.sld.value;

        ctrlBleed.val.text  = b.toFixed(1);
        ctrlWrap.val.text   = Math.round(w).toString();
        ctrlStroke.val.text = s.toFixed(2);

        renderSnakeCut(b, w, s, chkClose.value);
    }

    ctrlBleed.sld.onChanging  = update;
    ctrlWrap.sld.onChanging   = update;
    ctrlStroke.sld.onChanging = update;
    chkClose.onClick          = update;

    doc.selection = null;
    update();

    if (win.show() !== 1) {
        cutLayer.remove();
        app.redraw();
    }
})();