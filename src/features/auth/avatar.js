export function defaultAvatar(gender) {
  const hair = gender==='female' ? '<path fill="#504039" d="M12 37V23a16 16 0 0132 0v14z"/>' : '';
  const face = gender==='prefer_not_to_say' ? '<circle cx="28" cy="22" r="10" fill="#87958a"/>' :
    hair+'<circle cx="28" cy="23" r="11" fill="#e9bc9c"/><path fill="#504039" d="M16 24q-3-18 12-18 14 0 13 16-9 0-12-8-3 8-13 10"/><path d="M25 27q3 3 6 0" stroke="#8d5f4f" fill="none"/>';
  return 'data:image/svg+xml,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 56 56"><rect width="56" height="56" fill="#eeeee4"/>'+face+'<path d="M7 57q1-22 21-22t21 22" fill="#829586"/></svg>');
}

export async function makeThumbnail(file) {
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 8 * 1024 * 1024) {
    throw new Error('Choose a JPG, PNG or WebP under 8 MB.');
  }
  const bitmap = await createImageBitmap(file);
  try {
    const canvas = document.createElement('canvas');
    const side = Math.min(bitmap.width, bitmap.height);
    for (const size of [64, 48, 32]) {
      canvas.width = canvas.height = size;
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, size, size);
      ctx.drawImage(bitmap, (bitmap.width-side)/2, (bitmap.height-side)/2, side, side, 0, 0, size, size);
      const photo = canvas.toDataURL('image/jpeg', 0.65);
      if (photo.length <= 1800) return photo;
    }
    throw new Error('Please choose a simpler picture.');
  } finally {
    bitmap.close();
  }
}
