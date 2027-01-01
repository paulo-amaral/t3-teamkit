<div align="center">

# t3-teamkit

**Um time completo de desenvolvimento com IA no [T3 Code](https://github.com/pingdotgg/t3code), com um comando.**

Agentes de produto, design, engenharia, QA e segurança que trabalham juntos nas assinaturas que você já paga: Claude, ChatGPT e Gemini.

[English](README.md)

<img src="assets/team-in-t3-code.png" alt="Cinco grupos na barra lateral do T3 Code, com Engenharia e Qualidade expandidos e QA testando a compra sem cadastro" width="900">

<em>Simulação com os 14 agentes do modelo <code>full</code>. O líder repassa o pedido original para a equipe de QA revisar.</em>

</div>

## Comece aqui

Você precisa do T3 Code aberto, Node 20.12 ou mais novo e pelo menos um entre Claude, ChatGPT e Gemini conectado.

```sh
npx github:paulo-amaral/t3-teamkit
```

Responda às perguntas e fale com o **👑 Lead · start here**. Para ver o plano sem mudar nada, use `--dry-run`.

## Por que usar

- **Ninguém corrige a própria prova.** Com duas ou mais assinaturas, quem revisa nunca é do fornecedor que escreveu o código. O líder recebe a instrução de repassar o pedido original palavra por palavra. Quem revisa confere primeiro o pedido e o solicita se estiver faltando.
- **Permissões antes da criação.** Se os novos agentes tiverem acesso total ao computador, o assistente oferece o modo Auto. Com `--yes`, ele apenas avisa e mantém a configuração atual.
- **Uma assinatura acabou, o trabalho continua.** `switch --to codex` move só os agentes parados, com a conversa. Depois eles voltam.
- **Traz os seus agentes do OpenBot.** Nomes, grupos, instruções, modelos, pastas, skills e rotinas. O OpenBot só é lido. Para definir as funções, importe com `--files-only`, marque os revisores com `"kind": "review"` e o líder com `"lead": true` no `team.json` e execute `t3-teamkit apply ./my-agents/team.json --root ./novo-time` com o caminho da exportação e uma pasta de destino vazia. O comando preserva os arquivos de agentes existentes.
- **O time é um arquivo.** Dá para revisar, versionar e compartilhar o `team.json`.
- **Pode rodar de novo.** Cria só o que falta e não apaga as instruções que você editou.

## Comandos

| Comando | O que faz |
|---|---|
| `t3-teamkit` | Abre o assistente |
| `create` | Cria um time a partir de um modelo |
| `openbot` | Migra os agentes do OpenBot |
| `apply team.json` | Cria ou atualiza um time de um arquivo |
| `switch <pasta> --to codex` | Usa só as assinaturas que ainda têm limite |
| `export <pasta>` | Gera um arquivo para compartilhar |
| `doctor --fix` | Verifica e corrige a configuração do T3 Code |

Modelos prontos: `full` (14 agentes), `lean` (4), `discovery` (5), `maintenance` (5) e `proposals` (5).

Os guias estão em inglês: [boas práticas](docs/best-practices.md), [worktrees](docs/worktrees.md), [do OpenBot para o T3 Code](docs/openbot-to-t3-code.md) e [arquivo do time](docs/team-file.md).

Se ajudou, uma ⭐ faz o projeto chegar a mais gente.

Projeto independente, sem ligação com T3 Code, OpenBot, Anthropic, OpenAI ou Google. Licença [MIT](LICENSE).
