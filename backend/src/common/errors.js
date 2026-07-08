// Typed error classes — Engineering Spec §8. Service methods never throw a bare Error;
// they throw one of these, which errorHandler.js maps centrally to the HTTP envelope
// defined in Engineering Spec §3: { error: { code, message, details? } }.

export class AppError extends Error {
  constructor(code, message, status, details) {
    super(message);
    this.code = code;
    this.status = status;
    this.details = details;
  }
}

export class NotFoundError extends AppError {
  constructor(message = 'Resource not found', details) {
    super('NOT_FOUND', message, 404, details);
  }
}

export class ForbiddenError extends AppError {
  constructor(message = 'You do not have permission to do this', details) {
    super('FORBIDDEN', message, 403, details);
  }
}

export class ConflictError extends AppError {
  constructor(message = 'Conflict', details) {
    super('CONFLICT', message, 409, details);
  }
}

export class ValidationError extends AppError {
  constructor(message = 'Invalid input', details) {
    super('VALIDATION_ERROR', message, 400, details);
  }
}

export class UnauthorizedError extends AppError {
  constructor(message = 'Authentication required', details) {
    super('UNAUTHORIZED', message, 401, details);
  }
}
