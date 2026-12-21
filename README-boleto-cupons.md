# Boleto automático (Asaas) e administração de cupons

Implementado em 21/12/2026 por decisão do dono: o botão "Pagar no boleto" do
site **não manda mais o aluno para o WhatsApp**. Ele abre um formulário no
próprio site e gera o boleto na hora pela API do Asaas.

## Como funciona

- **Página** (`zenilton-negocios-cursos-para-motoristas.html`): tocar em
  "Pagar no boleto" abre uma janela (modal) com o resumo do curso, campo de
  cupom e os dados do aluno (nome completo, CPF, e-mail, WhatsApp). Ao
  enviar, a página chama `POST /api/boleto` e mostra na tela a linha
  digitável, o botão para abrir o boleto e o link da página da cobrança
  (onde também dá para pagar com Pix). O WhatsApp aparece só como ajuda
  opcional.
- **`api/boleto.js`**: recalcula o preço pelo catálogo oficial que fica no
  servidor (`api/_lib/regras.js`) — o navegador nunca define o valor —,
  valida o cupom no servidor e cria a cobrança `BOLETO` no Asaas
  (cadastra/localiza o cliente pelo CPF antes). Vencimento: 5 dias.
- **`api/cupons.js`** (`GET`): devolve só os cupons ativos marcados como
  públicos, para a página reconhecer cupons novos sem edição manual.
- **Cupons persistidos**: arquivo `cupons.json` num **Vercel Blob privado**
  (store `zenilton-cupons`, região São Paulo, conectado a este projeto; a
  Vercel injeta `BLOB_READ_WRITE_TOKEN` sozinha). Site e painel leem a
  mesma lista. Se a lista não existir, é semeada com `DESCONTO50` (R$ 50,
  público) e `VIP100` (R$ 100, só atendimento) — ver `cupons-iniciais.json`.

## Painel de cupons (para o dono)

- Endereço: **`/admin`** (arquivo `admin.html`).
- Acesso: código guardado na variável de ambiente `CUPONS_ADMIN_CODIGO`
  da Vercel (o código foi entregue ao dono; para trocar, edite a variável
  no painel da Vercel e faça um novo deploy).
- No painel dá para criar/editar cupons (código, desconto fixo em R$ ou
  percentual, validade opcional, ativo/inativo, público ou só atendimento)
  e excluir. Salvou, já está valendo — sem deploy, sem editar código.
- API do painel: `api/admin/cupons.js` (exige o cabeçalho `x-admin-codigo`).

## O que falta para gerar boletos de verdade

1. Cadastrar a chave da API do Asaas como variável de ambiente
   **`ASAAS_API_KEY`** no projeto da Vercel (Production) e fazer um novo
   deploy. Sem ela, `/api/boleto` responde `503` com aviso amigável e a
   página oferece o WhatsApp como alternativa temporária.
2. Opcional para testes: `ASAAS_ENV=sandbox` usa a base de testes do Asaas
   (`https://sandbox.asaas.com/api/v3`); sem essa variável, é produção
   (`https://api.asaas.com/v3`).

A chave do Asaas só é lida no servidor, dessa variável — nunca no código
e nunca no navegador.

## Observações

- Os links de cartão da InfinitePay têm valor fixo e **não** fazem parte
  deste fluxo (o cupom continua valendo neles só como preço exibido, como
  já era).
- Preços oficiais ficam em `api/_lib/regras.js` (formação R$ 350,
  atualização R$ 250, NR20+NR35 R$ 200, avulsos R$ 120, pacote no
  boleto/Pix R$ 1.100). Só mudar com ordem do dono — e aí é preciso mudar
  também os preços exibidos na página.
- A página servida é o HTML exportado que está neste repo. Se um dia a
  página for reexportada da ferramenta de origem, o bloco do boleto
  (script marcado com "Boleto automático via Asaas") precisa ser
  reaplicado, senão o botão volta a apontar para o WhatsApp.
