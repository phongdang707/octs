import { Command } from 'commander';

const program = new Command();

program
  .name('octs')
  .description(
    'OCTS — Optimized Chat & Team Simulation. Context compiler for AI coding assistants.',
  )
  .version('0.0.0');

program.parse();
