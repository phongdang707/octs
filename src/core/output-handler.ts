import type { OutputMode, FileSystem } from './types.js';
import { OctsError } from './errors.js';

/** Options for writing output */
export interface OutputOptions {
  mode: OutputMode;
  content: string;
  filePath?: string;
  fs?: FileSystem;
  writeToStdout?: (text: string) => void;
  writeToClipboard?: (text: string) => Promise<void>;
}

/**
 * Delivers composed prompt to the configured output target.
 */
export async function handleOutput(options: OutputOptions): Promise<void> {
  const { mode, content } = options;

  switch (mode) {
    case 'stdout':
      await outputStdout(content, options.writeToStdout);
      break;
    case 'clipboard':
      await outputClipboard(content, options.writeToClipboard);
      break;
    case 'file':
      await outputFile(content, options.filePath, options.fs);
      break;
    default:
      throw new OctsError(
        'OUTPUT_FAILED',
        `Unknown output mode: ${mode as string}`,
      );
  }
}

async function outputStdout(
  content: string,
  writer?: (text: string) => void,
): Promise<void> {
  const write = writer ?? ((t: string) => process.stdout.write(t));
  write(content);
}

async function outputClipboard(
  content: string,
  writer?: (text: string) => Promise<void>,
): Promise<void> {
  if (writer) {
    await writer(content);
    return;
  }

  try {
    const { default: clipboardy } = await import('clipboardy');
    await clipboardy.write(content);
  } catch {
    throw new OctsError(
      'OUTPUT_FAILED',
      'Failed to write to clipboard. Install clipboardy or use --output=stdout.',
    );
  }
}

async function outputFile(
  content: string,
  filePath?: string,
  fs?: FileSystem,
): Promise<void> {
  if (!filePath) {
    throw new OctsError(
      'OUTPUT_FAILED',
      'File output requires --file path',
    );
  }
  if (!fs) {
    throw new OctsError(
      'OUTPUT_FAILED',
      'File system required for file output',
    );
  }
  await fs.writeFile(filePath, content);
}
