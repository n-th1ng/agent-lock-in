/**
 * Agent Lock-In: Quiz Engine + Token System
 * Simpler focused approach: 10 questions, token generation
 */

const crypto = require('crypto');

// ============================================================
// TOKEN GENERATION
// ============================================================

function generateUsernameToken() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const seg = () => Array.from({length: 4}, () => chars[Math.floor(Math.random() * chars.length)]).join('');
  return `${seg()}-${seg()}-${seg()}`;
}

function encodePasswordToken(profile) {
  // VARK-EDU-INT-META-STUDY-TIME
  // V=visual/auditory/readwrite/kinesthetic
  // EDU=system+year e.g. IG4, AL3, IB2, DS6
  // INT=intelligence primary+secondary e.g. L, CS, AR
  // META=H/M/L
  // STUDY=solo/group/mixed
  // TIME=morning/afternoon/evening/night
  const vark = profile.vark_primary;
  const eduSys = profile.education_system.substring(0, 2).toUpperCase();
  const eduYear = profile.education_year;
  const int = (profile.intelligence_primary || 'X') + (profile.intelligence_secondary || '');
  const meta = profile.meta_cognition;
  const study = profile.study_mode.substring(0, 2).toUpperCase();
  const time = profile.best_study_time.substring(0, 1).toUpperCase();
  return `${vark}-${eduSys}${eduYear}-${int}-${meta}-${study}-${time}`;
}

function decodePasswordToken(token) {
  const [vark, edu, int, meta, study, time] = token.split('-');
  return {
    vark_primary: vark,
    education_system: edu.substring(0, 2) === 'IG' ? 'IGCSE' :
                      edu.substring(0, 2) === 'AL' ? 'ALEVEL' :
                      edu.substring(0, 2) === 'IB' ? 'IB' :
                      edu.substring(0, 2) === 'DS' ? 'DSE' :
                      edu.substring(0, 2) === 'AP' ? 'AP' : edu.substring(0, 2),
    education_year: parseInt(edu.substring(2)),
    intelligence_primary: int.substring(0, 1),
    intelligence_secondary: int.substring(1, 2) || null,
    meta_cognition: meta,
    study_mode: study === 'SO' ? 'solo' : study === 'GP' ? 'group' : 'mixed',
    best_study_time: time === 'M' ? 'morning' : time === 'A' ? 'afternoon' : time === 'E' ? 'evening' : 'night'
  };
}

// ============================================================
// QUIZ QUESTIONS (10 questions)
// ============================================================

const QUIZ = {
  // Stage 1: VARK (4 questions)
  vark: [
    {
      id: 'vark_1',
      question: 'You need to learn how a circuit works. What do you do first?',
      options: [
        { label: 'A', text: 'Watch a YouTube video of it working', vark: 'V' },
        { label: 'B', text: 'Listen to someone explain it while you watch', vark: 'A' },
        { label: 'C', text: 'Read a diagram and the textbook description', vark: 'R' },
        { label: 'D', text: 'Get the parts and build it yourself to see', vark: 'K' }
      ]
    },
    {
      id: 'vark_2',
      question: 'You\'re studying the French Revolution for a test. Which feels most natural?',
      options: [
        { label: 'A', text: 'Watch a documentary or timeline video', vark: 'V' },
        { label: 'B', text: 'Listen to a podcast or lecture about it', vark: 'A' },
        { label: 'C', text: 'Read a detailed chapter and take notes', vark: 'R' },
        { label: 'D', text: 'Make flashcards and physically act out events', vark: 'K' }
      ]
    },
    {
      id: 'vark_3',
      question: 'Your teacher puts a complicated diagram on the board. What\'s most useful?',
      options: [
        { label: 'A', text: 'A short video of the process in action', vark: 'V' },
        { label: 'B', text: 'A verbal explanation from the teacher', vark: 'A' },
        { label: 'C', text: 'The written labels and a textbook to read', vark: 'R' },
        { label: 'D', text: 'Tracing it out on paper yourself while reading', vark: 'K' }
      ]
    },
    {
      id: 'vark_4',
      question: 'You need to memorize the periodic table elements. What works best?',
      options: [
        { label: 'A', text: 'Color-coded periodic table poster on the wall', vark: 'V' },
        { label: 'B', text: 'Listening to element names in a song or chant', vark: 'A' },
        { label: 'C', text: 'Writing them out repeatedly in a notebook', vark: 'R' },
        { label: 'D', text: 'Using physical flashcards and testing yourself', vark: 'K' }
      ]
    }
  ],

  // Stage 2: Education System (2 questions)
  education: [
    {
      id: 'edu_1',
      question: 'Which exam system are you currently in?',
      options: [
        { label: 'A', text: 'IGCSE (Cambridge International)', edu: 'IG' },
        { label: 'B', text: 'A-Level', edu: 'AL' },
        { label: 'C', text: 'IB Diploma', edu: 'IB' },
        { label: 'D', text: 'HKDSE (Hong Kong)', edu: 'DS' },
        { label: 'E', text: 'AP (US/International)', edu: 'AP' },
        { label: 'F', text: 'GCSE (UK only)', edu: 'GC' },
        { label: 'G', text: 'Other / Don\'t know yet', edu: 'OT' }
      ]
    },
    {
      id: 'edu_2',
      question: 'What year/grade are you in?',
      options: [
        { label: 'A', text: 'Year 10 / Grade 10 (approximately)', year: 10 },
        { label: 'B', text: 'Year 11 / Grade 11 (approximately)', year: 11 },
        { label: 'C', text: 'Year 12 / Grade 12 (approximately)', year: 12 },
        { label: 'D', text: 'Year 13 / Grade 13 (approximately)', year: 13 },
        { label: 'E', text: 'Other / Different system', year: 0 }
      ]
    }
  ],

  // Stage 3: Multiple Intelligences (2 questions)
  intelligences: [
    {
      id: 'int_1',
      question: 'In a group project, what\'s your natural role?',
      options: [
        { label: 'A', text: 'Organizing the tasks and making sure we stay on schedule', int: 'L' },  // Logical
        { label: 'B', text: 'Coming up with the creative ideas and big-picture vision', int: 'C' }, // Creative
        { label: 'C', text: 'Making sure everyone\'s voice is heard and we communicate well', int: 'S' }, // Social
        { label: 'D', text: 'Designing the presentation and making it look professional', int: 'AR' }, // Artistic
        { label: 'E', text: 'Running the calculations and double-checking our work', int: 'E' }  // Executive/Detail
      ]
    },
    {
      id: 'int_2',
      question: 'When you encounter a problem you can\'t solve, what\'s your first instinct?',
      options: [
        { label: 'A', text: 'Draw a diagram or map it out visually', int: 'V' },  // Visual/Spatial (not in Gardner but close)
        { label: 'B', text: 'Talk it through with someone or think out loud', int: 'S' }, // Social
        { label: 'C', text: 'Write down everything I know and work through it step by step', int: 'L' }, // Logical-Mathematical
        { label: 'D', text: 'Try to physically test different approaches until something works', int: 'K' } // Kinesthetic
      ]
    }
  ],

  // Stage 4: Meta-cognition (1 question)
  metacog: [
    {
      id: 'meta_1',
      question: 'When you fail or do badly on a test, what do you usually do first?',
      options: [
        { label: 'A', text: 'Blame the teacher, the question, or bad luck', meta: 'L' },  // Low meta-cognition
        { label: 'B', text: 'Move on and hope the next one goes better', meta: 'L' },
        { label: 'C', text: 'Look at what went wrong and figure out what to change', meta: 'M' }, // Medium
        { label: 'D', text: 'Deeply analyze every mistake and adjust my study approach accordingly', meta: 'H' } // High
      ]
    }
  ],

  // Stage 5: Study Preferences (1 question)
  study_prefs: [
    {
      id: 'study_1',
      question: 'When and how do you study best?',
      options: [
        { label: 'A', text: 'Morning sessions, alone, in short focused blocks', time: 'M', mode: 'SO' },
        { label: 'B', text: 'Late night, alone, for long periods with music', time: 'N', mode: 'SO' },
        { label: 'C', text: 'Afternoon with a study group or friend', time: 'A', mode: 'GP' },
        { label: 'D', text: 'Whenever I feel like it, no set schedule, but get it done', time: 'X', mode: 'MX' }
      ]
    }
  ]
};

function getQuizStage(stage) {
  const stages = {
    'vark': { questions: QUIZ.vark, next: 'education', name: 'Learning Style' },
    'education': { questions: QUIZ.education, next: 'intelligences', name: 'Education Background' },
    'intelligences': { questions: QUIZ.intelligences, next: 'metacog', name: 'How You Think' },
    'metacog': { questions: QUIZ.metacog, next: 'study_prefs', name: 'Self-Awareness' },
    'study_prefs': { questions: QUIZ.study_prefs, next: 'complete', name: 'Study Habits' }
  };
  return stages[stage];
}

function buildProfileFromAnswers(answers) {
  // VARK tally
  const varkTally = { V: 0, A: 0, R: 0, K: 0 };
  answers.filter(a => a.vark).forEach(a => varkTally[a.vark]++);
  const varkPrimary = Object.entries(varkTally).sort((a, b) => b[1] - a[1])[0][0];

  // Intelligence
  const intAnswers = answers.filter(a => a.int);
  const intCounts = {};
  intAnswers.forEach(a => { intCounts[a.int] = (intCounts[a.int] || 0) + 1; });
  const sortedInt = Object.entries(intCounts).sort((a, b) => b[1] - a[1]);
  const intPrimary = sortedInt[0]?.[0] || 'L';
  const intSecondary = sortedInt[1]?.[0] || null;

  // Meta
  const metaAnswers = answers.filter(a => a.meta);
  const meta = metaAnswers[metaAnswers.length - 1]?.meta || 'M';

  // Education
  const eduAnswers = answers.filter(a => a.edu);
  const eduSystem = eduAnswers[0]?.edu || 'OT';
  const eduYear = answers.filter(a => a.year)[0]?.year || 10;

  // Study prefs
  const studyAnswers = answers.filter(a => a.time || a.mode);
  const studyAnswer = studyAnswers[studyAnswers.length - 1] || { time: 'A', mode: 'SO' };

  return {
    vark_primary: varkPrimary,
    vark_secondary: null,
    education_system: eduSystem,
    education_year: eduYear,
    intelligence_primary: intPrimary,
    intelligence_secondary: intSecondary,
    meta_cognition: meta,
    study_mode: studyAnswer.mode || 'SO',
    best_study_time: studyAnswer.time || 'A'
  };
}

module.exports = {
  generateUsernameToken,
  encodePasswordToken,
  decodePasswordToken,
  QUIZ,
  getQuizStage,
  buildProfileFromAnswers
};