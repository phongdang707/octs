/** All known OCTS error codes */
export type OctsErrorCode =
  | 'CONFIG_INVALID'
  | 'CONFIG_NOT_FOUND'
  | 'MANIFEST_INVALID'
  | 'SERVICE_NOT_FOUND'
  | 'SERVICE_INVALID'
  | 'GITMODULE_MISMATCH'
  | 'SKILL_NOT_FOUND'
  | 'SKILL_INVALID'
  | 'SESSION_NOT_FOUND'
  | 'SESSION_INVALID'
  | 'SESSION_STATUS_INVALID'
  | 'ROLE_NOT_FOUND'
  | 'ROLE_INVALID'
  | 'SLUG_INVALID'
  | 'PATH_TRAVERSAL'
  | 'TOKEN_BUDGET_EXCEEDED'
  | 'OUTPUT_FAILED'
  | 'MCP_INVALID'
  | 'WORKFLOW_INVALID'
  | 'INIT_FAILED'
  | 'SYNC_CONFLICT'
  | 'FS_ERROR';

/** Structured error for all OCTS operations */
export class OctsError extends Error {
  readonly code: OctsErrorCode;

  constructor(code: OctsErrorCode, message: string) {
    super(message);
    this.name = 'OctsError';
    this.code = code;
  }
}
