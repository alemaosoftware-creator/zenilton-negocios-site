# Pagamentos no site (Asaas) e administração de cupons

Implementado em 21/12/2026 por decisão do dono e revisado no mesmo dia:
os botões de **Pix, boleto e cartão** de cada curso e do pacote abrem **o
mesmo formulário no próprio site** (nada de mandar o aluno para o WhatsApp
para pagar), com a forma escolhida já marcada e o **cupom valendo nas três
formas**.

## Como funciona

- **Página** (`zenilton-negocios-cursos-para-motoristas.html`): tocar em
  Pix, boleto ou cartão abre uma janela (modal) com o resumo do curso,
  seletor da forma de pagamento, campo de cupom e os dados do aluno (nome
  completo, CPF, e-mail, WhatsApp). Ao enviar, a página chama
  `POST /api/pagamento` e mostra o resultado na tela:
  - **Pix**: QR Code e código copia e cola da cobrança gerada.
  - **Boleto**: linha digitável, botão para abrir o boleto e link da página
    da cobrança (onde também dá para pagar com Pix).
  - **Cartão com cupom**: a cobrança é gerada já com o desconto e o aluno
    conclui o pagamento na página segura da cobrança (Asaas).
  - **Cartão sem cupom**: a janela mostra o **link direto da InfinitePay**
    (até 10x sem juros), que é a rota de cartão definida pelo dono. Os
    links da InfinitePay continuam nos botões para a compra direta sem
    cupom — e o preço exibido neles nunca é alterado pelo cupom, para o
    valor mostrado ser sempre o valor cobrado.
- **Cupons na página**: para a estimativa na tela, a página só conhece os
  cupons **públicos**, buscados em `GET /api/cupons`. Nenhum código de
  cupom fica escrito no código da página. Cupom de atendimento (não
  público, ex.: o de R$ 100) não aparece em nenhum arquivo do cliente, mas
  continua válido: quem o digita é conferido **no servidor** na geração do
  pagamento. Fora da lista pública, a página avisa que a conferência é
  feita na geração — sem chamar o cupom de inválido.
- **`api/pagamento.js`**: recebe `{ item, forma, cupom, nome, cpf, email,
  telefone }`, recalcula o preço pelo catálogo oficial no servidor
  (`api/_lib/regras.js`) conforme a forma — o pacote custa R$ 1.100 no
  Pix/boleto e R$ 1.200 no cartão —, valida o cupom no servidor e cria a
  cobrança no Asaas (`PIX`, `BOLETO` ou `CREDIT_CARD`). Vencimentos:
  Pix 1 dia, boleto 5 dias, cartão 5 dias. A lógica fica em
  `api/_lib/gerar-pagamento.js`.
- **`api/boleto.js`**: compatibilidade — força a forma "boleto" usando a
  mesma lógica.
- **`api/cupons.js`** (`GET`): devolve só os cupons ativos marcados como
  públicos, para a página reconhecer cupons novos sem edição manual.
- **Cupons persistidos**: arquivo `cupons.json` num **Vercel Blob privado**
  (store `zenilton-cupons`, região São Paulo, conectado a este projeto; a
  Vercel injeta `BLOB_READ_WRITE_TOKEN` sozinha). Site e painel leem a
  mesma lista. Se a lista não existir, é semeada com `DESCONTO50` (R$ 50,
  público) e o cupom de atendimento de R$ 100 (não público) — ver
  `cupons-iniciais.json`.

## Painel de cupons (para o dono)

- Endereço: **`/admin`** (arquivo `admin.html`).
- Acesso: código guardado na variável de ambiente `CUPONS_ADMIN_CODIGO`
  da Vercel (o código foi entregue ao dono; para trocar, edite a variável
  no painel da Vercel e faça um novo deploy).
- No painel dá para criar/editar cupons (código, desconto fixo em R$ ou
  percentual, validade opcional, ativo/inativo, público ou só atendimento)
  e excluir. Salvou, já está valendo nas três formas de pagamento — sem
  deploy, sem editar código.
- API do painel: `api/admin/cupons.js` (exige o cabeçalho `x-admin-codigo`).

## O que falta para gerar pagamentos de verdade

1. Cadastrar a chave da API do Asaas como variável de ambiente
   **`ASAAS_API_KEY`** no projeto da Vercel (Production) e fazer um novo
   deploy. Sem ela, `/api/pagamento` responde `503` com aviso amigável e a
   página oferece o WhatsApp como alternativa temporária (com os dados do
   aluno já preenchidos na mensagem).
2. Opcional para testes: `ASAAS_ENV=sandbox` usa a base de testes do Asaas
   (`https://sandbox.asaas.com/api/v3`); sem essa variável, é produção
   (`https://api.asaas.com/v3`).

A chave do Asaas só é lida no servidor, dessa variável — nunca no código
e nunca no navegador.

## Observações

- Preços oficiais ficam em `api/_lib/regras.js` (formação R$ 350,
  atualização R$ 250, NR20+NR35 R$ 200, avulsos R$ 120, pacote R$ 1.100 no
  Pix/boleto e R$ 1.200 no cartão). Só mudar com ordem do dono — e aí é
  preciso mudar também os preços exibidos na página.
- A página servida é o HTML exportado que está neste repo. Se um dia a
  página for reexportada da ferramenta de origem, o bloco de pagamento
  (script marcado com "Pagamento no site via Asaas") precisa ser
  reaplicado, senão os botões voltam a apontar para o WhatsApp.
- Testes locais da revisão de 21/12/2026 ficam em
  `~/workspace/boleto-asaas/testes-revisao/` (fora do repo): regras e
  geração com Asaas simulado, e a página em jsdom.
