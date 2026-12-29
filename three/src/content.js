// All text on the page. Every number is from Flavin et al., Nature (2024),
// doi.org/10.1038/s41586-024-08155-9; the place in the paper is noted beside it.
export const STATES = [
  {
    id: 'intro',
    tab: 'Intro',
    title: 'Bioelastic haptic transducer',
    // Abstract; "Design principles, biomechanical integration and bistable operation"
    text: 'Skin that is pressed stores elastic energy. This transducer recovers it. A small magnetic armature presses into the skin and stays there without power, and the energy stored in the skin helps to push it back. Current flows only when the device changes state.',
    hint: 'Drag to turn. Select the device to open it.',
  },
  {
    id: 'design',
    tab: 'Design',
    title: 'Three parts, completed by skin',
    // Fig. 2a, Extended Data Fig. 1
    text: 'The core holds a copper coil in a soft-magnetic iron–cobalt shell. The armature carries a permanent magnet and a titanium rod that meets the skin. A magnetic elastomer diaphragm closes the top. The skin itself is the spring.',
    hint: 'Point at or tap a part to single it out.',
  },
  {
    id: 'mechanism',
    tab: 'Mechanism',
    title: 'Two stable states',
    // Fig. 2b; "In the compressed state…", "In the relaxed state…"
    text: 'In the compressed state, the magnet holds the armature down against the skin. A current pulse in the coil weakens that hold, and the skin pushes the armature up. A pulse of opposite polarity drives it down again. Neither state needs power to persist.',
    hint: 'Or drag the armature and let go.',
  },
  {
    id: 'layout',
    tab: 'Layout',
    title: 'Nineteen units in a flexible array',
    // "Self-sensing from a wireless, battery-powered array"; Fig. 4b
    text: 'The units sit 13 mm apart, joined by serpentine interconnects that bend and stretch with the skin. Each one senses its own state through the inductance of its coil. A Bluetooth controller and a 500 mAh battery make the array wireless.',
    hint: 'Select any unit to press it.',
  },
  {
    id: 'use',
    tab: 'Utilization',
    title: 'Feeling an obstacle ahead',
    // Fig. 4f, 4i; Methods, "Visual sensory substitution system and task"
    text: 'Worn on the back of the neck, the array relays what lies ahead. A phone’s LiDAR scanner watches six windows, set 2.5 m ahead in the study. An object crossing one sends a wave of indentation through the matching columns: upward for the top row, downward for the bottom. Blindfolded participants named the right window in 81.8% of trials (n = 7).',
    hint: 'Select a window.',
  },
];

export const LABELS = {
  design: [
    { part: 'diaphragm', at: [0, 6.6, 0], r: 2.8, side: 1, name: 'Diaphragm', note: 'Magnetic elastomer' },
    { part: 'armature', at: [0, 4.2, 0], r: 2.05, side: -1, name: 'Permanent magnet', note: 'Neodymium' },
    { part: 'armature', at: [0, -0.6, 0], r: 0.78, side: 1, name: 'Rod', note: 'Titanium, 1.57 mm' },
    { part: 'coil', at: [0, 2, 0], r: 3.02, side: -1, name: 'Coil', note: 'Copper' },
    { part: 'core', at: [0, 2.2, 0], r: 3.65, side: 1, name: 'Core', note: 'Iron–cobalt' },
    { part: 'harness', at: [0, 0.8, 0], r: 4.75, side: -1, name: 'Harness', note: 'Locks onto the adhesive layer' },
  ],
};
