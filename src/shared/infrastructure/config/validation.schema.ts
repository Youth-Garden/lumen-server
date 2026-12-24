import * as Joi from 'joi';

export const validationSchema = Joi.object({
  NODE_ENV: Joi.string()
    .valid('development', 'staging', 'production', 'test')
    .required(),
  PORT: Joi.number().default(3000),
  COOKIE_SECRET: Joi.string().required(),
  FRONTEND_URL: Joi.string().uri().required(),
  BACKEND_URL: Joi.string().uri().optional(),

  JWT_SECRET: Joi.string().min(32).required(),
  JWT_EXPIRES_IN: Joi.number().default(900),
  JWT_REFRESH_SECRET: Joi.string().min(32).required(),
  JWT_REFRESH_EXPIRES_IN: Joi.number().default(2592000),

  DATABASE_URL: Joi.string().required(),

  GOOGLE_CLIENT_ID: Joi.string().required(),

  UPSTASH_REDIS_URL: Joi.string().uri().required(),
  RESEND_API_KEY: Joi.string().when('NODE_ENV', {
    is: 'development',
    then: Joi.string().allow('').optional(),
    otherwise: Joi.string().required(),
  }),
  EMAIL_FROM: Joi.string().when('RESEND_API_KEY', {
    is: Joi.string().min(1).required(),
    then: Joi.string().email().required(),
    otherwise: Joi.string().allow('').optional(),
  }),

  MEDIA_STORAGE: Joi.string()
    .valid('local', 'remote')
    .allow('')
    .optional()
    .when('NODE_ENV', {
      is: 'production',
      then: Joi.string().invalid('local').messages({
        'any.invalid': 'MEDIA_STORAGE cannot be local in production',
      }),
    }),
  MEDIA_DIRECTORY: Joi.string().allow('').optional(),

  R2_ACCESS_KEY: Joi.string().required(),
  R2_SECRET_KEY: Joi.string().required(),
  R2_BUCKET_NAME: Joi.string().required(),
  R2_ENDPOINT: Joi.string().uri().required(),
  R2_PUBLIC_URL: Joi.string().uri().required(),

  CLOUDINARY_CLOUD_NAME: Joi.string().optional(),
  CLOUDINARY_API_KEY: Joi.string().optional(),
  CLOUDINARY_API_SECRET: Joi.string().optional(),
  CLOUDINARY_URL: Joi.string().optional(),
});
