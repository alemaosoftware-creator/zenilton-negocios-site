// Utilidades HTTP das funções serverless (runtime Node da Vercel).
export async function lerCorpoJSON(req) {
  if (req.body && typeof req.body === "object") return req.body;
  const partes = [];
  for await (const pedaco of req) partes.push(pedaco);
  const texto = Buffer.concat(partes).toString("utf8");
  if (!texto) return {};
  try { return JSON.parse(texto); } catch (e) { return {}; }
}

export function responder(res, status, obj) {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  res.end(JSON.stringify(obj));
}
