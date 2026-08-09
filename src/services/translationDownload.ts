import * as FileSystem from 'expo-file-system/legacy';
import { defaultDatabaseDirectory } from 'expo-sqlite';
import * as Crypto from 'expo-crypto';
import type { TranslationEntry } from '@/src/types/bible';

const DOWNLOADS_DIR = `${FileSystem.cacheDirectory}downloads/`;

function toFileUri(path: string): string {
  if (path.startsWith('file://')) return path;
  return `file://${path}`;
}

/**
 * Validate that a translation ID is safe for filesystem operations.
 * Only alphanumeric, hyphens, and underscores allowed.
 */
export function validateTranslationId(id: string): boolean {
  return /^[a-zA-Z0-9_-]+$/.test(id);
}

/**
 * Check if there is enough free storage to download a file of the given size.
 * Requires 1.5x headroom.
 */
export async function checkStorageAvailable(requiredBytes: number): Promise<boolean> {
  try {
    const freeSpace = await FileSystem.getFreeDiskStorageAsync();
    return freeSpace > requiredBytes * 1.5;
  } catch {
    // If we can't check, allow the download to proceed (it will fail gracefully)
    return true;
  }
}

/**
 * Compute SHA-256 hex digest of a file.
 */
export async function computeFileChecksum(fileUri: string): Promise<string> {
  try {
    const fileInfo = await FileSystem.getInfoAsync(fileUri);
    if (!fileInfo.exists) {
      throw new Error('File does not exist for checksum computation');
    }

    const content = await FileSystem.readAsStringAsync(fileUri, {
      encoding: FileSystem.EncodingType.Base64,
    });

    const hash = await Crypto.digestStringAsync(
      Crypto.CryptoDigestAlgorithm.SHA256,
      content,
      { encoding: Crypto.CryptoEncoding.HEX }
    );

    return hash;
  } catch (e) {
    throw new Error(`Checksum computation failed: ${e instanceof Error ? e.message : String(e)}`);
  }
}

/**
 * Verify that a file is a valid SQLite database by attempting to read its header.
 */
export async function validateSqliteFile(fileUri: string): Promise<boolean> {
  try {
    const header = await FileSystem.readAsStringAsync(fileUri, {
      encoding: FileSystem.EncodingType.Base64,
      position: 0,
      length: 16,
    });
    return header.startsWith('U1FMaXRlIGZvcm1hdCAz');
  } catch {
    return false;
  }
}

/**
 * Download a remote translation database.
 */
export async function downloadTranslationDb(
  entry: TranslationEntry,
  onProgress?: (progress: number) => void,
): Promise<{ path: string; verified: boolean }> {
  if (!validateTranslationId(entry.id)) {
    throw new Error(`Invalid translation ID: "${entry.id}"`);
  }

  if (!entry.downloadUrl) {
    throw new Error(`No download URL for translation "${entry.id}"`);
  }

  if (!entry.checksum) {
    throw new Error(`No checksum defined for translation "${entry.id}" — cannot verify download`);
  }

  if (entry.fileSize) {
    const hasSpace = await checkStorageAvailable(entry.fileSize);
    if (!hasSpace) {
      throw new Error('Not enough storage space to download this translation.');
    }
  }

  const downloadsDirUri = toFileUri(DOWNLOADS_DIR);
  const dirInfo = await FileSystem.getInfoAsync(downloadsDirUri);
  if (!dirInfo.exists) {
    await FileSystem.makeDirectoryAsync(downloadsDirUri, { intermediates: true });
  }

  const tempPath = `${DOWNLOADS_DIR}${entry.id}.db`;
  const tempPathUri = toFileUri(tempPath);

  const prevInfo = await FileSystem.getInfoAsync(tempPathUri);
  if (prevInfo.exists) {
    await FileSystem.deleteAsync(tempPathUri);
  }

  try {
    const result = await FileSystem.downloadAsync(
      entry.downloadUrl,
      tempPathUri,
      {}
    );

    if (!result.uri) {
      throw new Error('Download returned no URI');
    }

    onProgress?.(0.9);

    const computedHash = await computeFileChecksum(result.uri);
    const verified = computedHash.toLowerCase() === entry.checksum.toLowerCase();

    if (!verified) {
      await FileSystem.deleteAsync(result.uri).catch(() => {});
      throw new Error(
        `Checksum verification failed for "${entry.id}". Expected ${entry.checksum}, got ${computedHash}.`
      );
    }

    const dbDir = defaultDatabaseDirectory;
    const dbDirUri = toFileUri(dbDir);
    const finalFileName = `bible-${entry.id.toLowerCase()}.db`;
    const finalPath = `${dbDir}/${finalFileName}`;
    const finalPathUri = toFileUri(finalPath);

    const dbDirInfo = await FileSystem.getInfoAsync(dbDirUri);
    if (!dbDirInfo.exists) {
      await FileSystem.makeDirectoryAsync(dbDirUri, { intermediates: true });
    }

    const existingInfo = await FileSystem.getInfoAsync(finalPathUri);
    if (existingInfo.exists) {
      await FileSystem.deleteAsync(finalPathUri);
    }

    await FileSystem.moveAsync({
      from: result.uri,
      to: finalPathUri,
    });

    onProgress?.(1);

    return { path: finalPath, verified: true };
  } catch (e) {
    const tempInfo = await FileSystem.getInfoAsync(tempPathUri);
    if (tempInfo.exists) {
      await FileSystem.deleteAsync(tempPathUri).catch(() => {});
    }
    throw e;
  }
}

/**
 * Delete a downloaded translation database file.
 */
export async function deleteTranslationDb(id: string): Promise<void> {
  if (!validateTranslationId(id)) {
    throw new Error(`Invalid translation ID: "${id}"`);
  }

  const dbDir = defaultDatabaseDirectory;
  const fileName = `bible-${id.toLowerCase()}.db`;
  const filePath = `${dbDir}/${fileName}`;
  const filePathUri = toFileUri(filePath);

  const info = await FileSystem.getInfoAsync(filePathUri);
  if (info.exists) {
    await FileSystem.deleteAsync(filePathUri);
  }
}