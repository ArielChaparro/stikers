# QR Sticker Studio

Sistema web autónomo (100% offline, sin dependencias externas) para generar e imprimir etiquetas con código QR en tamaño sticker (`70 × 25 mm` por defecto, configurable a cualquier medida en milímetros).

## Características

- **Formato etiqueta térmica `70 × 25 mm` (7 cm × 2.5 cm):** QR cuadrado a la izquierda y datos centrados a la derecha (`Fecha/Hora`, `Nro IS`, `Cliente` y campo adicional opcional).
- **Impresión directa (`@media print`):**
  - **Impresora térmica (rollo):** imprime únicamente el QR y los datos cargados en tamaño exacto `70mm × 25mm` sin márgenes ni bordes.
  - **Hoja A4 / Carta:** maqueta automáticamente una grilla con separación y líneas de corte opcionales.
- **Cola de impresión por lotes:** permite cargar múltiples etiquetas, editar, duplicar, definir copias y guardar automáticamente en `localStorage`.
- **Importación masiva CSV:** incluye plantilla descargable compatible con Excel / Google Sheets.
- **Exportación PNG 300 DPI:** descarga la etiqueta individual en alta resolución.
- **Motor QR integrado (`qr.js`):** cumple ISO/IEC 18004, soporta UTF-8 (acentos y `ñ`), niveles de corrección `L/M/Q/H` y renderizado vectorial SVG.

## Uso en línea (GitHub Pages)

Abrí directamente desde cualquier navegador:
https://arielchaparro.github.io/stikers/

## Uso local

1. Cloná o descargá este repositorio.
2. Abrí `index.html` directamente en tu navegador (Chrome, Edge o Firefox).
3. Cargá los datos de la etiqueta y pulsá **Imprimir ahora** o **Imprimir Etiquetas**.
4. En el diálogo de impresión asegurate de seleccionar **Escala: 100%** y **Márgenes: Ninguno**.
