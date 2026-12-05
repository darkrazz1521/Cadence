export function notFoundHandler(_req, res) {
  res.status(404).json({ error: 'API endpoint not found.' });
}

export function errorHandler(err, _req, res, _next) {
  if (err.name === 'ValidationError') {
    const firstMsg = Object.values(err.errors || {})[0]?.message || 'Validation failed.';
    return res.status(400).json({ error: firstMsg });
  }

  if (err.name === 'CastError') {
    return res.status(400).json({ error: 'Invalid resource identifier format.' });
  }

  if (err.code === 11000) {
    return res.status(409).json({ error: 'An account with this email already exists.' });
  }

  const status = err.statusCode || err.status || 500;
  const message =
    status >= 500 && process.env.NODE_ENV === 'production'
      ? 'Internal server error.'
      : err.message || 'Internal server error.';

  return res.status(status).json({ error: message });
}
