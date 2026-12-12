import { applyMimoScaffolding } from '../../lib/mimoScaffold';
import type { CourseId, Lesson } from '../../types/course';
import { AI_LESSONS } from './aiLessons';
import { BACKEND_LESSONS, MOBILE_LESSONS } from './backendAndMobileLessons';
import { BUGHUNT_LESSONS } from './bughuntLessons';
import { DEVTOOLS_LESSONS, WEB_LESSONS } from './devtoolsAndWebLessons';
import { JS_LESSONS, REACT_LESSONS } from './jsAndReactLessons';
import { PROJECTS_LESSONS } from './projectsLessons';
import { PYTHON_LESSONS } from './pythonLessons';

const ENHANCED_PYTHON = PYTHON_LESSONS.map(applyMimoScaffolding);
const ENHANCED_DEVTOOLS = DEVTOOLS_LESSONS.map(applyMimoScaffolding);
const ENHANCED_WEB = WEB_LESSONS.map(applyMimoScaffolding);
const ENHANCED_JS = JS_LESSONS.map(applyMimoScaffolding);
const ENHANCED_REACT = REACT_LESSONS.map(applyMimoScaffolding);
const ENHANCED_BACKEND = BACKEND_LESSONS.map(applyMimoScaffolding);
const ENHANCED_MOBILE = MOBILE_LESSONS.map(applyMimoScaffolding);
const ENHANCED_AI = AI_LESSONS.map(applyMimoScaffolding);
const ENHANCED_BUGHUNT = BUGHUNT_LESSONS.map(applyMimoScaffolding);
const ENHANCED_PROJECTS = PROJECTS_LESSONS.map(applyMimoScaffolding);

export const ALL_LESSONS: Lesson[] = [
  ...ENHANCED_PYTHON,
  ...ENHANCED_DEVTOOLS,
  ...ENHANCED_WEB,
  ...ENHANCED_JS,
  ...ENHANCED_REACT,
  ...ENHANCED_BACKEND,
  ...ENHANCED_MOBILE,
  ...ENHANCED_AI,
  ...ENHANCED_BUGHUNT,
  ...ENHANCED_PROJECTS,
];

export const LESSON_MAP: Record<string, Lesson> = ALL_LESSONS.reduce(
  (acc, lesson) => {
    acc[lesson.id] = lesson;
    return acc;
  },
  {} as Record<string, Lesson>,
);

export const LESSONS_BY_COURSE: Record<CourseId, Lesson[]> = {
  python: ENHANCED_PYTHON,
  devtools: ENHANCED_DEVTOOLS,
  web: ENHANCED_WEB,
  js: ENHANCED_JS,
  react: ENHANCED_REACT,
  backend: ENHANCED_BACKEND,
  mobile: ENHANCED_MOBILE,
  ai: ENHANCED_AI,
  bughunt: ENHANCED_BUGHUNT,
  projects: ENHANCED_PROJECTS,
};
