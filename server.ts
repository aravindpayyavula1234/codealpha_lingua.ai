import express from "express";
import path from "path";
import { createServer as createViteServer } from "vite";
import { GoogleGenAI, Type } from "@google/genai";
import dotenv from "dotenv";

dotenv.config();

const app = express();
const PORT = 3000;

app.use(express.json());

// Initialize Gemini Client
const apiKey = process.env.GEMINI_API_KEY;
let ai: GoogleGenAI | null = null;

if (apiKey) {
  ai = new GoogleGenAI({
    apiKey: apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

// Language name helper
const LANGUAGE_NAMES: Record<string, string> = {
  en: "English",
  es: "Spanish",
  fr: "French",
  de: "German",
  it: "Italian",
  pt: "Portuguese",
  hi: "Hindi",
  ja: "Japanese",
  zh: "Chinese",
  ko: "Korean",
  ar: "Arabic",
  ru: "Russian",
};

// API Endpoint for Translation, Synonyms, and Antonyms
app.post("/api/translate", async (req, res) => {
  try {
    const { text, sourceLang, targetLang } = req.body;

    if (!text || typeof text !== "string" || !text.trim()) {
      res.status(400).json({ error: "Text is required" });
      return;
    }

    const srcLangName = LANGUAGE_NAMES[sourceLang] || sourceLang || "English";
    const tgtLangName = LANGUAGE_NAMES[targetLang] || targetLang || "Spanish";

    // If Gemini client is available, use Gemini 3.6 Flash for high quality translation + synonyms + antonyms
    if (ai) {
      try {
        const prompt = `Translate the following text from ${srcLangName} to ${tgtLangName}: "${text.trim()}".
Also, provide up to 5 synonyms and up to 5 antonyms for the primary word or key concept in ${srcLangName}, alongside their translations in ${tgtLangName}.
If the input is a full sentence with no obvious single-word synonyms/antonyms, provide synonyms and antonyms for the main verb or noun, or return relevant related words and opposites.
Also specify the part of speech (e.g. Noun, Verb, Adjective, Phrase) if applicable, and 1 or 2 example sentences.`;

        const response = await ai.models.generateContent({
          model: "gemini-3.6-flash",
          contents: prompt,
          config: {
            responseMimeType: "application/json",
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                translatedText: {
                  type: Type.STRING,
                  description: `Accurate translation into ${tgtLangName}`,
                },
                partOfSpeech: {
                  type: Type.STRING,
                  description: "Part of speech (e.g. Adjective, Noun, Verb, Phrase) if applicable",
                },
                synonyms: {
                  type: Type.ARRAY,
                  description: `Synonyms in ${srcLangName} and their translations in ${tgtLangName}`,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      word: { type: Type.STRING, description: `Synonym in ${srcLangName}` },
                      translation: { type: Type.STRING, description: `Translation of synonym in ${tgtLangName}` },
                    },
                    required: ["word", "translation"],
                  },
                },
                antonyms: {
                  type: Type.ARRAY,
                  description: `Antonyms/opposites in ${srcLangName} and their translations in ${tgtLangName}`,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      word: { type: Type.STRING, description: `Antonym in ${srcLangName}` },
                      translation: { type: Type.STRING, description: `Translation of antonym in ${tgtLangName}` },
                    },
                    required: ["word", "translation"],
                  },
                },
                exampleSentences: {
                  type: Type.ARRAY,
                  description: "Example sentences featuring the word or concept",
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      source: { type: Type.STRING, description: `Example sentence in ${srcLangName}` },
                      target: { type: Type.STRING, description: `Translated example in ${tgtLangName}` },
                    },
                    required: ["source", "target"],
                  },
                },
              },
              required: ["translatedText", "synonyms", "antonyms"],
            },
          },
        });

        if (response.text) {
          const parsed = JSON.parse(response.text);
          res.json({
            translatedText: parsed.translatedText || "",
            partOfSpeech: parsed.partOfSpeech || "",
            synonyms: Array.isArray(parsed.synonyms) ? parsed.synonyms : [],
            antonyms: Array.isArray(parsed.antonyms) ? parsed.antonyms : [],
            exampleSentences: Array.isArray(parsed.exampleSentences) ? parsed.exampleSentences : [],
          });
          return;
        }
      } catch (geminiError) {
        console.error("Gemini translation error, falling back to MyMemory API:", geminiError);
      }
    }

    // Fallback if Gemini isn't available or fails
    const myMemoryUrl = `https://api.mymemory.translated.net/get?q=${encodeURIComponent(text)}&langpair=${sourceLang}|${targetLang}`;
    const myMemoryRes = await fetch(myMemoryUrl);
    const myMemoryData = await myMemoryRes.json();
    const fallbackTranslation = myMemoryData?.responseData?.translatedText || text;

    res.json({
      translatedText: fallbackTranslation,
      partOfSpeech: "",
      synonyms: [],
      antonyms: [],
      exampleSentences: [],
    });
  } catch (error: any) {
    console.error("Translation API error:", error);
    res.status(500).json({ error: error.message || "Failed to process translation request" });
  }
});

async function startServer() {
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
