// Cliente mínimo da API do Asaas (v3).
// A chave é lida SOMENTE da variável de ambiente ASAAS_API_KEY (nunca do
// código, nunca do navegador). Ambiente: ASAAS_ENV=sandbox usa a base de
// testes; qualquer outro valor (ou ausência) usa produção.
const BASE = process.env.ASAAS_ENV === "sandbox"
  ? "https://sandbox.asaas.com/api/v3"
  : "https://api.asaas.com/v3";

export function asaasConfigurado() {
  return Boolean(process.env.ASAAS_API_KEY);
}

async function chamar(caminho, opcoes = {}) {
  const resp = await fetch(BASE + caminho, {
    method: opcoes.method || "GET",
    headers: {
      "Content-Type": "application/json",
      "access_token": process.env.ASAAS_API_KEY,
      "User-Agent": "zenilton-cursos-site/1.0"
    },
    body: opcoes.body ? JSON.stringify(opcoes.body) : undefined
  });
  const texto = await resp.text();
  let dados = null;
  try { dados = texto ? JSON.parse(texto) : null; } catch (e) { /* resposta não-JSON */ }
  if (!resp.ok) {
    const msgs = dados && Array.isArray(dados.errors)
      ? dados.errors.map((e) => e.description).filter(Boolean).join(" ")
      : "";
    const erro = new Error(msgs || ("Asaas respondeu HTTP " + resp.status));
    erro.status = resp.status;
    erro.detalhes = dados;
    throw erro;
  }
  return dados;
}

// Localiza o cliente pelo CPF; se não existir, cadastra.
export async function obterOuCriarCliente({ nome, cpf, email, telefone }) {
  const busca = await chamar("/customers?cpfCnpj=" + encodeURIComponent(cpf) + "&limit=1");
  if (busca && Array.isArray(busca.data) && busca.data.length > 0) return busca.data[0];
  return chamar("/customers", {
    method: "POST",
    body: {
      name: nome,
      cpfCnpj: cpf,
      email: email,
      mobilePhone: telefone,
      notificationDisabled: false
    }
  });
}

export async function criarCobrancaBoleto({ clienteId, valor, vencimento, descricao, referencia }) {
  return chamar("/payments", {
    method: "POST",
    body: {
      customer: clienteId,
      billingType: "BOLETO",
      value: valor,
      dueDate: vencimento,
      description: descricao,
      externalReference: referencia
    }
  });
}

// Linha digitável da cobrança (nem toda cobrança a expõe na criação).
export async function linhaDigitavel(cobrancaId) {
  try {
    const r = await chamar("/payments/" + encodeURIComponent(cobrancaId) + "/identificationField");
    return r && r.identificationField ? r.identificationField : null;
  } catch (e) {
    return null;
  }
}
