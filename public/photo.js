// Makes a photo smaller before it is sent
export async function shrink(file, max, quality) {
  const im = await createImageBitmap(file, { imageOrientation: 'from-image' }).catch(() => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = URL.createObjectURL(file); }));
  const s = Math.min(1, max / Math.max(im.width, im.height)), cv = document.createElement('canvas');
  cv.width = Math.round(im.width * s); cv.height = Math.round(im.height * s); cv.getContext('2d').drawImage(im, 0, 0, cv.width, cv.height);
  return cv.toDataURL('image/jpeg', quality);
}
