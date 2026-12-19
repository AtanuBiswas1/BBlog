import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { fileURLToPath } from 'url';
import { v2 as cloudinary } from 'cloudinary';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const UPLOADS_DIR = process.env.VERCEL
  ? '/tmp/bblog-uploads'
  : path.resolve(__dirname, '../../uploads');

if (process.env.STORAGE_PROVIDER === 'cloudinary' && process.env.CLOUDINARY_CLOUD_NAME) {
  cloudinary.config({
    cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
    api_key: process.env.CLOUDINARY_API_KEY,
    api_secret: process.env.CLOUDINARY_API_SECRET,
  });
}

export async function saveUploadedBuffer(buffer, { filename = 'file.png', folder = 'bblog', mimeType = 'image/png' } = {}) {
  const useCloudinary =
    process.env.STORAGE_PROVIDER === 'cloudinary' &&
    process.env.CLOUDINARY_CLOUD_NAME &&
    process.env.CLOUDINARY_API_KEY;

  if (useCloudinary) {
    const resourceType = mimeType.startsWith('audio/') ? 'video' : 'image';
    const result = await new Promise((resolve, reject) => {
      const stream = cloudinary.uploader.upload_stream(
        { folder, resource_type: resourceType },
        (error, res) => (error ? reject(error) : resolve(res))
      );
      stream.end(buffer);
    });
    return { url: result.secure_url, key: result.public_id };
  }

  // Local disk fallback for seamless local dev (uses /tmp on Vercel if Cloudinary isn't set)
  if (!fs.existsSync(UPLOADS_DIR)) {
    fs.mkdirSync(UPLOADS_DIR, { recursive: true });
  }
  const ext = path.extname(filename) || (mimeType === 'audio/wav' ? '.wav' : '.png');
  const safeName = `${Date.now()}-${crypto.randomBytes(6).toString('hex')}${ext}`;
  const filePath = path.join(UPLOADS_DIR, safeName);
  await fs.promises.writeFile(filePath, buffer);
  return { url: `/uploads/${safeName}`, key: safeName };
}

export async function deleteStoredFile(fileUrlOrKey) {
  if (!fileUrlOrKey) return;
  if (fileUrlOrKey.startsWith('/uploads/')) {
    const localPath = path.join(UPLOADS_DIR, path.basename(fileUrlOrKey));
    if (fs.existsSync(localPath)) {
      await fs.promises.unlink(localPath).catch(() => {});
    }
    return;
  }
  if (process.env.STORAGE_PROVIDER === 'cloudinary' && process.env.CLOUDINARY_CLOUD_NAME) {
    await cloudinary.uploader.destroy(fileUrlOrKey).catch(() => {});
  }
}
