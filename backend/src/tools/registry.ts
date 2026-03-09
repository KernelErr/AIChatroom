import { webSearch } from './web-search.js';
import { runCode } from './code-runner.js';
import { logger } from '../utils/logger.js';
import type { ToolResult } from './types.js';

export const toolDefinitions = [
  {
    type: 'function' as const,
    function: {
      name: 'web_search',
      description:
        'Search the web for current information on a topic. Returns text content from the top results. Use this when you need up-to-date facts, data, or references.',
      parameters: {
        type: 'object',
        properties: {
          query: {
            type: 'string',
            description: 'The search query',
          },
          max_results: {
            type: 'integer',
            description: 'Maximum number of results to return (1-5)',
            default: 3,
          },
        },
        required: ['query'],
      },
    },
  },
  {
    type: 'function' as const,
    function: {
      name: 'run_code',
      description:
        'Execute a JavaScript or Python code snippet in a sandboxed environment. Use for calculations, data processing, or logic verification. Output is captured from stdout.',
      parameters: {
        type: 'object',
        properties: {
          code: {
            type: 'string',
            description: 'The code to execute',
          },
          language: {
            type: 'string',
            enum: ['javascript', 'python'],
            default: 'javascript',
            description: 'Programming language',
          },
        },
        required: ['code'],
      },
    },
  },
];

export async function executeTool(
  toolName: string,
  args: Record<string, any>
): Promise<ToolResult> {
  logger.info({ toolName, args }, 'Executing tool');
  const start = Date.now();

  let result: ToolResult;

  switch (toolName) {
    case 'web_search':
      result = await webSearch(args.query, args.max_results || 3);
      break;
    case 'run_code':
      result = await runCode(args.code, args.language || 'javascript');
      break;
    default:
      result = { success: false, data: null, error: `Unknown tool: ${toolName}` };
  }

  const duration = Date.now() - start;
  logger.info({ toolName, duration, success: result.success }, 'Tool execution completed');

  return result;
}
