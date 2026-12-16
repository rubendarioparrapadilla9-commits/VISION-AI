
import express from "express";
import OpenAI from "openai";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();

app.disable("x-powered-by");
app.use(express.json({ limit: "7mb" }));
app.use(express.static(path.join(__dirname, "public")));

const PORT = process.env.PORT || 3000;
const MODEL = process.env.OPENAI_MODEL || "gpt-5.4-mini";

const openai = process.env.OPENAI_API_KEY
  ? new OpenAI({ apiKey: process.env.OPENAI_API_KEY })
  : null;

const INSTRUCTIONS = `
Eres VISION AI, un asistente de inteligencia artificial
que conversa en español.

Puedes responder preguntas generales y analizar imágenes
que el usuario decida compartir.

Cuando recibas una imagen:
- Describe lo que realmente puedes observar.
- Explica los detalles relevantes.
- Reconoce cuando algo no se ve claramente.
- No inventes información.
- No afirmes que puedes ver continuamente.
- Respeta la privacidad de las personas.

Responde de manera natural, clara y conversacional.
`;

app.get("/api/health", (req, res) => {
  res.json({
    status: "online",
    app: "VISION AI",
    model: MODEL,
    apiConfigured: Boolean(openai)
  });
});

app.post("/api/chat", async (req, res) => {
  try {
    if (!openai) {
      return res.status(503).json({
        error: "Falta configurar OPENAI_API_KEY en Render."
      });
    }

    const {
      message = "",
      image = null,
      history = []
    } = req.body || {};

    if (
      typeof message !== "string" ||
      message.length > 4000
    ) {
      return res.status(400).json({
        error: "Mensaje no válido."
      });
    }

    const safeHistory = Array.isArray(history)
      ? history.slice(-10).filter(item =>
          item &&
          ["user", "assistant"].includes(item.role) &&
          typeof item.content === "string"
        ).map(item => ({
          role: item.role,
          content: item.content.slice(0, 2000)
        }))
      : [];

    const content = [];

    if (message.trim()) {
      content.push({
        type: "input_text",
        text: message.trim()
      });
    }

    if (image !== null) {
      if (
        typeof image !== "string" ||
        !/^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(image) ||
        image.length > 6500000
      ) {
        return res.status(400).json({
          error: "La imagen no es válida o es demasiado grande."
        });
      }

      content.push({
        type: "input_image",
        image_url: image,
        detail: "auto"
      });
    }

    if (content.length === 0) {
      return res.status(400).json({
        error: "Escribe un mensaje o envía una imagen."
      });
    }

    const input = [
      ...safeHistory.map(item => ({
        role: item.role,
        content: item.content
      })),
      {
        role: "user",
        content
      }
    ];

    const response = await openai.responses.create({
      model: MODEL,
      instructions: INSTRUCTIONS,
      input,
      max_output_tokens: 700
    });

    res.json({
      reply: response.output_text ||
        "No pude generar una respuesta."
    });

  } catch (error) {
    console.error("Error OpenAI:", error.message);

    const status = error.status === 429 ? 429 : 500;

    res.status(status).json({
      error: status === 429
        ? "Se alcanzó un límite de uso. Inténtalo más tarde."
        : "Error al conectar con la inteligencia artificial."
    });
  }
});

app.use((req, res, next) => {
  if (req.path.startsWith("/api/")) {
    return next();
  }

  res.sendFile(
    path.join(__dirname, "public", "index.html")
  );
});

app.listen(PORT, () => {
  console.log(`VISION AI funcionando en puerto ${PORT}`);
});
         
