// POST /api/boleto — gera a cobrança no Asaas a partir do formulário do site.
// O preço NUNCA vem do navegador: é recalculado aqui pelo catálogo oficial,
// e o cupom é validado no servidor contra a lista persistida (Vercel Blob).
import { lerCorpoJSON, responder } from "./_lib/http.js";
import {
  CATALOGO, somenteDigitos, cpfValido, emailValido, telefoneValido,
  nomeValido, hojeISO, somarDiasISO, calcularDesconto, normalizarCodigoCupom
} from "./_lib/regras.js";
import { buscarCupom } from "./_lib/cupons-store.js";
import { asaasConfigurado, obterOuCriarCliente, criarCobrancaBoleto, linhaDigitavel } from "./_lib/asaas.js";

export default async function handler(req, res) {
  if (req.method !== "POST") return responder(res, 405, { erro: "Método não permitido." });

  let corpo;
  try { corpo = await lerCorpoJSON(req); } catch (e) { corpo = {}; }

  const nome = String(corpo.nome || "").trim();
  const cpf = somenteDigitos(corpo.cpf);
  const email = String(corpo.email || "").trim();
  const telefone = somenteDigitos(corpo.telefone);
  const item = CATALOGO[String(corpo.item || "")];
  const codigoCupom = normalizarCodigoCupom(corpo.cupom);

  const erros = [];
  if (!nomeValido(nome)) erros.push("Informe seu nome completo.");
  if (!cpfValido(cpf)) erros.push("CPF inválido — confira os números digitados.");
  if (!emailValido(email)) erros.push("E-mail inválido.");
  if (!telefoneValido(telefone)) erros.push("Informe um WhatsApp/telefone válido com DDD.");
  if (!item) erros.push("Curso não reconhecido. Volte à página e toque no botão do curso desejado.");
  if (erros.length) return responder(res, 400, { erro: erros.join(" ") });

  // Cupom: validado no servidor; cupom digitado e inválido NÃO é ignorado.
  let desconto = 0;
  let cupomAplicado = null;
  if (codigoCupom) {
    let cupom = null;
    try { cupom = await buscarCupom(codigoCupom); } catch (e) { cupom = null; }
    const calc = cupom ? calcularDesconto(cupom, item.preco) : null;
    if (calc === null) {
      return responder(res, 400, { erro: "Cupom “" + codigoCupom + "” inválido, vencido ou inativo. Confira a palavra do cupom ou continue sem cupom." });
    }
    desconto = calc;
    cupomAplicado = cupom.codigo;
  }

  const valorFinal = Math.round((item.preco - desconto) * 100) / 100;
  const vencimento = somarDiasISO(hojeISO(), 5);

  if (!asaasConfigurado()) {
    // Chave do Asaas ainda não cadastrada na Vercel (ASAAS_API_KEY).
    return responder(res, 503, {
      erro: "A geração automática do boleto está sendo ativada. Toque no botão de WhatsApp abaixo que geramos o seu boleto na hora.",
      pendenteConfiguracao: true,
      resumo: { item: item.descricao, valorOriginal: item.preco, desconto, valorFinal, cupom: cupomAplicado }
    });
  }

  try {
    const cliente = await obterOuCriarCliente({ nome, cpf, email, telefone });
    const cobranca = await criarCobrancaBoleto({
      clienteId: cliente.id,
      valor: valorFinal,
      vencimento,
      descricao: item.descricao + " — Zenilton Cursos e Treinamentos" + (cupomAplicado ? " (cupom " + cupomAplicado + ")" : ""),
      referencia: String(corpo.item)
    });
    const linha = cobranca.identificationField || (await linhaDigitavel(cobranca.id));
    return responder(res, 200, {
      ok: true,
      cobrancaId: cobranca.id,
      item: item.descricao,
      valorOriginal: item.preco,
      desconto,
      cupom: cupomAplicado,
      valorFinal,
      vencimento: cobranca.dueDate || vencimento,
      linhaDigitavel: linha || null,
      boletoUrl: cobranca.bankSlipUrl || null,
      paginaCobranca: cobranca.invoiceUrl || null,
      pix: cobranca.pixTransaction
        ? { copiaECola: cobranca.pixTransaction.payload || null, qrCode: cobranca.pixTransaction.encodedImage || null }
        : null
    });
  } catch (e) {
    return responder(res, 502, {
      erro: "Não foi possível gerar o boleto agora (" + (e.message || "erro no Asaas") + "). Tente de novo em instantes ou chame no WhatsApp que geramos para você."
    });
  }
}
