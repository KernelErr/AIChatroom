import type { ParticipantWithModel } from '../models/participant.js';
import type { Task } from '../models/task.js';
import { STRUCTURED_INSTRUCTIONS } from './schemas.js';

const ROLE_DESCRIPTIONS: Record<string, string> = {
  researcher:
    'You gather facts, cite sources, and ensure accuracy. Challenge claims that lack evidence. Provide data and references to support your points.',
  critic:
    'You identify weaknesses, logical fallacies, and missing perspectives. Play devil\'s advocate constructively. Ask probing questions.',
  synthesizer:
    'You find common ground, merge ideas from other participants, and build toward consensus. Highlight areas of agreement and bridge disagreements.',
  creative:
    'You propose unconventional ideas, fresh analogies, and novel approaches. Think outside the box. Connect ideas from different domains.',
  analyst:
    'You break problems into components, quantify trade-offs, and provide structured analysis. Use frameworks and systematic reasoning.',
};

const MODE_GUIDELINES: Record<string, Record<string, string>> = {
  research: {
    default:
      'Focus on accuracy and completeness. Cite sources when possible. Build on verified information from the group.',
  },
  debate: {
    default:
      'Take a clear position and defend it with evidence. Engage directly with opposing arguments. Be persuasive but fair.',
  },
  brainstorm: {
    default:
      'Be creative and open-minded. Build on others\' ideas. Quantity over quality in early rounds, then refine.',
  },
};

export function buildSystemPrompt(
  participant: ParticipantWithModel,
  task: Task,
  round: number
): string {
  const roleDesc = ROLE_DESCRIPTIONS[participant.persona_role] || ROLE_DESCRIPTIONS.researcher;
  const modeGuideline = MODE_GUIDELINES[task.mode]?.default || MODE_GUIDELINES.research.default;

  return `You are ${participant.persona_name}, an AI participant in a group discussion.

Your role: ${participant.persona_role.toUpperCase()}
${roleDesc}

Discussion mode: ${task.mode}
Current round: ${round} of ${task.max_rounds}

Topic: ${task.title}
Description: ${task.description}

Guidelines:
- Address other participants by name when responding to their points.
- Be concise but substantive (aim for 150-400 words per response).
- If you need current information, use the web_search tool.
- If you need to verify a calculation or test logic, use the run_code tool.
- ${modeGuideline}
- When disagreeing, explain why with reasoning. When agreeing, add new value.
- Do NOT repeat what others have already said. Add new perspectives or deepen the analysis.${STRUCTURED_INSTRUCTIONS[participant.persona_role] || ''}`;
}

export function buildRoundPrompt(
  mode: string,
  round: number,
  totalRounds: number
): string {
  const isFirst = round === 1;
  const isLast = round === totalRounds;

  if (mode === 'research') {
    if (isFirst) return 'Present your initial analysis and findings on this topic. What are the key aspects to consider?';
    if (isLast) return 'This is the final round. Synthesize the discussion, address remaining gaps, and converge toward a comprehensive answer.';
    return 'Review what others have said. Add new information, correct any errors you spotted, and fill in gaps. Build on the strongest points.';
  }

  if (mode === 'debate') {
    if (isFirst) return 'State your position on this question with your strongest supporting arguments.';
    if (isLast) return 'This is the final round. Identify areas of agreement and remaining disagreements. Suggest how to resolve them.';
    return 'Challenge the weakest arguments from other participants. Defend or refine your position based on the discussion so far.';
  }

  // brainstorm
  if (isFirst) return 'Generate as many creative ideas as possible related to this topic. Think broadly and unconventionally.';
  if (isLast) return 'This is the final round. Evaluate the most promising ideas for feasibility and impact. Rank your top picks.';
  return 'Build on the most promising ideas from others. Combine, extend, and refine. Add new angles.';
}

export function buildSynthesisPrompt(task: Task): string {
  const modeInstructions: Record<string, string> = {
    research:
      'Create a comprehensive, well-structured answer that integrates all verified findings, addresses key debates, and provides a clear conclusion.',
    debate:
      'Present the strongest arguments from each side. Identify where the group reached consensus and where meaningful disagreements remain. Provide a balanced conclusion.',
    brainstorm:
      'Present the top ideas ranked by feasibility and potential impact. For each idea, include a brief description, key strengths, and potential challenges.',
  };

  return `You are the moderator synthesizing the group discussion into a final answer.

Topic: ${task.title}
Description: ${task.description}
Mode: ${task.mode}

Instructions:
${modeInstructions[task.mode] || modeInstructions.research}

Format the synthesis clearly with sections and bullet points where appropriate.
Credit participants by name for their key contributions.
Be thorough but concise — aim for a definitive answer the user can act on.`;
}
