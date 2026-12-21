// GET /api/cupons — lista pública dos cupons ATIVOS marcados como públicos
// (hoje: DESCONTO50). Serve para o site reconhecer na hora cupons novos que
// o dono criar no painel, sem precisar editar a página. Cupons não públicos
// (ex.: VIP100) nunca aparecem aqui, mas continuam válidos na geração do
// boleto, onde a conferência é feita no servidor.
import { responder } from "./_lib/http.js";
import { lerCupons } from "./_lib/cupons-store.js";
import { cupomVigente } from "./_lib/regras.js";

export default async function handler(req, res) {
  if (req.method !== "GET") return responder(res, 405, { erro: "Método não permitido." });
  try {
    const lista = await lerCupons();
    const publicos = lista
      .filter((c) => c.publico === true && cupomVigente(c))
      .map((c) => ({ codigo: c.codigo, tipo: c.tipo, valor: c.valor }));
    return responder(res, 200, { cupons: publicos });
  } catch (e) {
    return responder(res, 200, { cupons: [] });
  }
}
