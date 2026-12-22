#!/bin/bash
##########################################################################################
# Universal Android ModemUI - Magisk Module Zip Packager
##########################################################################################

set -e
set -u

WORKSPACE_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
MODULE_DIR="$WORKSPACE_DIR/AndroidModemUI"
OUTPUT_ZIP="$WORKSPACE_DIR/UniversalAndroidModemUI.zip"

for source_file in \
    "$MODULE_DIR/module.prop" \
    "$MODULE_DIR/customize.sh" \
    "$MODULE_DIR/service.sh" \
    "$MODULE_DIR/post-fs-data.sh" \
    "$MODULE_DIR/uninstall.sh" \
    "$MODULE_DIR/system/bin/modemctl" \
    "$MODULE_DIR/system/bin/modem-web" \
    "$MODULE_DIR/web/cgi-bin/api"; do
    [ -f "$source_file" ] || { echo "Error: missing package file: $source_file"; exit 1; }
done

echo "=========================================="
echo " Packaging Universal Android ModemUI       "
echo "=========================================="

if [ ! -d "$MODULE_DIR" ]; then
    echo "Error: Module directory $MODULE_DIR not found!"
    exit 1
fi

# Ensure executable permissions inside module directory
echo "-> Setting executable file permissions..."
chmod +x "$MODULE_DIR/customize.sh" 2>/dev/null || true
chmod +x "$MODULE_DIR/service.sh" 2>/dev/null || true
chmod +x "$MODULE_DIR/post-fs-data.sh" 2>/dev/null || true
chmod +x "$MODULE_DIR/uninstall.sh" 2>/dev/null || true
chmod +x "$MODULE_DIR/system/bin/"* 2>/dev/null || true
chmod +x "$MODULE_DIR/web/cgi-bin/"* 2>/dev/null || true
chmod +x "$MODULE_DIR/scripts/"*.sh 2>/dev/null || true
chmod +x "$MODULE_DIR/scripts/files/"*.sh 2>/dev/null || true
chmod +x "$WORKSPACE_DIR/test_project.sh" 2>/dev/null || true
chmod +x "$WORKSPACE_DIR/local_server.py" 2>/dev/null || true

# Remove old zip if present
rm -f "$OUTPUT_ZIP"

# Create new zip
echo "-> Creating Magisk Flashable ZIP: $OUTPUT_ZIP"
cd "$MODULE_DIR"
zip -r9 "$OUTPUT_ZIP" \
    module.prop \
    customize.sh \
    service.sh \
    post-fs-data.sh \
    uninstall.sh \
    config/ \
    system/ \
    web/ \
    scripts/ \
    -x "*.DS_Store" "*~" "*.git*"

cd "$WORKSPACE_DIR"

# Generate Checksums
echo "-> Generating Checksums..."
sha256sum "$OUTPUT_ZIP" > "$OUTPUT_ZIP.sha256"
md5sum "$OUTPUT_ZIP" > "$OUTPUT_ZIP.md5"
unzip -t "$OUTPUT_ZIP" >/dev/null

echo "=========================================="
echo " Universal Android ModemUI — Package Ready"
echo " File: $OUTPUT_ZIP"
echo " Size: $(du -h "$OUTPUT_ZIP" | awk '{print $1}')"
echo " SHA256: $(cat "$OUTPUT_ZIP.sha256")"
echo "=========================================="
