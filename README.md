# Projetos para 2027

Site para cadastrar, gerenciar e apresentar os projetos do ano, separados por **trimestre**, **tipo** (da função / pessoal), **responsável** e **prioridade**.

- **Gerenciar**: adicionar, editar e excluir projetos; configurar nome da equipe, ano e lista de responsáveis.
- **Apresentação**: quadro em raias (da função / pessoais) por trimestre (T1–T4), com a cor da borda indicando a prioridade (vermelho = alta, amarelo = média, azul = baixa).
- **Acompanhamento anual**: coluna para projetos feitos durante o ano que podem continuar (trimestre = 0 no banco).
- **Arrastar**: arraste um projeto para outro trimestre ou para Acompanhamento anual (no celular, pela alça ⠿ do card).
- **Status**: clique no projeto para marcar *Em andamento*, *Concluído* ou *Em espera*. O topo mostra o progresso do ano.
- **Status 2026**: resultado do ano anterior. Clique no bloco (ou num número) para ver a lista de metas 2026 com responsável, status e prazo. A lista fica em `METAS_ANTERIOR` no `src/index.js`.
- **Modo claro / escuro**: botão no topo; a escolha fica salva no navegador (na primeira visita segue o tema do computador).
- **Imprimir**: botão na Apresentação. Sai em A4 deitado, sempre em cores claras, sem botões; mostra o filtro e a data.
- Sem senha: qualquer pessoa com o link pode ver, adicionar e alterar.
- **Mostrar**: filtra por equipe (todos) ou por pessoa.
- Backup: exportar e importar em JSON (rodapé).
- A página se atualiza sozinha a cada 20 s, então várias pessoas podem usar ao mesmo tempo.

Roda 100% na Cloudflare (plano gratuito): um Worker serve a página e guarda os dados num Durable Object com SQLite. **Não é preciso criar banco D1/KV nem colar IDs.**

## Publicar na Cloudflare

1. No painel da Cloudflare: **Workers & Pages → Create → Import a repository**.
2. Escolha o repositório **Projetos** do GitHub.
3. Deixe o comando de deploy como `npx wrangler deploy` e clique em **Deploy**.

Cada `git push` na branch `main` publica de novo automaticamente.

## Rodar no computador (opcional)

```bash
npm install
npx wrangler dev
```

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
| PATCH | `/api/projetos/:id` | altera só os campos enviados (status, trimestre…) |
| DELETE | `/api/projetos/:id` | exclui projeto |
| PUT | `/api/config` | salva equipe, ano e responsáveis |
| POST | `/api/importar` | substitui todos os projetos pelo backup |
