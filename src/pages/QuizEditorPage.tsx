import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  AlertCircle,
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  FileText,
  Globe,
  ListChecks,
  Lock,
  Plus,
  Save,
  Trash2,
  X,
} from 'lucide-react';
import { quizzesApi } from '../api/client';
import { Alert } from '../components/ui/Alert';
import { Badge } from '../components/ui/Badge';
import { PageLoader, Spinner } from '../components/ui/Spinner';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { useDocumentTitle } from '../hooks/useDocumentTitle';
import { describeDetails, describeError, isApiError } from '../lib/errors';
import { formatNumber, optionLetter } from '../lib/format';
import type { FieldErrors } from '../lib/validation';
import type {
  QuestionInput,
  QuizInput,
  QuizUpdateInput,
  QuizVisibility,
} from '../types/api';

const MAX_QUESTIONS = 50;
const MAX_OPTIONS = 4;
const MIN_OPTIONS = 2;
const MAX_TAGS = 10;
const MAX_TAG_LENGTH = 30;

const CATEGORY_SUGGESTIONS = [
  'General Knowledge',
  'Science',
  'History',
  'Geography',
  'Pop Culture',
  'Movies & TV',
  'Music',
  'Sports',
  'Technology',
  'Nature',
  'Food & Drink',
  'Literature',
];

interface EditorQuestion {
  key: string;
  text: string;
  options: string[];
  correctIndex: number | null;
  /** Raw input strings so users can clear the field without it snapping to 0. */
  timeLimitSec: string;
  points: string;
}

interface EditorValues {
  title: string;
  description: string;
  category: string;
  tags: string[];
  visibility: QuizVisibility;
  questions: EditorQuestion[];
}

let questionKeyCounter = 0;
function nextQuestionKey(): string {
  questionKeyCounter += 1;
  return `question-${questionKeyCounter}`;
}

function blankQuestion(): EditorQuestion {
  return {
    key: nextQuestionKey(),
    text: '',
    options: ['', '', '', ''],
    correctIndex: null,
    timeLimitSec: '20',
    points: '1000',
  };
}

function snapshot(values: EditorValues): string {
  return JSON.stringify({
    title: values.title,
    description: values.description,
    category: values.category,
    tags: values.tags,
    visibility: values.visibility,
    questions: values.questions.map((question) => ({
      text: question.text,
      options: question.options,
      correctIndex: question.correctIndex,
      timeLimitSec: question.timeLimitSec,
      points: question.points,
    })),
  });
}

/** Map server validation paths ("questions.0.options.1") onto editor element ids. */
function mapServerPath(path: string): string | null {
  if (['title', 'description', 'category', 'tags', 'visibility'].includes(path)) return path;
  if (/^tags\.\d+$/.test(path)) return 'tags';
  if (path === 'questions') return 'questions';
  const match = /^questions\.(\d+)\.(.+)$/.exec(path);
  if (!match) return null;
  const [, index, rest] = match;
  switch (rest) {
    case 'text':
      return `q-${index}-text`;
    case 'correctIndex':
      return `q-${index}-correct`;
    case 'timeLimitSec':
      return `q-${index}-time`;
    case 'points':
      return `q-${index}-points`;
    default: {
      const optionMatch = /^options(?:\.(\d+))?$/.exec(rest);
      if (optionMatch) {
        return optionMatch[1] !== undefined
          ? `q-${index}-options-${optionMatch[1]}`
          : `q-${index}-options`;
      }
      return `q-${index}`;
    }
  }
}

function scrollToFirstError(errors: FieldErrors) {
  const firstKey = Object.keys(errors)[0];
  if (!firstKey) return;
  window.setTimeout(() => {
    const target =
      document.getElementById(firstKey) ??
      document.getElementById(firstKey.replace(/-options-\d+$/, '-options')) ??
      document.getElementById('quiz-editor-form');
    if (!target) return;
    target.scrollIntoView({ behavior: 'smooth', block: 'center' });
    if (target instanceof HTMLElement && target.tabIndex >= 0) {
      target.focus({ preventScroll: true });
    }
  }, 60);
}

/* ------------------------------ Question card ------------------------------ */

interface QuestionEditorProps {
  question: EditorQuestion;
  index: number;
  total: number;
  errors: FieldErrors;
  busy: boolean;
  onChange: (index: number, patch: Partial<EditorQuestion>) => void;
  onOptionChange: (index: number, optionIndex: number, value: string) => void;
  onAddOption: (index: number) => void;
  onRemoveOption: (index: number, optionIndex: number) => void;
  onMove: (index: number, direction: -1 | 1) => void;
  onRemove: (index: number) => void;
}

function QuestionEditor({
  question,
  index,
  total,
  errors,
  busy,
  onChange,
  onOptionChange,
  onAddOption,
  onRemoveOption,
  onMove,
  onRemove,
}: QuestionEditorProps) {
  const prefix = `q-${index}`;
  const textError = errors[`${prefix}-text`];
  const optionsError = errors[`${prefix}-options`];
  const correctError = errors[`${prefix}-correct`];
  const timeError = errors[`${prefix}-time`];
  const pointsError = errors[`${prefix}-points`];

  const pointsNumber = Number(question.points);
  const pointsValid =
    question.points.trim() !== '' &&
    Number.isInteger(pointsNumber) &&
    pointsNumber >= 1 &&
    pointsNumber <= 100_000;

  return (
    <li className="q-editor card">
      <header className="q-editor__head">
        <div className="q-editor__title">
          <span className="q-editor__num" aria-hidden="true">
            {index + 1}
          </span>
          <h3>Question {index + 1}</h3>
        </div>
        <div className="q-editor__tools">
          <button
            type="button"
            className="icon-btn icon-btn--sm"
            onClick={() => onMove(index, -1)}
            disabled={index === 0 || busy}
            aria-label={`Move question ${index + 1} up`}
            title="Move up"
          >
            <ArrowUp size={16} aria-hidden="true" />
          </button>
          <button
            type="button"
            className="icon-btn icon-btn--sm"
            onClick={() => onMove(index, 1)}
            disabled={index === total - 1 || busy}
            aria-label={`Move question ${index + 1} down`}
            title="Move down"
          >
            <ArrowDown size={16} aria-hidden="true" />
          </button>
          <button
            type="button"
            className="icon-btn icon-btn--sm icon-btn--danger"
            onClick={() => onRemove(index)}
            disabled={total <= 1 || busy}
            aria-label={`Remove question ${index + 1}`}
            title={total <= 1 ? 'A quiz needs at least one question' : 'Remove question'}
          >
            <Trash2 size={16} aria-hidden="true" />
          </button>
        </div>
      </header>

      <div className="q-editor__body">
        <div className="field">
          <div className="label-row">
            <label className="label" htmlFor={`${prefix}-text`}>
              Question text
            </label>
            <span className="char-count">{question.text.length}/300</span>
          </div>
          <textarea
            id={`${prefix}-text`}
            className={`textarea${textError ? ' has-error' : ''}`}
            rows={2}
            maxLength={300}
            placeholder="e.g. Which planet is the largest in our solar system?"
            value={question.text}
            onChange={(event) => onChange(index, { text: event.target.value })}
            aria-invalid={Boolean(textError)}
            disabled={busy}
            required
          />
          {textError && <p className="field-error">{textError}</p>}
        </div>

        <fieldset className="q-options" id={`${prefix}-options`} tabIndex={-1}>
          <legend className="label">
            Answer options
            <span className="label__hint">Tap the circle to mark the correct answer</span>
          </legend>
          <div className="q-options__list">
            {question.options.map((option, optionIndex) => {
              const inputId = `${prefix}-options-${optionIndex}`;
              const isCorrect = question.correctIndex === optionIndex;
              const optionError = errors[inputId];
              return (
                <div
                  key={optionIndex}
                  className={`q-option${isCorrect ? ' is-correct' : ''}${
                    optionError ? ' has-error' : ''
                  }`}
                >
                  <label
                    className="q-option__pick"
                    title={isCorrect ? 'Correct answer' : 'Mark as the correct answer'}
                  >
                    <input
                      type="radio"
                      name={`${prefix}-correct`}
                      checked={isCorrect}
                      onChange={() => onChange(index, { correctIndex: optionIndex })}
                      disabled={busy}
                      aria-label={`Mark option ${optionLetter(optionIndex)} as the correct answer`}
                    />
                    <span
                      className={`option-btn__letter option-letter--${optionIndex}`}
                      aria-hidden="true"
                    >
                      {optionLetter(optionIndex)}
                    </span>
                  </label>
                  <div className="q-option__field">
                    <input
                      id={inputId}
                      className={`input${optionError ? ' has-error' : ''}`}
                      type="text"
                      maxLength={200}
                      placeholder={`Option ${optionLetter(optionIndex)}`}
                      value={option}
                      onChange={(event) => onOptionChange(index, optionIndex, event.target.value)}
                      disabled={busy}
                      aria-invalid={Boolean(optionError)}
                      aria-describedby={optionError ? `${inputId}-error` : undefined}
                    />
                    {optionError && (
                      <p className="field-error" id={`${inputId}-error`}>
                        {optionError}
                      </p>
                    )}
                  </div>
                  <div className="q-option__side">
                    {isCorrect && <span className="q-option__badge">Correct</span>}
                    <button
                      type="button"
                      className="icon-btn icon-btn--sm"
                      onClick={() => onRemoveOption(index, optionIndex)}
                      disabled={question.options.length <= MIN_OPTIONS || busy}
                      aria-label={`Remove option ${optionLetter(optionIndex)}`}
                      title={
                        question.options.length <= MIN_OPTIONS
                          ? 'At least two options are required'
                          : 'Remove option'
                      }
                    >
                      <X size={15} aria-hidden="true" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="q-options__foot">
            {question.options.length < MAX_OPTIONS ? (
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => onAddOption(index)}
                disabled={busy}
              >
                <Plus size={15} aria-hidden="true" />
                Add option
              </button>
            ) : (
              <span className="hint">Maximum of {MAX_OPTIONS} options.</span>
            )}
            {optionsError && <p className="field-error">{optionsError}</p>}
            {correctError && (
              <p className="field-error" id={`${prefix}-correct`} tabIndex={-1}>
                {correctError}
              </p>
            )}
          </div>
        </fieldset>

        <div className="q-settings">
          <div className="field">
            <label className="label" htmlFor={`${prefix}-time`}>
              Time limit
            </label>
            <div className="input-suffix">
              <input
                id={`${prefix}-time`}
                className={`input${timeError ? ' has-error' : ''}`}
                type="number"
                inputMode="numeric"
                min={5}
                max={120}
                step={1}
                value={question.timeLimitSec}
                onChange={(event) => onChange(index, { timeLimitSec: event.target.value })}
                aria-invalid={Boolean(timeError)}
                disabled={busy}
              />
              <span>sec</span>
            </div>
            {timeError ? (
              <p className="field-error">{timeError}</p>
            ) : (
              <p className="hint">5–120 seconds per question.</p>
            )}
          </div>

          <div className="field">
            <label className="label" htmlFor={`${prefix}-points`}>
              Points
            </label>
            <div className="input-suffix">
              <input
                id={`${prefix}-points`}
                className={`input${pointsError ? ' has-error' : ''}`}
                type="number"
                inputMode="numeric"
                min={1}
                max={100000}
                step={50}
                value={question.points}
                onChange={(event) => onChange(index, { points: event.target.value })}
                aria-invalid={Boolean(pointsError)}
                disabled={busy}
              />
              <span>pts</span>
            </div>
            {pointsError ? (
              <p className="field-error">{pointsError}</p>
            ) : (
              <p className="hint">
                {pointsValid
                  ? `Fastest +${formatNumber(pointsNumber)}, slowest +${formatNumber(
                      Math.max(1, Math.round(pointsNumber / 2)),
                    )}.`
                  : '1–100,000 points.'}
              </p>
            )}
          </div>
        </div>
      </div>
    </li>
  );
}

/* --------------------------------- Page ---------------------------------- */

export function QuizEditorPage() {
  const { id } = useParams<{ id?: string }>();
  const isEdit = Boolean(id);
  const { user } = useAuth();
  const userId = user?.id ?? null;
  const toast = useToast();
  const navigate = useNavigate();

  useDocumentTitle(isEdit ? 'Edit quiz' : 'Create a quiz');

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState('');
  const [tags, setTags] = useState<string[]>([]);
  const [tagInput, setTagInput] = useState('');
  const [tagError, setTagError] = useState<string | null>(null);
  const [visibility, setVisibility] = useState<QuizVisibility>('private');
  const [questions, setQuestions] = useState<EditorQuestion[]>(() =>
    isEdit ? [] : [blankQuestion()],
  );

  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [serverDetails, setServerDetails] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);

  const [loading, setLoading] = useState(isEdit);
  const [loadError, setLoadError] = useState<unknown>(null);
  const [forbidden, setForbidden] = useState(false);
  const [loadRetry, setLoadRetry] = useState(0);

  const initialSnapshotRef = useRef<string | null>(null);
  const savedRef = useRef(false);
  const tagInputRef = useRef<HTMLInputElement>(null);

  // Edit mode: load the quiz and populate the form (owner only).
  useEffect(() => {
    if (!isEdit || !id) {
      setLoading(false);
      return;
    }
    let cancelled = false;
    setLoading(true);
    setLoadError(null);
    setForbidden(false);
    setFormError(null);
    setServerDetails([]);
    setErrors({});
    setTagError(null);
    quizzesApi
      .get(id)
      .then(({ quiz }) => {
        if (cancelled) return;
        if (quiz.owner !== userId) {
          setForbidden(true);
          return;
        }
        const loadedQuestions: EditorQuestion[] = quiz.questions.map((question) => ({
          key: nextQuestionKey(),
          text: question.text,
          options: [...question.options],
          correctIndex:
            typeof question.correctIndex === 'number' && question.correctIndex >= 0
              ? question.correctIndex
              : null,
          timeLimitSec: String(question.timeLimitSec),
          points: String(question.points),
        }));
        const loadedDescription = quiz.description ?? '';
        const loadedCategory = quiz.category ?? '';
        setTitle(quiz.title);
        setDescription(loadedDescription);
        setCategory(loadedCategory);
        setTags([...quiz.tags]);
        setTagInput('');
        setVisibility(quiz.visibility);
        setQuestions(loadedQuestions);
        initialSnapshotRef.current = snapshot({
          title: quiz.title,
          description: loadedDescription,
          category: loadedCategory,
          tags: [...quiz.tags],
          visibility: quiz.visibility,
          questions: loadedQuestions,
        });
      })
      .catch((error: unknown) => {
        if (!cancelled) setLoadError(error);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [isEdit, id, userId, loadRetry]);

  const currentSnapshot = useMemo(
    () => snapshot({ title, description, category, tags, visibility, questions }),
    [title, description, category, tags, visibility, questions],
  );

  const dirty = useMemo(() => {
    if (savedRef.current) return false;
    if (isEdit) {
      if (loading || loadError || forbidden || initialSnapshotRef.current === null) return false;
      return currentSnapshot !== initialSnapshotRef.current;
    }
    return (
      title.trim() !== '' ||
      description.trim() !== '' ||
      category.trim() !== '' ||
      tags.length > 0 ||
      tagInput.trim() !== '' ||
      questions.length > 1 ||
      questions.some(
        (question) =>
          question.text.trim() !== '' ||
          question.options.some((option) => option.trim() !== '') ||
          question.correctIndex !== null,
      )
    );
  }, [
    isEdit,
    loading,
    loadError,
    forbidden,
    currentSnapshot,
    title,
    description,
    category,
    tags,
    tagInput,
    questions,
  ]);

  // Warn before closing/reloading the tab with unsaved work.
  useEffect(() => {
    if (!dirty) return;
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [dirty]);

  const clearError = (key: string) => {
    setErrors((current) => {
      if (!(key in current)) return current;
      const next = { ...current };
      delete next[key];
      return next;
    });
  };

  const clearQuestionErrors = () => {
    setErrors((current) => {
      const next: FieldErrors = {};
      let changed = false;
      for (const [key, value] of Object.entries(current)) {
        if (key.startsWith('q-')) {
          changed = true;
          continue;
        }
        next[key] = value;
      }
      return changed ? next : current;
    });
  };

  /* ------------------------------ Tag helpers ------------------------------ */

  const addTags = (rawValues: string[]): boolean => {
    const next = [...tags];
    let error: string | null = null;
    for (const raw of rawValues) {
      const value = raw.trim().replace(/^#+/, '').trim();
      if (!value) continue;
      if (value.length > MAX_TAG_LENGTH) {
        error = `Tags must be ${MAX_TAG_LENGTH} characters or fewer.`;
        continue;
      }
      if (next.length >= MAX_TAGS) {
        error = `You can add up to ${MAX_TAGS} tags.`;
        break;
      }
      if (next.some((tag) => tag.toLowerCase() === value.toLowerCase())) continue;
      next.push(value);
    }
    setTags(next);
    setTagError(error);
    if (next.length > 0) clearError('tags');
    return error === null;
  };

  const handleTagInputChange = (value: string) => {
    if (value.includes(',')) {
      const parts = value.split(',');
      const remainder = parts.pop() ?? '';
      const ok = addTags(parts);
      setTagInput(ok ? remainder : '');
      return;
    }
    setTagInput(value);
    if (tagError) setTagError(null);
  };

  const commitTagInput = () => {
    if (!tagInput.trim()) return;
    const ok = addTags([tagInput]);
    if (ok) setTagInput('');
  };

  const handleTagKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter' || event.key === ',') {
      event.preventDefault();
      commitTagInput();
    } else if (event.key === 'Backspace' && tagInput === '' && tags.length > 0) {
      setTags((current) => current.slice(0, -1));
      setTagError(null);
    }
  };

  const removeTag = (value: string) => {
    setTags((current) => current.filter((tag) => tag !== value));
    setTagError(null);
  };

  /* --------------------------- Question helpers --------------------------- */

  const updateQuestion = (index: number, patch: Partial<EditorQuestion>) => {
    setQuestions((current) =>
      current.map((question, questionIndex) =>
        questionIndex === index ? { ...question, ...patch } : question,
      ),
    );
    clearQuestionErrors();
  };

  const changeOption = (index: number, optionIndex: number, value: string) => {
    setQuestions((current) =>
      current.map((question, questionIndex) =>
        questionIndex === index
          ? {
              ...question,
              options: question.options.map((option, oi) => (oi === optionIndex ? value : option)),
            }
          : question,
      ),
    );
    clearQuestionErrors();
  };

  const addOption = (index: number) => {
    setQuestions((current) =>
      current.map((question, questionIndex) =>
        questionIndex === index && question.options.length < MAX_OPTIONS
          ? { ...question, options: [...question.options, ''] }
          : question,
      ),
    );
    clearQuestionErrors();
  };

  const removeOption = (index: number, optionIndex: number) => {
    setQuestions((current) =>
      current.map((question, questionIndex) => {
        if (questionIndex !== index || question.options.length <= MIN_OPTIONS) return question;
        const options = question.options.filter((_, oi) => oi !== optionIndex);
        let correctIndex = question.correctIndex;
        if (correctIndex !== null) {
          if (correctIndex === optionIndex) correctIndex = null;
          else if (correctIndex > optionIndex) correctIndex -= 1;
        }
        return { ...question, options, correctIndex };
      }),
    );
    clearQuestionErrors();
  };

  const moveQuestion = (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= questions.length) return;
    setQuestions((current) => {
      const next = [...current];
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });
    clearQuestionErrors();
  };

  const removeQuestion = (index: number) => {
    if (questions.length <= 1) return;
    setQuestions((current) => current.filter((_, questionIndex) => questionIndex !== index));
    clearQuestionErrors();
  };

  const addQuestion = () => {
    if (questions.length >= MAX_QUESTIONS) return;
    setQuestions((current) => [...current, blankQuestion()]);
    clearError('questions');
  };

  /* -------------------------------- Submit -------------------------------- */

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (saving) return;

    const nextErrors: FieldErrors = {};
    setFormError(null);
    setServerDetails([]);

    const trimmedTitle = title.trim();
    if (!trimmedTitle) nextErrors.title = 'Title is required.';
    else if (trimmedTitle.length > 100) nextErrors.title = 'Title must be 100 characters or fewer.';

    const trimmedDescription = description.trim();
    if (trimmedDescription.length > 500) {
      nextErrors.description = 'Description must be 500 characters or fewer.';
    }

    const trimmedCategory = category.trim();
    if (trimmedCategory.length > 50) {
      nextErrors.category = 'Category must be 50 characters or fewer.';
    }

    // Fold any text still sitting in the tag box into the list.
    const finalTags = [...tags];
    const pendingTag = tagInput.trim().replace(/^#+/, '').trim();
    if (pendingTag) {
      if (pendingTag.length > MAX_TAG_LENGTH) {
        nextErrors.tags = `Tags must be ${MAX_TAG_LENGTH} characters or fewer.`;
      } else if (finalTags.length >= MAX_TAGS) {
        nextErrors.tags = `You can add up to ${MAX_TAGS} tags.`;
      } else if (!finalTags.some((tag) => tag.toLowerCase() === pendingTag.toLowerCase())) {
        finalTags.push(pendingTag);
      }
    }
    if (tagError && !nextErrors.tags) nextErrors.tags = tagError;
    if (finalTags.length > MAX_TAGS) nextErrors.tags = `You can add up to ${MAX_TAGS} tags.`;

    if (questions.length === 0) nextErrors.questions = 'Add at least one question.';
    else if (questions.length > MAX_QUESTIONS) {
      nextErrors.questions = `A quiz can have at most ${MAX_QUESTIONS} questions.`;
    }

    const parsedQuestions: QuestionInput[] = [];
    questions.forEach((question, index) => {
      const prefix = `q-${index}`;
      const text = question.text.trim();
      if (!text) nextErrors[`${prefix}-text`] = 'Question text is required.';
      else if (text.length > 300) {
        nextErrors[`${prefix}-text`] = 'Keep the question to 300 characters or fewer.';
      }

      if (question.options.length < MIN_OPTIONS) {
        nextErrors[`${prefix}-options`] = 'Add at least two options.';
      } else if (question.options.length > MAX_OPTIONS) {
        nextErrors[`${prefix}-options`] = 'A question can have at most four options.';
      }

      const options = question.options.map((option, optionIndex) => {
        const value = option.trim();
        if (!value) nextErrors[`${prefix}-options-${optionIndex}`] = 'Option text is required.';
        else if (value.length > 200) {
          nextErrors[`${prefix}-options-${optionIndex}`] =
            'Keep options to 200 characters or fewer.';
        }
        return value;
      });

      if (
        question.correctIndex === null ||
        question.correctIndex < 0 ||
        question.correctIndex >= question.options.length
      ) {
        nextErrors[`${prefix}-correct`] = 'Mark which option is the correct answer.';
      }

      const timeRaw = question.timeLimitSec.trim();
      const timeLimitSec = Number(timeRaw);
      if (!timeRaw) nextErrors[`${prefix}-time`] = 'Enter a time limit.';
      else if (!Number.isInteger(timeLimitSec) || timeLimitSec < 5 || timeLimitSec > 120) {
        nextErrors[`${prefix}-time`] = 'Use a whole number from 5 to 120 seconds.';
      }

      const pointsRaw = question.points.trim();
      const points = Number(pointsRaw);
      if (!pointsRaw) nextErrors[`${prefix}-points`] = 'Enter a points value.';
      else if (!Number.isInteger(points) || points < 1 || points > 100000) {
        nextErrors[`${prefix}-points`] = 'Use a whole number from 1 to 100,000.';
      }

      parsedQuestions.push({
        text,
        options,
        correctIndex: question.correctIndex ?? 0,
        timeLimitSec,
        points,
      });
    });

    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) {
      setFormError('Please fix the highlighted fields and try again.');
      scrollToFirstError(nextErrors);
      toast.error('Some fields still need attention.');
      return;
    }

    // No issues: fold the pending tag in (if there was one) before saving.
    if (pendingTag && !finalTags.includes(pendingTag)) {
      setTags(finalTags);
      setTagInput('');
    }

    setSaving(true);
    try {
      if (isEdit && id) {
        const payload: QuizUpdateInput = {
          title: trimmedTitle,
          description: trimmedDescription || null,
          category: trimmedCategory || null,
          tags: finalTags,
          visibility,
          questions: parsedQuestions,
        };
        const { quiz } = await quizzesApi.update(id, payload);
        savedRef.current = true;
        toast.success('Quiz saved.');
        navigate(`/quizzes/${quiz.id}`, { replace: true });
      } else {
        const payload: QuizInput = {
          title: trimmedTitle,
          visibility,
          questions: parsedQuestions,
          ...(trimmedDescription ? { description: trimmedDescription } : {}),
          ...(trimmedCategory ? { category: trimmedCategory } : {}),
          ...(finalTags.length > 0 ? { tags: finalTags } : {}),
        };
        const { quiz } = await quizzesApi.create(payload);
        savedRef.current = true;
        toast.success('Quiz created! You can host a live room right away.');
        navigate(`/quizzes/${quiz.id}`, { replace: true });
      }
    } catch (error) {
      if (isApiError(error) && error.code === 'VALIDATION_ERROR' && error.details?.length) {
        const mapped: FieldErrors = {};
        for (const detail of error.details) {
          const key = mapServerPath(detail.path);
          if (key && !mapped[key]) mapped[key] = detail.message;
        }
        if (Object.keys(mapped).length > 0) {
          setErrors((current) => ({ ...current, ...mapped }));
          scrollToFirstError(mapped);
        }
        setFormError('The server rejected some fields. Check the details below.');
      } else {
        setFormError(describeError(error));
      }
      setServerDetails(describeDetails(error));
      toast.error('Could not save the quiz. See the message above the form.');
    } finally {
      setSaving(false);
    }
  };

  /* -------------------------------- Render -------------------------------- */

  const backTo = isEdit && id ? `/quizzes/${id}` : '/quizzes/mine';

  if (isEdit && loading) {
    return (
      <div className="page container">
        <PageLoader label="Loading quiz…" />
      </div>
    );
  }

  if (isEdit && (forbidden || loadError)) {
    const notFound =
      !forbidden && isApiError(loadError) && (loadError.code === 'QUIZ_NOT_FOUND' || loadError.status === 404);
    return (
      <div className="page container editor">
        <div className="room-gate">
          <div className={`room-gate__card card room-gate__card--${notFound ? 'warning' : 'danger'}`}>
            <div className="room-gate__icon" aria-hidden="true">
              <AlertCircle size={28} />
            </div>
            <h1 className="room-gate__title">
              {forbidden
                ? 'You can only edit your own quizzes'
                : notFound
                  ? 'Quiz not found'
                  : 'Could not load this quiz'}
            </h1>
            <p className="room-gate__subtitle">
              {forbidden
                ? 'This quiz belongs to another player. Browse public quizzes to find one you can host.'
                : notFound
                  ? 'It may have been deleted, or it’s private and belongs to someone else.'
                  : describeError(loadError)}
            </p>
            <div className="room-gate__actions">
              <Link to="/quizzes/mine" className="btn btn-primary btn-lg">
                <ArrowLeft size={17} aria-hidden="true" />
                My quizzes
              </Link>
              {!forbidden && !notFound && (
                <button
                  type="button"
                  className="btn btn-secondary btn-lg"
                  onClick={() => setLoadRetry((value) => value + 1)}
                >
                  Try again
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="page container editor">
      <header className="page-head editor__head">
        <div>
          <Link to={backTo} className="breadcrumb">
            <ArrowLeft size={15} aria-hidden="true" />
            {isEdit ? 'Back to quiz' : 'My quizzes'}
          </Link>
          <p className="eyebrow">{isEdit ? 'Quiz builder' : 'New quiz'}</p>
          <h1 className="page-title">{isEdit ? 'Edit quiz' : 'Create a quiz'}</h1>
          <p className="page-subtitle">
            {isEdit
              ? 'Changes apply to new games only — rooms that are already running keep their question snapshot.'
              : 'Add the details and questions, then save. Hosting a live room takes one more click.'}
          </p>
        </div>
        <div className="editor__head-actions">
          <Link to={backTo} className="btn btn-ghost">
            Cancel
          </Link>
          <button
            type="submit"
            form="quiz-editor-form"
            className="btn btn-primary"
            disabled={saving || (isEdit && !dirty)}
          >
            {saving ? <Spinner size={16} /> : isEdit ? <Save size={16} aria-hidden="true" /> : <Plus size={16} aria-hidden="true" />}
            {saving ? 'Saving…' : isEdit ? 'Save changes' : 'Create quiz'}
          </button>
        </div>
      </header>

      <form id="quiz-editor-form" className="editor__form" onSubmit={handleSubmit} noValidate>
        {formError && (
          <Alert
            tone="error"
            title={formError}
            details={serverDetails}
            onDismiss={() => {
              setFormError(null);
              setServerDetails([]);
            }}
          />
        )}

        <section className="card editor-card" aria-labelledby="editor-details-title">
          <header className="card-head">
            <h2 id="editor-details-title">
              <FileText size={18} aria-hidden="true" />
              Quiz details
            </h2>
          </header>

          <div className="field">
            <div className="label-row">
              <label className="label" htmlFor="title">
                Title
              </label>
              <span className="char-count">{title.length}/100</span>
            </div>
            <input
              id="title"
              className={`input${errors.title ? ' has-error' : ''}`}
              type="text"
              maxLength={100}
              placeholder="e.g. Space Trivia: Planets & Moons"
              value={title}
              onChange={(event) => {
                setTitle(event.target.value);
                clearError('title');
              }}
              aria-invalid={Boolean(errors.title)}
              disabled={saving}
              required
            />
            {errors.title ? (
              <p className="field-error">{errors.title}</p>
            ) : (
              <p className="hint">A short, catchy name players will see in the lobby.</p>
            )}
          </div>

          <div className="field">
            <div className="label-row">
              <label className="label" htmlFor="description">
                Description <span className="label__optional">optional</span>
              </label>
              <span className="char-count">{description.length}/500</span>
            </div>
            <textarea
              id="description"
              className={`textarea${errors.description ? ' has-error' : ''}`}
              rows={3}
              maxLength={500}
              placeholder="What is this quiz about? Who is it for?"
              value={description}
              onChange={(event) => {
                setDescription(event.target.value);
                clearError('description');
              }}
              aria-invalid={Boolean(errors.description)}
              disabled={saving}
            />
            {errors.description && <p className="field-error">{errors.description}</p>}
          </div>

          <div className="form-grid">
            <div className="field">
              <label className="label" htmlFor="category">
                Category <span className="label__optional">optional</span>
              </label>
              <input
                id="category"
                className={`input${errors.category ? ' has-error' : ''}`}
                type="text"
                maxLength={50}
                placeholder="e.g. Science"
                list="category-suggestions"
                value={category}
                onChange={(event) => {
                  setCategory(event.target.value);
                  clearError('category');
                }}
                aria-invalid={Boolean(errors.category)}
                disabled={saving}
              />
              <datalist id="category-suggestions">
                {CATEGORY_SUGGESTIONS.map((item) => (
                  <option key={item} value={item} />
                ))}
              </datalist>
              {errors.category ? (
                <p className="field-error">{errors.category}</p>
              ) : (
                <p className="hint">Helps players find it in Discover.</p>
              )}
            </div>

            <div className="field">
              <label className="label" htmlFor="tags">
                Tags <span className="label__optional">optional · up to {MAX_TAGS}</span>
              </label>
              <div className={`tag-input${errors.tags || tagError ? ' has-error' : ''}`}>
                {tags.map((tag) => (
                  <span key={tag} className="tag-chip">
                    #{tag}
                    <button
                      type="button"
                      onClick={() => removeTag(tag)}
                      aria-label={`Remove tag ${tag}`}
                      disabled={saving}
                    >
                      <X size={13} aria-hidden="true" />
                    </button>
                  </span>
                ))}
                <input
                  ref={tagInputRef}
                  id="tags"
                  className="tag-input__field"
                  type="text"
                  placeholder={tags.length === 0 ? 'e.g. space, planets' : 'Add another…'}
                  value={tagInput}
                  onChange={(event) => handleTagInputChange(event.target.value)}
                  onKeyDown={handleTagKeyDown}
                  onBlur={commitTagInput}
                  disabled={saving || tags.length >= MAX_TAGS}
                  maxLength={60}
                  aria-invalid={Boolean(errors.tags || tagError)}
                />
              </div>
              {errors.tags || tagError ? (
                <p className="field-error">{errors.tags ?? tagError}</p>
              ) : (
                <p className="hint">
                  Press Enter or comma to add. Leave the box empty if you don’t need tags.
                </p>
              )}
            </div>
          </div>

          <fieldset className="visibility-fieldset">
            <legend className="label">Who can see and host this quiz?</legend>
            <div className="visibility-options">
              <label className={`visibility-option${visibility === 'private' ? ' is-active' : ''}`}>
                <input
                  type="radio"
                  name="visibility"
                  value="private"
                  checked={visibility === 'private'}
                  onChange={() => setVisibility('private')}
                  disabled={saving}
                />
                <span className="visibility-option__icon" aria-hidden="true">
                  <Lock size={18} />
                </span>
                <span className="visibility-option__copy">
                  <strong>
                    Private <Badge tone="neutral">Just me</Badge>
                  </strong>
                  <span>Only you can see, edit and host it. Great for a quiz night with friends.</span>
                </span>
              </label>
              <label className={`visibility-option${visibility === 'public' ? ' is-active' : ''}`}>
                <input
                  type="radio"
                  name="visibility"
                  value="public"
                  checked={visibility === 'public'}
                  onChange={() => setVisibility('public')}
                  disabled={saving}
                />
                <span className="visibility-option__icon" aria-hidden="true">
                  <Globe size={18} />
                </span>
                <span className="visibility-option__copy">
                  <strong>
                    Public <Badge tone="success">Community</Badge>
                  </strong>
                  <span>Listed in Discover for everyone to browse and host — answers stay hidden.</span>
                </span>
              </label>
            </div>
          </fieldset>
        </section>

        <section className="editor-questions" id="questions" aria-labelledby="editor-questions-title">
          <div className="editor-questions__head">
            <div>
              <p className="eyebrow">Questions</p>
              <h2 className="section__title" id="editor-questions-title">
                <ListChecks size={22} aria-hidden="true" />
                {questions.length} {questions.length === 1 ? 'question' : 'questions'}
                <span className="muted"> · 1–{MAX_QUESTIONS} allowed</span>
              </h2>
            </div>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={addQuestion}
              disabled={saving || questions.length >= MAX_QUESTIONS}
            >
              <Plus size={16} aria-hidden="true" />
              Add question
            </button>
          </div>
          {errors.questions && (
            <p className="field-error" role="alert">
              {errors.questions}
            </p>
          )}

          <ol className="editor-questions__list">
            {questions.map((question, index) => (
              <QuestionEditor
                key={question.key}
                question={question}
                index={index}
                total={questions.length}
                errors={errors}
                busy={saving}
                onChange={updateQuestion}
                onOptionChange={changeOption}
                onAddOption={addOption}
                onRemoveOption={removeOption}
                onMove={moveQuestion}
                onRemove={removeQuestion}
              />
            ))}
          </ol>

          <button
            type="button"
            className="btn btn-secondary btn-lg add-question-btn"
            onClick={addQuestion}
            disabled={saving || questions.length >= MAX_QUESTIONS}
          >
            <Plus size={18} aria-hidden="true" />
            Add another question
          </button>
          {questions.length >= MAX_QUESTIONS && (
            <p className="hint add-question-btn__hint">
              {MAX_QUESTIONS} questions is the maximum for one quiz.
            </p>
          )}
        </section>

        <div className="card editor__footer">
          <p className="hint">
            {isEdit
              ? dirty
                ? 'You have unsaved changes.'
                : 'No changes yet — edit a field to enable saving.'
              : dirty
                ? 'Looking good. Save the quiz whenever you’re ready.'
                : 'Fill in a title and at least one question to get started.'}
          </p>
          <div className="editor__footer-actions">
            <Link to={backTo} className="btn btn-ghost">
              Cancel
            </Link>
            <button
              type="submit"
              className="btn btn-primary btn-lg"
              disabled={saving || (isEdit && !dirty)}
            >
              {saving ? (
                <Spinner size={18} />
              ) : isEdit ? (
                <Save size={17} aria-hidden="true" />
              ) : (
                <Plus size={17} aria-hidden="true" />
              )}
              {saving ? 'Saving…' : isEdit ? 'Save changes' : 'Create quiz'}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
