#!/bin/bash
# Makes the simulated effects again: ./make.sh <work folder> [effect animation id...]
# Needs, on Ubuntu 24.04: apt install blender gcc libpython3.12-dev pngquant,
# and PYTHON set to a Python 3.11 with `pip install bpy==4.5.* pillow`.
# Everything takes about 70 minutes on 4 cores; finished simulations are kept in the work folder.
set -e
here=$(cd "$(dirname "$0")" && pwd)
mkdir -p "$1"
work=$(cd "$1" && pwd)
shift
python=${PYTHON:-python3.11}
gcc -shared -fPIC $(python3.12-config --includes) "$here/solver-fix.c" -o "$work/solver-fix.so" -ldl
if [ $# -eq 0 ]; then
    set -- $("$python" -c "import sys; sys.path.insert(0, '$here'); import catalog; print(*[e['id'] + '-' + e['animation'] for e in catalog.EFFECTS if e['layers']])")
fi
printf '%s\n' "$@" | LD_PRELOAD="$work/solver-fix.so" xargs -P 3 -I{} blender -b -P "$here/simulate.py" -- "$work" {} | grep -a "^simulated"
"$python" "$here/render.py" "$work" "$@" | grep "^rendered"
"$python" "$here/shells.py" "$work" | grep "^rendered"
"$python" "$here/pack.py" "$work"
