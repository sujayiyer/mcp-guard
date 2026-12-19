import { randomUUID } from "node:crypto";
import type { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";
import { getStore } from "../store";

/** Demo Notes server: a tiny note store. `delete_note` is the risky tool. */
export type Note = { id: string; title: string; body: string; createdAt: string };

const KEY = "demo:notes";
const SEEDED = "demo:notes:seeded";

const text = (value: unknown) => ({
  content: [{ type: "text" as const, text: JSON.stringify(value, null, 2) }],
});
const fail = (message: string) => ({ ...text({ error: message }), isError: true });

async function ensureSeeded() {
  const store = getStore();
  if (await store.get(SEEDED)) return;
  const seed = [
    { title: "Welcome", body: "This note lives in the MCPGuard demo Notes server." },
    { title: "Q3 launch", body: "Ship the gateway, then the dashboard." },
  ];
  for (const n of seed) await saveNote(n.title, n.body);
  await store.set(SEEDED, true);
}

async function saveNote(title: string, body: string): Promise<Note> {
  const note = { id: `n_${randomUUID().slice(0, 8)}`, title, body, createdAt: new Date().toISOString() };
  await getStore().hset(KEY, note.id, note);
  return note;
}

export async function listNotes() {
  await ensureSeeded();
  const notes = Object.values(await getStore().hgetall<Note>(KEY));
  return notes.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}

const idSchema = z.object({ id: z.string().min(1).describe("Note id, e.g. n_1a2b3c4d") });

export function registerNotesTools(server: McpServer) {
  server.registerTool(
    "list_notes",
    { description: "List all notes (id, title, created time).", annotations: { readOnlyHint: true } },
    async () => text((await listNotes()).map(({ id, title, createdAt }) => ({ id, title, createdAt }))),
  );

  server.registerTool(
    "read_note",
    { description: "Read one note by id.", inputSchema: idSchema, annotations: { readOnlyHint: true } },
    async ({ id }) => {
      await ensureSeeded();
      const note = await getStore().hget<Note>(KEY, id);
      return note ? text(note) : fail(`No note with id ${id}`);
    },
  );

  server.registerTool(
    "create_note",
    {
      description: "Create a note.",
      inputSchema: z.object({
        title: z.string().min(1).max(200),
        body: z.string().max(10_000),
      }),
    },
    async ({ title, body }) => text(await saveNote(title, body)),
  );

  server.registerTool(
    "delete_note",
    { description: "Delete a note by id. Irreversible.", inputSchema: idSchema, annotations: { destructiveHint: true } },
    async ({ id }) => {
      await ensureSeeded();
      const deleted = await getStore().hdel(KEY, id);
      return deleted ? text({ deleted: id }) : fail(`No note with id ${id}`);
    },
  );
}
