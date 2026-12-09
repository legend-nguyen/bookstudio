// Frees the GPU resources under an object: geometries, materials, light shadow maps and (optionally) material textures.
import * as THREE from 'three';

export function disposeTree(root: THREE.Object3D, maps = true) {
  root.traverse(o => {
    if (o instanceof THREE.Light) o.dispose();
    const m = o as Partial<THREE.Mesh>;
    m.geometry?.dispose();
    for (const mat of [m.material ?? []].flat()) {
      if (maps) for (const v of Object.values(mat)) if (v instanceof THREE.Texture) v.dispose();
      mat.dispose();
    }
  });
}
