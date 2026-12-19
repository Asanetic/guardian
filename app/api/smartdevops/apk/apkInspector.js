// Reads the details of an APK file without unpacking it: the app's version and when it was built.
// Works in the browser (to fill the upload form as soon as a file is chosen) and on the server (which checks again).
// An APK is a zip file. Its AndroidManifest.xml holds the version in a compact binary form, read below.
//
// To use it, give it:
//   readBytes(start, end)  returns that part of the file
//   fileSize               the size of the file in bytes
//   inflateRaw(bytes)      unpacks compressed bytes (the browser and Node each have their own way)
//   fileName               the original file name, which may carry the build time
//
// Build time ("signature"): taken from the file name when it ends like ..._17_06_26_1424_signed.apk
// (day_month_year_hourminute), otherwise from the newest time stored inside the zip. People can correct it on the form.

const endOfDirectorySignature = 0x06054b50;
const directoryEntrySignature = 0x02014b50;
const localEntrySignature = 0x04034b50;
const maxCommentBytes = 65535;
const manifestEntryName = 'AndroidManifest.xml';

const twoDigits = (number) => String(number).padStart(2, '0');
const formatStamp = (year, month, day, hour, minute, second) =>
  `${year}-${twoDigits(month)}-${twoDigits(day)} ${twoDigits(hour)}:${twoDigits(minute)}:${twoDigits(second)}`;

// Zip files keep times in an old two-part format (a date number and a time number).
function readZipTime(dateNumber, timeNumber) {
  const year = (dateNumber >> 9) + 1980;
  if (year < 1990) return null;   // build tools store a made-up 1980 or 1981 time when they want identical files every time
  return formatStamp(year, (dateNumber >> 5) & 15, dateNumber & 31, timeNumber >> 11, (timeNumber >> 5) & 63, (timeNumber & 31) * 2);
}

// Build time from names like RACKPOS_SM_release_1_17_06_26_1424_signed.apk (17 June 2026, 14:24).
export function readBuildTimeFromFileName(fileName) {
  const match = String(fileName).match(/_(\d{2})_(\d{2})_(\d{2})_(\d{2})(\d{2})(?:_[A-Za-z]+)?\.apk$/i);
  if (!match) return null;
  const [, day, month, year, hour, minute] = match.map(Number);
  if (month < 1 || month > 12 || day < 1 || day > 31 || hour > 23 || minute > 59) return null;
  return formatStamp(2000 + year, month, day, hour, minute, 0);
}

// Finds every file listed inside the zip, with where it starts and how it is stored.
async function readZipDirectory(readBytes, fileSize) {
  const tailStart = Math.max(0, fileSize - (maxCommentBytes + 22));
  const tail = await readBytes(tailStart, fileSize);
  const tailView = new DataView(tail.buffer, tail.byteOffset, tail.byteLength);

  let endOffset = -1;
  for (let i = tail.length - 22; i >= 0; i--) {
    if (tailView.getUint32(i, true) === endOfDirectorySignature) { endOffset = i; break; }
  }
  if (endOffset < 0) throw new Error('This is not a zip file.');

  const directorySize = tailView.getUint32(endOffset + 12, true);
  const directoryStart = tailView.getUint32(endOffset + 16, true);
  if (directoryStart === 0xffffffff) throw new Error('This APK is too large to read.');

  const directory = await readBytes(directoryStart, directoryStart + directorySize);
  const view = new DataView(directory.buffer, directory.byteOffset, directory.byteLength);
  const entries = [];
  let offset = 0;
  while (offset + 46 <= directory.length && view.getUint32(offset, true) === directoryEntrySignature) {
    const nameLength = view.getUint16(offset + 28, true);
    const extraLength = view.getUint16(offset + 30, true);
    const commentLength = view.getUint16(offset + 32, true);
    entries.push({
      name: new TextDecoder().decode(directory.subarray(offset + 46, offset + 46 + nameLength)),
      compression: view.getUint16(offset + 10, true),
      builtAt: readZipTime(view.getUint16(offset + 14, true), view.getUint16(offset + 12, true)),
      packedSize: view.getUint32(offset + 20, true),
      localOffset: view.getUint32(offset + 42, true),
    });
    offset += 46 + nameLength + extraLength + commentLength;
  }
  return entries;
}

async function readEntryBytes(readBytes, entry, inflateRaw) {
  const header = await readBytes(entry.localOffset, entry.localOffset + 30);
  const headerView = new DataView(header.buffer, header.byteOffset, header.byteLength);
  if (headerView.getUint32(0, true) !== localEntrySignature) throw new Error('The APK looks damaged.');
  const dataStart = entry.localOffset + 30 + headerView.getUint16(26, true) + headerView.getUint16(28, true);
  const packedBytes = await readBytes(dataStart, dataStart + entry.packedSize);
  return entry.compression === 0 ? packedBytes : inflateRaw(packedBytes);
}

// ---- the compact binary form of AndroidManifest.xml ----

const noValue = 0xffffffff;

function readStringPool(view, bytes, chunkStart) {
  const stringCount = view.getUint32(chunkStart + 8, true);
  const isUtf8 = (view.getUint32(chunkStart + 16, true) & 0x100) !== 0;
  const stringsBase = chunkStart + view.getUint32(chunkStart + 20, true);
  const offsetsStart = chunkStart + view.getUint16(chunkStart + 2, true);
  const strings = [];
  for (let i = 0; i < stringCount; i++) {
    let position = stringsBase + view.getUint32(offsetsStart + i * 4, true);
    if (isUtf8) {
      position += bytes[position] & 0x80 ? 2 : 1;                       // skip the character count
      let byteLength = bytes[position++];
      if (byteLength & 0x80) byteLength = ((byteLength & 0x7f) << 8) | bytes[position++];
      strings.push(new TextDecoder('utf-8').decode(bytes.subarray(position, position + byteLength)));
    } else {
      let characterCount = view.getUint16(position, true);
      position += 2;
      if (characterCount & 0x8000) { characterCount = ((characterCount & 0x7fff) << 16) | view.getUint16(position, true); position += 2; }
      strings.push(new TextDecoder('utf-16le').decode(bytes.subarray(position, position + characterCount * 2)));
    }
  }
  return strings;
}

// Reads the attributes of the first <manifest> element: package, versionName and versionCode.
function readManifestDetails(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (view.getUint16(0, true) !== 0x0003) throw new Error('The APK manifest is not in a known format.');

  let strings = [];
  let offset = view.getUint16(2, true);
  while (offset + 8 <= bytes.length) {
    const chunkType = view.getUint16(offset, true);
    const chunkSize = view.getUint32(offset + 4, true);
    if (chunkType === 0x0001) strings = readStringPool(view, bytes, offset);
    if (chunkType === 0x0102 && strings[view.getUint32(offset + 20, true)] === 'manifest') {
      const attributesStart = offset + 16 + view.getUint16(offset + 24, true);
      const attributeSize = view.getUint16(offset + 26, true);
      const attributeCount = view.getUint16(offset + 28, true);
      const details = {};
      for (let i = 0; i < attributeCount; i++) {
        const at = attributesStart + i * attributeSize;
        const attributeName = strings[view.getUint32(at + 4, true)];
        const rawValue = view.getUint32(at + 8, true);
        const valueType = bytes[at + 15];
        const valueData = view.getUint32(at + 16, true);
        details[attributeName] = rawValue !== noValue ? strings[rawValue] : valueType === 0x03 ? strings[valueData] : valueData;
      }
      return { packageName: details.package || null, versionName: details.versionName ? String(details.versionName) : null, versionCode: details.versionCode ?? null };
    }
    if (!chunkSize) break;
    offset += chunkSize;
  }
  throw new Error('The APK manifest has no app details.');
}

// Returns { packageName, versionName, versionCode, builtAt } where builtAt looks like "2026-06-17 14:24:00" or is null when unknown.
export async function inspectApk({ readBytes, fileSize, inflateRaw, fileName }) {
  const entries = await readZipDirectory(readBytes, fileSize);
  const manifestEntry = entries.find((entry) => entry.name === manifestEntryName);
  if (!manifestEntry) throw new Error('This is not an Android app (no manifest inside).');

  const manifestBytes = await readEntryBytes(readBytes, manifestEntry, inflateRaw);
  const newestZipTime = entries.map((entry) => entry.builtAt).filter(Boolean).sort().pop() || null;
  return { ...readManifestDetails(manifestBytes), builtAt: readBuildTimeFromFileName(fileName) || newestZipTime };
}
