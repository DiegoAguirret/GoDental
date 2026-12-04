// Reduce las fotos antes de subirlas (capturas de Yape, radiografías): menos espacio en el plan gratis.
// Un PNG o WebP puede tener fondo transparente (un logo): se guarda como WebP, que lo conserva. Pasarlo a
// JPEG pintaba de negro lo transparente. Si el navegador no sabe hacer WebP, entrega PNG.
export async function compressImage(file: Blob, max = 1400, quality = 0.75): Promise<Blob> {
  if (!file.type.startsWith("image/") || file.type === "image/svg+xml") return file;
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((res, rej) => {
      const i = new Image();
      i.onload = () => res(i);
      i.onerror = rej;
      i.src = url;
    });
    const scale = Math.min(1, max / Math.max(img.width, img.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(img.width * scale);
    canvas.height = Math.round(img.height * scale);
    canvas.getContext("2d")!.drawImage(img, 0, 0, canvas.width, canvas.height);
    const alpha = file.type === "image/png" || file.type === "image/webp";
    return await new Promise<Blob>((res) => canvas.toBlob((b) => res(b ?? file), alpha ? "image/webp" : "image/jpeg", quality));
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function blobToDataUrl(file: Blob): Promise<string> {
  return new Promise((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(String(r.result));
    r.onerror = rej;
    r.readAsDataURL(file);
  });
}
