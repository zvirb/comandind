#!/usr/bin/env bash
# Packs the download for friends: the game and a small server for Windows, Mac and Linux.
#   scripts/download/pack.sh <built game, such as dist-web> <zip to write>
# Needs Go, curl and zip. Starts the Linux program once from the zip's own files before it is done.
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
game=$(cd "$1" && pwd)
zip=$(realpath -m "$2")
test -f "$game/index.html" && test -f "$game/version.json"

work=$(mktemp -d)
server=
trap 'test -z "$server" || kill "$server" 2>/dev/null || true; rm -rf "$work"' EXIT
name="Command and Independence"
folder="$work/$name"
mkdir "$folder"

cd "$here/server"
go vet . && go test .
build() { CGO_ENABLED=0 GOOS=$1 GOARCH=$2 go build -trimpath -ldflags "-s -w" -o "$folder/$3" . & }
build windows amd64 "Play on Windows.exe"
build darwin arm64 "Play on Mac (Apple chip)"
build darwin amd64 "Play on Mac (Intel)"
build linux amd64 "Play on Linux"
wait
for program in "Play on Windows.exe" "Play on Mac (Apple chip)" "Play on Mac (Intel)" "Play on Linux"; do
  test -s "$folder/$program"
done
sed 's/$/\r/' "$here/READ ME FIRST.txt" > "$folder/READ ME FIRST.txt"
ln -s "$game" "$folder/game"

"$folder/Play on Linux" --no-browser < /dev/null &
server=$!
for file in "" version.json assets/atlases/manifest.json; do
  curl -fsS --retry 10 --retry-connrefused --retry-delay 1 "http://localhost:4949/$file" | cmp - "$game/${file:-index.html}"
done
kill "$server"; server=

# One smaller picture set (low) is enough for weaker computers: the game takes the nearest set that is there.
# Pictures, music and video are packed already, so a low level is as small and much quicker
rm -f "$zip"
cd "$work"
zip -q -r -1 "$zip" "$name" -x "*/assets/atlases/high/*" "*/assets/atlases/medium/*" "*/assets/atlases/very-low/*"
echo "$zip: $(($(stat -c %s "$zip") / 1000000)) MB"
