export const PROVIDER_KINDS = ['OPENAI', 'CODEX', 'OPENAI_GENERIC', 'OPENROUTER', 'ANTHROPIC', 'OLLAMA', 'LLAMACPP', 'VLLM'] as const;
export const PROVIDER_KIND_LABEL: Readonly<Record<(typeof PROVIDER_KINDS)[number], string>> = {
  OPENAI: 'OpenAI',
  CODEX: 'OpenAI Codex',
  OPENAI_GENERIC: 'OpenAI-compatible server',
  OPENROUTER: 'OpenRouter',
  ANTHROPIC: 'Anthropic',
  OLLAMA: 'Ollama',
  LLAMACPP: 'llama.cpp',
  VLLM: 'vLLM',
};
export const AUTH_MODES = ['NONE', 'BEARER', 'API_KEY', 'HEADER'] as const;
export const ROUTE_RULE_KINDS = [
  'MODEL_ALIAS',
  'PROVIDER_PREFERENCE',
  'CAPABILITY',
  'SAFETY',
  'PASSTHROUGH',
  'LOCAL_ONLY',
] as const;
