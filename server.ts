import 'dotenv/config';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, ThinkingLevel } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = 3000;

app.use(express.json({ limit: '512kb' }));

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

interface TutorMessage {
  role: 'user' | 'model';
  text: string;
}

interface TutorContext {
  lessonTitle?: string;
  courseName?: string;
  stepType?: string;
  stepPrompt?: string;
  userCode?: string;
  lastOutput?: string;
  lastError?: string;
  sandboxLang?: string;
}

app.post('/api/tutor', async (req, res) => {
  try {
    const ai = getGeminiClient();
    if (!ai) {
      return res.status(503).json({
        error:
          'The Gemini API key is not configured on the server yet. Add GEMINI_API_KEY in Settings > Secrets to enable the AI tutor.',
      });
    }

    const { messages, context } = req.body as {
      messages?: TutorMessage[];
      context?: TutorContext;
    };

    if (!Array.isArray(messages) || messages.length === 0) {
      return res.status(400).json({ error: 'Please provide a question for the tutor.' });
    }

    const sanitizedMessages = messages
      .slice(-12)
      .filter((m) => m && (m.role === 'user' || m.role === 'model') && typeof m.text === 'string' && m.text.trim())
      .map((m) => ({
        role: m.role,
        parts: [{ text: m.text.slice(0, 4000) }],
      }));

    if (sanitizedMessages.length === 0) {
      return res.status(400).json({ error: 'Message text cannot be empty.' });
    }

    const contextLines: string[] = [];
    if (context?.courseName) contextLines.push(`Course: ${context.courseName}`);
    if (context?.lessonTitle) contextLines.push(`Lesson: ${context.lessonTitle}`);
    if (context?.stepType) contextLines.push(`Step type: ${context.stepType}`);
    if (context?.stepPrompt) contextLines.push(`Current step prompt:\n${String(context.stepPrompt).slice(0, 1200)}`);
    if (context?.sandboxLang) contextLines.push(`Active Sandbox language: ${context.sandboxLang}`);
    if (context?.userCode) contextLines.push(`Learner's current code:\n\`\`\`\n${String(context.userCode).slice(0, 2500)}\n\`\`\``);
    if (context?.lastOutput) contextLines.push(`Latest output:\n${String(context.lastOutput).slice(0, 800)}`);
    if (context?.lastError) contextLines.push(`Latest error:\n${String(context.lastError).slice(0, 800)}`);

    const systemInstruction = [
      'You are the built-in AI coding tutor for "Learn to Code", a friendly interactive app for beginners with basic Python learning web development, mobile basics, and how to supervise AI-written code.',
      'Style rules:',
      '- Be warm, clear, concise, and honest. Keep explanations under 160 words unless the learner asks for more detail.',
      '- Explain jargon in plain English with short examples.',
      '- When the learner is stuck on a practice, fill, or quiz step, give a helpful nudge or explain the concept first rather than immediately dumping the full final answer, unless they explicitly ask for the full solution.',
      '- Help them build the habit of reading errors carefully, testing small pieces, and verifying AI suggestions.',
      '- Use short fenced code blocks only when helpful.',
      contextLines.length > 0 ? `\nCurrent learner context:\n${contextLines.join('\n')}` : '',
    ].join('\n');

    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: sanitizedMessages,
      config: {
        systemInstruction,
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      },
    });

    const text = response.text?.trim();
    if (!text) {
      return res.status(502).json({ error: 'The tutor returned an empty response. Please try asking again.' });
    }

    return res.json({ text });
  } catch (err: unknown) {
    console.error('Tutor API error:', err);
    const message = err instanceof Error ? err.message : 'Unexpected server error calling Gemini.';
    return res.status(500).json({ error: message });
  }
});

async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Learn to Code server running on http://localhost:${PORT}`);
  });
}

startServer();
