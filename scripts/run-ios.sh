#!/bin/bash
# Find the newest available iOS simulator and run the app on it

DEVICE=$(xcrun simctl list devices available --json | python3 -c "
import json, sys
data = json.load(sys.stdin)
devices = data['devices']
newest_runtime = sorted(devices.keys())[-1]
# Find first available iPhone in newest runtime
for d in devices[newest_runtime]:
    if d['isAvailable'] and 'iPhone' in d['name']:
        print(d['udid'])
        break
")

if [ -z "$DEVICE" ]; then
    echo "Error: No available iPhone simulator found"
    exit 1
fi

DEVICE_NAME=$(xcrun simctl list devices --json | python3 -c "
import json, sys
data = json.load(sys.stdin)
devices = data['devices']
for runtime in devices:
    for d in devices[runtime]:
        if d['udid'] == '$DEVICE':
            print(d['name'])
            break
")

echo "Using simulator: $DEVICE_NAME ($DEVICE)"
npx expo run:ios --device "$DEVICE"
