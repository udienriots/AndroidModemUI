#!/bin/bash
##########################################################################################
# Universal Android ModemUI - Local Test Server
# Starts the server on port 8080 with mock/local system stats
##########################################################################################

set -eu
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
export PATH="$SCRIPT_DIR/AndroidModemUI/system/bin:$PATH"

echo "=========================================="
echo " Starting Universal Android ModemUI (Local) "
echo " URL: http://localhost:8080               "
echo " Press Ctrl+C to stop                     "
echo "=========================================="

exec python3 "$SCRIPT_DIR/local_server.py" --host 127.0.0.1 --port 8080
