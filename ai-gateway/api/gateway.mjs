import { configure } from '../core.mjs';
import { handleRequest } from '../gateway.mjs';

configure(process.env);

/** Vercel Node Function 入口：/api/ai/* 由 vercel.json 重写到 /api/gateway */
export default function handler(req, res) {
  return handleRequest(req, res);
}
