/**
 * Notion Education Systems Setup
 * Creates the Education Systems database in Notion and populates it
 * with data from the research on IGCSE, A-Level, IB, HKDSE, AP, SAT
 */

const { Client } = require('@notionhq/client');
const crypto = require('crypto');

// Load env
require('dotenv').config({ path: require('path').join(__dirname, '..', '.env') });

const notion = new Client({ auth: process.env.NOTION_API_KEY });

const EDUCATION_SYSTEMS = [
  // ============================================================
  // IGCSE
  // ============================================================
  {
    code: 'IGCSE',
    name: 'International General Certificate of Secondary Education',
    region: 'Global (UK base)',
    stages: ['Year 10 (Age 14-15)', 'Year 11 (Age 15-16)'],
    grading_scale: '9-1 (modern) or A*-G (legacy)',
    grading_description: JSON.stringify({
      '9-1': {
        '9': 'Top 5% of cohort, above old A*',
        '8': 'Between A* and A',
        '7': 'Equivalent to old A',
        '6': 'High B',
        '5': 'Low B / strong C',
        '4': 'Standard pass, equivalent to C',
        '3': 'D',
        '2': 'E/F',
        '1': 'G',
        'U': 'Ungraded'
      },
      'A*-G': {
        'A*': 'Exceptional performance',
        'A': 'Excellent',
        'B': 'Good',
        'C': 'Standard pass',
        'D': 'Below average',
        'E': 'Lowest acceptable pass',
        'F': 'Fail',
        'G': 'Fail'
      }
    }),
    exam_structure: JSON.stringify({
      boards: ['CAIE (Cambridge)', 'Edexcel (Pearson)', 'Oxford AQA'],
      sessions: ['June', 'November', 'March (some subjects, CAIE)'],
      tiers: {
        'CAIE': { core: 'C-G / 5-1', extended: 'A*-E / 9-3' },
        'Edexcel': { foundation: '5-1', higher: '9-4' },
        'Oxford AQA': { foundation: '5-1', higher: '9-4' }
      },
      popular_subjects: [
        'Mathematics (0580/0980)', 'English Language (0500)', 'Biology (0610)',
        'Chemistry (0620)', 'Physics (0625)', 'Economics (0450)',
        'Business Studies (0450)', 'History (0470)', 'Computer Science (0478)',
        'Geography (0460)', 'English Literature (0475)'
      ],
      paper_weightings: {
        'Mathematics': { 'Paper 1/2 (short answer)': '35%', 'Paper 3/4 (structured)': '65%' },
        'English Language': { 'Paper 1 Reading': '50%', 'Paper 2 Writing': '50%' },
        'Sciences': { 'Paper 1 (MCQ)': '30%', 'Paper 2/4 (Theory)': '50%', 'Paper 3/5 (Practical)': '20%' }
      },
      coursework: 'Limited - most subjects exam-only. Art, Design, ICT have optional coursework.',
      speaking_assessment: 'Required for language subjects, internally assessed and externally moderated.'
    }),
    syllabus_weightings: JSON.stringify({
      'Mathematics': {
        'algebra': 0.25, 'geometry': 0.20, 'statistics': 0.15,
        'calculus_intro': 0.15, 'number': 0.15, 'functions': 0.10
      },
      'Biology': {
        'cell_biology': 0.15, 'human_physiology': 0.20, 'ecology': 0.15,
        'biochemistry': 0.15, 'genetics': 0.15, 'evolution': 0.10, 'practical': 0.10
      },
      'Chemistry': {
        'atomic_structure': 0.10, 'chemical_bonding': 0.15, 'stoichiometry': 0.15,
        'energetics': 0.10, 'kinetics': 0.10, 'equilibrium': 0.10,
        'acids_bases': 0.10, 'organic': 0.15, 'practical': 0.05
      },
      'Physics': {
        'mechanics': 0.20, 'waves': 0.15, 'electricity': 0.20,
        'thermal': 0.10, 'nuclear': 0.05, 'space_physics': 0.05,
        'practical_skills': 0.15, 'mathematical_skills': 0.10
      },
      'Economics': {
        'basic_economic_concepts': 0.15, 'microeconomics': 0.25,
        'macroeconomics': 0.25, 'international_trade': 0.15,
        'development': 0.10, 'data_response': 0.10
      }
    }),
    key_dates: JSON.stringify({
      'June 2025 session': { booking_deadline: '2025-03-01', exam_period: '2025-05-15 to 2025-06-15', results: '2025-08-15' },
      'November 2025 session': { booking_deadline: '2025-09-01', exam_period: '2025-10-15 to 2025-11-15', results: '2026-01-15' },
      'March 2025 session (CAIE only)': { booking_deadline: '2024-12-01', exam_period: '2025-02-15 to 2025-03-15', results: '2025-05-15' }
    }),
    common_difficulties: JSON.stringify([
      'Mathematics: vectors, circle theorems, conditional probability, functions and graph transformations',
      'English Language: summary writing (conciseness), writer\'s effect analysis (precise terminology), directed writing (appropriate voice/register)',
      'Sciences: applying knowledge to unfamiliar contexts, extended response questions, practical-based questions without lab access',
      'Chemistry: balancing equations, organic chemistry reaction mechanisms',
      'Physics: electricity (circuits), moments, nuclear physics',
      'Biology: genetics (Punnett squares, inheritance), homeostasis, ecology data interpretation',
      'History: source evaluation (provenance, reliability, utility), breadth of content coverage, timed essay writing',
      'Economics: case study application, evaluation and balanced judgment, mathematical elements (break-even, ratios)'
    ]),
    difficulty_ranking: JSON.stringify({
      'Mathematics': 8,
      'English Language': 7,
      'Biology': 6,
      'Chemistry': 7,
      'Physics': 7,
      'History': 6,
      'Economics': 6,
      'Computer Science': 7,
      'Geography': 5
    }),
    university_equivalence: JSON.stringify({
      'to_Alevel': 'IGCSE Year 11 = A-Level Year 12 starting point',
      'to_IB_MYP': 'IGCSE = IB MYP completion standard',
      'to_HKDSE': 'IGCSE comparable to HK Form 4-5 level',
      'to_AP': 'IGCSE Year 11 ≈ AP preparation level, some subjects like AP World History difficulty'
    })
  },

  // ============================================================
  // A-LEVEL
  // ============================================================
  {
    code: 'ALEVEL',
    name: 'Advanced Level',
    region: 'UK, HK, Singapore, Global',
    stages: ['AS Level (Year 12, Age 16-17)', 'A2 Level (Year 13, Age 17-18)'],
    grading_scale: 'A*-E',
    grading_description: JSON.stringify({
      'A*': 'Exceptional performance across entire course, especially A2 papers',
      'A': 'Excellent performance',
      'B': 'Good performance',
      'C': 'Competent',
      'D': 'Below average but pass',
      'E': 'Minimum pass',
      'U': 'Ungraded'
    }),
    exam_structure: JSON.stringify({
      boards: {
        'UK_domestic': ['AQA', 'Edexcel (Pearson)', 'OCR', 'WJEC/Eduqas'],
        'International': ['CAIE (Cambridge International)', 'Edexcel International (IAL)', 'Oxford AQA International']
      },
      structure: {
        'UK_linear': 'All exams at end of 2 years. No resitting units. AS is standalone.',
        'CAIE_international': 'AS in Year 12 (50% weighting) + A2 in Year 13. Linear.',
        'Edexcel_IAL': 'Modular - units can be sat throughout and retaken.'
      },
      sessions: {
        'UK': 'June only',
        'CAIE': 'June + November',
        'Edexcel_IAL': 'January + June'
      },
      popular_subjects: [
        'Mathematics', 'Further Mathematics', 'Biology', 'Chemistry', 'Physics',
        'English Literature', 'History', 'Geography', 'Economics', 'Psychology',
        'Business', 'Computer Science', 'Modern Languages'
      ],
      assessment_by_subject: {
        'Mathematics': { 'Pure 1': '33%', 'Pure 2': '33%', 'Applied (Stats/Mechanics)': '33%', 'hours': '3 × 2hr papers' },
        'Biology': { 'Paper 1': '35% 2hr', 'Paper 2': '35% 2hr', 'Paper 3': '30% 2hr', 'practical_endorsement': 'pass/fail separate' },
        'Chemistry': { 'Paper 1': '35%', 'Paper 2': '35%', 'Paper 3': '30%', 'practical_endorsement': 'pass/fail separate' },
        'Physics': { 'Paper 1': '34%', 'Paper 2': '34%', 'Paper 3': '32%', 'practical_endorsement': 'pass/fail separate' },
        'History': { 'Paper 1': '40% 2.5hr', 'Paper 2': '40% 2.5hr', 'NEA': '20% 3000-3500 words' },
        'Economics': { 'Paper 1': '35%', 'Paper 2': '35%', 'Paper 3': '30%' }
      },
      facilitating_subjects: 'Mathematics, Further Maths, English Literature, Physics, Biology, Chemistry, Geography, History, Modern Languages - valued by Russell Group universities'
    }),
    syllabus_weightings: JSON.stringify({
      'Mathematics': {
        'pure_algebra': 0.20, 'calculus': 0.20, 'trigonometry': 0.10,
        'statistics': 0.15, 'mechanics': 0.15, 'further_pure': 0.20
      },
      'Biology': {
        'biological_molecules': 0.10, 'cells': 0.10, 'organisms': 0.15,
        'energy_transfer': 0.10, 'genetics': 0.15, 'evolution': 0.10,
        'ecology': 0.10, 'control': 0.10, 'practical': 0.10
      },
      'Chemistry': {
        'physical': 0.30, 'inorganic': 0.25, 'organic': 0.30, 'practical': 0.15
      },
      'Physics': {
        'mechanics': 0.20, 'materials': 0.10, 'waves': 0.15,
        'electricity': 0.15, 'thermal': 0.10, 'nuclear': 0.10,
        'fields': 0.10, 'practical': 0.10
      },
      'Economics': {
        'microeconomics': 0.35, 'macroeconomics': 0.35, 'data_response': 0.15, 'essay': 0.15
      }
    }),
    key_dates: JSON.stringify({
      'June 2025': { exam_period: '2025-05-15 to 2025-06-30', results: '2025-08-14', remark_closes: '2025-09-15' },
      'November 2025 (CAIE)': { exam_period: '2025-10-15 to 2025-11-15', results: '2026-01-15' },
      'January 2026 (Edexcel IAL)': { exam_period: '2026-01-05 to 2026-01-20', results: '2026-03-15' }
    }),
    common_difficulties: JSON.stringify([
      'Further Mathematics: massive volume, abstract conceptual demands, proof-based content',
      'Mathematics: calculus techniques, differential equations, complex numbers, vectors in 3D',
      'Physics: mathematical rigour, applying physics to novel contexts, wave interference and diffraction',
      'Chemistry: organic synthesis mechanisms,Rate of reaction calculations, equilibrium shifts',
      'Biology: volume of content, application to unfamiliar contexts, statistical analysis in data questions',
      'History: extended essay writing under timed conditions, source analysis with provenance evaluation',
      'English Literature: sophisticated literary analysis, comparative essays across texts, precise use of critical terminology',
      'Economics: mathematical elements (practical endorsement, elasticity, multiplier), evaluation and balanced argument',
      'Languages: combination of reading, writing, listening, speaking, grammar, cultural knowledge'
    ]),
    difficulty_ranking: JSON.stringify({
      'Further Mathematics': 10,
      'Mathematics': 9,
      'Physics': 8,
      'Chemistry': 8,
      'Modern Foreign Languages': 8,
      'Biology': 7,
      'History': 7,
      'English Literature': 7,
      'Economics': 6,
      'Geography': 6,
      'Psychology': 6,
      'Business': 5
    }),
    university_equivalence: JSON.stringify({
      'to_IB_DP': 'AAA ≈ 36 IB points; A*A*A ≈ 40+ IB points',
      'to_HKDSE': 'A* ≈ 5**, A ≈ 5*, B ≈ 5, C ≈ 4',
      'to_AP': 'A-Level content covers AP subjects well; A*A*A can exempt first year of some US colleges',
      'UCAS_tariff': { 'A*': 56, 'A': 48, 'B': 40, 'C': 32, 'D': 24, 'E': 16 }
    })
  },

  // ============================================================
  // IB DIPLOMA
  // ============================================================
  {
    code: 'IB',
    name: 'International Baccalaureate Diploma Programme',
    region: 'Global',
    stages: ['MYP (Ages 11-16)', 'DP Year 1 (Age 16-17)', 'DP Year 2 (Age 17-18)'],
    grading_scale: '1-7 (per subject) + up to 3 bonus points from Core',
    grading_description: JSON.stringify({
      '7': 'Excellent - top 5-8% per subject',
      '6': 'Very good - 15-18%',
      '5': 'Good - 25%',
      '4': 'Satisfactory - 25%',
      '3': 'Mediocre - 15%',
      '2': 'Poor - 5-8%',
      '1': 'Very poor - 2-3%'
    }),
    exam_structure: JSON.stringify({
      programmes: {
        'PYP': 'Ages 3-12, primary school',
        'MYP': 'Ages 11-16, 5 years, criterion-referenced grading 1-7, Personal Project',
        'DP': 'Ages 16-19, 6 subjects + Core, max 45 points',
        'CP': 'Career-related, 16-19'
      },
      subject_groups: {
        '1': 'Studies in Language & Literature (Language A)',
        '2': 'Language Acquisition (Language B or Ab Initio)',
        '3': 'Individuals & Societies (History, Geography, Economics, Psychology, etc.)',
        '4': 'Sciences (Biology, Chemistry, Physics, Computer Science, ESS)',
        '5': 'Mathematics (AA or AI - Analysis & Approaches or Applications & Interpretation)',
        '6': 'The Arts (Visual Arts, Music, Theatre, Film) OR 2nd subject from Groups 1-4'
      },
      HL_vs_SL: {
        'HL_hours': '~240 teaching hours',
        'SL_hours': '~150 teaching hours',
        'min_HL': 3,
        'max_HL': 4,
        'assessment_difference': 'HL has more/longer papers and more complex internal assessments'
      },
      core: {
        'EE': 'Extended Essay - 4000 word independent research essay, graded A-E with TOK',
        'TOK': 'Theory of Knowledge - explores how we know what we know, exhibition + essay, graded A-E with EE',
        'CAS': 'Creativity Activity Service - non-graded pass/fail, 18 months minimum, must complete CAS project'
      },
      EE_TOK_matrix: {
        'bonus_points': '0-3 from EE+TOK combination',
        'failing_condition': 'If either EE or TOK receives E, no diploma awarded regardless of total points',
        'A_E_E': 3, 'A_E_D': 2, 'B_E_C': 2, 'C_C_D': 1, 'D_D_C': 0
      },
      diploma_requirements: {
        'min_points': 24,
        'min_HL': '12 points from HL (3 HL × min 4)',
        'min_SL': '9 points from SL',
        'no_1s': 'No grade of 1 in any subject',
        'max_2s': 'No more than two grades of 2',
        'max_3s': 'No more than three grades of 3',
        'CAS_complete': 'CAS requirements must be fulfilled',
        'no_failing': 'No failing condition in EE/TOK matrix'
      },
      popular_subjects_by_group: {
        '1': ['English A Literature', 'English A Language & Literature'],
        '2': ['French B', 'Spanish B', 'Mandarin B', 'Spanish Ab Initio'],
        '3': ['History', 'Economics', 'Psychology', 'Geography', 'Business Management'],
        '4': ['Biology', 'Chemistry', 'Physics', 'Computer Science'],
        '5': ['Math AA HL', 'Math AI SL', 'Math AA SL'],
        '6': ['Visual Arts', 'Music', 'Theatre']
      },
      assessment_per_subject: {
        'Math_AA_HL': { 'Paper 1': '30% 2hr no calc', 'Paper 2': '30% 2hr calculator', 'Paper 3': '20% 1hr problem solving', 'IA': '20% math exploration' },
        'Biology_HL': { 'Paper 1': '20% 1hr MCQ', 'Paper 2': '36% 2.25hr', 'Paper 3': '24% 1.25hr data+option', 'IA': '20% lab report' },
        'History_HL': { 'Paper 1': '20% 1hr source-based', 'Paper 2': '25% 1.5hr world history', 'Paper 3': '35% 2.5hr HL regional', 'IA': '20% historical investigation' },
        'Economics_HL': { 'Paper 1': '20% 1.25hr extended', 'Paper 2': '30% 1.75hr data response', 'Paper 3': '30% 1.75hr HL quant', 'IA': '20% portfolio 3 commentaries' }
      }
    }),
    syllabus_weightings: JSON.stringify({
      'Math_AA_HL': { 'algebra_functions': 0.20, 'trigonometry calculus': 0.20, 'vectors': 0.15, 'statistics': 0.15, 'complex_numbers': 0.15, 'IA': 0.20 },
      'Biology_HL': { 'cell_biology': 0.10, 'biochemistry': 0.10, 'genetics': 0.15, 'ecology': 0.10, 'human_physiology': 0.15, 'evolution': 0.10, 'IA': 0.20 },
      'Physics_HL': { 'space_time_motion': 0.20, 'thermal_physics': 0.15, 'waves': 0.15, 'electricity_magnetism': 0.20, 'circular_motion': 0.10, 'IA': 0.20 },
      'Economics_SL': { 'microeconomics': 0.25, 'macroeconomics': 0.25, 'international_trade': 0.15, 'development': 0.10, 'IA': 0.20 }
    }),
    key_dates: JSON.stringify({
      'May 2025 session': { exams: '2025-04-25 to 2025-05-16', results: '2025-07-05' },
      'November 2025 session': { exams: '2025-11-01 to 2025-11-15', results: '2026-01-03' },
      'IB grade boundaries': 'Set after each exam session based on cohort performance; boundaries fluctuate by ±2-5%'
    }),
    common_difficulties: JSON.stringify([
      'Time management: 6 subjects + Core simultaneously is overwhelming',
      'Extended Essay: independent research is challenging; procrastination common',
      'TOK: abstract nature confuses students; essay prompts are open-ended and difficult to frame',
      'CAS documentation: ongoing reflection requirements feel burdensome; keeping activities sustained is hard',
      'HL Mathematics AA: proof, complex numbers, advanced calculus (integration techniques, differential equations), vectors in 3D',
      'Internal Assessments: multiple IAs due at similar times creates "IA season" stress',
      'Breadth vs. depth: must maintain performance across ALL 6 subjects simultaneously',
      'Languages: Language B HL requires near-fluency; Language A requires sophisticated literary analysis',
      'Sciences at HL: volume of content combined with mathematical application in Paper 3',
      'Paper 3 (sciences/maths): unfamiliar problems requiring creative application of knowledge'
    ]),
    difficulty_ranking: JSON.stringify({
      'Math AA HL': 10,
      'Physics HL': 9,
      'Chemistry HL': 9,
      'Biology HL': 7,
      'History HL': 7,
      'Economics HL': 7,
      'English A HL': 7,
      'Psychology SL': 6,
      'Geography SL': 5,
      'Business SL': 5
    }),
    university_equivalence: JSON.stringify({
      'to_Alevel': { '45': 'A*A*A*A*', '40-41': 'A*A*A*', '38-39': 'A*A*A', '36-37': 'A*AA', '34-35': 'AAA-AAB', '32-33': 'AAB-ABB' },
      'to_HKDSE': { '7': '5**', '6': '5*/5', '5': '5', '4': '4', '3': '3' },
      'UK_offer_example': 'Oxford 38-40 (HL 6,6,6), LSE 37-38, Bristol 34-36',
      'US_credit': 'HL 5+ earns credit at most US universities; top schools often only offer placement not credit'
    })
  },

  // ============================================================
  // HKDSE
  // ============================================================
  {
    code: 'DSE',
    name: 'Hong Kong Diploma of Secondary Education',
    region: 'Hong Kong',
    stages: ['Secondary 4 (S4, Age 14-15)', 'Secondary 5 (S5, Age 15-16)', 'Secondary 6 (S6, Age 16-18)'],
    grading_scale: '1 to 5** (5** is highest)',
    grading_description: JSON.stringify({
      '5**': 'Outstanding - approximately top 1% of Level 5 candidates',
      '5*': 'Excellent - approximately top 5% of Level 5 candidates',
      '5': 'Excellent - approximately top 10-12% of candidates achieving Level 5',
      '4': 'Good - approximately top 15-20%',
      '3': 'Satisfactory - approximately top 20-25%',
      '2': 'Adequate - approximately top 20-25%',
      '1': 'Basic - approximately top 10-15%',
      'U': 'Unclassified'
    }),
    exam_structure: JSON.stringify({
      compulsory_subjects: [
        'Chinese Language (中國語文)',
        'English Language',
        'Mathematics (Compulsory Part)',
        'Citizenship and Social Development (from 2024, replacing Liberal Studies)'
      ],
      elective_subjects: 'Choose 2-3 from 20+ Category A subjects. Category B (Applied Learning) and C (Other Languages) also available.',
      category_a_electives: [
        'Physics', 'Chemistry', 'Biology', 'Combined Science',
        'Economics', 'BAFS (Business/Accounting/Financial Studies)', 'Geography', 'History', 'Chinese History',
        'ICT', 'Literature in English', 'Chinese Literature',
        'Mathematics Extended Module 1 (M1)', 'Mathematics Extended Module 2 (M2)',
        'Visual Arts', 'Music', 'Physical Education',
        'Tourism and Hospitality Studies', 'Health Management and Social Care',
        'Design and Applied Technology', 'Technology and Living',
        'Ethics and Religious Studies'
      ],
      paper_breakdown: {
        'Chinese': { 'Paper 1 Reading': '30% 1.5hr', 'Paper 2 Writing': '30% 1.5hr', 'Paper 3 Listening+Integrated': '20% ~1.5hr', 'Paper 4 Speaking': '10%', 'SBA': '10%' },
        'English': { 'Paper 1 Reading': '25% 1.5hr', 'Paper 2 Writing': '25% 2hr', 'Paper 3 Listening+Integrated': '30% ~2hr', 'Paper 4 Speaking': '10%', 'SBA': '10%' },
        'Math_Compulsory': { 'Paper 1 Conventional': '65% 2hr15min', 'Paper 2 MCQ': '35% 1hr15min' },
        'Citizenship_Social_Dev': 'Attained/Not Attained only (pass/fail, no points in admission score)'
      },
      SBA: 'School-based Assessment contributes to Chinese, English subjects - externally moderated',
      note_on_Liberal_Studies: 'Pre-2024, Liberal Studies was graded 1-5** and counted in admission. Replaced by Citizenship and Social Development which is pass/fail only.'
    }),
    syllabus_weightings: JSON.stringify({
      'Chinese_Language': {
        'classical_chinese': 0.15, 'modern_essay': 0.25, 'reading_comprehension': 0.20,
        'listening': 0.15, 'integrated_skills': 0.15, 'speaking': 0.10
      },
      'English_Language': {
        'reading_B1': 0.12, 'reading_B2': 0.13, 'writing_short': 0.10, 'writing_extended': 0.15,
        'listening': 0.15, 'integrated': 0.20, 'speaking': 0.10, 'SBA': 0.10
      },
      'Mathematics_Compulsory': {
        'algebra_functions': 0.25, 'coordinate_geometry': 0.15, 'trigonometry': 0.20,
        'statistics_probability': 0.20, '2D_3D_geometry': 0.15, 'number': 0.05
      },
      'Physics': {
        'heat': 0.10, 'waves': 0.15, 'electricity_magnetism': 0.25,
        'mechanics': 0.25, 'radioactivity': 0.10, 'astronomy': 0.10, 'practical': 0.05
      },
      'Chemistry': {
        'atomic_structure': 0.10, 'chemical_bonding': 0.15, 'stoichiometry': 0.15,
        'acid_equilibrium': 0.15, 'organic': 0.20, 'metals': 0.10, 'practical': 0.15
      },
      'Economics': {
        'micro_basic': 0.20, 'micro_advanced': 0.15, 'macro_basic': 0.20,
        'macro_global': 0.20, 'data_response': 0.15, 'essay': 0.10
      }
    }),
    key_dates: JSON.stringify({
      '2025 HKDSE': { exam_period: '2025-04-01 to 2025-05-03', results: '2025-07-15' },
      '2026 HKDSE': { exam_period: '2026-04-01 to 2026-05-03', results: '2026-07-15' },
      'JUPAS_deadline': 'Usually December of exam year',
      'Grade_boundary_setting': 'Set after each session to maintain standards; boundaries shift based on cohort difficulty'
    }),
    common_difficulties: JSON.stringify([
      'Chinese Language: Classical Chinese (文言文) comprehension is most challenging, sophisticated essay writing',
      'English Paper 3 (Integrated Skills): Complex task requiring synthesis of audio + print sources into written response',
      'Mathematics Section B: Long questions with multi-step proofs and complex problem solving',
      'M2 (Extended Module 2): Advanced calculus rivalling A-Level Further Maths content - very demanding',
      'Physics: Mathematical rigour combined with conceptual depth; 3D trigonometry in mechanics',
      'Chemistry: Volume of organic chemistry reactions and mechanisms, equilibrium calculations',
      'Economics: Extended analytical essays requiring precise economic terminology and evaluation',
      'Time pressure: 4 compulsory core subjects + 2-3 electives demand simultaneous preparation',
      'English B2 reading passages: Many students find Part B passages significantly more challenging',
      'Citizenship and Social Development:虽pass/fail但仍有Mainland study tour要求'
    ]),
    difficulty_ranking: JSON.stringify({
      'Chinese Language': 9,
      'English Language': 8,
      'Mathematics Compulsory Section B': 8,
      'M2 (Module 2 Calculus)': 10,
      'M1 (Module 1 Statistics)': 7,
      'Physics': 7,
      'Chemistry': 7,
      'Biology': 6,
      'Economics': 7,
      'BAFS': 6,
      'Geography': 5,
      'History': 6
    }),
    university_equivalence: JSON.stringify({
      'to_Alevel': { '5**': 'A*', '5*': 'A', '5': 'A-B', '4': 'B-C', '3': 'C-D' },
      'to_IB': { '5**': '7', '5*': '6-7', '5': '6', '4': '5', '3': '4' },
      'JUPAS_admission_score_calculation': 'Best 5 or Best 6 subjects converted to points: 5**=7, 5*=6, 5=5.5, 4=4, 3=3, 2=2, 1=1',
      'minimum_for_competitive': {
        'Medicine_HKU_CUHK': '33-35+ out of 35 (best 5)',
        'Law_HKU': '30-33',
        'Business_HKUST_HKU': '28-32',
        'Engineering_top': '25-28',
        'Arts_Social_Sciences': '22-26',
        'minimum_competitive': '20-22'
      },
      'JUPAS_minimum': '3322 + 1 elective at Level 2 (Chinese 3, English 3, Math 2, CS 2)',
      'UK_ucas_recognition': 'HKDSE accepted by UCAS; UK universities typically require 4-5 in relevant subjects'
    })
  },

  // ============================================================
  // AP
  // ============================================================
  {
    code: 'AP',
    name: 'Advanced Placement',
    region: 'US + Global (international schools)',
    stages: ['AP Prep (Age 14-15)', 'AP Year 1 (Age 15-16)', 'AP Year 2 (Age 16-17)', 'AP Year 3+ (Age 17-18)'],
    grading_scale: '1-5',
    grading_description: JSON.stringify({
      '5': 'Extremely well qualified - top performance demonstrating mastery',
      '4': 'Well qualified - strong performance',
      '3': 'Qualified - adequate performance, minimum for most college credit',
      '2': 'Possibly qualified - below standard but may qualify in some contexts',
      '1': 'No recommendation - insufficient demonstration of knowledge'
    }),
    exam_structure: JSON.stringify({
      exam_format: 'Most AP exams are 3 hours: Section I (MCQ, 40-55% of score) + Section II (Free Response, 45-60% of score)',
      exam_sessions: 'May of each year (standard exam window)',
      notable_exceptions: {
        'AP_Art_Design': 'Portfolio-based, no sit-down exam',
        'AP_Seminar_Research': 'Performance task + exam',
        'AP_Computer_Science_A': 'MCQ + coding free response',
        'AP_Music_Theory': 'Includes aural skills (sight-singing, melodic/harmonic dictation)',
        'AP_World_Languages': 'Include speaking and listening components'
      },
      popular_AP_subjects_by_volume: [
        'AP English Language and Composition',
        'AP United States History',
        'AP English Literature and Composition',
        'AP Calculus AB',
        'AP Psychology',
        'AP World History: Modern',
        'AP US Government and Politics',
        'AP Biology',
        'AP Statistics',
        'AP Chemistry'
      ],
      all_AP_subjects: {
        'Arts': ['AP Art and Design (Drawing, 2-D, 3-D)', 'AP Art History', 'AP Music Theory'],
        'English_Capstone': ['AP English Language and Composition', 'AP English Literature and Composition', 'AP Seminar', 'AP Research'],
        'History_Social_Science': ['AP Comparative Government', 'AP European History', 'AP Human Geography', 'AP Macroeconomics', 'AP Microeconomics', 'AP Psychology', 'AP US Government', 'AP US History', 'AP World History', 'AP African American Studies'],
        'Math_Computer_Science': ['AP Calculus AB', 'AP Calculus BC', 'AP Precalculus', 'AP Statistics', 'AP Computer Science A', 'AP Computer Science Principles'],
        'Sciences': ['AP Biology', 'AP Chemistry', 'AP Environmental Science', 'AP Physics 1', 'AP Physics 2', 'AP Physics C: Mechanics', 'AP Physics C: E&M'],
        'World_Languages': ['AP Chinese', 'AP French', 'AP German', 'AP Italian', 'AP Japanese', 'AP Latin', 'AP Spanish Language', 'AP Spanish Literature'],
        'Career_Kickstart': ['AP Cybersecurity', 'AP Business w/ Personal Finance', 'AP Anatomy and Physiology']
      },
      score_distributions: {
        'AP_English_Language': { avg: 2.96, five_rate: 12.6, four_rate: 20.4 },
        'AP_Calculus_BC': { avg: 3.75, five_rate: 38.3, four_rate: 18.2 },
        'AP_Physics_C_Mechanics': { avg: 3.70, five_rate: 29.0, four_rate: 27.1 },
        'AP_US_History': { avg: 2.83, five_rate: 13.0, four_rate: 19.2 },
        'AP_Psychology': { avg: 3.09, five_rate: 14.1, four_rate: 22.4 },
        'AP_Biology': { avg: 2.89, five_rate: 9.1, four_rate: 25.7 },
        'AP_Chemistry': { avg: 2.76, five_rate: 11.5, four_rate: 17.0 }
      }
    }),
    syllabus_weightings: JSON.stringify({
      'AP_Calculus_AB': { 'limits_derivatives': 0.30, 'derivatives_applications': 0.25, 'integrals': 0.25, 'differential_eq': 0.10, 'BC_topics': 0.10 },
      'AP_Physics_1': { 'kinematics': 0.12, 'dynamics': 0.20, 'energy': 0.15, 'momentum': 0.12, 'rotation': 0.10, 'waves': 0.10, 'electricity': 0.15, 'practical': 0.06 },
      'AP_Biology': { 'chemistry_of_life': 0.10, 'cell_structure': 0.10, 'cellular_energetics': 0.12, 'cell_communication': 0.10, 'heredity': 0.12, 'gene_expression': 0.12, 'evolution': 0.15, 'ecology': 0.15, 'FRQ_practice': 0.04 },
      'AP_Chemistry': { 'atomic_structure': 0.10, 'molecular_structure': 0.20, 'states_of_matter': 0.15, 'reactions': 0.20, 'equilibrium': 0.15, 'thermo': 0.15, 'kinetics': 0.05 },
      'AP_US_History': { 'period_1_3': 0.25, 'period_4_6': 0.50, 'period_7_9': 0.25, 'DBQ': 0.25, 'SAQ': 0.25, 'LEQ': 0.25 },
      'AP_Psychology': { 'biological': 0.10, 'cognitive': 0.15, 'developmental': 0.10, 'social': 0.15, 'abnormal': 0.15, 'treatment': 0.10, 'research_methods': 0.15, 'statistics': 0.10 }
    }),
    key_dates: JSON.stringify({
      'AP Exam Window 2025': 'May 5-16, 2025',
      'AP Exam Window 2026': 'May 4-15, 2026',
      'late_testing': 'Late testing window available for conflicts',
      'score_release': 'July of exam year',
      'SAT_digital': 'Tests offered 7 times per year (US), multiple international dates'
    }),
    common_difficulties: JSON.stringify([
      'AP Physics C Electricity & Magnetism: calculus-based E&M concepts, Gauss\'s Law, circuits with capacitors',
      'AP Chemistry: equilibrium calculations, thermodynamics, organic reaction mechanisms, buffer solutions',
      'AP Physics 1: algebra-based but conceptually deep; new free-response format demands multi-step reasoning',
      'AP English Literature: sophisticated literary analysis across unseen poems and prose; tight timing on essays',
      'AP US History: enormous breadth of content; DBQ requires synthesizing 6-8 primary sources with outside knowledge',
      'AP Biology: 9-unit structure means no room for weak areas; FRQs test application not just recall',
      'AP Calculus BC: despite high 5 rate, content is genuinely demanding (series, parametric, polar, Euler\'s method)',
      'AP English Language: synthesis essays requiring integration of 4-5 sources; rhetorical analysis under time pressure',
      'AP World History: source evaluation skills for DBQ; long essays require comparative historical argument',
      'AP Macroeconomics/Microeconomics: graph interpretation, shift analysis, calculation-heavy FRQs'
    ]),
    difficulty_ranking: JSON.stringify({
      'AP Physics C E&M': 10,
      'AP Chemistry': 9,
      'AP Physics 1': 8,
      'AP English Literature': 8,
      'AP US History': 8,
      'AP European History': 7,
      'AP Biology': 7,
      'AP Calculus BC': 8,
      'AP Calculus AB': 7,
      'AP World History': 7,
      'AP English Language': 7,
      'AP Macroeconomics': 6,
      'AP Microeconomics': 6,
      'AP Psychology': 5,
      'AP Human Geography': 5,
      'AP Environmental Science': 4
    }),
    university_equivalence: JSON.stringify({
      'credit_policies_by_tier': {
        'Ivy_Top10': 'Mostly 5 required; credit often limited to placement not degree credit (Harvard, Princeton, Yale)',
        'Top20_50': 'Typically 4-5; more generous credit policies',
        'State_Universities': 'Often accept 3+ and grant substantial credit toward graduation',
        'MIT': '4-5 for placement and credit in specific subjects',
        'Stanford': '3-5; up to 45 units from AP/external exams',
        'Columbia': '4-5; up to 16 points credit',
        'University_of_Florida': '3+ accepted for credit'
      },
      'recommended_AP_sequence': {
        '9th': '0-1: AP Human Geography, AP World History',
        '10th': '1-3: AP World History, AP European History, AP Chemistry',
        '11th': '3-5: AP US History, AP English Language, AP Calculus AB/BC, AP sciences',
        '12th': '3-5: AP English Literature, AP Government, additional APs',
        'SAT': 'First attempt spring 11th; retake fall 12th if needed'
      },
      'most_competitive_applicants': 'Typically take 8-12 AP courses total across high school'
    })
  },

  // ============================================================
  // SAT
  // ============================================================
  {
    code: 'SAT',
    name: 'Scholastic Assessment Test',
    region: 'US + Global',
    stages: ['Diagnostic (Age 14)', 'First Attempt (Age 16-17, Spring Junior Year)', 'Retake (Age 17-18, Fall Senior Year)'],
    grading_scale: '400-1600 (200-800 per section)',
    grading_description: JSON.stringify({
      'score_range': '400-1600 total; 200-800 each for Reading & Writing and Math',
      'adaptive': 'Multistage adaptive: Module 1 performance determines Module 2 difficulty',
      'benchmarks': { 'RW_benchmark': 480, 'Math_benchmark': 530, 'total_benchmark': 1010 },
      'percentiles': { '1600': 99.9, '1500': 99, '1400': 93-95, '1300': 86-89, '1200': 74-78, '1100': 58-64, '1000': 40-47 }
    }),
    exam_structure: JSON.stringify({
      format: 'Digital, computer-based (since March 2024)',
      duration: '2 hours 14 minutes plus 10-minute break',
      sections: 2,
      total_questions: '98 (54 RW + 44 Math)',
      question_breakdown: {
        'Reading_Writing': { 'Module 1': '27 questions 32 min', 'Module 2': '27 questions 32 min' },
        'Math': { 'Module 1': '22 questions 35 min', 'Module 2': '22 questions 35 min' }
      },
      adaptive_explanation: 'Module 1 has mixed difficulty. Performance on Module 1 determines whether Module 2 is harder or easier. Both modules contribute to final score via IRT weighting.',
      reading_writing_domains: {
        'Craft_Structure': '~28% (vocabulary in context, text structure, cross-text connections)',
        'Information_Ideas': '~26% (central ideas, textual evidence, inferences)',
        'Standard_English_Conventions': '~26% (sentence boundaries, punctuation, agreement, verb tense)',
        'Expression_Ideas': '~20% (transitions, rhetorical synthesis)'
      },
      math_domains: {
        'Algebra': '~35% (linear equations, systems, absolute value)',
        'Advanced_Math': '~35% (quadratics, polynomials, nonlinear functions, complex numbers)',
        'Problem_Solving_Data': '~15% (ratios, percentages, statistics, probability, data interpretation)',
        'Geometry_Trig': '~15% (area/volume, lines/angles/triangles, trig, circles, coordinate geometry)'
      },
      math_calculator: 'Calculator allowed on ALL math questions (Desmos built into test platform or bring own)',
      student_produced_response: '~25% of Math questions require typing answer (not MCQ); up to 5 characters, fractions/negatives accepted',
      question_order: 'Questions within each Math module ordered by difficulty - early questions tend to be easier',
      SAT_Subject_Tests: 'DISCONTINUED as of January 2021 (US) and June 2021 (international)'
    }),
    syllabus_weightings: JSON.stringify({
      'Reading_Writing': {
        'vocabulary_context': 0.12,
        'text_structure_purpose': 0.10,
        'cross_text_connections': 0.06,
        'central_ideas_details': 0.12,
        'command_of_evidence': 0.08,
        'inferences': 0.06,
        'conventions_of_grammar': 0.14,
        'conventions_of_punctuation': 0.12,
        'transitions': 0.08,
        'rhetorical_synthesis': 0.12
      },
      'Math': {
        'linear_equations': 0.12,
        'systems_linear': 0.10,
        'quadratics_polynomials': 0.12,
        'exponential_rational': 0.08,
        'functions_transformations': 0.08,
        'ratio_proportion_percent': 0.06,
        'statistics_probability': 0.08,
        'data_interpretation': 0.06,
        'geometry_measurement': 0.10,
        'trigonometry': 0.05,
        'circles_coordinate': 0.10
      }
    }),
    key_dates: JSON.stringify({
      '2025_test_dates': ['March 8', 'May 3', 'June 7', 'August 23', 'October 4', 'November 1', 'December 6'],
      '2026_test_dates': ['March 7', 'May 2', 'June 6', 'August 22', 'October 3', 'November 1', 'December 5'],
      'registration_deadline': 'Typically ~3 weeks before test date',
      'late_registration': 'Available for higher fee',
      'score_release': '2-3 weeks after test date',
      'free_prep': 'Bluebook app (official College Board practice), Khan Academy free SAT prep'
    }),
    common_difficulties: JSON.stringify([
      'RW: Vocabulary in context questions - word has different meaning depending on usage',
      'RW: Cross-text connections (dual passages) - comparing two texts for purpose, tone, or argument',
      'RW: Standard English Conventions - subtle grammar rules (dangling modifiers, logical comparisons, pronoun agreement)',
      'RW: Rhetorical synthesis - combining bullet-point notes into a grammatically correct, coherent sentence',
      'Math: Advanced math (quadratics, polynomials, rational expressions) - algebraic manipulation speed',
      'Math: Problem solving - multi-step word problems requiring sequential reasoning',
      'Math: Data interpretation - reading tables, charts, and understanding statistical claims',
      'Math: Geometry - area/volume, coordinate geometry, circles (arc length, sector area)',
      'Math: Student-produced responses - fractions, negative numbers, improper fractions must be entered correctly',
      'Adaptive format: Module 2 ceiling - getting easier Module 2 caps your maximum possible score',
      'Time management: Reading & Writing Module 1 tight timing at 32 minutes for 27 questions',
      'Math: Early questions in Module should be prioritized for accuracy before moving to harder questions'
    ]),
    difficulty_ranking: JSON.stringify({
      '1600+': 10,
      '1500-1599': 9,
      '1400-1499': 8,
      '1300-1399': 7,
      '1200-1299': 6,
      '1100-1199': 5,
      '1000-1099': 4,
      'Below 1000': 3
    }),
    university_equivalence: JSON.stringify({
      'target_scores_by_university_tier': {
        'Ivy_League_Top10': '1500-1600',
        'Top_20': '1450-1550',
        'Top_50': '1350-1500',
        'Top_100': '1200-1400',
        'State_flagships': '1100-1350'
      },
      'test_required_resumption': 'MIT (2022), Georgetown (2023), Dartmouth (2023), Brown (2024), Yale (2024) - selective schools returned to test-required',
      'test_optional_still': 'Most schools still test-optional; scores considered if submitted',
      'scholarship_use': 'Many scholarship decisions incorporate SAT scores',
      'international_students': 'SAT particularly valuable as standardized comparison point for non-US curricula',
      'AP_vs_SAT': 'SAT = baseline aptitude; AP = subject-level mastery; both valuable but distinct purposes',
      'preparation_timeline': '2-4 months of preparation; diagnostic test first; focus on weakest areas'
    })
  },

  // ============================================================
  // GCSE (UK Domestic)
  // ============================================================
  {
    code: 'GCSE',
    name: 'General Certificate of Secondary Education',
    region: 'England, Wales, Northern Ireland (UK)',
    stages: ['Year 10 (Age 14-15)', 'Year 11 (Age 15-16)'],
    grading_scale: '9-1 (reformed 2015-2018)',
    grading_description: JSON.stringify({
      '9': 'Top performer, above old A*',
      '8': 'Between A* and A',
      '7': 'Equivalent to old A',
      '6': 'High B',
      '5': 'Strong pass (high B/low B)',
      '4': 'Standard pass (equivalent to old C)',
      '3': 'D',
      '2': 'E/F',
      '1': 'G',
      'U': 'Ungraded'
    }),
    exam_structure: JSON.stringify({
      boards: ['AQA', 'Edexcel', 'OCR', 'WJEC'],
      subjects_required: 'English, Maths, Science (triple or combined) - all other subjects are elective',
      exam_sessions: 'November (Maths, English only for some boards) + May/June main session',
      tiering: {
        'Foundation': 'Grades 1-5 cap',
        'Higher': 'Grades 3-9 cap',
        'Maths_Foundation': '1-5', 'Maths_Higher': '4-9'
      },
      popular_gcse_subjects: [
        'English Language', 'English Literature', 'Mathematics',
        'Biology', 'Chemistry', 'Physics', 'Combined Science',
        'Geography', 'History', 'Religious Studies',
        'French', 'Spanish', 'German',
        'Art', 'Music', 'Drama', 'Computer Science'
      ],
      grading_patterns: {
        'A*A': '~20-25% of cohort',
        'A*C': '~45-50%',
        'A*G_pass_rate': '~95-98% pass rate (grade 4+)'
      }
    }),
    syllabus_weightings: JSON.stringify({
      'Maths_GCSE': {
        'number': 0.20, 'algebra': 0.30, 'ratio_proportion': 0.15,
        'geometry_measures': 0.15, 'statistics': 0.10, 'probability': 0.10
      },
      'English_Language_GCSE': {
        'reading_exam': 0.50, 'writing_exam': 0.50,
        'spoken_language': 0.10 (separate endorsement, not counted toward grade)
      }
    }),
    key_dates: JSON.stringify({
      'November 2025 Maths/English': { exams: '2025-11-01 to 2025-11-30' },
      'June 2026 main session': { exams: '2026-05-15 to 2026-06-30', results: '2026-08-20' }
    }),
    common_difficulties: JSON.stringify([
      'Mathematics: algebra (solving equations, quadratic graphs), geometry (circle theorems, trigonometry)',
      'English Language: extracting evidence, writing under time pressure, comparing writer viewpoints',
      'Sciences: recall and application balance, extended responses in Biology',
      'History: source analysis, building arguments in timed essays'
    ]),
    difficulty_ranking: JSON.stringify({
      'Mathematics': 7,
      'English Language': 6,
      'Sciences': 7,
      'History': 6,
      'Languages (MFL)': 7,
      'Geography': 5
    }),
    university_equivalence: JSON.stringify({
      'to_IGCSE': 'GCSE is UK domestic version of IGCSE; equivalent standard',
      'to_Alevel': 'GCSE Year 11 → A-Level Year 12 foundation',
      'note': 'UK universities require GCSE Maths and English at minimum Grade 4/C for most courses'
    })
  },

  // ============================================================
  // VCE (Victorian Certificate of Education - Australia)
  // ============================================================
  {
    code: 'VCE',
    name: 'Victorian Certificate of Education',
    region: 'Australia (Victoria)',
    stages: ['VCE Unit 1-2 (Year 11, Age 16-17)', 'VCE Unit 3-4 (Year 12, Age 17-18)'],
    grading_scale: 'Study Score 0-50 + grades',
    grading_description: JSON.stringify({
      'Study_Score': '0-50, normalized against cohort. 30 is average, 40+ is top ~5%',
      'grades': 'Unspecified (A+ to E or Satisfactory/Unsatisfactory depending on subject)',
      'ATAR': 'Australian Tertiary Admission Rank, 0.00 to 99.95 - calculated from best 4 primary + 2-3 additional subjects'
    }),
    exam_structure: JSON.stringify({
      structure: 'VCE = typically 6-8 units over 2 years. Unit 3-4 is the main Senior Secondary certificate.',
      exams: 'External exams at end of Unit 4 (November-December)',
      subjects: 'VCE offers 90+ subjects across all disciplines',
      popular_subjects: [
        'English', 'Further Mathematics', 'Mathematical Methods', 'Specialist Mathematics',
        'Biology', 'Chemistry', 'Physics', 'Health and Human Development',
        'Geography', 'History', 'Psychology', 'Legal Studies', 'Economics',
        'Art', 'Music', 'Media', 'Physical Education'
      ],
      assessment: 'School-assessed coursework (SACs) + end-of-year external exams + practical exams (for arts subjects)'
    }),
    syllabus_weightings: JSON.stringify({}),
    key_dates: JSON.stringify({
      '2025 VCE exams': 'October-November 2025',
      '2025 results': 'December 2025',
      'ATAR release': 'January 2026'
    }),
    common_difficulties: JSON.stringify([
      'Mathematical Methods: calculus (differential equations, integration techniques)',
      'Specialist Mathematics: complex numbers, vectors, dynamics',
      'English: analytical essay writing under time pressure',
      'Sciences: applying knowledge to unfamiliar contexts in external exams'
    ]),
    difficulty_ranking: JSON.stringify({
      'Specialist Mathematics': 10,
      'Mathematical Methods': 8,
      'Chemistry': 8,
      'Physics': 8,
      'English': 7,
      'Biology': 6,
      'Further Mathematics': 6
    }),
    university_equivalence: JSON.stringify({
      'ATAR_calculation': 'Best 4 primary + 2-3 additional; each study score contributes to ATAR',
      'to_IB': 'VCE ATAR 90+ ≈ IB 36+',
      'to_Alevel': 'VCE 40+ study score in 4 subjects ≈ A*A*A'
    })
  },

  // ============================================================
  // NCEA (National Certificate of Educational Achievement - NZ)
  // ============================================================
  {
    code: 'NCEA',
    name: 'National Certificate of Educational Achievement',
    region: 'New Zealand',
    stages: ['NCEA Level 1 (Year 11, Age 15-16)', 'NCEA Level 2 (Year 12, Age 16-17)', 'NCEA Level 3 (Year 13, Age 17-18)'],
    grading_scale: 'Not Achieved / Achieved / Achieved with Merit / Achieved with Excellence',
    grading_description: JSON.stringify({
      'Not_Achieved': 'Did not meet the standard',
      'Achieved': 'Met the standard adequately',
      'Merit': 'Demonstrated very competent performance',
      'Excellence': 'Demonstrated exceptional performance',
      'credits_required': {
        'Level 1': '80 credits minimum (60 at Level 1 or above + 20 from any level)',
        'Level 2': '80 credits (60 at Level 2 or above)',
        'Level 3': '80 credits (60 at Level 3 or above)',
        'University_Entrance': 'Requires NCEA Level 3 + 14 credits in 3 approved subjects'
      }
    }),
    exam_structure: JSON.stringify({
      assessment: 'Mix of internal assessment (school-assessed) and external exams (NZQA)',
      exam_sessions: 'November external exams; internal assessments throughout year',
      credits: 'Each course/unit offers multiple credits; students accumulate credits toward certificate',
      standards: 'Each achievement standard has a credit value (typically 3-6 credits per standard)',
      subject_selection: 'Students choose 5-6 subjects per year, each with multiple achievement standards'
    }),
    syllabus_weightings: JSON.stringify({}),
    key_dates: JSON.stringify({
      '2025 NCEA external exams': 'November 2025',
      '2025 results': 'January 2026',
      '2025 NZQA session': 'November 2025'
    }),
    common_difficulties: JSON.stringify([
      'Mathematics: applying mathematics to real-world contexts; algebra',
      'English: essay writing, textual analysis',
      'Sciences: practical investigations and report writing',
      'Time management: balancing internal assessments across multiple subjects'
    ]),
    difficulty_ranking: JSON.stringify({
      'Mathematics': 7,
      'English': 6,
      'Sciences': 6,
      'Social Sciences': 5
    }),
    university_equivalence: JSON.stringify({
      'to_IB': 'NCEA Level 3 with Excellence ≈ IB 5-6',
      'to_Alevel': 'NCEA Level 3 with Merit+ ≈ A-Level A-B',
      'University_Entrance': '14 credits in 3 approved subjects at Level 3'
    })
  }
];

async function createEducationDatabase() {
  console.log('Creating Education Systems database in Notion...\n');

  try {
    // Create the database
    const database = await notion.databases.create({
      parent_page_id: null, // Will need a parent page ID - we'll create a parent page first
      title: 'Education Systems',
      properties: {
        'Code': {
          type: 'title',
          title: {}
        },
        'Name': {
          type: 'rich_text',
          rich_text: {}
        },
        'Region': {
          type: 'select',
          select: { options: ['Global', 'UK', 'HK', 'US', 'Australia', 'New Zealand'] }
        },
        'Stages': {
          type: 'select',
          multi_select: { options: [{ name: 'Year 10' }, { name: 'Year 11' }, { name: 'Year 12' }, { name: 'Year 13' }] }
        },
        'Grading Scale': {
          type: 'rich_text',
          rich_text: {}
        },
        'Grading Description': {
          type: 'rich_text',
          rich_text: {}
        },
        'Exam Structure': {
          type: 'files',
          files: {}
        },
        'Syllabus Weightings': {
          type: 'files',
          files: {}
        },
        'Key Dates': {
          type: 'files',
          files: {}
        },
        'Common Difficulties': {
          type: 'rich_text',
          rich_text: {}
        },
        'Difficulty Ranking': {
          type: 'rich_text',
          rich_text: {}
        },
        'University Equivalence': {
          type: 'rich_text',
          rich_text: {}
        },
        'Notion Page ID': {
          type: 'rich_text',
          rich_text: {}
        }
      }
    });

    console.log(`✓ Created database: ${database.id}`);

    // Now add all education systems as pages
    for (const system of EDUCATION_SYSTEMS) {
      const page = await notion.pages.create({
        parent: { database_id: database.id },
        properties: {
          'Code': {
            title: [{ text: { content: system.code } }]
          },
          'Name': {
            rich_text: [{ text: { content: system.name } }]
          },
          'Region': {
            select: { name: system.region }
          },
          'Stages': {
            multi_select: system.stages.map(s => ({ name: s }))
          },
          'Grading Scale': {
            rich_text: [{ text: { content: system.grading_scale } }]
          },
          'Grading Description': {
            rich_text: [{ text: { content: system.grading_description } }]
          },
          'Common Difficulties': {
            rich_text: [{ text: { content: system.common_difficulties } }]
          },
          'Difficulty Ranking': {
            rich_text: [{ text: { content: system.difficulty_ranking } }]
          },
          'University Equivalence': {
            rich_text: [{ text: { content: system.university_equivalence } }]
          },
          'Notion Page ID': {
            rich_text: [{ text: { content: system.code } }]
          }
        },
        children: [
          {
            object: 'block',
            type: 'heading_2',
            heading_2: { rich_text: [{ text: { content: 'Exam Structure' } }] }
          },
          {
            object: 'block',
            type: 'paragraph',
            paragraph: { rich_text: [{ text: { content: system.exam_structure } }] }
          },
          {
            object: 'block',
            type: 'heading_2',
            heading_2: { rich_text: [{ text: { content: 'Syllabus Weightings' } }] }
          },
          {
            object: 'block',
            type: 'paragraph',
            paragraph: { rich_text: [{ text: { content: system.syllabus_weightings } }] }
          },
          {
            object: 'block',
            type: 'heading_2',
            heading_2: { rich_text: [{ text: { content: 'Key Dates' } }] }
          },
          {
            object: 'block',
            type: 'paragraph',
            paragraph: { rich_text: [{ text: { content: system.key_dates } }] }
          }
        ]
      });

      console.log(`✓ Added: ${system.code} - ${system.name}`);
    }

    console.log(`\n✓ Successfully created Education Systems database with ${EDUCATION_SYSTEMS.length} entries`);
    console.log(`Database ID: ${database.id}`);
    console.log('\nSave this database ID in your config for the bot to query education context.');

    return database.id;

  } catch (error) {
    console.error('Error creating Notion database:', error.message);
    throw error;
  }
}

// Run if called directly
if (require.main === module) {
  createEducationDatabase()
    .then(dbId => {
      console.log(`\nDatabase ID: ${dbId}`);
      process.exit(0);
    })
    .catch(err => {
      console.error(err);
      process.exit(1);
    });
}

module.exports = { createEducationDatabase, EDUCATION_SYSTEMS };