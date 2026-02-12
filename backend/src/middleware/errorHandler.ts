import { Request, Response, NextFunction } from 'express';
import { Prisma } from '@prisma/client';

interface ErrorResponse {
  status: number;
  message: string;
  code?: string;
  stack?: string;
}

/**
 * Express error handling middleware.
 * Catches errors, logs them, and returns appropriate JSON responses.
 * Handles Prisma-specific errors with proper HTTP status codes.
 */
export function errorHandler(
  err: Error,
  _req: Request,
  res: Response,
  _next: NextFunction,
): void {
  console.error('[ErrorHandler]', err);

  const isDevelopment = process.env.NODE_ENV !== 'production';
  const response: ErrorResponse = {
    status: 500,
    message: 'Internal server error',
  };

  // Handle Prisma known request errors
  if (err instanceof Prisma.PrismaClientKnownRequestError) {
    switch (err.code) {
      case 'P2002': {
        // Unique constraint violation
        const target = (err.meta?.target as string[]) || [];
        response.status = 409;
        response.message = `A record with this ${target.join(', ')} already exists`;
        response.code = 'UNIQUE_CONSTRAINT_VIOLATION';
        break;
      }
      case 'P2025': {
        // Record not found
        response.status = 404;
        response.message = 'The requested record was not found';
        response.code = 'NOT_FOUND';
        break;
      }
      case 'P2003': {
        // Foreign key constraint failure
        response.status = 400;
        response.message = 'Related record not found (foreign key constraint)';
        response.code = 'FOREIGN_KEY_VIOLATION';
        break;
      }
      case 'P2014': {
        // Required relation violation
        response.status = 400;
        response.message = 'Required relation violation';
        response.code = 'REQUIRED_RELATION_VIOLATION';
        break;
      }
      default: {
        response.status = 400;
        response.message = `Database error: ${err.message}`;
        response.code = err.code;
        break;
      }
    }
  }

  // Handle Prisma validation errors
  if (err instanceof Prisma.PrismaClientValidationError) {
    response.status = 400;
    response.message = 'Invalid data provided';
    response.code = 'VALIDATION_ERROR';
  }

  // Handle generic errors with status codes
  if ('statusCode' in err && typeof (err as Record<string, unknown>).statusCode === 'number') {
    response.status = (err as Record<string, unknown>).statusCode as number;
    response.message = err.message;
  }

  // Include stack trace in development
  if (isDevelopment) {
    response.stack = err.stack;
  }

  res.status(response.status).json(response);
}
