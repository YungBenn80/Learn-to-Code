import type { CourseId, Lesson } from '../../types/course';
import { AI_LESSONS } from './aiLessons';
import { BACKEND_LESSONS, MOBILE_LESSONS } from './backendAndMobileLessons';
import { BUGHUNT_LESSONS } from './bughuntLessons';
import { DEVTOOLS_LESSONS, WEB_LESSONS } from './devtoolsAndWebLessons';
import { JS_LESSONS, REACT_LESSONS } from './jsAndReactLessons';
import { PROJECTS_LESSONS } from './projectsLessons';
import { PYTHON_LESSONS } from './pythonLessons';

export const ALL_LESSONS: Lesson[] = [
  ...PYTHON_LESSONS,
  ...DEVTOOLS_LESSONS,
  ...WEB_LESSONS,
  ...JS_LESSONS,
  ...REACT_LESSONS,
  ...BACKEND_LESSONS,
  ...MOBILE_LESSONS,
  ...AI_LESSONS,
  ...BUGHUNT_LESSONS,
  ...PROJECTS_LESSONS,
];

export const LESSON_MAP: Record<string, Lesson> = ALL_LESSONS.reduce(
  (acc, lesson) => {
    acc[lesson.id] = lesson;
    return acc;
  },
  {} as Record<string, Lesson>,
);

export const LESSONS_BY_COURSE: Record<CourseId, Lesson[]> = {
  python: PYTHON_LESSONS,
  devtools: DEVTOOLS_LESSONS,
  web: WEB_LESSONS,
  js: JS_LESSONS,
  react: REACT_LESSONS,
  backend: BACKEND_LESSONS,
  mobile: MOBILE_LESSONS,
  ai: AI_LESSONS,
  bughunt: BUGHUNT_LESSONS,
  projects: PROJECTS_LESSONS,
};
