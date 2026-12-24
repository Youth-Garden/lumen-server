import { registerAs } from '@nestjs/config';

export type MediaStorage = 'local' | 'remote';

export interface InfrastructureConfig {
  media: { storage: MediaStorage; directory: string };
  redis: { url?: string };
  resend: { apiKey?: string; from?: string };
  r2: {
    accessKey?: string;
    secretKey?: string;
    bucket?: string;
    endpoint?: string;
    publicUrl?: string;
  };
  cloudinary: {
    cloudName?: string;
    apiKey?: string;
    apiSecret?: string;
    url?: string;
  };
}

function readMediaStorage(): MediaStorage {
  const { MEDIA_STORAGE, NODE_ENV } = process.env;
  if (MEDIA_STORAGE) return MEDIA_STORAGE === 'local' ? 'local' : 'remote';
  return NODE_ENV === 'development' || NODE_ENV === 'test' ? 'local' : 'remote';
}

export default registerAs('infrastructure', (): InfrastructureConfig => ({
  media: {
    storage: readMediaStorage(),
    directory: process.env.MEDIA_DIRECTORY || 'storage/media',
  },
  redis: {
    url: process.env.UPSTASH_REDIS_URL,
  },
  resend: {
    apiKey: process.env.RESEND_API_KEY,
    from: process.env.EMAIL_FROM,
  },
  r2: {
    accessKey: process.env.R2_ACCESS_KEY,
    secretKey: process.env.R2_SECRET_KEY,
    bucket: process.env.R2_BUCKET_NAME,
    endpoint: process.env.R2_ENDPOINT,
    publicUrl: process.env.R2_PUBLIC_URL,
  },
  cloudinary: {
    cloudName: process.env.CLOUDINARY_CLOUD_NAME,
    apiKey: process.env.CLOUDINARY_API_KEY,
    apiSecret: process.env.CLOUDINARY_API_SECRET,
    url: process.env.CLOUDINARY_URL,
  },
}));
