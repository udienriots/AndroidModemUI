#!/bin/bash
##########################################################################################
# Universal Android ModemUI - Local Test Server
# Starts the server on port 8080 with mock/local system stats
##########################################################################################

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
export PATH="$SCRIPT_DIR/AndroidModemUI/system/bin:$PATH"

echo "=========================================="
echo " Starting Universal Android ModemUI (Local) "
echo " URL: http://localhost:8080               "
echo " Press Ctrl+C to stop                     "
echo "=========================================="

"$SCRIPT_DIR/AndroidModemUI/system/bin/modem-web" start

# Wait for Ctrl+C
trap 'echo "Stopping server..."; "$SCRIPT_DIR/AndroidModemUI/system/bin/modem-web" stop; exit 0' INT TERM

while true; do
    sleep 2
done
