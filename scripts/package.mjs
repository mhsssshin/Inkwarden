#!/usr/bin/env node
/**
 * Packages the built game into release/inkwarden-living-parchment-v<version>.zip.
 * Run `npm run build` first; this script refuses to package a missing dist/.
 */
import { createWriteStream, existsSync, mkdirSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { createDeflateRaw } from 'node:zlib';
import { pipeline } from 'node:stream';

const root = process.cwd();
const dist = join(root, 'dist');
const outDir = join(root, 'release');
const version = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')).version;
const outFile = join(outDir, `inkwarden-living-parchment-v${version}.zip`);

if (!existsSync(dist)) {
  console.error('dist/ not found. Run `npm run build` first.');
  process.exit(1);
}

mkdirSync(outDir, { recursive: true });

const files = [];
function walk(dir) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    const st = statSync(p);
    if (st.isDirectory()) walk(p);
    else files.push({ path: p, name: relative(dist, p).split('\\').join('/'), size: st.size });
  }
}
walk(dist);

// Minimal ZIP writer (deflate), no external dependencies.
const crcTable = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[i] = c >>> 0;
  }
  return table;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = crcTable[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function deflateRaw(buf) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    const z = createDeflateRaw({ level: 9 });
    z.on('data', (c) => chunks.push(c));
    z.on('end', () => resolve(Buffer.concat(chunks)));
    z.on('error', reject);
    z.end(buf);
  });
}

const localParts = [];
const central = [];
let offset = 0;

for (const f of files) {
  const data = readFileSync(f.path);
  const compressed = await deflateRaw(data);
  const crc = crc32(data);
  const nameBuf = Buffer.from(f.name, 'utf8');

  const local = Buffer.alloc(30 + nameBuf.length);
  local.writeUInt32LE(0x04034b50, 0);
  local.writeUInt16LE(20, 4);
  local.writeUInt16LE(0x0800, 6); // UTF-8 names
  local.writeUInt16LE(8, 8); // deflate
  local.writeUInt16LE(0, 10);
  local.writeUInt16LE(0, 12);
  local.writeUInt32LE(crc, 14);
  local.writeUInt32LE(compressed.length, 18);
  local.writeUInt32LE(data.length, 22);
  local.writeUInt16LE(nameBuf.length, 26);
  local.writeUInt16LE(0, 28);
  nameBuf.copy(local, 30);

  localParts.push(local, compressed);

  const cd = Buffer.alloc(46 + nameBuf.length);
  cd.writeUInt32LE(0x02014b50, 0);
  cd.writeUInt16LE(20, 4);
  cd.writeUInt16LE(20, 6);
  cd.writeUInt16LE(0x0800, 8);
  cd.writeUInt16LE(8, 10);
  cd.writeUInt16LE(0, 12);
  cd.writeUInt16LE(0, 14);
  cd.writeUInt32LE(crc, 16);
  cd.writeUInt32LE(compressed.length, 20);
  cd.writeUInt32LE(data.length, 24);
  cd.writeUInt16LE(nameBuf.length, 28);
  cd.writeUInt16LE(0, 30);
  cd.writeUInt16LE(0, 32);
  cd.writeUInt16LE(0, 34);
  cd.writeUInt16LE(0, 36);
  cd.writeUInt32LE(0, 38);
  cd.writeUInt32LE(offset, 42);
  nameBuf.copy(cd, 46);
  central.push(cd);

  offset += local.length + compressed.length;
}

const centralBuf = Buffer.concat(central);
const end = Buffer.alloc(22);
end.writeUInt32LE(0x06054b50, 0);
end.writeUInt16LE(0, 4);
end.writeUInt16LE(0, 6);
end.writeUInt16LE(files.length, 8);
end.writeUInt16LE(files.length, 10);
end.writeUInt32LE(centralBuf.length, 12);
end.writeUInt32LE(offset, 16);
end.writeUInt16LE(0, 20);

const out = createWriteStream(outFile);
for (const part of [...localParts, centralBuf, end]) out.write(part);
await new Promise((resolve, reject) => {
  out.on('finish', resolve);
  out.on('error', reject);
  out.end();
});

const total = files.reduce((a, f) => a + f.size, 0);
console.log(`ZIP written: ${relative(root, outFile)}`);
console.log(`Files: ${files.length}, uncompressed: ${(total / 1024).toFixed(1)} KB, archive: ${(statSync(outFile).size / 1024).toFixed(1)} KB`);
