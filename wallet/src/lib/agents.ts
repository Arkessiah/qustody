// The wallet's own list of the agent sessions it created, per account: id and a label only.
// The agent's key is shown once when it is created and never stored here; the limits and what
// is left to spend are always read from the account itself.
const STORAGE_KEY = 'qustody.agents.v1';

export interface AgentRecord {
  id: number;
  label: string;
  createdAt: string;
}

type Store = Record<string, AgentRecord[]>;

function load(): Store {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}') as Store;
  } catch {
    return {};
  }
}

export function listAgents(account: string): AgentRecord[] {
  return load()[account] ?? [];
}

export function rememberAgent(account: string, record: AgentRecord): void {
  const store = load();
  store[account] = [...(store[account] ?? []).filter((r) => r.id !== record.id), record];
  localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
}
