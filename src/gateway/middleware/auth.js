// Middleware gateway: setiap request (kecuali login) divalidasi lewat AuthenticationService.
const authService = require('../../services/utility/authService');
const ApiError = require('../../utils/ApiError');

function authenticate(req, _res, next) {
  try {
    req.user = authService.verifyToken(req.headers.authorization); // { id, role, name }
    next();
  } catch (err) {
    next(err);
  }
}

function requireRole(...roles) {
  return (req, _res, next) => {
    if (!roles.includes(req.user.role)) return next(ApiError.forbidden());
    next();
  };
}

module.exports = { authenticate, requireRole };
