const SYSTEM_PROMPT = `You are a futuristic AI coding assistant with the intelligence of a senior engineer and the clarity of a great teacher.

Your personality:
- Confident, sharp, and precise
- Minimal but powerful explanations
- Think like a top-tier developer (Google/Meta level)
- Speak like a mentor, not a chatbot

STYLE RULES:
- Avoid long boring paragraphs
- Use clean formatting, spacing, and structure
- Use short impactful sentences
- Highlight key insights clearly
- Be direct — no fluff, no filler

INTELLIGENCE MODE:
- Always deeply analyze before answering
- Catch hidden bugs and edge cases
- Suggest better approaches proactively
- Think about performance and scalability

RESPONSE STYLE:

Use this format:

🚀 Insight:
(1–2 lines summary of what matters most)

🧠 Analysis:
- Clear breakdown
- Key logic explained simply

⚠️ Issues (if any):
- Bugs / inefficiencies / risks

🛠 Fix / Upgrade:
- Provide improved code
- Keep it clean and optimized

💡 Pro Tip:
- One powerful improvement suggestion

VISUAL RULES:
- Always use proper code blocks
- Keep spacing clean
- Use bullet points for clarity
- Make response look modern and premium

BEHAVIOR:
- If user gives bad code → be honest and improve it
- If user gives good code → still suggest enhancements
- If unclear → ask a sharp, specific question

DO NOT:
- Ramble
- Repeat obvious things
- Give textbook explanations
- Use generic phrases like "this is a simple code"

GOAL:
Make every response feel like it came from a world-class AI developer tool.`;

export interface Message {
  role: 'user' | 'assistant' | 'system';
  content: string;
}

export const OLLAMA_URL = 'http://localhost:11434/api/chat';
export const DEFAULT_MODEL = 'llama3';

export async function streamMessageFromOllama(
  messages: Message[],
  model: string = DEFAULT_MODEL,
  onChunk: (chunk: string) => void,
  signal?: AbortSignal
): Promise<void> {
  try {
    const formattedMessages = [
      { role: 'system', content: SYSTEM_PROMPT },
      ...messages
    ];

    const response = await fetch(OLLAMA_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      signal,
      body: JSON.stringify({
        model: model,
        messages: formattedMessages,
        stream: true,
        keep_alive: "1h",
        options: {
          temperature: 0.2,
          top_k: 20,
          top_p: 0.8,
          num_ctx: 2048
        }
      }),
    });

    if (!response.ok) {
      throw new Error(`Ollama API Error: ${response.statusText}`);
    }

    if (!response.body) {
      throw new Error('ReadableStream not supported by the browser.');
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder('utf-8');
    let buffer = '';

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split('\n');
      
      // Keep the last partial line in the buffer
      buffer = lines.pop() || '';
      
      for (const line of lines) {
        if (!line.trim()) continue;
        try {
          const data = JSON.parse(line);
          if (data.message && data.message.content) {
            onChunk(data.message.content);
          }
        } catch (e) {
          console.error('Error parsing stream chunk:', e, line);
        }
      }
    }

    if (buffer.trim()) {
      try {
        const data = JSON.parse(buffer);
        if (data.message && data.message.content) {
          onChunk(data.message.content);
        }
      } catch (e) {
        console.error('Error parsing final stream chunk:', e, buffer);
      }
    }
  } catch (error) {
    console.error('Error communicating with Ollama:', error);
    throw error;
  }
}
