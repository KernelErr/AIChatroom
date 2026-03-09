import Docker from 'dockerode';
import { config } from '../config.js';
import { logger } from '../utils/logger.js';
import type { CodeResult, ToolResult } from './types.js';

const docker = new Docker({ socketPath: '/var/run/docker.sock' });

export async function runCode(
  code: string,
  language: string = 'javascript'
): Promise<ToolResult> {
  try {
    const cmd = language === 'python'
      ? ['python3', '-c', code]
      : ['node', '-e', code];

    const container = await docker.createContainer({
      Image: config.sandboxImage,
      Cmd: cmd,
      NetworkDisabled: true,
      HostConfig: {
        Memory: config.sandboxMemoryMb * 1024 * 1024,
        NanoCpus: 500000000, // 0.5 CPU
        ReadonlyRootfs: false, // some scripts need /tmp
        AutoRemove: true,
      },
    });

    await container.start();

    // Wait for completion with timeout
    const timeoutPromise = new Promise<never>((_, reject) =>
      setTimeout(() => reject(new Error('Code execution timed out')), config.sandboxTimeoutMs)
    );

    const waitPromise = container.wait();
    const waitResult = await Promise.race([waitPromise, timeoutPromise]) as any;

    // Collect logs
    const logs = await container.logs({ stdout: true, stderr: true });
    const output = logs.toString('utf-8');

    // Parse stdout and stderr from multiplexed stream
    // Docker multiplexes stdout/stderr with 8-byte headers
    let stdout = '';
    let stderr = '';

    // Simple approach: treat all output as stdout, errors indicated by exit code
    stdout = output;

    const result: CodeResult = {
      stdout: stdout.trim(),
      stderr: stderr.trim(),
      exitCode: waitResult.StatusCode ?? 0,
    };

    return {
      success: result.exitCode === 0,
      data: result,
      error: result.exitCode !== 0 ? `Process exited with code ${result.exitCode}` : undefined,
    };
  } catch (error: any) {
    logger.error(error, 'Code execution failed');

    // If timeout, try to kill the container
    if (error.message === 'Code execution timed out') {
      return {
        success: false,
        data: { stdout: '', stderr: 'Execution timed out', exitCode: -1 },
        error: 'Code execution timed out',
      };
    }

    return {
      success: false,
      data: { stdout: '', stderr: error.message, exitCode: -1 },
      error: error.message,
    };
  }
}
