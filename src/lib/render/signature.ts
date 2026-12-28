import type { FighterId } from '../game/types';
import type { Signature } from '../game/moves';

type Offset = [x: number, dip: number, lean: number, turn: number, chin?: number];
type Hand = [x: number, height: number, depth: number, openness: number];

// Add weight to the underlying footwork so each attack keeps its calibrated
// contact window. On a guard the first pose holds until the counter fires.
// A missing hand follows the physical path (e.g. a hammer or string stroke).
type Beat = {
	load: Offset;
	hit: Offset;
	rear?: Hand;
	lead?: Hand;
	releaseRear?: Hand;
	releaseLead?: Hand;
};

export const signatures: Record<FighterId, Record<Exclude<Signature, 'super'>, Beat>> = {
	rostam: {
		special: {
			load: [-6, 11, 0.11, -0.24],
			hit: [8, 5, 0.12, 0.17],
			rear: [26, 32, 33, 0],
			lead: [72, 51, 14, 0.83],
			releaseLead: [41, 38, 25, 0.2]
		},
		forward: {
			load: [-10, 15, 0.33, -0.25],
			hit: [5, 3, 0.12, -0.24],
			rear: [-25, 25, 43, 0.3],
			lead: [46, 59, 23, 0],
			releaseRear: [36, 23, 34, 0],
			releaseLead: [13, 35, 40, 0]
		},
		down: {
			load: [-6, 4, -0.14, 0.36],
			hit: [8, 10, 0.23, -0.24],
			rear: [-19, 86, 52, 0.21],
			lead: [66, 68, 23, 0.85],
			releaseRear: [-10, 20, 47, 0.12]
		}
	},
	zahak: {
		special: {
			load: [-8, 6, -0.16, 0.29, 0.12],
			hit: [-3, 7, -0.015, 0.035],
			rear: [12, 60, 40, 0.66],
			lead: [52, 21, 19, 0.44],
			releaseRear: [-32, 15, 51, 0.77],
			releaseLead: [99, 55, 16, 0.91]
		},
		forward: {
			load: [-3, 11, 0.18, -0.36],
			hit: [4, 3, 0.1, 0.14, -0.13],
			rear: [-32, 18, 56, 0.59],
			lead: [42, 12, 28, 0.97],
			releaseLead: [43, 8, 18, 0.66]
		},
		down: {
			load: [-3, 0, 0.08, 0.13, -0.12],
			hit: [4, 0, -0.11, -0.12, 0.23],
			rear: [15, 19, 43, 0.85],
			lead: [58, 13, 21, 0.63],
			releaseRear: [40, 78, 18, 0.93]
		}
	},
	gordafarid: {
		special: {
			load: [-4, 8, 0.15, -0.27],
			hit: [1, 0, -0.09, 0.15],
			rear: [25, 64, 33, 0.26],
			lead: [77, 39, 20, 0.7],
			releaseRear: [-54, 16, 53, 0.75],
			releaseLead: [38, 68, 38, 0.18]
		},
		forward: {
			load: [-7, 7, 0.16, 0.23],
			hit: [-2, 1, -0.09, 0.24],
			rear: [-23, 56, 49, 0.84],
			lead: [63, 63, 19, 0.36],
			releaseLead: [88, 49, 29, 0.73]
		},
		down: {
			load: [-6, 8, 0.11, 0.36],
			hit: [3, 1, 0.06, -0.16, 0.15],
			rear: [-32, 16, 41, 0.82],
			lead: [34, 43, 34, 0.37],
			releaseLead: [68, 83, 24, 0.68]
		}
	},
	'ibn-sina': {
		special: {
			load: [-5, 3, -0.11, 0.25],
			hit: [0, 0, -0.14, 0.15],
			rear: [48, 19, 29, 0.95],
			lead: [55, 78, 17, 0.85],
			releaseRear: [93, 62, 16, 0.98],
			releaseLead: [49, 70, 29, 0.9]
		},
		forward: {
			load: [-9, 2, -0.14, 0.31],
			hit: [4, 7, 0.16, 0.16, -0.09],
			rear: [27, 84, 42, 0.76],
			lead: [56, 27, 26, 0.97],
			releaseRear: [106, 15, 24, 1],
			releaseLead: [48, 48, 31, 0.76]
		},
		down: {
			load: [-3, 7, 0.23, -0.11, -0.19],
			hit: [4, 1, -0.18, 0.19, 0.14],
			rear: [42, 29, 18, 0.89],
			lead: [61, 35, 14, 0.89],
			releaseLead: [56, 94, 26, 1]
		}
	},
	kaveh: {
		special: {
			load: [-6, 8, 0.04, 0.33],
			hit: [6, 6, 0.23, -0.04],
			rear: [35, 46, 39, 0],
			lead: [71, 38, 16, 0.67],
			releaseLead: [13, 20, 53, 0.44]
		},
		forward: {
			load: [-7, 10, 0.28, -0.45],
			hit: [4, 3, -0.09, 0.13],
			rear: [-27, 6, 45, 0],
			lead: [83, 53, 26, 0.72],
			releaseLead: [22, 33, 36, 0.21]
		},
		down: {
			load: [-10, 3, -0.14, -0.31, 0.21],
			hit: [6, 8, 0.17, 0.22],
			rear: [-4, 112, 42, 0],
			lead: [59, 80, 21, 0.83],
			releaseLead: [-10, 50, 42, 0.26]
		}
	},
	anahita: {
		special: {
			load: [-5, 5, -0.17, 0.21],
			hit: [-5, 2, 0.02, 0.32],
			rear: [28, 74, 42, 0.86],
			lead: [71, 19, 17, 1],
			releaseRear: [-35, 93, 42, 1],
			releaseLead: [89, 28, 25, 0.94]
		},
		forward: {
			load: [-6, 8, -0.12, -0.29, 0.1],
			hit: [5, 5, 0.11, 0.27, -0.17],
			rear: [-23, 79, 49, 0.87],
			lead: [57, 49, 17, 0.96],
			releaseLead: [46, 68, 34, 0.83]
		},
		down: {
			load: [-6, 11, 0.22, 0.27, -0.21],
			hit: [2, 0, -0.1, -0.19, 0.13],
			rear: [40, 2, 23, 0.88],
			lead: [53, 0, 16, 0.93],
			releaseLead: [87, 67, 35, 1]
		}
	},
	'div-e-sepid': {
		special: {
			load: [-5, 13, 0.21, -0.11],
			hit: [3, 4, 0.06, 0.14],
			rear: [-5, 69, 56, 0.92],
			lead: [73, 43, 41, 0.88]
		},
		forward: {
			load: [-11, 4, -0.27, -0.21, 0.19],
			hit: [5, 9, 0.18, 0.11, -0.07],
			rear: [2, 49, 55, 0.39],
			lead: [68, 65, 42, 0.54],
			releaseRear: [-35, 12, 54, 0.94],
			releaseLead: [57, 0, 41, 0.81]
		},
		down: {
			load: [-6, 6, -0.16, 0.21, 0.24],
			hit: [6, 11, 0.15, -0.07, -0.13],
			rear: [17, 103, 44, 0.28],
			lead: [69, 102, 38, 0.23]
		}
	},
	sudabeh: {
		special: {
			load: [-9, 3, -0.19, -0.13, 0.16],
			hit: [5, 4, 0.08, 0.13],
			rear: [5, 63, 35, 0.69],
			lead: [81, 43, 27, 1],
			releaseRear: [89, 56, 22, 0.92],
			releaseLead: [67, 65, 26, 0.73]
		},
		forward: {
			load: [-6, 3, -0.22, 0.28, 0.16],
			hit: [4, 1, -0.05, -0.21],
			rear: [34, 70, 19, 0.91],
			lead: [31, 15, 37, 0.56],
			releaseRear: [82, 64, 14, 0.97],
			releaseLead: [-7, 24, 52, 0.84]
		},
		down: {
			load: [-6, 9, 0.19, -0.42],
			hit: [3, 6, -0.11, 0.23],
			rear: [12, 74, 44, 0.93],
			lead: [48, 42, 13, 0.94],
			releaseLead: [-18, 53, 48, 0.62]
		}
	},
	jamshid: {
		special: {
			load: [-1, 2, -0.16, 0.32, 0.15],
			hit: [2, 1, -0.07, -0.12],
			rear: [61, 56, 21, 0],
			lead: [19, 19, 31, 0.22],
			releaseRear: [72, 70, 24, 0],
			releaseLead: [92, 51, 19, 0.87]
		},
		forward: {
			load: [-9, 5, -0.13, -0.19],
			hit: [5, 3, 0.09, 0.15],
			rear: [7, 55, 51, 0],
			lead: [47, 82, 23, 0.67],
			releaseRear: [12, 37, 45, 0]
		},
		down: {
			load: [-3, 4, -0.16, -0.32, 0.16],
			hit: [6, 6, 0.16, 0.27, -0.16],
			rear: [31, 32, 43, 0],
			lead: [23, 109, 36, 0.79],
			releaseLead: [99, 20, 20, 0.95]
		}
	},
	akvan: {
		special: {
			load: [-9, 14, 0.25, -0.34],
			hit: [5, 8, 0.18, 0.31],
			rear: [-21, 26, 46, 0.74],
			lead: [70, 57, 38, 0.92],
			releaseRear: [73, 47, 47, 0.28],
			releaseLead: [12, 12, 43, 0.71]
		},
		forward: {
			load: [-8, 4, 0.13, 0.4],
			hit: [2, 4, -0.035, 0.16],
			rear: [40, 61, 46, 0.68],
			lead: [46, 30, 35, 0.54],
			releaseLead: [-8, 22, 46, 0.44]
		},
		down: {
			load: [-7, 15, 0.31, -0.14, -0.13],
			hit: [4, 0, -0.12, 0.23, 0.3],
			rear: [28, 1, 52, 0.73],
			lead: [41, 3, 32, 0.58],
			releaseRear: [-17, 65, 58, 0.92]
		}
	},
	barbad: {
		special: { load: [-7, 4, -0.14, -0.14, -0.11], hit: [4, 3, 0.07, 0.25, 0.13] },
		forward: { load: [-5, 8, 0.21, -0.31, -0.12], hit: [5, 2, 0.13, 0.08, -0.16] },
		down: { load: [-6, 14, 0.16, 0.2, -0.25], hit: [3, 0, -0.22, -0.1, 0.32] }
	},
	'fatemeh-khanum': {
		special: {
			load: [-6, 5, -0.12, 0.2, 0.12],
			hit: [3, 6, 0.13, -0.24],
			rear: [37, 58, 27, 0],
			lead: [54, 41, 28, 0.62],
			releaseRear: [26, 31, 41, 0],
			releaseLead: [95, 57, 27, 0.94]
		},
		forward: {
			load: [-10, 12, 0.11, 0.19],
			hit: [2, 2, -0.14, -0.15, 0.11],
			rear: [38, 56, 33, 0],
			lead: [30, 22, 39, 0.59],
			releaseLead: [42, 88, 36, 0.96]
		},
		down: {
			load: [-9, 1, -0.16, -0.22, 0.14],
			hit: [4, 9, 0.28, 0.05, -0.28],
			rear: [24, 65, 36, 0],
			lead: [80, 78, 39, 0.99],
			releaseLead: [61, 26, 29, 0.37]
		}
	},
	ezhdeha: {
		special: {
			load: [-11, 3, -0.25, -0.19, 0.24],
			hit: [3, 7, 0.13, 0.19, -0.13],
			rear: [-41, 29, 54, 0.48],
			lead: [57, 32, 39, 0.54],
			releaseRear: [-22, 13, 52, 0.83],
			releaseLead: [59, 7, 47, 0.7]
		},
		forward: {
			load: [-9, 11, 0.21, 0.36],
			hit: [2, -2, -0.08, -0.19],
			rear: [49, 48, 41, 0.75],
			lead: [25, 27, 28, 0.83],
			releaseLead: [37, 73, 32, 0.55]
		},
		down: {
			load: [-9, 15, 0.21, 0.22, -0.07],
			hit: [3, 4, 0.06, -0.32],
			rear: [23, 39, 34, 0.23],
			lead: [60, 22, 42, 0.64],
			releaseRear: [36, 30, 29, 0.26],
			releaseLead: [-14, 24, 43, 0.61]
		}
	},
	rudabeh: {
		special: {
			load: [-6, 5, -0.09, -0.21, 0.1],
			hit: [4, 7, 0.15, 0.29],
			rear: [-31, 89, 39, 0.27],
			lead: [72, 46, 23, 0.93],
			releaseLead: [40, 27, 25, 0.53]
		},
		forward: {
			load: [-5, 10, 0.19, -0.28],
			hit: [-3, 0, -0.04, 0.21, 0.19],
			rear: [10, 28, 36, 0.81],
			lead: [61, 39, 17, 0.93],
			releaseRear: [-45, 80, 48, 0.94],
			releaseLead: [44, 85, 33, 0.8]
		},
		down: {
			load: [-4, 8, 0.09, 0.23],
			hit: [5, 7, 0.25, 0.08, -0.17],
			rear: [-21, 48, 41, 0.31],
			lead: [72, 37, 22, 0.79],
			releaseLead: [35, 66, 47, 0.97]
		}
	},
	simurgh: {
		special: {
			load: [-7, 9, 0.08, 0.19],
			hit: [1, 0, 0.02, -0.12],
			rear: [-31, 80, 49, 0.7],
			lead: [59, 92, 34, 0.74],
			releaseRear: [-36, 27, 60, 0.93],
			releaseLead: [93, 51, 24, 0.92]
		},
		forward: {
			load: [-6, 9, 0.12, -0.24],
			hit: [4, 4, 0.16, 0.21, -0.21],
			rear: [-26, 61, 46, 0.75],
			lead: [73, 48, 26, 0.61],
			releaseRear: [-46, 76, 49, 0.93],
			releaseLead: [76, 13, 24, 0.91]
		},
		down: {
			load: [-6, 11, 0.27, -0.08, -0.2],
			hit: [2, 0, -0.17, 0.24, 0.26],
			rear: [27, 14, 43, 0.69],
			lead: [55, 11, 27, 0.66],
			releaseRear: [-28, 99, 46, 1],
			releaseLead: [67, 105, 27, 1]
		}
	},
	manticore: {
		special: {
			load: [-9, 9, 0.14, -0.23],
			hit: [2, 11, 0.24, 0.17, -0.09],
			rear: [-35, 41, 52, 0.87],
			lead: [63, 69, 37, 0.61],
			releaseRear: [61, 7, 53, 0.83],
			releaseLead: [83, 24, 41, 0.96]
		},
		forward: {
			load: [-8, 14, 0.36, -0.15],
			hit: [3, 5, 0.09, 0.25],
			rear: [27, 2, 54, 0.79],
			lead: [70, 14, 39, 0.92],
			releaseLead: [64, 47, 45, 0.65]
		},
		down: {
			load: [-7, 8, -0.07, 0.32],
			hit: [4, 9, 0.21, -0.17, -0.2],
			rear: [14, 65, 46, 0.52],
			lead: [58, 21, 37, 0.87],
			releaseRear: [-23, 20, 62, 0.89],
			releaseLead: [79, 10, 39, 0.82]
		}
	}
};
