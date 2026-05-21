const CLOUD_NAME = import.meta.env.VITE_CLOUDINARY_CLOUD_NAME;
const UPLOAD_PRESET = import.meta.env.VITE_CLOUDINARY_UPLOAD_PRESET;
const UPLOAD_URL = `https://api.cloudinary.com/v1_1/${CLOUD_NAME}/image/upload`;

export function buildPhotoPublicId(patientId, tipo) {
  const now = new Date();
  const YYYY = now.getFullYear();
  const HR = String(now.getHours()).padStart(2, "0");
  const MIN = String(now.getMinutes()).padStart(2, "0");
  const SEC = String(now.getSeconds()).padStart(2, "0");

  const tipoNorm = tipo
    .toLowerCase()
    .replace(/\s+/g, "_")
    .replace(/[^a-z0-9_]/g, "");

  return `cardicu/${patientId}/${YYYY}_${HR}_${MIN}_${SEC}_${tipoNorm}`;
}

export async function uploadPhoto(file, publicId, onProgress) {
  if (!CLOUD_NAME || !UPLOAD_PRESET) {
    throw new Error(
      "Cloudinary non configurato. Aggiungi VITE_CLOUDINARY_CLOUD_NAME " +
        "e VITE_CLOUDINARY_UPLOAD_PRESET nel file .env",
    );
  }

  const formData = new FormData();
  formData.append("file", file);
  formData.append("upload_preset", UPLOAD_PRESET);
  formData.append("public_id", publicId);
  formData.append("folder", "cardicu");

  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();

    xhr.upload.addEventListener("progress", (e) => {
      if (e.lengthComputable && onProgress) {
        onProgress(Math.round((e.loaded / e.total) * 100));
      }
    });

    xhr.addEventListener("load", () => {
      if (xhr.status === 200) {
        const data = JSON.parse(xhr.responseText);
        resolve({
          url: data.secure_url,
          publicId: data.public_id,
          width: data.width,
          height: data.height,
          bytes: data.bytes,
        });
      } else {
        try {
          const err = JSON.parse(xhr.responseText);
          reject(new Error(err.error?.message || "Errore upload Cloudinary"));
        } catch {
          reject(new Error("Errore upload Cloudinary"));
        }
      }
    });

    xhr.addEventListener("error", () => {
      reject(new Error("Errore di rete durante l'upload"));
    });

    xhr.open("POST", UPLOAD_URL);
    xhr.send(formData);
  });
}

export function markPhotoAsDeleted(publicId) {
  console.log("Photo marked for deletion:", publicId);
}
