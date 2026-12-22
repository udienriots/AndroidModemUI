#!/bin/bash
set -eu

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$ROOT"

echo "== Shell syntax ==" 
while IFS= read -r -d '' file; do
    sh -n "$file"
done < <(find AndroidModemUI -type f \
    \( -name '*.sh' -o -path '*/system/bin/*' -o -path '*/cgi-bin/api' \) \
    -print0)
echo "Shell syntax OK"

echo "== Python syntax == "
python3 -m py_compile local_server.py
echo "Python syntax OK"

echo "== Build archive == "
./build.sh
unzip -t UniversalAndroidModemUI.zip >/dev/null
echo "ZIP integrity OK"

echo "== Local API smoke test == "
python3 local_server.py --host 127.0.0.1 --port 18080 > /tmp/modem-ui-test.log 2>&1 &
SERVER_PID=$!
cleanup() {
    kill "$SERVER_PID" 2>/dev/null || true
    wait "$SERVER_PID" 2>/dev/null || true
}
trap cleanup EXIT

for _ in $(seq 1 30); do
    if curl -fsS http://127.0.0.1:18080/ >/dev/null 2>&1; then
        break
    fi
    sleep 0.1
done

curl -fsS -c /tmp/modem-ui-cookies.txt http://127.0.0.1:18080/cgi-bin/api/session > /tmp/modem-ui-session.json
TOKEN=$(python3 -c 'import json; print(json.load(open("/tmp/modem-ui-session.json"))["csrfToken"])')

curl -fsS -b /tmp/modem-ui-cookies.txt -H "X-Modem-CSRF: $TOKEN" \
    http://127.0.0.1:18080/cgi-bin/api/status | python3 -m json.tool >/dev/null

HTTP_CODE=$(curl -sS -o /tmp/modem-ui-unauthorized.json -w '%{http_code}' \
    -X POST -H 'Content-Type: application/json' \
    -d '{"state":"off"}' \
    http://127.0.0.1:18080/cgi-bin/api/mobile-data)
[ "$HTTP_CODE" = "401" ]

echo "Local API smoke test OK"
