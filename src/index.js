import { DurableObject } from "cloudflare:workers";

const CONFIG_PADRAO = {
  equipe: "WSFM",
  ano: 2027,
  pessoas: ["Edinei", "Kevin"],
  // Resultado do ano anterior (bloco "Status 2026")
  anterior: { concluido: 14, cancelada: 4, andamento: 2, adiado: 2 },
};

const TIPOS = ["funcao", "pessoal"];
const PRIORIDADES = ["alta", "media", "baixa"];
const STATUS = ["", "andamento", "concluido", "espera"];

function texto(v, max) {
  return String(v ?? "").trim().slice(0, max);
}

function normalizarProjeto(p) {
  const nome = texto(p.nome, 120);
  if (!nome) throw new Erro400("Informe o nome do projeto.");
  const tipo = TIPOS.includes(p.tipo) ? p.tipo : "funcao";
  const prioridade = PRIORIDADES.includes(p.prioridade) ? p.prioridade : "media";
  let trimestre = parseInt(p.trimestre, 10);
  if (!(trimestre >= 1 && trimestre <= 4)) trimestre = 1;
  return {
    nome,
    objetivo: texto(p.objetivo, 2000),
    beneficio: texto(p.beneficio, 2000),
    responsavel: texto(p.responsavel, 60),
    tipo,
    prioridade,
    trimestre,
    status: STATUS.includes(p.status) ? p.status : "",
  };
}

class Erro400 extends Error {}

// Banco de dados: um Durable Object com SQLite (não precisa criar nada no painel da Cloudflare)
export class ProjetosDB extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
    this.sql.exec(`CREATE TABLE IF NOT EXISTS projetos (
      id TEXT PRIMARY KEY,
      nome TEXT NOT NULL,
      objetivo TEXT,
      beneficio TEXT,
      responsavel TEXT,
      tipo TEXT,
      prioridade TEXT,
      trimestre INTEGER,
      criado INTEGER,
      atualizado INTEGER
    )`);
    const colunas = this.sql.exec("PRAGMA table_info(projetos)").toArray().map((c) => c.name);
    if (!colunas.includes("status")) this.sql.exec("ALTER TABLE projetos ADD COLUMN status TEXT DEFAULT ''");
    this.sql.exec(`CREATE TABLE IF NOT EXISTS config (chave TEXT PRIMARY KEY, valor TEXT)`);
  }

  dados() {
    return { config: this.config(), projetos: this.listar() };
  }

  listar() {
    return this.sql.exec("SELECT * FROM projetos ORDER BY trimestre, criado").toArray();
  }

  config() {
    const r = this.sql.exec("SELECT valor FROM config WHERE chave = 'geral'").toArray();
    if (!r.length) return { ...CONFIG_PADRAO };
    try {
      return { ...CONFIG_PADRAO, ...JSON.parse(r[0].valor) };
    } catch {
      return { ...CONFIG_PADRAO };
    }
  }

  salvarConfig(c) {
    const pessoas = Array.isArray(c.pessoas)
      ? [...new Set(c.pessoas.map((p) => texto(p, 60)).filter(Boolean))].slice(0, 50)
      : CONFIG_PADRAO.pessoas;
    let ano = parseInt(c.ano, 10);
    if (!(ano >= 2000 && ano <= 2100)) ano = CONFIG_PADRAO.ano;
    const base = c.anterior && typeof c.anterior === "object" ? c.anterior : this.config().anterior;
    const anterior = {};
    for (const k of Object.keys(CONFIG_PADRAO.anterior)) {
      const n = parseInt(base[k], 10);
      anterior[k] = n >= 0 && n <= 99999 ? n : 0;
    }
    const nova = { equipe: texto(c.equipe, 40) || CONFIG_PADRAO.equipe, ano, pessoas, anterior };
    this.sql.exec(
      "INSERT INTO config (chave, valor) VALUES ('geral', ?) ON CONFLICT(chave) DO UPDATE SET valor = excluded.valor",
      JSON.stringify(nova)
    );
    return nova;
  }

  criar(dados) {
    const p = normalizarProjeto(dados);
    const id = crypto.randomUUID();
    const agora = Date.now();
    this.sql.exec(
      `INSERT INTO projetos (id, nome, objetivo, beneficio, responsavel, tipo, prioridade, trimestre, status, criado, atualizado)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      id, p.nome, p.objetivo, p.beneficio, p.responsavel, p.tipo, p.prioridade, p.trimestre, p.status, agora, agora
    );
    return { id, ...p, criado: agora, atualizado: agora };
  }

  // Altera só os campos enviados (ex.: { status } ou { trimestre, tipo } ao arrastar)
  atualizar(id, dados) {
    const atual = this.sql.exec("SELECT * FROM projetos WHERE id = ?", id).toArray()[0];
    if (!atual) return false;
    const p = normalizarProjeto({ ...atual, ...dados });
    this.sql.exec(
      `UPDATE projetos SET nome = ?, objetivo = ?, beneficio = ?, responsavel = ?, tipo = ?, prioridade = ?, trimestre = ?, status = ?, atualizado = ?
       WHERE id = ?`,
      p.nome, p.objetivo, p.beneficio, p.responsavel, p.tipo, p.prioridade, p.trimestre, p.status, Date.now(), id
    );
    return true;
  }

  excluir(id) {
    const c = this.sql.exec("DELETE FROM projetos WHERE id = ?", id);
    return c.rowsWritten > 0;
  }

  importar(lista) {
    if (!Array.isArray(lista)) throw new Erro400("Arquivo inválido.");
    const normalizados = lista.map((p) => normalizarProjeto(p));
    this.ctx.storage.transactionSync(() => {
      this.sql.exec("DELETE FROM projetos");
      const agora = Date.now();
      for (const p of normalizados) {
        this.sql.exec(
          `INSERT INTO projetos (id, nome, objetivo, beneficio, responsavel, tipo, prioridade, trimestre, status, criado, atualizado)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          crypto.randomUUID(), p.nome, p.objetivo, p.beneficio, p.responsavel, p.tipo, p.prioridade, p.trimestre, p.status, agora, agora
        );
      }
    });
    return normalizados.length;
  }
}

function json(dados, status = 200) {
  return new Response(JSON.stringify(dados), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
  });
}

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (!url.pathname.startsWith("/api/")) return env.ASSETS.fetch(req);

    const db = env.DB.get(env.DB.idFromName("principal"));
    const caminho = url.pathname.replace(/\/+$/, "");
    const metodo = req.method;

    try {
      if (caminho === "/api/dados" && metodo === "GET") {
        const d = await db.dados();
        return json(d);
      }

      if (caminho === "/api/projetos" && metodo === "POST") {
        return json(await db.criar(await req.json()), 201);
      }

      const m = caminho.match(/^\/api\/projetos\/([\w-]+)$/);
      if (m && (metodo === "PUT" || metodo === "PATCH")) {
        const ok = await db.atualizar(m[1], await req.json());
        return ok ? json({ ok: true }) : json({ erro: "Projeto não encontrado." }, 404);
      }
      if (m && metodo === "DELETE") {
        const ok = await db.excluir(m[1]);
        return ok ? json({ ok: true }) : json({ erro: "Projeto não encontrado." }, 404);
      }

      if (caminho === "/api/config" && metodo === "PUT") {
        return json(await db.salvarConfig(await req.json()));
      }

      if (caminho === "/api/importar" && metodo === "POST") {
        const corpo = await req.json();
        const n = await db.importar(Array.isArray(corpo) ? corpo : corpo.projetos);
        return json({ ok: true, importados: n });
      }

      return json({ erro: "Rota não encontrada." }, 404);
    } catch (e) {
      const msg = e && e.message ? e.message : "Erro inesperado.";
      const status = e instanceof Erro400 || /inválid|Informe/.test(msg) ? 400 : 500;
      return json({ erro: msg }, status);
    }
  },
};
