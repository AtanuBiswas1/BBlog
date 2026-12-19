import { AppError } from '../utils/errors.js';

export function validateBody(schema) {
  return (req, _res, next) => {
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      const msg = parsed.error.errors.map((e) => `${e.path.join('.')}: ${e.message}`).join(', ');
      return next(new AppError(msg, 400, 'VALIDATION_ERROR'));
    }
    req.body = parsed.data;
    next();
  };
}
