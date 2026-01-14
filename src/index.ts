#!/usr/bin/env node
import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
} from '@modelcontextprotocol/sdk/types.js';
import { exec } from 'child_process';
import { promisify } from 'util';
import * as fs from 'fs';
import * as path from 'path';

const execAsync = promisify(exec);

const HELP_DOCUMENTATION = `
# MCP File Opener

Open files in their default application using macOS 'open' command.

## Available Functions:

### mikey_open(path, application?)
Open a file or directory in its default application.
- path: File or directory path to open
- application: Optional - specific application to use (e.g., "TextEdit", "Visual Studio Code")
Returns: Success/failure message

### mikey_reveal(path)
Reveal a file in Finder (select it without opening).
- path: File or directory path to reveal
Returns: Success/failure message

### help()
Show this documentation.

## Examples:
- mikey_open("/Users/bard/Code/docs/paper.txt") - Opens in default text editor
- mikey_open("/Users/bard/Code/project", "Visual Studio Code") - Opens folder in VS Code
- mikey_reveal("/Users/bard/Downloads/file.zip") - Shows file in Finder
`;

async function openFile(filePath: string, application?: string): Promise<string> {
  // Resolve path
  const resolvedPath = path.resolve(filePath);

  // Check if path exists
  if (!fs.existsSync(resolvedPath)) {
    return `Error: Path does not exist: ${resolvedPath}`;
  }

  try {
    let command = 'open';

    if (application) {
      command += ` -a "${application}"`;
    }

    command += ` "${resolvedPath}"`;

    await execAsync(command);

    const stats = fs.statSync(resolvedPath);
    const type = stats.isDirectory() ? 'directory' : 'file';

    if (application) {
      return `Opened ${type} in ${application}: ${resolvedPath}`;
    } else {
      return `Opened ${type} in default application: ${resolvedPath}`;
    }
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : 'Unknown error';
    return `Error opening file: ${errorMessage}`;
  }
}

async function revealInFinder(filePath: string): Promise<string> {
  const resolvedPath = path.resolve(filePath);

  if (!fs.existsSync(resolvedPath)) {
    return `Error: Path does not exist: ${resolvedPath}`;
  }

  try {
    await execAsync(`open -R "${resolvedPath}"`);
    return `Revealed in Finder: ${resolvedPath}`;
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : 'Unknown error';
    return `Error revealing file: ${errorMessage}`;
  }
}

const server = new Server(
  {
    name: 'mcp-file-opener',
    version: '1.0.0',
  },
  {
    capabilities: {
      tools: {},
    },
  }
);

server.setRequestHandler(ListToolsRequestSchema, async () => {
  return {
    tools: [
      {
        name: 'mikey_open',
        description: 'Open a file or directory in its default application (macOS)',
        inputSchema: {
          type: 'object',
          properties: {
            path: {
              type: 'string',
              description: 'File or directory path to open'
            },
            application: {
              type: 'string',
              description: 'Optional: specific application to open with (e.g., "TextEdit", "Visual Studio Code")'
            }
          },
          required: ['path'],
        },
      },
      {
        name: 'mikey_reveal',
        description: 'Reveal a file in Finder (select it without opening)',
        inputSchema: {
          type: 'object',
          properties: {
            path: {
              type: 'string',
              description: 'File or directory path to reveal in Finder'
            }
          },
          required: ['path'],
        },
      },
      {
        name: 'help',
        description: 'Get help on using the file opener',
        inputSchema: {
          type: 'object',
          properties: {},
        },
      },
    ],
  };
});

server.setRequestHandler(CallToolRequestSchema, async (request) => {
  const { name, arguments: args } = request.params;

  try {
    switch (name) {
      case 'mikey_open': {
        const { path: filePath, application } = args as { path: string; application?: string };
        const result = await openFile(filePath, application);
        return {
          content: [{ type: 'text', text: result }],
        };
      }

      case 'mikey_reveal': {
        const { path: filePath } = args as { path: string };
        const result = await revealInFinder(filePath);
        return {
          content: [{ type: 'text', text: result }],
        };
      }

      case 'help': {
        return {
          content: [{ type: 'text', text: HELP_DOCUMENTATION }],
        };
      }

      default:
        throw new Error(`Unknown tool: ${name}`);
    }
  } catch (error) {
    return {
      content: [{
        type: 'text',
        text: `Error: ${error instanceof Error ? error.message : 'Unknown error'}`
      }],
    };
  }
});

// Start the server
const transport = new StdioServerTransport();
server.connect(transport);
console.error('mcp-file-opener MCP server running on stdio');
