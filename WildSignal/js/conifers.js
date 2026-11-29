import * as T from 'three';

// Only the mirror uses a camera-facing silhouette. The visible forest has
// fixed branch geometry, including along the distant skyline.
export function reflectedConifer() {
  const map = new T.TextureLoader().load('assets/textures/alpine-fir.webp');
  map.colorSpace = T.SRGBColorSpace;
  const geometry = new T.PlaneGeometry(0.53, 1).translate(0, 0.5, 0);
  for (let i = 0; i < 4; i++) geometry.attributes.normal.setXYZ(i, 0, 1, 0);
  const material = new T.MeshLambertMaterial({ map, alphaTest: 0.23, color: '#d5e9d5' });
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader.replace(
      '#include <project_vertex>',
      `
      vec4 root = modelMatrix * instanceMatrix[3];
      vec2 facing = normalize(cameraPosition.xz - root.xz + vec2(.00001, 0.));
      vec3 right = vec3(facing.y, 0., -facing.x);
      vec3 tree = root.xyz + right * position.x * length(instanceMatrix[0].xyz);
      tree.y += position.y * length(instanceMatrix[1].xyz);
      vec4 mvPosition = viewMatrix * vec4(tree, 1.);
      gl_Position = projectionMatrix * mvPosition;`,
    );
    shader.vertexShader = shader.vertexShader.replace(
      '#include <uv_vertex>',
      `
      #include <uv_vertex>
       if (instanceMatrix[0].x < 0.) vMapUv.x = 1. - vMapUv.x;`,
    );
  };
  return { geometry, material };
}
