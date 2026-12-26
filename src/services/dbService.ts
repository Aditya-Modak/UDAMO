import type { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import type { ContactFormInput } from '../utils/contact';
import type {
  DiagramSpec,
  LessonModule,
  QuizAttempt,
  StudySession,
  TutorThread,
  UdamoSettings,
} from '../types/udamo';

function sanitizeId(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 128);
  return cleaned || `doc-${Date.now()}`;
}

function clampStr(value: string | undefined, maxLen: number): string {
  return (value ?? '').slice(0, maxLen);
}

function cleanStringMap(
  raw: Record<string, string> | undefined,
  maxKeyLen = 200,
  maxValLen = 500
): Record<string, string> | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(raw)) {
    if (typeof v !== 'string') continue;
    const ck = k.trim().slice(0, maxKeyLen);
    const cv = v.trim().slice(0, maxValLen);
    if (ck && cv) out[ck] = cv;
  }
  return Object.keys(out).length > 0 ? out : undefined;
}

function toIso(value: unknown, fallback?: string): string {
  if (value instanceof Timestamp) {
    return value.toDate().toISOString();
  }
  if (typeof value === 'string' && value) {
    return value;
  }
  return fallback || new Date().toISOString();
}

export interface RemoteUserData {
  settings: Partial<UdamoSettings> | null;
  sessions: StudySession[];
  threads: TutorThread[];
  quizzes: QuizAttempt[];
  diagrams: DiagramSpec[];
  lessons: LessonModule[];
}

export async function ensureUserDocuments(
  user: User,
  localSettings: UdamoSettings
): Promise<Partial<UdamoSettings> | null> {
  const userPath = `users/${user.uid}`;
  const privatePath = `users/${user.uid}/private/info`;

  try {
    const profileRef = doc(db, 'users', user.uid);
    const snap = await getDoc(profileRef);

    if (!snap.exists()) {
      await setDoc(profileRef, {
        ownerId: user.uid,
        displayName: clampStr(user.displayName || 'Student', 120),
        photoURL: clampStr(user.photoURL || '', 500),
        theme: localSettings.theme,
        explanationLevel: localSettings.explanationLevel,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    if (user.email) {
      const privateRef = doc(db, 'users', user.uid, 'private', 'info');
      const privateSnap = await getDoc(privateRef);
      if (!privateSnap.exists()) {
        await setDoc(privateRef, {
          ownerId: user.uid,
          email: clampStr(user.email, 254),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } else if (privateSnap.data()?.email !== user.email) {
        await updateDoc(privateRef, {
          email: clampStr(user.email, 254),
          updatedAt: serverTimestamp(),
        });
      }
    }

    if (!snap.exists()) return null;
    const data = snap.data();
    return {
      theme: data.theme === 'dark' ? 'dark' : 'light',
      explanationLevel:
        data.explanationLevel === 'beginner' ||
        data.explanationLevel === 'standard' ||
        data.explanationLevel === 'technical' ||
        data.explanationLevel === 'exam'
          ? data.explanationLevel
          : 'standard',
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `${userPath} / ${privatePath}`);
  }
}

export async function saveUserSettingsRemote(
  uid: string,
  settings: UdamoSettings
): Promise<void> {
  const path = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), {
      theme: settings.theme,
      explanationLevel: settings.explanationLevel,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function loadAllUserDataRemote(uid: string): Promise<RemoteUserData> {
  const sessionsPath = `users/${uid}/sessions`;
  const threadsPath = `users/${uid}/threads`;
  const quizzesPath = `users/${uid}/quizzes`;
  const diagramsPath = `users/${uid}/diagrams`;
  const lessonsPath = `users/${uid}/lessons`;

  try {
    const [sessionsSnap, threadsSnap, quizzesSnap, diagramsSnap, lessonsSnap] = await Promise.all([
      getDocs(
        query(
          collection(db, sessionsPath),
          where('ownerId', '==', uid),
          limit(50)
        )
      ),
      getDocs(
        query(
          collection(db, threadsPath),
          where('ownerId', '==', uid),
          limit(30)
        )
      ),
      getDocs(
        query(
          collection(db, quizzesPath),
          where('ownerId', '==', uid),
          limit(50)
        )
      ),
      getDocs(
        query(
          collection(db, diagramsPath),
          where('ownerId', '==', uid),
          limit(30)
        )
      ),
      getDocs(
        query(
          collection(db, lessonsPath),
          where('ownerId', '==', uid),
          limit(30)
        )
      ),
    ]);

    const sessions: StudySession[] = sessionsSnap.docs
      .map((d) => {
        const data = d.data();
        return {
          id: data.id || d.id,
          kind: data.kind,
          title: data.title,
          topic: data.topic,
          preview: data.preview,
          mode: data.mode,
          prompt: data.prompt,
          response: data.response,
          refId: data.refId,
          createdAt: toIso(data.createdAt),
          updatedAt: toIso(data.updatedAt),
        };
      })
      .sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt));

    const threads: TutorThread[] = threadsSnap.docs
      .map((d) => {
        const data = d.data();
        return {
          id: data.id || d.id,
          title: data.title,
          topic: data.topic,
          messages: Array.isArray(data.messages) ? data.messages : [],
          createdAt: toIso(data.createdAt),
          updatedAt: toIso(data.updatedAt),
        };
      })
      .sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt));

    const quizzes: QuizAttempt[] = quizzesSnap.docs
      .map((d) => {
        const data = d.data();
        return {
          id: data.id || d.id,
          title: data.title,
          topic: data.topic,
          difficulty: data.difficulty,
          questionType: data.questionType,
          questions: Array.isArray(data.questions) ? data.questions : [],
          submissions: Array.isArray(data.submissions) ? data.submissions : [],
          scorePercent: Number(data.scorePercent) || 0,
          correctCount: Number(data.correctCount) || 0,
          totalCount: Number(data.totalCount) || 0,
          weakConcepts: Array.isArray(data.weakConcepts) ? data.weakConcepts : [],
          topicBreakdown: Array.isArray(data.topicBreakdown) ? data.topicBreakdown : [],
          createdAt: toIso(data.createdAt),
        };
      })
      .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));

    const diagrams: DiagramSpec[] = diagramsSnap.docs
      .map((d) => {
        const data = d.data();
        return {
          id: data.id || d.id,
          title: data.title,
          concept: data.concept,
          type: data.type,
          summary: data.summary,
          nodes: Array.isArray(data.nodes) ? data.nodes : [],
          edges: Array.isArray(data.edges) ? data.edges : [],
          createdAt: toIso(data.createdAt),
        };
      })
      .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));

    const lessons: LessonModule[] = lessonsSnap.docs
      .map((d) => {
        const data = d.data();
        return {
          id: data.id || d.id,
          title: data.title,
          sourceKind: data.sourceKind,
          sourceLabel: data.sourceLabel,
          sourceUrl: data.sourceUrl,
          overview: data.overview,
          estimatedMinutes: Number(data.estimatedMinutes) || 10,
          chunkCount: Number(data.chunkCount) || 1,
          totalCharsProcessed: Number(data.totalCharsProcessed) || 0,
          concepts: Array.isArray(data.concepts) ? data.concepts : [],
          createdAt: toIso(data.createdAt),
          updatedAt: toIso(data.updatedAt),
        };
      })
      .sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt));

    return { settings: null, sessions, threads, quizzes, diagrams, lessons };
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, `users/${uid}`);
  }
}

export async function upsertSessionRemote(
  uid: string,
  session: StudySession
): Promise<void> {
  const id = sanitizeId(session.id);
  const path = `users/${uid}/sessions/${id}`;
  const ref = doc(db, 'users', uid, 'sessions', id);

  try {
    const existing = await getDoc(ref);
    const payload: Record<string, unknown> = {
      kind: session.kind,
      title: clampStr(session.title, 200) || 'Study Session',
      topic: clampStr(session.topic, 160),
      preview: clampStr(session.preview, 400),
      updatedAt: serverTimestamp(),
    };
    if (session.mode) payload.mode = session.mode;
    if (session.prompt !== undefined) payload.prompt = clampStr(session.prompt, 20000);
    if (session.response !== undefined) payload.response = clampStr(session.response, 40000);
    if (session.refId) payload.refId = clampStr(session.refId, 128);

    if (!existing.exists()) {
      await setDoc(ref, {
        ...payload,
        ownerId: uid,
        id,
        createdAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, payload);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function upsertThreadRemote(
  uid: string,
  thread: TutorThread
): Promise<void> {
  const id = sanitizeId(thread.id);
  const path = `users/${uid}/threads/${id}`;
  const ref = doc(db, 'users', uid, 'threads', id);

  try {
    const safeMessages = thread.messages.slice(-100).map((m) => {
      const msg: Record<string, unknown> = {
        id: clampStr(m.id, 128),
        role: m.role,
        content: clampStr(m.content, 12000),
        createdAt: m.createdAt,
      };
      if (m.action) msg.action = m.action;
      if (m.suggestedVisualConcept) {
        msg.suggestedVisualConcept = clampStr(m.suggestedVisualConcept, 120);
      }
      return msg;
    });

    const existing = await getDoc(ref);
    if (!existing.exists()) {
      await setDoc(ref, {
        ownerId: uid,
        id,
        title: clampStr(thread.title, 200) || 'Tutor Chat',
        topic: clampStr(thread.topic, 160),
        messages: safeMessages,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        title: clampStr(thread.title, 200) || 'Tutor Chat',
        topic: clampStr(thread.topic, 160),
        messages: safeMessages,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteThreadRemote(uid: string, threadId: string): Promise<void> {
  const id = sanitizeId(threadId);
  const path = `users/${uid}/threads/${id}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'threads', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function saveQuizAttemptRemote(
  uid: string,
  attempt: QuizAttempt
): Promise<void> {
  const id = sanitizeId(attempt.id);
  const path = `users/${uid}/quizzes/${id}`;
  const ref = doc(db, 'users', uid, 'quizzes', id);

  try {
    const safeQuestions = attempt.questions.slice(0, 20).map((q) => {
      const obj: Record<string, unknown> = {
        id: clampStr(q.id, 64),
        type: q.type,
        topic: clampStr(q.topic, 120),
        prompt: clampStr(q.prompt, 1200),
        correctAnswer: clampStr(q.correctAnswer, 600),
        explanation: clampStr(q.explanation, 1600),
      };
      if (q.options) obj.options = q.options.slice(0, 6);
      const cleanedMap = cleanStringMap(q.whyOthersWrong, 200, 500);
      if (cleanedMap) obj.whyOthersWrong = cleanedMap;
      return obj;
    });
    if (safeQuestions.length === 0) return;

    await setDoc(ref, {
      ownerId: uid,
      id,
      title: clampStr(attempt.title, 200) || 'Practice Quiz',
      topic: clampStr(attempt.topic, 200),
      difficulty: attempt.difficulty,
      questionType: attempt.questionType,
      questions: safeQuestions,
      submissions: attempt.submissions.slice(0, 20).map((s) => ({
        questionId: clampStr(s.questionId, 64),
        userAnswer: clampStr(s.userAnswer, 1500),
        isCorrect: Boolean(s.isCorrect),
        score: Math.max(0, Math.min(1, Number(s.score) || 0)),
        ...(s.feedback ? { feedback: clampStr(s.feedback, 800) } : {}),
      })),
      scorePercent: Math.max(0, Math.min(100, Math.round(attempt.scorePercent))),
      correctCount: Math.max(0, attempt.correctCount),
      totalCount: Math.max(1, attempt.totalCount),
      weakConcepts: attempt.weakConcepts.slice(0, 20).map((w) => clampStr(w, 120)),
      topicBreakdown: attempt.topicBreakdown.slice(0, 20),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function upsertDiagramRemote(
  uid: string,
  diagram: DiagramSpec
): Promise<void> {
  const id = sanitizeId(diagram.id);
  const path = `users/${uid}/diagrams/${id}`;
  const ref = doc(db, 'users', uid, 'diagrams', id);

  try {
    const safeNodes = diagram.nodes.slice(0, 24).map((n) => ({
      id: clampStr(n.id, 48),
      label: clampStr(n.label, 90),
      detail: clampStr(n.detail, 600),
      why: clampStr(n.why, 600),
      kind: n.kind,
      order: Number(n.order) || 1,
      ...(n.parentId ? { parentId: clampStr(n.parentId, 48) } : {}),
    }));

    const safeEdges = diagram.edges.slice(0, 60).map((e) => ({
      from: clampStr(e.from, 48),
      to: clampStr(e.to, 48),
      ...(e.label ? { label: clampStr(e.label, 48) } : {}),
    }));

    const existing = await getDoc(ref);
    if (!existing.exists()) {
      await setDoc(ref, {
        ownerId: uid,
        id,
        title: clampStr(diagram.title, 200) || 'Diagram',
        concept: clampStr(diagram.concept, 320),
        type: diagram.type,
        summary: clampStr(diagram.summary, 1000),
        nodes: safeNodes,
        edges: safeEdges,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        title: clampStr(diagram.title, 200) || 'Diagram',
        concept: clampStr(diagram.concept, 320),
        type: diagram.type,
        summary: clampStr(diagram.summary, 1000),
        nodes: safeNodes,
        edges: safeEdges,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteDiagramRemote(uid: string, diagramId: string): Promise<void> {
  const id = sanitizeId(diagramId);
  const path = `users/${uid}/diagrams/${id}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'diagrams', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function upsertLessonRemote(
  uid: string,
  lesson: LessonModule
): Promise<void> {
  const id = sanitizeId(lesson.id);
  const path = `users/${uid}/lessons/${id}`;
  const ref = doc(db, 'users', uid, 'lessons', id);

  try {
    const safeConcepts = lesson.concepts.slice(0, 12).map((c) => {
      const cleanedMap = cleanStringMap(c.checkQuestion.whyOthersWrong, 200, 400);
      const obj: Record<string, unknown> = {
        id: clampStr(c.id, 40),
        order: Number(c.order) || 1,
        title: clampStr(c.title, 120),
        prerequisiteIds: (c.prerequisiteIds ?? []).slice(0, 8),
        summary: clampStr(c.summary, 1400),
        whyItWorks: clampStr(c.whyItWorks, 1400),
        example: clampStr(c.example, 1400),
        misconception: clampStr(c.misconception, 700),
        checkQuestion: {
          prompt: clampStr(c.checkQuestion.prompt, 500),
          options: c.checkQuestion.options.slice(0, 4).map((o) => clampStr(o, 260)),
          correctAnswer: clampStr(c.checkQuestion.correctAnswer, 260),
          explanation: clampStr(c.checkQuestion.explanation, 900),
          ...(cleanedMap ? { whyOthersWrong: cleanedMap } : {}),
        },
        mastered: Boolean(c.mastered),
      };
      if (c.diagramHint) obj.diagramHint = clampStr(c.diagramHint, 120);
      if (c.selectedOption) obj.selectedOption = clampStr(c.selectedOption, 260);
      return obj;
    });
    if (safeConcepts.length === 0) return;

    const existing = await getDoc(ref);
    if (!existing.exists()) {
      const payload: Record<string, unknown> = {
        ownerId: uid,
        id,
        title: clampStr(lesson.title, 200) || 'Structured Lesson',
        sourceKind: lesson.sourceKind,
        sourceLabel: clampStr(lesson.sourceLabel, 200),
        overview: clampStr(lesson.overview, 1200),
        estimatedMinutes: Math.max(1, Math.min(180, Math.round(lesson.estimatedMinutes || 10))),
        chunkCount: Math.max(1, Math.min(100, Math.round(lesson.chunkCount || 1))),
        totalCharsProcessed: Math.max(0, Math.round(lesson.totalCharsProcessed || 0)),
        concepts: safeConcepts,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (lesson.sourceUrl) payload.sourceUrl = clampStr(lesson.sourceUrl, 500);
      await setDoc(ref, payload);
    } else {
      await updateDoc(ref, {
        title: clampStr(lesson.title, 200) || 'Structured Lesson',
        overview: clampStr(lesson.overview, 1200),
        concepts: safeConcepts,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteLessonRemote(uid: string, lessonId: string): Promise<void> {
  const id = sanitizeId(lessonId);
  const path = `users/${uid}/lessons/${id}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'lessons', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function clearAllUserDataRemote(uid: string): Promise<void> {
  const subcollections = ['sessions', 'threads', 'quizzes', 'diagrams', 'lessons'] as const;
  try {
    for (const sub of subcollections) {
      while (true) {
        const snap = await getDocs(
          query(collection(db, 'users', uid, sub), where('ownerId', '==', uid), limit(100))
        );
        if (snap.empty) break;
        const batch = writeBatch(db);
        snap.docs.forEach((docSnap) => batch.delete(docSnap.ref));
        await batch.commit();
        if (snap.size < 100) break;
      }
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `users/${uid}`);
  }
}

export async function submitContactMessageRemote(
  input: ContactFormInput,
  userId?: string
): Promise<string> {
  const rawId =
    typeof crypto !== 'undefined' && 'randomUUID' in crypto
      ? `msg-${crypto.randomUUID()}`
      : `msg-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const id = sanitizeId(rawId);
  const path = `contactMessages/${id}`;

  const payload: Record<string, unknown> = {
    id,
    name: clampStr(input.name.trim(), 120),
    email: clampStr(input.email.trim(), 254),
    phone: clampStr(input.phone.trim(), 24),
    reason: clampStr(input.reason.trim(), 80),
    message: clampStr(input.message.trim(), 2000),
    source: 'web',
    createdAt: serverTimestamp(),
  };

  if (userId) {
    payload.userId = sanitizeId(userId);
  }

  try {
    await setDoc(doc(db, 'contactMessages', id), payload);
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}
