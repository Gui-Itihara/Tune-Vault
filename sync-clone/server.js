import express from "express";
import fetch from "node-fetch";

const app = express();
const PORT = process.env.PORT || 3000;

// ✅ Única instância funcional confirmada
const ACTIVE_INSTANCE = "https://inv.nadeko.net";

// 🎥 Endpoint proxy seguro para embed
app.get("/invidious/embed/:id", async (req, res) => {
  const id = req.params.id;
  const proxiedUrl = `${ACTIVE_INSTANCE}/embed/${id}?autoplay=1`;

  console.log(`➡️  Proxying: ${proxiedUrl}`);

  try {
    const response = await fetch(proxiedUrl, {
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/118.0 Safari/537.36",
      },
    });

    if (!response.ok) {
      console.warn(`❌ Erro ${response.status} ao acessar ${proxiedUrl}`);
      return res.status(502).send("Erro ao carregar vídeo via Invidious.");
    }

    const body = await response.text();
    res.set("Content-Type", response.headers.get("content-type") || "text/html");
    res.send(body);
  } catch (err) {
    console.error("Erro ao conectar ao Invidious:", err.message);
    res.status(500).send("Erro interno ao acessar o Invidious.");
  }
});

// 🚫 Ignora chamadas automáticas de /.well-known/ (Git, meta-refresh etc.)
app.get("/.well-known/*", (req, res) => {
  res.status(204).end();
});

// 🌐 Servir seus arquivos estáticos (index.html, app.js, style.css, etc.)
app.use(express.static("public"));

// 🚀 Inicia o servidor
app.listen(PORT, () => {
  console.log(`✅ Servidor rodando em http://localhost:${PORT}`);
  console.log(`🟢 Usando instância Invidious: ${ACTIVE_INSTANCE}`);
});
