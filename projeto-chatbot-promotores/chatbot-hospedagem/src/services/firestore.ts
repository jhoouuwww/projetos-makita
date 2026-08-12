import * as admin from 'firebase-admin';
import * as fs from 'fs';
import { logger } from '../utils/logger';

/**
 * firestore.ts
 * Inicialização do Firebase Admin SDK e export do cliente Firestore.
 * Suporta service account via arquivo local ou base64 em variável de ambiente.
 */

let _db: admin.firestore.Firestore | null = null;

function initializeFirebase(): admin.firestore.Firestore {
  if (admin.apps.length > 0) {
    return admin.firestore();
  }

  let credential: admin.credential.Credential;

  const serviceAccountPath = process.env.FIREBASE_SERVICE_ACCOUNT_PATH;
  const serviceAccountBase64 = process.env.FIREBASE_SERVICE_ACCOUNT_BASE64;

  if (serviceAccountBase64) {
    const json = Buffer.from(serviceAccountBase64, 'base64').toString('utf-8');
    const serviceAccount = JSON.parse(json) as admin.ServiceAccount;
    credential = admin.credential.cert(serviceAccount);
    logger.info('[Firestore] Inicializado via FIREBASE_SERVICE_ACCOUNT_BASE64');
  } else if (serviceAccountPath && fs.existsSync(serviceAccountPath)) {
    const serviceAccount = JSON.parse(
      fs.readFileSync(serviceAccountPath, 'utf-8'),
    ) as admin.ServiceAccount;
    credential = admin.credential.cert(serviceAccount);
    logger.info(`[Firestore] Inicializado via arquivo: ${serviceAccountPath}`);
  } else {
    // Fallback: Application Default Credentials (útil em Cloud Run / GCE)
    credential = admin.credential.applicationDefault();
    logger.info('[Firestore] Inicializado via Application Default Credentials');
  }

  admin.initializeApp({
    credential,
    projectId: process.env.FIREBASE_PROJECT_ID,
  });

  const db = admin.firestore();
  db.settings({ ignoreUndefinedProperties: true });

  return db;
}

export function getFirestore(): admin.firestore.Firestore {
  if (!_db) {
    _db = initializeFirebase();
  }
  return _db;
}

// ─── Helpers de coleção ───────────────────────────────────────────────────────

export const Collections = {
  PROMOTORES_AUTORIZADOS: 'promotores_autorizados',
  PROMOTORES: 'promotores',
  SOLICITACOES: 'solicitacoes_hospedagem',
} as const;

/** Tipos Firestore reutilizáveis */
export type FirestoreTimestamp = admin.firestore.Timestamp;
export const FieldValue = admin.firestore.FieldValue;
export const Timestamp = admin.firestore.Timestamp;

/** Retorna um documento por ID ou null se não existir */
export async function getDoc<T>(
  collection: string,
  id: string,
): Promise<T | null> {
  const db = getFirestore();
  const snap = await db.collection(collection).doc(id).get();
  if (!snap.exists) return null;
  return { id: snap.id, ...snap.data() } as T;
}

/** Adiciona um documento com ID automático, retorna o ID gerado */
export async function addDoc<T extends object>(
  collection: string,
  data: T,
): Promise<string> {
  const db = getFirestore();
  const ref = await db.collection(collection).add(data);
  return ref.id;
}

/** Query simples: busca documentos onde campo === valor */
export async function queryWhere<T>(
  collection: string,
  field: string,
  value: unknown,
): Promise<T[]> {
  const db = getFirestore();
  const snap = await db
    .collection(collection)
    .where(field, '==', value)
    .get();
  return snap.docs.map((d) => ({ id: d.id, ...d.data() } as T));
}
