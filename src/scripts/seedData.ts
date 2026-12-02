/* Realistic, fictional seed content. All people and the college are invented. */

export const SEED_PASSWORD = 'Password@123';
export const COLLEGE = 'Riverside Institute of Technology';

export interface SeedUser {
  key: string;
  name: string;
  email: string;
  designation: 'student' | 'teacher';
  department: string;
  course?: string;
  academicYear?: string;
  admissionYear?: number;
  position?: string;
  teachingExperience?: number;
  bio: string;
}

export const SEED_USERS: SeedUser[] = [
  {
    key: 'aarav',
    name: 'Aarav Sharma',
    email: 'aarav.sharma@example.com',
    designation: 'student',
    department: 'Computer Science',
    course: 'B.Tech CSE',
    academicYear: '3rd Year',
    admissionYear: 2023,
    bio: 'Third-year CSE student. I turn messy lecture notes into clean, exam-ready summaries.',
  },
  {
    key: 'priya',
    name: 'Priya Nair',
    email: 'priya.nair@example.com',
    designation: 'student',
    department: 'Electronics & Communication',
    course: 'B.Tech ECE',
    academicYear: '2nd Year',
    admissionYear: 2024,
    bio: 'Circuits, signals and too much coffee. Sharing my handwritten-turned-digital notes.',
  },
  {
    key: 'rohan',
    name: 'Rohan Verma',
    email: 'rohan.verma@example.com',
    designation: 'student',
    department: 'Mechanical Engineering',
    course: 'B.Tech ME',
    academicYear: '4th Year',
    admissionYear: 2022,
    bio: 'Final-year mechanical student, FSAE team member. Thermo and machine design are my thing.',
  },
  {
    key: 'sneha',
    name: 'Sneha Iyer',
    email: 'sneha.iyer@example.com',
    designation: 'student',
    department: 'Commerce',
    course: 'B.Com (Hons)',
    academicYear: '1st Year',
    admissionYear: 2025,
    bio: 'First-year commerce student who loves accounting puzzles and colour-coded notes.',
  },
  {
    key: 'kabir',
    name: 'Kabir Singh',
    email: 'kabir.singh@example.com',
    designation: 'student',
    department: 'Computer Science',
    course: 'BCA',
    academicYear: '2nd Year',
    admissionYear: 2024,
    bio: 'BCA student, web developer in the making. Notes on DBMS, Java and web tech.',
  },
  {
    key: 'meera',
    name: 'Dr. Meera Krishnan',
    email: 'meera.krishnan@example.com',
    designation: 'teacher',
    department: 'Computer Science',
    position: 'Associate Professor',
    teachingExperience: 12,
    bio: 'Associate Professor of Computer Science. Research in distributed systems; I teach OS and Algorithms.',
  },
  {
    key: 'arjun',
    name: 'Prof. Arjun Mehta',
    email: 'arjun.mehta@example.com',
    designation: 'teacher',
    department: 'Electronics & Communication',
    position: 'Assistant Professor',
    teachingExperience: 7,
    bio: 'I teach Digital Electronics and Signals & Systems. Office hours: Tue/Thu 3-5 pm.',
  },
  {
    key: 'kavita',
    name: 'Dr. Kavita Rao',
    email: 'kavita.rao@example.com',
    designation: 'teacher',
    department: 'Mathematics',
    position: 'Professor & Head of Department',
    teachingExperience: 18,
    bio: 'Head of Mathematics. Engineering Mathematics, Probability and Linear Algebra for all branches.',
  },
];

export interface SeedNote {
  by: string;
  title: string;
  subject: string;
  department: string;
  course: string;
  academicYear: string;
  semester: number;
  format: 'pdf' | 'txt';
  description: string;
  sections: { heading: string; points: string[] }[];
}

export const SEED_NOTES: SeedNote[] = [
  {
    by: 'aarav',
    title: 'Operating Systems - Process Scheduling Cheat Sheet',
    subject: 'Operating Systems',
    department: 'Computer Science',
    course: 'B.Tech CSE',
    academicYear: '3rd Year',
    semester: 5,
    format: 'pdf',
    description: 'FCFS, SJF, SRTF, Round Robin and Priority scheduling with worked Gantt chart examples and formulas for waiting/turnaround time.',
    sections: [
      { heading: 'Key formulas', points: ['Turnaround time = Completion time - Arrival time', 'Waiting time = Turnaround time - Burst time', 'Response time = First run - Arrival time'] },
      { heading: 'Algorithms at a glance', points: ['FCFS: simple, suffers from the convoy effect', 'SJF: optimal average waiting time, needs burst prediction', 'Round Robin: time quantum q; too small q means context-switch overhead'] },
      { heading: 'Exam tips', points: ['Always draw the Gantt chart first', 'Watch for ties: break by arrival order unless stated', 'Starvation in priority scheduling is solved with aging'] },
    ],
  },
  {
    by: 'aarav',
    title: 'Computer Networks - TCP/IP Model Complete Notes',
    subject: 'Computer Networks',
    department: 'Computer Science',
    course: 'B.Tech CSE',
    academicYear: '3rd Year',
    semester: 5,
    format: 'pdf',
    description: 'Layer-by-layer explanation of the TCP/IP stack, TCP handshake, flow vs congestion control and subnetting practice problems.',
    sections: [
      { heading: 'Layers', points: ['Application: HTTP, DNS, SMTP', 'Transport: TCP (reliable) and UDP (fast, connectionless)', 'Internet: IP addressing and routing', 'Link: framing, MAC addresses'] },
      { heading: 'TCP essentials', points: ['3-way handshake: SYN, SYN-ACK, ACK', 'Sliding window provides flow control', 'Slow start and AIMD provide congestion control'] },
      { heading: 'Subnetting', points: ['/26 gives 64 addresses, 62 usable hosts', 'Network ID: AND the IP with the mask'] },
    ],
  },
  {
    by: 'kabir',
    title: 'DBMS Normalization - 1NF to BCNF with Examples',
    subject: 'Database Management Systems',
    department: 'Computer Science',
    course: 'BCA',
    academicYear: '2nd Year',
    semester: 3,
    format: 'pdf',
    description: 'Step-by-step normalization of a messy student-course table, functional dependencies, closures and candidate keys.',
    sections: [
      { heading: 'Functional dependencies', points: ['X -> Y means X determines Y', 'Closure X+ finds all attributes determined by X', 'A candidate key is a minimal superkey'] },
      { heading: 'Normal forms', points: ['1NF: atomic values only', '2NF: no partial dependency on a composite key', '3NF: no transitive dependency', 'BCNF: every determinant is a candidate key'] },
    ],
  },
  {
    by: 'kabir',
    title: 'SQL Queries Practice Set with Solutions',
    subject: 'Database Management Systems',
    department: 'Computer Science',
    course: 'BCA',
    academicYear: '2nd Year',
    semester: 3,
    format: 'txt',
    description: '40 practice SQL queries (joins, GROUP BY, subqueries, window functions) with expected output.',
    sections: [
      { heading: 'Joins', points: ['INNER JOIN returns matching rows only', 'LEFT JOIN keeps all rows from the left table', 'SELECT s.name, c.title FROM students s JOIN enrolments e ON e.sid = s.id JOIN courses c ON c.id = e.cid;'] },
      { heading: 'Aggregation', points: ['SELECT dept, AVG(marks) FROM results GROUP BY dept HAVING AVG(marks) > 70;', 'WHERE filters rows, HAVING filters groups'] },
      { heading: 'Window functions', points: ['RANK() OVER (PARTITION BY dept ORDER BY marks DESC)', 'Use ROW_NUMBER() for top-N per group'] },
    ],
  },
  {
    by: 'meera',
    title: 'Design and Analysis of Algorithms - Unit 2: Divide & Conquer',
    subject: 'Algorithms',
    department: 'Computer Science',
    course: 'B.Tech CSE',
    academicYear: '2nd Year',
    semester: 4,
    format: 'pdf',
    description: 'Official lecture notes for Unit 2: Master theorem, merge sort, quicksort analysis, Strassen multiplication and closest pair.',
    sections: [
      { heading: 'Master theorem', points: ['T(n) = aT(n/b) + f(n)', 'Case 1: f(n) = O(n^(log_b a - e)) gives T(n) = Theta(n^log_b a)', 'Case 2: equal growth adds a log n factor', 'Case 3: f dominates, subject to the regularity condition'] },
      { heading: 'Sorting', points: ['Merge sort: Theta(n log n) always, O(n) extra space', 'Quicksort: average Theta(n log n), worst Theta(n^2); randomise the pivot'] },
      { heading: 'Further reading', points: ['CLRS chapter 4', 'Practice: solve 10 recurrences from the problem sheet'] },
    ],
  },
  {
    by: 'meera',
    title: 'Operating Systems - Deadlocks Lecture Notes',
    subject: 'Operating Systems',
    department: 'Computer Science',
    course: 'B.Tech CSE',
    academicYear: '3rd Year',
    semester: 5,
    format: 'pdf',
    description: 'Coffman conditions, resource allocation graphs, Banker\'s algorithm with a full worked example, and detection/recovery strategies.',
    sections: [
      { heading: 'Coffman conditions', points: ['Mutual exclusion', 'Hold and wait', 'No preemption', 'Circular wait'] },
      { heading: "Banker's algorithm", points: ['Need = Max - Allocation', 'Find a process whose Need <= Available, release its resources, repeat', 'If all processes finish, the state is safe'] },
    ],
  },
  {
    by: 'priya',
    title: 'Digital Electronics - K-Map Simplification Notes',
    subject: 'Digital Electronics',
    department: 'Electronics & Communication',
    course: 'B.Tech ECE',
    academicYear: '2nd Year',
    semester: 3,
    format: 'pdf',
    description: '2, 3 and 4-variable Karnaugh maps, don\'t-care conditions, SOP vs POS, with 12 solved problems.',
    sections: [
      { heading: 'Rules', points: ['Group sizes must be powers of two', 'Groups may wrap around the edges', 'Use the largest possible groups, as few as possible'] },
      { heading: "Don't-care conditions", points: ['Treat X as 1 only if it makes a group bigger', 'Common in BCD circuits (inputs 10-15 never occur)'] },
    ],
  },
  {
    by: 'priya',
    title: 'Network Theory - Thevenin & Norton Quick Revision',
    subject: 'Network Theory',
    department: 'Electronics & Communication',
    course: 'B.Tech ECE',
    academicYear: '2nd Year',
    semester: 3,
    format: 'txt',
    description: 'One-page revision of Thevenin, Norton, superposition and maximum power transfer theorems.',
    sections: [
      { heading: 'Thevenin', points: ['Vth = open-circuit voltage across the load terminals', 'Rth = resistance seen with independent sources killed'] },
      { heading: 'Norton', points: ['In = short-circuit current', 'Rn = Rth; In = Vth / Rth'] },
      { heading: 'Max power transfer', points: ['RL = Rth', 'Pmax = Vth^2 / (4 Rth)'] },
    ],
  },
  {
    by: 'arjun',
    title: 'Signals & Systems - Fourier Transform Lecture Pack',
    subject: 'Signals and Systems',
    department: 'Electronics & Communication',
    course: 'B.Tech ECE',
    academicYear: '2nd Year',
    semester: 4,
    format: 'pdf',
    description: 'Continuous-time Fourier transform, properties table, common transform pairs and solved university questions.',
    sections: [
      { heading: 'Properties', points: ['Linearity', 'Time shift: x(t - t0) <-> e^(-jw t0) X(w)', 'Convolution in time = multiplication in frequency', "Parseval's theorem: energy is preserved"] },
      { heading: 'Common pairs', points: ['rect(t) <-> sinc', 'e^(-at)u(t) <-> 1/(a + jw)', 'delta(t) <-> 1'] },
    ],
  },
  {
    by: 'arjun',
    title: 'Digital Electronics - Flip-Flops and Counters',
    subject: 'Digital Electronics',
    department: 'Electronics & Communication',
    course: 'B.Tech ECE',
    academicYear: '2nd Year',
    semester: 3,
    format: 'pdf',
    description: 'SR, JK, D and T flip-flops, excitation tables, and design of synchronous mod-N counters.',
    sections: [
      { heading: 'Flip-flops', points: ['JK with J=K=1 toggles', 'D flip-flop: Q(next) = D', 'Race-around is fixed by master-slave configuration'] },
      { heading: 'Counter design steps', points: ['Draw the state diagram', 'Build the excitation table', 'Simplify with K-maps', 'Draw the circuit'] },
    ],
  },
  {
    by: 'rohan',
    title: 'Thermodynamics - Laws, Cycles and Solved Numericals',
    subject: 'Thermodynamics',
    department: 'Mechanical Engineering',
    course: 'B.Tech ME',
    academicYear: '2nd Year',
    semester: 3,
    format: 'pdf',
    description: 'Zeroth to third law, Carnot, Otto, Diesel and Rankine cycles with 15 solved numericals from previous papers.',
    sections: [
      { heading: 'Laws', points: ['First law: dQ = dU + dW', 'Second law: no engine is more efficient than a Carnot engine', 'Entropy change for a reversible process: dS = dQ/T'] },
      { heading: 'Cycle efficiencies', points: ['Carnot: 1 - Tc/Th', 'Otto: 1 - 1/r^(gamma - 1)', 'Diesel efficiency is lower than Otto at the same compression ratio'] },
    ],
  },
  {
    by: 'rohan',
    title: 'Machine Design - Shafts, Keys and Couplings',
    subject: 'Machine Design',
    department: 'Mechanical Engineering',
    course: 'B.Tech ME',
    academicYear: '4th Year',
    semester: 7,
    format: 'pdf',
    description: 'Design of shafts under combined loading (ASME code), types of keys, and flange coupling design procedure.',
    sections: [
      { heading: 'Shaft design', points: ['Equivalent torque Te = sqrt(M^2 + T^2)', 'Use ASME shock and fatigue factors Km and Kt', 'Check deflection and critical speed'] },
      { heading: 'Keys', points: ['Sunk, saddle, feather and Woodruff keys', 'Check the key in shear and crushing'] },
    ],
  },
  {
    by: 'rohan',
    title: 'Fluid Mechanics - Bernoulli & Flow Measurement',
    subject: 'Fluid Mechanics',
    department: 'Mechanical Engineering',
    course: 'B.Tech ME',
    academicYear: '3rd Year',
    semester: 5,
    format: 'txt',
    description: 'Bernoulli\'s equation, venturimeter, orifice meter and pitot tube derivations in a compact format.',
    sections: [
      { heading: 'Bernoulli', points: ['p/(rho g) + v^2/(2g) + z = constant along a streamline', 'Assumes steady, incompressible, inviscid flow'] },
      { heading: 'Venturimeter', points: ['Q = Cd A1 A2 sqrt(2gh) / sqrt(A1^2 - A2^2)', 'Cd is typically 0.95 - 0.99'] },
    ],
  },
  {
    by: 'sneha',
    title: 'Financial Accounting - Journal, Ledger & Trial Balance',
    subject: 'Financial Accounting',
    department: 'Commerce',
    course: 'B.Com (Hons)',
    academicYear: '1st Year',
    semester: 1,
    format: 'pdf',
    description: 'Golden rules of accounting, journal entries for 25 common transactions, posting to ledger and preparing a trial balance.',
    sections: [
      { heading: 'Golden rules', points: ['Personal account: debit the receiver, credit the giver', 'Real account: debit what comes in, credit what goes out', 'Nominal account: debit expenses and losses, credit incomes and gains'] },
      { heading: 'Trial balance', points: ['Lists all ledger balances', 'Total debits must equal total credits', 'Errors of omission are not revealed by a trial balance'] },
    ],
  },
  {
    by: 'sneha',
    title: 'Business Economics - Demand & Elasticity Summary',
    subject: 'Business Economics',
    department: 'Commerce',
    course: 'B.Com (Hons)',
    academicYear: '1st Year',
    semester: 1,
    format: 'pdf',
    description: 'Law of demand, determinants, price/income/cross elasticity with diagrams explained in words and practice MCQs.',
    sections: [
      { heading: 'Elasticity', points: ['Ed = % change in quantity / % change in price', 'Ed > 1: elastic; Ed < 1: inelastic', 'Necessities are usually inelastic'] },
      { heading: 'Exceptions to the law of demand', points: ['Giffen goods', 'Veblen (prestige) goods', 'Expectation of future price rise'] },
    ],
  },
  {
    by: 'kavita',
    title: 'Engineering Mathematics I - Matrices and Eigenvalues',
    subject: 'Engineering Mathematics',
    department: 'Mathematics',
    course: 'B.Tech (All Branches)',
    academicYear: '1st Year',
    semester: 1,
    format: 'pdf',
    description: 'Rank, consistency of linear systems, eigenvalues and eigenvectors, Cayley-Hamilton theorem and diagonalisation. Official course notes.',
    sections: [
      { heading: 'Eigenvalues', points: ['Solve det(A - lambda I) = 0', 'Sum of eigenvalues = trace(A)', 'Product of eigenvalues = det(A)'] },
      { heading: 'Cayley-Hamilton', points: ['Every square matrix satisfies its own characteristic equation', 'Use it to compute A inverse and high powers of A'] },
    ],
  },
  {
    by: 'kavita',
    title: 'Probability & Statistics - Distributions Handout',
    subject: 'Probability and Statistics',
    department: 'Mathematics',
    course: 'B.Tech (All Branches)',
    academicYear: '2nd Year',
    semester: 4,
    format: 'pdf',
    description: 'Binomial, Poisson, Normal and Exponential distributions with mean/variance table and 20 practice problems.',
    sections: [
      { heading: 'Distributions', points: ['Binomial: mean np, variance npq', 'Poisson: mean = variance = lambda', 'Normal: standardise with z = (x - mu) / sigma'] },
      { heading: "Bayes' theorem", points: ['P(A|B) = P(B|A) P(A) / P(B)', 'Classic use: medical test false positives'] },
    ],
  },
  {
    by: 'kavita',
    title: 'Engineering Mathematics II - Laplace Transforms',
    subject: 'Engineering Mathematics',
    department: 'Mathematics',
    course: 'B.Tech (All Branches)',
    academicYear: '1st Year',
    semester: 2,
    format: 'txt',
    description: 'Standard Laplace transforms, shifting theorems, inverse transforms by partial fractions, and solving ODEs.',
    sections: [
      { heading: 'Standard transforms', points: ['L{1} = 1/s', 'L{e^(at)} = 1/(s - a)', 'L{sin at} = a/(s^2 + a^2)'] },
      { heading: 'Solving ODEs', points: ["L{y'} = sY - y(0)", "L{y''} = s^2 Y - s y(0) - y'(0)", 'Solve for Y(s), then invert'] },
    ],
  },
  {
    by: 'aarav',
    title: 'Data Structures - Trees & Graphs Revision Notes',
    subject: 'Data Structures',
    department: 'Computer Science',
    course: 'B.Tech CSE',
    academicYear: '2nd Year',
    semester: 3,
    format: 'pdf',
    description: 'BST operations, AVL rotations, heaps, BFS/DFS, Dijkstra and MST algorithms with complexity table.',
    sections: [
      { heading: 'Trees', points: ['BST search is O(h); a balanced tree has h = log n', 'AVL: balance factor in {-1, 0, 1}; LL, RR, LR, RL rotations', 'Heap insert and delete are O(log n)'] },
      { heading: 'Graphs', points: ['BFS gives shortest paths in unweighted graphs', 'Dijkstra: O((V + E) log V) with a binary heap, no negative edges', 'Kruskal uses union-find; Prim grows from a vertex'] },
    ],
  },
  {
    by: 'priya',
    title: 'Analog Electronics - Op-Amp Circuits Notes',
    subject: 'Analog Electronics',
    department: 'Electronics & Communication',
    course: 'B.Tech ECE',
    academicYear: '2nd Year',
    semester: 4,
    format: 'pdf',
    description: 'Ideal op-amp assumptions, inverting/non-inverting amplifiers, integrator, differentiator and comparator circuits.',
    sections: [
      { heading: 'Ideal op-amp', points: ['Infinite gain and input impedance, zero output impedance', 'Virtual short: V+ = V- under negative feedback'] },
      { heading: 'Gain formulas', points: ['Inverting: -Rf/Rin', 'Non-inverting: 1 + Rf/Rin', 'Integrator output = -(1/RC) times the integral of Vin'] },
    ],
  },
];
