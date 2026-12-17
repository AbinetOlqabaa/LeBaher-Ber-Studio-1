import { initializeApp } from 'firebase/app';
import {
  GoogleAuthProvider,
  getAuth,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  doc,
  getDocFromServer,
  getFirestore,
  serverTimestamp,
  setDoc,
  writeBatch,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import type { StudioBundle } from '../shared/types';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
const googleProvider = new GoogleAuthProvider();

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error:', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export async function testConnection(): Promise<boolean> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
    return true;
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
      return false;
    }
    return true;
  }
}

void testConnection();

export async function signInProducer(): Promise<User> {
  const cred = await signInWithPopup(auth, googleProvider);
  return cred.user;
}

export async function signOutProducer(): Promise<void> {
  await signOut(auth);
}

/**
 * Syncs studio state, uploaded chapters, characters, pronunciations, and active checkpoint
 * to Cloud Firestore respecting firebase-blueprint.json schema boundaries.
 */
export async function syncStudioToFirestore(user: User, bundle: StudioBundle): Promise<void> {
  if (!user.emailVerified) {
    throw new Error('Verified Google account email is required to sync to Cloud Firestore.');
  }
  const uid = user.uid;
  const projectId = bundle.project.projectId.slice(0, 128);

  // 1. User Profile (PII isolated)
  const userPath = `users/${uid}`;
  try {
    await setDoc(
      doc(db, 'users', uid),
      {
        uid,
        email: (user.email || '').slice(0, 254),
        displayName: (user.displayName || 'Producer').slice(0, 120),
        languageMode: bundle.project.languageMode,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, userPath);
  }

  // 2. Project Document
  const projPath = `projects/${projectId}`;
  try {
    await setDoc(
      doc(db, 'projects', projectId),
      {
        id: projectId,
        ownerId: uid,
        title: bundle.project.title.slice(0, 200),
        totalChapters: bundle.project.totalChapters,
        activeModel: bundle.models.textModel.slice(0, 100),
        ttsModel: bundle.models.ttsModel.slice(0, 100),
        languageMode: bundle.project.languageMode,
        quotaStatus: bundle.models.quotaStatus,
        lastCheckpointAt: bundle.project.lastCheckpointAt.slice(0, 64),
        currentTask: bundle.project.currentTask.slice(0, 250),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, projPath);
  }

  // 3. Batch sync uploaded chapters + characters + pronunciations + checkpoint
  const batchPath = `projects/${projectId}/chapters`;
  try {
    const batch = writeBatch(db);
    const activeChapters = bundle.chapters.filter((c) => c.sourceFormat !== 'MISSING' || c.chapterNumber === 5);

    for (const ch of activeChapters.slice(0, 65)) {
      batch.set(
        doc(db, 'projects', projectId, 'chapters', ch.id),
        {
          id: ch.id,
          projectId,
          ownerId: uid,
          chapterNumber: ch.chapterNumber,
          title: ch.title.slice(0, 200),
          status: ch.status,
          checksum: (ch.checksum || 'pending').slice(0, 128),
          paragraphCount: ch.paragraphCount,
          wordCount: ch.wordCount,
          segmentCount: ch.segmentCount,
          durationSec: ch.durationSec,
          sourceFormat: ch.sourceFormat.slice(0, 32),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );
    }

    for (const char of bundle.characters.slice(0, 40)) {
      batch.set(
        doc(db, 'projects', projectId, 'characters', char.id),
        {
          id: char.id,
          projectId,
          ownerId: uid,
          characterCode: char.characterCode.slice(0, 64),
          canonicalName: char.canonicalName.slice(0, 160),
          gender: char.gender.slice(0, 40),
          age: char.age.slice(0, 80),
          voiceId: char.voiceId.slice(0, 64),
          speakingSpeed: Math.max(0.5, Math.min(2.0, char.speakingSpeed || 1.0)),
          pitch: char.pitch.slice(0, 80),
          isNarrator: Boolean(char.isNarrator),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );
    }

    for (const pron of bundle.pronunciations.slice(0, 50)) {
      batch.set(
        doc(db, 'projects', projectId, 'pronunciations', pron.id),
        {
          id: pron.id,
          projectId,
          ownerId: uid,
          term: pron.term.slice(0, 160),
          category: pron.category,
          phoneticGuide: pron.phoneticGuide.slice(0, 240),
          uncertain: Boolean(pron.uncertain),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );
    }

    batch.set(
      doc(db, 'projects', projectId, 'checkpoints', 'latest'),
      {
        id: 'latest',
        projectId,
        ownerId: uid,
        phase: bundle.project.currentPhase.slice(0, 80),
        status: bundle.models.quotaStatus === 'EXHAUSTED' ? 'PAUSED_QUOTA' : 'ACTIVE',
        completedSegments: bundle.chapters.reduce((sum, c) => sum + c.completedSegments, 0),
        failedSegments: bundle.project.failedSegmentsCount,
        totalSegments: bundle.chapters.reduce((sum, c) => sum + c.segmentCount, 0),
        lastSegmentId: (bundle.project.lastCompletedSegmentId || 'none').slice(0, 128),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );

    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, batchPath);
  }
}
