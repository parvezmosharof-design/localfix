export async function compressImageToJpeg(
  file: File,
  opts: {
    maxSide: number;
    quality: number;
    maxDataUrlLength: number;
    squareCrop?: boolean;
  }
): Promise<string> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Invalid image file.'));
      el.src = objectUrl;
    });

    const srcW = img.naturalWidth || img.width;
    const srcH = img.naturalHeight || img.height;

    let targetW = opts.maxSide;
    let targetH = opts.maxSide;
    let sx = 0;
    let sy = 0;
    let sW = srcW;
    let sH = srcH;

    if (opts.squareCrop) {
      const minSide = Math.min(srcW, srcH);
      sx = (srcW - minSide) / 2;
      sy = (srcH - minSide) / 2;
      sW = minSide;
      sH = minSide;
    } else {
      const scale = Math.min(1, opts.maxSide / Math.max(srcW, srcH));
      targetW = Math.max(1, Math.round(srcW * scale));
      targetH = Math.max(1, Math.round(srcH * scale));
    }

    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Could not process image.');
    }

    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, targetW, targetH);
    ctx.drawImage(img, sx, sy, sW, sH, 0, 0, targetW, targetH);

    let dataUrl = canvas.toDataURL('image/jpeg', opts.quality);
    if (dataUrl.length > opts.maxDataUrlLength) {
      dataUrl = canvas.toDataURL('image/jpeg', Math.max(0.5, opts.quality - 0.15));
    }
    return dataUrl;
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
