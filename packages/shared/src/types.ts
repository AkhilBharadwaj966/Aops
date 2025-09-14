export type NodeInput = Record<string, any>;
export type NodeConfig = Record<string, any>;
export type NodeOutput = {
  data?: Record<string, any>;
  artifacts?: Array<{
    type:
      | 'anki_card_set'
      | 'notes_md'
      | 'drill_set'
      | 'spec_doc'
      | 'pr_batch'
      | 'release_notes'
      | 'memo'
      | 'landing_copy'
      | 'json'
      | 'other';
    path?: string;
    bytes?: number;
    words?: number;
    metadata?: Record<string, any>;
    citations?: Array<{ sourceUri?: string; spanStart?: number; spanEnd?: number }>
  }>;
  metrics?: Record<string, any>;
};

export type QAResult = {
  ok: boolean;
  acceptanceScore: number; // 0..1
  reasons: string[];
};

