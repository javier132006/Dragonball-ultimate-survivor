# Traducciones extra (inglés)

`js/lang_en.js` es el diccionario español → inglés del juego. Para añadir o corregir textos sin regenerarlo entero:

1. Escribe las entradas en un `.json` de esta carpeta:
   ```json
   { "dict": { "Derrotado # veces": "Defeated # times" },
     "rules": [["📖 Nuevo en el bestiario: (.+)", "📖 New in the bestiary: $1"]] }
   ```
   Las cifras de las claves van como `#`. Las reglas son expresiones regulares que se comparan con el texto entero;
   cada `$1`, `$2`… se traduce a su vez.
2. Ejecuta `python3 tools/i18n_add.py` (se puede repetir: solo cambia lo que sea distinto).
3. Comprueba que no queda nada en español con `node tools/test/i18n.js` (ver `tools/test/README.md`).
