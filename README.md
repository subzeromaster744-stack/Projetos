# Projetos para 2027

Site para cadastrar, gerenciar e apresentar os projetos do ano, separados por **trimestre**, **tipo** (da função / pessoal), **responsável** e **prioridade**.

- **Gerenciar**: adicionar, editar e excluir projetos; configurar nome da equipe, ano e lista de responsáveis.
- **Apresentação**: quadro por trimestre (T1–T4), com a cor da borda indicando a prioridade (vermelho = alta, amarelo = média, azul = baixa). Clique num card para ver objetivo e benefício.
- **Mostrar**: filtra por equipe (todos) ou por pessoa.
- Backup: exportar e importar em JSON (rodapé).
- A página se atualiza sozinha a cada 20 s, então várias pessoas podem usar ao mesmo tempo.

Roda 100% na Cloudflare (plano gratuito): um Worker serve a página e guarda os dados num Durable Object com SQLite. **Não é preciso criar banco D1/KV nem colar IDs.**

## Publicar na Cloudflare

1. No painel da Cloudflare: **Workers & Pages → Create → Import a repository**.
2. Escolha o repositório **Projetos** do GitHub.
3. Deixe o comando de deploy como `npx wrangler deploy` e clique em **Deploy**.
4. (Recomendado) Defina uma senha para editar: no Worker, **Settings → Variables and Secrets → Add → Secret**, nome `ADMIN_PASSWORD`, valor = a senha. Depois clique em **Deploy** de novo.
   - Com a senha: qualquer pessoa vê a Apresentação, mas só quem tem a senha edita.
   - Sem a senha: qualquer pessoa com o link pode editar.

Cada `git push` na branch `main` publica de novo automaticamente.

## Rodar no computador (opcional)

```bash
npm install
npx wrangler dev
```

Para testar a senha localmente, crie um arquivo `.dev.vars` com `ADMIN_PASSWORD=suasenha`.

## Estrutura

```
public/index.html   página (HTML + CSS + JS)
src/index.js        Worker (API) + Durable Object com SQLite
wrangler.jsonc      configuração da Cloudflare
```

### API

| Método | Rota | O que faz |
|---|---|---|
| GET | `/api/dados` | configuração + lista de projetos |
| POST | `/api/projetos` | cria projeto |
| PUT | `/api/projetos/:id` | altera projeto |
| DELETE | `/api/projetos/:id` | exclui projeto |
| PUT | `/api/config` | salva equipe, ano e responsáveis |
| POST | `/api/importar` | substitui todos os projetos pelo backup |

As rotas de alteração exigem o cabeçalho `x-senha` quando `ADMIN_PASSWORD` está configurada.
