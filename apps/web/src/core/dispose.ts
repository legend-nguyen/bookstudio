// Frees the GPU resources under an object: geometries, materials, light shadow maps and (optionally) material textures.
import * as THREE from 'three';

type Res = { userData: Record<string, unknown> };
/** Marks a geometry / material / texture cached at module level and used by many objects: disposeTree never frees it. */
export const shared = <T extends Res>(r: T): T => { r.userData.shared = true; return r; };
const own = (r: Res) => r.userData.shared !== true;

export function disposeTree(root: THREE.Object3D, maps = true) {
  root.traverse(o => {
    if (o instanceof THREE.Light || (o instanceof THREE.InstancedMesh && own(o))) o.dispose();
    const m = o as Partial<THREE.Mesh>;
    if (m.geometry && own(m.geometry)) m.geometry.dispose();
    for (const mat of [m.material ?? []].flat()) {
      if (maps) for (const v of Object.values(mat)) if (v instanceof THREE.Texture && own(v)) v.dispose();
      if (own(mat)) mat.dispose();
    }
  });
}
