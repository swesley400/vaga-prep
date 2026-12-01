# Vaga Prep

App desktop **local e gratuito** para preparar candidaturas com IA. Você usa a **sua própria chave** da Anthropic (Claude) ou da OpenAI (ChatGPT), sem servidor, sem conta e sem assinatura.

Para cada vaga, o Vaga Prep:

- mostra a **aderência** do seu perfil à vaga: nota, pontos fortes com evidência, lacunas por prioridade e palavras-chave que faltam;
- **refaz o seu currículo para aquela vaga** sem inventar nada, aponta problemas de leitura por ATS e mostra o que mudou e por quê;
- **corrige erros** (ortografia, gramática, datas, verbos, repetições, bullets fracos) com "aplicar" por item e mede a % de palavras-chave da vaga no currículo;
- escreve a **carta de apresentação** em quatro tons;
- monta a **preparação para a entrevista**: perguntas prováveis com roteiro de resposta baseado na sua experiência, o que estudar e um projeto rápido para cobrir a lacuna principal.

Os PDFs são gerados com o **[Forma PDF](https://formapdf.wvstech.com)**, com texto real e selecionável (legível por ATS), em 12 modelos prontos (incluindo os premium Aurora, Elegance e Coral) ou modelos que você cria conversando com a IA.

## Privacidade

- Tudo roda no seu computador. Perfil, foto, vagas, modelos e chaves ficam em `%APPDATA%\vaga-prep` (Windows) ou na pasta de dados do Electron do seu sistema.
- A chave da API é criptografada pelo sistema operacional e só sai do seu computador nas chamadas para `api.anthropic.com` ou `api.openai.com`.
- Cada análise, revisão ou geração é cobrada na **sua** conta do provedor. O app não repete chamadas pagas sozinho.
- A IA é instruída a nunca inventar experiência, empresa, número ou tecnologia. Mesmo assim, revise tudo antes de enviar.

## Baixar e usar

Baixe o instalador ou a versão portátil para Windows na página de [Releases](https://github.com/swesley400/vaga-prep/releases). Eles já trazem tudo o que o app precisa. Não têm assinatura digital, então o SmartScreen pode avisar na primeira execução.

## Rodar a partir do código

Pré-requisitos: [Node.js 20+](https://nodejs.org) e uma chave de API da [Anthropic](https://console.anthropic.com) ou da [OpenAI](https://platform.openai.com).

```bash
git clone https://github.com/swesley400/vaga-prep.git
cd vaga-prep
npm install
npm start
```

O SDK do Forma PDF **não** está neste repositório: ele é proprietário. Para rodar a partir do código, coloque o build licenciado do SDK em `sdk/forma-pdf` (ou aponte a variável `FORMA_PDF_DIST` para ele) e rode `npm run sync-sdk`. Licença e acesso: [formapdf.wvstech.com](https://formapdf.wvstech.com). Sem o SDK, o app abre mas não gera PDFs, e os testes de layout não rodam.

### Primeiro uso

1. **Configurações:** escolha Claude ou ChatGPT, cole a sua chave e, se quiser, troque o modelo.
2. **Meu perfil:** importe o seu currículo em PDF, revise o que a IA extraiu e salve. Em "Tudo o que já fiz", escreva livremente projetos, resultados, cursos e tecnologias: a IA usa esse texto como fonte de fatos e escolhe o que importa para cada vaga.
3. **Nova vaga:** cole a descrição da vaga e clique em Analisar.
4. Use as abas **Aderência**, **Currículo para esta vaga**, **Carta de apresentação** e **Entrevista**. No currículo, o assistente lateral aceita pedidos como "encurte o resumo" ou "destaque AWS", e o botão "Baixar PDF" salva o arquivo.

### Gerar o instalador (Windows)

```bash
npm run dist
```

Precisa do SDK em `sdk/forma-pdf`. O instalador e a versão portátil saem em `release/`.

## Adaptar

O projeto foi feito para ser modificado:

| O que mudar | Onde |
| --- | --- |
| Prompts da análise, do currículo e da entrevista | `src/main/ai.js` |
| Revisão de erros e assistente | `src/main/ai-review.js` |
| Carta de apresentação | `src/main/ai-letter.js` |
| Formato das respostas da IA (JSON Schema) | `src/main/schemas.js` |
| Modelos de currículo | `scripts/make-layouts.mjs`, `scripts/base-templates.mjs`, `scripts/premium-templates.mjs` e depois `npm run layouts` |
| Arte dos modelos premium (SVG) | `scripts/premium-art.mjs` e depois `npm run assets` |
| Modelos de carta | `scripts/make-letters.mjs` |
| Telas | `src/renderer/app.js` e `src/renderer/style.css` |

Os layouts são JSON do Forma PDF (medidas em mm, A4 210 x 297). Cada modelo tem o `layout` e metadados do app: blocos que somem quando o campo está vazio, o que fazer sem foto e quais campos encolhem nos modelos de página fixa.

## Comandos

| Comando | O que faz |
| --- | --- |
| `npm start` | Abre o app |
| `npm test` | Testes com dados fictícios, sem chamar IA |
| `npm run smoke` | Abre o app com dados fictícios numa pasta temporária e percorre as telas |
| `npm run layouts` | Regenera os modelos de currículo e de carta |
| `npm run assets` | Rasteriza a arte SVG dos modelos premium |
| `npm run samples` | Gera PDFs de exemplo de todos os modelos em `out/` |
| `npm run dist` | Gera o instalador e a versão portátil para Windows |

## Estrutura

```
src/main/        processo principal: janela, IPC, chaves, arquivos locais, IA e leitura de PDF
src/renderer/    interface, composição do currículo, editor de modelos, miniaturas
  layouts/       modelos de currículo (JSON do Forma PDF + metadados)
  letters/       modelos de carta
scripts/         geradores de modelos e arte, cópia do SDK, smoke test
sdk/forma-pdf/   lugar do SDK do Forma PDF (não versionado)
test/            testes (node:test)
```

## Sobre o Forma PDF

O Forma PDF é uma biblioteca de geração de PDF por layouts JSON, com editor visual, paginação automática e geração por IA. O SDK não faz parte deste repositório nem da licença MIT do app; ele vai embutido apenas nos instaladores publicados em Releases. Mais informações, documentação e licença para uso em outros produtos: [formapdf.wvstech.com](https://formapdf.wvstech.com).

## Limitações conhecidas

- PDF de currículo escaneado (imagem, sem texto) não pode ser importado.
- O Forma PDF usa só a fonte Roboto; a foto redonda e as formas arredondadas dos modelos premium são imagens geradas pelo app atrás do texto.
- Alguns leitores de PDF perdem a letra em ligaduras "fi"/"fl" da fonte. O pdf.js lê certo.
- Nos modelos de duas colunas, o texto sai na ordem cabeçalho, coluna principal e coluna lateral, mas alguns ATS reordenam pela posição. Os modelos de uma coluna são os mais seguros.

## Licença

O código do Vaga Prep está sob a licença MIT, veja [LICENSE](LICENSE). O Forma PDF é software proprietário e não está coberto por ela.
