// Compresses an uploaded/captured image in the browser so it fits comfortably in localStorage.
export async function compressImageFile(file: File, maxDim = 960, quality = 0.78): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Please choose an image file.');
  }

  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Could not read that image.'));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Could not load that image.'));
    el.src = dataUrl;
  });

  const longest = Math.max(img.naturalWidth || img.width, img.naturalHeight || img.height);
  if (!longest) throw new Error('Image appears to be empty.');

  const scale = longest > maxDim ? maxDim / longest : 1;
  const w = Math.max(1, Math.round((img.naturalWidth || img.width) * scale));
  const h = Math.max(1, Math.round((img.naturalHeight || img.height) * scale));

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return dataUrl;
  ctx.drawImage(img, 0, 0, w, h);

  const compressed = canvas.toDataURL('image/jpeg', quality);
  // If compression produced something larger for tiny icons, keep the smaller one
  return compressed.length < dataUrl.length ? compressed : dataUrl;
}
