#!/usr/bin/env node
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { createServer, publicRead } from "./index.js";

await createServer(publicRead(process.env.OST_API_KEY)).connect(new StdioServerTransport());
