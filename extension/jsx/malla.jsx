// Script para Adobe Illustrator: Crear Malla de Guías para Vectorizar
(function() {
    if (app.documents.length === 0) {
        alert("Abre un documento antes de ejecutar el script.");
        return;
    }

    var doc = app.activeDocument;
    var selection = doc.selection;

    if (selection.length === 0) {
        alert("Por favor, selecciona la imagen u objeto sobre el cual deseas crear la malla.");
        return;
    }

    // Ventana interactiva para definir filas y columnas
    var dialog = new Window('dialog', 'Crear Malla de Vectorización');
    dialog.orientation = 'column';
    dialog.alignChildren = 'left';

    // Grupo Filas
    var rowGroup = dialog.add('group');
    rowGroup.add('statictext', undefined, 'Número de Filas:');
    var inputRows = rowGroup.add('edittext', undefined, '10');
    inputRows.characters = 5;

    // Grupo Columnas
    var colGroup = dialog.add('group');
    colGroup.add('statictext', undefined, 'Número de Columnas:');
    var inputCols = colGroup.add('edittext', undefined, '10');
    inputCols.characters = 5;

    // Opciones
    var checkGuides = dialog.add('checkbox', undefined, 'Convertir cuadrícula en Guías');
    checkGuides.value = true;

    // Botones
    var btnGroup = dialog.add('group');
    btnGroup.alignment = 'center';
    var btnOk = btnGroup.add('button', undefined, 'Crear Malla', {name: 'ok'});
    var btnCancel = btnGroup.add('button', undefined, 'Cancelar', {name: 'cancel'});

    if (dialog.show() === 1) {
        var rows = parseInt(inputRows.text, 10);
        var cols = parseInt(inputCols.text, 10);

        if (isNaN(rows) || isNaN(cols) || rows <= 0 || cols <= 0) {
            alert("Introduce valores numéricos válidos mayores a 0.");
            return;
        }

        // Obtener límites del objeto seleccionado [left, top, right, bottom]
        var bounds = selection[0].visibleBounds;
        var left = bounds[0];
        var top = bounds[1];
        var right = bounds[2];
        var bottom = bounds[3];

        var width = right - left;
        var height = top - bottom;

        var cellWidth = width / cols;
        var cellHeight = height / rows;

        // Crear una nueva capa para la malla
        var meshLayer = doc.layers.add();
        meshLayer.name = "Malla de Vectorización";

        // Color de trazo (Rojo tenue por defecto si no son guías)
        var lineStyle = new RGBColor();
        lineStyle.red = 235;
        lineStyle.green = 60;
        lineStyle.blue = 60;

        // Trazar líneas horizontales
        for (var i = 0; i <= rows; i++) {
            var y = top - (i * cellHeight);
            var hLine = meshLayer.pathItems.add();
            hLine.setEntirePath([[left, y], [right, y]]);
            hLine.filled = false;
            hLine.stroked = true;
            hLine.strokeColor = lineStyle;
            hLine.strokeWidth = 0.5;

            if (checkGuides.value) {
                hLine.guides = true;
            }
        }

        // Trazar líneas verticales
        for (var j = 0; j <= cols; j++) {
            var x = left + (j * cellWidth);
            var vLine = meshLayer.pathItems.add();
            vLine.setEntirePath([[x, top], [x, bottom]]);
            vLine.filled = false;
            vLine.stroked = true;
            vLine.strokeColor = lineStyle;
            vLine.strokeWidth = 0.5;

            if (checkGuides.value) {
                vLine.guides = true;
            }
        }
    }
})();