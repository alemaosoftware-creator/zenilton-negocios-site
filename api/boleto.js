// POST /api/boleto — compatibilidade: gera a cobrança como BOLETO.
// A lógica vive em api/_lib/gerar-pagamento.js, compartilhada com
// /api/pagamento (Pix, boleto e cartão).
import { lerCorpoJSON, responder } from "./_lib/http.js";
import { gerarPagamento } from "./_lib/gerar-pagamento.js";

export default async function handler(req, res) {
  if (req.method !== "POST") return responder(res, 405, { erro: "Método não permitido." });
  let corpo;
  try { corpo = await lerCorpoJSON(req); } catch (e) { corpo = {}; }
  const { status, corpo: resposta } = await gerarPagamento(corpo, "boleto");
  return responder(res, status, resposta);
}
