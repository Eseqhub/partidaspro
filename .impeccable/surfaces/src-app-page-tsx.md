---
version: 1
slug: "src-app-page-tsx"
primary_target: "src/app/page.tsx"
related_targets: ["src/presentation/components/ui/Logo.tsx"]
---

# Landing (/) — surface brief

Mode: Persuade. Visitor: organizador da pelada, chegando por link no celular ou desktop. Ação: criar o clube (/signup); secundária: entrar (/login).
Prova: só demonstração do próprio produto (placar, times sorteados, fila, tabela da temporada) com dados de exemplo rotulados. Sem depoimentos, números de usuários ou preços.
Escopo junto: logo (Logo.tsx, public/icon.svg), remoção do selo BETA no header e sidebar.

## Direction contract

THESIS: A landing é a edição de segunda-feira da pelada: o caderno de esportes que o próprio app escreve (resultado, times, fila, tabela, artilharia). Recusa o padrão hero + celular + grade de cards com ícones.

OWN-WORLD: papel-jornal noturno: fundo grafite #07090c com retícula de pontos quase invisível, fios horizontais (fio duplo grosso+fino sob cabeçalhos), colunas alinhadas a uma grade de tabela. Manchetes em Big Shoulders 800–900 caixa alta condensada; texto em Geist; números em Geist Mono tabular. Verde #ccff00 só para o que é "agora": placar ao vivo, time da vez, botão principal. Sem cartões arredondados repetidos, sem emoji, sem glow.

STORY: O organizador reconhece a bagunça da pelada, vê o app fazendo o trabalho (sorteio justo, fila com regra, placar, tabela) e cria o clube em 2 minutos.

FIRST VIEWPORT: cabeçalho-tipo-expediente (data da edição, logo, entrar). Coluna esquerda 7/12: manchete enorme "A pelada de quinta, organizada." + linha fina + CTA "Criar meu clube" lime e "Já tenho conta". Coluna direita 5/12: a "foto de capa" é um box de resultado: placar 3 x 2 com cronômetro correndo, os dois times sorteados com força (51 x 50), e "próximo: Time 3" da fila. Celular: manchete, CTA, box abaixo.

FORM: direção sorteada "Caderno de Esportes", 4ª da lista própria; seed:a1426d2e11a6c8f8. Raises: grade da tabela como régua (de Ponte de VU); hierarquia fixa chapéu-manchete-linha fina... (sem chapéu acima de título: substituído por fio + manchete + linha fina); verde só no que está vivo (de Autômato de Papel).

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance

## Adaptations (cited)
- Headline "A pelada de quinta, organizada." → "Sua pelada, do sorteio ao placar.": nomeia o mecanismo (sorteio → placar) e não amarra a um dia da semana.
- Força "51 x 50" → "nível médio 6,6": o organizador cadastra nível 1–10; a média nessa escala é o número que ele reconhece. Força interna (×10) não aparece no app.
- "próximo: Time 3" → "Próximo: De fora" + nomes: nomes de time de pelada (Colete / Sem colete / De fora) no lugar de numeração.
- "grátis" e "sem cartão" mantidos: são as afirmações da landing anterior do próprio usuário, não inventadas aqui.
