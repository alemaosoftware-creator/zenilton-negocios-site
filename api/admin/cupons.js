// Administração de cupons — protegida pelo código de acesso guardado na
// variável de ambiente CUPONS_ADMIN_CODIGO (o navegador manda o código no
// cabeçalho "x-admin-codigo"; ele nunca fica no código nem na página).
//   GET    /api/admin/cupons            → lista TODOS os cupons
//   POST   /api/admin/cupons            → cria ou atualiza (pelo código)
//   POST   /api/admin/cupons {acao:"excluir", codigo} → remove
// As alterações valem na hora para o site e para a geração de boletos,
// porque todos leem a mesma lista persistida (Vercel Blob).
import { timingSafeEqual } from "node:crypto";
import { lerCorpoJSON, responder } from "../_lib/http.js";
import { lerCupons, gravarCupons } from "../_lib/cupons-store.js";
import { normalizarCodigoCupom, validarNovoCupom } from "../_lib/regras.js";

function autorizado(req) {
  const esperado = process.env.CUPONS_ADMIN_CODIGO || "";
  if (!esperado) return false;
  const recebido = String(req.headers["x-admin-codigo"] || "");
  const a = Buffer.from(recebido);
  const b = Buffer.from(esperado);
  return a.length === b.length && timingSafeEqual(a, b);
}

export default async function handler(req, res) {
  if (!process.env.CUPONS_ADMIN_CODIGO) {
    return responder(res, 503, { erro: "Código de acesso do painel ainda não configurado na Vercel (CUPONS_ADMIN_CODIGO)." });
  }
  if (!autorizado(req)) return responder(res, 401, { erro: "Código de acesso incorreto." });

  try {
    if (req.method === "GET") {
      const lista = await lerCupons();
      return responder(res, 200, { cupons: lista });
    }

    if (req.method === "POST") {
      const corpo = await lerCorpoJSON(req);
      const lista = await lerCupons();
      const codigo = normalizarCodigoCupom(corpo.codigo);

      if (corpo.acao === "excluir") {
        const nova = lista.filter((c) => c.codigo !== codigo);
        if (nova.length === lista.length) return responder(res, 404, { erro: "Cupom não encontrado." });
        await gravarCupons(nova);
        return responder(res, 200, { ok: true, cupons: nova });
      }

      const erros = validarNovoCupom(corpo);
      if (erros.length) return responder(res, 400, { erro: erros.join(" ") });

      const registro = {
        codigo,
        tipo: corpo.tipo,
        valor: Number(corpo.valor),
        ativo: corpo.ativo !== false,
        publico: corpo.publico === true,
        validade: corpo.validade ? String(corpo.validade) : null
      };
      const idx = lista.findIndex((c) => c.codigo === codigo);
      if (idx >= 0) lista[idx] = registro; else lista.push(registro);
      await gravarCupons(lista);
      return responder(res, 200, { ok: true, cupons: lista });
    }

    return responder(res, 405, { erro: "Método não permitido." });
  } catch (e) {
    return responder(res, 500, { erro: "Erro ao acessar a lista de cupons: " + (e.message || e) });
  }
}
