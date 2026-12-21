// Persistência dos cupons num Vercel Blob privado (store "zenilton-cupons",
// conectado a este projeto — a variável BLOB_READ_WRITE_TOKEN é injetada
// pela Vercel automaticamente).
//
// Como funciona: cada gravação cria um arquivo NOVO e imutável em
// "cupons/v-<instante>-<aleatório>.json" (sobrescrever um mesmo arquivo no
// Blob pode devolver conteúdo antigo por cache; arquivo novo, não). A
// leitura lista as versões e usa a mais recente. O site (função do boleto)
// e a página de administração leem/escrevem exatamente esta mesma lista.
// Guardamos as 5 versões mais recentes e apagamos as antigas.
// Se ainda não houver versão nenhuma, a lista é semeada com os dois
// cupons originais criados pelo dono.
import { put, get, list, del } from "@vercel/blob";

const PREFIXO = "cupons/";
const MANTER_VERSOES = 5;

export const CUPONS_INICIAIS = [
  { codigo: "DESCONTO50", tipo: "fixo", valor: 50, ativo: true, publico: true, validade: null },
  { codigo: "VIP100", tipo: "fixo", valor: 100, ativo: true, publico: false, validade: null }
];

function nomeNovaVersao() {
  const instante = new Date().toISOString().replace(/[:.]/g, "-");
  const aleatorio = Math.random().toString(36).slice(2, 8);
  return PREFIXO + "v-" + instante + "-" + aleatorio + ".json";
}

async function listarVersoes() {
  const { blobs } = await list({ prefix: PREFIXO, limit: 100 });
  return (blobs || [])
    .filter((b) => b.pathname.endsWith(".json"))
    .sort((a, b) => new Date(b.uploadedAt).getTime() - new Date(a.uploadedAt).getTime());
}

export async function lerCupons() {
  const versoes = await listarVersoes();
  if (versoes.length) {
    const resultado = await get(versoes[0].pathname, { access: "private" });
    if (resultado && resultado.stream) {
      const texto = await new Response(resultado.stream).text();
      const dados = JSON.parse(texto);
      if (Array.isArray(dados)) return dados;
    }
  }
  // Primeira vez: semeia com os cupons originais.
  await gravarCupons(CUPONS_INICIAIS);
  return CUPONS_INICIAIS.map((c) => ({ ...c }));
}

export async function gravarCupons(lista) {
  await put(nomeNovaVersao(), JSON.stringify(lista, null, 2), {
    access: "private",
    contentType: "application/json",
    addRandomSuffix: false
  });
  // Poda das versões antigas (opcional — se falhar, nada quebra).
  try {
    const versoes = await listarVersoes();
    const antigas = versoes.slice(MANTER_VERSOES).map((b) => b.url);
    if (antigas.length) await del(antigas);
  } catch (e) { /* a poda é só limpeza */ }
  return lista;
}

export async function buscarCupom(codigo) {
  const lista = await lerCupons();
  const alvo = String(codigo || "").trim().toUpperCase();
  return lista.find((c) => c.codigo === alvo) || null;
}
