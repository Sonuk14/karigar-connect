import jwt from 'jsonwebtoken';
import { bad } from './util.js';

export function requireAuth(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) return bad(res, 'Login zaroori hai', 401);
  try {
    req.user = jwt.verify(token, process.env.JWT_SECRET);
    return next();
  } catch {
    return bad(res, 'Session khatam ho gayi. Dubara login karein', 401);
  }
}

export function requireRole(...roles) {
  return (req, res, next) => {
    if (!roles.includes(req.user.role)) return bad(res, 'Aapko yeh permission nahi hai', 403);
    return next();
  };
}
