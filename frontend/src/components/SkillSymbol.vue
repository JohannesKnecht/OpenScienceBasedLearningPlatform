<script lang="ts">
// One shared path table for the whole graph. Leave the marker colour and
// selection treatment to the host, including for unfamiliar lesson IDs.
const fallback = 'M3 5q5-2 9 1 4-3 9-1v14q-5-2-9 1-4-3-9-1ZM12 6v14'
const paths = new Map(
  Object.entries({
    // Programs, values and decisions
    program: 'M5 4h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2V6q0-2 2-2ZM7 9l3 3-3 3m6 0h4',
    'input-output': 'M3 7h17m-4-4 4 4-4 4M21 17H4m4-4-4 4 4 4',
    'first-print': 'M6 8V3h12v5M6 17H3V8h18v9h-3M6 13h12v8H6zM9 17h6',
    'name-value': 'M3 4h9l9 9-8 8-10-10ZM7 8a1 1 0 1 0 2 0 1 1 0 1 0-2 0Z',
    assignment: 'M4 20l1-5L17 3l4 4L9 19ZM14 6l4 4m-5 10h8',
    'value-types': 'M12 3l5 8H7ZM3 15h6v6H3ZM14 18a3.5 3.5 0 1 0 7 0 3.5 3.5 0 0 0-7 0',
    expressions: 'M3 6h7M6.5 2.5v7M14 6h7M4 15l5 5m0-5-5 5m10-4h7m-7 4h7',
    comparisons: 'M12 3v17M7 21h10M4 6h16M6 6l-4 9q4 4 8 0ZM18 6l-4 9q4 4 8 0Z',
    booleans:
      'M2 12a6.5 6.5 0 1 0 13 0 6.5 6.5 0 0 0-13 0ZM9 12a6.5 6.5 0 1 0 13 0 6.5 6.5 0 0 0-13 0Z',
    conditionals: 'M12 3l5 5-5 5-5-5ZM7 8H3v9m-2-2 2 2 2-2M17 8h4v9m-2-2 2 2 2-2M12 13v8',
    'compound-branches': 'M12 2v4M5 11V6h14v5M5 11l4 4-4 4-4-4ZM19 11l4 4-4 4-4-4Z',

    // Collections, repetition and functions
    strings: 'M4 12V6h6v6q0 5-5 6l2-6ZM14 12V6h6v6q0 5-5 6l2-6Z',
    lists: 'M4 6h1m4 0h11M4 12h1m4 0h11M4 18h1m4 0h11',
    'list-slices': 'M5 5H2v14h3M19 5h3v14h-3M8 8h8v8H8zM12 8v8',
    dictionaries: 'M12 15a5 5 0 1 1-2-4l8-8h3v4h-3v3h-3ZM6.5 16.5h.5',
    loops: 'M4 10a8.3 8.3 0 0 1 15-3l1 2m0-5v5h-5M20 14a8.3 8.3 0 0 1-15 3l-1-2m0 5v-5h5',
    'range-loops': 'M3 15h18M4 12v6m5-4v2m6-2v2m5-4v6M4 7h15m-3-3 3 3-3 3',
    functions: 'M7 5h10v14H7zM2 12h5m10 0h5M10 15l4-6',
    'return-values': 'M20 5v6q0 4-4 4H4m5-5-5 5 5 5',
    tracing: 'M2 13h5l3-9 4 16 3-7h5',
    parameters: 'M3 6h18M3 12h18M3 18h18M8 3v6m8 0v6m-5 0v6',
    'list-updates': 'M3 5h15M3 11h8m-8 6h6m4 0h8m-4-4v8',
    'list-aliases':
      'M8 16l8-8M5 14l-1 1a4 4 0 0 0 6 6l4-4q2-2 0-5M19 10l1-1a4 4 0 0 0-6-6l-4 4q-2 2 0 5',
    'key-membership': 'M3 8a5 5 0 1 0 10 0A5 5 0 1 0 3 8M12 11l8 8m-2-2 3-3M3 18l3 3 5-6',
    'while-loops': 'M4 11a8 8 0 1 1 2 6M4 6v5h5M12 9l3 3-3 3-3-3Z',
    'looping-collections': 'M6 5H4v14h2M18 5h2v14h-2M9 8h6m-6 4h6m-6 4h6',
    'input-conversion': 'M2 6h6v12H2zM16 6h6v12h-6M8 12h8m-3-3 3 3-3 3',
    exceptions: 'M12 3l10 17H2ZM12 9v5m0 3v.2',
    modules: 'M12 2L3 7v10l9 5 9-5V7ZM3 7l9 5 9-5M12 12v10m-5-17 9 5',
    'text-files': 'M5 3h9l5 5v13H5ZM14 3v6h5M8 13h8m-8 4h5',
    'file-lines': 'M4 5h16M4 10h11m-11 5h16m-16 5h9',
    'write-text': 'M13 21H4V3h12v4M8 17l1-4 9-9 3 3-9 9ZM15 7l3 3',
    'decompose-functions': 'M3 3h7v7H3zM14 14h7v7h-7zM14 6h4v4M10 18H6v-4',
    'capstone-python': 'M12 4a9 9 0 1 1 0 18 9 9 0 1 1 0-18M10 2h4M12 8v5l4 2',

    // Algorithms and software development
    'cs-bits': 'M2 17v-6h5v6h5V6h5v11h5',
    'cs-logic': 'M7 5h4a7 7 0 0 1 0 14H7ZM2 9h5m-5 6h5m11-3h4',
    'cs-proof': 'M12 2l8 4v6q0 6-8 10-8-4-8-10V6ZM8 12l3 3 5-6',
    'cs-cost': 'M3 3v18h18M6 17q11 0 14-14M6 13l6-6',
    'cs-search': 'M3 10a7 7 0 1 0 14 0 7 7 0 1 0-14 0M15 15l6 6M10 7v6',
    'cs-queue': 'M3 5h18M3 19h18M4 9h5v6H4ZM12 9h5v6h-5ZM20 9l2 3-2 3',
    'cs-bfs': 'M10 3h4v4h-4zM12 7v5M5 16v-4h14v4M3 16h4v4H3zM17 16h4v4h-4z',
    'reproduce-bug':
      'M6 12a6 6 0 1 1 12 0v3a6 6 0 1 1-12 0ZM6 12h12m-6 0v9m-3-14L6 3m9 4 3-4M3 10l3 2m12 0 3-2M3 18l3-2m12 0 3 2',
    'unit-tests': 'M8 5H4v16h16V5h-4M8 3h8v5H8ZM8 14l3 3 5-6',
    'boundary-cases': 'M3 4v16M21 4v16M3 12h18M9 8l-4 4 4 4m6-8 4 4-4 4',
    'version-control':
      'M4 5a2 2 0 1 1 4 0 2 2 0 1 1-4 0M4 19a2 2 0 1 1 4 0 2 2 0 1 1-4 0M16 6a2 2 0 1 1 4 0 2 2 0 1 1-4 0M6 7v10M18 8q0 6-6 6H6',
    'small-commits': 'M2 12h6m8 0h6M8 12a4 4 0 1 0 8 0 4 4 0 1 0-8 0ZM12 3v2m0 14v2',
    'regression-tests': 'M4 10a8 8 0 1 1 0 5M4 5v5h5M9 13l2 2 5-6',

    // Machine learning
    'ml-examples': 'M3 4h11v16H3ZM3 9h11M3 14h11M8.5 4v16M17 12h5m-3-3 3 3-3 3',
    'ml-split': 'M2 5h11v14H2ZM2 10h11M2 14h11M17 5h5v14h-5ZM17 10h5m-5 4h5',
    'ml-neighbors':
      'M2 13a8 8 0 1 0 16 0 8 8 0 1 0-16 0M8 13h4m-2-2v4M6 10h.5m6.5-1h.5M7 17h.5M20 4h.5M21 19h.5',
    'ml-scale': 'M3 3v18m18-18v18M6 8h12m-3-3 3 3-3 3M6 16h12m-9-3-3 3 3 3',
    'ml-linear': 'M3 3v18h18M6 17 21 5M7 11h.5m5-5h.5m0 10h.5m5-5h.5',
    'ml-loss': 'M3 21 21 8M9 4h10v10H9ZM7 4a2 2 0 1 0 4 0 2 2 0 1 0-4 0',
    'ml-descent': 'M2 4q10 33 20 0M7 4l5 8m-5-1 5 1 1-5',
    'ml-penalty': 'M9 10V4h6v6M2 15h6m-3-3 3 3-3 3m17-3h-6m3-3-3 3 3 3M12 12v8M6 21h12',
    'ml-validation': 'M3 8h5m-5 5h4m-4 5h4M10 5h11v15H10ZM13 12l2 2 3-4',
    'ml-counts': 'M3 3h18v18H3zM12 3v18M3 12h18M6 15l3 3m0-3-3 3M15 6l3 3m0-3-3 3',
    'ml-rates': 'M3 21 21 3M3 6a3 3 0 1 0 6 0 3 3 0 1 0-6 0M15 18a3 3 0 1 0 6 0 3 3 0 1 0-6 0',
    'ml-threshold': 'M12 3v18M2 13h7m6-4h7m-3.5-3.5v7M2 18h7m6 0h7',

    // Artificial intelligence
    'ai-agent': 'M12 3v4M3 11q0-4 4-4h10q4 0 4 4v5q0 4-4 4H7q-4 0-4-4ZM8 12v2m8-2v2M10 3h4',
    'ai-state':
      'M2 12a3 3 0 1 0 6 0 3 3 0 1 0-6 0M16 12a3 3 0 1 0 6 0 3 3 0 1 0-6 0M6 6q6-6 12 0m-4 0h4V2M18 18q-6 6-12 0m4 0H6v4',
    'ai-frontier': 'M12 3v5M4 13V8h16v5m-8-5v5M2 16h4v4H2ZM10 16h4v4h-4ZM18 16h4v4h-4Z',
    'ai-ucs': 'M4 4h12a4 4 0 0 1 0 8H8a4 4 0 0 0 0 8h12m-3-3 3 3-3 3M5 2v4m5-4v4',
    'ai-heuristic': 'M3 12a9 9 0 1 0 18 0 9 9 0 1 0-18 0M7 17l3-7 7-3-3 7ZM10 10l4 4',
    'ai-astar': 'M2 20 8 4l6 16M5 14h6M18 3v10m-4-8 8 6m-8 0 8-6',
    'ai-minimax': 'M12 2l5 7H7ZM12 9l-6 6m6-6 6 6M2 15h8l-4 7ZM14 15h8l-4 7Z',
    'ai-pruning': 'M12 3v5M5 18V8h14v4M2 18h6M16 15l6 6m0-6-6 6',
    'ai-conditional':
      'M2 18V6h3a3 3 0 0 1 0 6H2M12 3v18M16 6h3a3 3 0 0 1 0 6h-3V6Zm0 6v6h3a3 3 0 0 0 0-6',
    'ai-bayes': 'M3 18v-6m4 6V7m10 11v-4m4 4V3M10 10h6m-3-3 3 3-3 3M2 21h20',
    'ai-utility': 'M4 7h16M12 3v14m-5 4 5-4 5 4M5 7l-3 7h6ZM19 7l-3 7h6Z',
    'ai-information': 'M3 12a9 9 0 1 0 18 0 9 9 0 1 0-18 0M12 7v.5M10 11h2v6m-2 0h4',

    // School mathematics
    'school-counting': 'M4 5v14m5-14v14m5-14v14m5-14v14M2 16 22 8',
    'school-place': 'M2 20h20M5 4v16m7-16v16m7-16v16M3 16h4M10 16h4m-4-4h4M17 16h4m-4-4h4m-4-4h4',
    'school-addition': 'M3 12h18M12 3v18',
    'school-subtraction': 'M3 12h18',
    'school-multiplication': 'M5 5l14 14m0-14L5 19',
    'school-division':
      'M3 12h18M11 5a1 1 0 1 0 2 0 1 1 0 1 0-2 0M11 19a1 1 0 1 0 2 0 1 1 0 1 0-2 0',
    'school-fractions': 'M12 3a9 9 0 1 0 9 9h-9ZM15 2v7h7q-1-6-7-7Z',
    'school-equivalent': 'M2 5h6v14H2ZM2 12h6M16 5h6v14h-6ZM16 12h6M19 5v14M10.5 10h3m-3 4h3',
    'school-decimals': 'M2 9a4 4 0 0 1 8 0v6a4 4 0 0 1-8 0ZM13 19h.5M17 8l3-3v14m-2 0h4',
    'school-perimeter': 'M3 6h18v12H3ZM7 3h10M7 21h10M1 10v4m22-4v4',
    'school-signs': 'M2 13h20M12 10v6M4 11v4m16-4v4M3 6h4m10 0h4m-2-2v4',
    'school-fraction-sums': 'M3 5h5v14H3ZM3 12h5M10 12h4m-2-2v4M16 5h5v14h-5ZM16 12h5',
    'school-fraction-products': 'M3 3h18v18H3zM3 12h18M9 3v18m6-18v18M6 6v3m6-3v3',
    'school-ratio': 'M3 7h6v10H3ZM15 3h6v18h-6ZM12 10v.2m0 4v.2',
    'school-percent':
      'M4 20 20 4M3 7a3 3 0 1 0 6 0 3 3 0 1 0-6 0M15 17a3 3 0 1 0 6 0 3 3 0 1 0-6 0',
    'school-variable': 'M3 4h18v16H3ZM9 9l6 6m0-6-6 6',
    'school-distribute': 'M3 12h4q4 0 4-4t4-4h6m-3-2 3 2-3 3M7 12q4 0 4 4t4 4h6m-3-3 3 3-3 2',
    'school-equation': 'M2 9l6 6m0-6-6 6m8-5h4m-4 4h4M17 7h5v10h-5Z',
    'school-coordinates': 'M2 15h20M8 3v18M12 6h1m5 5v.5M16 6a2 2 0 1 0 4 0 2 2 0 1 0-4 0',
    'school-line': 'M3 3v18h18M6 17 20 3M10 13h7V6',
    'school-powers': 'M3 10l9 10m0-10-9 10M15 5q0-2 3-2 4 0 2 3l-5 5h6',
    'school-roots': 'M2 12h4l4 8 4-16h8',
    'school-pythagoras': 'M3 3v18h18ZM3 16h5v5M7 7l2-2m3 7 2-2m3 7 2-2',
    'school-similarity': 'M2 5h7v7ZM9 21V10l12 11Z',
    'school-trig': 'M2 19h19V4ZM10 19q0-3-2-5m9 5v-4h4',
    'school-quadratic': 'M2 5q10 33 20 0M2 14h20M12 3v4m0 4v4',
    'school-exponential': 'M3 3v18h18M6 17q11 0 13-14',
    'school-log': 'M3 12h18M6 3v18M8 20Q8 6 21 4',
    'school-probability': 'M3 3h18v18H3ZM7 7h.5m9 0h.5M7 17h.5m9 0h.5M12 12h.5',
    'school-slope': 'M2 20Q13 20 17 3M5 21 21 5M11 15a2 2 0 1 0 4 0 2 2 0 1 0-4 0',

    // Engineering mathematics
    'eng-linear': 'M3 3v18h18M6 6l13 11M6 17 20 4',
    'eng-dot': 'M3 20h18M3 20 17 5m-6 0h6v6M17 14v1m0 3v2',
    'eng-rate': 'M3 21Q14 21 17 3M5 19 21 5M11 12a2 2 0 1 0 4 0 2 2 0 1 0-4 0',
    'eng-area': 'M3 3v17h18M3 16Q8 3 21 5M8 10v10m5-14v14m5-15v15',
    'eng-decay': 'M3 3v18h18M6 4q2 13 15 13',
    'eng-complex': 'M12 3v18M3 12h18M12 12l6-6M16 5a2 2 0 1 1 4 0 2 2 0 1 1-4 0',
    'eng-phase': 'M2 12q5-14 10 0t10 0M2 16q5-14 10 0t10 0',
    'eng-harmonic': 'M2 12q5-14 10 0t10 0M4 20 12 4m0 5V4H7',

    // Mechanics and fields
    'ap-motion': 'M3 7h7M2 12h6m-5 5h7M12 12a5 5 0 1 0 10 0 5 5 0 1 0-10 0',
    'ap-force': 'M8 8h8v8H8ZM2 12h6m8 0h6M5 9l-3 3 3 3m14-6 3 3-3 3',
    'ap-work': 'M2 20h20M4 12h6v6H4ZM11 11l8-8m-6 0h6v6',
    'ap-energy': 'M4 20V4m0 16h16M8 16v-6m5 6V7m5 9V3',
    'ap-spring': 'M6 2h12m-6 0v3l-5 2 10 3-10 3 5 2v2m-4 0h8v5H8Z',
    'ap-damping': 'M2 12Q5-5 8 12t5 2q2-7 4-2t5 0',
    'em-field':
      'M8 12a4 4 0 1 0 8 0 4 4 0 1 0-8 0M12 2v3m0 14v3M2 12h3m14 0h3M5 5l2 2m10 10 2 2M5 19l2-2M17 7l2-2',
    'em-voltage': 'M2 12h7M9 4v16M15 8v8m0-4h7M2 6h4M4 4v4m14 0h4',
    'em-current': 'M2 12h20m-6-6 6 6-6 6M3 6h5M3 18h5',
    'em-cap': 'M2 12h7M9 4v16M15 4v16M15 12h7',
    'em-flux': 'M3 13q9-8 18 0-9 8-18 0ZM12 21V3M8 7l4-4 4 4',
    'em-coil': 'M2 14h2c0-8 5-8 5 0 0-8 6-8 6 0 0-8 5-8 5 0h2',
    'em-storage': 'M3 7h16v10H3ZM19 10h3v4h-3M7 10v4m4-4v4m4-4v4',

    // Circuits and system response
    'ee-resistor': 'M2 12h3l2-5 3 10 4-10 3 10 2-5h3',
    'ee-node': 'M2 12h7m6 0h7M12 2v7m0 6v7M9 12a3 3 0 1 0 6 0 3 3 0 1 0-6 0',
    'ee-loop': 'M3 9V4h18v16H3v-6M9 9a4 4 0 1 1 0 6M8 7v4h4',
    'ee-power': 'M14 2 5 14h6l-1 8 9-13h-6Z',
    'ee-divider': 'M9 2v3m-3 0h6v5H6ZM9 10v4m-3 0h6v5H6Zm3 5v3M9 12h11',
    'ee-parallel': 'M2 12h3V6h4m6 0h4v6h3M5 12v6h4m6 0h4v-6M9 4h6v4H9zM9 16h6v4H9z',
    'ee-load': 'M6 2v2M4 4h4v5H4ZM6 9v5M4 14h4v5H4ZM6 11h12v3M16 14h4v5h-4ZM6 19v3h12v-3',
    'ee-nodal':
      'M5 16V9l7-5 7 5v7M5 9h14M3 18a2 2 0 1 0 4 0 2 2 0 1 0-4 0M17 18a2 2 0 1 0 4 0 2 2 0 1 0-4 0',
    'ee-port': 'M21 6H6v3m0 6v3h15M3 12a3 3 0 1 0 6 0 3 3 0 1 0-6 0M19 4v4m0 8v4',
    'ee-rc': 'M3 3v18h18M6 18Q8 5 21 5',
    'ee-rl': 'M3 5h8l6 14h5M3 19h5M18 5h3',
    'ee-ringing': 'M2 12C3 0 6 0 7 12s4 10 5 0 4-6 5 0 3 4 5 0',
    'ee-impedance': 'M4 19h16V5ZM4 15l10-9m-5 0h5v5',
    'ee-series-ac': 'M2 19C13 19 7 4 12 4s-1 15 10 15',
    'ee-real-power': 'M3 19h18L3 4ZM3 15h4v4M11 19q0-4-3-5',
    'ee-filter': 'M2 5h5C16 5 10 19 22 19M12 3v3m0 12v3',
    'ee-design':
      'M3 18a10 10 0 1 1 18 0M12 15l5-6M10 17a2 2 0 1 0 4 0 2 2 0 1 0-4 0M6 12l1 1m5-7v1',

    // Civil engineering
    'ce1-site': 'M3 3h18v18H3zM7 16h7V8H7ZM17 14V6m-2 2 2-2 2 2',
    'ce1-grade': 'M2 19h20V6ZM6 16v3m5-6v6m5-9v9',
    'ce1-section': 'M2 6h5l2 12h6l2-12h5M3 10l-1 1m5 1-4 4m15-4 4-4m-5 10 5-5',
    'ce1-quantity':
      'M2 5h12v10H2ZM14 9h5l3 4v2h-8M4 17a2 2 0 1 0 4 0 2 2 0 1 0-4 0M16 17a2 2 0 1 0 4 0 2 2 0 1 0-4 0',
    'ce1-rain': 'M6 13a4 4 0 0 1 1-8 6 6 0 0 1 11 1 3.5 3.5 0 0 1 0 7ZM7 16l-2 4m7-4-2 4m7-4-2 4',
    'ce1-balance': 'M3 8v12h14V8M3 13q3-3 7 0t7 0h5m-2-2 2 2-2 2M10 2v7M7 6l3 3 3-3',

    // Materials science
    'mat1-structure': 'M3 8l9-5 9 5v9l-9 5-9-5ZM3 8l9 5 9-5M12 13v9M12 3v4M3 17l3-2m15 2-3-2',
    'mat1-density':
      'M3 3h18v18H3zM6 9a3 3 0 1 0 6 0 3 3 0 1 0-6 0M13 15a2 2 0 1 0 4 0 2 2 0 1 0-4 0M16 7h.5M7 17h1',
    'mat1-fractions': 'M12 3a9 9 0 1 0 9 9h-9ZM15 2v7h7a9 9 0 0 0-7-7ZM5 17l5-5m-2 8 8-8',
    'mat1-stress': 'M3 11h18v5H3zM12 2v6m-3-3 3 3 3-3M5 19v3m7-3v3m7-3v3',
    'mat1-strain': 'M3 8V3m0 2h18m0-2v5M3 11h4l2 3h6l2-3h4v10h-4l-2-3H9l-2 3H3Z',
    'mat1-selection': 'M3 7l4-4 4 4H8v10h3l-4 4-4-4h3V7ZM13 13l3 3 6-7',

    // Data science
    'ds1-unit': 'M3 3h18M3 7h18v7H3ZM3 18h18M3 21h18M9 7v7m6-7v7',
    'ds1-frame':
      'M3 8V3h5m8 0h5v5M3 16v5h5m8 0h5v-5M9 10a3 3 0 1 0 6 0 3 3 0 1 0-6 0M7 17q5-7 10 0',
    'ds1-missing': 'M3 6h6M3 12h4M3 18h6M13 8a4 4 0 1 1 6 3q-2 1-2 4m0 4v.5',
    'ds1-bias': 'M2 4h20l-7 8v7l-6 2v-9ZM8 7h.5m3.5 0h.5m6.5 9h.5M21 12h.5',
    'ds1-strata': 'M3 3h18v18H3ZM3 8h18M3 14h18M8 3v18m4-18v5m4 0v6',
    'ds1-compare': 'M3 19V9h6v10M15 19V4h6v15M2 20h20M4 5h7m-2-2 2 2-2 2',

    // Economics
    'ec1-tradeoffs': 'M12 21v-6L4 7m8 8 8-8M4 13V7h6m4 0h6v6',
    'ec1-margin': 'M3 20h18M5 17v-6h5v6M14 17V7h5v10M4 5h6M7 2v6',
    'ec1-demand': 'M3 3v18h18M6 5l14 12m-6 0h6v-6',
    'ec1-supply': 'M3 3v18h18M6 17 20 5m-6 0h6v6',
    'ec1-equilibrium':
      'M3 3v18h18M6 5l5 4m4 4 5 4M6 17l5-4m4-4 5-4M10 11a3 3 0 1 0 6 0 3 3 0 1 0-6 0',
    'ec1-surplus': 'M3 3v18h18M3 4l16 8-16 8M3 12h16M8 7v10m5-8v6',

    // Psychology
    'psy1-claims': 'M3 3h18v14H9l-5 4v-4H3ZM9 8q0-2 3-2t3 2q0 1-3 3m0 3v.2',
    'psy1-measures': 'M3 15a9 9 0 0 1 18 0v4H3ZM12 15l4-5M6 14h1m5-5v1m5 4h1',
    'psy1-control': 'M2 7h20M2 17h20M8 4v6m8 4v6M12 3v1m0 6v4m0 6v1',
    'psy1-perception': 'M2 12q10-15 20 0-10 15-20 0ZM8 12a4 4 0 1 0 8 0 4 4 0 1 0-8 0M12 12h.2',
    'psy1-learning': 'M4 18h16l-2-4V9a6 6 0 0 0-12 0v5ZM10 21h4M2 6l-1 4m21-4 1 4',
    'psy1-memory': 'M7 21v-4a8 8 0 1 1 12-7l3 5h-4v3h-5v3M7 11a4 4 0 1 1 3 3M7 8v3h3',

    // Measurement and statistics
    'measure-scale': 'M2 16 16 2l6 6L8 22ZM6 12l3 3m0-6 2 2m1-5 3 3',
    'measure-center': 'M3 11h18M4 8v6m4-8v5m4-8v8m5-5v5m3-3v6M12 14l5 7H7Z',
    'measure-spread': 'M2 15c6 0 5-12 10-12s4 12 10 12M4 19h16m-14-2-2 2 2 2m12-4 2 2-2 2',
    'measure-bias': 'M20 13a8.5 8.5 0 1 1-9-9M15 12a4 4 0 1 1-4-4M14 4l5 5m0-5-5 5',
    'measure-precision':
      'M4 12a8 8 0 1 0 16 0 8 8 0 1 0-16 0M12 2v3m0 14v3M2 12h3m14 0h3M10 10h.5m3 2h.5m-4 2h.5',
    'measure-calibrate':
      'M3 3v18h18M6 17l3-3m3-3 4-4M8 13a2 2 0 1 0 4 0 2 2 0 1 0-4 0M15 6a2 2 0 1 0 4 0 2 2 0 1 0-4 0',
    'measure-combine': 'M3 4v6m0-3h12m0-3v6m-6-5v4M9 14v6m0-3h12m0-3v6m-6-5v4',

    // Chemistry
    'chem-atom': 'M4 4c5-5 21 11 16 16S-1 9 4 4ZM4 20C-1 15 15-1 20 4S9 25 4 20ZM11.5 12h1',
    'chem-ion': 'M2 14a7 7 0 1 0 14 0 7 7 0 1 0-14 0M6 14h6m-3-3v6M16 5h6',
    'chem-formula':
      'M8 8a4 4 0 1 0 8 0 4 4 0 1 0-8 0M10 12l-3 4m7-4 3 4M3 18a2.5 2.5 0 1 0 5 0 2.5 2.5 0 1 0-5 0M16 18a2.5 2.5 0 1 0 5 0 2.5 2.5 0 1 0-5 0',
    'chem-balance': 'M4 6h16M12 3v17m-4 1h8M5 6l-3 8h6ZM19 6l-3 8h6ZM2 14q3 5 6 0m8 0q3 5 6 0',
    'chem-mole': 'M6 3H3v18h3M18 3h3v18h-3M8 7h1m6 0h1m-5 5h1m-4 5h1m6 0h1',
    'chem-mass': 'M9 6a3 3 0 1 1 6 0 3 3 0 1 1-6 0M6 9h12l3 12H3ZM9 15h6',
    'chem-ratio':
      'M3 3h5v5H3zM3 10h5v5H3zM3 18h5v4H3zM16 3h5v5h-5zM16 10h5v5h-5zM8 5.5h8M8 12.5h8M13 20h1m3 0h1',

    // Biology
    'bio-cell':
      'M4 7C7 0 19 2 21 10s-4 13-12 11S1 13 4 7ZM6 11a4 4 0 1 0 8 0 4 4 0 1 0-8 0m11 1v1m-5 4h2',
    'bio-tissue':
      'M3 8 8 3h9l4 4v10l-5 4H7l-4-4ZM3 12h7l4-9M10 12l3 9m-3-9 11 1M7 8h.4m9-1h.4M8 16h.4m7 .5h.4',
    'bio-membrane': 'M9 3v5m6-5v5M9 16v5m6-5v5M3 12h18m-3-3 3 3-3 3M3 5h.5m1 13H5m15 1h.5',
    'bio-geometry': 'M3 8l6-5h12v13l-6 5H3ZM3 8h12l6-5M15 8v13M3 14h12M9 8v13',
    'bio-exchange': 'M12 2v4m0 6v1m0 5v4M3 9h17l-3-3m3 3-3 3M21 15H4l3-3m-3 3 3 3',
    'bio-systems': 'M12 3v6l-4 4m4-4 4 4M9 7C6 6 1 16 3 20q3 2 6-2V7Zm6 0c3-1 8 9 6 13q-3 2-6-2Z',
    'bio-homeostasis':
      'M3 12h18M7 3v6M4 6l3 3 3-3M17 21v-6m-3 3 3-3 3 3M3 17q2 3 6 3M21 7q-2-3-6-3',

    // Medicine
    'med-pulse': 'M4 11C0 4 8 1 12 7c4-6 12-3 8 4M5 15l7 6 7-6M2 12h6l2-3 3 6 2-3h7',
    'med-output': 'M9 3Q2 12 2 15a7 7 0 0 0 14 0Q16 12 9 3ZM6 16q0 2 2 2M17 4h5m-3 4h3m-4 4h4',
    'med-flow': 'M2 4q6 0 9 4h11M2 20q6 0 9-4h11M3 12h13m-3-3 3 3-3 3',
    'med-regulation': 'M4 9a9 9 0 1 1 1 8M4 4v5h5M12 13l5-5M9 15a3 3 0 1 0 6 0 3 3 0 1 0-6 0',
    'med-groups':
      'M9 7a3 3 0 1 0 6 0 3 3 0 1 0-6 0M6 20v-1a6 6 0 0 1 12 0v1M4 7a3 3 0 0 0 0 6q-2 1-2 4M20 7a3 3 0 0 1 0 6q2 1 2 4',
    'med-accuracy': 'M3 3h18v18H3zM12 3v18M3 12h18M5 7l2 2 3-4m5 10 3 3m0-3-3 3',
    'med-prediction': 'M3 4h18l-7 9v6l-4 2v-8ZM9 8h.5m5 0h.5',

    // Calculus
    'calc-secant':
      'M2 4Q12 30 22 4M3 12h1m4 0h8m4 0h1M4 12a2 2 0 1 1 4 0 2 2 0 1 1-4 0M16 12a2 2 0 1 1 4 0 2 2 0 1 1-4 0',
    'calc-limit':
      'M2 12h6m-3-3 3 3-3 3M22 12h-6m3-3-3 3 3 3M10 12a2 2 0 1 1 4 0 2 2 0 1 1-4 0M12 3v3m0 12v3',
    'calc-continuity': 'M2 18c4 0 4-12 8-12s5 12 12 12M14 5l2 2 5-5',
    'calc-derivative': 'M2 20C12 20 17 10 17 3M4 21 21 4M11 14h10V4',
    'calc-differentiability': 'M2 6l10 14L22 6M12 3v4m0 4v2',
    'calc-integral': 'M16 5c0-4-5-4-5 0v14c0 4-5 4-5 0M5 4h2M16 20h3',
    'calc-fundamental':
      'M11 5q0-2-2-2T7 5v14q0 2-2 2t-2-2M12 10h10m-3-3 3 3-3 3M22 16H12m3-3-3 3 3 3',

    // Linear algebra
    'la-combinations': 'M3 20h12l6-15H9ZM3 20 21 5m-6 0h6v6',
    'la-span': 'M2 19 8 5h14l-6 14H2ZM5 12h14M9 19l6-14',
    'la-independence': 'M10 20 4 4m-1 5 1-5 5 3M10 20 21 9m-6 0h6v6',
    'la-maps':
      'M2 12a4 9 0 1 0 8 0 4 9 0 1 0-8 0M14 12a4 9 0 1 0 8 0 4 9 0 1 0-8 0M6 12h12m-3-3 3 3-3 3',
    'la-columns': 'M6 3H3v18h3M18 3h3v18h-3M8 6h4v12H8zM16 7h.5m-.5 5h.5m-.5 5h.5',
    'la-kernel': 'M3 4l12 8-12 8m0-8h12M15 12a3.5 3.5 0 1 0 7 0 3.5 3.5 0 1 0-7 0',
    'la-inverse': 'M3 11q0-7 9-7h7m-3-2 3 2-3 3M21 13q0 7-9 7H5m3-3-3 3 3 2M9 12h6',

    // Anatomy
    'anat-position':
      'M9 5a3 3 0 1 0 6 0 3 3 0 1 0-6 0M3 15l4-5h10l4 5m-12-5v5l-2 7m8-12v5l2 7M9 15h6',
    'anat-planes': 'M7 3h10v18H7ZM2 15l20-6M2 15l5 3m15-9-5-3',
    'anat-thorax':
      'M12 2v14M12 5Q3 4 3 10v5q1 7 9 2 8 5 9-2v-5q0-6-9-5M4 10l5 1m11-1-5 1M4 14l5 1m11-1-5 1',
    'anat-chambers': 'M12 6C8 0 1 4 3 11q1 5 9 11 8-6 9-11C23 4 16 0 12 6ZM12 6v16M3 11h18',
    'anat-circuits':
      'M12 12c-10-2-7-10 0-10s10 8 0 10-7 10 0 10 10-8 0-10ZM4 5l2 4 4-2m10 12-2-4-4 2',
    'anat-valves': 'M4 3v18M20 3v18M4 8q6 2 6 7m10-7q-6 2-6 7M12 3v6m-2-2 2 2 2-2',

    // Discrete mathematics
    'disc-statements': 'M3 4h18v13H9l-5 4v-4H3ZM7 10l3 3 6-6',
    'disc-sets': 'M2 12a10 8 0 1 0 20 0 10 8 0 1 0-20 0M7 10h.5m5 5h.5m2-6h.5',
    'disc-implication': 'M2 9h11V4l9 8-9 8v-5H2',
    'disc-quantifiers': 'M2 4l5 16 5-16M4 11h6M15 4h7v16h-7m0-8h7',
    'disc-proof': 'M6 6V3h9l5 5v13H6v-3M15 3v5h5M3 12l3 3 5-6M11 16h5',
    'disc-counting': 'M5 5v14m4-14v14m4-14v14m4-14v14M2 17 21 7',
    'disc-induction': 'M2 21h6v-6h6V9h7V3M3 11l8-8M5 3h6v6',
  }),
)
</script>

<script setup lang="ts">
defineProps<{ id: string }>()
</script>

<template>
  <svg
    width="24"
    height="24"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    stroke-width="1.8"
    stroke-linecap="round"
    stroke-linejoin="round"
    aria-hidden="true"
  >
    <path :d="paths.get(id) ?? fallback" />
  </svg>
</template>
