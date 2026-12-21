// Regras puras do fluxo de pagamento: catálogo de itens/preços, validação de
// campos e cálculo de desconto. Sem dependências externas — testável isolado.
// Os preços aqui são os OFICIAIS definidos pelo dono (não alterar sem ordem dele):
// formação R$ 350 · atualização R$ 250 · NR20+NR35 R$ 200 · avulsos R$ 120 ·
// pacote 5 cursos no Pix/boleto R$ 1.100 e no cartão R$ 1.200.

export const CATALOGO = {
  "mopp-formacao":        { descricao: "Curso MOPP — Formação", preco: 350 },
  "mopp-atualizacao":     { descricao: "Curso MOPP — Atualização", preco: 250 },
  "carga-formacao":       { descricao: "Curso Carga Indivisível — Formação", preco: 350 },
  "carga-atualizacao":    { descricao: "Curso Carga Indivisível — Atualização", preco: 250 },
  "escolar-formacao":     { descricao: "Curso Transporte Escolar — Formação", preco: 350 },
  "escolar-atualizacao":  { descricao: "Curso Transporte Escolar — Atualização", preco: 250 },
  "passageiros-formacao":     { descricao: "Curso Transporte de Passageiros — Formação", preco: 350 },
  "passageiros-atualizacao": { descricao: "Curso Transporte de Passageiros — Atualização", preco: 250 },
  "emergencia-formacao":     { descricao: "Curso Transporte de Emergência — Formação", preco: 350 },
  "emergencia-atualizacao": { descricao: "Curso Transporte de Emergência — Atualização", preco: 250 },
  "nr20":      { descricao: "Curso NR 20 — Inflamáveis", preco: 120 },
  "nr35":      { descricao: "Curso NR 35 — Trabalho em Altura", preco: 120 },
  "nr20nr35":  { descricao: "Cursos NR 20 + NR 35", preco: 200 },
  "defensiva": { descricao: "Curso Direção Defensiva", preco: 120 },
  "socorros":  { descricao: "Curso Primeiros Socorros", preco: 120 },
  "pacote5":   { descricao: "Pacote com os 5 cursos de formação (MOPP, Carga Indivisível, Escolar, Passageiros e Emergência)", preco: 1100, precoCartao: 1200 }
};

// Formas de pagamento aceitas pelo site e o billingType correspondente no Asaas.
export const FORMAS = { pix: "PIX", boleto: "BOLETO", cartao: "CREDIT_CARD" };

// Preço base do item conforme a forma de pagamento (o pacote tem preço de
// cartão diferente do preço de Pix/boleto; os demais itens usam o mesmo).
export function precoDoItem(item, forma) {
  if (!item) return null;
  if (forma === "cartao" && item.precoCartao) return item.precoCartao;
  return item.preco;
}

export function somenteDigitos(v) {
  return String(v == null ? "" : v).replace(/\D/g, "");
}

export function cpfValido(cpf) {
  const d = somenteDigitos(cpf);
  if (d.length !== 11) return false;
  if (/^(\d)\1{10}$/.test(d)) return false;
  for (const n of [9, 10]) {
    let soma = 0;
    for (let i = 0; i < n; i++) soma += Number(d[i]) * (n + 1 - i);
    const dig = (soma * 10) % 11 % 10;
    if (dig !== Number(d[n])) return false;
  }
  return true;
}

export function emailValido(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(email || "").trim());
}

export function telefoneValido(tel) {
  const d = somenteDigitos(tel);
  return d.length === 10 || d.length === 11;
}

export function nomeValido(nome) {
  const partes = String(nome || "").trim().split(/\s+/).filter(Boolean);
  return partes.length >= 2 && partes.join(" ").length >= 5;
}

// Data de hoje (YYYY-MM-DD) no fuso de Brasília.
export function hojeISO() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date());
}

export function somarDiasISO(iso, dias) {
  const [a, m, d] = iso.split("-").map(Number);
  const dt = new Date(Date.UTC(a, m - 1, d + dias));
  return dt.toISOString().slice(0, 10);
}

// Um cupom: { codigo, tipo: "fixo"|"percentual", valor, ativo, publico, validade: "YYYY-MM-DD"|null }
export function cupomVigente(cupom, hoje = hojeISO()) {
  if (!cupom || cupom.ativo === false) return false;
  if (cupom.validade && cupom.validade < hoje) return false;
  return true;
}

// Retorna o valor do desconto (em R$, número com 2 casas) ou null se o cupom não serve.
export function calcularDesconto(cupom, preco, hoje = hojeISO()) {
  if (!cupomVigente(cupom, hoje)) return null;
  let desc;
  if (cupom.tipo === "percentual") desc = (preco * Number(cupom.valor)) / 100;
  else desc = Number(cupom.valor);
  if (!isFinite(desc) || desc <= 0) return null;
  desc = Math.min(desc, preco - 1); // nunca zera a cobrança
  return Math.round(desc * 100) / 100;
}

export function normalizarCodigoCupom(codigo) {
  return String(codigo || "").trim().toUpperCase();
}

export function validarNovoCupom(c) {
  const erros = [];
  const codigo = normalizarCodigoCupom(c && c.codigo);
  if (!/^[A-Z0-9_-]{3,30}$/.test(codigo)) erros.push("O código deve ter de 3 a 30 caracteres (letras, números, - ou _).");
  if (!c || (c.tipo !== "fixo" && c.tipo !== "percentual")) erros.push("Tipo inválido: use 'fixo' ou 'percentual'.");
  const valor = Number(c && c.valor);
  if (!isFinite(valor) || valor <= 0) erros.push("O valor do desconto deve ser maior que zero.");
  if (c && c.tipo === "percentual" && valor > 90) erros.push("Desconto percentual máximo: 90%.");
  if (c && c.tipo === "fixo" && valor > 5000) erros.push("Desconto fixo máximo: R$ 5.000.");
  if (c && c.validade != null && c.validade !== "" && !/^\d{4}-\d{2}-\d{2}$/.test(c.validade)) erros.push("Validade deve ser uma data (AAAA-MM-DD) ou ficar vazia.");
  return erros;
}
