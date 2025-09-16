import Database from 'better-sqlite3';
import { GraphState } from './types.js';
import { mkdir } from 'fs/promises';
import { dirname } from 'path';
import { vectorDB } from './vectorDatabase.js';

let db: Database.Database;

export function initDatabase(dbPath: string) {
  // Ensure data directory exists
  const dir = dirname(dbPath);
  mkdir(dir, { recursive: true }).catch(console.error);

  db = new Database(dbPath);
  
  // Create tables
  db.exec(`
    CREATE TABLE IF NOT EXISTS graphs (
      id TEXT PRIMARY KEY,
      nodes TEXT NOT NULL,
      edges TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    )
  `);

  console.log('✅ Database initialized');
  return db;
}

export function saveGraph(graphState: GraphState): string {
  const id = graphState.id || generateId();
  const now = new Date().toISOString();
  
  // Update vector database with current nodes
  try {
    const nodeDataList = graphState.nodes.map(node => node.data);
    vectorDB.initialize(nodeDataList);
    console.log(`✅ Updated vector database with ${nodeDataList.length} nodes`);
  } catch (error) {
    console.error('Error updating vector database:', error);
  }
  
  const stmt = db.prepare(`
    INSERT OR REPLACE INTO graphs (id, nodes, edges, created_at, updated_at)
    VALUES (?, ?, ?, COALESCE((SELECT created_at FROM graphs WHERE id = ?), ?), ?)
  `);

  stmt.run(
    id,
    JSON.stringify(graphState.nodes),
    JSON.stringify(graphState.edges),
    id,
    now,
    now
  );

  return id;
}

export function loadGraph(id: string): GraphState | null {
  const stmt = db.prepare('SELECT * FROM graphs WHERE id = ?');
  const row = stmt.get(id) as any;

  if (!row) return null;

  const graphState = {
    id: row.id,
    nodes: JSON.parse(row.nodes),
    edges: JSON.parse(row.edges),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };

  // Initialize vector database with loaded nodes
  try {
    const nodeDataList = graphState.nodes.map(node => node.data);
    vectorDB.initialize(nodeDataList);
    console.log(`✅ Loaded vector database with ${nodeDataList.length} nodes`);
  } catch (error) {
    console.error('Error initializing vector database:', error);
  }

  return graphState;
}

export function listGraphs(): Array<{ id: string; createdAt: string; updatedAt: string; nodeCount: number }> {
  const stmt = db.prepare('SELECT id, created_at, updated_at, nodes FROM graphs ORDER BY updated_at DESC');
  const rows = stmt.all() as any[];

  return rows.map(row => ({
    id: row.id,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    nodeCount: JSON.parse(row.nodes).length,
  }));
}

export function deleteGraph(id: string): boolean {
  const stmt = db.prepare('DELETE FROM graphs WHERE id = ?');
  const result = stmt.run(id);
  return result.changes > 0;
}

function generateId(): string {
  return `graph_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
}

export function closeDatabase() {
  if (db) {
    db.close();
  }
}
