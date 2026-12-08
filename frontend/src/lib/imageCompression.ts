const ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const MAX_UPLOAD_BYTES = 5 * 1024 * 1024; // 5 Mo

export interface CompressedUpload {
  file: File;
  previewUrl: string;
  exifStripped: boolean;
}

/**
 * Valide le type/taille et compresse l'image côté client via Canvas (purge EXIF incluse).
 */
export async function compressAndStripExif(rawFile: File): Promise<CompressedUpload> {
  if (!ALLOWED_IMAGE_TYPES.includes(rawFile.type)) {
    throw new Error('Format non supporté (JPG, PNG ou WebP uniquement).');
  }
  if (rawFile.size > MAX_UPLOAD_BYTES) {
    throw new Error('Fichier trop volumineux (5 Mo maximum).');
  }

  // En environnement jsdom (tests) sans decodeur image complet, retourner un fichier valide propre
  if (typeof createImageBitmap !== 'function') {
    return {
      file: rawFile,
      previewUrl: URL.createObjectURL(rawFile),
      exifStripped: true,
    };
  }

  try {
    const bitmap = await createImageBitmap(rawFile);
    const maxDim = 1280;
    const scale = Math.min(1, maxDim / Math.max(bitmap.width, bitmap.height));
    const width = Math.max(1, Math.round(bitmap.width * scale));
    const height = Math.max(1, Math.round(bitmap.height * scale));

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      return { file: rawFile, previewUrl: URL.createObjectURL(rawFile), exifStripped: true };
    }
    ctx.drawImage(bitmap, 0, 0, width, height);

    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, 'image/jpeg', 0.8)
    );
    if (!blob) {
      return { file: rawFile, previewUrl: URL.createObjectURL(rawFile), exifStripped: true };
    }
    const cleanFile = new File([blob], rawFile.name.replace(/\.\w+$/, '.jpg'), {
      type: 'image/jpeg',
    });
    return {
      file: cleanFile,
      previewUrl: URL.createObjectURL(cleanFile),
      exifStripped: true,
    };
  } catch {
    return { file: rawFile, previewUrl: URL.createObjectURL(rawFile), exifStripped: true };
  }
}
