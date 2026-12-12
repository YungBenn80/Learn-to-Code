const express = require('express');
const fs = require('fs');
const http = require('http');
const path = require('path');

/**
 * Embedded local loopback Express server for the Electron desktop app.
 * Binds strictly to 127.0.0.1 on an ephemeral port so the app never exposes
 * a network listener to the LAN while still supporting SPA routing, Pyodide
 * WebAssembly workers, Firebase Auth, and the /api/tutor route.
 */
async function startDesktopServer({ distDir }) {
  const app = express();
  app.use(express.json({ limit: '512kb' }));

  let genaiModulePromise = null;
  function loadGenAi() {
    if (!genaiModulePromise) {
      genaiModulePromise = import('@google/genai');
    }
    return genaiModulePromise;
  }

  app.post('/api/tutor', async (req, res) => {
    try {
      const apiKey = process.env.GEMINI_API_KEY;
      if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
        return res.status(503).json({
          error:
            'The Gemini API key is not configured for this desktop session. Launch with GEMINI_API_KEY set in your environment to enable the AI tutor.',
        });
      }

      const { GoogleGenAI, ThinkingLevel } = await loadGenAi();
      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: {
          headers: {
            'User-Agent': 'learn-to-code-desktop',
          },
        },
      });

      const { messages, context } = req.body || {};
      if (!Array.isArray(messages) || messages.length === 0) {
        return res.status(400).json({ error: 'Please provide a question for the tutor.' });
      }

      const sanitizedMessages = messages
        .slice(-12)
        .filter(
          (m) =>
            m &&
            (m.role === 'user' || m.role === 'model') &&
            typeof m.text === 'string' &&
            m.text.trim()
        )
        .map((m) => ({
          role: m.role,
          parts: [{ text: m.text.slice(0, 4000) }],
        }));

      if (sanitizedMessages.length === 0) {
        return res.status(400).json({ error: 'Message text cannot be empty.' });
      }

      const contextLines = [];
      if (context && context.courseName) contextLines.push(`Course: ${String(context.courseName).slice(0, 200)}`);
      if (context && context.lessonTitle) contextLines.push(`Lesson: ${String(context.lessonTitle).slice(0, 200)}`);
      if (context && context.stepType) contextLines.push(`Step type: ${String(context.stepType).slice(0, 100)}`);
      if (context && context.stepPrompt) {
        contextLines.push(`Current step prompt:\n${String(context.stepPrompt).slice(0, 1200)}`);
      }
      if (context && context.sandboxLang) {
        contextLines.push(`Active Sandbox language: ${String(context.sandboxLang).slice(0, 50)}`);
      }
      if (context && context.userCode) {
        contextLines.push(`Learner's current code:\n\`\`\`\n${String(context.userCode).slice(0, 2500)}\n\`\`\``);
      }
      if (context && context.lastOutput) {
        contextLines.push(`Latest output:\n${String(context.lastOutput).slice(0, 800)}`);
      }
      if (context && context.lastError) {
        contextLines.push(`Latest error:\n${String(context.lastError).slice(0, 800)}`);
      }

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

      const text = response && response.text ? response.text.trim() : '';
      if (!text) {
        return res.status(502).json({ error: 'The tutor returned an empty response. Please try asking again.' });
      }

      return res.json({ text });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unexpected server error calling Gemini.';
      return res.status(500).json({ error: message });
    }
  });

  const resolvedDist = path.resolve(distDir);
  if (fs.existsSync(resolvedDist)) {
    app.use(express.static(resolvedDist));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(resolvedDist, 'index.html'));
    });
  } else {
    app.get('*', (_req, res) => {
      res.status(500).send('Built web bundle (dist/) not found. Run npm run build first.');
    });
  }

  const PREFERRED_PORTS = [45123, 45124, 45125, 45126, 45127, 45128, 45129, 45130, 45131, 45132, 0];

  async function listenOnStablePort() {
    let lastErr = null;
    for (const candidatePort of PREFERRED_PORTS) {
      const candidateServer = http.createServer(app);
      try {
        await new Promise((resolve, reject) => {
          candidateServer.once('error', reject);
          candidateServer.listen(candidatePort, '127.0.0.1', () => {
            candidateServer.removeListener('error', reject);
            resolve();
          });
        });
        return candidateServer;
      } catch (err) {
        lastErr = err;
        try {
          candidateServer.close();
        } catch {
          // ignore close errors on failed bind
        }
        if (err && err.code !== 'EADDRINUSE' && err.code !== 'EACCES') {
          throw err;
        }
      }
    }
    throw lastErr || new Error('Could not bind local desktop server port.');
  }

  const server = await listenOnStablePort();
  const address = server.address();
  const port = typeof address === 'object' && address ? address.port : 45123;

  return {
    port,
    url: `http://127.0.0.1:${port}`,
    close: () =>
      new Promise((resolve) => {
        server.close(() => resolve());
      }),
  };
}

module.exports = { startDesktopServer };
