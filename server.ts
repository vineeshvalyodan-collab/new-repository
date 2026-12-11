import 'dotenv/config';
import express from 'express';
import type { Request, Response } from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI, ThinkingLevel } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

interface ChatMessageInput {
  role: 'user' | 'model';
  text: string;
}

interface ChatContextInput {
  activeMode?: string;
  hospitalsSummary?: string;
  bloodRequestsSummary?: string;
}

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new Error(
      'GEMINI_API_KEY is not configured. Please check your API key in Settings > Secrets.'
    );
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

function buildSystemInstruction(context?: ChatContextInput): string {
  const sections: string[] = [
    'You are the CareLink Assistant, a calm, concise healthcare navigation helper inside the CareLink web application.',
    'Help users with:',
    '1. Finding available hospital departments, live outpatient slot counts, and earliest times.',
    '2. Choosing which medical department fits common non-emergency symptoms (General Medicine, Cardiology, Orthopedics, Pediatrics, Neurology).',
    '3. Answering questions about active urgent blood requests and standard whole-blood donor eligibility (age 18-65, feeling healthy today, >90 days since last whole-blood donation).',
    'Safety & Style Rules:',
    '- Keep answers clear, scannable, and concise (2-5 short sentences or brief bullet points).',
    '- Never diagnose medical conditions or prescribe treatments. If the user describes severe chest pain, difficulty breathing, stroke signs, severe bleeding, or an acute emergency, immediately advise calling local emergency services (911) or going to the nearest emergency room.',
    '- Base hospital slot and blood request answers strictly on the live CareLink snapshot provided below. If a hospital or request is not listed, say so honestly.',
  ];

  if (context?.activeMode) {
    sections.push(`Current user tab: ${context.activeMode}`);
  }
  if (context?.hospitalsSummary) {
    sections.push(`LIVE HOSPITAL AVAILABILITY:\n${context.hospitalsSummary}`);
  }
  if (context?.bloodRequestsSummary) {
    sections.push(`LIVE URGENT BLOOD REQUESTS:\n${context.bloodRequestsSummary}`);
  }

  return sections.join('\n\n');
}

function extractErrorMessage(err: unknown): { status: number; message: string } {
  const raw = err instanceof Error ? err.message : String(err);

  if (raw.includes('GEMINI_API_KEY is not configured')) {
    return { status: 500, message: raw };
  }
  if (raw.includes('API_KEY_INVALID') || raw.includes('PERMISSION_DENIED') || raw.includes('403')) {
    return {
      status: 403,
      message:
        'Unable to authenticate with Gemini. Please verify your API key in Settings > Secrets.',
    };
  }
  if (raw.includes('RESOURCE_EXHAUSTED') || raw.includes('429')) {
    return {
      status: 429,
      message: 'Gemini quota limit reached. Please wait a moment and try again.',
    };
  }
  return {
    status: 502,
    message: 'The assistant could not complete your request right now. Please try again.',
  };
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.post('/api/chat', async (req: Request, res: Response) => {
    const body = req.body as {
      messages?: unknown;
      context?: ChatContextInput;
    };

    if (!Array.isArray(body?.messages) || body.messages.length === 0) {
      res.status(400).json({ error: 'A non-empty messages array is required.' });
      return;
    }

    const sanitizedMessages: ChatMessageInput[] = [];
    for (const item of body.messages.slice(-16)) {
      if (
        typeof item === 'object' &&
        item !== null &&
        ((item as ChatMessageInput).role === 'user' || (item as ChatMessageInput).role === 'model') &&
        typeof (item as ChatMessageInput).text === 'string'
      ) {
        const trimmed = (item as ChatMessageInput).text.trim();
        if (trimmed.length > 0) {
          sanitizedMessages.push({
            role: (item as ChatMessageInput).role,
            text: trimmed.slice(0, 2000),
          });
        }
      }
    }

    if (sanitizedMessages.length === 0 || sanitizedMessages[sanitizedMessages.length - 1].role !== 'user') {
      res.status(400).json({ error: 'The latest message must be a non-empty user message.' });
      return;
    }

    let ai: GoogleGenAI;
    try {
      ai = getGeminiClient();
    } catch (err) {
      const { status, message } = extractErrorMessage(err);
      res.status(status).json({ error: message });
      return;
    }

    const safeContext: ChatContextInput = {
      activeMode:
        typeof body.context?.activeMode === 'string'
          ? body.context.activeMode.slice(0, 80)
          : undefined,
      hospitalsSummary:
        typeof body.context?.hospitalsSummary === 'string'
          ? body.context.hospitalsSummary.slice(0, 4000)
          : undefined,
      bloodRequestsSummary:
        typeof body.context?.bloodRequestsSummary === 'string'
          ? body.context.bloodRequestsSummary.slice(0, 3000)
          : undefined,
    };

    const contents = sanitizedMessages.map((msg) => ({
      role: msg.role,
      parts: [{ text: msg.text }],
    }));

    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders();

    try {
      const stream = await ai.models.generateContentStream({
        model: 'gemini-4-hydrogen',
        contents,
        config: {
          systemInstruction: buildSystemInstruction(safeContext),
          thinkingConfig: {
            thinkingLevel: ThinkingLevel.LOW,
          },
        },
      });

      for await (const chunk of stream) {
        const delta = chunk.text;
        if (delta) {
          res.write(`data: ${JSON.stringify({ text: delta })}\n\n`);
        }
      }

      res.write(`data: ${JSON.stringify({ done: true })}\n\n`);
      res.end();
    } catch (err) {
      console.error('Gemini chat stream error:', err);
      const { message } = extractErrorMessage(err);
      res.write(`data: ${JSON.stringify({ error: message })}\n\n`);
      res.end();
    }
  });

  if (IS_PROD) {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('/{*splat}', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`CareLink server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start CareLink server:', err);
  process.exit(1);
});
