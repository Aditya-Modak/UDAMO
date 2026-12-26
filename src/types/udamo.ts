export type ThemeMode = 'light' | 'dark';

export type ExplanationLevel = 'beginner' | 'standard' | 'technical' | 'exam';

export type AnswerMode =
  | 'quick'
  | 'step_by_step'
  | 'basics'
  | 'exam_ready';

export type AppRoute =
  | 'landing'
  | 'makers'
  | 'contact'
  | 'dashboard'
  | 'learn'
  | 'tutor'
  | 'solver'
  | 'quizzes'
  | 'visual'
  | 'progress'
  | 'settings';

export type TutorQuickAction =
  | 'explain_differently'
  | 'another_example'
  | 'simplify'
  | 'explain_with_diagram'
  | 'test_understanding';

export type QuizQuestionType =
  | 'mcq'
  | 'true_false'
  | 'fill_blank'
  | 'short_answer'
  | 'mixed';

export type QuizDifficulty = 'easy' | 'medium' | 'hard';

export type DiagramType = 'flowchart' | 'mindmap' | 'timeline' | 'algorithm';

export interface UploadedAttachment {
  name: string;
  mimeType: string;
  kind: 'image' | 'pdf' | 'text';
  dataBase64?: string;
  textContent?: string;
  sizeBytes: number;
}

export interface StudySession {
  id: string;
  kind: 'solver' | 'tutor' | 'quiz' | 'visual' | 'lesson';
  title: string;
  topic: string;
  preview: string;
  createdAt: string;
  updatedAt: string;
  mode?: AnswerMode;
  prompt?: string;
  response?: string;
  refId?: string;
}

export interface DetectedQuestion {
  number: string;
  text: string;
  category: 'numerical' | 'code' | 'mcq' | 'conceptual' | 'other';
  status: 'readable' | 'partial' | 'unreadable';
  issue?: string;
  solution?: string;
  solving?: boolean;
  error?: string;
}

export interface TutorMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  createdAt: string;
  action?: TutorQuickAction;
  suggestedVisualConcept?: string;
}

export interface TutorThread {
  id: string;
  title: string;
  topic: string;
  messages: TutorMessage[];
  createdAt: string;
  updatedAt: string;
}

export interface QuizQuestion {
  id: string;
  type: 'mcq' | 'true_false' | 'fill_blank' | 'short_answer';
  topic: string;
  prompt: string;
  options?: string[];
  correctAnswer: string;
  explanation: string;
  whyOthersWrong?: Record<string, string>;
}

export interface QuizSubmissionItem {
  questionId: string;
  userAnswer: string;
  isCorrect: boolean;
  score: number; // 0 to 1
  feedback?: string;
}

export interface QuizAttempt {
  id: string;
  title: string;
  topic: string;
  difficulty: QuizDifficulty;
  questionType: QuizQuestionType;
  questions: QuizQuestion[];
  submissions: QuizSubmissionItem[];
  scorePercent: number;
  correctCount: number;
  totalCount: number;
  weakConcepts: string[];
  topicBreakdown: Array<{
    topic: string;
    correct: number;
    total: number;
    accuracy: number;
  }>;
  createdAt: string;
}

export interface DiagramNode {
  id: string;
  label: string;
  detail: string;
  why: string;
  kind: 'start' | 'step' | 'decision' | 'concept' | 'outcome';
  parentId?: string;
  order: number;
}

export interface DiagramEdge {
  from: string;
  to: string;
  label?: string;
}

export interface DiagramSpec {
  id: string;
  title: string;
  concept: string;
  type: DiagramType;
  summary: string;
  nodes: DiagramNode[];
  edges: DiagramEdge[];
  createdAt: string;
}

export interface UdamoSettings {
  theme: ThemeMode;
  explanationLevel: ExplanationLevel;
}

export interface PendingHandoff {
  target: AppRoute;
  prompt?: string;
  topic?: string;
  attachment?: UploadedAttachment | null;
  autoRun?: boolean;
  mode?: AnswerMode;
  diagramType?: DiagramType;
  sessionId?: string;
}

export interface ApiErrorInfo {
  code: string;
  message: string;
  setupRequired?: boolean;
}

export interface YouTubeMetadata {
  videoId: string;
  url: string;
  title: string;
  author: string;
  transcript: string;
  wordCount: number;
  charCount: number;
}

export interface LessonCheckQuestion {
  prompt: string;
  options: string[];
  correctAnswer: string;
  explanation: string;
  whyOthersWrong?: Record<string, string>;
}

export interface LessonConcept {
  id: string;
  order: number;
  title: string;
  prerequisiteIds: string[];
  summary: string;
  whyItWorks: string;
  example: string;
  misconception: string;
  diagramHint?: string;
  checkQuestion: LessonCheckQuestion;
  mastered?: boolean;
  selectedOption?: string;
}

export interface LessonModule {
  id: string;
  title: string;
  sourceKind: 'youtube' | 'document' | 'topic';
  sourceLabel: string;
  sourceUrl?: string;
  overview: string;
  estimatedMinutes: number;
  chunkCount: number;
  totalCharsProcessed: number;
  concepts: LessonConcept[];
  createdAt: string;
  updatedAt: string;
}

export interface ConceptDigest {
  summary: string;
  keyConcepts: Array<{
    title: string;
    detail: string;
  }>;
}
