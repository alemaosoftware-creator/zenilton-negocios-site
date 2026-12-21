// POST /api/pagamento — gera a cobrança no Asaas na forma escolhida no site
// (Pix, boleto ou cartão), com o preço recalculado no servidor e o cupom
// validado no servidor. Ver api/_lib/gerar-pagamento.js.
import { lerCorpoJSON, responder } from "./_lib/http.js";
import { gerarPagamento } from "./_lib/gerar-pagamento.js";

export default async function handler(req, res) {
  if (req.method !== "POST") return responder(res, 405, { erro: "Método não permitido." });
  let corpo;
  try { corpo = await lerCorpoJSON(req); } catch (e) { corpo = {}; }
  const { status, corpo: resposta } = await gerarPagamento(corpo);
  return responder(res, status, resposta);
}
