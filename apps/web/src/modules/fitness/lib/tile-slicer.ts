export const MAX_SCREENSHOT_BYTES = 15 * 1024 * 1024; // 15 MB
export const MAX_TILE_BYTES = 4 * 1024 * 1024; // 4 MB
export const MAX_TILE_WIDTH = 1080;
export const TILE_TARGET_HEIGHT = 1600;
export const TILE_OVERLAP_RATIO = 0.15;
export const MAX_TILES = 16;
export const SCROLLING_ASPECT_RATIO = 2.2;

export type TileSliceRect = {
  index: number;
  srcX: number;
  srcY: number;
  srcWidth: number;
  srcHeight: number;
  destWidth: number;
  destHeight: number;
};

export type SlicedImageTile = {
  index: number;
  total: number;
  blob: Blob;
  width: number;
  height: number;
};

export function computeTileSlices(naturalWidth: number, naturalHeight: number): TileSliceRect[] {
  if (naturalWidth <= 0 || naturalHeight <= 0) {
    throw new Error('Dimensiones de imagen inválidas.');
  }

  const scale = Math.min(1, MAX_TILE_WIDTH / naturalWidth);
  const destWidth = Math.max(1, Math.round(naturalWidth * scale));
  const scaledHeight = Math.max(1, Math.round(naturalHeight * scale));
  const aspectRatio = naturalHeight / naturalWidth;

  if (aspectRatio <= SCROLLING_ASPECT_RATIO && scaledHeight <= TILE_TARGET_HEIGHT * 1.25) {
    return [
      {
        index: 0,
        srcX: 0,
        srcY: 0,
        srcWidth: naturalWidth,
        srcHeight: naturalHeight,
        destWidth,
        destHeight: scaledHeight,
      },
    ];
  }

  const srcSliceHeight = Math.min(naturalHeight, Math.round(TILE_TARGET_HEIGHT / scale));
  const step = Math.max(1, Math.round(srcSliceHeight * (1 - TILE_OVERLAP_RATIO)));

  const slices: TileSliceRect[] = [];
  let srcY = 0;

  while (srcY < naturalHeight && slices.length < MAX_TILES) {
    const remaining = naturalHeight - srcY;
    const isLastByMax = slices.length === MAX_TILES - 1;
    const height = isLastByMax ? remaining : Math.min(srcSliceHeight, remaining);
    const destHeight = Math.max(1, Math.round(height * scale));

    slices.push({
      index: slices.length,
      srcX: 0,
      srcY,
      srcWidth: naturalWidth,
      srcHeight: height,
      destWidth,
      destHeight,
    });

    if (srcY + height >= naturalHeight) break;
    srcY += step;
  }

  return slices;
}

function canvasToJpegBlob(canvas: HTMLCanvasElement, quality = 0.86): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) {
          resolve(blob);
        } else {
          reject(new Error('No se pudo codificar la franja de la captura.'));
        }
      },
      'image/jpeg',
      quality,
    );
  });
}

export async function sliceImageFileToTiles(file: File): Promise<SlicedImageTile[]> {
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
    throw new Error('Formato no soportado. Usa una captura PNG, JPG o WebP.');
  }
  if (file.size === 0 || file.size > MAX_SCREENSHOT_BYTES) {
    throw new Error('La captura debe pesar menos de 15 MB.');
  }

  const bitmap = await createImageBitmap(file);
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');

  try {
    if (!ctx) {
      throw new Error('El navegador no pudo inicializar el lienzo de recorte.');
    }

    const slices = computeTileSlices(bitmap.width, bitmap.height);
    const tiles: SlicedImageTile[] = [];

    for (const slice of slices) {
      canvas.width = slice.destWidth;
      canvas.height = slice.destHeight;
      ctx.clearRect(0, 0, slice.destWidth, slice.destHeight);
      ctx.drawImage(
        bitmap,
        slice.srcX,
        slice.srcY,
        slice.srcWidth,
        slice.srcHeight,
        0,
        0,
        slice.destWidth,
        slice.destHeight,
      );

      let blob = await canvasToJpegBlob(canvas, 0.86);
      if (blob.size > MAX_TILE_BYTES) {
        blob = await canvasToJpegBlob(canvas, 0.7);
      }

      tiles.push({
        index: slice.index,
        total: slices.length,
        blob,
        width: slice.destWidth,
        height: slice.destHeight,
      });
    }

    return tiles;
  } finally {
    canvas.width = 0;
    canvas.height = 0;
    bitmap.close();
  }
}
