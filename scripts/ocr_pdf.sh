#!/bin/bash
# Render + OCR a scanned PDF into per-page text files.
# usage: ocr_pdf.sh <input.pdf> <outdir> [dpi] [psm] [first] [last] [workers]
PDF="$1"; OUT="$2"; DPI="${3:-120}"; PSM="${4:-6}"; FIRST="${5:-}"; LAST="${6:-}"; JOBS="${7:-3}"
mkdir -p "$OUT/img" "$OUT/txt"
if [ -z "$(ls -A "$OUT/img" 2>/dev/null)" ]; then
  range=()
  [ -n "$FIRST" ] && range+=(-f "$FIRST")
  [ -n "$LAST" ] && range+=(-l "$LAST")
  pdftoppm -r "$DPI" -png "${range[@]}" "$PDF" "$OUT/img/p" || exit 1
fi
find "$OUT/img" -name 'p-*.png' -print0 | xargs -0 -P "$JOBS" -I{} sh -c \
  'b=$(basename "{}" .png); [ -s "'"$OUT"'/txt/$b.txt" ] || tesseract "{}" "'"$OUT"'/txt/$b" --tessdata-dir /tmp/tessdata -l ind --psm '"$PSM"' 2>/dev/null'
echo "pages: $(ls "$OUT/txt" | wc -l)"
