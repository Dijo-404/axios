#!/usr/bin/env node
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js'
import { ctxFromEnv } from './axios.js'
import { createServer } from './server.js'

// stdout carries the MCP protocol: log to stderr only.
await createServer(ctxFromEnv()).connect(new StdioServerTransport())
console.error('Axios MCP server ready on stdio (devnet, unsigned transactions only)')
