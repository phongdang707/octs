import { describe, it, expect, vi } from 'vitest';
import { handleOutput } from './output-handler.js';
import { OctsError } from './errors.js';
import type { FileSystem } from './types.js';

describe('handleOutput', () => {
  describe('stdout mode', () => {
    it('writes content to stdout', async () => {
      const writer = vi.fn();
      await handleOutput({
        mode: 'stdout',
        content: 'Hello prompt',
        writeToStdout: writer,
      });
      expect(writer).toHaveBeenCalledWith('Hello prompt');
    });
  });

  describe('clipboard mode', () => {
    it('writes content to clipboard via custom writer', async () => {
      const writer = vi.fn().mockResolvedValue(undefined);
      await handleOutput({
        mode: 'clipboard',
        content: 'Clipboard content',
        writeToClipboard: writer,
      });
      expect(writer).toHaveBeenCalledWith('Clipboard content');
    });
  });

  describe('file mode', () => {
    it('writes content to file', async () => {
      const files: Record<string, string> = {};
      const fs: FileSystem = {
        async readFile(path) {
          return files[path] ?? '';
        },
        async writeFile(path, content) {
          files[path] = content;
        },
        async mkdir() {},
        async readdir() {
          return [];
        },
        async stat() {
          return { isFile: () => true, isDirectory: () => false };
        },
        async exists() {
          return true;
        },
        async rm() {},
      };

      await handleOutput({
        mode: 'file',
        content: 'File content',
        filePath: '/output/prompt.md',
        fs,
      });
      expect(files['/output/prompt.md']).toBe('File content');
    });

    it('throws OUTPUT_FAILED when filePath missing', async () => {
      try {
        await handleOutput({
          mode: 'file',
          content: 'content',
        });
      } catch (e) {
        expect((e as OctsError).code).toBe('OUTPUT_FAILED');
      }
    });

    it('throws OUTPUT_FAILED when fs missing', async () => {
      try {
        await handleOutput({
          mode: 'file',
          content: 'content',
          filePath: '/some/path',
        });
      } catch (e) {
        expect((e as OctsError).code).toBe('OUTPUT_FAILED');
      }
    });
  });
});
