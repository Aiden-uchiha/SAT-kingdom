/* ===== EDIT THIS FILE (only these values) =====
   Leave SUPABASE_URL empty to run in OFFLINE DEMO MODE (data saved only in this browser).
   The anon key is SAFE to publish: security is enforced by the database (see supabase/schema.sql). */
window.MB_CONFIG = {
  APP_NAME: 'SAT MathBook',
  SUPABASE_URL: '',        // e.g. 'https://abcdxyz.supabase.co'
  SUPABASE_ANON_KEY: '',   // Project Settings > API > anon public key
  // Desmos: the key below is Desmos' public DEMO key, fine for testing only.
  // Before the school launch get your own free key at https://www.desmos.com/my-api
  DESMOS_API_KEY: 'dcb31709b452b1cf9dc26972add0fda6',
  // Students without an email log in with a username; this fake domain turns it into an email for Supabase.
  STUDENT_EMAIL_DOMAIN: 'students.mathbook.test',
  // The 21 topics of MathBook 2.0, in book order. Day N = topic N.
  TOPICS: ['Expressions','Linear Equations','Linear Systems of Equations','Linear Functions','Linear Inequalities',
           'Polynomials','Exponents & Radicals','Functions & Function Notation','Exponential Functions','Quadratics',
           'Percent, Ratio & Proportion','Unit Conversion','Probability','Mean, Median, Mode & Range','Scatterplots',
           'Research Organizing (Margin of Error, Outliers)','Lines & Angles','Triangles','Trigonometry','Circles','Areas & Volumes']
};
