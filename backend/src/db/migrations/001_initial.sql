-- Available AI model definitions
CREATE TABLE IF NOT EXISTS ai_models (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    slug            TEXT NOT NULL UNIQUE,
    display_name    TEXT NOT NULL,
    provider        TEXT NOT NULL,
    supports_tools  BOOLEAN NOT NULL DEFAULT true,
    max_tokens      INTEGER NOT NULL DEFAULT 4096,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Tasks (the user's research question or problem)
CREATE TABLE IF NOT EXISTS tasks (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    title           TEXT NOT NULL,
    description     TEXT NOT NULL,
    mode            TEXT NOT NULL DEFAULT 'research'
                        CHECK (mode IN ('brainstorm', 'debate', 'research')),
    max_rounds      INTEGER NOT NULL DEFAULT 3
                        CHECK (max_rounds BETWEEN 1 AND 10),
    status          TEXT NOT NULL DEFAULT 'pending'
                        CHECK (status IN ('pending', 'discussing', 'synthesizing', 'completed', 'failed')),
    synthesis       TEXT,
    current_round   INTEGER NOT NULL DEFAULT 0,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Each task has exactly one room
CREATE TABLE IF NOT EXISTS rooms (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    task_id         UUID NOT NULL UNIQUE REFERENCES tasks(id) ON DELETE CASCADE,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- AI participants assigned to a room
CREATE TABLE IF NOT EXISTS participants (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    room_id         UUID NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,
    model_id        UUID NOT NULL REFERENCES ai_models(id),
    persona_name    TEXT NOT NULL,
    persona_role    TEXT NOT NULL DEFAULT 'researcher'
                        CHECK (persona_role IN ('researcher', 'critic', 'synthesizer', 'creative', 'analyst')),
    avatar_color    TEXT NOT NULL DEFAULT '#6366f1',
    system_prompt   TEXT,
    sort_order      INTEGER NOT NULL DEFAULT 0,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE(room_id, persona_name)
);

-- Messages in a room
CREATE TABLE IF NOT EXISTS messages (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    room_id         UUID NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,
    participant_id  UUID REFERENCES participants(id),
    round_number    INTEGER NOT NULL,
    role            TEXT NOT NULL
                        CHECK (role IN ('system', 'assistant', 'tool_call', 'tool_result', 'synthesis')),
    content         TEXT NOT NULL,
    metadata        JSONB DEFAULT '{}',
    is_streaming    BOOLEAN NOT NULL DEFAULT false,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Tool execution log
CREATE TABLE IF NOT EXISTS tool_executions (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    message_id      UUID NOT NULL REFERENCES messages(id) ON DELETE CASCADE,
    tool_name       TEXT NOT NULL,
    input           JSONB NOT NULL,
    output          JSONB,
    status          TEXT NOT NULL DEFAULT 'pending'
                        CHECK (status IN ('pending', 'running', 'completed', 'failed')),
    duration_ms     INTEGER,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Indexes
CREATE INDEX IF NOT EXISTS idx_messages_room_round ON messages(room_id, round_number, created_at);
CREATE INDEX IF NOT EXISTS idx_participants_room ON participants(room_id, sort_order);
CREATE INDEX IF NOT EXISTS idx_tasks_status ON tasks(status);
CREATE INDEX IF NOT EXISTS idx_tool_executions_message ON tool_executions(message_id);

-- Seed popular models
INSERT INTO ai_models (slug, display_name, provider, supports_tools, max_tokens) VALUES
    ('google/gemini-3.1-flash-lite-preview', 'Gemini 3.1 Flash Lite', 'google', true, 8192),
    ('anthropic/claude-haiku-4.5', 'Claude Haiku 4.5', 'anthropic', true, 8192),
    ('openai/gpt-5-nano', 'GPT-5 Nano', 'openai', true, 4096),
    ('x-ai/grok-4.1-fast', 'Grok 4.1 Fast', 'x-ai', true, 8192),
    ('anthropic/claude-sonnet-4', 'Claude Sonnet 4', 'anthropic', true, 8192),
    ('openai/gpt-4o-mini', 'GPT-4o Mini', 'openai', true, 4096),
    ('openai/gpt-4o', 'GPT-4o', 'openai', true, 4096),
    ('google/gemini-2.5-flash-preview', 'Gemini 2.5 Flash', 'google', true, 8192),
    ('deepseek/deepseek-chat-v3-0324', 'DeepSeek V3', 'deepseek', true, 8192),
    ('meta-llama/llama-3.1-70b-instruct', 'Llama 3.1 70B', 'meta', false, 4096),
    ('qwen/qwen-2.5-72b-instruct', 'Qwen 2.5 72B', 'qwen', true, 4096)
ON CONFLICT (slug) DO NOTHING;
