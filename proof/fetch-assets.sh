#!/usr/bin/env bash
# Downloads the Poly Haven (CC0) files the proof uses, so they don't need to live in the repo.
set -euo pipefail
cd "$(dirname "$0")/public/a"
P=https://dl.polyhaven.org/file/ph-assets
get() { [ -s "$2" ] || { mkdir -p "$(dirname "$2")"; curl -fsSL "$1" -o "$2"; }; }
get $P/Textures/jpg/2k/rocky_terrain_02/rocky_terrain_02_diff_2k.jpg terrain_col.jpg
get $P/Textures/jpg/2k/rocky_terrain_02/rocky_terrain_02_nor_gl_2k.jpg terrain_nrm.jpg
get $P/Textures/jpg/2k/rocky_terrain_02/rocky_terrain_02_rough_2k.jpg terrain_rough.jpg
get $P/Textures/jpg/2k/rocky_terrain_02/rocky_terrain_02_disp_2k.jpg terrain_disp.jpg
get $P/Models/gltf/2k/grass_medium_01/grass_medium_01_2k.gltf grass/grass_medium_01_2k.gltf
get $P/Models/gltf/8k/grass_medium_01/grass_medium_01.bin grass/grass_medium_01.bin
for t in diff nor_gl arm; do get $P/Models/jpg/2k/grass_medium_01/grass_medium_01_${t}_2k.jpg grass/textures/grass_medium_01_${t}_2k.jpg; done
get $P/HDRIs/hdr/1k/blouberg_sunrise_2_1k.hdr sky.hdr
echo "assets ready"
