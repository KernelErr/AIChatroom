// Mode strategies — currently handled by prompts.ts
// This module provides the synthesis model selection per mode

export interface ModeConfig {
  synthesisModel: string;
  synthesisTemperature: number;
  participantTemperature: number;
}

const MODE_CONFIGS: Record<string, ModeConfig> = {
  research: {
    synthesisModel: 'anthropic/claude-sonnet-4',
    synthesisTemperature: 0.3,
    participantTemperature: 0.7,
  },
  debate: {
    synthesisModel: 'anthropic/claude-sonnet-4',
    synthesisTemperature: 0.4,
    participantTemperature: 0.8,
  },
  brainstorm: {
    synthesisModel: 'anthropic/claude-sonnet-4',
    synthesisTemperature: 0.5,
    participantTemperature: 0.9,
  },
};

export function getModeConfig(mode: string): ModeConfig {
  return MODE_CONFIGS[mode] || MODE_CONFIGS.research;
}
