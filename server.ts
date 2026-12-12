import express from 'express';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';
import OpenAI from 'openai';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.use(express.json());

// Tool implementations in Node.js

// 1. DuckDuckGo Search
async function searchDuckDuckGo(query: string): Promise<string> {
  try {
    const url = `https://api.duckduckgo.com/?q=${encodeURIComponent(query)}&format=json&no_html=1&skip_disambig=1`;
    const response = await fetch(url);
    const data = await response.json() as any;
    
    let results: string[] = [];
    if (data.AbstractText) {
      results.push(data.AbstractText);
    }
    if (data.RelatedTopics && Array.isArray(data.RelatedTopics)) {
      for (const topic of data.RelatedTopics.slice(0, 5)) {
        if (topic.Text) results.push(topic.Text);
      }
    }
    if (results.length === 0) {
      // Fallback search via HTML snippet or duckduckgo search simulation
      return `No direct summary found on DuckDuckGo for "${query}". Try searching Wikipedia or Arxiv.`;
    }
    return results.join('\n\n');
  } catch (err: any) {
    return `DuckDuckGo search error: ${err.message}`;
  }
}

// 2. Wikipedia Query
async function queryWikipedia(query: string): Promise<string> {
  try {
    const searchUrl = `https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(query)}&format=json&utf8=1`;
    const searchRes = await fetch(searchUrl);
    const searchData = await searchRes.json() as any;
    
    const hits = searchData?.query?.search;
    if (!hits || hits.length === 0) {
      return `No Wikipedia articles found for "${query}".`;
    }
    
    const pageTitle = hits[0].title;
    const summaryUrl = `https://en.wikipedia.org/w/api.php?action=query&prop=extracts&exintro&explaintext&titles=${encodeURIComponent(pageTitle)}&format=json&utf8=1`;
    const sumRes = await fetch(summaryUrl);
    const sumData = await sumRes.json() as any;
    
    const pages = sumData?.query?.pages;
    if (!pages) return `Found page "${pageTitle}", but could not retrieve summary.`;
    
    const pageId = Object.keys(pages)[0];
    const extract = pages[pageId]?.extract;
    return extract ? `Wikipedia (${pageTitle}):\n${extract}` : `Wikipedia page found: ${pageTitle} (No extract available).`;
  } catch (err: any) {
    return `Wikipedia query error: ${err.message}`;
  }
}

// 3. Arxiv Query
async function queryArxiv(query: string): Promise<string> {
  try {
    const url = `http://export.arxiv.org/api/query?search_query=all:${encodeURIComponent(query)}&max_results=3`;
    const res = await fetch(url);
    const xmlText = await res.text();
    
    // Simple XML extraction for entries
    const entries: string[] = [];
    const entryMatches = xmlText.match(/<entry>([\s\S]*?)<\/entry>/g);
    if (!entryMatches || entryMatches.length === 0) {
      return `No arXiv preprints found for query "${query}".`;
    }
    
    for (const entry of entryMatches.slice(0, 3)) {
      const titleMatch = entry.match(/<title>([\s\S]*?)<\/title>/);
      const summaryMatch = entry.match(/<summary>([\s\S]*?)<\/summary>/);
      const idMatch = entry.match(/<id>([\s\S]*?)<\/id>/);
      
      const title = titleMatch ? titleMatch[1].trim().replace(/\s+/g, ' ') : 'Untitled';
      const summary = summaryMatch ? summaryMatch[1].trim().replace(/\s+/g, ' ') : 'No summary';
      const id = idMatch ? idMatch[1].trim() : '';
      
      entries.push(`Title: ${title}\nURL: ${id}\nSummary: ${summary.substring(0, 300)}...`);
    }
    
    return entries.join('\n\n---|\n\n');
  } catch (err: any) {
    return `arXiv query error: ${err.message}`;
  }
}

// 4. PubMed Query
async function queryPubmed(query: string): Promise<string> {
  try {
    const searchUrl = `https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esearch.fcgi?db=pubmed&term=${encodeURIComponent(query)}&retmode=json&retmax=3`;
    const searchRes = await fetch(searchUrl);
    const searchData = await searchRes.json() as any;
    
    const idList = searchData?.esearchresult?.idlist;
    if (!idList || idList.length === 0) {
      return `No PubMed articles found for "${query}".`;
    }
    
    const summaryUrl = `https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esummary.fcgi?db=pubmed&id=${idList.join(',')}&retmode=json`;
    const sumRes = await fetch(summaryUrl);
    const sumData = await sumRes.json() as any;
    
    const results: string[] = [];
    for (const id of idList) {
      const doc = sumData?.result?.[id];
      if (doc) {
        results.push(`Title: ${doc.title}\nSource: ${doc.source}\nDate: ${doc.pubdate}\nPMID: ${id}`);
      }
    }
    
    return results.length > 0 ? results.join('\n\n') : `Found PubMed IDs: ${idList.join(', ')}`;
  } catch (err: any) {
    return `PubMed query error: ${err.message}`;
  }
}

// Tool definitions for OpenAI function calling
const openaiTools: OpenAI.Chat.Completions.ChatCompletionTool[] = [
  {
    type: 'function',
    function: {
      name: 'DuckDuckGoSearchRun',
      description: 'Search the web using DuckDuckGo for general knowledge, current events, and facts.',
      parameters: {
        type: 'object',
        properties: {
          query: { type: 'string', description: 'The search query string.' }
        },
        required: ['query']
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'WikipediaQueryRun',
      description: 'Query Wikipedia encyclopedia for detailed background information on people, places, history, and concepts.',
      parameters: {
        type: 'object',
        properties: {
          query: { type: 'string', description: 'The Wikipedia search topic.' }
        },
        required: ['query']
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'ArxivQueryRun',
      description: 'Search arXiv for academic preprints in physics, mathematics, computer science, quantitative biology, and statistics.',
      parameters: {
        type: 'object',
        properties: {
          query: { type: 'string', description: 'The academic research topic or keywords.' }
        },
        required: ['query']
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'PubmedQueryRun',
      description: 'Search PubMed for biomedical and life sciences literature abstracts and citations.',
      parameters: {
        type: 'object',
        properties: {
          query: { type: 'string', description: 'The biomedical search query or condition.' }
        },
        required: ['query']
      }
    }
  }
];

async function executeTool(name: string, args: any): Promise<string> {
  const query = args.query || '';
  switch (name) {
    case 'DuckDuckGoSearchRun':
      return await searchDuckDuckGo(query);
    case 'WikipediaQueryRun':
      return await queryWikipedia(query);
    case 'ArxivQueryRun':
      return await queryArxiv(query);
    case 'PubmedQueryRun':
      return await queryPubmed(query);
    default:
      return `Unknown tool: ${name}`;
  }
}

// API endpoint for chat / query with tool loop
app.post('/api/chat', async (req, res) => {
  try {
    const { user_message, chat_history = [], api_key } = req.body;
    
    const apiKey = api_key || process.env.OPENAI_API_KEY;
    if (!apiKey) {
      return res.status(400).json({
        error: 'Missing OpenAI API key. Please provide your OpenAI API key in the request body (api_key) or set OPENAI_API_KEY in the environment.'
      });
    }

    if (!user_message) {
      return res.status(400).json({ error: 'user_message is required' });
    }

    const openai = new OpenAI({
      apiKey,
      baseURL: 'https://openrouter.ai/api/v1',
      defaultHeaders: {
        'HTTP-Referer': process.env.APP_URL || 'https://ais-dev.run.app',
        'X-Title': 'LangChain Tool Loop Agent API'
      }
    });

    // Build messages array
    const messages: OpenAI.Chat.Completions.ChatCompletionMessageParam[] = [
      {
        role: 'system',
        content: 'Use tools only when needed. Once the results sufficiently answer the question, respond. Do not repeatedly search for the same information. If a tool fails, use information already retrieved when sufficient. Make at most 3 tool calls per user question. If evidence remains incomplete, explain the limitation. Don\'t answer any question on your own use external tools if information is asked.'
      }
    ];

    // Append prior chat history if any
    for (const msg of chat_history) {
      if (msg.role && msg.content) {
        messages.push({
          role: msg.role as any,
          content: msg.content
        });
      }
    }

    // Add current user message
    messages.push({
      role: 'user',
      content: user_message
    });

    let internalHistory: any[] = [];
    let toolCallCount = 0;
    const maxToolCalls = 3;
    let finalResponseContent = '';

    while (true) {
      const completion = await openai.chat.completions.create({
        model: 'openrouter/free',
        messages: [...messages, ...internalHistory],
        tools: openaiTools,
        tool_choice: 'auto'
      });

      const responseMessage = completion.choices[0].message;
      internalHistory.push(responseMessage);

      if (!responseMessage.tool_calls || responseMessage.tool_calls.length === 0 || toolCallCount >= maxToolCalls) {
        finalResponseContent = responseMessage.content || 'No response generated.';
        break;
      }

      for (const toolCall of responseMessage.tool_calls) {
        toolCallCount++;
        const tc = toolCall as any;
        const functionName = tc.function.name;
        let functionArgs = {};
        try {
          functionArgs = JSON.parse(tc.function.arguments || '{}');
        } catch {
          functionArgs = { query: tc.function.arguments };
        }

        let toolResult = '';
        try {
          toolResult = await executeTool(functionName, functionArgs);
        } catch (err: any) {
          toolResult = `Tool execution error: ${err.message}`;
        }

        internalHistory.push({
          role: 'tool',
          tool_call_id: toolCall.id,
          content: toolResult
        });
      }

      if (toolCallCount >= maxToolCalls) {
        // One final completion without allowing more tool calls
        const finalCompletion = await openai.chat.completions.create({
          model: 'openrouter/free',
          messages: [...messages, ...internalHistory]
        });
        finalResponseContent = finalCompletion.choices[0].message.content || 'Response limit reached after tool calls.';
        break;
      }
    }

    return res.json({
      success: true,
      response: finalResponseContent,
      internal_history: internalHistory,
      tool_calls_made: toolCallCount
    });

  } catch (error: any) {
    console.error('API Chat Error:', error);
    return res.status(500).json({
      success: false,
      error: error.message || 'Internal server error during agent execution'
    });
  }
});

// Setup Vite middleware for frontend development
async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: process.env.DISABLE_HMR !== 'true' }
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(path.resolve(__dirname, 'dist')));
    app.get('*', (_, res) => {
      res.sendFile(path.resolve(__dirname, 'dist', 'index.html'));
    });
  }

  const PORT = Number(process.env.PORT || 3000);
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
