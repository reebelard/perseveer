# Rebuilt characters (route 1: MPFB2 / MakeHuman, CC0)

1. `mpfb_build.py <recipe.json> <out>`: the body from MPFB2 with skin, eyes, brows, lashes, hair and clothes from
   the MakeHuman CC0 asset packs (Blender 4.2 + the MPFB extension from extensions.blender.org).
2. `rerest.py <oldrig_<id>.json> <out>/base_r.blend`: gives the MPFB rig the arms-down rest pose and the bone rolls
   of Aura's existing rig, so the app's posing, reactions and fists work unchanged.
3. `finish.py <id> <out> [preview]`: names materials the way the app expects, puts ambientCG fabrics on the
   clothes, grows extra garments from the body (the underdog's hood and hand wraps), and exports glTF + WebP.

Clothing textures are tinted beforehand with PIL (Blender's Python has none); see the underdog's `tex/` notes in
the session log. Output goes to `public/characters/<id>/`.
