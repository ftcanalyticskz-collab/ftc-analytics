#!/usr/bin/env node
/**
 * Наносит знак сезона на борта 3D-модели поля.
 *
 *   node scripts/brand-field.mjs
 *
 * Логотип становится частью модели, а не наклейкой поверх неё. Это
 * принципиально: предыдущий заход ставил знак точками-подсказками
 * model-viewer, то есть обычным HTML поверх холста. Такой знак всегда смотрит
 * в камеру, не ложится в плоскость борта, не уходит в перспективу и не
 * уменьшается вместе с полем -- вблизи он выглядел наклейкой, а издали
 * плашкой, висящей в воздухе рядом с полем.
 *
 * Здесь в GLB добавляется настоящая геометрия: по три плоских
 * прямоугольника на каждый из четырёх бортов, с текстурой логотипа. Они
 * лежат в плоскости борта, поворачиваются и масштабируются вместе с ним,
 * потому что они и есть часть сцены.
 *
 * Почему вручную, без библиотеки: GLB -- это заголовок, кусок JSON и кусок
 * двоичных данных. Добавить к нему геометрию проще, чем тянуть зависимость,
 * которую всё равно пришлось бы держать в проекте ради одного запуска.
 *
 * Исходник не трогается: результат пишется отдельным файлом, и если поле
 * обновят, достаточно положить новый CAD и запустить это снова.
 */
import { readFileSync, writeFileSync } from 'node:fs';

const SOURCE = 'public/biobuzz/field-web.glb';
const LOGO = 'public/seasons/2026.png';
const OUTPUT = 'public/biobuzz/field-web-branded.glb';

/** Сколько знаков на каждый борт и где они стоят вдоль него, в долях половины стороны. */
const ALONG = [-0.56, 0, 0.56];

/** Доля высоты борта, которую занимает знак. */
const HEIGHT_SHARE = 0.55;

const JSON_CHUNK = 0x4e4f534a;
const BIN_CHUNK = 0x004e4942;

function readGlb(path) {
  const buf = readFileSync(path);
  if (buf.readUInt32LE(0) !== 0x46546c67) throw new Error('не GLB');

  let offset = 12;
  let json = null;
  let bin = null;

  while (offset < buf.length) {
    const length = buf.readUInt32LE(offset);
    const type = buf.readUInt32LE(offset + 4);
    const start = offset + 8;

    if (type === JSON_CHUNK) json = JSON.parse(buf.subarray(start, start + length).toString('utf8'));
    if (type === BIN_CHUNK) bin = buf.subarray(start, start + length);

    offset = start + length;
  }

  if (!json || !bin) throw new Error('в GLB нет JSON или BIN');
  return { json, bin };
}

/** Габариты модели по min/max позиций: узлов с трансформацией в этой модели нет. */
function bounds(json) {
  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];

  for (const mesh of json.meshes ?? []) {
    for (const primitive of mesh.primitives ?? []) {
      const accessor = json.accessors[primitive.attributes.POSITION];
      if (!accessor?.min) continue;
      for (let axis = 0; axis < 3; axis += 1) {
        min[axis] = Math.min(min[axis], accessor.min[axis]);
        max[axis] = Math.max(max[axis], accessor.max[axis]);
      }
    }
  }

  return { min, max };
}

/**
 * Борт: самая низкая широкая деталь модели.
 *
 * Ищется, а не задаётся числами, чтобы обновление CAD не увело знаки в
 * сторону. Признак борта -- он стоит на полу, тянется почти во всю сторону
 * поля и невысокий.
 */
function perimeter(json, box) {
  const size = [0, 1, 2].map((axis) => box.max[axis] - box.min[axis]);
  let found = null;

  for (const mesh of json.meshes ?? []) {
    for (const primitive of mesh.primitives ?? []) {
      const accessor = json.accessors[primitive.attributes.POSITION];
      if (!accessor?.min) continue;

      const height = accessor.max[1] - accessor.min[1];
      const spanX = accessor.max[0] - accessor.min[0];
      const spanZ = accessor.max[2] - accessor.min[2];

      const onFloor = accessor.min[1] < box.min[1] + size[1] * 0.05;
      const wide = spanX > size[0] * 0.7 && spanZ > size[2] * 0.7;
      const low = height < size[1] * 0.3;

      /**
       * Из подходящих берётся самая высокая.
       *
       * Под условие попадает не только борт, но и тонкая окантовка пола --
       * полоса в полтора сантиметра. Взяв самую низкую, знак получался
       * восьмимиллиметровым: борт -- это самая толстая из низких деталей,
       * а не самая тонкая.
       */
      if (onFloor && wide && low && (!found || height > found.height)) {
        found = {
          height,
          x: Math.min(accessor.max[0], -accessor.min[0]),
          z: Math.min(accessor.max[2], -accessor.min[2]),
          bottom: accessor.min[1],
          top: accessor.min[1] + height,
        };
      }
    }
  }

  if (!found) throw new Error('борт поля не найден');
  return found;
}

function align4(length) {
  return (4 - (length % 4)) % 4;
}

const { json, bin } = readGlb(SOURCE);
const box = bounds(json);
const wall = perimeter(json, box);

const logo = readFileSync(LOGO);
const logoWidth = logo.readUInt32BE(16);
const logoHeight = logo.readUInt32BE(20);

const decalHeight = wall.height * HEIGHT_SHARE;
const decalWidth = decalHeight * (logoWidth / logoHeight);
const centreY = wall.bottom + wall.height / 2;

// Чуть наружу от борта, иначе плоскости совпадут и начнут мерцать.
const lift = Math.max(0.001, wall.height * 0.01);

/**
 * Один прямоугольник в локальных координатах, повёрнутый лицом к +Z.
 *
 * Все двенадцать знаков -- это один и тот же меш, поставленный двенадцать раз
 * с разным поворотом и сдвигом: так в файл добавляется четыре вершины, а не
 * сорок восемь.
 */
const positions = new Float32Array([
  -0.5, -0.5, 0,
  0.5, -0.5, 0,
  0.5, 0.5, 0,
  -0.5, 0.5, 0,
]);
const normals = new Float32Array([0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1]);
// Начало координат текстуры в glTF -- верхний левый угол.
const uvs = new Float32Array([0, 1, 1, 1, 1, 0, 0, 0]);
const indices = new Uint16Array([0, 1, 2, 0, 2, 3]);

const parts = [
  Buffer.from(positions.buffer),
  Buffer.from(normals.buffer),
  Buffer.from(uvs.buffer),
  Buffer.from(indices.buffer),
  logo,
];

let cursor = bin.length;
const chunks = [bin];
const views = [];

for (const part of parts) {
  const pad = align4(cursor);
  if (pad > 0) {
    chunks.push(Buffer.alloc(pad));
    cursor += pad;
  }
  views.push({ buffer: 0, byteOffset: cursor, byteLength: part.length });
  chunks.push(part);
  cursor += part.length;
}

const [posView, normView, uvView, idxView, imgView] = views.map((view) => {
  json.bufferViews.push(view);
  return json.bufferViews.length - 1;
});

json.accessors.push(
  { bufferView: posView, componentType: 5126, count: 4, type: 'VEC3', min: [-0.5, -0.5, 0], max: [0.5, 0.5, 0] },
  { bufferView: normView, componentType: 5126, count: 4, type: 'VEC3' },
  { bufferView: uvView, componentType: 5126, count: 4, type: 'VEC2' },
  { bufferView: idxView, componentType: 5123, count: 6, type: 'SCALAR' },
);
const posAccessor = json.accessors.length - 4;
const normAccessor = json.accessors.length - 3;
const uvAccessor = json.accessors.length - 2;
const idxAccessor = json.accessors.length - 1;

json.images = json.images ?? [];
json.images.push({ bufferView: imgView, mimeType: 'image/png', name: 'season-badge' });

json.samplers = json.samplers ?? [];
json.samplers.push({ magFilter: 9729, minFilter: 9987, wrapS: 33071, wrapT: 33071 });

json.textures = json.textures ?? [];
json.textures.push({ sampler: json.samplers.length - 1, source: json.images.length - 1 });

json.materials.push({
  name: 'season-badge',
  pbrMetallicRoughness: {
    baseColorTexture: { index: json.textures.length - 1 },
    metallicFactor: 0,
    roughnessFactor: 0.85,
  },
  // Фон логотипа прозрачный: без MASK вокруг знака была бы белая карточка.
  alphaMode: 'MASK',
  alphaCutoff: 0.5,
  doubleSided: false,
});

json.meshes.push({
  name: 'season-badge',
  primitives: [
    {
      attributes: { POSITION: posAccessor, NORMAL: normAccessor, TEXCOORD_0: uvAccessor },
      indices: idxAccessor,
      material: json.materials.length - 1,
    },
  ],
});
const badgeMesh = json.meshes.length - 1;

const HALF = Math.SQRT1_2;
const sides = [
  { name: 'south', rotation: [0, 0, 0, 1], at: (offset) => [offset * wall.x, centreY, wall.z + lift] },
  { name: 'north', rotation: [0, 1, 0, 0], at: (offset) => [offset * wall.x, centreY, -wall.z - lift] },
  { name: 'east', rotation: [0, HALF, 0, HALF], at: (offset) => [wall.x + lift, centreY, offset * wall.z] },
  { name: 'west', rotation: [0, -HALF, 0, HALF], at: (offset) => [-wall.x - lift, centreY, offset * wall.z] },
];

let added = 0;
for (const side of sides) {
  for (const offset of ALONG) {
    json.nodes.push({
      name: `badge-${side.name}-${offset}`,
      mesh: badgeMesh,
      translation: side.at(offset),
      rotation: side.rotation,
      scale: [decalWidth, decalHeight, 1],
    });
    json.scenes[0].nodes.push(json.nodes.length - 1);
    added += 1;
  }
}

json.buffers[0].byteLength = cursor;

const binOut = Buffer.concat(chunks);
const jsonOut = Buffer.from(JSON.stringify(json), 'utf8');
const jsonPad = Buffer.alloc(align4(jsonOut.length), 0x20);
const binPad = Buffer.alloc(align4(binOut.length), 0);

const jsonChunk = Buffer.concat([jsonOut, jsonPad]);
const binChunk = Buffer.concat([binOut, binPad]);

const header = Buffer.alloc(12);
header.writeUInt32LE(0x46546c67, 0);
header.writeUInt32LE(2, 4);
header.writeUInt32LE(12 + 8 + jsonChunk.length + 8 + binChunk.length, 8);

const jsonHeader = Buffer.alloc(8);
jsonHeader.writeUInt32LE(jsonChunk.length, 0);
jsonHeader.writeUInt32LE(JSON_CHUNK, 4);

const binHeader = Buffer.alloc(8);
binHeader.writeUInt32LE(binChunk.length, 0);
binHeader.writeUInt32LE(BIN_CHUNK, 4);

writeFileSync(OUTPUT, Buffer.concat([header, jsonHeader, jsonChunk, binHeader, binChunk]));

console.log(`борт: высота ${wall.height.toFixed(3)}, полуширина ${wall.x.toFixed(3)} x ${wall.z.toFixed(3)}`);
console.log(`знак: ${decalWidth.toFixed(3)} x ${decalHeight.toFixed(3)}, добавлено ${added}`);
console.log(`записано ${OUTPUT}`);
