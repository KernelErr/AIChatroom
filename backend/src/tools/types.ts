export interface ToolResult {
  success: boolean;
  data: any;
  error?: string;
}

export interface SearchResult {
  title: string;
  url: string;
  snippet: string;
  content?: string;
}

export interface CodeResult {
  stdout: string;
  stderr: string;
  exitCode: number;
}
