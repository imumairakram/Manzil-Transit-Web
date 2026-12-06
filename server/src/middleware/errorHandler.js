function createError(status, code, message, details = undefined) {
  const err = new Error(message);
  err.status = status;
  err.code = code;
  if (details !== undefined) err.details = details;
  return err;
}

function notFoundHandler(req, res, next) {
  next(createError(404, 'NOT_FOUND', `Route ${req.originalUrl} not found`));
}

function errorHandler(err, req, res, next) {
  const status = err.status || 500;
  let code = err.code;
  if (!code) {
    if (status === 400) code = 'VALIDATION_ERROR';
    else if (status === 404) code = 'NOT_FOUND';
    else if (status === 429) code = 'RATE_LIMITED';
    else code = 'INTERNAL_ERROR';
  }

  const payload = {
    error: {
      code,
      message: err.message || 'Internal Server Error'
    }
  };
  if (err.details !== undefined) {
    payload.error.details = err.details;
  }

  res.status(status).json(payload);
}

module.exports = {
  createError,
  notFoundHandler,
  errorHandler
};
