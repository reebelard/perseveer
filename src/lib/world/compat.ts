/**
 * Keeps every scene looking as it was tuned on three.js r128 now that Aura runs on r187.
 *
 * - Colours: r152+ converts hex colours to linear automatically; Aura converts them itself (`L()`), so the
 *   automatic step is switched off and colours stay exactly as written.
 * - Lights: r155+ uses physical light units and inverse-square falloff. Aura's lights were tuned in the old
 *   units (every light's irradiance times π) with the old falloff (a straight fade to the light's distance), so
 *   the shader code gets both back. A light's intensity therefore means what it meant before.
 *
 * Imported first by every module that builds a scene, so it runs before any colour or material exists.
 */
import * as THREE from 'three';

THREE.ColorManagement.enabled = false;

const C = THREE.ShaderChunk as unknown as Record<string, string>;
function patch(chunk: string, from: string | RegExp, to: string) {
  const before = C[chunk], after = before.replace(from, to);
  if (after === before) throw new Error(`compat: ${chunk} did not match; check it after a three.js upgrade`);
  C[chunk] = after;
}
if (!(C.lights_pars_begin as string).includes('/* aura-legacy */')) {
  patch('lights_pars_begin', 'vec3 irradiance = ambientLightColor;', 'vec3 irradiance = ambientLightColor * PI; /* aura-legacy */');
  patch('lights_pars_begin',
    /float distanceFalloff = 1\.0 \/ max\( pow\( lightDistance, decayExponent \), 0\.01 \);\s*if \( cutoffDistance > 0\.0 \) \{\s*distanceFalloff \*= pow2\( saturate\( 1\.0 - pow4\( lightDistance \/ cutoffDistance \) \) \);\s*\}\s*return distanceFalloff;/,
    'if ( cutoffDistance > 0.0 && decayExponent > 0.0 ) return pow( saturate( - lightDistance / cutoffDistance + 1.0 ), decayExponent );\n\treturn 1.0;');
  patch('lights_pars_begin', 'vec3 irradiance = mix( hemiLight.groundColor, hemiLight.skyColor, hemiDiffuseWeight );',
    'vec3 irradiance = mix( hemiLight.groundColor, hemiLight.skyColor, hemiDiffuseWeight ) * PI;');
  patch('lights_physical_pars_fragment', 'vec3 irradiance = dotNL * directLight.color;', 'vec3 irradiance = dotNL * directLight.color * PI;');
}

export const compat = true;
