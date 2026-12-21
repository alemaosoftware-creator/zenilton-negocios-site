// Núcleo da geração de pagamentos (Pix, boleto e cartão) usado por
// /api/pagamento e /api/boleto. O preço NUNCA vem do navegador: é
// recalculado aqui pelo catálogo oficial, conforme a forma de pagamento,
// e o cupom é validado no servidor contra a lista persistida (Vercel Blob).
import {
  CATALOGO, FORMAS, precoDoItem, somenteDigitos, cpfValido, emailValido,
  telefoneValido, nomeValido, hojeISO, somarDiasISO, calcularDesconto,
  normalizarCodigoCupom
} from "./regras.js";
import { buscarCupom } from "./cupons-store.js";
import { asaasConfigurado, obterOuCriarCliente, criarCobranca, linhaDigitavel, pixQrCode } from "./asaas.js";

const ROTULOS = { pix: "Pix", boleto: "boleto", cartao: "cartão" };
// Prazo de vencimento da cobrança por forma (dias a partir de hoje).
const PRAZOS = { pix: 1, boleto: 5, cartao: 5 };

// corpo: dados do formulário. formaFixa: quando o endpoint já define a forma
// (ex.: /api/boleto), ela prevalece sobre o que veio no corpo.
// Retorna { status, corpo } para o endpoint responder.
export async function gerarPagamento(corpo, formaFixa) {
  const forma = formaFixa || String(corpo.forma || "");
  if (!FORMAS[forma]) {
    return { status: 400, corpo: { erro: "Forma de pagamento não reconhecida. Volte à página e toque no botão de Pix, boleto ou cartão do curso desejado." } };
  }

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
  if (erros.length) return { status: 400, corpo: { erro: erros.join(" ") } };

  const precoBase = precoDoItem(item, forma);

  // Cupom: validado no servidor; cupom digitado e inválido NÃO é ignorado.
  let desconto = 0;
  let cupomAplicado = null;
  if (codigoCupom) {
    let cupom = null;
    try { cupom = await buscarCupom(codigoCupom); } catch (e) { cupom = null; }
    const calc = cupom ? calcularDesconto(cupom, precoBase) : null;
    if (calc === null) {
      return { status: 400, corpo: { erro: "Cupom “" + codigoCupom + "” inválido, vencido ou inativo. Confira a palavra do cupom ou continue sem cupom." } };
    }
    desconto = calc;
    cupomAplicado = cupom.codigo;
  }

  const valorFinal = Math.round((precoBase - desconto) * 100) / 100;
  const vencimento = somarDiasISO(hojeISO(), PRAZOS[forma]);

  if (!asaasConfigurado()) {
    // Chave do Asaas ainda não cadastrada na Vercel (ASAAS_API_KEY).
    return {
      status: 503,
      corpo: {
        erro: "A geração automática de pagamentos está sendo ativada. Toque no botão de WhatsApp abaixo que preparamos tudo para você na hora.",
        pendenteConfiguracao: true,
        forma,
        resumo: { item: item.descricao, valorOriginal: precoBase, desconto, valorFinal, cupom: cupomAplicado }
      }
    };
  }

  try {
    const cliente = await obterOuCriarCliente({ nome, cpf, email, telefone });
    const cobranca = await criarCobranca({
      clienteId: cliente.id,
      valor: valorFinal,
      vencimento,
      descricao: item.descricao + " — Zenilton Cursos e Treinamentos" + (cupomAplicado ? " (cupom " + cupomAplicado + ")" : ""),
      referencia: String(corpo.item),
      billingType: FORMAS[forma]
    });

    const resposta = {
      ok: true,
      forma,
      cobrancaId: cobranca.id,
      item: item.descricao,
      valorOriginal: precoBase,
      desconto,
      cupom: cupomAplicado,
      valorFinal,
      vencimento: cobranca.dueDate || vencimento,
      paginaCobranca: cobranca.invoiceUrl || null
    };

    if (forma === "boleto") {
      resposta.linhaDigitavel = cobranca.identificationField || (await linhaDigitavel(cobranca.id));
      resposta.boletoUrl = cobranca.bankSlipUrl || null;
      // A página da cobrança também pode oferecer Pix; se o Asaas devolver
      // os dados do Pix junto da criação, eles são repassados.
      resposta.pix = cobranca.pixTransaction
        ? { copiaECola: cobranca.pixTransaction.payload || null, qrCode: cobranca.pixTransaction.encodedImage || null }
        : null;
    }

    if (forma === "pix") {
      resposta.pix = await pixQrCode(cobranca.id);
    }

    return { status: 200, corpo: resposta };
  } catch (e) {
    return {
      status: 502,
      corpo: {
        erro: "Não foi possível gerar o pagamento agora (" + (e.message || "erro no Asaas") + "). Tente de novo em instantes ou chame no WhatsApp que geramos para você.",
        forma
      }
    };
  }
}
