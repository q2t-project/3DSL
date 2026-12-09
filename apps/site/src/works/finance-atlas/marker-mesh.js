/* Load the triangle surfaces and line segments in the atlas's embedded GLBs. */
(function (global) {
  "use strict";

  const sources = new Map();
  const DATA_URI = /^data:model\/gltf-binary;base64,(.+)$/s;
  const GLB_MAGIC = 0x46546c67;
  const JSON_CHUNK = 0x4e4f534a;
  const BIN_CHUNK = 0x004e4942;
  const readers = {
    5121: [1, "getUint8"],
    5123: [2, "getUint16"],
    5125: [4, "getUint32"],
    5126: [4, "getFloat32"],
  };

  function unpack(url) {
    if (sources.has(url)) return sources.get(url);
    const payload = DATA_URI.exec(url)?.[1];
    if (!payload) throw new Error("The embedded marker must be a GLB data URL.");
    const bytes = Uint8Array.from(global.atob(payload), (character) => character.charCodeAt(0));
    const view = new DataView(bytes.buffer);
    if (view.getUint32(0, true) !== GLB_MAGIC || view.getUint32(4, true) !== 2 ||
        view.getUint32(8, true) !== bytes.length) throw new Error("Invalid GLB header.");
    const jsonSize = view.getUint32(12, true);
    const binHeader = 20 + jsonSize;
    if (view.getUint32(16, true) !== JSON_CHUNK || view.getUint32(binHeader + 4, true) !== BIN_CHUNK) {
      throw new Error("Missing GLB JSON or binary chunk.");
    }
    const model = JSON.parse(new TextDecoder().decode(bytes.subarray(20, binHeader)));
    const bin = new DataView(bytes.buffer, binHeader + 8, view.getUint32(binHeader, true));
    const index = model.scenes[model.scene ?? 0].nodes[0];
    const node = model.nodes[index];
    const parts = model.meshes[node.mesh].primitives.map(geometry => readPart(model, bin, node, geometry));
    sources.set(url, parts);
    return parts;
  }

  function readPart(model, bin, node, geometry) {
    const mode = geometry.mode ?? 4;
    if (mode !== 4 && mode !== 1) throw new Error("The marker must contain triangles or line segments.");
    const vertices = accessor(model, bin, geometry.attributes.POSITION, 3)
      .map((point) => shift(quaternion(scale(point, node.scale ?? [1, 1, 1]), node.rotation), node.translation));
    const elementIndices = geometry.indices === undefined
      ? vertices.map((_, i) => i)
      : accessor(model, bin, geometry.indices, 1).map(([index]) => index);
    const step = mode === 4 ? 3 : 2;
    if (elementIndices.length % step !== 0 || elementIndices.some((index) => index >= vertices.length)) {
      throw new Error("Invalid GLB element indices.");
    }
    const elements = [];
    for (let i = 0; i < elementIndices.length; i += step) elements.push(elementIndices.slice(i, i + step));
    const factor = model.materials?.[geometry.material]?.pbrMetallicRoughness?.baseColorFactor ?? [1, 1, 1, 1];
    const color = "#" + factor.slice(0, 3).map((value) => {
      const srgb = value <= 0.0031308 ? 12.92 * value : 1.055 * Math.pow(value, 1 / 2.4) - 0.055;
      return Math.round(Math.max(0, Math.min(1, srgb)) * 255).toString(16).padStart(2, "0");
    }).join("");
    return { vertices, elements, mode, color, opacity: factor[3] };
  }

  function accessor(model, bin, index, dimensions) {
    const definition = model.accessors[index];
    if (definition.sparse || !readers[definition.componentType] ||
        definition.type !== (dimensions === 1 ? "SCALAR" : "VEC3")) {
      throw new Error("Unsupported GLB marker accessor.");
    }
    const buffer = model.bufferViews[definition.bufferView];
    const [bytes, reader] = readers[definition.componentType];
    const start = (buffer.byteOffset ?? 0) + (definition.byteOffset ?? 0);
    const stride = buffer.byteStride ?? bytes * dimensions;
    return Array.from({ length: definition.count }, (_, i) =>
      Array.from({ length: dimensions }, (_, axis) => bin[reader](start + i * stride + axis * bytes, true))
    );
  }

  function scale(point, amount) {
    return point.map((value, axis) => value * amount[axis]);
  }

  function shift(point, offset = [0, 0, 0]) {
    return point.map((value, axis) => value + offset[axis]);
  }

  function quaternion(point, rotation = [0, 0, 0, 1]) {
    const [x, y, z] = point;
    const [qx, qy, qz, qw] = rotation;
    const dx = 2 * (qy * z - qz * y);
    const dy = 2 * (qz * x - qx * z);
    const dz = 2 * (qx * y - qy * x);
    return [
      x + qw * dx + qy * dz - qz * dy,
      y + qw * dy + qz * dx - qx * dz,
      z + qw * dz + qx * dy - qy * dx,
    ];
  }

  // Official Viewer applies YXZ Euler order to the stored yaw, pitch and roll.
  function euler([x, y, z], [yaw, pitch, roll] = [0, 0, 0]) {
    const cx = Math.cos(pitch), sx = Math.sin(pitch);
    const cy = Math.cos(yaw), sy = Math.sin(yaw);
    const cz = Math.cos(roll), sz = Math.sin(roll);
    const x1 = cz * x - sz * y;
    const y1 = sz * x + cz * y;
    const y2 = cx * y1 - sx * z;
    const z2 = sx * y1 + cx * z;
    return [cy * x1 + sy * z2, y2, -sy * x1 + cy * z2];
  }

  global.financeMarkerMesh = function financeMarkerMesh(marker) {
    if (!marker?.gltf?.url) return null;
    const { url, offset, rotation, scale: size = [1, 1, 1] } = marker.gltf;
    const transform = (vertex) => {
      const instance = shift(euler(scale(vertex, size), rotation), offset);
      return euler(instance, marker.common?.orientation);
    };
    return unpack(url).map(part => ({ ...part, vertices: part.vertices.map(transform) }));
  };
})(window);
