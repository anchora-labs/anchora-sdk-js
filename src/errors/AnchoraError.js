class AnchoraError extends Error {
  constructor(message, code, statusCode) {
    super(message);
    this.name = 'AnchoraError';
    this.code = code;
    this.statusCode = statusCode;
    Error.captureStackTrace(this, this.constructor);
  }
}

class ValidationError extends AnchoraError {
  constructor(message) {
    super(message, 'VALIDATION_ERROR', 400);
    this.name = 'ValidationError';
  }
}

class AuthenticationError extends AnchoraError {
  constructor(message) {
    super(message, 'AUTHENTICATION_ERROR', 401);
    this.name = 'AuthenticationError';
  }
}

class NetworkError extends AnchoraError {
  constructor(message) {
    super(message, 'NETWORK_ERROR', 500);
    this.name = 'NetworkError';
  }
}

class VerificationError extends AnchoraError {
  constructor(message) {
    super(message, 'VERIFICATION_ERROR', 400);
    this.name = 'VerificationError';
  }
}

module.exports = {
  AnchoraError,
  ValidationError,
  AuthenticationError,
  NetworkError,
  VerificationError,
};
